import type { CSSProperties } from 'react';

// Mind maps and trees with branches on branches. Each box can name its parent box (`parent`, the
// parent's `id`); a box with no parent, or a parent that isn't there, hangs off the first box, so
// every older diagram is one level deep and keeps its look. The same layout is used in the editor,
// for learners and on paper.

export type DCell = { id?: string | null; parent?: string | null };
export type Place = { row: number; col: number; rowSpan: number; colSpan: number; side: -1 | 0 | 1 };
export type Layout = { parent: (number | null)[]; depth: number[]; deep: boolean; places: Place[]; rows: number; cols: number };

export const BRANCHING = new Set(['mind', 'tree']);
// Room for a real map: the + on every box adds up to this many.
export const DEEP_MAX = 40;
// Round the middle of a mind map there is a place for eight branches; with more they stand in two lists.
export const ROUND_MAX = 8;

export function parentsOf(cells: DCell[]): (number | null)[] {
  const at = new Map<string, number>();
  cells.forEach((c, i) => { if (c.id) at.set(String(c.id), i); });
  const parent = cells.map((c, i) => {
    if (i === 0) return null;
    const p = c.parent ? at.get(String(c.parent)) : undefined;
    return p === undefined || p === i ? 0 : p;
  });
  // A loop (a box under its own branch) is cut: that box goes back under the first box.
  parent.forEach((_, i) => {
    const seen = new Set<number>([i]);
    let p = parent[i];
    while (p !== null && p !== 0) {
      if (seen.has(p)) { parent[i] = 0; break; }
      seen.add(p);
      p = parent[p];
    }
  });
  return parent;
}

export function layoutOf(kind: string, cells: DCell[]): Layout {
  const parent = parentsOf(cells);
  const kids: number[][] = cells.map(() => []);
  parent.forEach((p, i) => { if (p !== null) kids[p].push(i); });
  const depth = cells.map(() => 0);
  const walkDepth = (i: number, d: number) => { depth[i] = d; kids[i].forEach((k) => walkDepth(k, d + 1)); };
  if (cells.length) walkDepth(0, 0);
  const deep = BRANCHING.has(kind) && (depth.some((d) => d >= 2) || (kind === 'mind' && cells.length - 1 > ROUND_MAX));
  const places: Place[] = cells.map(() => ({ row: 1, col: 1, rowSpan: 1, colSpan: 1, side: 0 }));
  const leaves = (i: number): number => (kids[i].length ? kids[i].reduce((s, k) => s + leaves(k), 0) : 1);
  if (!deep) return { parent, depth, deep, places, rows: 1, cols: 1 };

  if (kind === 'tree') {
    // Rows by level; each box spans the columns of the boxes under it.
    const place = (i: number, col: number) => {
      const span = leaves(i);
      places[i] = { row: depth[i] + 1, col, rowSpan: 1, colSpan: span, side: 0 };
      let c = col;
      kids[i].forEach((k) => { place(k, c); c += leaves(k); });
    };
    place(0, 1);
    return { parent, depth, deep, places, rows: Math.max(...depth) + 1, cols: leaves(0) };
  }

  // Mind map: the first half of the branches to the right of the middle, the rest to the left;
  // each level a column further out, each box as tall as the boxes beyond it.
  const top = kids[0];
  const right = top.slice(0, Math.ceil(top.length / 2));
  const left = top.slice(right.length);
  const reach = (list: number[]) => list.reduce((m, i) => Math.max(m, ...sub(i).map((j) => depth[j])), 0);
  const sub = (i: number): number[] => [i, ...kids[i].flatMap(sub)];
  const maxR = reach(right);
  const maxL = reach(left);
  const centre = maxL + 1;
  const tall = (list: number[]) => list.reduce((s, i) => s + leaves(i), 0);
  const rows = Math.max(1, tall(right), tall(left));
  const lay = (list: number[], side: -1 | 1) => {
    let row = 1 + Math.floor((rows - tall(list)) / 2);
    const place = (i: number, r: number) => {
      const span = leaves(i);
      places[i] = { row: r, col: centre + side * depth[i], rowSpan: span, colSpan: 1, side };
      let rr = r;
      kids[i].forEach((k) => { place(k, rr); rr += leaves(k); });
    };
    list.forEach((i) => { place(i, row); row += leaves(i); });
  };
  lay(right, 1);
  lay(left, -1);
  places[0] = { row: 1, col: centre, rowSpan: rows, colSpan: 1, side: 0 };
  return { parent, depth, deep, places, rows, cols: maxL + 1 + maxR };
}

// Where a box sits in the grid of a deep diagram.
export function placeStyle(kind: string, p: Place): CSSProperties {
  if (kind === 'tree') return { gridRow: p.row, gridColumn: `${p.col} / span ${p.colSpan}`, justifySelf: 'center' };
  return { gridRow: `${p.row} / span ${p.rowSpan}`, gridColumn: p.col, alignSelf: 'center', justifySelf: p.side > 0 ? 'start' : p.side < 0 ? 'end' : 'center' };
}

// Where a new box goes: after the last box of this box's branch, so the order reads like the map.
export function endOfBranch(cells: DCell[], i: number): number {
  const parent = parentsOf(cells);
  const under = (j: number): boolean => { let p = parent[j]; while (p !== null) { if (p === i) return true; p = parent[p]; } return false; };
  let last = i;
  cells.forEach((_, j) => { if (j > i && under(j)) last = j; });
  return last;
}
