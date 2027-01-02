import type { JSONContent } from '@tiptap/react';
import { NO_SOUND, sameWords } from './pack';
import { hasForms, HOLE, type Around } from './shortForms';

// A learner's answer to a choice, a matching, a sorting and so on is saved as a place in a list: “2” is the third
// option. The saved list therefore never closes up or changes places once it is there. When a teacher takes an
// option out, its place stays empty; a new one goes at the end; and `kept`, beside the list, says which places are
// shown and in what order. So a saved answer always means the option it meant, on a page opened before the change
// and one opened after it, and an answer saved before any of this reads as it always did: a list with no `kept` is
// shown as it stands.
//   stored: how the learners' copy, the answer key and the answers are saved, with those places.
//   shown:  the list as the teacher wrote it, with nothing empty. Everything that draws, prints or names an answer
//           works on this. shownTask and shownAnswer turn the first into the second, storedAnswer turns it back.
// Nothing here knows about React or Firebase: the server's copy of the scoring is built from it too.

/* eslint-disable @typescript-eslint/no-explicit-any */
type Data = Record<string, any>;
/** at: the saved place of each part, in the order shown. n: how many places there are. gone: a mark of the words
 *  that stood in a place now empty, so one that comes back (Ctrl+Z, an earlier version) has its answers again. */
export type Places = { at: number[]; n: number; gone?: Record<string, string> };
/** rows: what is answered (the left side of a matching, the words to sort). cols: what is chosen. each: a choice
 *  of its own for every row. */
export type Kept = { rows?: Places; cols?: Places; each?: (Places | null)[] };

type How = 'one' | 'map' | 'order' | 'odd' | 'words' | 'fix' | 'each' | 'cards' | 'items';
const PACK: Record<string, { how: How; rows?: string; cols?: string }> = {
  categorise: { how: 'map', rows: 'items', cols: 'cats' }, label: { how: 'map', rows: 'points', cols: 'labels' }, gapped: { how: 'map', cols: 'options' },
  matching: { how: 'map', rows: 'statements', cols: 'options' }, sentences: { how: 'order', rows: 'items' }, odd: { how: 'odd', rows: 'words' },
  pairs: { how: 'each', rows: 'items' }, highlight: { how: 'words' }, fix: { how: 'fix' },
};
const howOfNode = (n: JSONContent): How | undefined =>
  n.type === 'choice' || n.type === 'mcq' ? 'one' : n.type === 'match' ? 'map' : n.type === 'randomPick' ? 'cards' : n.type === 'reflect' ? 'items' : n.type === 'pq' ? PACK[String(n.attrs?.kind)]?.how : undefined;
const howOfEntry = (e: Data): How | undefined => (e.kind === 'mcq' || e.kind === 'multi' ? 'one' : e.kind === 'match' ? 'map' : e.kind === 'pack' ? PACK[String(e.t)]?.how : undefined);

// Places ------------------------------------------------------------------------------

const places = (p: Places | null | undefined, list: readonly unknown[]): number[] => p?.at ?? list.map((_, i) => i);
const inOrder = <T,>(p: Places | null | undefined, list: T[]): T[] => (p ? p.at.map((s) => list[s]) : list);
const spread = <T,>(p: Places | null | undefined, list: T[], empty: T): T[] => {
  if (!p) return list;
  const out = Array.from({ length: p.n }, () => empty);
  p.at.forEach((s, i) => { out[s] = list[i] ?? empty; });
  return out;
};
const toShown = (p: Places | null | undefined, s: unknown): number => (typeof s !== 'number' ? -1 : p ? p.at.indexOf(s) : s);
const toStored = (p: Places | null | undefined, i: unknown): number => (typeof i !== 'number' ? -1 : p ? p.at[i] ?? -1 : i);
const samePlaces = (p: Places | null | undefined, same: number[], to: 'shown' | 'stored') =>
  !p ? same : to === 'shown' ? p.at.map((s) => p.at.indexOf(same[s])) : spread(p, same.map((g) => p.at[g]), -1).map((g, i) => (g < 0 ? i : g));

const mark = (s: string): string => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
};

