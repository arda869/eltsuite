import type { ShapeKind } from './PdfNodes';

// The drawing of a shape on its page. The page's shape (taller than wide) is kept, so ticks and
// arrowheads aren't stretched.
export function shapeInner(a: { kind: ShapeKind; x1: number; y1: number; x2: number; y2: number }, ratio: number, stroke: string): string {
  const x1 = a.x1, y1 = a.y1 * ratio, x2 = a.x2, y2 = a.y2 * ratio;
  const l = Math.min(x1, x2), t = Math.min(y1, y2), w = Math.abs(x2 - x1), h = Math.abs(y2 - y1);
  const sw = `stroke="${stroke}" fill="none" stroke-width="2.4" vector-effect="non-scaling-stroke" stroke-linecap="round" stroke-linejoin="round"`;
  if (a.kind === 'line') return `<path d="M${x1} ${y1}L${x2} ${y2}" ${sw}/>`;
  if (a.kind === 'arrow') {
    const ang = Math.atan2(y2 - y1, x2 - x1), len = Math.min(0.03, Math.hypot(x2 - x1, y2 - y1) * 0.35);
    const p = (d: number) => `${x2 - len * Math.cos(ang + d)} ${y2 - len * Math.sin(ang + d)}`;
    return `<path d="M${x1} ${y1}L${x2} ${y2}M${p(0.45)}L${x2} ${y2}L${p(-0.45)}" ${sw}/>`;
  }
  if (a.kind === 'rect') return `<rect x="${l}" y="${t}" width="${w}" height="${h}" rx="${Math.min(w, h) * 0.06}" ${sw}/>`;
  if (a.kind === 'ellipse') return `<ellipse cx="${l + w / 2}" cy="${t + h / 2}" rx="${w / 2}" ry="${h / 2}" ${sw}/>`;
  const at = (fx: number, fy: number) => `${l + fx * w} ${t + fy * h}`;
  if (a.kind === 'tick') return `<path d="M${at(0.1, 0.55)}L${at(0.4, 0.85)}L${at(0.92, 0.15)}" ${sw.replace('2.4', '3.2')}/>`;
  if (a.kind === 'cross') return `<path d="M${at(0.15, 0.15)}L${at(0.85, 0.85)}M${at(0.85, 0.15)}L${at(0.15, 0.85)}" ${sw.replace('2.4', '3.2')}/>`;
  const letter = a.kind === 'signA' ? 'A' : 'B';
  const fill = a.kind === 'signA' ? stroke : '#fff';
  return `<rect x="${l}" y="${t}" width="${w}" height="${h}" rx="${w * 0.18}" fill="${fill}" stroke="${stroke}" stroke-width="2" vector-effect="non-scaling-stroke"/><text x="${l + w / 2}" y="${t + h * 0.72}" font-family="Karla, Arial, sans-serif" font-weight="800" font-size="${h * 0.68}" text-anchor="middle" fill="${a.kind === 'signA' ? '#fff' : stroke}">${letter}</text>`;
}
