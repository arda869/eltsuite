import type { WorldApi } from '../world';
import { HANDS } from '../hands';
import type { Bend } from '../impact';

// What the simple look is made of: cut paper, in full colour. A world draws each piece of paper once, with its shadow and
// its grain, on a canvas of its own (Cutter), and from then on only moves that picture (Sheet.put), so a phone keeps up.
// Every game shares these colours and parts, so they look like one box of paper. three.js is never loaded for it.

export const C = {
  ink: '#262420', cream: '#fffdf8', card: '#fff6e4', sky: '#bfe0e2', dusk: '#a9d0d6', hill: '#93bfa5', wood: '#5f9c84', deep: '#47806a', moss: '#a9d3b4', leaf: '#7fb08d',
  sea: '#7cc0cc', wave: '#4f9fb4', tide: '#357f98', abyss: '#2a6a82', clay: '#d98658', brick: '#bb6540', sand: '#efd9b0', dune: '#e3c48f', kraft: '#d9b487',
  red: '#e4694a', rust: '#c24f33', yellow: '#f4bf4f', gold: '#d99c2b', teal: '#3f93a0', pine: '#2b7482', purple: '#8b78c6', plum: '#6b5aa8', peach: '#ef8f6b', lilac: '#c9b7e8', hot: '#d9603f', off: '#d9d0bf', slate: '#4d5a66',
};
/** A paper and the darker one behind it or in its fold. */
export const DYES: [string, string][] = [[C.red, C.rust], [C.yellow, C.gold], [C.teal, C.pine], [C.purple, C.plum], [C.wood, C.deep], [C.peach, C.hot]];
/** Papers that dark words can be read on. */
export const PALE = [C.yellow, C.peach, C.cream, C.moss, C.lilac, '#9fd0d6'];

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const ease = (k: number) => (k < 0 ? 0 : k > 1 ? 1 : k * k * (3 - 2 * k));
/** To its place and a little past it, then back: how paper settles. */
export const settle = (k: number) => (k <= 0 ? 0 : k >= 1 ? 1 : 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2);
/** A short shake of the head, q seconds after something was wrong. */
export const shake = (q: number, calm: boolean) => (calm || q > 0.45 ? 0 : Math.sin(q * 38) * (1 - q / 0.45));
/** The same scatter every time, 0 to 1. */
export const scatter = (n: number) => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
/** A small tilt for piece n, in turns of the hand: never more than `by`. */
export const tilt = (n: number, by = 0.045) => (scatter(n) - 0.5) * 2 * by;

/** A gap in a sentence: in words it is this letter, and it is drawn as a line, as in the clue. */
const GAP = '\uE000', LINE = 1.5;
export const gapped = (s: string) => s.replace(/_{2,}|\.{3,}|…/g, GAP);
const SERIF = 'Fraunces, Georgia, serif', SANS = 'Karla, sans-serif';
export type Type = { sans?: boolean; weight?: number; colour?: string; /** The largest it may be. */ most?: number; lines?: number; struck?: boolean; /** Its picture, where the game says which. */ pic?: HTMLImageElement | null };
export type Edges = { l: number; t: number; r: number; b: number };
type Draw = string | ((g: CanvasRenderingContext2D) => void);