/** The words two texts share, in order: pairs of places. Only the part between their first and last change is compared. */
function common(a: string[], b: string[]): [number, number][] {
  const out: [number, number][] = [];
  let from = 0, endA = a.length, endB = b.length;
  while (from < endA && from < endB && a[from] === b[from]) out.push([from, from++]);
  const tail: [number, number][] = [];
  while (endA > from && endB > from && a[endA - 1] === b[endB - 1]) tail.push([--endA, --endB]);
  const n = endA - from, m = endB - from;
  if (n && m && n * m <= 4e6) {
    const best = new Uint32Array((n + 1) * (m + 1)), w = m + 1;
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) best[i * w + j] = a[from + i] === b[from + j] ? best[(i + 1) * w + j + 1] + 1 : Math.max(best[(i + 1) * w + j], best[i * w + j + 1]);
    for (let i = 0, j = 0; i < n && j < m;) {
      if (a[from + i] === b[from + j]) out.push([from + i++, from + j++]);
      else if (best[(i + 1) * w + j] >= best[i * w + j + 1]) i++;
      else j++;
    }
  }
  return [...out, ...tail];
}

const POINT = /^-?[\d.]+,-?[\d.]+$/;
/** The same part with a word put right or added, not another one written in its place. A point that was dragged is the
 *  same point. */
function alike(a: string, b: string): boolean {
  if (POINT.test(a) && POINT.test(b)) return true;
  const [x, y] = [a, b].map((s) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''));
  if (x.startsWith(y) || y.startsWith(x)) return true;
  const pairs = (s: string) => Array.from({ length: s.length - 1 }, (_, i) => s.slice(i, i + 2)), left = pairs(x), right = pairs(y), all = left.length + right.length;
  let both = 0;
  for (const p of left) { const at = right.indexOf(p); if (at >= 0) { both++; right.splice(at, 1); } }
  return both * 4 >= all;
}

/**
 * Where each part of a list goes, given the list as it was saved before.
 * sort: 'list' the teacher's own order, 'mixed' a list mixed for the learner, 'text' the words of a text, which are
 * saved as they are read (with empty places an older page couldn't show the text), only their places are kept.
 * A part with the same words keeps its place, wherever it moved to. A part written again where it stood (its
 * neighbours still there) in much the same words is the same part. One with its words cleared is taken out, and
 * anything else, also another word typed over it, is new and gets a place of its own.
 */
function settle(before: Places | null | undefined, was: string[], now: string[], sort: 'list' | 'mixed' | 'text'): Places | undefined {
  const old = places(before, was), words = sort === 'text' ? was : inOrder(before, was), gone = { ...before?.gone };
  let n = Math.max(before?.n ?? 0, was.length);
  const at: number[] = now.map(() => -1), from: number[] = now.map(() => -1); // from: its place in the older order
  const free = new Set(old.map((_, i) => i));
  const take = (i: number, k: number) => { at[i] = old[k]; from[i] = k; free.delete(k); };
  if (sort === 'text') for (const [k, i] of common(words, now)) take(i, k);
  else now.forEach((w, i) => { if (!w.trim()) return; for (const k of free) if (words[k] === w) { take(i, k); return; } });
  if (sort !== 'text') now.forEach((w, i) => {
    if (at[i] >= 0 || !w.trim()) return;
    const back = Object.keys(gone).find((s) => gone[s] === mark(w));
    if (back !== undefined) { at[i] = Number(back); delete gone[back]; }
  });
  if (sort === 'mixed') {
    const left = now.flatMap((_, i) => (at[i] < 0 ? [i] : []));
    if (left.length === 1 && free.size === 1 && alike(words[[...free][0]], now[left[0]])) take(left[0], [...free][0]);
  } else if (free.size) for (let i = 0; i < now.length; i++) {
    if (at[i] >= 0) continue;
    let end = i;
    while (end + 1 < now.length && at[end + 1] < 0) end++;
    const a = i ? from[i - 1] : -1, b = end + 1 < now.length ? from[end + 1] : words.length, size = end - i + 1;
    const whole = i === 0 && end === now.length - 1; // nothing the same at all: another list
    if ((i === 0 || a >= 0) && (end + 1 === now.length || b >= 0) && b - a - 1 === size && (!whole || size === 1) && Array.from({ length: size }, (_, k) => free.has(a + 1 + k) && !!now[i + k].trim() && !!words[a + 1 + k].trim() && alike(words[a + 1 + k], now[i + k])).every(Boolean)) for (let k = 0; k < size; k++) take(i + k, a + 1 + k);
    i = end;
  }
  // A part with no words yet stands in any place that has never had some.
  now.forEach((_, i) => { if (at[i] < 0) for (const k of free) if (!words[k].trim()) { take(i, k); break; } });
  now.forEach((_, i) => { if (at[i] < 0) at[i] = n++; });
  if (sort !== 'text') for (const k of free) if (words[k].trim()) gone[old[k]] = mark(words[k]);
  if (n === at.length && at.every((s, i) => s === i)) return undefined;
  return { at, n, ...(Object.keys(gone).length ? { gone } : {}) };
}

// One question -------------------------------------------------------------------------

