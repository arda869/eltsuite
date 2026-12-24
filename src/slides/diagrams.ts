// Diagrams as PowerPoint shapes: boxes, lines and arrows a teacher can move and write in. The places are the
// ones a lesson and a worksheet use (a mind map's ring, a cycle, a tree's branches).
import type { Block, Run } from '../lib/worksheet';
import { layoutOf } from '../editor/diagramTree';
import type { El, Para } from './deck';
import { heightOf, linesOf, marksRoom, textOf, widthTR, type Mode } from './text';
import { drawn, plainRuns, textEls, words, type At, type Ctx, type Unit } from './units';

type Diagram = Extract<Block, { kind: 'diagram' }>;
type CellText = ({ runs: Run[]; bullet: boolean } | null)[];
type Spot = At & { look?: 'main' | 'plain' | 'round'; fill?: string };
type Plan = { spots: Spot[]; under: El[]; over: El[] };

const RING: Record<string, [row: number, col: number]> = { T: [0, 1], TR: [0, 2], R: [1, 2], BR: [2, 2], B: [2, 1], BL: [2, 0], L: [1, 0], TL: [0, 0] };
const MIND = ['L', 'R', 'T', 'B', 'TL', 'TR', 'BR', 'BL'];
const CYCLE: Record<number, string[]> = { 3: ['T', 'BR', 'BL'], 4: ['T', 'R', 'B', 'L'], 5: ['T', 'R', 'BR', 'BL', 'L'], 6: ['TL', 'TR', 'R', 'BR', 'BL', 'L'] };

