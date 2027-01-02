import { saidOr } from '../lib/saidOr';
import { lessonSpace } from '../lib/media';
import { lessonPrinted } from '../schwa/hooks';
import { notice } from '../schwa/store';
import { VersionSign } from './Identity';
import { useEffect, useMemo, useRef, useState } from 'react';
import { gatherLesson } from '../lib/transfer';
import type { ExportTask } from '../lib/textformat';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { flattenWithSections, lessonDocx, mediaNumbers, printedVersions, saveBlob, type Density, type MediaInfo, type Paper, type WsItem } from '../lib/worksheet';
import { densityOf, saveDensity } from '../lib/density';
import { DensityControl } from './DensityControl';
import { sheetPictures, sheetSounds } from '../lib/sheetMedia';
import { CODE_DRAWING, hasLessonCode, makeLessonCode } from '../lib/lessonCode';
import { lessonStyleOf } from '../lib/lessonStyle';
import { allVersionsHtml, onlyPage, worksheetHtml } from '../lib/worksheetHtml';
import { theme } from '../lib/themes';
import { coverMarkup } from './Covers';
import { Loader } from './Loader';
import { WinActions, Window } from './Window';
import type { ClassDoc, Item } from '../lib/classes';
import { PdfPreview } from './PdfPreview';
import { PrintPreview } from './PrintPreview';
import { PrintChoice, PrintTick } from './PrintChoices';
import { pdfName, worksheetPdf } from '../lib/pdfMake';


// A learner's own copy (Class settings → Printing): their tasks and versions, their answers,
// and the answer key only when the class allows it (firestore.rules checks this too).
export type LearnerCopy = { load: () => Promise<{ title: string; tasks: ExportTask[] }>; key: boolean };