// A part that is taken out leaves words nobody can see where an older page would otherwise close the list up.
const UNSEEN = '\u200b';
const CARD = { type: 'pickCard', attrs: { title: '' }, content: [{ type: 'paragraph' }] };
const strings = (x: unknown): string[] => (Array.isArray(x) ? x.map((v) => String(v ?? '')) : []);
const cardWords = (n: JSONContent): string => { const { attrs, content } = n; return JSON.stringify([attrs?.title ?? '', content ?? []]); };
/** A gap's own words are in the key, so a gap is known by what stands around it. */
const aroundGaps = (text: string, count: number): string[] => {
  const out = Array.from({ length: count }, () => ''), parts = text.split(/\{\{(\d+)\}\}/);
  for (let i = 1; i < parts.length; i += 2) { const g = Number(parts[i]) - 1; if (g >= 0 && g < count) out[g] = [parts[i - 1].trimEnd().slice(-24), parts[i + 1].trimStart().slice(0, 24)].join('_'); }
  return out;
};
const gapsAt = (text: string, to: (g: number) => number) => text.replace(/\{\{(\d+)\}\}/g, (all, d: string) => { const g = to(Number(d) - 1); return g >= 0 ? `{{${g + 1}}}` : all; });
/** Formatted words kept by a part's place (`options.2`) go with the part. */
const richAt = (rich: Data | null | undefined, list: string, to: (i: number) => number): Data | null | undefined =>
  !rich ? rich : Object.fromEntries(Object.entries(rich).flatMap(([k, v]) => { const m = new RegExp(`^${list}\\.(\\d+)$`).exec(k); if (!m) return [[k, v]]; const i = to(Number(m[1])); return i >= 0 ? [[`${list}.${i}`, v]] : []; }));

/** The words that tell the parts of a question apart, as they are saved. */
function partsOf(n: JSONContent): { rows?: string[]; cols?: string[]; each?: string[][]; sort: { rows: 'list' | 'mixed' | 'text'; cols: 'list' | 'mixed' } } {
  const a = n.attrs ?? {}, d: Data = a.data ?? {};
  if (n.type === 'match') return { rows: strings(a.left), cols: strings(a.right), sort: { rows: 'list', cols: 'mixed' } };
  if (n.type === 'randomPick') return { rows: (n.content ?? []).map((c) => cardWords(shownContent(c))), sort: { rows: 'list', cols: 'list' } };
  if (n.type !== 'pq') return { cols: strings(a.options), sort: { rows: 'list', cols: 'list' } };
  switch (a.kind) {
    case 'categorise': return { rows: strings(d.items), cols: strings(d.cats), sort: { rows: 'mixed', cols: 'list' } };
    case 'label': return { rows: ((d.points ?? []) as Data[]).map((p) => `${p?.x},${p?.y}`), cols: strings(d.labels), sort: { rows: 'list', cols: 'mixed' } };
    case 'gapped': return { rows: aroundGaps(String(d.text ?? ''), Number(d.gaps) || 0), cols: strings(d.options), sort: { rows: 'list', cols: 'mixed' } };
    case 'matching': return { rows: strings(d.statements), cols: strings(d.options).map((o, i) => String(d.names?.[i] ?? '').trim() || o), sort: { rows: 'list', cols: 'list' } };
    case 'sentences': return { rows: strings(d.items), sort: { rows: 'mixed', cols: 'list' } };
    case 'odd': return { rows: strings(d.words), sort: { rows: 'mixed', cols: 'list' } };
    case 'pairs': return { rows: ((d.items ?? []) as Data[]).map((x) => String(x?.say ?? '')), each: ((d.items ?? []) as Data[]).map((x) => strings(x?.options)), sort: { rows: 'list', cols: 'mixed' } };
    default: return { rows: strings(d.toks), sort: { rows: 'text', cols: 'list' } };
  }
}