/** Cuts paper on a canvas: every shape is one flat colour, with a soft shadow from above when it lies on another. */
export class Cutter {
  constructor(readonly g: CanvasRenderingContext2D, /** Pixels in a unit. */ readonly k: number, readonly all: Edges, readonly s: Sheet<{ calm: boolean }>) {}
  /** sh: 0 none (a fold, or something printed on it), 1 close to what it lies on, 2 a little over it, 3 held up. */
  private over(sh: number) { const { g, k } = this, [y, b, a] = [[0, 0, 0], [3, 5.5, 0.28], [5.2, 10.4, 0.3], [9, 20, 0.3]][sh]; g.shadowColor = sh ? `rgba(43,33,24,${a})` : 'transparent'; g.shadowBlur = b * k; g.shadowOffsetY = y * k; g.shadowOffsetX = 0; }
  cut(d: Draw, fill: string, sh = 2) {
    const { g } = this; this.over(sh); g.fillStyle = fill;
    if (typeof d === 'string') { const p = paths.get(d) ?? new Path2D(d); paths.set(d, p); g.fill(p); } else { g.beginPath(); d(g); g.fill(); }
    this.over(0); return this;
  }
  rect(x: number, y: number, w: number, h: number, fill: string, r = 8, sh = 2) { return this.cut((g) => g.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2)), fill, sh); }
  disc(x: number, y: number, r: number, fill: string, sh = 2, ry = r) { return this.cut((g) => g.ellipse(x, y, r, ry, 0, 0, 6.2832), fill, sh); }
  /** A strip of paper this wide along a line. */
  strip(d: Draw, colour: string, wide: number, sh = 1, dash?: number[]) {
    const { g } = this; this.over(sh); g.strokeStyle = colour; g.lineWidth = wide; g.lineCap = 'round'; g.lineJoin = 'round'; g.setLineDash(dash ?? []);
    if (typeof d === 'string') g.stroke(new Path2D(d)); else { g.beginPath(); d(g); g.stroke(); } g.setLineDash([]); this.over(0); return this;
  }
  poly(points: [number, number][], fill: string, sh = 2) { return this.cut((g) => { points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); }, fill, sh); }
  /** Moved, turned and sized. */
  at(x: number, y: number, draw: () => void, { turn = 0, size = 1, sx = 1 } = {}) { const { g } = this; g.save(); g.translate(x, y); if (turn) g.rotate(turn); if (size !== 1 || sx !== 1) g.scale(size * sx, size); draw(); g.restore(); return this; }
  /** Only inside this. */
  inside(d: Draw, draw: () => void) { const { g } = this; g.save(); if (typeof d === 'string') g.clip(new Path2D(d)); else { g.beginPath(); d(g); g.clip(); } draw(); g.restore(); return this; }
  words(text: string, x: number, y: number, w: number, h: number, t: Type = {}) { this.over(0); this.s.words(text, x, y, w, h, t, this.g); return this; }

  // Parts of a landscape, as wide as the page is.
  fill(colour: string) { const { l, t, r, b } = this.all; this.g.fillStyle = colour; this.g.fillRect(l - 2, t - 2, r - l + 4, b - t + 4); return this; }
  /** Everything under this line: a hill, a wave, a floor. */
  land(fill: string, top: (x: number) => number, sh = 2) { const { l, r, b } = this.all; return this.cut((g) => { g.moveTo(l - 40, b + 40); for (let x = l - 40; x <= r + 48; x += 8) g.lineTo(x, top(x)); g.lineTo(r + 48, b + 40); g.closePath(); }, fill, sh); }
  sun(x: number, y: number, r = 66) { return this.disc(x, y, r, C.yellow); }
  cloud(x: number, y: number, s = 1, fill = C.cream) { return this.at(x, y, () => { this.cut('M-90 30a34 34 0 0 1 8-66 50 50 0 0 1 92-14 40 40 0 0 1 66 26 28 28 0 0 1 6 54Z', fill); }, { size: s }); }
  /** A round tree, a pointed one, or a bush. Its foot stands here. */
  tree(x: number, y: number, s = 1, dye: [string, string] = [C.wood, C.deep]) {
    return this.at(x, y, () => { this.rect(-6, -46, 12, 50, C.brick, 3, 1).disc(0, -86, 46, dye[0], 1); this.inside((g) => g.arc(0, -86, 46, 0, 6.2832), () => { this.disc(26, -76, 46, dye[1], 0); }); }, { size: s });
  }
  pine(x: number, y: number, s = 1, dye: [string, string] = [C.wood, C.deep]) {
    return this.at(x, y, () => { this.rect(-5, -26, 10, 30, C.brick, 2, 1); for (const [t, w] of [[-20, 44], [-58, 36], [-92, 27]]) { this.poly([[-w, t], [0, t - 56], [w, t]], dye[0], 1).poly([[0, t], [0, t - 56], [w, t]], dye[1], 0); } }, { size: s });
  }
  bush(x: number, y: number, s = 1, fill = C.deep) { return this.at(x, y, () => { this.cut('M-60 20a26 26 0 0 1 6-46 34 34 0 0 1 56-18 30 30 0 0 1 50 20 24 24 0 0 1 6 44Z', fill, 1); }, { size: s }); }
}

