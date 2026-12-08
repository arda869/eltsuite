// Maps drawn like the plans in exam papers and coursebooks: black ink on white paper, roads as two
// lines (or a black main road with a dashed centre line), rivers as grey bands, hatched walls, plain
// boxes for buildings with their names inside, patterned areas, line-art trees, circled or boxed
// letters, a four-point compass and a key. The same drawing is used on screen, in tasks, in print and
// in downloads (see figures.ts).
import { mapSymbolGlyph } from './mapSymbols';
import type { MapFigure, MapItem, Point } from './figures';

export const MAP_BOX = { x: 40, y: 88, w: 920, h: 570 };
const FONT = 'Karla, Arial, sans-serif';
const clamp = (n: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n));
type G = CanvasRenderingContext2D;
type Pt = { x: number; y: number };

export const ROAD_STYLES = [['outline', 'Two lines'], ['main', 'Main road (black, dashed centre)'], ['grey', 'Grey road'], ['track', 'Narrow track']] as const;
export const RIVER_STYLES = [['band', 'Grey band'], ['waves', 'Waves'], ['line', 'Single line']] as const;
export const PATH_STYLES = [['single', 'Dashed line'], ['double', 'Two dashed lines']] as const;
export const MARKER_STYLES = [['circle', 'Circled letter'], ['square', 'Boxed letter'], ['plain', 'Letter only'], ['here', 'You are here']] as const;
export const PATTERNS = [['none', 'Plain'], ['hatch', 'Hatched'], ['cross', 'Cross-hatched'], ['dots', 'Dotted'], ['grey', 'Grey']] as const;
export const COMPASS_STYLES = [['cross', 'Four points'], ['arrow', 'North arrow']] as const;

function text(g: G, s: string, x: number, y: number, size = 16, weight = 500, color = '#222', align: CanvasTextAlign = 'center', italic = false, halo = false) {
  if (halo) { g.font = `${italic ? 'italic ' : ''}${weight} ${size}px ${FONT}`; g.textAlign = align; g.textBaseline = 'middle'; g.strokeStyle = '#fff'; g.lineWidth = 4; g.lineJoin = 'round'; g.strokeText(s, x, y); }
  g.fillStyle = color; g.font = `${italic ? 'italic ' : ''}${weight} ${size}px ${FONT}`; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(s, x, y);
}
function wrapLines(g: G, s: string, width: number, size: number, weight = 500): string[] {
  g.font = `${weight} ${size}px ${FONT}`;
  const out: string[] = [];
  for (const para of s.split('\n')) {
    let row = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = row ? `${row} ${word}` : word;
      if (row && g.measureText(next).width > width) { out.push(row); row = word; } else row = next;
    }
    out.push(row);
  }
  return out;
}
function boxText(g: G, s: string, x: number, y: number, w: number, h: number, color: string) {
  // A tall, narrow box (a counter, a row of bins) reads up its side, as on a printed plan.
  g.font = `500 14px ${FONT}`;
  if (h > w * 1.7 && g.measureText(s).width > w - 8) { g.save(); g.translate(x, y); g.rotate(-Math.PI / 2); boxText(g, s, 0, 0, h, w, color); g.restore(); return; }
  // The largest size that fits the box, from 17px down to 10px, on up to three lines.
  for (const size of [17, 16, 15, 14, 13, 12, 11, 10]) {
    const lines = wrapLines(g, s, Math.max(20, w - 10), size);
    if (lines.length * (size + 3) <= Math.max(14, h - 4) || size === 10) {
      const top = y - ((lines.length - 1) * (size + 3)) / 2;
      lines.slice(0, 4).forEach((line, i) => text(g, line, x, top + i * (size + 3), size, 500, color));
      return;
    }
  }
}
function stroke(g: G, pts: Pt[], color: string, width: number, dash: number[] = [], cap: CanvasLineCap = 'round') {
  if (pts.length < 2) return;
  g.beginPath(); g.moveTo(pts[0].x, pts[0].y);
  if (pts.length > 2) {
    // A smooth curve through the points, as a river or a winding road is drawn by hand.
    for (let i = 1; i < pts.length - 1; i++) { const mid = { x: (pts[i].x + pts[i + 1].x) / 2, y: (pts[i].y + pts[i + 1].y) / 2 }; g.quadraticCurveTo(pts[i].x, pts[i].y, mid.x, mid.y); }
    g.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
  } else g.lineTo(pts[1].x, pts[1].y);
  g.strokeStyle = color; g.lineWidth = width; g.lineCap = cap; g.lineJoin = 'round'; g.setLineDash(dash); g.stroke(); g.setLineDash([]);
}
const straight = (item: MapItem) => item.kind === 'wall' || item.kind === 'fence' || item.kind === 'bridge' || (item.kind === 'road' && item.style === 'grey');
function trace(g: G, item: MapItem, pts: Pt[], color: string, width: number, dash: number[] = [], cap: CanvasLineCap = 'round') {
  if (straight(item)) {
    g.beginPath(); g.moveTo(pts[0].x, pts[0].y); pts.slice(1).forEach(p => g.lineTo(p.x, p.y));
    g.strokeStyle = color; g.lineWidth = width; g.lineCap = cap; g.lineJoin = 'miter'; g.setLineDash(dash); g.stroke(); g.setLineDash([]);
  } else stroke(g, pts, color, width, dash, cap);
}

