import { DRAWN_CSS } from './drawnCss';
// Shapes in a Collab document, drawn as lines from their size, the same on screen, on paper and in the
// PDF. Their names are the ones Word files use, so a shape is a real shape there (word/objects.ts).

export const SHAPES = [
  { value: 'line', label: 'Line', open: true },
  { value: 'arrow', label: 'Arrow', open: true },
  { value: 'arrow2', label: 'Two-way arrow', open: true },
  { value: 'rect', label: 'Rectangle' },
  { value: 'roundRect', label: 'Rounded rectangle' },
  { value: 'ellipse', label: 'Oval' },
  { value: 'triangle', label: 'Triangle' },
  { value: 'diamond', label: 'Diamond' },
  { value: 'hexagon', label: 'Hexagon' },
  { value: 'star5', label: 'Star' },
  { value: 'rightArrow', label: 'Block arrow' },
  { value: 'wedgeRoundRectCallout', label: 'Speech bubble' },
  { value: 'bracePair', label: 'Curly brackets', open: true },
] as const satisfies readonly { value: string; label: string; open?: boolean }[];
export type ShapeKind = (typeof SHAPES)[number]['value'];
export type ShapeAttrs = { kind: ShapeKind; w: number; h: number; fill: string; line: string; lw: number; dash: string; text: string; alt: string };
export const SHAPE_DEFAULT: ShapeAttrs = { kind: 'rect', w: 160, h: 100, fill: '', line: 'ink', lw: 1.5, dash: '', text: '', alt: '' };
export const isOpen = (k: string) => !!(SHAPES.find((s) => s.value === k) as { open?: boolean } | undefined)?.open;
export const shapeName = (k: string) => SHAPES.find((s) => s.value === k)?.label ?? 'Shape';
/** A line's colours: the words' own ink, or a named colour that prints well. */
export const SHAPE_COLOURS: { value: string; label: string; css: string; soft: string }[] = [
  { value: 'ink', label: 'Black', css: '#262420', soft: '#e7e5e1' },
  { value: 'grey', label: 'Grey', css: '#8a857e', soft: '#f0efec' },
  { value: 'red', label: 'Red', css: '#b3402e', soft: '#f6e2dc' },
  { value: 'gold', label: 'Gold', css: '#a87a1c', soft: '#f6ead0' },
  { value: 'green', label: 'Green', css: '#3f7a54', soft: '#dfece2' },
  { value: 'blue', label: 'Blue', css: '#2f6690', soft: '#dce8f1' },
  { value: 'purple', label: 'Purple', css: '#6b4f94', soft: '#e8e1f1' },
];
export const lineCss = (v: string) => (v === 'none' ? 'none' : /^#[0-9a-f]{6}$/i.test(v) ? v : SHAPE_COLOURS.find((c) => c.value === v)?.css ?? '#262420');
export const fillCss = (v: string) => (!v ? 'none' : v === 'white' ? '#ffffff' : /^#[0-9a-f]{6}$/i.test(v) ? v : SHAPE_COLOURS.find((c) => c.value === v)?.soft ?? 'none');

const poly = (pts: [number, number][]) => 'M' + pts.map(([x, y]) => `${Math.round(x * 100) / 100} ${Math.round(y * 100) / 100}`).join('L') + 'Z';
/** The outline inside a box w × h, half a line's width in from its edges. */
export function shapePath(k: ShapeKind, W: number, H: number, lw: number): string {
  const i = lw / 2, w = Math.max(1, W - lw), h = Math.max(1, H - lw), at = (x: number, y: number): [number, number] => [i + x * w, i + y * h];
  const round = (rx: number, y1 = 1) => { const r = rx, b = i + h * y1; return `M${i + r} ${i}H${i + w - r}A${r} ${r} 0 0 1 ${i + w} ${i + r}V${b - r}A${r} ${r} 0 0 1 ${i + w - r} ${b}`; };
  switch (k) {
    case 'line': return `M${i} ${H / 2}H${W - i}`;
    case 'arrow': return `M${i} ${H / 2}H${W - lw * 2}`;
    case 'arrow2': return `M${lw * 2} ${H / 2}H${W - lw * 2}`;
    case 'rect': return poly([at(0, 0), at(1, 0), at(1, 1), at(0, 1)]);
    case 'roundRect': { const r = Math.min(w, h) / 6; return `${round(r)}H${i + r}A${r} ${r} 0 0 1 ${i} ${i + h - r}V${i + r}A${r} ${r} 0 0 1 ${i + r} ${i}Z`; }
    case 'ellipse': return `M${i} ${H / 2}A${w / 2} ${h / 2} 0 1 1 ${W - i} ${H / 2}A${w / 2} ${h / 2} 0 1 1 ${i} ${H / 2}Z`;
    case 'triangle': return poly([at(0.5, 0), at(1, 1), at(0, 1)]);
    case 'diamond': return poly([at(0.5, 0), at(1, 0.5), at(0.5, 1), at(0, 0.5)]);
    case 'hexagon': { const d = Math.min(0.4, (0.25 * h) / w); return poly([at(d, 0), at(1 - d, 0), at(1, 0.5), at(1 - d, 1), at(d, 1), at(0, 0.5)]); }
    case 'star5': {
      const pts: [number, number][] = [];
      for (let n = 0; n < 10; n++) { const r = n % 2 ? 0.191 : 0.5, a = -Math.PI / 2 + (n * Math.PI) / 5; pts.push([0.5 + (r * Math.cos(a)) / 0.951, 0.5528 + (r * Math.sin(a)) / 0.9045]); }
      return poly(pts.map(([x, y]) => at(x, y)));
    }
    case 'rightArrow': { const d = Math.max(0, 1 - (0.5 * h) / w); return poly([at(0, 0.25), at(d, 0.25), at(d, 0), at(1, 0.5), at(d, 1), at(d, 0.75), at(0, 0.75)]); }
    case 'wedgeRoundRectCallout': { const y = 0.82, r = Math.min(w, h * y) / 6, b = i + h * y; return `${round(r, y)}H${i + w * 0.42}L${i + w * 0.2} ${i + h}L${i + w * 0.2} ${b}H${i + r}A${r} ${r} 0 0 1 ${i} ${b - r}V${i + r}A${r} ${r} 0 0 1 ${i + r} ${i}Z`; }
    case 'bracePair': {
      const r = Math.min(w, h) / 12, side = (x: number, d: 1 | -1) => `M${x + 2 * r * d} ${i}Q${x + r * d} ${i} ${x + r * d} ${i + r}V${H / 2 - r}Q${x + r * d} ${H / 2} ${x} ${H / 2}Q${x + r * d} ${H / 2} ${x + r * d} ${H / 2 + r}V${H - i - r}Q${x + r * d} ${H - i} ${x + 2 * r * d} ${H - i}`;
      return side(i, 1) + side(W - i, -1);
    }
  }
}
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
export const DASHES: Record<string, string> = { '': '', dash: '4 3', dot: '1 2' };
/** What a shape draws, as SVG: its outline and its arrow heads. */
export function shapeSvg(a: ShapeAttrs): string {
  const W = Number(a.w) || 160, H = Number(a.h) || 100, lw = a.line === 'none' ? 0 : Math.max(0.25, Number(a.lw) || 1.5), line = lineCss(a.line), dash = (DASHES[a.dash] ?? '').split(' ').filter(Boolean).map((n) => Number(n) * lw).join(' ');
  const head = (x: number, d: 1 | -1) => { const s = Math.max(6, lw * 4); return `<path d="M${x} ${H / 2}L${x - s * d} ${H / 2 - s / 2}L${x - s * d} ${H / 2 + s / 2}Z" fill="${line}" stroke="none"/>`; };
  return `<svg class="shp-svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true" xmlns="http://www.w3.org/2000/svg"><path d="${shapePath(a.kind, W, H, lw)}" fill="${isOpen(a.kind) ? 'none' : fillCss(a.fill)}" stroke="${line}" stroke-width="${lw}" stroke-linejoin="round" stroke-linecap="${a.dash === 'dot' ? 'round' : 'butt'}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>${a.kind === 'arrow' || a.kind === 'arrow2' ? head(W - lw / 2, 1) : ''}${a.kind === 'arrow2' ? head(lw / 2, -1) : ''}</svg>`;
}
/** A shape on paper: its drawing with its words in the middle. */
export function shapeHtml(a: ShapeAttrs): string {
  const name = a.alt || a.text || shapeName(a.kind);
  return `<span class="shp${a.fill && !isOpen(a.kind) ? '' : ' is-clear'}" style="width:${Number(a.w) || 160}px;height:${Number(a.h) || 100}px" role="img" aria-label="${esc(name)}">${shapeSvg(a)}${a.text ? `<span class="shp-words shp-${a.kind}"><span>${esc(a.text).replace(/\n/g, '<br>')}</span></span>` : ''}</span>`;
}
export { DRAWN_CSS as SHAPE_CSS };
