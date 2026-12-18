import type { DPage, El } from './model';
import { bounds, hit, isLine, visible, type Box, type View } from './geometry';
import { clippedLines, hasWords, type Measure } from './textFit';
import { mmToPx } from './units';

// Print and accessibility checks (D04): what would go wrong on paper or for someone using a screen
// reader, page by page. Each check names the thing it is about, so the editor can take you to it.

export type Rule = 'clip' | 'missing-picture' | 'empty-frame' | 'low-res' | 'off-page' | 'outside-safe' | 'contrast' | 'no-alt' | 'reading-order';
export type Check = { key: string; page: string; el: string; rule: Rule; lines?: string[]; ratio?: number; ppi?: number };
export type CheckOptions = {
  measure: Measure;
  // Whether a picture has loaded, is still loading, or couldn't be found.
  picture: (id: string) => 'ok' | 'loading' | 'missing';
  safeMm: number;
  view?: View;
};

export const SAFE_MM = 5; // most classroom printers can't print closer to the edge than this
export const MIN_PPI = 150;
const INK = '#262420';

// ------------------------------------------------------------------ colours

export function parseColour(c?: string): [number, number, number, number] | null {
  if (!c) return null;
  const s = c.trim().toLowerCase();
  if (s === 'none' || s === 'transparent') return [0, 0, 0, 0];
  let m = s.match(/^#([0-9a-f]{3,8})$/);
  if (m) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = [...h].map((x) => x + x).join('');
    if (h.length !== 6 && h.length !== 8) return null;
    const n = (i: number) => parseInt(h.slice(i, i + 2), 16);
    return [n(0), n(2), n(4), h.length === 8 ? n(6) / 255 : 1];
  }
  m = s.match(/^rgba?\(([^)]+)\)$/);
  if (m) {
    const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    if (p.length < 3 || p.slice(0, 3).some((v) => !Number.isFinite(v))) return null;
    return [p[0], p[1], p[2], Number.isFinite(p[3]) ? p[3] : 1];
  }
  return null;
}
const lin = (v: number) => {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
export const luminance = ([r, g, b]: number[]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
export function contrastRatio(a: string, b: string): number | null {
  const x = parseColour(a);
  const y = parseColour(b);
  if (!x || !y || x[3] < 1 || y[3] < 1) return null;
  const [l1, l2] = [luminance(x), luminance(y)].sort((p, q) => q - p);
  return (l1 + 0.05) / (l2 + 0.05);
}
const opaque = (c?: string) => {
  const p = parseColour(c);
  return !!p && p[3] >= 1;
};
// Large text (24 px, or bold from about 18.7 px) needs 3 to 1; other text 4.5 to 1.
const largeText = (e: El) => (e.size ?? 22) >= 24 || (!!e.bold && (e.size ?? 22) >= 18.66);

// The colour a thing's words are drawn in, and what is behind them, if we can tell.
function wordColours(e: El, below: El[], page: DPage): { fg: string; bg: string } | null {
  // A label's words are always ink (its colour is for its line, point and number).
  if (e.t === 'label') return { fg: INK, bg: e.fill ?? '#ffffff' };
  const fg = e.color ?? INK;
  if (e.hl && opaque(e.hl)) return { fg, bg: e.hl };
  if (e.t === 'shape' && opaque(e.fill) && (e.opacity ?? 1) >= 1) return { fg, bg: e.fill! };
  const b = bounds([e]);
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  // The thing straight behind the middle of the words.
  for (const o of [...below].reverse()) {
    if (!hit(o, cx, cy)) continue;
    if ((o.opacity ?? 1) < 1) return null;
    if (o.t === 'shape' && !isLine(o.shape)) {
      if (opaque(o.fill)) return { fg, bg: o.fill! };
      continue; // an outline only: look further back
    }
    if (o.t === 'label' || o.t === 'wordbank') return { fg, bg: o.fill ?? '#ffffff' };
    if (o.t === 'text' || o.t === 'path' || o.t === 'lines') continue;
    return null; // a picture, a person or a cover: we can't tell
  }
  if (page.scene && page.scene !== 'plain') return null;
  return { fg, bg: page.bg || '#ffffff' };
}

// ------------------------------------------------------------------ reading order

// Things with words, in the order they are read: the order of the layers, back to front.
const readable = (e: El) => hasWords(e) || e.t === 'wordbank';
export function layerOrder(els: El[]) {
  return els.filter(readable).sort((a, b) => a.z - b.z || a.id.localeCompare(b.id));
}
// The order they look: top to bottom, and left to right along a row.
export function lookOrder(els: El[]) {
  const list = els.filter(readable).map((e) => ({ e, b: bounds([e]) })).sort((a, b) => a.b.y - b.b.y || a.b.x - b.b.x);
  const rows: { top: number; bottom: number; items: typeof list }[] = [];
  for (const it of list) {
    const row = rows.find((r) => Math.min(r.bottom, it.b.y + it.b.h) - Math.max(r.top, it.b.y) > Math.min(r.bottom - r.top, it.b.h) * 0.5);
    if (row) (row.items.push(it), (row.top = Math.min(row.top, it.b.y)), (row.bottom = Math.max(row.bottom, it.b.y + it.b.h)));
    else rows.push({ top: it.b.y, bottom: it.b.y + it.b.h, items: [it] });
  }
  return rows.sort((a, b) => a.top - b.top).flatMap((r) => r.items.sort((a, b) => a.b.x - b.b.x).map((i) => i.e));
}
// The layer changes that put the words in the order they look, keeping every other thing where it is.
export function readingOrderFix(els: El[]): Record<string, { z: number }> {
  const zs = layerOrder(els).map((e) => e.z);
  const want = lookOrder(els);
  const out: Record<string, { z: number }> = {};
  want.forEach((e, i) => {
    if (e.z !== zs[i]) out[e.id] = { z: zs[i] };
  });
  return out;
}

// What a screen reader hears for a page: its words and its pictures' descriptions, in reading order.
export function pageDescription(page: DPage, els: El[], view: View = 'all') {
  const shown = els.filter((e) => e.page === page.id && visible(e, view)).sort((a, b) => a.z - b.z || a.id.localeCompare(b.id));
  const parts: string[] = [];
  for (const e of shown) {
    if (e.decorative) continue;
    if ((e.t === 'image' || e.t === 'art') && e.alt?.trim()) parts.push(e.alt.trim());
    else if (readable(e) && e.text?.trim()) parts.push(e.text.trim().replace(/\s+/g, ' '));
  }
  return parts.join('. ').replace(/\.\./g, '.');
}

// ------------------------------------------------------------------ the checks

export function safeArea(page: { w: number; h: number }, mm: number): Box {
  const m = mmToPx(Math.max(0, mm));
  return { x: m, y: m, w: Math.max(0, page.w - 2 * m), h: Math.max(0, page.h - 2 * m) };
}
const inside = (b: Box, r: Box, slack = 0.5) => b.x >= r.x - slack && b.y >= r.y - slack && b.x + b.w <= r.x + r.w + slack && b.y + b.h <= r.y + r.h + slack;
const overlaps = (b: Box, r: Box) => b.x < r.x + r.w && b.x + b.w > r.x && b.y < r.y + r.h && b.y + b.h > r.y;

// Pixels of the picture per inch of paper, at the size it is on the page.
export function picturePpi(e: El): number | null {
  if (!(e.iw && e.ih && e.w > 0 && e.h > 0)) return null;
  const c = e.crop ?? { x: 0, y: 0, w: 1, h: 1 };
  return Math.min((e.iw * c.w) / (e.w / 96), (e.ih * c.h) / (e.h / 96));
}

export function checkDesign(pages: DPage[], els: El[], o: CheckOptions): { checks: Check[]; decorative: El[] } {
  const checks: Check[] = [];
  const decorative: El[] = [];
  const add = (page: DPage, e: El, rule: Rule, extra: Partial<Check> = {}) => checks.push({ key: `${rule}:${e.id}`, page: page.id, el: e.id, rule, ...extra });
  for (const page of pages) {
    const here = els.filter((e) => e.page === page.id && visible(e, o.view ?? 'all')).sort((a, b) => a.z - b.z || a.id.localeCompare(b.id));
    const sheet: Box = { x: 0, y: 0, w: page.w, h: page.h };
    const safe = safeArea(page, o.safeMm);
    here.forEach((e, i) => {
      if (e.decorative) decorative.push(e);
      const b = bounds([e]);
      // Words cut off by their box or the page edge.
      const cut = clippedLines(e, page, o.measure);
      if (cut.length) add(page, e, 'clip', { lines: cut });
      // Pictures: missing, an empty frame, or too few pixels for the size they print at.
      if (e.t === 'image') {
        if (!e.img) add(page, e, 'empty-frame');
        else if (o.picture(e.img) === 'missing') add(page, e, 'missing-picture');
        else {
          const ppi = picturePpi(e);
          if (ppi !== null && ppi < MIN_PPI) add(page, e, 'low-res', { ppi: Math.round(ppi) });
        }
      }
      // Words and labels off the page, or too near its edge to print.
      const wordy = readable(e) || e.t === 'qr' || e.t === 'lines';
      const pointOff = e.t === 'label' && e.ax != null && (e.ax < 0 || e.ay! < 0 || e.ax > page.w || e.ay! > page.h);
      if (!cut.length && (pointOff || (wordy && !overlaps(b, sheet)) || (e.t === 'label' && !inside(b, sheet)))) add(page, e, 'off-page');
      else if (!cut.length && wordy && !inside(b, safe)) add(page, e, 'outside-safe');
      // Words that are hard to read against what is behind them.
      if (hasWords(e)) {
        const c = wordColours(e, here.slice(0, i), page);
        const ratio = c ? contrastRatio(c.fg, c.bg) : null;
        if (ratio !== null && ratio < (largeText(e) ? 3 : 4.5) && !(e.outline && e.outline >= 2)) add(page, e, 'contrast', { ratio: Math.round(ratio * 10) / 10 });
      }
      // Pictures with no description, unless they are only decoration.
      if (((e.t === 'image' && e.img) || e.t === 'art') && !e.decorative && !e.alt?.trim()) add(page, e, 'no-alt');
    });
    // Words read in a different order from how they look.
    const fix = readingOrderFix(here);
    // The warning focuses the first thing, as it looks, that is read out of turn.
    const first = lookOrder(here).find((e) => fix[e.id]);
    if (first) checks.push({ key: `reading-order:${page.id}`, page: page.id, el: first.id, rule: 'reading-order' });
  }
  return { checks, decorative };
}

// ------------------------------------------------------------------ quick fixes

// Moves a thing inside the safe area by the least it can. Too big to fit: it is centred in it.
export function safeFix(e: El, page: { w: number; h: number }, mm: number): Partial<El> {
  const b = bounds([e]);
  const s = safeArea(page, mm);
  const along = (p: number, size: number, start: number, room: number) => (size > room ? start + (room - size) / 2 - p : p < start ? start - p : p + size > start + room ? start + room - p - size : 0);
  const dx = Math.round(along(b.x, b.w, s.x, s.w) * 100) / 100;
  const dy = Math.round(along(b.y, b.h, s.y, s.h) * 100) / 100;
  return { x: e.x + dx, y: e.y + dy };
}

// Words in ink or white, whichever is easier to read on what is behind them. A label's words are
// always ink, so it gets a white box instead.
export function contrastFix(e: El, els: El[], page: DPage): Partial<El> | null {
  if (e.t === 'label') return { fill: '#ffffff' };
  const here = els.filter((x) => x.page === e.page).sort((a, b) => a.z - b.z || a.id.localeCompare(b.id));
  const c = wordColours(e, here.slice(0, here.findIndex((x) => x.id === e.id)), page);
  if (!c) return null;
  const ink = contrastRatio(INK, c.bg) ?? 0;
  const white = contrastRatio('#ffffff', c.bg) ?? 0;
  return { color: ink >= white ? INK : '#ffffff' };
}
