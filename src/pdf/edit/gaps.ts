import type { EditRun, Gap } from './types';
import { join } from './runs';

// Gaps made in a PDF's own words. A changed block keeps its words whole (`full`) with the gaps as
// stretches of them, so taking a gap away puts the word back exactly. On the page a gap is one
// character that stands for nothing, as wide as `gw`, with a line drawn under it: the word itself is
// in no copy but the teacher's.
export const HOLE = '\ufffc';
export const ANSWER_RED = '#b3261e';

const len = (runs: EditRun[]) => runs.reduce((n, r) => n + r.t.length, 0);
export function cut(runs: EditRun[], from: number, to: number): EditRun[] {
  let k = 0;
  return runs.flatMap((r) => { const a = k; k += r.t.length; const t = r.t.slice(Math.max(0, from - a), Math.max(0, to - a)); return t ? [{ ...r, t }] : []; });
}
export const answerOf = (full: EditRun[], g: Gap) => cut(full, g.from, g.to).map((r) => r.t).join('').replace(/\u00ad/g, '');
export const inOrder = (gaps: Gap[]) => [...gaps].sort((a, b) => a.from - b.from);

export function withGaps(full: EditRun[], gaps: Gap[], wide: (g: Gap) => number): EditRun[] {
  const out: EditRun[] = [];
  let at = 0;
  for (const g of inOrder(gaps)) {
    if (g.from < at || g.to <= g.from) continue;
    out.push(...cut(full, at, g.from));
    const [head] = cut(full, g.from, g.to), one = [...head.t][0];
    if (g.first) out.push({ ...head, t: one, k: g.id });
    out.push({ ...head, u: undefined, t: HOLE, k: g.id, gw: +wide(g).toFixed(1) });
    at = g.to;
  }
  out.push(...cut(full, at, Infinity));
  return out;
}
// The teacher's copy: the answers in their places, in red and bold (bold still shows in black and white).
export function withAnswers(full: EditRun[], gaps: Gap[]): EditRun[] {
  const out: EditRun[] = [];
  let at = 0;
  for (const g of inOrder(gaps)) {
    if (g.from < at) continue;
    out.push(...cut(full, at, g.from), ...cut(full, g.from, g.to).map((r) => ({ ...r, b: true, c: ANSWER_RED, u: true })));
    if (g.also?.length) { const last = out[out.length - 1]; out.push({ ...last, t: ` / ${g.also.join(' / ')}`, u: undefined }); }
    at = g.to;
  }
  out.push(...cut(full, at, Infinity));
  return out;
}
// The words round the gaps were changed: the whole text again, with each gap where it now is.
export function regap(runs: EditRun[], full: EditRun[], gaps: Gap[]): { full: EditRun[]; gaps: Gap[] } {
  const out: EditRun[] = [], now: Gap[] = [], kept = new Set(runs.filter((r) => r.gw && r.t.includes(HOLE)).map((r) => r.k));
  for (const r of runs) {
    const g = r.k && kept.has(r.k) ? gaps.find((x) => x.id === r.k) : undefined;
    const { k: _k, gw: _w, ...plain } = r;
    if (!g) { if (!r.gw) out.push(plain); continue; }
    if (!r.gw || now.some((x) => x.id === g.id)) continue;
    const from = len(out);
    out.push(...cut(full, g.from, g.to));
    now.push({ ...g, from, to: len(out) });
  }
  return { full: join(out), gaps: now };
}
