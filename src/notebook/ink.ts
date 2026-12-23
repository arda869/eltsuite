import { getStroke } from 'perfect-freehand';
import type { InkItem, Item, ShapeItem } from './pageDoc';

export type Box = { x: number; y: number; w: number; h: number };
const triples = (p: number[]) => { const out: number[][] = []; for (let i = 0; i + 1 < p.length; i += 3) out.push([p[i], p[i + 1], (p[i + 2] ?? 50) / 100]); return out; };

export function inkPath(p: number[], size: number, marker?: boolean) {
  const pts = triples(p), flat = pts.every((q) => q[2] === 0.5);
  const line = getStroke(pts, { size: marker ? size : size * 1.25, thinning: marker ? 0 : 0.5, smoothing: 0.6, streamline: 0.45, simulatePressure: flat, last: true });
  if (!line.length) return '';
  const mid = (a: number, b: number) => ((a + b) / 2).toFixed(1);
  let d = `M${line[0][0].toFixed(1)} ${line[0][1].toFixed(1)}Q`;
  line.forEach(([x, y], i) => { const [a, b] = line[(i + 1) % line.length]; d += `${x.toFixed(1)} ${y.toFixed(1)} ${mid(x, a)} ${mid(y, b)} `; });
  return d + 'Z';
}
export function arrowHead(s: ShapeItem) {
  const a = Math.atan2(s.h, s.w), l = 12 + s.s * 2.5, at = (d: number) => `${s.x + s.w - l * Math.cos(a + d)} ${s.y + s.h - l * Math.sin(a + d)}`;
  return `M${at(-0.45)}L${s.x + s.w} ${s.y + s.h}L${at(0.45)}`;
}
export function boxOf(i: Item, noteHeight = 40): Box {
  if (i.k === 'note') return { x: i.x, y: i.y, w: i.w, h: noteHeight };
  if (i.k === 'ink') {
    const xs: number[] = [], ys: number[] = [];
    for (let n = 0; n + 1 < i.p.length; n += 3) { xs.push(i.p[n]); ys.push(i.p[n + 1]); }
    const pad = i.s / 2 + 1, x = Math.min(...xs) - pad, y = Math.min(...ys) - pad;
    return { x: i.x + x, y: i.y + y, w: Math.max(...xs) + pad - x, h: Math.max(...ys) + pad - y };
  }
  return { x: Math.min(i.x, i.x + i.w), y: Math.min(i.y, i.y + i.h), w: Math.abs(i.w), h: Math.abs(i.h) };
}
const toSegment = (x: number, y: number, ax: number, ay: number, bx: number, by: number) => {
  const dx = bx - ax, dy = by - ay, t = dx || dy ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))) : 0;
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
};
/** Whether the eraser or a click at this place touches the stroke or shape. */
export function touches(i: InkItem | ShapeItem, x: number, y: number, reach: number) {
  const r = reach + i.s / 2;
  if (i.k === 'ink') {
    for (let n = 0; n + 1 < i.p.length; n += 3) { const m = n + 4 < i.p.length ? n + 3 : n; if (toSegment(x - i.x, y - i.y, i.p[n], i.p[n + 1], i.p[m], i.p[m + 1]) < r) return true; }
    return false;
  }
  const { x: ax, y: ay } = i, bx = ax + i.w, by = ay + i.h;
  if (i.f === 'line' || i.f === 'arrow') return toSegment(x, y, ax, ay, bx, by) < r;
  if (i.f === 'rect') return Math.min(toSegment(x, y, ax, ay, bx, ay), toSegment(x, y, bx, ay, bx, by), toSegment(x, y, bx, by, ax, by), toSegment(x, y, ax, by, ax, ay)) < r;
  const rx = Math.abs(i.w) / 2 || 1, ry = Math.abs(i.h) / 2 || 1, d = Math.hypot((x - ax - i.w / 2) / rx, (y - ay - i.h / 2) / ry);
  return Math.abs(d - 1) * Math.min(rx, ry) < r;
}
/** Whether most of an item is inside a loop drawn round it. */
export function inLoop(b: Box, loop: number[][]) {
  const inside = (x: number, y: number) => { let on = false; for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) { const [xi, yi] = loop[i], [xj, yj] = loop[j]; if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) on = !on; } return on; };
  let n = 0;
  for (const fx of [0.1, 0.5, 0.9]) for (const fy of [0.1, 0.5, 0.9]) if (inside(b.x + fx * b.w, b.y + fy * b.h)) n++;
  return n >= 5;
}