/** The question's lists with every part in its place (`to` stored), or as they are shown. */
function lists(n: JSONContent, k: Kept, to: 'shown' | 'stored'): JSONContent {
  const a: Data = { ...n.attrs }, move = <T,>(p: Places | null | undefined, list: T[] | undefined, empty: T): T[] => (to === 'shown' ? inOrder(p, list ?? []) : spread(p, list ?? [], empty));
  const index = (p: Places | null | undefined) => (i: number) => (to === 'shown' ? toShown(p, i) : toStored(p, i));
  delete a.kept;
  if (to === 'stored') a.kept = k;
  if (n.type === 'randomPick') return { ...n, attrs: a, content: move(k.rows, n.content, CARD) };
  if (n.type === 'match') return { ...n, attrs: { ...a, left: move(k.rows, a.left, ''), right: move(k.cols, a.right, '') } };
  if (n.type !== 'pq') return { ...n, attrs: { ...a, options: move(k.cols, a.options, ''), ...(a.richWords ? { richWords: richAt(a.richWords, 'options', index(k.cols)) } : {}) } };
  const d: Data = { ...a.data }, about = PACK[String(a.kind)];
  if (about?.cols) d[about.cols] = move(k.cols, d[about.cols], '');
  if (a.kind === 'pairs') {
    // The choices of a word go with the word: `each` is in the order shown.
    if (to === 'shown') d.items = inOrder(k.rows, (d.items ?? []) as Data[]).map((x, i) => ({ ...x, options: inOrder(k.each?.[i], x?.options ?? []) }));
    else d.items = spread<Data>(k.rows, ((d.items ?? []) as Data[]).map((x, i) => ({ ...x, options: spread(k.each?.[i], x.options ?? [], '') })), { say: '', options: [] });
  } else if (a.kind === 'gapped') {
    d.text = gapsAt(String(d.text ?? ''), index(k.rows));
    d.gaps = k.rows ? (to === 'shown' ? k.rows.at.length : k.rows.n) : d.gaps;
  } else if (about?.rows) d[about.rows] = move<unknown>(k.rows, d[about.rows], a.kind === 'label' ? { x: -50, y: -50 } : '');
  if (a.kind === 'matching') {
    d.names = move(k.cols, d.names, '');
    if (a.richWords) a.richWords = richAt(a.richWords, 'names', index(k.cols));
  }
  return { ...n, attrs: { ...a, data: d } };
}

function keyLists<E extends Data>(e: E, k: Kept, to: 'shown' | 'stored'): E {
  const how = howOfEntry(e), out: Data = { ...e };
  delete out.kept;
  if (to === 'stored') out.kept = k;
  const col = (i: number) => (i < 0 ? i : to === 'shown' ? toShown(k.cols, i) : toStored(k.cols, i)), row = (i: number) => (i < 0 ? i : to === 'shown' ? toShown(k.rows, i) : toStored(k.rows, i));
  const rows = (list: number[]) => (to === 'shown' ? inOrder(k.rows, list) : spread(k.rows, list, -1));
  if (how === 'one') {
    out.correct = Array.isArray(e.correct) ? e.correct.map(col).filter((i: number) => i >= 0) : col(e.correct);
    if (e.optFb) out.optFb = to === 'shown' ? inOrder(k.cols, e.optFb).map((x) => x ?? '') : spread(k.cols, e.optFb, '');
    if (e.richWords) out.richWords = richAt(e.richWords, 'feedback', (i) => col(i));
  } else if (e.kind === 'match') {
    out.map = rows((e.map ?? []).map(col));
    if (e.same) out.same = samePlaces(k.cols, e.same, to);
  } else if (e.kind === 'pack') {
    const x: Data = { ...e.k };
    if (how === 'map') {
      x.map = rows((x.map ?? []).map(col));
      if (x.same) x.same = samePlaces(e.t === 'categorise' ? k.rows : k.cols, x.same, to);
    } else if (how === 'order') {
      x.order = (x.order ?? []).map(row);
      if (x.same) x.same = samePlaces(k.rows, x.same, to);
    } else if (how === 'odd') x.odd = row(x.odd);
    else if (how === 'each') {
      const each = (i: number, v: number) => (v < 0 ? v : to === 'shown' ? toShown(k.each?.[i], v) : toStored(k.each?.[i], v));
      x.map = to === 'shown' ? inOrder(k.rows, x.map ?? []).map((v, i) => each(i, v as number)) : rows((x.map ?? []).map((v: number, i: number) => each(i, v)));
    }
    out.k = x;
  }
  return out as E;
}

// Answers ------------------------------------------------------------------------------

