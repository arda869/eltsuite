// Diagrams as PowerPoint shapes: boxes, lines and arrows a teacher can move and write in. The places are the
// ones a lesson and a worksheet use (a mind map's ring, a cycle, a tree's branches).
import type { Block, Run } from '../lib/worksheet';
import { layoutOf } from '../editor/diagramTree';
import { mix, px, type El, type Para } from './deck';
import { heightOf, linesOf, marksRoom, textOf, widest, widthTR, type Mode } from './text';
import { drawn, kicker, plainRuns, say, textEls, words, type At, type Ctx, type Unit } from './pieces';

type Diagram = Extract<Block, { kind: 'diagram' }>;
type CellText = ({ runs: Run[]; bullet: boolean } | null)[];
/** main: the box in the middle or at the top. bare: words with nothing round them. */
type Spot = At & { look?: 'main' | 'plain' | 'bare'; fill?: string };
type Plan = { spots: Spot[]; under: El[]; over: El[] };

const RING: Record<string, [row: number, col: number]> = { T: [0, 1], TR: [0, 2], R: [1, 2], BR: [2, 2], B: [2, 1], BL: [2, 0], L: [1, 0], TL: [0, 0] };
const MIND = ['L', 'R', 'T', 'B', 'TL', 'TR', 'BR', 'BL'];
const CYCLE: Record<number, string[]> = { 3: ['T', 'BR', 'BL'], 4: ['T', 'R', 'B', 'L'], 5: ['T', 'R', 'BR', 'BL', 'L'], 6: ['TL', 'TR', 'R', 'BR', 'BL', 'L'] };

