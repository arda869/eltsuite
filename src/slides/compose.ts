// A lesson's tasks as slides: a title, a slim slide for each section, then each task with its number and
// instruction, split over as many slides as it needs, each followed by the same slide with its answers.
import { keyLines, type WsItem, type WsTask, type Run } from '../lib/worksheet';
import { taskNumbers } from '../lib/worksheetHtml';
import { isLevel, versionLetter } from '../lib/identity';
import type { LessonStyle } from '../lib/lessonStyle';
import { creditLines, CREDITS_TITLE, type CreditLine } from '../lib/pictureCredits';
import type { CardLook } from './look';
import { CARD, LEAST, mix, readable, SLIDE, themeFor, themeOf, type Deck, type El, type LeftOut, type Para, type Slide, type Theme } from './deck';
import { heightOf, linesOf, textOf, widest } from './text';
import { EMBED_FONTS } from './fonts';
import { drawPage, pagesOf, type Page } from './pages';
import { disc, gapOf, plainRuns, say, small, textEls, type Ctx, type Pic, type Unit } from './pieces';
import { unitsOf } from './units';

export type Answers = 'slides' | 'notes' | 'none';
export type SlideOptions = {
  title: string; className?: string; level?: string; accent: string; style: LessonStyle;
  answers: Answers; notes: boolean; /** One version's letter, or every version on slides of its own. */ version?: string;
  /** The card as the page has it (lookOnScreen). Without it, as look.ts says. */ look?: CardLook; dense?: boolean; /** Written in the lesson's own fonts, which the file then carries. */ embed?: boolean;
  /** The drawings beside the names of activities, by the activity's id, and of what to do in a young learners' task (`do:write`). */ icons?: Record<string, Pic>;
  cover?: Pic | null; logo?: (Pic & { name: string }) | null;
} & Pick<Ctx, 'pics' | 'sounds' | 'games' | 'draw'>;

/** One of the lesson's pixels in a task's head, in inches: the head has one size, whatever the size of the text. */
const headPx = (th: Theme) => (th.style === 'young' ? 24 : 22.4) / Math.max(15, th.look.instr.size) / 72;
/** Where the words of a task start and how far down they go: as far in from the edge as its title. */
export const inside = (th: Theme) => { const x = CARD.x + th.look.head.pad[1] * headPx(th); return { x, w: SLIDE.w - x * 2, foot: CARD.y + CARD.h - 0.42 }; };

/** The tasks these choices show: a version of each task that has several, or every one. */
export function chosen(items: WsItem[], version?: string): WsItem[] {
  if (!version) return items;
  const has = new Map<string, Set<string>>();
  for (const i of items) if (i.kind === 'task' && i.task.family) (has.get(i.task.family) ?? has.set(i.task.family, new Set()).get(i.task.family)!).add(letterOf(i.task));
  return items.filter((i) => i.kind !== 'task' || !i.task.family || has.get(i.task.family)!.size < 2 || letterOf(i.task) === (has.get(i.task.family)!.has(version) ? version : 'A'));
}
const letterOf = (t: WsTask) => versionLetter(t.variant) || 'A';
const familySize = (items: WsItem[], t: WsTask) => (t.family ? items.filter((i) => i.kind === 'task' && i.task.family === t.family).length : 1);

