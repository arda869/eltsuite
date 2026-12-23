import { getPdf } from '../PdfStack';
import { hexOfRgb, middleByte, middleOf, shareOf } from './pixels';
import { hasWords, onPage, type Size } from './scan';
import { loadOurs } from './screenFonts';
import { shipped } from './fontChoice';
import type { ScanLine } from './types';

// Looking at a line of a scanned page before it is changed: the colour of the paper round it, the
// colour of its ink, which of our fonts is most like its letters, and how big they are. All of it from
// the picture, here in the browser.

const WIDE = 1800; // the page is drawn this many dots wide
let kept: { key: string; page: Promise<HTMLCanvasElement> } | null = null;
export const forgetScan = () => { kept = null; };
function pagePicture(src: string, rev: number, n: number): Promise<HTMLCanvasElement> {
  const key = `${src}#${rev}|${n}`;
  if (kept?.key !== key) {
    const page = (async () => {
      const pg = await (await getPdf(src, '', rev, true)).getPage(n + 1), vp = pg.getViewport({ scale: Math.min(5, WIDE / pg.getViewport({ scale: 1 }).width) }), c = document.createElement('canvas');
      c.width = Math.round(vp.width); c.height = Math.round(vp.height);
      const g = c.getContext('2d', { willReadFrequently: true })!;
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      await pg.render({ canvasContext: g, viewport: vp } as Parameters<typeof pg.render>[0]).promise;
      return c;
    })();
    page.catch(() => { kept = null; });
    kept = { key, page };
  }
  return kept.page;
}
const TRY = ['sans', 'serif', 'caladea', 'carlito', 'mono'];
// Fetched when Edit text opens on a scan, so the first line opens at once.
export const readyScan = (src: string, rev: number, n: number) => { void pagePicture(src, rev, n).catch(() => {}); TRY.forEach((k) => void loadOurs(shipped(k)!, [0]).catch(() => {})); };

