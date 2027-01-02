import type { JSONContent } from '@tiptap/react';
import type { PageSize } from './pdfData';

// Answer boxes on a PDF's page: a box as tall as its place on the page (`h`, a fraction of the page's height),
// with one gap or one piece of writing in it. The learner writes straight on the page, and the box grows and
// shrinks with it. A box without a height is as it always was: as tall as what is in it.

export type BoxPlace = { page: number; x: number; y: number; w: number; h: number };
const empty = (n: JSONContent): boolean => !n.text?.trim() && (n.type === 'text' || n.type === 'hardBreak' || (n.type === 'paragraph' && (n.content ?? []).every(empty)));

/** The one question in an answer box, or null when the box is any other kind. */
export function answerIn(box: JSONContent): JSONContent | null {
  if (box.type !== 'pdfBox' || !(Number(box.attrs?.h) > 0) || box.attrs?.key || box.attrs?.art) return null;
  const full = (box.content ?? []).filter((n) => !empty(n));
  if (full.length !== 1) return null;
  const only = full[0], q = only.type === 'paragraph' ? (only.content ?? []).filter((n) => !empty(n)) : [only];
  if (q.length !== 1) return null;
  const a = q[0].attrs ?? {};
  if (a.example || !a.id) return null;
  return (q[0].type === 'gap' && !a.letters && !a.stem) || (q[0].type === 'writing' && !a.rich) ? q[0] : null;
}

const findIn = (n: JSONContent | null | undefined, type: string): JSONContent[] => !n ? [] : n.type === type ? [n] : (n.content ?? []).flatMap((c) => findIn(c, type));
/** A PDF in the task has something on it for the teacher to read, so the whole sheet is handed in. */
export const sheetToHandIn = (content: JSONContent | null | undefined, byHand: (q: { type: string }) => boolean): boolean =>
  findIn(content, 'pdfBlock').some((pdf) => { let yes = false; const go = (n: JSONContent) => { if (n.attrs?.id && !n.attrs.example && byHand({ type: String(n.type) })) yes = true; n.content?.forEach(go); }; pdf.content?.forEach((b) => { if (!b.attrs?.key) go(b); }); return yes; });
/** Whether learners write on this PDF, so a phone keeps its pages wide enough to write on. */
export const hasAnswers = (pdf: JSONContent): boolean => (pdf.content ?? []).some((b) => !!answerIn(b));

/** How far a pixel is from white paper before it is a printed line or a letter. A thin line is drawn pale. */
const DARK = 45;
/** The gap printed where somebody clicked: a line, a row of underscores or a row of dots with nothing above it.
 *  `px` is the page as pixels (RGBA), `em` the size of the words near the click. Everything is in pixels. */
export function gapAt(px: { data: Uint8ClampedArray | Uint8Array; width: number; height: number }, x: number, y: number, em: number): { left: number; right: number; y: number } | null {
  const { data, width, height } = px;
  const ink = (cx: number, cy: number) => { const i = (cy * width + cx) * 4; return data[i + 3] > 40 && (data[i] * 3 + data[i + 1] * 6 + data[i + 2]) / 10 < 255 - DARK; };
  const breaks = Math.max(3, Math.round(em * 0.55)), least = em * 1.8, x0 = Math.round(x);
  let best: { left: number; right: number; y: number; d: number } | null = null;
  for (let row = Math.max(0, Math.round(y - em * 0.8)); row <= Math.min(height - 1, Math.round(y + em * 1.6)); row++) {
    // The run of ink on this row that passes under the click.
    let l = -1, r = -1;
    for (let k = 0; k <= breaks && l < 0; k++) for (const c of [x0 - k, x0 + k]) if (l < 0 && c >= 0 && c < width && ink(c, row)) l = r = c;
    if (l < 0) continue;
    for (let c = l - 1, gap = 0; c >= 0 && gap <= breaks; c--) if (ink(c, row)) { l = c; gap = 0; } else gap++;
    for (let c = r + 1, gap = 0; c < width && gap <= breaks; c++) if (ink(c, row)) { r = c; gap = 0; } else gap++;
    if (r - l < least) continue;
    // Words have ink above them; the place to write has none.
    let over = 0, seen = 0;
    for (let up = Math.max(2, Math.round(em * 0.2)); up <= em * 0.8; up += Math.max(1, Math.round(em / 12))) for (let c = l + Math.round(em * 0.2); c <= r - Math.round(em * 0.2); c += 2) { seen++; if (row - up >= 0 && ink(c, row - up)) over++; }
    if (seen && over / seen > 0.015) continue;
    // The tops of small letters have nothing above them either, but there are letters under them.
    let below = 0, looked = 0;
    for (let dn = Math.max(2, Math.round(em * 0.15)); dn <= em * 0.4; dn += Math.max(1, Math.round(em / 12))) for (let c = l + Math.round(em * 0.2); c <= r - Math.round(em * 0.2); c += 2) { looked++; if (row + dn < height && ink(c, row + dn)) below++; }
    if (looked && below / looked > 0.05) continue;
    const d = Math.abs(row - (y + em * 0.3));
    if (!best || d < best.d) best = { left: l, right: r + 1, y: row, d };
  }
  return best && { left: best.left, right: best.right, y: best.y };
}

/** Where a new answer box goes: over the printed gap when there is one there, else round the click. `fs`: the size of
 *  the words near it, in points. */
export function placeAt(kind: 'gap' | 'writing', at: { page: number; x: number; y: number }, size: PageSize, fs: number, line?: { left: number; right: number; y: number } | null): BoxPlace {
  const tall = (kind === 'gap' ? fs * 1.75 : Math.max(fs * 8, 96)) / size.h, keep = (v: number, max: number) => Math.max(0, Math.min(max, v));
  if (line) {
    const w = Math.min(1, line.right - line.left + 0.004), h = tall;
    return { page: at.page, x: keep(line.left - 0.002, 1 - w), y: keep(line.y - (kind === 'gap' ? h - (fs * 0.3) / size.h : fs * 1.4 / size.h), 1 - h), w, h };
  }
  const w = kind === 'gap' ? 0.2 : Math.min(0.8, Math.max(0.3, 0.92 - at.x));
  return { page: at.page, x: keep(at.x, 1 - w), y: keep(at.y - (kind === 'gap' ? tall / 2 : 0), 1 - tall), w, h: tall };
}
/** A new box clicked just under (or over) one that is there stands clear of it, so neither covers the other's words. */
export function clearOf(place: BoxPlace, y: number, others: BoxPlace[]): BoxPlace {
  const near = others.find((o) => o.page === place.page && o.h > 0 && place.x < o.x + o.w && o.x < place.x + place.w && place.y < o.y + o.h && o.y < place.y + place.h);
  if (!near) return place;
  const to = y >= near.y + near.h ? near.y + near.h + 0.001 : y <= near.y ? near.y - place.h - 0.001 : place.y;
  return to < 0 || to + place.h > 1 || others.some((o) => o !== near && o.page === place.page && o.h > 0 && place.x < o.x + o.w && o.x < place.x + place.w && to < o.y + o.h && o.y < to + place.h) ? place : { ...place, y: to };
}
/** A box drawn by dragging, never too small to write in. */
export function placeDrawn(page: number, a: { x: number; y: number }, b: { x: number; y: number }, size: PageSize): BoxPlace {
  const w = Math.max(24 / size.w, Math.abs(b.x - a.x)), h = Math.max(12 / size.h, Math.abs(b.y - a.y));
  return { page, x: Math.min(1 - w, Math.min(a.x, b.x)), y: Math.min(1 - h, Math.min(a.y, b.y)), w, h };
}