const some = (list: number[]) => list.filter((i) => i >= 0);
/** An answer turned from its saved places to the ones shown, or back. An answer to a part that is gone is no answer. */
function turn(how: How | undefined, k: Kept, r: any, to: 'shown' | 'stored'): any {
  const col = (v: unknown) => (to === 'shown' ? toShown(k.cols, v) : toStored(k.cols, v)), row = (v: unknown) => (to === 'shown' ? toShown(k.rows, v) : toStored(k.rows, v));
  if (r === undefined || r === null || r === '') return r;
  switch (how) {
    case 'one': {
      if (Array.isArray(r)) return some(r.map(col));
      const i = col(typeof r === 'string' && /^\d+$/.test(r) ? Number(r) : r);
      return i < 0 ? '' : i;
    }
    case 'map':
    case 'each': {
      if (!Array.isArray(r)) return r;
      const pick = how === 'map' ? (v: unknown) => col(v) : (v: unknown, i: number) => (v === NO_SOUND ? NO_SOUND : to === 'shown' ? toShown(k.each?.[i], v) : toStored(k.each?.[i], v));
      return to === 'shown' ? inOrder(k.rows, r).map((v, i) => pick(v, i)) : spread(k.rows, r.map((v, i) => pick(v, i)), -1);
    }
    case 'order': {
      if (!Array.isArray(r) || !r.length) return r;
      // A sentence added since goes after the ones the learner has put in order.
      const list = some(r.map(row));
      return to === 'shown' && k.rows ? [...list, ...k.rows.at.map((_, i) => i).filter((i) => !list.includes(i))] : list;
    }
    case 'odd':
      if (typeof r !== 'object' || typeof r.pick !== 'number') return r;
      return { ...r, pick: row(r.pick) < 0 ? null : row(r.pick) };
    case 'words':
      return Array.isArray(r) ? some(r.map(row)) : r;
    case 'fix':
      return Array.isArray(r?.pick) ? { ...r, pick: some(r.pick.map(row)) } : r;
    case 'cards':
      if (Array.isArray(r)) return some(r.map(row));
      return typeof r === 'object' ? { ...r, ...(Array.isArray(r.h) ? { h: some(r.h.map(row)) } : {}), ...(Array.isArray(r.b) ? { b: some(r.b.map(row)) } : {}) } : r;
    default:
      return r;
  }
}

/** A changed answer in its saved places, with what was there for a part taken out since. Nobody sees that now, but
 *  the teacher may bring the part back (Undo), and the learner's answer to it with it. */
function withGone(how: How | undefined, k: Kept, r: any, before: any): any {
  const left = (p: Places | null | undefined, list: unknown, now: number[]): number[] => (Array.isArray(list) && p ? [...now, ...list.filter((s) => typeof s === 'number' && s >= 0 && !p.at.includes(s) && !now.includes(s))] : now);
  if (how === 'one' && Array.isArray(r)) return left(k.cols, before, r);
  if (how === 'words' && Array.isArray(r)) return left(k.rows, before, r);
  if (how === 'fix' && Array.isArray(r?.pick)) return { ...r, pick: left(k.rows, before?.pick, r.pick) };
  if (how === 'order' && Array.isArray(r) && Array.isArray(before)) {
    const out = [...r];
    before.forEach((s, i) => { if (typeof s === 'number' && toShown(k.rows, s) < 0 && !out.includes(s)) out.splice(i ? out.indexOf(before[i - 1]) + 1 : 0, 0, s); });
    return out;
  }
  if ((how !== 'map' && how !== 'each') || !Array.isArray(r) || !Array.isArray(before)) return r;
  const was = turn(how, k, before, 'shown') as number[], rows = places(k.rows, r);
  return r.map((v, s) => { const i = rows.indexOf(s); return v === -1 && typeof before[s] === 'number' && (i < 0 || was[i] === -1) ? before[s] : v; });
}

// Lists inside a question list (a reflection's choices, a survey's): each item has its own.
type Item = Data & { id?: string; options?: string[]; points?: number[]; kept?: Places };
const CHOOSE = ['choice', 'checklist', 'single', 'multi', 'rank'];
/** A learner sees the choices with words in them, and an answer is a place among those. */
const seen = (type: string, list: unknown) => strings(list).filter((o) => (type === 'reflect' ? !!o : !!o.trim()));
function settleItem(type: string, now: Item, was: Item | undefined): Item {
  if (!was || !CHOOSE.includes(String(now.type)) || !CHOOSE.includes(String(was.type))) return now;
  const options = seen(type, now.options), kept = settle(was.kept, seen(type, was.options), options, 'list');
  if (!kept) return now;
  const points = now.points && (now.options ?? []).flatMap((o, i) => (o.trim() ? [now.points![i] ?? null] : []));
  return { ...now, options: spread(kept, options, UNSEEN), ...(points ? { points: spread(kept, points, null) as number[] } : {}), kept };
}
const shownItem = (q: Item): Item => {
  if (!q.kept) return q;
  const { kept, ...rest } = q;
  return { ...rest, options: inOrder(kept, q.options ?? []), ...(q.points ? { points: inOrder(kept, q.points) } : {}) };
};
const itemAnswer = (q: Item, v: any, to: 'shown' | 'stored') => {
  if (!q.kept || v === undefined || v === null) return v;
  const move = (x: unknown) => (to === 'shown' ? toShown(q.kept, x) : toStored(q.kept, x));
  if (Array.isArray(v)) return some(v.map(move));
  if (typeof v !== 'number' || v < 0) return v;
  const i = move(v);
  return i < 0 ? null : i;
};
/** A survey's questions as they are shown. Each question keeps the places of its own choices. */
export const shownQuestions = <Q extends object>(questions: Q[]): Q[] => questions.map((q) => shownItem(q as Item) as Q);
const byId = (questions: { id: string }[], id: string) => (questions as Item[]).find((q) => q.id === id && q.kept);
/** A survey's answers in the places shown, or as they are saved. */
export const surveyAnswers = <A extends Record<string, any>>(questions: { id: string }[], answers: A, to: 'shown' | 'stored'): A =>
  Object.fromEntries(Object.entries(answers ?? {}).map(([id, v]) => { const q = byId(questions, id); return [id, q ? itemAnswer(q, v, to) : v]; })) as A;