/** A piece of paper, cut: its canvas, and where its middle is on it. */
export type Piece = { c: HTMLCanvasElement; l: number; t: number; w: number; h: number };
export type Pic = { img: HTMLImageElement | null };
export type How = 'plain' | 'right' | 'wrong' | 'faint';
type Lie = { turn?: number; size?: number; /** Narrower or lower, as when it turns over. */ sx?: number; sy?: number; alpha?: number };

/** What a game is laid out on. The frame is 1000 by 750 (or 750 by 1000), from its top left. The scene goes on past it. */
export class Sheet<A extends { calm: boolean } = WorldApi> {
  w = 1000; h = 750; tall = false;
  /** All that can be seen, in the same units. */
  all: Edges = { l: 0, t: 0, r: 1000, b: 750 };
  /** Pixels in a unit: what pieces are cut at. */
  res = 1;
  private pieces = new Map<string, Piece>(); private scenes = new Map<string, { c: HTMLCanvasElement; all: Edges; res: number }>();
  constructor(readonly g: CanvasRenderingContext2D, readonly api: A) {}
  /** Another size: everything is cut again when it is next needed. */
  fresh(res: number) { if (Math.abs(res - this.res) < 0.001) return; this.res = res; this.pieces.clear(); this.scenes.clear(); }

  private cutter(w: number, h: number, l: number, t: number, all: Edges): [HTMLCanvasElement, Cutter] {
    const c = document.createElement('canvas'), k = this.res; c.width = Math.max(1, Math.ceil(w * k)); c.height = Math.max(1, Math.ceil(h * k));
    const g = c.getContext('2d')!; g.setTransform(k, 0, 0, k, -l * k, -t * k); return [c, new Cutter(g, k, all, this)];
  }
  private grain(g: CanvasRenderingContext2D, c: HTMLCanvasElement) { g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = grained(g); g.fillRect(0, 0, c.width, c.height); g.globalCompositeOperation = 'source-over'; }
  /** A piece of paper with this name, cut the first time it is asked for. box: how far it goes from its middle: left, top, right, bottom. */
  piece(key: string, [l, t, r, b]: [number, number, number, number], draw: (c: Cutter) => void): Piece {
    const had = this.pieces.get(key); if (had) return had;
    if (this.pieces.size > 420) this.pieces.clear();
    const m = 22, L = l - m, T = t - m, w = r - l + m * 2, h = b - t + m * 2, [c, cut] = this.cutter(w, h, L, T, { l, t, r, b }); draw(cut); this.grain(cut.g, c);
    const p = { c, l: L, t: T, w: c.width / this.res, h: c.height / this.res }; this.pieces.set(key, p); return p;
  }
  /** What is being touched, or is coming in (impact.ts): the pieces that lie there are drawn squashed or pushed. */
  bends: (Bend & { x: number; y: number; w: number; h: number })[] = [];
  put(p: Piece, x: number, y: number, { turn = 0, size = 1, sx = 1, sy = 1, alpha = 1 }: Lie = {}) {
    if (alpha <= 0.004 || size <= 0.004) return; const { g } = this;
    for (const b of this.bends) if (Math.abs(x - b.x) < b.w * 0.56 && Math.abs(y - b.y) < b.h * 0.6 && p.w * size < b.w * 1.9 && p.h * size < b.h * 3) { x = b.x + (x - b.x) * b.sx + b.dx * b.w; y = b.y + (y - b.y) * b.sy; sx *= b.sx; sy *= b.sy; turn += b.turn; break; }
    g.save(); g.translate(x, y); if (turn) g.rotate(turn); if (size !== 1 || sx !== 1 || sy !== 1) g.scale(size * sx, size * sy); if (alpha < 1) g.globalAlpha = alpha; g.drawImage(p.c, p.l, p.t, p.w, p.h); g.restore();
  }
  /** A layer of the scene, as large as the page: cut once, and again when there is more of the page to see. */
  scene(key: string, draw: (c: Cutter) => void) {
    const { all } = this; let had = this.scenes.get(key);
    if (!had || had.res !== this.res || had.all.l > all.l + 0.5 || had.all.t > all.t + 0.5 || had.all.r < all.r - 0.5 || had.all.b < all.b - 0.5) {
      const more = had ? 0.08 * (all.r - all.l) : 0, wide = { l: all.l - more, t: all.t - more, r: all.r + more, b: all.b + more }, [c, cut] = this.cutter(wide.r - wide.l, wide.b - wide.t, wide.l, wide.t, wide);
      draw(cut); this.grain(cut.g, c); had = { c, all: wide, res: this.res };
      // One scene of each kind is kept: “hills:7” is another “hills”.
      const kind = key.split(':')[0]; for (const k of [...this.scenes.keys()]) if (k.split(':')[0] === kind) this.scenes.delete(k); this.scenes.set(key, had);
    }
    this.g.drawImage(had.c, had.all.l, had.all.t, had.c.width / this.res, had.c.height / this.res);
  }
  /** Drawn straight on, for the few things that change shape all the time. */
  at(x: number, y: number, draw: () => void, { turn = 0, size = 1, alpha = 1 }: Lie = {}) { const { g } = this; g.save(); g.translate(x, y); if (turn) g.rotate(turn); if (size !== 1) g.scale(size, size); if (alpha < 1) g.globalAlpha *= alpha; draw(); g.restore(); }