// Print a lesson: the settings on the left, the pages as they will print on the right. Every task learners
// can see prints, with its worksheets. A PDF and a Word file are made from the same settings.
export function WorksheetDialog({ classId, itemId, learner, onClose }: { classId: string; itemId: string; learner?: LearnerCopy; onClose: () => void }) {
  const [lesson, setLesson] = useState<{ title: string; tasks: ExportTask[] } | null>(null);
  const [header, setHeader] = useState(true);
  const [key, setKey] = useState(!learner);
  // A learner chooses whether their own answers are written in.
  const [mine, setMine] = useState(false);
  const [notes, setNotes] = useState(false);
  const [qr, setQrState] = useState(() => {
    try {
      return localStorage.getItem('ll.qr') !== 'off';
    } catch {
      return true;
    }
  });
  const setQr = (v: boolean) => {
    setQrState(v);
    try {
      localStorage.setItem('ll.qr', v ? 'on' : 'off');
    } catch {
      /* fine */
    }
  };
  const [busy, setBusy] = useState('');
  const [exportError, setExportError] = useState('');
  const paper: Paper = 'A4'; // every export is A4
  // Asked on every print screen: colour, or black and white drawn for photocopiers.
  const [mono, setMonoState] = useState(() => { try { return localStorage.getItem('print-colour') === 'mono'; } catch { return false; } });
  const setMono = (v: boolean) => { setMonoState(v); try { localStorage.setItem('print-colour', v ? 'mono' : 'colour'); } catch { /* the choice is a convenience */ } };
  const [cls, setCls] = useState<ClassDoc | null>(null);
  const [item, setItem] = useState<Item | null>(null);
  // Density, one choice for the lesson (also in the Paper view, and it sets the lesson on screen too): Cozy is one column, Dense two
  // columns placed closer together. A learner prints the lesson as their teacher set it.
  const [density, setDensityState] = useState<Density>('cozy');
  const setDensity = (d: Density) => {
    if (d === 'dense') notice(['dense']);
    setDensityState(d);
    saveDensity(classId, itemId, d).catch(() => setExportError('We couldn’t save the density. This print uses it, but you’ll need to choose it again next time.'));
  };
  const dense = density === 'dense';
  const columns = dense ? (2 as const) : (1 as const);
  const [marks, setMarks] = useState(true);
  // Text size and a clearer (dyslexia-friendly) font, for this print only: larger pages for one learner are never the next class
  // set by chance. A learner's own copies stay as they chose them, on their device.
  const kept = (k: string) => { try { return learner ? localStorage.getItem(k) : null; } catch { return null; } };
  const keep = (k: string, v: string) => { try { if (learner) localStorage.setItem(k, v); } catch { /* the choice is a convenience */ } };
  const [size, setSizeState] = useState<'standard' | 'large' | 'xl'>(() => { const v = kept('ll.wsSize'); return v === 'large' || v === 'xl' ? v : 'standard'; });
  const setSize = (v: 'standard' | 'large' | 'xl') => (setSizeState(v), keep('ll.wsSize', v));
  const [clear, setClearState] = useState(() => kept('ll.wsClear') === '1');
  const setClear = (v: boolean) => (setClearState(v), keep('ll.wsClear', v ? '1' : '0'));
  // A class set needs its learners' pages once each, and the teacher's pages once: each can be printed without the other.
  const [pages, setPages] = useState<'all' | 'learners' | 'teacher' | 'one'>('all');
  const [at, setAt] = useState(1); // the page in the preview, for This page
  const [loadError, setLoadError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    setLoadError('');
    (learner ? learner.load() : gatherLesson(classId, itemId))
      .then(setLesson)
      .catch((e) => {
        console.error(e);
        setLoadError(
          learner ? 'We couldn’t get the lesson ready to print. Check your connection and try again.'
          : (e as { code?: string }).code === 'permission-denied'
            ? 'We couldn’t read the tasks. If you’re viewing the lesson as a learner in another tab, close that tab and try again.'
            : 'We couldn’t load the tasks. Check your connection and try again.',
        );
      });
  }, [classId, itemId, attempt]); // eslint-disable-line react-hooks/exhaustive-deps
  // Pictures and sound: a class's own, or for a lesson file its owner's.
  const [media, setMedia] = useState(classId.startsWith('file:') ? '' : classId);
  useEffect(() => {
    // A lesson file has no class: its own style, and the lesson type it becomes in a class.
    if (classId.startsWith('file:')) {
      getDoc(doc(db, 'sharedDocs', classId.slice(5))).then((d) => d.exists() && (setMedia(lessonSpace(d.id, String(d.get('owner') ?? ''))), setDensityState(densityOf(d.data())), setCls({ id: classId, lessonStyle: d.get('lessonStyle') } as unknown as ClassDoc), setItem({ id: d.id, title: String(d.get('title') ?? ''), type: d.get('ltype') ?? 'lesson', mode: d.get('mode') } as Item)), () => {});
      return;
    }
    getDoc(doc(db, 'classes', classId)).then((d) => d.exists() && setCls({ id: d.id, ...(d.data() as Omit<ClassDoc, 'id'>) }), () => {});
    getDoc(doc(db, 'classes', classId, 'items', itemId)).then((d) => d.exists() && (setItem({ id: d.id, ...(d.data() as Omit<Item, 'id'>) }), setDensityState(densityOf(d.data()))), () => {});
  }, [classId, itemId]);
  const isExam = item?.type === 'exam' && !learner;
  const withKey = key && (!learner || learner.key);
  const look = () => ({ ...(which === 'teacher' ? { lesson: false, sheets: [] as string[] } : {}), lessonStyle: lessonStyleOf(cls), mono, header, key: withKey && which !== 'learners', notes: notes && !learner && which !== 'learners', qr, paper, columns, density, size, clear, exam: isExam, minutes: item?.type === 'exam' ? item.exam?.minutes : null, marks: isExam && marks, accent: theme(cls?.themeColor).accent, className: cls?.name ?? '', level: cls?.level ?? '', learner: !!learner });
  // Every task learners can see prints: there is no list of tasks to choose from.
  const visible = (lesson?.tasks ?? []).map((t, i) => ({ t, i })).filter(({ t }) => t.kind !== 'section' && !t.hidden && t.print?.show !== 'screen');
  // Learner versions: a whole lesson for each version ticked, all of them to begin with. The A lesson holds
  // every task's A version, the B lesson its B version, and so on. A task with no versions, or without that
  // letter, prints its A version. A learner's tasks are already their own versions.
  const sets = useMemo(() => (learner ? [{ ids: new Set(visible.map((x) => x.i)) } as { letter?: string; ids: Set<number> }] : printedVersions(lesson?.tasks ?? [])), [lesson]); // eslint-disable-line react-hooks/exhaustive-deps
  const versioned = sets.length > 1, letters = sets.map((s) => s.letter ?? 'A');
  const [left, setLeft] = useState<Set<string>>(new Set()); // the versions not ticked
  const picked = versioned ? letters.filter((L) => !left.has(L)) : [];
  const flip = (L: string) => setLeft((was) => { const n = new Set(was); if (!n.delete(L)) n.add(L); return n; });
  const inWords = picked.join(', ').replace(/, ([^,]*)$/, ' and $1');
  const wsTitle = lesson ? [lesson.title, inWords].filter(Boolean).join(' · ') : '';
  // A learner prints their answers only when they choose to.
  const source = () => (learner && !mine ? lesson!.tasks.map((t) => ({ ...t, mine: null })) : lesson!.tasks);
  // What prints: one lesson, or one for each version ticked.
  const versionsNow = (): { letter?: string; items: WsItem[] }[] =>
    (versioned ? sets.filter((s) => picked.includes(s.letter!)) : sets)
      .map((v) => ({ letter: v.letter, items: flattenWithSections(source(), v.ids, lessonStyleOf(cls)) }))
      .filter((v) => v.items.some((x) => x.kind === 'task'));
  // Whether any page is the teacher's own: answers or scripts with the key, notes or how to play with the notes.
  const own = useMemo(() => !learner && !!lesson && (key || notes) && versionsNow().some((v) => v.items.some((x) => x.kind === 'task' && ((key && (x.task.answers.some((a) => a.text.trim()) || !!x.task.media?.length)) || (notes && (!!x.task.notes?.trim() || !!x.task.activities?.length))))), [lesson, key, notes, left, cls]); // eslint-disable-line react-hooks/exhaustive-deps
  const which = own || pages === 'one' ? pages : 'all', one = pages === 'one';
  const nothing = !visible.length || (versioned && !picked.length);

  const [cover, setCover] = useState('');
  useEffect(() => {
    if (cls) coverMarkup(cls.cover, media).then(setCover, () => setCover(''));
  }, [cls, media]);
  // Pictures and sounds are read once for the same tasks, however often a setting changes.
  const read = useRef(new Map<string, Promise<[Awaited<ReturnType<typeof sheetPictures>>, Awaited<ReturnType<typeof sheetSounds>>]>>());
  const pictures = (items: WsItem[]) => {
    const of = [media, attempt, mine, ...picked].join();
    let got = read.current.get(of);
    if (!got) {
      got = Promise.all([sheetPictures(media, items), sheetSounds(media, items)]);
      read.current.set(of, got);
      got.catch(() => read.current.delete(of));
    }
    return got;
  };
  // The lesson's one QR code. Without it the pages still print: each task says Listening 1, Video 1.
  const lessonCode = async (items: WsItem[]) => {
    if (!qr || !hasMedia || !hasLessonCode(media)) return null;
    try {
      return await makeLessonCode({ classId: media, itemId, title: lesson!.title, accent: theme(cls?.themeColor).accent, items });
    } catch (e) {
      console.error(e);
      setExportError('We couldn’t make the QR code, so these pages don’t have one. Check your connection and try again.');
      return null;
    }
  };
  const has = (type: string) => !!lesson && new RegExp(`"type":"(${type})"`).test(JSON.stringify(lesson.tasks));
  const hasSound = has('media|inlineMedia'), hasGames = has('miniGame'), hasMedia = hasSound || hasGames;
  // A lesson in My Files has no code for the whole lesson, so each game has the code of its own link. The preview only draws
  // where it goes: a link is made when the pages print.
  const gameCodes = async (items: WsItem[], preview: boolean): Promise<Record<string, MediaInfo>> => {
    const games = hasLessonCode(media) || !qr ? [] : Object.values(mediaNumbers(items)).filter((m) => m.mini && m.taskId);
    if (!games.length) return {};
    if (preview) return Object.fromEntries(games.map((g) => [g.id, { ...CODE_DRAWING, title: g.title, video: false, script: [] }]));
    const { miniPaperCodes } = await import('../minigames/share');
    const codes = await miniPaperCodes(games.map((g) => ({ id: g.id, title: g.title, place: { docId: classId.slice(5), taskId: g.taskId, gameId: g.id } })));
    if (games.some((g) => !codes[g.id])) setExportError('We couldn’t make a QR code for every game. Check your connection and try again.');
    return codes;
  };
  // The pages to print, make a PDF of or preview. The preview draws the code's place: a real code is
  // made only when something is printed or downloaded.
  const sheetHtml = async (preview = false) => {
    const versions = versionsNow(), every = versions.flatMap((v) => v.items);
    const [[media_, sounds], code] = await Promise.all([pictures(every), preview ? (qr && hasMedia && hasLessonCode(media) ? CODE_DRAWING : null) : lessonCode(every)]);
    const opts = { ...look(), cover, origin: location.origin, media: media_, sounds: { ...sounds, ...(await gameCodes(every, preview)) }, code };
    const html = versioned ? allVersionsHtml(lesson!.title, versions.map((v) => ({ letter: v.letter!, items: v.items })), opts) : worksheetHtml(lesson!.title, versions[0]?.items ?? [], opts);
    return one && !preview ? onlyPage(html, at) : html;
  };
  const print = async () => {
    // Open the window straight away (inside the click), then fill it once the pictures are read.
    const w = window.open('', '_blank');
    if (!w) return setBusy('Your browser blocked the print window. Allow pop-ups for this site.');
    setExportError('');
    const html = await sheetHtml();
    (w as unknown as { __autoPrint: boolean }).__autoPrint = true; // the page prints itself once it is laid out
    w.document.write(html);
    w.document.close();
    w.focus();
    lessonPrinted({ dense, plain: !learner && !clear && size === 'standard' && lessonStyleOf(cls) !== 'young' }, { path: location.pathname });
  };
  // A real PDF, opened in the viewer, to save in Files or download.
  const [preview, setPreview] = useState<{ bytes: Uint8Array; name: string } | null>(null);
  const makePdf = async () => {
    setExportError('');
    setBusy('Making the PDF…');
    try {
      const bytes = await worksheetPdf(await sheetHtml(), paper);
      lessonPrinted({ dense, plain: !learner && !clear && size === 'standard' && lessonStyleOf(cls) !== 'young' }, { path: location.pathname });
      setPreview({ bytes, name: pdfName(wsTitle, cls?.name, isExam ? 'Exam' : 'Worksheet', learner && mine && 'with my answers', one ? `page ${at}` : which === 'teacher' ? 'for the teacher' : withKey && which !== 'learners' && (learner ? 'with the answer key' : 'with answers')) });
      setBusy('');
    } catch (e) {
      console.error(e);
      setExportError('We couldn’t make the PDF. ' + saidOr(e, 'Check your connection and try again.'));
      setBusy('');
    }
  };
  const docx = async () => {
    setExportError('');
    setBusy('Making the Word file…');
    try {
      // Word makes a file for each version.
      for (const v of versionsNow()) {
        const title = [lesson!.title, v.letter].filter(Boolean).join(' · ');
        const [media_, sounds] = await pictures(versionsNow().flatMap((x) => x.items));
        saveBlob(`${title.replace(/[^\w\- ]+/g, '').replace(/ +/g, ' ').trim() || 'Worksheet'}.docx`, await lessonDocx(title, v.items, { ...look(), media: media_, sounds: { ...sounds, ...(await gameCodes(v.items, false)) }, code: await lessonCode(v.items) }));
      }
      setBusy('');
    } catch (e) {
      setExportError('We couldn’t make the Word file. ' + saidOr(e, 'Check your connection and try again.'));
      setBusy('');
    }
  };
  const tick = (label: string, on: boolean, set: () => void, about?: string) => <PrintTick label={label} about={about} on={on} onChange={set} />;
  const ready = !!lesson && !loadError && visible.length > 0;
  return (
    <>
      <Window steady title="Worksheet" className="ws-dialog" bodyClassName={ready ? 'wn-split' : ''} contained onClose={onClose}>
        {loadError ? (
          <>
            <span className="load-error">{loadError}</span>
            <WinActions>
              <button type="button" className="btn primary" onClick={() => setAttempt((a) => a + 1)}>
                Try again
              </button>
            </WinActions>
          </>
        ) : !lesson ? (
          <Loader label="Getting the tasks ready" />
        ) : !visible.length ? (
          <span className="load-error">{learner ? 'There’s nothing in this lesson to print yet.' : lesson.tasks.some((t) => t.kind !== 'section') ? 'Every task here is hidden from learners, so there’s nothing to print. Show a task first.' : 'This lesson has no tasks yet.'}</span>
        ) : (
          <>
            <div className="ws-set">
              {versioned && (
                <fieldset className="ws-group">
                  <legend>Versions</legend>
                  <div className="ws-vers">
                    {letters.map((L) => (
                      <label key={L} className="ws-tick">
                        <input type="checkbox" checked={!left.has(L)} onChange={() => flip(L)} aria-label={`Version ${L}`} />
                        <span aria-hidden="true">Version <VersionSign v={L} /></span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}
              <fieldset className="ws-group">
                <legend>Pages</legend>
                <PrintChoice name={one ? `Page ${at}` : 'Print'} said="Which pages to print" value={which} set={setPages} all={own ? [['all', 'All'], ['learners', 'Learners’'], ['teacher', 'Yours'], ['one', 'This page']] : [['all', 'All'], ['one', 'This page']]} />
              </fieldset>
              <fieldset className="ws-group">
                <legend>Look</legend>
                {!learner && <DensityControl value={density} onChange={setDensity} />}
                <PrintChoice name="Colour" said="Print in colour or black and white" value={mono} set={setMono} all={[[false, 'Colour'], [true, 'Black and white']]} />
                <PrintChoice name="Text size" said="Text size" value={size} set={setSize} all={[['standard', 'Standard'], ['large', 'Large'], ['xl', 'Extra large']]} />
                {tick('Clearer font', clear, () => setClear(!clear), 'Easier to read with dyslexia.')}
              </fieldset>
              <fieldset className="ws-group">
                <legend>Include</legend>
                {learner && tick('My answers', mine, () => setMine((v) => !v))}
                {tick('Name box in the header', header, () => setHeader((v) => !v))}
                {(!learner || learner.key) && tick('Answer key on a separate page', key, () => setKey((v) => !v))}
                {!learner && tick('Teacher’s notes', notes, () => setNotes((v) => !v), key ? 'With the answers, and how to play each activity.' : 'Your notes, and how to play each activity.')}
                {isExam && tick('Mark boxes and a total', marks, () => setMarks((v) => !v))}
                {(hasLessonCode(media) ? hasMedia : hasGames) && tick(`QR code for ${!hasGames ? 'sound and video' : hasSound && hasLessonCode(media) ? 'sound, video and games' : 'games'}`, qr, () => setQr(!qr), learner ? 'Play them on a phone.' : 'Learners play them on a phone.')}
                {hasSound && !hasLessonCode(media) && <span className="hint">This lesson is in My Files, so its sounds and videos have no QR code. Add it to a class to print one.</span>}
              </fieldset>
              {exportError && <span className="load-error" role="alert">{exportError}</span>}
            </div>
            <PrintPreview onPage={setAt} draw={() => sheetHtml(true)} on={nothing ? '' : JSON.stringify([picked, mine, attempt, media, cover.length, look()])} />
            <WinActions note={busy}>
              {!learner && (
                <button type="button" className="btn" disabled={nothing || !!busy || which === 'teacher' || one} onClick={docx} data-tip={one ? 'Choose All under Pages for a Word file.' : which === 'teacher' ? 'Choose All or Learners’ under Pages for a Word file.' : picked.length > 1 ? 'A Word file for each version. Activities like board games are only in the PDF.' : 'Activities such as board games are only in the PDF.'}>
                  Word file (.docx)
                </button>
              )}
              <button type="button" className="btn" disabled={nothing || !!busy} onClick={() => void makePdf()}>
                PDF
              </button>
              <button type="button" className="btn primary" disabled={nothing || !!busy} onClick={print}>
                Print
              </button>
            </WinActions>
          </>
        )}
      </Window>
      {preview && <PdfPreview bytes={preview.bytes} name={preview.name} onClose={() => setPreview(null)} />}
    </>
  );
}
