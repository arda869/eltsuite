// Where a picture, text box, chart, map or shape stands in a Collab document (Settings → Place).
// `null` is in line with the words, as everything was before; the attribute is only in documents
// (placeNode.ts), so a lesson never has it. Lengths are px at 96 per inch, the document's own unit.

export type Wrap = 'square' | 'tb' | 'behind' | 'front';
export type Side = 'both' | 'left' | 'right';
export type Place = {
  wrap: Wrap;
  /** Which side of it the words use (square only). */
  side: Side;
  /** `text`: moves with its paragraph (x from the text's left edge, y from the paragraph's top).
   *  `page`: fixed on the page (x and y from the page's corner). */
  from: 'text' | 'page';
  x: number;
  y: number;
  /** Clear space round it, where words go round it. */
  gap: number;
  /** Order among the things in the same layer: higher is nearer the front. */
  z: number;
  /** Turned, in degrees clockwise. */
  rot: number;
  /** Width, for a text box, chart or map (a picture and a shape have their own). */
  w?: number;
};
export const WRAPS: { value: Wrap | 'line'; label: string; tip: string }[] = [
  { value: 'line', label: 'In line', tip: 'The item sits in the line, like a big letter' },
  { value: 'square', label: 'Square', tip: 'Text wraps around the item' },
  { value: 'tb', label: 'Top and bottom', tip: 'Text above and below the item only' },
  { value: 'behind', label: 'Behind text', tip: 'The item is behind the text' },
  { value: 'front', label: 'In front of text', tip: 'The item covers the text' },
];
export const PLACEABLE = ['picture', 'textBox', 'chart', 'map', 'docShape'] as const;
/** Things with no width of their own: it is kept in the place. */
export const WIDE = new Set(['textBox', 'chart', 'map']);
export const DEFAULT_GAP = 12;
/** Words never go in a strip narrower than this. */
export const MIN_STRIP = 56;

const num = (v: unknown, lo: number, hi: number, or: number) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n * 10) / 10)) : or; };
/** A place from anywhere (an attribute, pasted HTML, a Word file), or null when it isn't one. */
export function readPlace(v: unknown): Place | null {
  let o = v;
  if (typeof v === 'string') { try { o = JSON.parse(v); } catch { return null; } }
  if (!o || typeof o !== 'object') return null;
  const p = o as Record<string, unknown>;
  if (!['square', 'tb', 'behind', 'front'].includes(String(p.wrap))) return null;
  return {
    wrap: p.wrap as Wrap,
    side: p.side === 'left' || p.side === 'right' ? p.side : 'both',
    from: p.from === 'page' ? 'page' : 'text',
    x: num(p.x, -2000, 4000, 0),
    y: num(p.y, -4000, 6000, 0),
    gap: num(p.gap, 0, 200, DEFAULT_GAP),
    z: Math.round(num(p.z, -400, 400, 0)),
    rot: ((num(p.rot, -3600, 3600, 0) % 360) + 360) % 360,
    ...(Number(p.w) > 0 ? { w: num(p.w, 40, 2000, 300) } : {}),
  };
}
export const newPlace = (wrap: Wrap, more: Partial<Place> = {}): Place => ({ wrap, side: 'both', from: 'text', x: 0, y: 0, gap: DEFAULT_GAP, z: 0, rot: 0, ...more });

/** The box round a thing of w × h turned by `rot` degrees. */
export function turned(w: number, h: number, rot: number) {
  const a = (rot * Math.PI) / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
  return { w: w * c + h * s, h: w * s + h * c };
}
/** Its layer in CSS: behind the words, among them, or over them. */
export const layerOf = (p: Place) => (p.wrap === 'behind' ? -500 : p.wrap === 'front' ? 1400 : 500) + p.z;

/** One page of the text: which part of the flow it holds, and where that starts on the page. */
export type Sheet = { from: number; top: number; room: number };
/** The page itself; `paged` false is one long page with no edges (Pageless). */
export type Env = { paged: boolean; w: number; h: number; left: number; width: number };
export type Spot = { page: number; x: number; y: number; w: number; h: number };
export type Zone = { page: number; top: number; bottom: number; left: number; right: number; side: Side; full: boolean };

export const sheetAt = (sheets: Sheet[], y: number) => { let k = 0; while (k + 1 < sheets.length && sheets[k + 1].from <= y + 0.5) k++; return k; };