let patterns: Record<string, CanvasPattern | null> = {};
function pattern(g: G, kind: string, ink: string): CanvasPattern | string {
  if (kind === 'grey') return '#e2e0dd';
  const key = kind + ink;
  if (!(key in patterns)) {
    const c = typeof document !== 'undefined' ? document.createElement('canvas') : null;
    if (!c) return '#fff';
    c.width = c.height = 12;
    const p = c.getContext('2d')!;
    p.fillStyle = '#fff'; p.fillRect(0, 0, 12, 12);
    p.strokeStyle = ink; p.fillStyle = ink; p.lineWidth = 1.3;
    if (kind === 'hatch' || kind === 'cross') { p.beginPath(); p.moveTo(-3, 15); p.lineTo(15, -3); p.moveTo(-3, 3); p.lineTo(3, -3); p.moveTo(9, 15); p.lineTo(15, 9); p.stroke(); }
    if (kind === 'cross') { p.beginPath(); p.moveTo(-3, -3); p.lineTo(15, 15); p.moveTo(9, -3); p.lineTo(15, 3); p.moveTo(-3, 9); p.lineTo(3, 15); p.stroke(); }
    if (kind === 'dots') { p.beginPath(); p.arc(3, 3, 1.2, 0, 7); p.arc(9, 9, 1.2, 0, 7); p.fill(); }
    patterns[key] = g.createPattern(c, 'repeat');
  }
  return patterns[key] ?? '#fff';
}
export function resetMapPatterns() { patterns = {}; }