type Word = { t: string; w: number; h: number; foot: number; ink: Float32Array }; // foot: how far down its lowest dot is from the line, in points
export type Looked = { line: ScanLine; photo: boolean };
export async function lookAt(src: string, rev: number, l: ScanLine, near: ScanLine[], s: Size): Promise<Looked> {
  const page = await pagePicture(src, rev, l.page), k = page.width / s.w, g = page.getContext('2d', { willReadFrequently: true })!;
  const tall = l.up + l.dn, corners = [[0, -l.up], [l.w, -l.up], [0, l.dn], [l.w, l.dn]].map(([u, v]) => onPage(l, s, u, v)), m = 0.35 * tall * k;
  const X = Math.max(0, Math.floor(Math.min(...corners.map((c) => c[0])) * page.width - m)), Y = Math.max(0, Math.floor(Math.min(...corners.map((c) => c[1])) * page.height - m * 0.6)), W = Math.max(4, Math.min(page.width, Math.ceil(Math.max(...corners.map((c) => c[0])) * page.width + m)) - X), H = Math.max(4, Math.min(page.height, Math.ceil(Math.max(...corners.map((c) => c[1])) * page.height + m * 0.6)) - Y);
  const px = g.getImageData(X, Y, W, H).data;
  // Each word's place in this piece of the page, leaning with its line.
  const boxes = l.words.map(([t, x, w]) => { const [a, b] = onPage(l, s, x, -l.up), [c, d] = onPage(l, s, x + w, l.dn); return { t, x0: a * page.width - X, x1: c * page.width - X, y0: Math.min(b, d) * page.height - Y, y1: Math.max(b, d) * page.height - Y }; });
  const inWord = (x: number, y: number) => boxes.some((b) => x > b.x0 - 3 && x < b.x1 + 3 && y > b.y0 && y < b.y1);
  const lineTop = Math.min(...boxes.map((b) => b.y0)), lineEnd = Math.max(...boxes.map((b) => b.y1));

  // The paper, in a few pieces from left to right: a scan is often darker on one side.
  const parts = Math.max(1, Math.min(10, Math.round(l.w / (4 * tall)))), all: [number[], number[], number[]] = [[], [], []], piece = Array.from({ length: parts }, () => [[], [], []] as [number[], number[], number[]]);
  for (let y = 0; y < H; y += 1) if (y >= lineTop && y <= lineEnd) for (let x = 0; x < W; x += 1) {
    if (inWord(x, y)) continue;
    const i = (y * W + x) * 4, p = Math.max(0, Math.min(parts - 1, Math.floor(((x + X) / k - l.p[0] * s.w) / (l.w / parts))));
    for (const c of [0, 1, 2]) { all[c].push(px[i + c]); piece[p][c].push(px[i + c]); }
  }
  // No room between the words: the commonest colour of the piece is the paper.
  if (all[0].length < 60) for (let i = 0; i < px.length; i += 4) for (const c of [0, 1, 2]) all[c].push(px[i + c]);
  const whole = all.map(middleByte) as [number, number, number], paper = piece.map((p) => (p[0].length > 40 ? (p.map(middleByte) as [number, number, number]) : whole));
  const paperAt = (x: number) => paper[Math.max(0, Math.min(parts - 1, Math.floor(((x + X) / k - l.p[0] * s.w) / (l.w / parts))))];
  const far = (i: number, p: number[]) => Math.max(Math.abs(px[i] - p[0]), Math.abs(px[i + 1] - p[1]), Math.abs(px[i + 2] - p[2]));
  let rough = 0, count = 0;
  for (let y = Math.ceil(lineTop); y <= lineEnd && y < H; y++) for (let x = 0; x < W; x++) if (!inWord(x, y)) { count++; if (far((y * W + x) * 4, paperAt(x)) > 34) rough++; }

  // The ink: what is furthest from the paper inside the words.
  const dark: number[] = [];
  boxes.forEach((b) => { for (let y = Math.max(0, Math.floor(b.y0)); y < Math.min(H, b.y1); y++) for (let x = Math.max(0, Math.floor(b.x0)); x < Math.min(W, b.x1); x++) dark.push(far((y * W + x) * 4, paperAt(x))); });
  const most = Math.max(24, shareOf(dark, 0.985)), ink: [number[], number[], number[]] = [[], [], []];
  const words: Word[] = [];
  l.words.forEach(([t, u0, wide]) => {
    // The word set straight, dot by dot, however its line leans.
    const w0 = Math.max(2, Math.round((wide + 2) * k)), h0 = Math.max(2, Math.round(tall * k)), bits = new Float32Array(w0 * h0);
    let x0 = w0, x1 = -1, y0 = h0, y1 = -1;
    for (let y = 0; y < h0; y++) for (let x = 0; x < w0; x++) {
      const [px1, py1] = onPage(l, s, u0 - 1 + (x + 0.5) / k, -l.up + (y + 0.5) / k), X1 = Math.floor(px1 * page.width - X), Y1 = Math.floor(py1 * page.height - Y);
      if (X1 < 0 || Y1 < 0 || X1 >= W || Y1 >= H) continue;
      const i = (Y1 * W + X1) * 4, d = far(i, paperAt(X1));
      if (d > 0.84 * most) for (const c of [0, 1, 2]) ink[c].push(px[i + c]);
      bits[y * w0 + x] = Math.min(1, d / most);
      if (d > 0.5 * most) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    }
    if (x1 <= x0 || y1 <= y0 || !hasWords(t)) return;
    const w = x1 - x0 + 1, h = y1 - y0 + 1, ink1 = new Float32Array(w * h);
    for (let y = 0; y < h; y++) ink1.set(bits.subarray((y + y0) * w0 + x0, (y + y0) * w0 + x0 + w), y * w);
    words.push({ t, w, h, foot: (y0 + h) / k - l.up, ink: ink1 });
  });
  const colour = ink[0].length ? hexOfRgb(ink.map(middleByte) as [number, number, number]) : l.color, papers = paper.map(hexOfRgb), even = paper.every((p) => p.every((v, c) => Math.abs(v - paper[0][c]) < 3));
  const looked = { ...l, color: colour, paper: even ? [papers[0]] : blend(paper) };
  // The font: each of ours is drawn in the place of a few of the words and laid over them.
  const pick = words.filter((w) => w.t.length > 2 && w.h > 5).sort((a, b) => b.t.length - a.t.length).slice(0, 6), use = pick.length ? pick : words.slice(0, 4);
  const best = use.length ? await match(use) : null;
  if (best) {
    const size = best.size / k, off = middleOf(use.map((w) => w.foot - best.desc.get(w)! * size)), moved = onPage(l, s, 0, off), up0 = size * 0.8, dn0 = size * 0.26;
    // Covered as far as its letters reach, and never onto the lines above and below.
    let up = up0, dn = dn0;
    for (const o of near) {
      if (o.id === l.id) continue;
      const [x0, y0] = onPage(o, s, 0, 0), [x1] = onPage(o, s, o.w, 0), dy = (y0 - moved[1]) * s.h;
      if (Math.min(x1, moved[0] + l.w / s.w) - Math.max(x0, moved[0]) <= 0) continue;
      if (dy < 0 && -dy > 0.5 * size) up = Math.min(up, Math.max(0.72 * size, -dy - 0.26 * o.size));
      if (dy > 0.5 * size) dn = Math.min(dn, Math.max(0.2 * size, dy - 0.74 * o.size));
    }
    Object.assign(looked, { p: moved.map((v) => +v.toFixed(5)), size: +size.toFixed(2), sx: +best.sx.toFixed(3), font: best.font, color: ink[0].length ? heavier(ink.map(middleByte), whole, best.heavy) : l.color, bold: best.bold, italic: best.italic, up: +up.toFixed(2), dn: +dn.toFixed(2) });
  }
  return { line: looked, photo: count > 30 && rough / count > 0.3 };
}

