import type { El, ShapeKind } from './model';

// Where things sit on a page, with no drawing: shared by the renderer, the editor, resized copies,
// print checks and making in bulk, and checked in Node without a browser.

export type View = 'all' | 'A' | 'B';
export type Box = { x: number; y: number; w: number; h: number };

export function visible(e: El, view: View) {
  if (e.hidden) return false;
  if (view === 'A' && e.ver === 'B') return false;
  if (view === 'B' && e.ver === 'A') return false;
  return true;
}

export const isLine = (s?: ShapeKind) => s === 'line' || s === 'arrow' || s === 'double';
export const TAIL = 0.2; // the part of a speech bubble's height that is its tail

// Where the words go inside a shape.
export function textBox(e: El): { x: number; y: number; w: number; h: number } {
  const { w, h } = e;
  const pad = Math.max(8, Math.min(w, h) * 0.08);
  switch (e.shape) {
    case 'speech':
    case 'thought':
      return { x: pad + w * 0.04, y: pad, w: w - 2 * pad - w * 0.08, h: h * (1 - TAIL) - 2 * pad };
    case 'ellipse':
    case 'cloud':
    case 'shout':
    case 'star':
      return { x: w * 0.18, y: h * 0.2, w: w * 0.64, h: h * 0.6 };
    case 'triangle':
      return { x: w * 0.25, y: h * 0.45, w: w * 0.5, h: h * 0.5 };
    case 'diamond':
    case 'heart':
      return { x: w * 0.22, y: h * 0.25, w: w * 0.56, h: h * 0.5 };
    default:
      return { x: pad, y: pad, w: w - 2 * pad, h: h - 2 * pad };
  }
}

// Where a label's words go, on the page: after its number chip, if it has one.
export function labelBox(e: El): Box {
  const chip = (e.pin ?? 'number') === 'number' ? Math.min(e.h - 10, 24) : 0;
  return { x: e.x + (chip ? chip + 12 : 10), y: e.y, w: e.w - (chip ? chip + 20 : 20), h: e.h };
}

// A label's leader line runs from the point to the nearest side of its box.
export function labelEnd(e: El) {
  const ax = e.ax ?? e.x - 60;
  const ay = e.ay ?? e.y + e.h / 2;
  const cx = Math.max(e.x, Math.min(ax, e.x + e.w));
  const cy = Math.max(e.y, Math.min(ay, e.y + e.h));
  const inside = cx === ax && cy === ay;
  if (inside) return { x: e.x + e.w / 2, y: e.y + e.h / 2, ax, ay };
  // Snap to the middle of the side it meets, so lines look tidy.
  if (cx === e.x || cx === e.x + e.w) return { x: cx, y: Math.max(e.y + 8, Math.min(cy, e.y + e.h - 8)), ax, ay };
  return { x: Math.max(e.x + 12, Math.min(cx, e.x + e.w - 12)), y: cy, ax, ay };
}

// The box a thing covers on the page, turned with it: for picking things and drawing handles.
export function corners(e: El): [number, number][] {
  const cx = e.x + e.w / 2;
  const cy = e.y + e.h / 2;
  const a = ((e.t === 'label' ? 0 : e.rot ?? 0) * Math.PI) / 180;
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => {
    const dx = (sx * e.w) / 2;
    const dy = (sy * e.h) / 2;
    return [cx + dx * Math.cos(a) - dy * Math.sin(a), cy + dx * Math.sin(a) + dy * Math.cos(a)];
  });
}

// Whether a point on the page is on the thing (turned with it); `pad` makes small things easier to pick.
export function hit(e: El, x: number, y: number, pad = 0) {
  if (e.t === 'label' && e.ax != null && Math.hypot(x - e.ax, y - (e.ay ?? 0)) < 16 + pad) return true;
  const cx = e.x + e.w / 2;
  const cy = e.y + e.h / 2;
  const a = (-(e.t === 'label' ? 0 : e.rot ?? 0) * Math.PI) / 180;
  const dx = (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a);
  const dy = (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a);
  const ex = isLine(e.shape) && e.t === 'shape' ? Math.max(pad, 10) : pad;
  return Math.abs(dx) <= e.w / 2 + ex && Math.abs(dy) <= e.h / 2 + ex;
}

export function bounds(list: El[]) {
  const ps = list.flatMap(corners);
  const xs = ps.map((p) => p[0]);
  const ys = ps.map((p) => p[1]);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}
