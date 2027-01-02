import { allInWords, inWords } from '../../functions/emoji/teaching.js';
import { atOnce } from '../lib/atOnce';
import { lessonSpace } from '../lib/media';
import { collection, doc, getDoc, getDocs, orderBy, query } from 'firebase/firestore';
import type { JSONContent } from '@tiptap/react';
import { coverMarkup } from '../components/Covers';
import { questionCount } from '../components/TaskRenderer';
import readingCss from '../editor/reading-styles.css?raw';
import { loadManifest, loadTeacherManifestStrict, soundUrl } from '../lib/archive';
import { TEXT_SCALE, type TextSize } from '../lib/auth';
import { credit, hubShare } from '../lib/brand';
import type { ClassLesson } from '../lib/classFiles';
import { densityOf } from '../lib/density';
import { auth, db } from '../lib/firebase';
import { lessonFonts, lessonStyleOf, miniLookOf } from '../lib/lessonStyle';
import type { SharedDoc } from '../lib/sharedDocs';
import type { ExportTask } from '../lib/textformat';
import { tasksCol } from '../lib/tasks';
import { defaultTerms, termsOf, type Terms } from '../lib/terms';
import { askChoice } from '../lib/ask';
import { saysIn } from '../lib/saysIn';
import { theme } from '../lib/themes';
import { gatherLesson } from '../lib/transfer';
import { gapLength } from '../lib/gapLength';
import { gapFor, lostSound, noteNode, videoGap, type OfflineNoteAttrs } from './gaps';
import { offlineHtml } from './html';
import { CantDownload, dataUrl, face, FACE, fetched, fileNameOf, holder, inside, part, saveOfflineFile } from './pack';
import { gameOfFile, type GameSource } from './gameSource';
import { type OfflineGap, type OfflinePackage, type OfflineTask } from './package';
import { voicesFor } from './voices';
import { linesIn, partOf } from '../lib/recordingPart';
import { offlineLearnerScript, offlineMediaModes } from './scriptPolicy';

// Makes a lesson into one file that opens without the internet: its tasks and answers, every picture and
// recording, the letters it uses, and the player (scripts/build-offline.mjs), with the lesson's cover first.

const OUR_SPACE = /^(blob:|media:|private-activity:|activity-picture:|comparison-picture:)/;
const PICTURE_KEYS = ['src', 'image', 'url', 'p', 'cp']; // p and cp: beside a minigame’s words
// What stands where a picture couldn’t be fetched: a quiet frame, so the page keeps its shape.
const NO_PICTURE = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="480" height="320" viewBox="0 0 480 320"><rect width="480" height="320" fill="#ecebe7"/><g fill="none" stroke="#a9a49d" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"><rect x="186" y="112" width="108" height="84" rx="12"/><circle cx="216" cy="140" r="8"/><path d="M190 188l34-32 24 22 16-14 26 24"/></g><text x="240" y="232" font-family="Karla,sans-serif" font-size="17" text-anchor="middle" fill="#66615b">This picture isn’t in the file</text></svg>');

/** What is downloaded: a file in My Files, a lesson in a class, or a game as it stands in its settings. */
export type OfflineSource = { doc?: SharedDoc; lesson?: ClassLesson; game?: GameSource };
/** silent: what the AI voice couldn’t say, so the teacher is asked before the file is saved. */
export type OfflineFile = { name: string; html: string; warnings: string[]; silent: string[] };
const isGame = (s: OfflineSource) => !!s.game || s.doc?.kind === 'minigame';

