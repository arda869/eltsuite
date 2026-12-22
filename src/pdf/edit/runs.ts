// The words being typed, as the pieces the engine works with. Only text here, no screen.
import type { EditRun } from './types';

export const textOf = (runs: EditRun[]) => runs.map((r) => r.t).join('');
type Look = Partial<Pick<EditRun, 'b' | 'i' | 'u' | 'z' | 'c' | 'f'>>;
const same = (a: EditRun, b: EditRun) => a.s === b.s && a.b === b.b && a.i === b.i && !!a.u === !!b.u && a.z === b.z && a.c === b.c && a.f === b.f && a.r === b.r && a.k === b.k && a.gw === b.gw;
export function join(runs: EditRun[]): EditRun[] {
  const out: EditRun[] = [];
  for (const r of runs) { const l = out[out.length - 1]; if (!r.t) continue; if (l && same(l, r)) l.t += r.t; else out.push({ ...r }); }
  return out;
}
// A new look for some of the words (or all of them, when nothing is chosen).
export function dress(runs: EditRun[], from: number, to: number, look: Look): EditRun[] {
  if (from >= to) { from = 0; to = Infinity; }
  let k = 0;
  return join(runs.flatMap((r) => {
    const a = k, z = (k += r.t.length), x = Math.max(a, from) - a, y = Math.min(z, to) - a;
    if (x >= y) return [r];
    return [{ ...r, t: r.t.slice(0, x) }, { ...r, ...look, t: r.t.slice(x, y) }, { ...r, t: r.t.slice(y) }];
  }));
}
// The space before each of these places becomes the end of a line.
export function breakAt(runs: EditRun[], at: number[]): EditRun[] {
  let k = 0;
  return runs.map((r) => { const t = [...r.t].map((c, i) => (c === ' ' && at.includes(k + i + 1) ? '\n' : c)).join(''); k += r.t.length; return { ...r, t }; });
}
// The pieces in a stretch of the words.
export function within(runs: EditRun[], from: number, to: number): EditRun[] {
  let k = 0;
  const all = from >= to, got = runs.filter((r) => { const a = k; k += r.t.length; return all || (a < to && k > from); });
  return got.length ? got : runs.slice(0, 1);
}
// What changed, word by word: “sixty” → “seventy”.
export function wordChanges(before: string, after: string): { old: string; now: string }[] {
  const a = before.replace(/\u00ad/g, '').split(/\s+/).filter(Boolean), b = after.replace(/\u00ad/g, '').split(/\s+/).filter(Boolean);
  if (a.length * b.length > 400_000) return [{ old: before, now: after }];
  const n = a.length, m = b.length, t = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) t[i][j] = a[i] === b[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
  const out: { old: string[]; now: string[] }[] = [];
  let i = 0, j = 0, open = false;
  while (i < n || j < m) {
    if (i < n && j < m && a[i] === b[j]) { i++; j++; open = false; continue; }
    if (!open) { out.push({ old: [], now: [] }); open = true; }
    if (j >= m || (i < n && t[i + 1][j] >= t[i][j + 1])) out[out.length - 1].old.push(a[i++]); else out[out.length - 1].now.push(b[j++]);
  }
  return out.map((x) => ({ old: x.old.join(' '), now: x.now.join(' ') }));
}