/** The counts of a survey's results, kept with the class in the saved places: the choices can change after they are shown. */
export const surveyCounts = <S extends Record<string, any>>(questions: { id: string }[], summary: S, to: 'shown' | 'stored'): S =>
  Object.fromEntries(Object.entries(summary ?? {}).map(([id, x]) => {
    const q = byId(questions, id);
    const move = (list: number[] | undefined) => (to === 'shown' ? inOrder(q!.kept, list!).map((c) => c ?? 0) : spread(q!.kept, list!, 0));
    return [id, q ? { ...x, ...(x.counts ? { counts: move(x.counts) } : {}), ...(x.avgRank ? { avgRank: move(x.avgRank) } : {}) } : x];
  })) as S;

/** Where something a learner has picked up, but not put down yet, stands in the list as it is now: its place when it
 *  was picked, or where its words are after the teacher changed the list. null when it has gone. */
export function heldAt(held: { i: number; words: string }, list: readonly string[]): number | null {
  if (list[held.i] === held.words) return held.i;
  const i = list.indexOf(held.words);
  return i < 0 ? null : i;
}

// Whole tasks ----------------------------------------------------------------------------

const eachNode = (n: JSONContent, see: (n: JSONContent) => void) => { see(n); n.content?.forEach((c) => eachNode(c, see)); };
const same = (a: JSONContent, b: JSONContent) => (a.type === b.type || (howOfNode(a) === 'one' && howOfNode(b) === 'one')) && a.attrs?.kind === b.attrs?.kind;

/**
 * The learners' copy and key of a task about to be saved over an earlier one: every part of a question keeps the
 * place it had in `before` (the learners' copy as it is saved now), so the answers there already still mean what
 * they meant.
 * reworded: the only thing changed is how some words are written (a mistake put right on a phone), so a choice written
 * another way is the same choice, however little the two have in common (“teh” and “the”).
 */
export function keepPlaces<K extends Record<string, any>>(content: JSONContent, key: K, before: JSONContent | null | undefined, reworded = false): { content: JSONContent; key: K } {
  if (!before) return { content, key };
  const was = new Map<string, JSONContent>();
  eachNode(before, (n) => { if (n.attrs?.id && (howOfNode(n) || n.type === 'survey') && !was.has(String(n.attrs.id))) was.set(String(n.attrs.id), n); });
  if (!was.size) return { content, key };
  const nextKey: Data = { ...key };
  const walk = (n: JSONContent): JSONContent => {
    const inside = n.content ? { ...n, content: n.content.map(walk) } : n;
    const id = n.attrs?.id ? String(n.attrs.id) : '', old = id ? was.get(id) : undefined, how = howOfNode(n);
    if (!old || n.attrs?.example || old.attrs?.example || !same(n, old)) return inside;
    if (n.type === 'survey' || n.type === 'reflect') {
      const list = n.type === 'survey' ? 'questions' : 'items', items: Item[] = n.attrs![list] ?? [], olds: Item[] = old.attrs![list] ?? [];
      const next = items.map((q) => settleItem(n.type!, q, olds.find((x) => x.id === q.id)));
      return next.some((q, i) => q !== items[i]) ? { ...inside, attrs: { ...n.attrs, [list]: next } } : inside;
    }
    // Cards have no key of their own; every other question that has none isn't one that is answered here.
    if (!how || (how !== 'cards' && !key[id])) return inside;
    const kept0 = old.attrs?.kept as Kept | undefined, a = partsOf(old), b = partsOf(how === 'cards' ? n : inside), kept: Kept = {};
    const rows = b.rows && settle(kept0?.rows, a.rows ?? [], b.rows, b.sort.rows), cols = b.cols && (reworded && how === 'one' && places(kept0?.cols, a.cols ?? []).length === b.cols.length ? kept0?.cols : settle(kept0?.cols, a.cols ?? [], b.cols, b.sort.cols));
    if (rows) kept.rows = rows;
    if (cols) kept.cols = cols;
    if (b.each) {
      const place = places(rows, b.rows!), wasAt = places(kept0?.rows, a.rows ?? []);
      const each = b.each.map((list, i) => { const s = place[i], k = wasAt.indexOf(s); return k < 0 ? null : settle(kept0?.each?.[k], a.each?.[s] ?? [], list, 'mixed') ?? null; });
      if (each.some(Boolean)) kept.each = each;
    }
    if (!kept.rows && !kept.cols && !kept.each) return inside;
    if (key[id]) nextKey[id] = keyLists(key[id], kept, 'stored');
    return lists(inside, kept, 'stored');
  };
  return { content: walk(content), key: nextKey as K };
}

