import type { PageSize } from './pdfData';
import type { Words } from './screen/explain';

// What a change to a PDF's pages does, as an order of old and new pages. Only numbers here: the file is
// made in pageTools.ts, and everything on the pages (notes, words, comments) follows the same plan.

export type Paper = 'plain' | 'lined' | 'squared';
export type PageOp =
  | { kind: 'rotate'; pages: number[]; dir: 1 | -1 }
  | { kind: 'move'; pages: number[]; to: number } // to: before this page, counted before the move
  | { kind: 'copy'; pages: number[] }
  | { kind: 'delete'; pages: number[]; words?: Words | null } // words: what Explain words has after it
  | { kind: 'blank'; after: number; paper?: Paper; words?: Words }
  | { kind: 'insert'; after: number; bytes: Uint8Array; pages: number[] }
  | { kind: 'replace'; pages: number[]; bytes: Uint8Array } // these pages, made again: a cleaned scan
  | { kind: 'smaller'; bytes: Uint8Array; note: { was: number; from: number; to: number } | null }; // the same pages with lighter pictures, or the original back (null)
export type Slot = { old: number; copy?: boolean } | { blank: Paper; like: number } | { from: number };
// Where each old page went (null: deleted), and the pages turned. Kept for every change, so a comment
// made before it still finds its page.
export type Step = { from: number; map: (number | null)[]; turn?: Record<number, 1 | -1>; fresh?: number[]; count: number };
export type Trail = Record<string, Step>;

export function plan(count: number, op: PageOp): Slot[] {
  const all: Slot[] = Array.from({ length: count }, (_, old) => ({ old }));
  if (op.kind === 'rotate' || op.kind === 'replace' || op.kind === 'smaller') return all;
  if (op.kind === 'delete') return all.filter((_, i) => !op.pages.includes(i));
  if (op.kind === 'move') {
    const take = [...op.pages].sort((a, b) => a - b), rest = all.filter((_, i) => !take.includes(i));
    rest.splice(op.to - take.filter((p) => p < op.to).length, 0, ...take.map((old) => ({ old })));
    return rest;
  }
  if (op.kind === 'copy') { const at = Math.max(...op.pages) + 1; all.splice(at, 0, ...[...op.pages].sort((a, b) => a - b).map((old) => ({ old, copy: true }))); return all; }
  if (op.kind === 'blank') { all.splice(op.after + 1, 0, { blank: op.paper ?? 'plain', like: Math.max(0, op.after) }); return all; }
  all.splice(op.after + 1, 0, ...op.pages.map((from) => ({ from })));
  return all;
}
export function stepOf(count: number, op: PageOp, from: number): Step {
  const slots = plan(count, op), map: (number | null)[] = Array(count).fill(null);
  slots.forEach((s, i) => { if ('old' in s && !s.copy) map[s.old] = i; });
  return { from, map, count: slots.length, ...(op.kind === 'rotate' ? { turn: Object.fromEntries(op.pages.map((p) => [p, op.dir])) } : {}), ...(op.kind === 'replace' ? { fresh: op.pages } : {}) };
}

type Spot = { page: number; x: number; y: number };
// A point on a page turned a quarter: clockwise (x, y) → (1 − y, x); the other way (y, 1 − x).
export const turned = (dir: 1 | -1) => (x: number, y: number): [number, number] => (dir === 1 ? [1 - y, x] : [y, 1 - x]);
const forward = (s: Step, p: Spot): Spot | null => { const to = s.map[p.page]; if (to === null || to === undefined) return null; const d = s.turn?.[p.page]; const [x, y] = d ? turned(d)(p.x, p.y) : [p.x, p.y]; return { page: to, x, y }; };
const back = (s: Step, p: Spot): Spot | null => { const was = s.map.indexOf(p.page); if (was < 0) return null; const d = s.turn?.[was]; const [x, y] = d ? turned(d === 1 ? -1 : 1)(p.x, p.y) : [p.x, p.y]; return { page: was, x, y }; };
// From one version of the pages to another: back to where the two part, then forward.
export function follow(trail: Trail, from: number, to: number, p: Spot): Spot | null {
  const up = (r: number) => { const out = [r]; for (let s = trail[r]; s && out.length < 500; s = trail[s.from]) out.push(s.from); return out; };
  const a = up(from), b = up(to), meet = a.find((r) => b.includes(r));
  if (meet === undefined) return p;
  let now: Spot | null = p;
  for (const r of a.slice(0, a.indexOf(meet))) now = now && back(trail[r], now);
  for (const r of b.slice(0, b.indexOf(meet)).reverse()) now = now && forward(trail[r], now);
  return now;
}
// The version of the pages before the first change we know of: comments without one are from there.
export const firstRev = (trail: Trail, now: number) => { let r = now; for (let n = 0; trail[r] && n < 500; n++) r = trail[r].from; return r; };

const clamp = (v: number) => Math.max(0, Math.min(1, v));
// What is on a page (a box, highlight, drawing or shape) when its page is turned.
export function turnNote(name: string, a: Record<string, unknown>, dir: 1 | -1, size?: PageSize): Record<string, unknown> {
  const t = turned(dir), n = (k: string) => Number(a[k]) || 0;
  if (name === 'pdfMark') {
    const ps = [t(n('x'), n('y')), t(n('x') + n('w'), n('y')), t(n('x'), n('y') + n('h')), t(n('x') + n('w'), n('y') + n('h'))], xs = ps.map((p) => p[0]), ys = ps.map((p) => p[1]);
    return { x: clamp(Math.min(...xs)), y: clamp(Math.min(...ys)), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
  }
  if (name === 'pdfInk') return { pts: ((a.pts as [number, number][]) ?? []).map(([x, y]) => t(x, y).map((v) => +v.toFixed(4))) };
  if (name === 'pdfShape') { const p1 = t(n('x1'), n('y1')), p2 = t(n('x2'), n('y2')); return { x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1] }; }
  if (name === 'pdfBox') {
    // A text box keeps its corner and reads the right way up; its width follows the new page width.
    const ratio = size ? size.h / size.w : 1.414, [x, y] = t(n('x'), n('y')), w = Math.min(0.9, n('w') * ratio);
    return { x: clamp(dir === 1 ? x - w : x), y: clamp(y), w };
  }
  return {};
}
export type Unit = { name: string; from: number; to: number };
export function moveUnits(units: Unit[], map: (number | null)[]): Unit[] {
  return units.flatMap((u) => {
    const at = Array.from({ length: u.to - u.from + 1 }, (_, k) => map[u.from - 1 + k]).filter((v): v is number => v !== null && v !== undefined);
    return at.length ? [{ ...u, from: Math.min(...at) + 1, to: Math.max(...at) + 1 }] : [];
  });
}