export async function makeOfflineFile(source: OfflineSource): Promise<OfflineFile> {
  if (isGame(source)) return (await import('./gameExport')).makeGameFile(source.game ?? gameOfFile(source.doc!));
  // A live quiz from before: it can’t be opened any more, here or in the app.
  if (source.doc?.kind === 'game') throw new CantDownload('This game is only for playing online, so you can’t download it.');
  const lesson = await read(source);
  // What learners see on screen: not what is hidden, nor what is only for paper.
  const tasks = lesson.tasks.filter((t) => !t.hidden && t.print?.show !== 'paper');
  const modes = offlineMediaModes(tasks, lesson.space);

  const { embed, assets } = holder('This lesson has more than 200 MB of pictures and recordings. Split it into smaller lessons, then download each one.');
  // One task, read on its own: what is missing from it goes in its own list (`gaps`), under its name (`here`).
  const reading = (here: string, gaps: OfflineGap[]) => {
    const gap = (a: OfflineNoteAttrs) => { gaps.push({ task: here, what: a.name + (a.title ? `: ${a.title}` : ''), say: a.say }); return noteNode(a); };

    async function picture(url: string, space: string): Promise<string> {
      try { return await embed(url, space); } catch (e) {
        if (e instanceof CantDownload) throw e;
        if (!gaps.some((g) => g.task === here && g.what === 'Picture')) gaps.push({ task: here, what: 'Picture', say: 'We couldn’t add a picture to the file. You can still see it in ELT Suite.' });
        return NO_PICTURE;
      }
    }
    // Pictures anywhere in an element: question packs, diagrams, cards. A web link is an address too, but not a picture.
    async function pictures(value: any, key: string, space: string, link: boolean): Promise<any> {
      if (typeof value === 'string') return OUR_SPACE.test(value) || (PICTURE_KEYS.includes(key) && !(link && key === 'url') && /^(https?:|data:image\/)/.test(value)) ? picture(value, space) : value;
      if (Array.isArray(value)) return Promise.all(value.map((v) => pictures(v, key, space, link)));
      if (value && typeof value === 'object') return Object.fromEntries(await Promise.all(Object.entries(value).map(async ([k, v]) => [k, await pictures(v, k, space, link)])));
      return value;
    }

    async function sound(n: JSONContent, space: string): Promise<JSONContent> {
      const a = n.attrs!, where = String(a.space || space), id = String(a.media), inline = n.type === 'inlineMedia';
      const lost = (title: string, at?: OfflineNoteAttrs) => { const note = gap(at ?? lostSound(title)); return inline ? { type: 'text', text: title ? ` (${title}) ` : ' ' } : note; };
      let title = String(a.title || '');
      try {
        const m = await loadManifest(where, id);
        if (!m) return lost(title);
        title ||= m.title || '';
        if (m.kind === 'link' && /youtu(?:be|\.be)|vimeo/i.test(m.url || '')) return lost(title || 'Video', videoGap(title, String(m.url)));
        const mode = modes.get(`${where}/${id}`) || 'none', shown = mode === 'karaoke' || mode === 'button';
        if (mode === 'after') gaps.push({ task: here, what: `Script: ${title || 'Recording'}`, say: 'In ELT Suite, learners see the script after they listen. Here, they can play the recording without the script.' });
        const src = await embed(m.kind === 'link' ? m.url || '' : await soundUrl(where, id, m), where);
        return { type: 'offlineMedia', attrs: {
          media: id, ...(partOf(a) ? { part: partOf(a) } : {}),          src, video: !!m.video, title: title || 'Recording', duration: m.duration || 0,
          script: offlineLearnerScript(mode, shown ? linesIn((await loadTeacherManifestStrict(where, id))?.script || [], partOf(a), m.duration) : []), scriptMode: mode === 'after' ? 'none' : mode,
          inline, size: a.size, mute: a.mute || [], ...(m.pauses?.length ? { pauses: m.pauses } : {}),
        } };
      } catch (e) {
        if (e instanceof CantDownload) throw e;
        return lost(title);
      }
    }

    const inFile = new Set(tasks.map((t) => t.id));
    async function node(n: JSONContent, space: string): Promise<JSONContent | null> {
      if (n.type === 'investigation') return investigation(n);
      if (n.type === 'pdfBlock') return pdf(n, space);
      const needsInternet = gapFor(n);
      if (needsInternet) return gap(needsInternet);
      if ((n.type === 'media' || n.type === 'inlineMedia') && n.attrs?.media) return sound(n, space);
      const out: JSONContent = { ...n };
      // A link to the notebook, or to a task that isn’t in the file, goes nowhere here: its words stay.
      if (n.marks) out.marks = n.marks.filter((m) => m.type !== 'lessonLink' || (m.attrs?.kind !== 'notebook' && inFile.has(String(m.attrs?.taskId))));
      if (n.type === 'flashDeck' && n.attrs?.deck?.cards) out.attrs = { ...n.attrs, deck: await flashcards(n.attrs.deck, space) };
      else if (n.attrs) out.attrs = await pictures(n.attrs, '', space, n.type === 'linkCard');
      if (n.content) out.content = (await Promise.all(n.content.map((c) => node(c, space)))).filter((c): c is JSONContent => !!c);
      return out;
    }
    // The pages of a PDF come as pictures, sharp enough for the board, with everything placed on them.
    async function pdf(n: JSONContent, space: string): Promise<JSONContent | null> {
      const a = n.attrs ?? {}, many = Array.isArray(a.pages) ? a.pages.length : 0;
      try {
        if (!a.src || !many) throw Error('No pages.');
        const { loadPdf, openPdf } = await import('../pdf/pdfData');
        const file = await openPdf(await loadPdf(String(a.src), space, Number(a.rev) || 0)), pics: string[] = [];
        try {
          for (let i = 0; i < many; i++) {
            const page = await file.getPage((Number(a.first) || 0) + i + 1), whole = page.getViewport({ scale: 1 }), viewport = page.getViewport({ scale: 1600 / Math.max(whole.width, whole.height) });
            const canvas = document.createElement('canvas');
            canvas.width = Math.round(viewport.width); canvas.height = Math.round(viewport.height);
            await page.render({ canvasContext: canvas.getContext('2d')!, viewport }).promise;
            pics.push(await embed(canvas.toDataURL('image/jpeg', 0.85), space));
            page.cleanup();
          }
        } finally { await file.destroy(); }
        return { ...n, attrs: { ...a, src: '', pics }, content: (await Promise.all((n.content ?? []).map((c) => node(c, space)))).filter((c): c is JSONContent => !!c) };
      } catch (e) {
        if (e instanceof CantDownload) throw e;
        return gap(gapFor(n)!);
      }
    }
    // An old language investigation keeps what it shared, as ordinary text.
    async function investigation(n: JSONContent): Promise<JSONContent | null> {
      if (!n.attrs?.embedId) return null;
      try {
        const [{ api }, { investigationAsText }] = await Promise.all([import('../linguistics/model'), import('../linguistics/InvestigationNode')]);
        return { type: 'blockquote', content: investigationAsText(await api('openEmbed', { id: n.attrs.embedId })) };
      } catch { return gap(gapFor(n)!); }
    }
    // A flashcard keeps its pictures and recordings by field, some as web addresses. One that can’t be fetched is
    // left off its card.
    async function flashcards(deck: any, space: string) {
      const held = new Set((deck.cfg?.fields ?? []).filter((f: any) => ['image', 'audio'].includes(f.type)).map((f: any) => f.id));
      return { ...deck, cards: await Promise.all(deck.cards.map(async (c: any) => ({ ...c, f: Object.fromEntries(await Promise.all(Object.entries(c.f || {}).map(async ([k, v]) => {
        if (typeof v !== 'string' || !held.has(k) || !/^(https?:|media:|data:)\S+$/.test(v)) return [k, v];
        try { return [k, await embed(v, space)]; } catch (e) {
          if (e instanceof CantDownload) throw e;
          if (!gaps.some((g) => g.task === here && g.what.startsWith('Flashcards'))) gaps.push({ task: here, what: 'Flashcards: a picture or recording', say: 'We couldn’t add some pictures or recordings to the file, so the cards show their words.' });
          return [k, null];
        }
      }))) }))) };
    }
    return node;
  };

  // Several tasks at once. What is missing is still listed in the lesson’s own order.
  const done = await atOnce(tasks, async (t) => {
    const missing: OfflineGap[] = [], node = reading(t.title || 'Untitled task', missing);
    const kind = t.kind === 'section' ? 'section' as const : 'task' as const;
    const [content, instrDoc] = kind === 'section' ? [null, null] : await Promise.all([node(t.content || { type: 'doc' }, lesson.space), t.instrDoc ? node(t.instrDoc, lesson.space) : null]);
    const task: OfflineTask = {
      id: String(t.id), kind, title: t.title, instructions: t.instructions || '', content: content ?? { type: 'doc' }, ...(instrDoc ? { instrDoc } : {}),
      layout: t.layout as OfflineTask['layout'], colScroll: t.colScroll, gaps: gapLength(t.print?.gap), ylIcon: t.ylIcon as OfflineTask['ylIcon'], identity: t.identity ?? null, anchor: t.anchor ?? null, family: t.family ?? null, variant: t.variant ?? null,
    };
    return { task, missing };
  }, 6);
  const ready = done.map((r) => r.task), gaps = done.flatMap((r) => r.missing);

  // Everything the AI voice says goes in the file. What can't be had is listed, and never said by the device instead.
  const voices: Record<string, string> = {}, silent: string[] = [];
  for (const t of ready) {
    const got = await voicesFor([...saysIn(t.content), ...saysIn(t.instrDoc)], embed, lesson.space);
    Object.assign(voices, got.voices); silent.push(...got.missing);
    if (got.missing.length) gaps.push({ task: t.title || 'Untitled task', what: 'Sound', say: `We couldn’t get the sound for ${got.missing.length === 1 ? `“${short(got.missing[0])}”` : `${got.missing.length} words or sentences`}. You can say the words aloud.` });
  }

  const person = auth.currentUser ? (await getDoc(doc(db, 'users', auth.currentUser.uid)).catch(() => null))?.data() : undefined;
  const style = lessonStyleOf(lesson.look), work = credit(hubShare(tasks)), colour = theme(lesson.themeColor).accent;
  const signed = work.by.split(' · Made with ELT Suite')[0], all = JSON.stringify(ready);
  const data: OfflinePackage = {
    id: Math.random().toString(36).slice(2, 10), title: lesson.title, made: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }),
    ...(lesson.className ? { className: lesson.className } : {}), ...(lesson.level ? { level: lesson.level } : {}),
    tasks: ready, lessonStyle: style, themeColor: lesson.themeColor, density: densityOf(lesson.look),
    cover: await coverMarkup(lesson.cover, lesson.space).then(ownPicture), credit: work, gaps, ...(lesson.training ? { training: true } : {}), ...(lesson.terms && JSON.stringify(lesson.terms) !== JSON.stringify(defaultTerms()) ? { terms: lesson.terms } : {}),
    games: await gamePictures(all, miniLookOf(lesson.look)), voices,
    textScale: TEXT_SCALE[(person?.textSize || 'M') as TextSize] || 1, reading: person?.reading || {},
    displayTheme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
  };
  const [[js, css], faces] = await Promise.all([Promise.all(['player.js', 'style.css'].map(part)), letters(all, style, person?.reading?.font === 'clear')]);
  const parts = ready.filter((t) => t.kind === 'task' && (!t.family || t.family === t.id));
  const html = offlineHtml({
    data: allInWords(data), assets, js, css: css.replace(/@font-face\s*\{[^}]*\}/g, ''), faces: faces.first, moreFaces: faces.rest,
    cover: { title: inWords(data.title), kicker: inWords([data.className, data.level].filter(Boolean).join(' · ')), by: signed === 'Prepared' ? '' : signed, art: data.cover, style, colour, counts: { parts: parts.length, questions: parts.reduce((n, t) => n + questionCount(t.content), 0) } },
  });
  return { name: fileNameOf(lesson.title, 'Lesson'), html, warnings: gaps.map((g) => `${g.what} in “${g.task}”`), silent };
}