type Head = { els: El[]; top: number };
/** The card of a task, with its title and instruction, as learners see it. */
function headOf(th: Theme, t: WsTask, no: number, version: string | null, part: string, mode: 'ask' | 'answers', icons: SlideOptions['icons']): Head {
  const { look } = th, P = headPx(th), { x, w } = inside(th), [pt, , pb] = look.head.pad, young = th.style === 'young', exam = th.style === 'exam', over: El[] = [];
  // At the right of the title: the answers, or which part of a long task this is.
  const says = [say(th, mode === 'answers' ? 'Answers' : part, LEAST, mode === 'answers' ? { bold: true, color: th.accent, align: 'center' } : { color: th.soft, align: 'right' })], aw = mode === 'answers' || part ? widest(says) + (mode === 'answers' ? 0.36 : 0.05) : 0;
  let y = CARD.y + pt * P;
  if (aw) over.push(...textEls(mode === 'answers' ? 'Answers' : 'Part', says, { x: x + w - aw, y: y - 0.03, w: aw, h: 0.38 }, th, { valign: 'middle', ...(mode === 'answers' ? { shape: exam ? 'rect' : 'round', radius: 0.19, fill: th.tint2 } : {}) }));
  const row = (h: number, els: El[]) => { over.push(...els); y += h; };
  if (version) {
    const said = [say(th, version, LEAST, { bold: true, color: th.accent })], d = 0.1, bw = widest(said) + 0.48;
    row(0.36 + 7 * P, [...textEls('Version', said, { x, y, w: bw, h: 0.36 }, th, { shape: exam ? 'rect' : 'round', radius: 0.18, fill: mix(th.card, th.bright, 0.12), line: mix(th.card, th.bright, 0.3), lw: 1, valign: 'middle', pad: [0, 0.1, 0, 0.32] }), { k: 'shape', name: 'Version dot', shape: 'ellipse', x: x + 0.14, y: y + 0.18 - d / 2, w: d, h: d, fill: th.bright }]);
  }
  if (t.identity?.name) {
    const color = readable(t.identity.colour || th.bright, look.head.from, 4.6), icon = icons?.[t.identity.id], iw = icon ? 0.38 : 0, size = LEAST;
    row(0.34, [...(icon ? [{ k: 'pic' as const, name: 'Kind of activity', x, y: y + 0.015, w: 0.29, h: 0.29, data: icon.data, alt: '' }] : []), ...textEls('Activity', [say(th, t.identity.name.toUpperCase(), size, { bold: true, color, track: size * 0.07 })], { x: x + iw, y, w: w - iw - aw - 0.2, h: 0.32 }, th, { valign: 'middle' })]);
  }
  if (exam) {
    const label1 = [say(th, `PART ${no}`, 19, { bold: true, color: '#ffffff', track: 1.8, align: 'center' })], lw = widest(label1) + 0.3, many = Math.max(0, ...t.answers.flatMap((a) => [a.n ?? 0, Number(/–(\d+)$/.exec(a.label ?? '')?.[1] ?? 0)]));
    row(0.42 + 6 * P, [...textEls('Task number', label1, { x, y, w: lw, h: 0.42 }, th, { shape: 'rect', fill: th.strong, valign: 'middle' }), ...(many ? textEls('Questions', [say(th, many === 1 ? 'Question 1' : `Questions 1–${many}`, 21, { bold: true })], { x: x + lw + 0.18, y, w: 4, h: 0.42 }, th, { valign: 'middle' }) : [])]);
  }
  const ts = Math.round(look.title.size * P * 72), tf = look.title.face === 'label' ? th.label : th.read, disc1 = young ? 34 * P : 0, tx = x + (disc1 ? disc1 + 12 * P : 0), tw = w - (tx - x) - (!version && !t.identity?.name && !exam ? 1.4 : 0);
  const title = fitted(th, t.title, ts, tw, tf);
  if (title) {
    const paras = [{ ...say(th, title, ts, { face: tf, bold: true, color: look.title.color }), lead: Math.round(ts * 1.3) }], h = Math.max(paras[0].lead / 72, disc1);
    if (young) over.push({ ...(disc(th, String(no), x + disc1 / 2, y + h / 2, disc1, { fill: th.strong, color: '#ffffff', size: Math.round(18 * P * 72) }) as Extract<El, { k: 'text' }>), name: 'Task number' });
    row(h, textEls('Task title', paras, { x: tx, y, w: tw, h }, th, { valign: 'middle' }));
  }
  const instr = instructionOf(t);
  if (instr) {
    if (title) y += look.head.gap * P;
    // Young learners: a picture of what to do, before the words.
    const doing = (t.icons ?? []).flatMap((a) => icons?.['do:' + a] ?? []), d = (doing[0]?.w ?? 0) * P, dx = doing.length * (d + 4 * P) + (doing.length ? 10 * P : 0), iw = w - dx, paras = instruction(th, instr, P, iw), h = heightOf(paras, iw), all = Math.max(h, doing.length ? d : 0);
    row(all, [...doing.map((pic, i): El => ({ k: 'pic', name: 'What to do', x: x + i * (d + 4 * P), y: y + (all - d) / 2, w: d, h: d, data: pic.data, alt: '' })), ...textEls('Instruction', paras, { x: x + dx, y: y + (all - h) / 2, w: iw, h }, th)]);
  }
  y += pb * P;
  if (!title && !instr && !version && !t.identity?.name && !exam) y = CARD.y + (aw ? 0.5 : 0.1);
  return { els: [...cardOf(th), ...(look.head.from !== look.card || look.head.to !== look.card ? [{ k: 'shape' as const, name: 'Head', shape: 'top' as const, radius: look.radius * P, x: CARD.x, y: CARD.y, w: CARD.w, h: y - CARD.y, fill: look.head.from, fade: look.head.to }] : []), ...(look.head.line ? [{ k: 'line' as const, name: 'Head line', x1: CARD.x, y1: y, x2: CARD.x + CARD.w, y2: y, color: look.head.line, lw: look.head.lineWidth }] : []), ...over], top: y + (look.head.line ? look.body[0] : look.body[0] * 0.6) * P * (th.space < 1 ? 0.7 : 1) };
}
/** The white card everything is on. */
const cardOf = (th: Theme): El[] => [{ k: 'shape', name: 'Card', shape: th.look.radius ? 'round' : 'rect', radius: th.look.radius * headPx(th), ...CARD, fill: th.look.card, line: th.look.edge, lw: 1, shadow: true }];
const fitted = (th: Theme, text: string, size: number, w: number, face: Theme['read']) => { let t = text.trim(); while (t && widest([say(th, t, size, { bold: true, face })]) > w) t = t.replace(/…$/, '').replace(/\s*\S+$/, '') + (/\s/.test(t) ? '…' : ''); return t; };
const instructionOf = (t: WsTask): Run[] | null => { const runs = (t.instrRuns?.length ? t.instrRuns : t.instructions?.trim() ? [{ t: t.instructions.trim() }] : []).filter((r) => !r.pic); return plainRuns(runs).trim() ? runs : null; };
function instruction(th: Theme, runs: Run[], P: number, w: number): Para[] {
  const own = th.look.instr, face = own.face === 'label' ? th.label : th.read, full = Math.round(own.size * P * 72);
  const at = (size: number): Para[] => [{ runs: textOf(runs, { theme: th, size, face, color: own.color, ...(own.bold ? { bold: true } : {}), ...(own.italic ? { italic: true } : {}) }, 'ask'), lead: Math.round(size * 1.34) }];
  return at([full, 20].find((size) => linesOf(at(size)[0], w).length <= 3) ?? LEAST);
}