  // Words --------------------------------------------------------------------------------
  private font = (n: number, t: Type) => `${t.weight ?? (t.sans ? 700 : 600)} ${n}px ${t.sans ? SANS : SERIF}`;
  /** How wide these words are when they are this size. */
  wide(text: string, size: number, t: Type = {}): number { if (text.includes(GAP)) return text.split(GAP).reduce((n, p, i) => n + (i ? LINE * size : 0) + this.wide(p, size, t), 0); const k = this.font(100, t) + text, had = widths.get(k); if (had !== undefined) return (had * size) / 100; ruler.font = this.font(100, t); const w = ruler.measureText(text).width; if (fontsIn) widths.set(k, w); return (w * size) / 100; }
  /** The size and the lines these words have in a box: as large as fits, on more lines where that is larger. */
  fit(text: string, w: number, h: number, t: Type = {}): { lines: string[]; size: number } {
    const k = [text, Math.round(w), Math.round(h), t.most, t.lines, this.font(1, t)].join('|'), had = fits.get(k); if (had) return had;
    const most = t.most ?? 999, of = (lines: string[]) => Math.min(most, w / Math.max(0.01, ...lines.map((l) => this.wide(l, 1, t))), h / (lines.length * 1.16)), words = text.split(' ');
    let best = [text], size = of(best);
    // Broken where the lines come out as even as they can be.
    for (let n = 2; n <= Math.min(t.lines ?? 3, words.length); n++) { const lines = broken(words, n, (s) => this.wide(s, 1, t)), s = of(lines); if (s > size * 1.12) { best = lines; size = s; } }
    const out = { lines: best, size }; if (fontsIn) { if (fits.size > 900) fits.clear(); fits.set(k, out); } return out;
  }
  /** Words in the middle of a box round this point. */
  /** Words with formatting or a picture are drawn by the one place that knows how (dressDraw.ts). */
  private get dress() { return (this.api as unknown as WorldApi).dress; }
  words(text: string, x: number, y: number, w: number, h: number, t: Type = {}, g = this.g) { if (!text || this.dress?.draw(g, text, x, y, w, h, { hand: HANDS.simple, ink: t.colour ?? C.ink, most: t.most, lines: t.lines, struck: t.struck }, t.pic)) return; const { lines, size } = this.fit(text, w, h, t); this.write(lines, x, y, size, t, g); }
  write(lines: string[], x: number, y: number, size: number, t: Type = {}, g = this.g) {
    g.font = this.font(size, t); g.fillStyle = t.colour ?? C.ink; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    // Small letters are what is centred, with a little of what stands over them.
    const low = size * (t.sans ? 0.33 : 0.3);
    lines.forEach((l, i) => {
      const Y = y + low + (i - (lines.length - 1) / 2) * size * 1.16; if (l.includes(GAP)) { g.textAlign = 'left'; let X = x - this.wide(l, size, t) / 2; l.split(GAP).forEach((p, n) => { if (n) { g.fillRect(X, Y + size * 0.1, LINE * size, Math.max(2, size * 0.07)); X += LINE * size; } g.fillText(p, X, Y); X += this.wide(p, size, t); }); g.textAlign = 'center'; } else g.fillText(l, x, Y);
      if (t.struck) { const W = this.wide(l, size, t); g.fillRect(x - W / 2 - 3, Y - size * 0.27, W + 6, Math.max(2, size * 0.06)); }
    });
  }