const short = (s: string) => (s.length > 60 ? s.slice(0, 58).trimEnd() + '…' : s);

// What only the lesson on screen uses of a task, which the exports to paper leave out.
type OnScreen = Pick<OfflineTask, 'identity' | 'anchor' | 'colScroll'> & { /** In a test: no scripts in the file. */ test?: boolean };
type Lesson = { title: string; tasks: (ExportTask & OnScreen)[]; space: string; className: string; level: string; themeColor?: string; cover?: string | null; training: boolean; terms?: Terms; look: { lessonStyle?: unknown; density?: unknown } };
async function read(source: { doc?: SharedDoc; lesson?: ClassLesson }): Promise<Lesson> {
  if (source.lesson) {
    const { classId, itemId } = source.lesson, [{ title, tasks: gathered }, rows, cls, item] = await Promise.all([gatherLesson(classId, itemId), getDocs(tasksCol(classId, itemId)), getDoc(doc(db, 'classes', classId)), getDoc(doc(db, 'classes', classId, 'items', itemId))]);
    const c = cls.data(), look = new Map(rows.docs.map((d) => [d.id, d.data()]));
    const tasks = gathered.map((t) => { const { identity, anchor, colScroll, exam } = look.get(String(t.id)) ?? {}; return { ...t, identity, anchor, colScroll, ...(exam || item.get('type') === 'exam' ? { test: true } : {}) }; });
    return { title, tasks, space: classId, className: String(c?.name ?? ''), level: String(c?.level ?? ''), themeColor: c?.themeColor, cover: c?.cover, training: c?.kind === 'training', terms: termsOf(c), look: { lessonStyle: c?.lessonStyle, density: item.data()?.density } };
  }
  if (source.doc?.kind !== 'lesson') throw new CantDownload('Choose one lesson.');
  const { id } = source.doc, [rows, file] = await Promise.all([getDocs(query(collection(db, 'sharedDocs', id, 'tasks'), orderBy('order'))), getDoc(doc(db, 'sharedDocs', id))]);
  return { title: source.doc.title, tasks: rows.docs.map((d) => ({ ...(d.data() as ExportTask & OnScreen), id: d.id })), space: lessonSpace(id, String(file.get('owner') ?? '')), className: '', level: '', training: false, look: file.data() ?? {} };
}