const holdsKept = (n: JSONContent): boolean => !!n.attrs?.kept || (n.type === 'survey' && !!n.attrs?.questions?.some((q: Item) => q.kept)) || (n.type === 'reflect' && !!n.attrs?.items?.some((q: Item) => q.kept)) || !!n.content?.some(holdsKept);

/** A task's content as it is shown. With `key`, only the questions the key holds too, so the two never part. */
export function shownContent<T extends JSONContent | null | undefined>(content: T, { key, surveys = true }: { key?: Record<string, unknown>; surveys?: boolean } = {}): T {
  if (!content || !holdsKept(content)) return content;
  const walk = (n: JSONContent): JSONContent => {
    const out = n.content ? { ...n, content: n.content.map(walk) } : n, a = n.attrs;
    if (n.type === 'survey') return surveys && a?.questions ? { ...out, attrs: { ...a, questions: (a.questions as Item[]).map(shownItem) } } : out;
    if (n.type === 'reflect') return a?.items ? { ...out, attrs: { ...a, items: (a.items as Item[]).map(shownItem) } } : out;
    if (!a?.kept || (key && n.type !== 'randomPick' && !key[String(a.id)])) return out;
    return lists(out, a.kept as Kept, 'shown');
  };
  return walk(content) as T;
}

/** The gaps whose answers count in their short and long forms, with the words round each (shortForms.ts). None when the
 *  teacher has turned it off for the task. */