/** Where a thing goes: which page, and its left and top there. `anchor` is its paragraph's top in the flow. */
export function spotOf(p: Place, size: { w: number; h: number }, anchor: number, sheets: Sheet[], env: Env): Spot {
  const box = turned(size.w, size.h, p.rot);
  // How far the turned box stands out round the thing itself.
  const ox = (box.w - size.w) / 2, oy = (box.h - size.h) / 2;
  if (!env.paged) {
    // Pageless has no page to be fixed to: it stands by its paragraph.
    const x = p.from === 'page' ? p.x - env.left : p.x, y = p.from === 'page' ? 0 : p.y;
    return { page: 0, w: size.w, h: size.h, x: Math.max(ox, Math.min(Math.max(ox, env.width - size.w - ox), x)), y: Math.max(oy, anchor + y) };
  }
  const page = sheetAt(sheets, anchor), s = sheets[page];
  const x = p.from === 'page' ? p.x : env.left + p.x;
  const y = p.from === 'page' ? p.y : s.top + (anchor - s.from) + p.y;
  // It stays on its page: never cut by the bottom edge, and always partly on it.
  return { page, w: size.w, h: size.h, x: Math.max(24 - size.w, Math.min(env.w - 24, x)), y: Math.max(Math.min(oy, 0), Math.min(Math.max(0, env.h - size.h - oy), y)) };
}
/** The part of the text's flow it keeps clear, or null when words don't go round it. A thing that moves with
 * a paragraph and stands below its top never changes the lines above it: they would move the paragraph, and
 * the thing with it, for ever. */
export function zoneOf(p: Place, spot: Spot, sheets: Sheet[], env: Env, anchor = 0): Zone | null {
  if (p.wrap !== 'square' && p.wrap !== 'tb') return null;
  const box = turned(spot.w, spot.h, p.rot), cx = spot.x + spot.w / 2, cy = spot.y + spot.h / 2;
  const s = env.paged ? sheets[spot.page] : { from: 0, top: 0, room: Infinity };
  const lift = s.from - s.top, off = env.paged ? env.left : 0;
  const top = Math.max(s.from, p.from === 'text' && p.y >= 0 ? anchor : 0, cy - box.h / 2 - p.gap + lift), bottom = Math.min(s.from + s.room, cy + box.h / 2 + p.gap + lift);
  if (bottom - top < 1) return null;
  return { page: spot.page, top, bottom, left: cx - box.w / 2 - p.gap - off, right: cx + box.w / 2 + p.gap - off, side: p.side, full: p.wrap === 'tb' };
}

/** The strips of a line (from `left` to `right`) that words can use beside these zones, left to right. */
export function stripsOf(zones: Pick<Zone, 'left' | 'right' | 'side' | 'full'>[], left: number, right: number, min = MIN_STRIP): [number, number][] {
  const shut = zones.map((z): [number, number] => (z.full ? [left, right] : [z.side === 'right' ? left : z.left, z.side === 'left' ? right : z.right])).sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [];
  let at = left;
  for (const [a, b] of shut) { if (a - at >= min) out.push([at, Math.min(a, right)]); at = Math.max(at, b); }
  if (right - at >= min) out.push([at, right]);
  return out.filter(([a, b]) => b - a >= min);
}
/** What is left between the strips: where nothing is written. */
export function shutOf(strips: [number, number][], left: number, right: number): [number, number][] {
  const out: [number, number][] = [];
  let at = left;
  for (const [a, b] of strips) { if (a - at > 0.5) out.push([at, a]); at = b; }
  if (right - at > 0.5) out.push([at, right]);
  return out;
}

/** The order number that brings a thing to the front, or sends it to the back, of its layer. */
export function orderFor(all: { p: Place; own: boolean }[], dir: 'front' | 'back'): number {
  const own = all.find((a) => a.own)!.p, layer = (p: Place) => (p.wrap === 'behind' ? 0 : p.wrap === 'front' ? 2 : 1);
  const rest = all.filter((a) => !a.own && layer(a.p) === layer(own)).map((a) => a.p.z);
  if (!rest.length) return own.z;
  return dir === 'front' ? Math.max(own.z, Math.max(...rest) + 1) : Math.min(own.z, Math.min(...rest) - 1);
}