/** An uploaded cover comes as an address; in the file it is the picture itself. */
async function ownPicture(markup: string): Promise<string> {
  const src = /^<img src="([^"]+)"/.exec(markup)?.[1];
  if (!src || src.startsWith('data:')) return markup;
  return fetched(src.replace(/&amp;/g, '&')).then(dataUrl).then((d) => `<img src="${d}" alt="">`, () => coverMarkup(null, ''));
}

/** The picture each minigame in the lesson stands on before it starts. */
async function gamePictures(all: string, usual: ReturnType<typeof miniLookOf>): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  if (!all.includes('"miniGame"')) return out;
  const [{ pictureOf }, { lookOf }] = await Promise.all([import('../minigames/worlds'), import('../minigames/model')]);
  for (const [, mini] of all.matchAll(/"mini":(\{"game":"[^"]+"[^{[]*)/g)) {
    const game = /"game":"([^"]+)"/.exec(mini)![1] as Parameters<typeof pictureOf>[0], own = /"look":"(young|adult)"/.exec(mini)?.[1] as typeof usual | undefined, look = lookOf({ game, look: own }, usual);
    const url = pictureOf(game, look);
    if (url) out[`${game}:${look}`] = await fetched(url).then(dataUrl).catch(() => '');
  }
  return out;
}