function gapForms(content: JSONContent | null | undefined, key: Record<string, any>): Record<string, Around> {
  const out: Record<string, Around> = {};
  // One gap that tests them is enough: a gap added to the task later tests them too.
  if (!content || Object.values(key).some((e) => e?.exact) || !Object.values(key).some((e) => e?.kind === 'gap' && hasForms(e.answers ?? []))) return out;
  eachNode(content, (n) => {
    n.content?.forEach((g, i, all) => {
      const id = String(g.attrs?.id ?? ''), e = g.type === 'gap' && id ? key[id] : undefined;
      if (e?.kind !== 'gap' || !hasForms(e.answers ?? [])) return;
      // The words up to the nearest thing that isn't words: another gap, a picture.
      const isWords = (x: JSONContent) => x.type === 'text' || x.type === 'hardBreak', hole = all.findIndex((x, k) => k > i && !isWords(x)), last = all.slice(0, i).map(isWords).lastIndexOf(false);
      const plain = (list: JSONContent[]) => list.map((x) => x.text ?? ' ').join('').replace(/[‘’‛′`´ʼ]/g, "'").toLowerCase().split(/\s+/).filter(Boolean), b = plain(all.slice(last + 1, i)), a = plain(all.slice(i + 1, hole < 0 ? undefined : hole));
      // The sentence stops where its words stop. A few words each way are enough.
      const end = a.findIndex((w) => /^[.,!?;:]/.test(w)), rest = end >= 0 ? a.slice(0, end) : a;
      out[id] = { b: b.slice(-3).join(' '), a: [...rest.slice(0, 5), ...(hole >= 0 && end < 0 && rest.length < 5 ? [HOLE] : [])].join(' ') };
    });
  });
  return out;
}
/** The key for work that was checked before short and long forms counted the same: its result stays as it was. */
export const keyForWork = <K extends Record<string, any>>(key: K, work: { checked?: boolean; bothForms?: boolean } | null | undefined): K =>
  !work?.checked || work.bothForms ? key : Object.fromEntries(Object.entries(key).map(([id, e]) => [id, e?.around ? { ...e, around: null } : e])) as K;

/** A key saved before it said which options are in the same words (`same`), with that worked out from its task. Both are
 *  as they are saved. The key itself when there is nothing to add. */
export function keyWithSame<K extends Record<string, any>>(content: JSONContent | null | undefined, key: K): K {
  let out = key;
  const forms = gapForms(content, key);
  if (content) eachNode(content, (n) => {
    const id = String(n.attrs?.id ?? ''), e = id ? key[id] : undefined, d = n.attrs?.data;
    if (forms[id] && e!.around === undefined) out = { ...out, [id]: { ...e, around: forms[id] } };
    const had = e?.kind === 'match' ? e.same : e?.k?.same;
    if (!e || had) return;
    const words = e.kind === 'match' && n.type === 'match' ? n.attrs?.right
      : e.kind === 'pack' && n.type === 'pq' ? { gapped: d?.options, label: d?.labels, sentences: d?.items, categorise: d?.items }[e.t as string] : null;
    const add = Array.isArray(words) ? sameWords(words) : {};
    if (add.same) out = { ...out, [id]: e.kind === 'match' ? { ...e, ...add } : { ...e, k: { ...e.k, ...add } } };
  });
  return out;
}

/** The answer key as it is shown. */
export const shownEntry = <E extends object>(e: E): E => ((e as Data).kept ? keyLists(e as Data, (e as Data).kept, 'shown') as E : e);
export const shownKey = <K extends Record<string, any>>(key: K): K => (Object.values(key).some((e) => e?.kept) ? Object.fromEntries(Object.entries(key).map(([id, e]) => [id, e && typeof e === 'object' ? shownEntry(e) : e])) as K : key);
/** A key read before the teacher last changed the task, as the task is shown now. Its answers are in saved places, which
 *  the task still knows. */
export function shownKeyOf<K extends Record<string, any>>(content: JSONContent | null | undefined, saved: K): K {
  const key = keyWithSame(content, saved);
  const places = new Map<string, Kept>();
  if (content && holdsKept(content)) eachNode(content, (n) => { if (n.attrs?.kept && n.type !== 'randomPick') places.set(String(n.attrs.id), n.attrs.kept as Kept); });
  return shownKey(places.size ? Object.fromEntries(Object.entries(key).map(([id, e]) => [id, e && typeof e === 'object' && places.has(id) ? { ...e, kept: places.get(id) } : e])) as K : key);
}
/** A question's new key, made from its lists as they are shown, in the places kept by the one it has now. */
export const storedEntry = <E extends object>(e: E, now: object | null | undefined): E => ((now as Data | null)?.kept ? keyLists(e as Data, (now as Data).kept, 'stored') as E : e);
/** An answer as it is shown, from the key alone. */
export const shownByEntry = (e: object, r: any): any => ((e as Data).kept ? turn(howOfEntry(e as Data), (e as Data).kept, r, 'shown') : r);

/** `before`: the saved answer this one is written over. */
export type Turner = (id: string, r: any, to: 'shown' | 'stored', before?: any) => any;
/** Turns the answers to this task (its content as saved) into the places shown and back; null when nothing has moved. */
export function turner(content: JSONContent | null | undefined): Turner | null {
  if (!content || !holdsKept(content)) return null;
  const by = new Map<string, JSONContent>();
  eachNode(content, (n) => { if (n.attrs?.id && (n.attrs.kept || n.type === 'reflect')) by.set(String(n.attrs.id), n); });
  return (id, r, to, before) => {
    const n = by.get(id);
    if (!n || r === undefined || r === null) return r;
    if (n.type !== 'reflect') { const how = howOfNode(n), k = n.attrs!.kept as Kept, v = turn(how, k, r, to); return to === 'stored' ? withGone(how, k, v, before) : v; }
    if (!r.ratings) return r;
    const items = (n.attrs!.items ?? []) as Item[];
    return { ...r, ratings: Object.fromEntries(Object.entries(r.ratings).map(([k, v]) => { const q = items.find((x) => x.id === k); return [k, q ? itemAnswer(q, v, to) : v]; })) };
  };
}
const turnAll = <R extends Record<string, any>>(content: JSONContent | null | undefined, responses: R, change: (t: Turner, id: string, r: any) => any): R => {
  const t = turner(content);
  return !t || !responses ? responses : Object.fromEntries(Object.entries(responses).map(([id, r]) => [id, change(t, id, r)])) as R;
};
/** Every answer in the places shown, to go with shownContent and shownKey. */
export const shownAnswers = <R extends Record<string, any>>(content: JSONContent | null | undefined, responses: R): R => turnAll(content, responses, (t, id, r) => t(id, r, 'shown'));
/** The saved answers that still stand: one to a part that has been taken out is no answer. In their saved places. */
export const standing = <R extends Record<string, any>>(content: JSONContent | null | undefined, responses: R): R => turnAll(content, responses, (t, id, r) => t(id, t(id, r, 'shown'), 'stored'));