// Letters spread a little in a scan. Ours are drawn as dark as that makes them look.
const heavier = (c: number[], paper: number[], by: number) => { const k = Math.max(1, Math.min(1.35, by)); return hexOfRgb(c.map((v, i) => paper[i] + (v - paper[i]) * k) as [number, number, number]); };
// From one colour to the next in small steps, so none of them shows as an edge.
function blend(p: [number, number, number][]): string[] {
  const n = p.length * 6;
  return Array.from({ length: n }, (_, i) => { const at = Math.max(0, Math.min(p.length - 1, ((i + 0.5) / n) * p.length - 0.5)), a = p[Math.floor(at)], b = p[Math.ceil(at)], t = at % 1; return hexOfRgb(a.map((v, c) => v + (b[c] - v) * t) as [number, number, number]); });
}
// The line as it was scanned, to compare with what is typed.
export async function pictureOf(src: string, rev: number, l: ScanLine, s: Size): Promise<string> {
  const page = await pagePicture(src, rev, l.page), c = document.createElement('canvas'), at = [[-0.3 * l.size, -l.up * 1.1], [l.w + 0.3 * l.size, -l.up * 1.1], [-0.3 * l.size, l.dn * 1.2], [l.w + 0.3 * l.size, l.dn * 1.2]].map(([u, v]) => onPage(l, s, u, v)), xs = at.map((p) => p[0] * page.width), ys = at.map((p) => p[1] * page.height), x = Math.min(...xs), y = Math.min(...ys);
  c.width = Math.max(1, Math.round(Math.max(...xs) - x)); c.height = Math.max(1, Math.round(Math.max(...ys) - y));
  c.getContext('2d')!.drawImage(page, -x, -y);
  return c.toDataURL('image/png');
}