/** The letters the lesson uses, inside the file: those of the cover first. A file can’t ask the website for them. */
async function letters(all: string, style: OfflinePackage['lessonStyle'], clear: boolean): Promise<{ first: string; rest: string }> {
  const own = [face('Fraunces', '/fonts/Fraunces.ttf', 'font-weight:100 900'), face('Karla', '/fonts/Karla.ttf', 'font-weight:100 900')];
  const lesson = lessonFonts().match(FACE) ?? [], of = (name: string) => lesson.filter((f) => f.includes(name));
  const atkinson = of('Atkinson'), playpen = of('Playpen'), young = style === 'young';
  const rest = [
    ...of('Lesson IPA'),
    ...(style === 'exam' ? of('Exam Sans') : []),
    ...(clear ? atkinson : []),
    ...(young || all.includes('Kalam') ? of('Kalam') : []),
    // Headlines and handwriting of the reading texts, equations, and the games’ round letters.
    ...(/"textBoxPart"|"style":"(?:feature|cutting|review|postcard)"/.test(all) ? readingCss.match(FACE) ?? [] : []),
    ...(all.includes('"equation"') ? [face('"STIX Two Math"', '/fonts/math/stix-two-math.woff2')] : []),
    ...(/"miniGame"|"(?:goFish|gofish|fish)"/i.test(all) ? [face('"Lilita One"', '/fonts/lilita/LilitaOne-Regular.ttf')] : []),
  ];
  const [first, more] = await Promise.all([inside(young ? playpen : style === 'exam' ? [] : own), inside(young || style === 'exam' ? [...own, ...rest] : rest)]);
  return { first, rest: more };
}

/** Makes the file and saves it: a lesson or a game. What it gives back is for the teacher to read. */
export async function downloadOfflineLesson(source: OfflineSource): Promise<string> {
  const what = isGame(source) ? 'game' : 'lesson';
  try {
    let file = await makeOfflineFile(source);
    // Asked before anything is saved: the file is silent there, for good.
    while (file.silent.length) {
      const many = file.silent.length, go = await askChoice(`We couldn’t get the sound for ${many === 1 ? `“${short(file.silent[0])}”` : `${many} words or sentences`} in this ${what}. Nobody will hear ${many === 1 ? 'that part' : 'those parts'} in the file.`, { ok: 'Try again', alt: 'Download without the sound', ...(many > 1 ? { list: file.silent.slice(0, 6).map(short) } : {}) });
      if (go === 'cancel') return '';
      if (go === 'alt') break;
      file = await makeOfflineFile(source);
    }
    const n = file.warnings.length;
    saveOfflineFile(file);
    if (what === 'game') return n ? `Your game is downloaded, but we couldn’t add ${file.warnings.join(' or ')}. Check your connection, then download it again.` : '';
    return !n ? '' : `Your lesson is downloaded. ${n === 1 ? `One thing in it needs the internet: ${file.warnings[0]}` : `${n} things in it need the internet: ${file.warnings.slice(0, 3).join('; ')}${n > 3 ? ` and ${n - 3} more` : ''}`}. You’ll see a note in the task and a list under “About this lesson”.`;
  } catch (e) {
    return e instanceof CantDownload ? e.message : `We couldn’t download the ${what}. Check your connection and try again. Your ${what} is still here.`;
  }
}
