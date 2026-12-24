// A lesson's tasks as slides: a title, a slim slide for each section, then each task with its number and
// instruction, split over as many slides as it needs, each followed by the same slide with its answers.
import type { WsItem, WsTask, Run } from '../lib/worksheet';
import { taskNumbers } from '../lib/worksheetHtml';
import { versionLetter } from '../lib/identity';
import type { LessonStyle } from '../lib/lessonStyle';
import { SLIDE, themeOf, type Deck, type El, type LeftOut, type Para, type Slide, type Theme } from './deck';
import { heightOf, linesOf, textOf, widest } from './text';
import { drawPage, pagesOf, type Page } from './pages';
import { disc, discWidth, gapOf, plainRuns, say, textEls, unitsOf, type Ctx, type Pic, type Unit } from './units';

export type Answers = 'slides' | 'notes' | 'none';
export type SlideOptions = {
  title: string; className?: string; level?: string; accent: string; style: LessonStyle;
  answers: Answers; notes: boolean; /** One version's letter, or every version on slides of its own. */ version?: string;
  cover?: Pic | null; logo?: (Pic & { name: string }) | null;
} & Pick<Ctx, 'pics' | 'sounds' | 'games' | 'draw'>;

const X = 0.75, W = SLIDE.w - X * 2, FOOT = 6.82;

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
/** The number, the name and the instruction of a task. */
function headOf(th: Theme, t: WsTask, no: number, version: string | null, part: string, mode: 'ask' | 'answers'): Head {
  const els: El[] = [], exam = th.style === 'exam';
  let x = X;
  if (exam) { const p = [say(th, `Part ${no}`, 22, { bold: true, color: th.accent })], w = widest(p) + 0.1; els.push(...textEls('Task number', p, { x, y: 0.42, w, h: 0.5 }, th, { valign: 'middle' })); x += w + 0.15; }
  else { els.push(disc(th, String(no), x + 0.27, 0.67, 0.54, true, 20)); x += discWidth(th, String(no), 0.54, 20) + 0.18; }
  const right = mode === 'answers' ? 1.75 : part ? 1.3 : 0, vw = version ? 0.65 : 0;
  const name = fitted(th, t.title, 22, W - (x - X) - right - vw - 0.2);
  if (name) { const p = [say(th, name, 22, { bold: true, color: th.soft })], w = Math.min(W - (x - X) - right - vw, widest(p) + 0.1); els.push(...textEls('Task title', p, { x, y: 0.42, w, h: 0.5 }, th, { valign: 'middle' })); x += w + 0.12; }
  if (version) els.push({ ...(disc(th, version, x + 0.24, 0.67, 0.46, false, 20) as Extract<El, { k: 'text' }>), name: 'Version ' + version, line: th.accent, lw: 2, shape: 'ellipse', paras: [say(th, version, 20, { bold: true, color: th.accent, align: 'center' })] });
  if (mode === 'answers') els.push(...textEls('Answers', [say(th, 'Answers', 20, { bold: true, color: '#ffffff', align: 'center' })], { x: SLIDE.w - X - 1.45, y: 0.45, w: 1.45, h: 0.44 }, th, { shape: th.radius ? 'round' : 'rect', radius: th.radius ? 0.22 : 0, fill: th.accent, valign: 'middle' }));
  else if (part) els.push(...textEls('Part', [say(th, part, 20, { color: th.soft, align: 'right' })], { x: SLIDE.w - X - 1.4, y: 0.45, w: 1.4, h: 0.44 }, th, { valign: 'middle' }));
  const instr = instructionOf(t);
  if (!instr) return { els, top: 1.3 };
  const paras = instruction(th, instr), h = heightOf(paras, W);
  els.push(...textEls('Instruction', paras, { x: X, y: 1.12, w: W, h }, th));
  return { els, top: 1.12 + h + 0.3 };
}
const fitted = (th: Theme, text: string, size: number, w: number) => { let t = text.trim(); while (t && widest([say(th, t, size, { bold: true })]) > w) t = t.replace(/…$/, '').replace(/\s*\S+$/, '') + (/\s/.test(t) ? '…' : ''); return t; };
const instructionOf = (t: WsTask): Run[] | null => { const runs = (t.instrRuns?.length ? t.instrRuns : t.instructions?.trim() ? [{ t: t.instructions.trim() }] : []).filter((r) => !r.pic); return plainRuns(runs).trim() ? runs : null; };
function instruction(th: Theme, runs: Run[]): Para[] {
  const at = (size: number): Para[] => [{ runs: textOf(runs, { theme: th, size, face: th.label, bold: true }, 'ask'), lead: Math.round(size * 1.22) }];
  for (const size of [28, 26, 24, 22]) if (linesOf(at(size)[0], W).length <= (size > 24 ? 2 : 3)) return at(size);
  return at(20);
}