export async function diagramUnits(c: Ctx, b: Diagram, texts: CellText[]): Promise<Unit[]> {
  const { th } = c, k = b.dkind, n = b.cells.length;
  const title = b.title.trim() ? [words(c, b.titleRuns ?? [{ t: b.title }], { kind: 'heading', label: true, bold: true, keep: true, seam: true })] : [];
  if (!n) return title;
  const picture = async () => { const pic = await c.draw({ block: { ...b, title: '', titleRuns: undefined } }, 860); return pic ? [...title, drawn(pic, `Diagram: ${[b.title, ...b.cells.map((x) => [x.label, ...x.blocks.map((y) => (y.kind === 'p' ? plainRuns(y.runs) : ''))].filter(Boolean).join(': '))].filter(Boolean).join('. ')}`, null, { name: 'Diagram' })] : title; };
  if (texts.some((t) => t.some((x) => !x))) return picture();

  const paras = (i: number, size: number, mode: Mode, main = false): Para[] => {
    const cell = b.cells[i], out: Para[] = [], line = (runs: Run[], o: { bold?: boolean; label?: boolean; color?: string }) => {
      const face = o.label ? th.label : th.read, said = textOf(runs, { theme: th, size, face, gap: c.gap, ...(o.bold ? { bold: true } : {}), ...(o.color ? { color: o.color } : {}) }, mode);
      out.push({ runs: said, lead: Math.round(size * 1.28), ...marksRoom(said), align: k === 'tchart' || k === 'cline' || k === 'venn' ? 'left' : 'center', ...(out.length ? { before: 4 } : {}) });
    };
    if (cell.label.trim()) line(cell.labelRuns ?? [{ t: cell.label }], { bold: true, label: true, color: main ? '#ffffff' : th.accent });
    texts[i].forEach((t) => { if (t && (plainRuns(t.runs).trim() || t.runs.some((r) => r.blank))) line(t.bullet ? [{ t: '• ' }, ...t.runs] : t.runs, main ? { color: '#ffffff', bold: true } : {}); });
    return out;
  };
  const line = (x1: number, y1: number, x2: number, y2: number, arrow = false): El => ({ k: 'line', name: arrow ? 'Arrow' : 'Line', x1, y1, x2, y2, color: th.line, lw: 1.75, ...(arrow ? { arrow: 'end' as const } : {}) });
  const ends = (t: string, at: At, align: Para['align'] = 'center'): El[] => (t.trim() ? textEls('Label', [{ runs: textOf([{ t }], { theme: th, size: 20, face: th.label, bold: true, color: th.soft }, 'ask'), lead: 25, align }], at, th, { valign: 'middle' }) : []);

  const plan = (at: At): Plan => {
    const under: El[] = [], over: El[] = [], mid = (s: Spot) => [s.x + s.w / 2, s.y + s.h / 2] as const;
    const row = (count: number, gap: number, y = at.y, h = at.h): Spot[] => { const w = (at.w - gap * (count - 1)) / count; return Array.from({ length: count }, (_, i) => ({ x: at.x + i * (w + gap), y, w, h })); };
    const lay = k === 'mind' || k === 'tree' ? layoutOf(k, b.cells) : null;
    if (lay && (lay.deep || (k === 'mind' && n > 9))) {
      // Branches on branches: the places the lesson gives them, joined to the box they come from.
      const deep = lay.deep ? lay : null, half = Math.ceil((n - 1) / 2);
      const places = deep ? deep.places : b.cells.map((_, i) => (i === 0 ? { row: 1, col: 2, rowSpan: half, colSpan: 1 } : i <= half ? { row: i, col: 3, rowSpan: 1, colSpan: 1 } : { row: i - half, col: 1, rowSpan: 1, colSpan: 1 }));
      const rows = deep ? deep.rows : half, cols = deep ? deep.cols : 3, gx = k === 'tree' ? 0.18 : 0.55, gy = k === 'tree' ? 0.5 : 0.14;
      const cw = (at.w - gx * (cols - 1)) / cols, ch = (at.h - gy * (rows - 1)) / rows;
      const spots = places.map((p, i): Spot => { const w = p.colSpan * cw + (p.colSpan - 1) * gx, h = p.rowSpan * ch + (p.rowSpan - 1) * gy, bw = Math.min(w, k === 'tree' ? 3.2 : cw), bh = Math.min(h, 1.3); return { x: at.x + (p.col - 1) * (cw + gx) + (w - bw) / 2, y: at.y + (p.row - 1) * (ch + gy) + (k === 'tree' ? 0 : (h - bh) / 2), w: bw, h: bh, look: i === 0 ? 'main' : 'plain' }; });
      lay.parent.forEach((p, i) => { if (p === null) return; const a = spots[p], z = spots[i]; under.push(k === 'tree' ? line(a.x + a.w / 2, a.y + a.h, z.x + z.w / 2, z.y) : z.x > a.x ? line(a.x + a.w, a.y + a.h / 2, z.x, z.y + z.h / 2) : line(a.x, a.y + a.h / 2, z.x + z.w, z.y + z.h / 2)); });
      return { spots, under, over };
    }
    if (k === 'mind' || (k === 'cycle' && CYCLE[n])) {
      const keys = b.cells.map((_, i) => (k === 'mind' ? (i ? MIND[(i - 1) % 8] : '') : CYCLE[n][i]));
      // Without anything above or below, the middle row has the height.
      const used = [0, 1, 2].filter((r) => (r === 1 && k === 'mind' ? true : keys.some((x) => x && RING[x][0] === r))), gx = 0.7, gy = 0.42, cw = (at.w - gx * 2) / 3, ch = Math.min(1.7, (at.h - gy * (used.length - 1)) / used.length), top = at.y + (at.h - ch * used.length - gy * (used.length - 1)) / 2;
      const spots = keys.map((x): Spot => { const [r, col] = x ? RING[x] : [1, 1]; return { x: at.x + col * (cw + gx), y: top + used.indexOf(r) * (ch + gy), w: cw, h: ch, look: x ? 'plain' : 'main' }; });
      if (k === 'mind') spots.slice(1).forEach((s) => under.push(line(...mid(spots[0]), ...mid(s))));
      else spots.forEach((s, i) => { const z = spots[(i + 1) % n], [ax, ay] = mid(s), [bx, by] = mid(z); under.push(line(...edge(s, bx - ax, by - ay), ...edge(z, ax - bx, ay - by), true)); });
      return { spots, under, over };
    }
    if (k === 'flow' || k === 'cycle') {
      const perRow = n <= 4 ? n : Math.ceil(n / 2), rows = Math.ceil(n / perRow), h = Math.min(2.4, (at.h - (rows - 1) * 0.6) / rows), top = at.y + (at.h - rows * h - (rows - 1) * 0.6) / 2;
      const spots = Array.from({ length: rows }, (_, r) => row(perRow, 0.55, top + r * (h + 0.6), h)).flat().slice(0, n);
      spots.forEach((s, i) => { const z = spots[i + 1]; if (!z) return; if (Math.abs(z.y - s.y) < 0.01) under.push(line(s.x + s.w + 0.06, s.y + h / 2, z.x - 0.06, z.y + h / 2, true)); else under.push(line(s.x + s.w / 2, s.y + h + 0.05, z.x + z.w / 2, z.y - 0.05, true)); });
      return { spots, under, over };
    }
    if (k === 'steps') {
      const g = 0.34, h = Math.min(1.5, (at.h - g * (n - 1)) / n), w = Math.min(at.w, 9), x = at.x + (at.w - w) / 2;
      const spots = b.cells.map((_, i): Spot => ({ x, y: at.y + i * (h + g), w, h }));
      spots.slice(0, -1).forEach((s) => over.push({ k: 'shape', name: 'Next step', shape: 'down', x: x + w / 2 - 0.16, y: s.y + h + 0.04, w: 0.32, h: g - 0.08, fill: th.accent }));
      return { spots, under, over };
    }
    if (k === 'tree') {
      const top = Math.min(1.1, at.h * 0.28), kids = row(Math.max(1, n - 1), 0.25, at.y + top + 0.6, at.h - top - 0.6), root: Spot = { x: at.x + at.w / 2 - 2.2, y: at.y, w: 4.4, h: top, look: 'main' };
      if (n > 1) { const y = at.y + top + 0.3; under.push(line(root.x + root.w / 2, at.y + top, root.x + root.w / 2, y)); if (n > 2) under.push(line(kids[0].x + kids[0].w / 2, y, kids[n - 2].x + kids[n - 2].w / 2, y)); kids.slice(0, n - 1).forEach((s) => under.push(line(s.x + s.w / 2, y, s.x + s.w / 2, s.y))); }
      return { spots: [root, ...kids].slice(0, n), under, over };
    }
    if (k === 'cline') {
      under.push(line(at.x + 0.1, at.y + 0.62, at.x + at.w - 0.1, at.y + 0.62, true), ...ends(b.labels[0] ?? '', { x: at.x, y: at.y, w: at.w / 2, h: 0.45 }, 'left'), ...ends(b.labels[1] ?? '', { x: at.x + at.w / 2, y: at.y, w: at.w / 2, h: 0.45 }, 'right'));
      return { spots: row(n, 0.2, at.y + 0.9, at.h - 0.9), under, over };
    }
    if (k === 'quad') {
      const lx = b.labels[3]?.trim() ? 1.7 : 0.1, rx = b.labels[1]?.trim() ? 1.7 : 0.1, ty = b.labels[0]?.trim() ? 0.45 : 0.05, by = b.labels[2]?.trim() ? 0.45 : 0.05, x = at.x + lx, y = at.y + ty, w = (at.w - lx - rx - 0.24) / 2, h = (at.h - ty - by - 0.24) / 2;
      const spots = [[0, 0], [1, 0], [0, 1], [1, 1]].slice(0, n).map(([cx, cy]): Spot => ({ x: x + cx * (w + 0.24), y: y + cy * (h + 0.24), w, h }));
      under.push(line(x + w + 0.12, y - 0.02, x + w + 0.12, y + h * 2 + 0.26), line(x - 0.02, y + h + 0.12, x + w * 2 + 0.26, y + h + 0.12));
      over.push(...ends(b.labels[0] ?? '', { x, y: at.y, w: w * 2 + 0.24, h: 0.4 }), ...ends(b.labels[2] ?? '', { x, y: at.y + at.h - 0.4, w: w * 2 + 0.24, h: 0.4 }), ...ends(b.labels[3] ?? '', { x: at.x, y, w: lx - 0.15, h: h * 2 + 0.24 }, 'right'), ...ends(b.labels[1] ?? '', { x: x + w * 2 + 0.39, y, w: rx - 0.15, h: h * 2 + 0.24 }, 'left'));
      return { spots, under, over };
    }
    if (k === 'pyramid') {
      const h = (at.h - 0.08 * (n - 1)) / n;
      return { spots: b.cells.map((_, i): Spot => { const w = at.w * (0.34 + (0.56 * i) / Math.max(1, n - 1)); return { x: at.x + (at.w - w) / 2, y: at.y + i * (h + 0.08), w, h, fill: i % 2 ? undefined : th.tint }; }), under, over };
    }
    if (k === 'venn' && n >= 3) {
      const wide = Math.min(at.w, at.h * 1.9), x = at.x + (at.w - wide) / 2, cw = wide * 0.62, lens = cw * 2 - wide, side = cw - lens, pad = at.h * 0.2;
      under.push(...[x, x + wide - cw].map((ex, i): El => ({ k: 'shape', name: 'Circle ' + (i + 1), shape: 'ellipse', x: ex, y: at.y, w: cw, h: at.h, fill: i ? th.tint2 : th.tint, clear: 35, line: th.line, lw: 1.5 })));
      return { spots: [{ x: x + side * 0.2, y: at.y + pad, w: side * 0.78, h: at.h - pad * 2, look: 'round' }, { x: x + side + lens * 0.06, y: at.y + pad, w: lens * 0.88, h: at.h - pad * 2, look: 'round' }, { x: x + cw + side * 0.02, y: at.y + pad, w: side * 0.78, h: at.h - pad * 2, look: 'round' }], under, over };
    }
    return { spots: row(n, 0.3), under, over };
  };
  // The largest text that fits every box. When none does, the app's own drawing takes its place.
  const PAD = 0.14, fits = (spots: Spot[], size: number) => spots.every((s, i) => { const w = s.w - PAD * 2; return (['ask', 'answers'] as Mode[]).every((m) => { const p = paras(i, size, m); return heightOf(p, w) <= s.h - PAD * 1.2 && p.every((x) => linesOf(x, 100).every((l) => l.bits.every((bit) => widthTR(bit.r) <= w))); }); });
  const sizeAt = (at: At) => [26, 24, 22, 20, 18].find((s) => fits(plan(at).spots, s));
  const most = title.length ? 4.1 : 4.8;
  if (!sizeAt({ x: 0, y: 0, w: 11.8, h: most })) return picture();
  const least = Math.min(most, Math.max(3.4, (k === 'steps' || k === 'pyramid' ? n : 3) * 1.1));
  return [...title, {
    kind: 'block', gap: 0.4, h: () => (sizeAt({ x: 0, y: 0, w: 11.8, h: least }) ? least : most), grow: () => 5.2,
    draw: (_size, at, mode) => {
      const p = plan(at), size = sizeAt(at) ?? 18;
      return [...p.under, ...p.spots.flatMap((s, i): El[] => {
        const main = s.look === 'main', text = paras(i, size, mode, main), box = { x: s.x, y: s.y, w: s.w, h: s.h };
        if (s.look === 'round') return textEls('Words', text, box, th, { valign: 'middle' });
        return textEls(b.cells[i].label || `Box ${i + 1}`, text, box, th, { shape: th.radius ? 'round' : 'rect', radius: th.radius, fill: main ? th.accent : s.fill ?? th.card, ...(main ? {} : { line: th.line, lw: 1.25 }), valign: k === 'tchart' || k === 'cline' ? 'top' : 'middle', pad: [PAD * 0.6, PAD, PAD * 0.6, PAD] });
      }), ...p.over];
    },
  }];
}

/** Where a line towards another box leaves this one. */
function edge(s: At, dx: number, dy: number): [number, number] {
  const cx = s.x + s.w / 2, cy = s.y + s.h / 2, k = Math.min(dx ? (s.w / 2 + 0.07) / Math.abs(dx) : 9, dy ? (s.h / 2 + 0.07) / Math.abs(dy) : 9);
  return [cx + dx * k, cy + dy * k];
}