  // Pieces that every game has --------------------------------------------------------------
  /** A strip of cream paper with words on it. fill: another paper. snug: only as wide as the words need, `w` at most. */
  label(text: string, w: number, h: number, { how = 'plain', most = 60, fill = C.cream, r = 8, snug, sh = 1, lines = 3, pic }: { how?: How; most?: number; fill?: string; r?: number; snug?: boolean; sh?: number; lines?: number; /** Its picture, once it has come. */ pic?: Pic } = {}): Piece {
    const img = pic?.img; return this.piece(['label', text, w, h, how, most, fill, snug, r, img ? img.src.slice(-40) + img.src.length : ''].join('|'), [-w / 2 - 8, -h / 2 - 14, w / 2 + 16, h / 2 + 8], (c) => {
      const pad = Math.min(26, w * 0.09), { lines: L, size } = this.fit(text, w - pad * 2, h * 0.82, { most, lines }), d = this.dress, worn = d?.has(text), alone = !!img && !(worn && d!.look.any(text)!.given && !d!.look.any(text)!.only), dressed = { hand: HANDS.simple, ink: C.ink, most, lines, struck: how === 'wrong' };
      const W = snug && !img ? clamp((worn ? d!.wide(text, w - pad * 2, h * 0.82, dressed) : Math.max(...L.map((l) => this.wide(l, size)))) + pad * 2, h * 1.2, w) : w;
      c.rect(-W / 2, -h / 2, W, h, how === 'right' ? C.moss : how === 'wrong' ? '#f3c4b1' : fill, r, sh);
      if (alone && img) { const k = Math.min((W - 20) / img.width, (h - 16) / img.height); c.g.drawImage(img, (-img.width * k) / 2, (-img.height * k) / 2, img.width * k, img.height * k); }
      else if (!worn || !d!.draw(c.g, text, 0, 0, W - pad * 2, h * 0.82, dressed, img)) this.write(L, 0, 0, size, { struck: how === 'wrong' }, c.g);
      if (how === 'right') { const x = W / 2 - 4, y = -h / 2 + 4; c.disc(x, y, 18, C.wood, 1).strip((g) => { g.moveTo(x - 8, y + 1); g.lineTo(x - 2, y + 7); g.lineTo(x + 9, y - 6); }, C.cream, 5, 0); }
    });
  }
  /** A square with a letter. */
  tile(ch: string, size: number, fill = C.card, sh = 2) { return this.piece(['tile', ch, Math.round(size), fill].join('|'), [-size / 2, -size / 2, size / 2, size / 2], (c) => { c.rect(-size / 2, -size / 2, size, size, fill, size * 0.09, sh).words(ch, 0, 0, size * 0.8, size * 0.76, { most: size * 0.64 }); }); }
  /** Whoever plays: their own picture, on a round of cream paper. R: how large. Its middle is here. */
  face(id: string, R: number): Piece {
    const p = (this.api as unknown as WorldApi).face?.(id), img = p?.img; return this.piece(['face', id, R, img?.src.length ?? 0, img?.src.slice(-24) ?? ''].join('|'), [-R * 1.1, -R * 1.1, R * 1.1, R * 1.1], (c) => {
      c.disc(0, 0, R * 1.09, C.cream).disc(0, 0, R, '#cfe3e6', 0); if (img) c.inside((g) => g.arc(0, 0, R, 0, 6.2832), () => c.g.drawImage(img, -R, -R, R * 2, R * 2));
    });
  }
  /** Bits of paper that fly out from here and fall, q seconds after. */
  bits(x: number, y: number, q: number, { n = 22, r = 220, colours = [C.red, C.yellow, C.teal, C.purple, C.cream, C.peach], size = 15, seed = 1 }: { n?: number; r?: number; colours?: string[]; size?: number; seed?: number } = {}) {
    if (this.api.calm || q <= 0 || q > 1.7) return; const { g } = this;
    for (let i = 0; i < n; i++) {
      const a = scatter(i + seed * 31) * 6.2832, v = 0.35 + scatter(i * 3 + seed) * 0.65, out = 1 - Math.exp(-q * 4.2), X = x + Math.cos(a) * r * v * out + Math.sin(q * 5 + i) * 8, Y = y + Math.sin(a) * r * v * out * 0.8 + 340 * q * q * (0.5 + v * 0.5), w = size * (0.6 + scatter(i * 7) * 0.8);
      g.save(); g.translate(X, Y); g.rotate(a + q * (3 + v * 4)); g.scale(1, Math.cos(q * 9 + i)); g.globalAlpha = clamp((1.7 - q) * 2.4, 0, 1); g.fillStyle = colours[i % colours.length]; if (i % 3) g.fillRect(-w / 2, -w / 3, w, w * 0.66); else { g.beginPath(); g.moveTo(-w / 2, w / 2); g.lineTo(0, -w / 2); g.lineTo(w / 2, w / 2); g.fill(); } g.restore();
    }
  }
  /** One cloud that drifts across, a layer of its own. */
  drift(n: number, x: number, y: number, size: number, speed: number, now: number) {
    const { l, r } = this.all, long = r - l + 320, X = this.api.calm ? x : ((((x - l + 160 + now * speed) % long) + long) % long) + l - 160;
    this.put(this.piece('cloud' + n + size, [-125 * size, -90 * size, 100 * size, 40 * size], (c) => c.cloud(0, 0, size)), X, y);
  }
}
const paths = new Map<string, Path2D>(), widths = new Map<string, number>(), fits = new Map<string, { lines: string[]; size: number }>();
const ruler = document.createElement('canvas').getContext('2d')!;
function broken(words: string[], n: number, wide: (s: string) => number): string[] {
  if (n < 2 || words.length < 2) return [words.join(' ')];
  let best: string[] = [], least = Infinity;
  for (let i = 1; i <= words.length - n + 1; i++) { const out = [words.slice(0, i).join(' '), ...broken(words.slice(i), n - 1, wide)], w = Math.max(...out.map(wide)); if (w < least) { least = w; best = out; } }
  return best;
}
/** The grain of the paper: the same few specks on every piece. */
let speck: HTMLCanvasElement | null = null;
function grained(g: CanvasRenderingContext2D) {
  if (!speck) {
    speck = document.createElement('canvas'); const n = speck.width = speck.height = 192, x = speck.getContext('2d')!, d = x.createImageData(n, n), a = Array.from({ length: n * n }, (_, i) => scatter(i * 1.37));
    for (let i = 0; i < n * n; i++) { const X = i % n, Y = Math.floor(i / n), near = (a[i] * 2 + a[Y * n + ((X + 1) % n)] + a[((Y + 1) % n) * n + X] + a[((Y + 1) % n) * n + ((X + 1) % n)]) / 5; d.data.set([89, 76, 56, Math.max(0, near - 0.3) * 30], i * 4); }
    x.putImageData(d, 0, 0);
  }
  return g.createPattern(speck, 'repeat')!;
}
let fontsIn = false;
/** The lesson's typefaces, before anything is measured with them. */
export const fonts = () => Promise.all(['600 40px Fraunces', '700 40px Karla'].map((f) => document.fonts?.load(f).catch(() => null))).then(() => { fontsIn = true; });

/** A picture of the game's own, once it has come (WorldApi, picture). */
export function picsOf(api: { picture: (src: string) => Promise<string> }) {
  const all = new Map<string, Pic>();
  return (src?: string): Pic | undefined => {
    if (!src) return undefined; const had = all.get(src); if (had) return had; const p: Pic = { img: null }; all.set(src, p);
    void api.picture(src).then((url) => { if (!url) return; const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => { p.img = i; }; i.src = url; }).catch(() => {}); return p;
  };
}