const answersIn = (t: WsTask) => t.answers.map((a) => [a.label ?? (a.n ? String(a.n) : ''), a.text].filter(Boolean).join('  ')).filter((x) => x.trim());
const notesText = (t: WsTask): string[] => {
  const walk = (n: { type?: string; text?: string; content?: unknown[] }): string => n.text ?? ((n.content ?? []) as { type?: string; text?: string; content?: unknown[] }[]).map(walk).join(['paragraph', 'heading'].includes(n.type ?? '') ? '' : '\n');
  return (t.notes?.trim() ? t.notes : t.notesDoc ? walk(t.notesDoc as never) : '').split('\n').map((x) => x.trim()).filter(Boolean);
};

export async function composeDeck(all: WsItem[], o: SlideOptions): Promise<Deck> {
  const th = themeOf(o.accent, o.style), left: LeftOut[] = [], slides: Slide[] = [titleSlide(th, o)];
  const numbers = taskNumbers(all), items = chosen(all, o.version);
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (item.kind === 'section') {
      const names: string[] = [];
      for (const next of items.slice(i + 1)) { if (next.kind === 'section') break; if (next.task.title.trim() && !names.includes(next.task.title.trim())) names.push(next.task.title.trim()); }
      slides.push(sectionSlide(th, item.title, names));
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
    const no = numbers.get(t) ?? 0, version = !o.version && familySize(all, t) > 1 ? letterOf(t) : null, back = th.back;
    const top = headOf(th, t, no, version, '', 'ask').top, at = { x: X, y: top, w: W, h: FOOT - top };
    const pages: Page[] = pagesOf(ask, at.w, at.h), more = o.answers === 'slides' ? pagesOf(extra, at.w, at.h) : [];
    const mine: Slide[] = [], label = (version ? `${no}${version}` : String(no)) + (t.title.trim() ? ` ${t.title.trim()}` : '');
    (pages.length ? pages : [{ units: [] as Unit[], size: 28 }]).forEach((p, k, list) => {
      const part = list.length > 1 ? `${k + 1} of ${list.length}` : '', asked = drawPage(p, at, 'ask', th), told = drawPage(p, at, 'answers', th), task = t.id ?? label;
      mine.push({ kind: 'task', name: [label, part].filter(Boolean).join(', '), back, els: [...headOf(th, t, no, version, part, 'ask').els, ...asked], notes: [], task, number: true });
      if (o.answers === 'slides' && JSON.stringify(asked) !== JSON.stringify(told)) mine.push({ kind: 'answers', name: [label, part, 'answers'].filter(Boolean).join(', '), back, els: [...headOf(th, t, no, version, part, 'answers').els, ...told], notes: [], task, number: true });
    });
    more.forEach((p) => mine.push({ kind: 'answers', name: `${label}, answers`, back, els: [...headOf(th, t, no, version, '', 'answers').els, ...drawPage(p, at, 'answers', th)], notes: [], task: t.id ?? label, number: true }));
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
  return { title: o.title, slides, left, theme: th };
}
const TEACHER = ['How to play', 'Words to call', 'Differences'];
const isReveal = (_t: WsTask, heading: string) => heading !== 'Answers' && !TEACHER.includes(heading);
/** The sounds and videos of a task, in order. */
export function mediaIn(t: WsTask): string[] {
  const out = new Set<string>();
  const walk = (v: unknown): void => { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') { const b = v as { kind?: string; id?: string; game?: boolean }; if (b.kind === 'media' && b.id && !b.game) out.add(b.id); Object.values(v).forEach((x) => typeof x === 'object' && walk(x)); } };
  walk(t.blocks); walk(t.activityBlocks);
  return [...out];
}

/** How much of the title slide the class's cover has. */
export const COVER = { w: SLIDE.w, h: 3.4 } as const;
function titleSlide(th: Theme, o: SlideOptions): Slide {
  const els: El[] = [], w = W - 1.2, sub = [o.className, o.level && !o.className?.includes(o.level) ? o.level : ''].filter(Boolean).join(' · ');
  const at = (size: number): Para[] => [{ runs: textOf([{ t: o.title }], { theme: th, size, face: th.heading, bold: true }, 'ask'), lead: Math.round(size * 1.14) }];
  const top = COVER.h + 0.62, sh = sub ? 0.68 : 0, most = 6.75 - top - sh;
  const size = [56, 52, 48, 44, 40, 36, 32, 28].find((s) => heightOf(at(s), w) <= Math.min(most, (s * 2.4) / 72) && !brokenWord(at(s)[0], w)) ?? 28;
  const title = at(size), lines = linesOf(title[0], w).length;
  // Lines of about the same length, never one word on its own.
  let tw = w;
  while (lines > 1 && tw > w * 0.5 && linesOf(title[0], tw - 0.2).length === lines && !brokenWord(title[0], tw - 0.2)) tw -= 0.2;
  const h = heightOf(title, w), y = top + Math.max(0, (most - h) / 2 - 0.25);
  if (o.cover) els.push({ k: 'pic', name: 'Cover', x: 0, y: 0, w: COVER.w, h: COVER.h, data: o.cover.data, alt: '' });
  else els.push({ k: 'shape', name: 'Cover', shape: 'rect', x: 0, y: 0, w: COVER.w, h: COVER.h, fill: th.tint2 });
  els.push({ k: 'shape', name: 'Rule', shape: 'rect', x: 0, y: COVER.h, w: COVER.w, h: 0.07, fill: th.accent }, ...textEls('Title', title, { x: X, y, w: tw, h }, th));
  if (sub) els.push(...textEls('Class', [say(th, sub, 26, { color: th.soft })], { x: X, y: y + h + 0.18, w: w - 2, h: 0.5 }, th));
  if (o.logo) { const lh = 0.36, lw = Math.min(2.6, (o.logo.w / o.logo.h) * lh), h2 = lw / (o.logo.w / o.logo.h); els.push({ k: 'pic', name: o.logo.name, x: SLIDE.w - X - lw, y: SLIDE.h - 0.55 - h2, w: lw, h: h2, data: o.logo.data, alt: o.logo.name }); }
  return { kind: 'title', name: o.title, back: th.back, els, notes: [] };
}
const brokenWord = (p: Para, w: number) => p.runs.some((r) => r.t.split(/\s+/).some((word) => widest([{ ...p, runs: [{ ...r, t: word }] }]) > w));

function sectionSlide(th: Theme, title: string, tasks: string[]): Slide {
  const w = 10.6, paras: Para[] = [{ runs: textOf([{ t: title }], { theme: th, size: 48, face: th.heading, bold: true }, 'ask'), lead: 56 }], h = heightOf(paras, w);
  const list = tasks.slice(0, 7).map((t, i) => say(th, t, 24, { color: th.soft, ...(i ? { before: 5 } : {}) })), lh = list.length ? heightOf(list, w) + 0.45 : 0, y = Math.max(0.9, (SLIDE.h - h - lh) / 2);
  return { kind: 'section', name: title, back: th.back, notes: [], number: true, els: [
    { k: 'shape', name: 'Section', shape: 'rect', x: 0, y: 0, w: 0.35, h: SLIDE.h, fill: th.accent },
    ...textEls('Section title', paras, { x: 1.3, y, w, h }, th),
    ...(list.length ? textEls('Tasks', list, { x: 1.3, y: y + h + 0.45, w, h: lh - 0.45 }, th) : []),
  ] };
}