type Fit = { font: string; bold: boolean; italic: boolean; size: number; sx: number; desc: Map<Word, number>; heavy: number; score: number }; // heavy: how much more ink the scan has than the font
async function match(words: Word[]): Promise<Fit | null> {
  const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true })!;
  const one = (font: string, style: number): Fit | null => {
    const css = `${style & 2 ? 'italic ' : ''}${style & 1 ? 700 : 400} 100px "pdf-${font}"`, desc = new Map<Word, number>(), sizes: number[] = [], wides: number[] = [];
    g.font = css;
    const m = words.map((w) => { const q = g.measureText(w.t); desc.set(w, q.actualBoundingBoxDescent / 100); return { asc: q.actualBoundingBoxAscent, all: q.actualBoundingBoxAscent + q.actualBoundingBoxDescent, left: q.actualBoundingBoxLeft, wide: q.actualBoundingBoxLeft + q.actualBoundingBoxRight }; });
    words.forEach((w, i) => sizes.push((w.h / Math.max(1, m[i].all)) * 100));
    const size = middleOf(sizes);
    words.forEach((w, i) => wides.push(w.w / Math.max(1, (m[i].wide * size) / 100)));
    const sx = middleOf(wides);
    if (!(size > 3)) return null;
    // Word by word: how alike the letters are, set to the same box.
    let like = 0, n = 0, ours = 0, theirs = 0;
    words.forEach((w, i) => {
      const H = 28, W = Math.max(4, Math.min(240, Math.round((w.w / w.h) * H)));
      c.width = W; c.height = H;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#000'; g.font = css;
      const fx = W / Math.max(1, m[i].wide), fy = H / m[i].all;
      g.setTransform(fx, 0, 0, fy, m[i].left * fx, m[i].asc * fy);
      g.fillText(w.t, 0, 0);
      const px = g.getImageData(0, 0, W, H).data, small = shrink(w, W, H);
      let ab = 0, aa = 0, bb = 0, a1 = 0, b1 = 0;
      for (let k = 0; k < W * H; k++) { const a = 1 - px[k * 4] / 255, b = small[k]; ab += a * b; aa += a * a; bb += b * b; a1 += a; b1 += b; }
      const N = W * H, cov = ab - (a1 * b1) / N, va = aa - (a1 * a1) / N, vb = bb - (b1 * b1) / N;
      like += (va > 0 && vb > 0 ? cov / Math.sqrt(va * vb) : 0) * w.t.length - Math.abs(Math.log((a1 + 1) / (b1 + 1))) * 0.12 * w.t.length;
      n += w.t.length; ours += a1; theirs += b1;
    });
    const uneven = wides.reduce((k, v) => k + Math.abs(v / sx - 1), 0) / wides.length;
    return { font, bold: !!(style & 1), italic: !!(style & 2), size, sx: Math.max(0.8, Math.min(1.25, sx)), desc, heavy: theirs / Math.max(1, ours), score: like / n - 0.5 * Math.abs(Math.log(sx)) - uneven };
  };
  const top = (l: (Fit | null)[]) => l.filter((x): x is Fit => !!x).sort((a, b) => b.score - a.score)[0] ?? null;
  await Promise.all(TRY.map((k) => loadOurs(shipped(k)!, [0]).catch(() => {})));
  const first = top(TRY.map((k) => one(k, 0)));
  if (!first) return null;
  await loadOurs(shipped(first.font)!, [0, 1, 2, 3]).catch(() => {});
  const plain = one(first.font, 0)!, other = top([1, 2, 3].map((st) => one(first.font, st)));
  // Bold or italic only when it is clearly nearer: thick ink from a copier isn't bold.
  return other && other.score > plain.score + 0.03 ? other : plain;
}
// The word's ink at the size the fonts are drawn at.
function shrink(w: Word, W: number, H: number): Float32Array {
  const out = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const x0 = Math.floor((x * w.w) / W), x1 = Math.max(x0 + 1, Math.floor(((x + 1) * w.w) / W)), y0 = Math.floor((y * w.h) / H), y1 = Math.max(y0 + 1, Math.floor(((y + 1) * w.h) / H));
    let sum = 0;
    for (let b = y0; b < y1; b++) for (let a = x0; a < x1; a++) sum += w.ink[Math.min(w.h - 1, b) * w.w + Math.min(w.w - 1, a)];
    out[y * W + x] = sum / ((x1 - x0) * (y1 - y0));
  }
  return out;
}