function glyph(g: G, key: string, x: number, y: number, s: number, color: string) {
  const gl = mapSymbolGlyph(key);
  const vb = gl.viewBox || 48;
  g.save(); g.translate(x, y); g.scale(s / vb, s / vb);
  g.strokeStyle = color; g.fillStyle = color; g.lineWidth = vb === 24 ? 1.8 : 2.4; g.lineCap = 'round'; g.lineJoin = 'round';
  for (const d of gl.paths) g.stroke(new Path2D(d));
  if (gl.text) { g.font = `800 ${gl.text.length > 1 ? 11 : 25}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(gl.text, 24, 25); }
  g.restore();
}
function tree(g: G, x: number, y: number, size: number, ink: string, conifer = false) {
  const r = size / 2;
  g.save(); g.lineWidth = 1.6; g.strokeStyle = ink; g.fillStyle = '#fff';
  if (conifer) {
    g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r * .55, y + r * .35); g.lineTo(x - r * .55, y + r * .35); g.closePath(); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(x, y + r * .35); g.lineTo(x, y + r * .8); g.stroke();
  } else {
    // A cloud of round leaves on a short trunk, as drawn on a plan.
    const bumps = [[0, -.42, .34], [-.32, -.2, .3], [.32, -.2, .3], [-.22, .1, .28], [.22, .1, .28], [0, -.05, .3]];
    g.beginPath(); for (const [dx, dy, rr] of bumps) { g.moveTo(x + dx * r + rr * r, y + dy * r); g.arc(x + dx * r, y + dy * r, rr * r, 0, 7); } g.fill();
    for (const [dx, dy, rr] of bumps.slice(0, 5)) { g.beginPath(); g.arc(x + dx * r, y + dy * r, rr * r, 0, 7); g.stroke(); }
    g.beginPath(); for (const [dx, dy, rr] of bumps) { g.moveTo(x + dx * r + rr * r * .92, y + dy * r); g.arc(x + dx * r, y + dy * r, rr * r * .92, 0, 7); } g.fill();
    g.beginPath(); g.moveTo(x - r * .07, y + r * .3); g.lineTo(x - r * .09, y + r * .82); g.moveTo(x + r * .07, y + r * .3); g.lineTo(x + r * .09, y + r * .82); g.moveTo(x - r * .2, y + r * .82); g.lineTo(x + r * .2, y + r * .82); g.stroke();
    g.beginPath(); g.moveTo(x, y + r * .3); g.lineTo(x - r * .14, y + r * .12); g.moveTo(x, y + r * .4); g.lineTo(x + r * .14, y + r * .2); g.stroke();
  }
  g.restore();
}
function arrowHead(g: G, from: Pt, to: Pt, size: number) {
  const a = Math.atan2(to.y - from.y, to.x - from.x);
  g.beginPath(); g.moveTo(to.x, to.y); g.lineTo(to.x - size * Math.cos(a - .45), to.y - size * Math.sin(a - .45)); g.lineTo(to.x - size * Math.cos(a + .45), to.y - size * Math.sin(a + .45)); g.closePath(); g.fill();
}
function compass(g: G, x: number, y: number, ink: string, style?: string) {
  g.save(); g.strokeStyle = ink; g.fillStyle = ink; g.lineWidth = 1.8;
  if (style === 'arrow') {
    g.beginPath(); g.moveTo(x, y + 24); g.lineTo(x, y - 18); g.stroke(); arrowHead(g, { x, y: y + 24 }, { x, y: y - 24 }, 11);
    text(g, 'N', x, y - 38, 17, 700, ink);
  } else {
    const L = 24;
    g.beginPath(); g.moveTo(x, y - L + 4); g.lineTo(x, y + L - 4); g.moveTo(x - L + 4, y); g.lineTo(x + L - 4, y); g.stroke();
    for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) arrowHead(g, { x, y }, { x: x + dx * L, y: y + dy * L }, 8);
    text(g, 'N', x, y - L - 11, 15, 700, ink); text(g, 'S', x, y + L + 12, 15, 700, ink); text(g, 'W', x - L - 12, y, 15, 700, ink); text(g, 'E', x + L + 11, y, 15, 700, ink);
  }
  g.restore();
}
// Small waves along both banks of a river, as hand-drawn on a plan.
function waves(g: G, pts: Pt[], ink: string) {
  const dense: Pt[] = [];
  for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / 6)); for (let k = 0; k < n; k++) dense.push({ x: a.x + (b.x - a.x) * k / n, y: a.y + (b.y - a.y) * k / n }); }
  dense.push(pts[pts.length - 1]);
  g.save(); g.strokeStyle = ink; g.lineWidth = 1.2;
  let travelled = 0;
  for (let i = 1; i < dense.length; i++) {
    travelled += Math.hypot(dense[i].x - dense[i - 1].x, dense[i].y - dense[i - 1].y);
    if (travelled < 26) continue;
    travelled = 0;
    const a = Math.atan2(dense[i].y - dense[i - 1].y, dense[i].x - dense[i - 1].x);
    for (const side of [-1, 1]) {
      const cx = dense[i].x - Math.sin(a) * 9 * side, cy = dense[i].y + Math.cos(a) * 9 * side;
      g.beginPath();
      for (let t = -1; t <= 1.001; t += .25) { const px = cx + Math.cos(a) * t * 6, py = cy + Math.sin(a) * t * 6 + 0; const off = Math.sin(t * Math.PI) * 2.2; const qx = px - Math.sin(a) * off, qy = py + Math.cos(a) * off; if (t === -1) g.moveTo(qx, qy); else g.lineTo(qx, qy); }
      g.stroke();
    }
  }
  g.restore();
}
// A label along a line: halfway along its longest stretch, turned to follow it and never upside down.
// When a letter or marker sits there, the label slides along the line (then to the next longest stretch)
// to the first place where nothing covers it, so a road's name is never hidden under a letter.
type Spot = { x: number; y: number; r: number };
function pathLabel(g: G, pts: Pt[], s: string, size: number, color: string, italic: boolean, halo: string | null, offset = 0, avoid: Spot[] = []) {
  if (pts.length < 2 || !s) return;
  g.save(); g.font = `${italic ? 'italic ' : ''}600 ${size}px ${FONT}`; const half = g.measureText(s).width / 2 + 4; g.restore();
  const stretches = pts.slice(0, -1).map((a, i) => ({ a, b: pts[i + 1], l: Math.hypot(pts[i + 1].x - a.x, pts[i + 1].y - a.y) })).sort((p, q) => q.l - p.l);
  const place = (a: Pt, b: Pt, t: number) => {
    let angle = Math.atan2(b.y - a.y, b.x - a.x);
    if (angle > Math.PI / 2) angle -= Math.PI; if (angle < -Math.PI / 2) angle += Math.PI;
    return { angle, x: a.x + (b.x - a.x) * t - Math.sin(angle) * offset, y: a.y + (b.y - a.y) * t + Math.cos(angle) * offset };
  };
  const clear = (c: { angle: number; x: number; y: number }) => avoid.every(m => {
    const dx = m.x - c.x, dy = m.y - c.y, along = Math.max(-half, Math.min(half, dx * Math.cos(c.angle) + dy * Math.sin(c.angle)));
    return Math.hypot(dx - along * Math.cos(c.angle), dy - along * Math.sin(c.angle)) > m.r + size / 2 + 2;
  });
  let spot = place(stretches[0].a, stretches[0].b, .5);
  search: for (const st of stretches) for (const t of [.5, .35, .65, .22, .78]) {
    if (st.l < half * 2 + 8 && st !== stretches[0]) continue;
    const c = place(st.a, st.b, t); if (clear(c)) { spot = c; break search; }
  }
  g.save(); g.translate(spot.x, spot.y); g.rotate(spot.angle);
  g.font = `${italic ? 'italic ' : ''}600 ${size}px ${FONT}`;
  if (halo) { const w = g.measureText(s).width; g.fillStyle = halo; g.fillRect(-w / 2 - 4, -size / 2 - 2, w + 8, size + 4); }
  text(g, s, 0, 0, size, 600, color, 'center', italic);
  g.restore();
}
function marker(g: G, item: MapItem, x: number, y: number, ink: string) {
  const s = item.label ?? '';
  const style = item.style || 'circle';
  g.save(); g.strokeStyle = ink; g.lineWidth = 1.8; g.fillStyle = '#fff';
  if (style === 'here') {
    g.fillStyle = ink; g.fillRect(x - 9, y - 9, 18, 18);
    g.beginPath(); g.moveTo(x, y + 40); g.lineTo(x, y + 16); g.stroke(); arrowHead(g, { x, y: y + 40 }, { x, y: y + 12 }, 9);
    text(g, s || 'You are here', x, y + 54, 14, 600, ink);
    g.restore(); return;
  }
  const r = s.length > 2 ? 21 : 15;
  if (style === 'circle') { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.stroke(); }
  else if (style === 'square') { g.beginPath(); g.rect(x - r, y - r, r * 2, r * 2); g.fill(); g.stroke(); }
  text(g, s, x, y + 1, s.length > 2 ? 13 : 17, 700, ink);
  g.restore();
}
function keyBox(g: G, item: MapItem, x: number, y: number, ink: string, b = MAP_BOX) {
  const entries = item.entries ?? [];
  const title = item.label || 'Key';
  const rowH = 26, w = Math.max(150, (item.w ?? .2) * b.w), h = 34 + entries.length * rowH;
  x = Math.max(b.x + w / 2 + 4, Math.min(b.x + b.w - w / 2 - 4, x)); y = Math.max(b.y + h / 2 + 4, Math.min(b.y + b.h - h / 2 - 4, y));
  const left = x - w / 2, top = y - h / 2;
  g.save(); g.fillStyle = '#fff'; g.strokeStyle = ink; g.lineWidth = 1.6; g.fillRect(left, top, w, h); g.strokeRect(left, top, w, h);
  text(g, title, x, top + 16, 15, 700, ink);
  entries.forEach((entry, i) => {
    const cy = top + 34 + i * rowH + rowH / 2 - 4, sx = left + 12;
    const sym = entry.sym || 'none';
    if (sym.startsWith('icon:')) { g.strokeRect(sx, cy - 10, 30, 20); glyph(g, sym.slice(5), sx + 6, cy - 9, 18, ink); }
    else if (sym === 'path') { g.beginPath(); g.setLineDash([5, 4]); g.moveTo(sx, cy - 4); g.lineTo(sx + 30, cy - 4); g.moveTo(sx, cy + 4); g.lineTo(sx + 30, cy + 4); g.stroke(); g.setLineDash([]); }
    else if (sym === 'tree') tree(g, sx + 15, cy, 22, ink);
    else { g.fillStyle = pattern(g, sym, ink) as string; g.fillRect(sx, cy - 8, 30, 16); g.strokeRect(sx, cy - 8, 30, 16); }
    text(g, entry.label, sx + 42, cy, 14, 500, ink, 'left');
  });
  g.restore();
}

/** Draws a map (or one panel of a before-and-after pair) in its box. */
export function drawPlan(g: G, f: MapFigure, box = MAP_BOX, background?: CanvasImageSource) {
  const ink = f.ink && /^#[\da-f]{6}$/i.test(f.ink) ? f.ink : '#222222';
  const b = box;
  const pos = (p: Point): Pt => ({ x: b.x + clamp(p.x) * b.w, y: b.y + clamp(p.y) * b.h });
  if (background) {
    g.save(); g.globalAlpha = f.backgroundOpacity ?? 1;
    const src = background as { width?: number; height?: number; naturalWidth?: number; naturalHeight?: number };
    const sw = src.naturalWidth || src.width || b.w, sh = src.naturalHeight || src.height || b.h;
    const scale = (f.backgroundFit === 'cover' ? Math.max : Math.min)(b.w / sw, b.h / sh);
    const dw = sw * scale, dh = sh * scale;
    g.beginPath(); g.rect(b.x, b.y, b.w, b.h); g.clip();
    const ox = clamp(f.backgroundOffsetX || 0, -1, 1), oy = clamp(f.backgroundOffsetY || 0, -1, 1);
    g.drawImage(background, b.x + (b.w - dw) / 2 + ox * Math.abs(b.w - dw) / 2, b.y + (b.h - dh) / 2 + oy * Math.abs(b.h - dh) / 2, dw, dh);
    g.restore();
  }
  const items = f.items.filter(item => !item.hidden);
  g.save(); g.beginPath(); g.rect(b.x, b.y, b.w, b.h); g.clip();
  const lines = items.filter(item => item.points?.length && item.kind !== 'area');
  const W: Record<string, number> = { outline: 30, main: 26, grey: 34, track: 14 };
  // 1. Areas (fields, gardens, L-shaped buildings) and water lie underneath everything.
  for (const item of items) {
    if (item.kind === 'area' && item.points && item.points.length > 2) {
      const pts = item.points.map(pos);
      g.beginPath(); g.moveTo(pts[0].x, pts[0].y); pts.slice(1).forEach(p => g.lineTo(p.x, p.y)); g.closePath();
      g.fillStyle = item.fill ? item.fill : pattern(g, item.pattern || 'none', ink); if (item.fill || (item.pattern && item.pattern !== 'none')) g.fill();
      g.strokeStyle = ink; g.lineWidth = 1.8; g.setLineDash(item.dashed ? [7, 5] : []); g.stroke(); g.setLineDash([]);
    }
    if (item.kind === 'water') {
      const x = b.x + clamp(item.x ?? .5) * b.w, y = b.y + clamp(item.y ?? .5) * b.h, w = (item.w ?? .2) * b.w, h = (item.h ?? .12) * b.h;
      g.beginPath(); g.ellipse(x, y, w / 2, h / 2, (item.rotation ?? 0) * Math.PI / 180, 0, 7);
      g.fillStyle = item.fill || '#eeedeb'; g.fill(); g.strokeStyle = ink; g.lineWidth = 1.8; g.stroke();
    }
  }
  // 2. Rivers: a grey band (or waves, or one line) under the roads, so bridges and roads cross them.
  for (const item of lines.filter(i => i.kind === 'river')) {
    const pts = item.points!.map(pos);
    if (item.style === 'line') { stroke(g, pts, ink, 2); continue; }
    stroke(g, pts, ink, 34); stroke(g, pts, item.style === 'waves' ? '#fff' : (item.fill || '#d6d4d1'), 31);
    if (item.style === 'waves') waves(g, pts, ink);
  }
  // 3. Roads: all edges first, then all surfaces, so crossings and junctions join cleanly.
  const roads = lines.filter(i => i.kind === 'road');
  for (const item of roads) { const w = W[item.style || 'outline'] ?? 30; trace(g, item, item.points!.map(pos), item.style === 'main' ? '#111' : ink, item.style === 'grey' ? w : w + 3); }
  for (const item of roads) {
    const style = item.style || 'outline', w = W[style] ?? 30, pts = item.points!.map(pos);
    if (style === 'main') continue;
    trace(g, item, pts, style === 'grey' ? (item.fill || '#b9b6b2') : (item.fill || '#fff'), style === 'grey' ? w - 2 : w - 1);
  }
  for (const item of roads) {
    const style = item.style || 'outline', pts = item.points!.map(pos);
    if (style === 'main') trace(g, item, pts, '#fff', 2.4, [12, 10], 'butt');
    else if (item.dashed) trace(g, item, pts, ink, 1.4, [10, 8], 'butt');
  }
  // 4. Roundabouts sit on top of the roads that meet them.
  for (const item of items.filter(i => i.kind === 'roundabout')) {
    const x = b.x + clamp(item.x ?? .5) * b.w, y = b.y + clamp(item.y ?? .5) * b.h, r = Math.min((item.w ?? .1) * b.w, (item.h ?? .1) * b.h) / 2;
    g.save(); g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = '#fff'; g.fill();
    g.strokeStyle = ink; g.lineWidth = 1.8;
    g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke();
    g.beginPath(); g.arc(x, y, r * .45, 0, 7); g.fillStyle = '#fff'; g.fill(); g.stroke(); g.restore();
  }
  // 5. Paths, walls, fences and bridges.
  for (const item of lines.filter(i => i.kind !== 'road' && i.kind !== 'river')) {
    const pts = item.points!.map(pos);
    if (item.kind === 'footpath') {
      if (item.style === 'double') {
        const off = (side: number) => pts.map((p, i) => { const a = pts[Math.min(i + 1, pts.length - 1)], c = pts[Math.max(0, i - 1)]; const ang = Math.atan2(a.y - c.y, a.x - c.x); return { x: p.x - Math.sin(ang) * 5 * side, y: p.y + Math.cos(ang) * 5 * side }; });
        stroke(g, off(1), ink, 1.5, [6, 5]); stroke(g, off(-1), ink, 1.5, [6, 5]);
      } else stroke(g, pts, ink, 1.8, [7, 6]);
    } else if (item.kind === 'wall') {
      // A castle or garden wall: a thick band with hatching across it.
      const w = item.style === 'thin' ? 6 : 14;
      trace(g, item, pts, ink, w + 2.6, [], 'butt'); trace(g, item, pts, '#fff', w - .4, [], 'butt'); trace(g, item, pts, ink, w - .4, [1.4, 3.6], 'butt');
    } else if (item.kind === 'fence') {
      trace(g, item, pts, ink, 1.6); trace(g, item, pts, ink, 7, [1.4, 9], 'butt');
    } else if (item.kind === 'bridge') {
      trace(g, item, pts, '#fff', 26, [], 'butt');
      const ang = Math.atan2(pts[pts.length - 1].y - pts[0].y, pts[pts.length - 1].x - pts[0].x);
      for (const side of [1, -1]) {
        const off = pts.map(p => ({ x: p.x - Math.sin(ang) * 13 * side, y: p.y + Math.cos(ang) * 13 * side }));
        trace(g, item, off, ink, 2.2, [], 'butt');
        for (const end of [off[0], off[off.length - 1]]) { const dir = end === off[0] ? -1 : 1; g.beginPath(); g.moveTo(end.x, end.y); g.lineTo(end.x + Math.cos(ang) * 7 * dir - Math.sin(ang) * 6 * side, end.y + Math.sin(ang) * 7 * dir + Math.cos(ang) * 6 * side); g.strokeStyle = ink; g.lineWidth = 2.2; g.stroke(); }
      }
    } else stroke(g, pts, ink, 2.2, item.dashed ? [7, 6] : []);
  }
  // 6. Buildings, rooms and zones: boxes with their names inside.
  for (const item of items) {
    const x = b.x + clamp(item.x ?? .5) * b.w, y = b.y + clamp(item.y ?? .5) * b.h, w = clamp(item.w ?? .1, 0, 1) * b.w, h = clamp(item.h ?? .1, 0, 1) * b.h;
    g.save();
    if (item.rotation) { g.translate(x, y); g.rotate(item.rotation * Math.PI / 180); g.translate(-x, -y); }
    if (item.kind === 'building' || item.kind === 'room' || item.kind === 'zone') {
      g.beginPath(); if (item.kind === 'zone') g.roundRect(x - w / 2, y - h / 2, w, h, 10); else g.rect(x - w / 2, y - h / 2, w, h);
      g.fillStyle = item.fill || pattern(g, item.pattern || (item.kind === 'zone' ? 'none' : 'none'), ink); g.fill();
      g.strokeStyle = ink; g.lineWidth = item.kind === 'room' ? 2.6 : 1.8; g.setLineDash(item.dashed || item.kind === 'zone' ? [7, 5] : []); g.stroke(); g.setLineDash([]);
      if (item.label) {
        const patterned = !item.fill && item.pattern && item.pattern !== 'none' && item.pattern !== 'grey';
        if (patterned) { g.font = `500 15px ${FONT}`; const tw = Math.min(w - 8, g.measureText(item.label).width); g.fillStyle = '#fff'; g.fillRect(x - tw / 2 - 5, y - 11, tw + 10, 22); }
        boxText(g, item.label, x, y, w, h, ink);
      }
    } else if (item.kind === 'tower') {
      const r = Math.min(w, h) / 2 || 18; g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = '#fff'; g.fill(); g.strokeStyle = ink; g.lineWidth = 1.8; g.stroke();
    } else if (item.kind === 'door') {
      // A door in a wall: a gap with the door's swing drawn as a quarter circle.
      const r = Math.max(14, Math.min(w, h));
      g.strokeStyle = ink; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x - r / 2, y); g.lineTo(x - r / 2, y - r); g.stroke();
      g.beginPath(); g.arc(x - r / 2, y, r, -Math.PI / 2, 0); g.setLineDash([3, 3]); g.stroke(); g.setLineDash([]);
    } else if (item.kind === 'gate') {
      g.strokeStyle = ink; g.lineWidth = 2.4; g.beginPath(); g.moveTo(x - 16, y - 10); g.lineTo(x - 16, y + 10); g.moveTo(x + 16, y - 10); g.lineTo(x + 16, y + 10); g.stroke();
      g.lineWidth = 1.2; g.beginPath(); g.moveTo(x - 16, y); g.lineTo(x - 4, y - 6); g.moveTo(x + 16, y); g.lineTo(x + 4, y - 6); g.stroke();
    }
    g.restore();
  }
  // 7. Names along lines, then trees, symbols, letters, the compass and the key on top.
  const letters: Spot[] = items.filter(item => item.kind === 'marker').map(item => ({ x: b.x + clamp(item.x ?? .5) * b.w, y: b.y + clamp(item.y ?? .5) * b.h, r: (item.label ?? '').length > 2 ? 21 : 15 }));
  for (const item of lines) {
    if (!item.label) continue;
    const pts = item.points!.map(pos);
    if (item.kind === 'road') pathLabel(g, pts, item.label, item.style === 'track' ? 12 : 14, item.style === 'main' ? '#fff' : ink, false, item.style === 'main' ? null : (item.style === 'grey' ? null : '#fff'), 0, letters);
    else if (item.kind === 'river') pathLabel(g, pts, item.label, 14, ink, true, item.style === 'band' || !item.style ? null : '#fff', item.style === 'line' ? -12 : 0, letters);
    else pathLabel(g, pts, item.label, 13, ink, false, '#fff', -12, letters);
  }
  for (const item of items) {
    const x = b.x + clamp(item.x ?? .5) * b.w, y = b.y + clamp(item.y ?? .5) * b.h, w = clamp(item.w ?? .1, 0, 1) * b.w, h = clamp(item.h ?? .1, 0, 1) * b.h;
    const size = Math.max(28, Math.min(120, Math.sqrt(w * h)));
    if (item.kind === 'tree') tree(g, x, y, Math.max(34, Math.min(90, size)), ink, item.style === 'conifer');
    else if (item.kind === 'icon') {
      const color = item.iconColor && /^#[\da-f]{6}$/i.test(item.iconColor) ? item.iconColor : ink;
      if (item.iconStyle === 'shaded') {
        g.beginPath(); g.arc(x, y, size * .55, 0, Math.PI * 2);
        g.fillStyle = item.iconColor ? '#ffffff' : '#f0efed'; g.fill();
        if (item.iconColor) {
          g.save(); g.globalAlpha *= .22; g.fillStyle = color; g.fill(); g.restore();
        }
        g.strokeStyle = ink; g.lineWidth = 1.4; g.stroke();
        glyph(g, item.icon || 'information', x - size * .4, y - size * .4, size * .8, color);
      }
      else if (item.iconStyle === 'plain') glyph(g, item.icon || 'information', x - size * .46, y - size * .46, size * .92, color);
      else { g.fillStyle = '#fff'; g.strokeStyle = ink; g.lineWidth = 1.4; g.fillRect(x - size * .5, y - size * .5, size, size); g.strokeRect(x - size * .5, y - size * .5, size, size); glyph(g, item.icon || 'information', x - size * .38, y - size * .38, size * .76, color); }
    }
    else if (item.kind === 'marker') marker(g, item, x, y, ink);
    else if (item.kind === 'compass') compass(g, x, y, ink, item.style);
    else if (item.kind === 'key') keyBox(g, item, x, y, ink, b);
    if (item.label && (item.kind === 'label' || item.kind === 'tree' || item.kind === 'icon' || item.kind === 'tower' || item.kind === 'gate' || item.kind === 'water' || item.kind === 'roundabout' || item.kind === 'area')) {
      let lx = x, ly = y;
      if (item.kind === 'area' && item.points?.length) { const pts = item.points.map(pos); lx = pts.reduce((s, p) => s + p.x, 0) / pts.length; ly = pts.reduce((s, p) => s + p.y, 0) / pts.length; }
      else if (item.kind === 'tree') ly = y + Math.max(34, Math.min(90, size)) / 2 + 12;
      else if (item.kind === 'icon') ly = y + size * .5 + 14;
      else if (item.kind === 'tower') { lx = x + Math.min(w, h) / 2 + 8; }
      else if (item.kind === 'gate') ly = y + 22;
      g.save();
      if (item.kind === 'label' && item.rotation) { g.translate(lx, ly); g.rotate(item.rotation * Math.PI / 180); g.translate(-lx, -ly); }
      const lines2 = item.label.split('\n');
      lines2.forEach((line, i) => text(g, line, lx, ly + (i - (lines2.length - 1) / 2) * 18, item.kind === 'label' ? 15 : 14, item.kind === 'label' ? 600 : 500, ink, item.kind === 'tower' ? 'left' : 'center', false, true));
      g.restore();
    }
  }
  g.restore();
  if (f.showBorder !== false) { g.strokeStyle = ink; g.lineWidth = 2; g.strokeRect(b.x, b.y, b.w, b.h); }
}

/** A whole map figure: its title, then one plan, or two side by side ("before" and "after"). */
export function drawMapFigure(g: G, f: MapFigure, background?: CanvasImageSource) {
  const ink = f.ink && /^#[\da-f]{6}$/i.test(f.ink) ? f.ink : '#222222';
  g.fillStyle = f.paper || '#fff'; g.fillRect(0, 0, 1000, 720);
  text(g, f.title || 'Map title', 500, 40, 28, 700, ink);
  if (f.panels?.length === 2) {
    const gap = 30, w = (MAP_BOX.w - gap) / 2;
    f.panels.forEach((panel, i) => {
      const box = { x: MAP_BOX.x + i * (w + gap), y: MAP_BOX.y + 26, w, h: MAP_BOX.h - 26 };
      text(g, panel.title || (i ? 'After' : 'Before'), box.x, MAP_BOX.y + 8, 18, 700, ink, 'left');
      drawPlan(g, { ...f, items: f.items.filter(item => (item.panel ?? 0) === i) }, box, i === 0 ? background : undefined);
    });
    return;
  }
  drawPlan(g, f, MAP_BOX, background);
}

/** Where a panel's plan sits on the 1000 × 720 canvas, for the editor's clicks and handles. */
export function panelBox(f: MapFigure, panel = 0) {
  if (f.panels?.length !== 2) return MAP_BOX;
  const gap = 30, w = (MAP_BOX.w - gap) / 2;
  return { x: MAP_BOX.x + panel * (w + gap), y: MAP_BOX.y + 26, w, h: MAP_BOX.h - 26 };
}