const answersIn = (t: WsTask) => keyLines(t.answers).map((a) => [a.label ?? (a.n ? String(a.n) : ''), a.text].filter(Boolean).join('  ')).filter((x) => x.trim());
const notesText = (t: WsTask): string[] => {
  const walk = (n: { type?: string; text?: string; content?: unknown[] }): string => n.text ?? ((n.content ?? []) as { type?: string; text?: string; content?: unknown[] }[]).map(walk).join(['paragraph', 'heading'].includes(n.type ?? '') ? '' : '\n');
  return (t.notes?.trim() ? t.notes : t.notesDoc ? walk(t.notesDoc as never) : '').split('\n').map((x) => x.trim()).filter(Boolean);
};

export async function composeDeck(all: WsItem[], o: SlideOptions): Promise<Deck> {
  const how = { dense: o.dense, embed: o.embed ?? EMBED_FONTS }, th = o.look ? themeOf(o.look, o.style, how) : themeFor(o.accent, o.style, how), left: LeftOut[] = [], slides: Slide[] = [titleSlide(th, o)];
  const numbers = taskNumbers(all), items = chosen(all, o.version);
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (item.kind === 'section') {
      const names: string[] = [];
      for (const next of items.slice(i + 1)) { if (next.kind === 'section') break; if (next.task.title.trim() && !names.includes(next.task.title.trim())) names.push(next.task.title.trim()); }
      slides.push(sectionSlide(th, item.title, names, o));
      continue;
    }
    const t = item.task, says: [string, string[]][] = [], gone: LeftOut[] = [], runs: Run[] = [];
    const scan = (v: unknown): void => { if (Array.isArray(v)) v.forEach(scan); else if (v && typeof v === 'object') { if ('blank' in v) runs.push(v as Run); Object.values(v).forEach((x) => typeof x === 'object' && scan(x)); } };
    scan(t.blocks);
    const c: Ctx = {
      th, gap: gapOf(runs, th), task: t, pics: o.pics, sounds: o.sounds, games: o.games, draw: o.draw,
      leave: (what, why) => gone.push({ task: t.title, what, why }), say: (heading, lines) => { if (lines.length) says.push([heading, lines]); },
    };
    const units = await unitsOf(c, t.blocks), ask = units.filter((u) => !u.only), extra = units.filter((u) => u.only === 'answers');
    left.push(...gone);
    // An empty task has no slide. Nor has one that says nothing itself and can't be shown: it's in the window's list.
    if (!ask.length && !instructionOf(t) && (gone.length || !t.title.trim())) continue;
    const no = numbers.get(t) ?? 0, version = !o.version && familySize(all, t) > 1 && !isLevel(t.variant) ? letterOf(t) : null, badge = version && (/^learner/i.test(t.variant ?? '') ? `Learner ${version}` : `Version ${version}`), back = th.back;
    const { x, w, foot } = inside(th), head = (part: string, mode: 'ask' | 'answers') => headOf(th, t, no, badge, part, mode, o.icons), top = head('', 'ask').top, at = { x, y: top, w, h: foot - top };
    const pages: Page[] = pagesOf(ask, at.w, at.h, th), more = o.answers === 'slides' ? pagesOf(extra, at.w, at.h, th) : [];
    const mine: Slide[] = [], label = (version ? `${no}${version}` : String(no)) + (t.title.trim() ? ` ${t.title.trim()}` : '');
    (pages.length ? pages : [{ units: [] as Unit[], size: 26 }]).forEach((p, k, list) => {
      const part = list.length > 1 ? `${k + 1} of ${list.length}` : '', asked = drawPage(p, at, 'ask', th), told = drawPage(p, at, 'answers', th), task = t.id ?? label;
      mine.push({ kind: 'task', name: [label, part].filter(Boolean).join(', '), back, els: [...head(part, 'ask').els, ...asked], notes: [], task, number: true });
      // Only where something is written in or marked: a word box that is empty now says nothing.
      const before = new Set(asked.map((e) => JSON.stringify(e)));
      if (o.answers === 'slides' && told.some((e) => !before.has(JSON.stringify(e)))) mine.push({ kind: 'answers', name: [label, part, 'answers'].filter(Boolean).join(', '), back, els: [...head(part, 'answers').els, ...told], notes: [], task, number: true });
    });
    more.forEach((p) => mine.push({ kind: 'answers', name: `${label}, answers`, back, els: [...head('', 'answers').els, ...drawPage(p, at, 'answers', th)], notes: [], task: t.id ?? label, number: true }));
    // Speaker notes: the teacher's notes and scripts on the task's first slide, and its answers when they were asked for there.
    const block = (heading: string, lines: string[]) => [heading, ...lines, ''];
    const told = mine.some((s) => s.kind === 'answers');
    const scripts = t.blocks.length ? mediaIn(t).flatMap((id) => { const s = o.sounds[id]; return s?.script.length ? [[`${s.label}: script`, s.script] as [string, string[]]] : []; }) : [];
    const teacher = notesText(t);
    mine[0]?.notes.push(
      ...(o.notes && teacher.length ? block('Teacher’s notes', teacher) : []),
      ...(o.notes ? says.filter(([h]) => h !== 'Answers' && !isReveal(t, h)).flatMap(([h, l]) => block(h, l)) : []),
      ...(o.notes ? scripts.flatMap(([h, l]) => block(h, l)) : []),
    );
    if (o.answers === 'notes' || (o.answers === 'slides' && !told)) {
      const key = [...answersIn(t), ...says.filter(([h]) => isReveal(t, h)).map(([h, l]) => `${h}: ${l.join(' ')}`), ...(answersIn(t).length ? [] : says.filter(([h]) => h === 'Answers').flatMap(([, l]) => l))];
      if (key.length) mine.filter((s) => s.kind === 'task').forEach((s) => s.notes.push(...block('Answers', key)));
    }
    slides.push(...mine);
  }
  slides.push(...creditSlides(th, creditLines(items.flatMap((i) => (i.kind === 'task' ? i.task.credits ?? [] : [])))));
  return { title: o.title, slides, left, theme: th };
}
/** Who made the pictures: the last slide, in the smallest size a slide has, or two when there are many. */
function creditSlides(th: Theme, lines: CreditLine[]): Slide[] {
  if (!lines.length) return [];
  const { x, w, foot } = inside(th), y = CARD.y + 0.5, title: Para[] = [say(th, CREDITS_TITLE, 22, { face: th.label, bold: true })], top = y + heightOf(title, w) + 0.15;
  const paras = lines.map((l): Para => { const p = say(th, ' ', LEAST, { face: th.label, color: th.soft }), [look] = p.runs; return { ...p, before: 5, runs: l.map((r) => ({ ...look, t: r.t, ...(r.url ? { link: r.url } : {}) })) }; });
  const pages: Para[][] = [[]];
  for (const p of paras) { const last = pages[pages.length - 1]; if (last.length && heightOf([...last, p], w) > foot - top) pages.push([p]); else last.push(p); }
  return pages.map((page, i) => ({ kind: 'credits', name: pages.length > 1 ? `${CREDITS_TITLE}, ${i + 1} of ${pages.length}` : CREDITS_TITLE, back: th.back, notes: [], number: true, els: [...cardOf(th), ...textEls(CREDITS_TITLE, title, { x, y, w, h: top - y }, th), ...textEls('Credits', page, { x, y: top, w, h: heightOf(page, w) }, th)] }));
}
const TEACHER = ['How to play', 'Words to call', 'Differences', 'Cards'];
const isReveal = (_t: WsTask, heading: string) => heading !== 'Answers' && !TEACHER.includes(heading);
/** The sounds and videos of a task, in order. */
export function mediaIn(t: WsTask): string[] {
  const out = new Set<string>();
  const walk = (v: unknown): void => { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') { const b = v as { kind?: string; id?: string; game?: boolean }; if (b.kind === 'media' && b.id && !b.game) out.add(b.id); Object.values(v).forEach((x) => typeof x === 'object' && walk(x)); } };
  walk(t.blocks); walk(t.activityBlocks);
  return [...out];
}

/** How much of the title slide the class's cover has. */
export const COVER = { w: CARD.w, h: 3.5 } as const;
/** The class's cover across the top of the card, or some of it. */
function coverEls(th: Theme, o: SlideOptions, h: number): El[] {
  const radius = th.look.radius * headPx(th), at = { x: CARD.x, y: CARD.y, w: CARD.w, h };
  if (!o.cover) return [{ k: 'shape', name: 'Cover', shape: 'top', radius, ...at, fill: th.tint2 }];
  const want = at.w / at.h, has = o.cover.w / o.cover.h, cutX = has > want ? (1 - want / has) / 2 : 0, cutY = has < want ? (1 - has / want) / 2 : 0;
  return [{ k: 'pic', name: 'Cover', ...at, data: o.cover.data, alt: '', radius, top: true, crop: [cutX, cutY, cutX, cutY] }];
}
function titleSlide(th: Theme, o: SlideOptions): Slide {
  const { x } = inside(th), left = x + 0.25, w = SLIDE.w - left * 2 - 0.6, sub = [o.className, o.level && !o.className?.includes(o.level) ? o.level : ''].filter(Boolean).join(' · ');
  const at = (size: number): Para[] => [{ runs: textOf([{ t: o.title }], { theme: th, size, face: th.heading, bold: true }, 'ask'), lead: Math.round(size * 1.16) }];
  const top = CARD.y + COVER.h + 0.42, sh = sub ? 0.5 : 0, most = 6.55 - top - sh;
  const size = [54, 50, 46, 42, 38, 34, 30, 28].find((s) => heightOf(at(s), w) <= Math.min(most, (s * 2.4) / 72) && !brokenWord(at(s)[0], w)) ?? 28;
  const title = at(size), lines = linesOf(title[0], w).length;
  // Lines of about the same length, never one word on its own.
  let tw = w;
  while (lines > 1 && tw > w * 0.5 && linesOf(title[0], tw - 0.2).length === lines && !brokenWord(title[0], tw - 0.2)) tw -= 0.2;
  const h = heightOf(title, w), y = top + Math.max(0, (most - h) / 2 - 0.2), kick = small(28, 0.72);
  const els: El[] = [...cardOf(th), ...coverEls(th, o, COVER.h), ...(sub ? textEls('Class', [say(th, sub.toUpperCase(), kick, { bold: true, color: th.accent, track: kick * 0.09 })], { x: left, y, w: w - 2, h: 0.4 }, th) : []), ...textEls('Title', title, { x: left, y: y + sh, w: tw, h }, th)];
  if (o.logo) { const lh = 0.36, lw = Math.min(2.6, (o.logo.w / o.logo.h) * lh), h2 = lw / (o.logo.w / o.logo.h); els.push({ k: 'pic', name: o.logo.name, x: SLIDE.w - left - lw, y: CARD.y + CARD.h - 0.3 - h2, w: lw, h: h2, data: o.logo.data, alt: o.logo.name }); }
  return { kind: 'title', name: o.title, back: th.back, els, notes: [] };
}
const brokenWord = (p: Para, w: number) => p.runs.some((r) => r.t.split(/\s+/).some((word) => widest([{ ...p, runs: [{ ...r, t: word }] }]) > w));

/** A part of the lesson, as it is in the list of tasks: its name in small capitals, and its tasks under it. */
function sectionSlide(th: Theme, title: string, tasks: string[], o: SlideOptions): Slide {
  const { x } = inside(th), left = x + 0.25, w = SLIDE.w - left * 2, size = [34, 30, 26, 22].find((s) => heightOf([caps(th, title, s)], w) <= s * 2.8 / 72) ?? LEAST, paras: Para[] = [caps(th, title, size)], h = heightOf(paras, w);
  const list = tasks.slice(0, 7).map((t, i) => say(th, t, 24, { ...(i ? { before: 9 } : {}) })), lh = list.length ? heightOf(list, w) : 0, room = CARD.y + CARD.h - 0.5 - h - lh - 0.3, strip = Math.max(0.5, Math.min(2.3, room - CARD.y - 0.45)), y = CARD.y + strip + 0.45;
  return { kind: 'section', name: title, back: th.back, notes: [], number: true, els: [...cardOf(th), ...coverEls(th, o, strip), ...textEls('Section title', paras, { x: left, y, w, h }, th), ...(list.length ? textEls('Tasks', list, { x: left, y: y + h + 0.3, w, h: lh }, th) : [])] };
}
const caps = (th: Theme, t: string, size: number): Para => say(th, t.toUpperCase(), size, { bold: true, color: th.accent, track: size * 0.08 });