export async function diagramUnits(c: Ctx, b: Diagram, texts: CellText[]): Promise<Unit[]> {
  const { th } = c, k = b.dkind, n = b.cells.length;
  const title = b.title.trim() ? [words(c, b.titleRuns ?? [{ t: b.title }], { kind: 'heading', label: true, bold: true, keep: true, seam: true })] : [];
  if (!n) return title;
  const picture = async () => { const pic = await c.draw({ block: { ...b, title: '', titleRuns: undefined } }, 720); return pic ? [...title, drawn(pic, `Diagram: ${[b.title, ...b.cells.map((x) => [x.label, ...x.blocks.map((y) => (y.kind === 'p' ? plainRuns(y.runs) : ''))].filter(Boolean).join(': '))].filter(Boolean).join('. ')}`, null, { name: 'Diagram' })] : title; };
  if (texts.some((t) => t.some((x) => !x))) return picture();

  const paras = (i: number, size: number, mode: Mode, main = false): Para[] => {
    const cell = b.cells[i], out: Para[] = [], line = (runs: Run[], o: { bold?: boolean; label?: boolean; color?: string }) => {
      const face = o.label ? th.label : th.read, said = textOf(runs, { theme: th, size, face, gap: c.gap, ...(o.bold ? { bold: true } : {}), ...(o.color ? { color: o.color } : {}) }, mode);
      out.push({ runs: said, lead: Math.round(size * 1.28), ...marksRoom(said), align: k === 'compare' ? 'left' : 'center', ...(out.length ? { before: 4 } : {}) });
    };
    // The top of a column is a title; the name of any other box is a small label.
    if (cell.label.trim() && k === 'compare') line(cell.labelRuns ?? [{ t: cell.label }], { bold: true });
    else if (cell.label.trim()) out.push(kicker(th, cell.label, size * 1.1, th.accent, { align: 'center' }));
    texts[i].forEach((t) => { if (t && (plainRuns(t.runs).trim() || t.runs.some((r) => r.blank))) line(t.bullet ? [{ t: '• ' }, ...t.runs] : t.runs, main ? { bold: true } : {}); });
    return out;
  };
  const line = (x1: number, y1: number, x2: number, y2: number, arrow = false): El => ({ k: 'line', name: arrow ? 'Arrow' : 'Line', x1, y1, x2, y2, color: ink, lw: 2, ...(arrow ? { arrow: 'end' as const } : {}) });
  const ends = (t: string, at: At, align: Para['align'] = 'center'): El[] => (t.trim() ? textEls('Label', [{ runs: textOf([{ t }], { theme: th, size: 20, face: th.label, bold: true, color: th.soft }, 'ask'), lead: 25, align }], at, th, { valign: 'middle' }) : []);

  // How wide and high the words of a box are: a box is as large as its words, as in the lesson.
  const exam = th.style === 'exam', ink = exam ? th.ink : th.bright, edgeOf = exam ? th.ink : mix(th.look.hair, th.bright, 0.45), PAD = 0.14;
  const hug = (s: Spot, i: number, size?: number, top = false): Spot => {
    if (!size) return s;
    const P = px(th, size), main = s.look === 'main', both = (['ask', 'answers'] as Mode[]).map((m) => paras(i, size, m, main)), px2 = (main ? 20 : 16) * P, py = (main ? 16 : 12) * P;
    const w = Math.min(s.w, Math.max(110 * P, ...both.map((p) => widest(p, s.w - px2 * 2) + px2 * 2 + 0.04))), h = Math.min(s.h, Math.max(44 * P, ...both.map((p) => heightOf(p, w - px2 * 2) + py * 2)));
    return { ...s, x: s.x + (s.w - w) / 2, y: top ? s.y : s.y + (s.h - h) / 2, w, h };
  };
  const plan = (at: At, size?: number): Plan => {
    const under: El[] = [], over: El[] = [], mid = (s: Spot) => [s.x + s.w / 2, s.y + s.h / 2] as const;
    const row = (count: number, gap: number, y = at.y, h = at.h): Spot[] => { const w = (at.w - gap * (count - 1)) / count; return Array.from({ length: count }, (_, i) => ({ x: at.x + i * (w + gap), y, w, h })); };
    const lay = k === 'mind' || k === 'tree' ? layoutOf(k, b.cells) : null;
    if (lay && (lay.deep || (k === 'mind' && n > 9))) {
      // Branches on branches: the places the lesson gives them, joined to the box they come from.
      const deep = lay.deep ? lay : null, half = Math.ceil((n - 1) / 2);
      const places = deep ? deep.places : b.cells.map((_, i) => (i === 0 ? { row: 1, col: 2, rowSpan: half, colSpan: 1 } : i <= half ? { row: i, col: 3, rowSpan: 1, colSpan: 1 } : { row: i - half, col: 1, rowSpan: 1, colSpan: 1 }));
      const rows = deep ? deep.rows : half, cols = deep ? deep.cols : 3, gx = k === 'tree' ? 0.18 : 0.55, gy = k === 'tree' ? 0.5 : 0.14;
      const cw = (at.w - gx * (cols - 1)) / cols, ch = (at.h - gy * (rows - 1)) / rows;
      const spots = places.map((p, i): Spot => { const w = p.colSpan * cw + (p.colSpan - 1) * gx, h = p.rowSpan * ch + (p.rowSpan - 1) * gy, bw = Math.min(w, k === 'tree' ? 3.2 : cw), bh = Math.min(h, 1.3); return { x: at.x + (p.col - 1) * (cw + gx) + (w - bw) / 2, y: at.y + (p.row - 1) * (ch + gy) + (k === 'tree' ? 0 : (h - bh) / 2), w: bw, h: bh, look: i === 0 ? 'main' : 'plain' }; }).map((s, i) => hug(s, i, size, k === 'tree'));
      lay.parent.forEach((p, i) => { if (p === null) return; const a = spots[p], z = spots[i]; under.push(k === 'tree' ? line(a.x + a.w / 2, a.y + a.h, z.x + z.w / 2, z.y) : z.x > a.x ? line(a.x + a.w, a.y + a.h / 2, z.x, z.y + z.h / 2) : line(a.x, a.y + a.h / 2, z.x + z.w, z.y + z.h / 2)); });
      return { spots, under, over };
    }
    if (k === 'mind' || (k === 'cycle' && CYCLE[n])) {
      const keys = b.cells.map((_, i) => (k === 'mind' ? (i ? MIND[(i - 1) % 8] : '') : CYCLE[n][i]));
      // Without anything above or below, the middle row has the height.
      const used = [0, 1, 2].filter((r) => (r === 1 && k === 'mind' ? true : keys.some((x) => x && RING[x][0] === r))), gx = 0.7, gy = 0.42, cw = (at.w - gx * 2) / 3, ch = Math.min(1.7, (at.h - gy * (used.length - 1)) / used.length), top = at.y + (at.h - ch * used.length - gy * (used.length - 1)) / 2;
      const spots = keys.map((x): Spot => { const [r, col] = x ? RING[x] : [1, 1]; return { x: at.x + col * (cw + gx), y: top + used.indexOf(r) * (ch + gy), w: cw, h: ch, look: x || k === 'cycle' ? 'plain' : 'main' }; }).map((s, i) => hug(s, i, size));
      if (k === 'mind') spots.slice(1).forEach((s) => { const [ax, ay] = mid(spots[0]), [bx, by] = mid(s); under.push(line(...edge(spots[0], bx - ax, by - ay, 0.02), ...edge(s, ax - bx, ay - by, 0.02))); });
      else spots.forEach((s, i) => { const z = spots[(i + 1) % n], [ax, ay] = mid(s), [bx, by] = mid(z); under.push(line(...edge(s, bx - ax, by - ay), ...edge(z, ax - bx, ay - by), true)); });
      return { spots, under, over };
    }
    if (k === 'flow' && size) {
      // One line of boxes, each as wide as its words, when there is room for it.
      const own = b.cells.map((_, i) => hug({ x: at.x, y: at.y, w: Math.min(at.w, 3.4), h: at.h }, i, size)), g = 0.6, all = own.reduce((w, s) => w + s.w, 0) + g * (n - 1);
      if (all <= at.w) {
        let x = at.x + (at.w - all) / 2;
        own.forEach((s, i) => { s.x = x; x += s.w + g; if (i) { const before = own[i - 1], y = at.y + at.h / 2; under.push(line(before.x + before.w + 0.06, y, s.x - 0.06, y, true)); } });
        return { spots: own, under, over };
      }
    }
    if (k === 'flow' || k === 'cycle') {
      const perRow = n <= 4 ? n : Math.ceil(n / 2), rows = Math.ceil(n / perRow), h = Math.min(2.4, (at.h - (rows - 1) * 0.6) / rows), top = at.y + (at.h - rows * h - (rows - 1) * 0.6) / 2;
      const spots = Array.from({ length: rows }, (_, r) => row(perRow, 0.55, top + r * (h + 0.6), h)).flat().slice(0, n).map((s, i) => hug(s, i, size));
      spots.forEach((s, i) => { const z = spots[i + 1]; if (!z) return; if (z.x > s.x) under.push(line(s.x + s.w + 0.06, s.y + s.h / 2, z.x - 0.06, z.y + z.h / 2, true)); else under.push(line(s.x + s.w / 2, s.y + s.h + 0.05, z.x + z.w / 2, z.y - 0.05, true)); });
      return { spots, under, over };
    }
    if (k === 'steps') {
      const g = 0.34, h = Math.min(1.5, (at.h - g * (n - 1)) / n), w = Math.min(at.w, 9), x = at.x + (at.w - w) / 2;
      const spots = b.cells.map((_, i): Spot => ({ x, y: at.y + i * (h + g), w, h })).map((s, i): Spot => { const own = hug(s, i, size); return { ...s, x: own.x, w: own.w }; });
      spots.slice(0, -1).forEach((s) => over.push({ k: 'shape', name: 'Next step', shape: 'down', x: x + w / 2 - 0.16, y: s.y + h + 0.04, w: 0.32, h: g - 0.08, fill: ink }));
      return { spots, under, over };
    }
    if (k === 'tree') {
      const top = Math.min(1.1, at.h * 0.28), kids = row(Math.max(1, n - 1), 0.25, at.y + top + 0.6, at.h - top - 0.6), root: Spot = { x: at.x + at.w / 2 - 2.2, y: at.y, w: 4.4, h: top, look: 'main' };
      if (size) { Object.assign(root, hug(root, 0, size), { y: at.y }); kids.forEach((s, i) => i < n - 1 && Object.assign(s, hug(s, i + 1, size, true))); }
      if (n > 1) { const y = at.y + top + 0.3; under.push(line(root.x + root.w / 2, root.y + root.h, root.x + root.w / 2, y)); if (n > 2) under.push(line(kids[0].x + kids[0].w / 2, y, kids[n - 2].x + kids[n - 2].w / 2, y)); kids.slice(0, n - 1).forEach((s) => under.push(line(s.x + s.w / 2, y, s.x + s.w / 2, s.y - 0.05, true))); }
      return { spots: [root, ...kids].slice(0, n), under, over };
    }
    if (k === 'cline') {
      const y = at.y + 0.6, side = Math.min(0.8, at.w * 0.06), each = (at.w - side * 2 - 0.14 * (n - 1)) / n, spots = Array.from({ length: n }, (_, i): Spot => ({ x: at.x + side + i * (each + 0.14), y: at.y + 1.1, w: each, h: at.h - 1.1 }));
      const low = size ? Math.min(at.h - 1.1, Math.max(...b.cells.map((_, i) => heightOf(paras(i, size, 'answers'), each - 0.16))) + 0.24) : at.h - 1.1;
      // The names of the ends stand on the line, at its ends.
      const wide = b.labels.slice(0, 2).map((t) => (t?.trim() ? widest([say(th, t, 20, { bold: true })]) + 0.16 : 0)), [one = 0, two = 0] = wide, on = one + two < at.w * 0.4;
      under.push({ ...line(at.x + (on ? one : 0.05), y, at.x + at.w - (on ? two : 0.05), y, true), arrow: 'both' } as El, ...spots.flatMap((s) => [line(s.x + s.w / 2, y - 0.1, s.x + s.w / 2, y + 0.1), { ...line(s.x + s.w / 2, y + 0.16, s.x + s.w / 2, s.y - 0.05), dots: true } as El]), ...ends(b.labels[0] ?? '', { x: at.x, y: on ? y - 0.225 : at.y, w: at.w / 2, h: 0.45 }, 'left'), ...ends(b.labels[1] ?? '', { x: at.x + at.w / 2, y: on ? y - 0.225 : at.y, w: at.w / 2, h: 0.45 }, 'right'));
      return { spots: spots.map((s): Spot => ({ ...s, h: low, look: 'bare', fill: exam ? undefined : mix(th.card, th.bright, 0.07) })), under, over };
    }
    if (k === 'quad') {
      const [up = '', down = '', left = '', right = ''] = b.labels, lx = left.trim() ? 1.7 : 0.1, rx = right.trim() ? 1.7 : 0.1, ty = up.trim() ? 0.45 : 0.05, by = down.trim() ? 0.45 : 0.05, x = at.x + lx, y = at.y + ty, w = (at.w - lx - rx) / 2, h = (at.h - ty - by) / 2;
      const spots = [[0, 0], [1, 0], [0, 1], [1, 1]].slice(0, n).map(([cx, cy]): Spot => ({ x: x + cx * w + 0.1, y: y + cy * h + 0.08, w: w - 0.2, h: h - 0.16, look: 'bare' }));
      under.push(line(x + w, y, x + w, y + h * 2), line(x, y + h, x + w * 2, y + h));
      over.push(...ends(up, { x, y: at.y, w: w * 2, h: 0.4 }), ...ends(down, { x, y: at.y + at.h - 0.4, w: w * 2, h: 0.4 }), ...ends(left, { x: at.x, y, w: lx - 0.15, h: h * 2 }, 'right'), ...ends(right, { x: x + w * 2 + 0.15, y, w: rx - 0.15, h: h * 2 }, 'left'));
      return { spots, under, over };
    }
    if (k === 'pyramid') {
      // One triangle without its point, cut into a band for each level.
      const h = at.h / n, wide = Math.min(at.w, at.h * 2.4), half = (d: number) => (wide / 2) * ((d + at.h * 0.35) / (at.h * 1.35)), cx = at.x + at.w / 2;
      return { spots: b.cells.map((_, i): Spot => { const w = Math.max(1.5, half(i * h + h * 0.35) * 2 - 0.2); return { x: cx - w / 2, y: at.y + i * h, w, h, look: 'bare' }; }), over, under: b.cells.map((_, i): El => { const up = half(i * h), low = half((i + 1) * h), k2 = (low - up) / (low * 2); return { k: 'shape', name: `Level ${i + 1}`, shape: 'path', x: cx - low, y: at.y + i * h, w: low * 2, h: h - 0.05, fill: exam ? (i % 2 ? th.card : th.surface) : mix(th.card, th.bright, [0.3, 0.18, 0.1][i % 3]), ...(exam ? { line: th.ink, lw: 1 } : {}), paths: [[[k2, 0], [1 - k2, 0], [1, 1], [0, 1]]] }; }) };
    }
    if (k === 'venn' && n >= 3) {
      const wide = Math.min(at.w, at.h * 2.2), x = at.x + (at.w - wide) / 2, cw = wide * 0.62, lens = cw * 2 - wide, side = cw - lens, pad = at.h * 0.18, blue = '#5d7fa8';
      under.push(...[x, x + wide - cw].map((ex, i): El => ({ k: 'shape', name: 'Circle ' + (i + 1), shape: 'ellipse', x: ex, y: at.y, w: cw, h: at.h, ...(exam ? {} : { fill: i ? blue : th.bright, clear: 91 }), line: exam ? th.ink : i ? mix(th.bright, blue, 0.8) : th.bright, lw: 2 })));
      return { spots: [{ x: x + side * 0.2, y: at.y + pad, w: side * 0.78, h: at.h - pad * 2, look: 'bare' }, { x: x + side + lens * 0.06, y: at.y + pad, w: lens * 0.88, h: at.h - pad * 2, look: 'bare' }, { x: x + cw + side * 0.02, y: at.y + pad, w: side * 0.78, h: at.h - pad * 2, look: 'bare' }], under, over };
    }
    if (k === 'compare') {
      const spots = row(n, 0), head = size ? Math.max(...b.cells.map((_, i) => (b.cells[i].label.trim() ? heightOf(paras(i, size, 'ask').slice(0, 1), spots[0].w - PAD * 2) : 0))) : 0;
      const low = size ? Math.min(at.h, Math.max(...b.cells.map((_, i) => heightOf(paras(i, size, 'answers'), spots[0].w - PAD * 2.6))) + 0.6) : at.h;
      if (head) under.push(line(at.x, at.y + head + 0.14, at.x + at.w, at.y + head + 0.14));
      spots.slice(1).forEach((s) => under.push(line(s.x, at.y, s.x, at.y + low)));
      return { spots: spots.map((s): Spot => ({ ...s, look: 'bare' })), under, over };
    }
    return { spots: row(n, 0.3), under, over };
  };
  // The largest text that fits every box. When none does, the app's own drawing takes its place.
  const fits = (spots: Spot[], size: number) => spots.every((s, i) => { const w = s.w - PAD * 2; return (['ask', 'answers'] as Mode[]).every((m) => { const p = paras(i, size, m); return heightOf(p, w) <= s.h - PAD * (k === 'compare' ? 3 : 1.2) && p.every((x) => linesOf(x, 100).every((l) => l.bits.every((bit) => widthTR(bit.r) <= w))); }); });
  const sizeAt = (at: At) => [26, 24, 22, 20, 18].find((s) => fits(plan(at).spots, s));
  const most = title.length ? 4.1 : 4.8;
  if (!sizeAt({ x: 0, y: 0, w: 11.8, h: most })) return picture();
  // As low as it can be with text that is easy to read, so it fits under any head; it grows into the room there is.
  const heights = [3, 3.4, 3.8, 4.1, 4.4, most].filter((h) => h <= most), sized = (h: number) => sizeAt({ x: 0, y: 0, w: 11.8, h }) ?? 0, low = heights.find((h) => sized(h) >= 22 || (h >= 4.1 && sized(h))) ?? most;
  return [...title, {
    kind: 'block', gap: 0.4, h: () => low, grow: () => 5.2,
    draw: (_size, at, mode) => {
      const size = sizeAt(at) ?? 18, P = px(th, size), p = plan(at, size), young = th.style === 'young';
      return [...p.under, ...p.spots.flatMap((s, i): El[] => {
        const main = s.look === 'main', text = paras(i, size, mode, main), box = { x: s.x, y: s.y, w: s.w, h: s.h };
        if (k === 'compare') return textEls(b.cells[i].label || `Column ${i + 1}`, text.map((q, j) => (j === 1 && b.cells[i].label.trim() ? { ...q, before: 18 } : q)), box, th, { valign: 'top', pad: [0.02, PAD, 0, PAD * 1.6] });
        if (s.look === 'bare') return textEls(b.cells[i].label || 'Words', text, box, th, { valign: 'middle', ...(s.fill ? { shape: 'round', radius: 10 * P, fill: s.fill } : {}) });
        return textEls(b.cells[i].label || `Box ${i + 1}`, text, box, th, { shape: exam ? 'rect' : 'round', radius: (k === 'steps' && !young ? 4 : young ? 18 : 14) * P, fill: !main ? th.card : exam ? th.surface : young ? th.look.sun : mix(th.card, th.bright, 0.12), line: main && !exam ? th.bright : edgeOf, lw: young ? 2 : 1.5, ...(exam || k === 'steps' ? {} : { shadow: true }), valign: 'middle', pad: [PAD * 0.4, PAD, PAD * 0.4, PAD] });
      }), ...p.over];
    },
  }];
}

/** Where a line towards another box leaves this one. */
function edge(s: At, dx: number, dy: number, room = 0.07): [number, number] {
  const cx = s.x + s.w / 2, cy = s.y + s.h / 2, k = Math.min(dx ? (s.w / 2 + room) / Math.abs(dx) : 9, dy ? (s.h / 2 + room) / Math.abs(dy) : 9);
  return [cx + dx * k, cy + dy * k];
}
