import { strongAccent } from '../../lib/lessonStyle';
import type { WorldApi } from '../world';

// What the simple look draws with: the lesson's own paper, ink, class colour and typefaces, on a 2D canvas. Every game
// shares these few parts (a card with words, a counter for whoever moves, a tick), so they look like one set and like the
// tasks round them. Nothing here is loaded until a game starts in this look (engine.ts), and three.js never is.

/** The colours, read from the page: they follow the class and the dark theme. */
export type Inks = {
  ink: string; muted: string; paper: string; soft: string; hair: string; line: string;
  /** The class colour, and pale and paler washes of it on the paper. */
  accent: string; wash: string; pale: string; mid: string;
  /** It again, dark enough (light enough, in the dark) for lines and letters; and as a ground for white letters. */
  strong: string; solid: string;
  right: string; rightLine: string; rightWash: string; wrong: string; wrongLine: string; wrongWash: string; dark: boolean;
};
type RGB = [number, number, number];
const rgbOf = (c: string): RGB => { const s = c.trim(), h = /^#([0-9a-f]{6})$/i.exec(s); if (h) { const n = parseInt(h[1], 16); return [n >> 16, (n >> 8) & 255, n & 255]; } const m = s.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0], k = s.startsWith('color(') ? 255 : 1; return [m[0] * k, m[1] * k, m[2] * k]; };
const hex = (c: RGB) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
/** `by` of a on b. */
const on = (a: RGB, b: RGB, by: number) => hex([0, 1, 2].map((i) => a[i] * by + b[i] * (1 - by)) as RGB);
export function inksOf(el: Element): Inks {
  const probe = document.createElement('span'); probe.style.display = 'none'; el.append(probe);
  const read = (name: string, other: string): RGB => { probe.style.color = `var(${name}, ${other})`; return rgbOf(getComputedStyle(probe).color); };
  const ink = read('--ink', '#262420'), paper = read('--paper', '#ffffff'), accent = read('--accent', '#d98f63'), right = read('--right', '#4e6b55'), wrong = read('--wrong', '#9a5148'), muted = read('--muted', '#66615b'), dark = paper[0] < 128;
  probe.remove();
  return {
    ink: hex(ink), muted: hex(muted), paper: hex(paper), soft: on(ink, paper, dark ? 0.06 : 0.045), hair: on(ink, paper, 0.13), line: on(ink, paper, dark ? 0.3 : 0.24),
    accent: hex(accent), wash: on(accent, paper, dark ? 0.12 : 0.09), pale: on(accent, paper, dark ? 0.24 : 0.2), mid: on(accent, paper, dark ? 0.5 : 0.48),
    strong: dark ? on(accent, [255, 255, 255], 0.62) : strongAccent(hex(accent)), solid: strongAccent(hex(accent)),
    right: hex(right), rightLine: on(right, paper, 0.65), rightWash: on(right, paper, 0.1), wrong: hex(wrong), wrongLine: on(wrong, paper, 0.6), wrongWash: on(wrong, paper, 0.08), dark,
  };
}

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const ease = (k: number) => (k < 0 ? 0 : k > 1 ? 1 : k * k * (3 - 2 * k));
/** A short shake of the head, q seconds after something was wrong. */
export const shake = (q: number, calm: boolean) => (calm || q > 0.45 ? 0 : Math.sin(q * 38) * (1 - q / 0.45));
/** The same scatter every time. */
export const scatter = (n: number) => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };

const SERIF = 'Fraunces, Georgia, serif', SANS = 'Karla, sans-serif';
type Type = { sans?: boolean; weight?: number; colour?: string; /** The largest it may be. */ most?: number; lines?: number; struck?: boolean };
type Box = { fill?: string | null; line?: string | null; wide?: number; r?: number; dash?: boolean; /** A thin shadow under it: it can be picked up. */ lift?: boolean };

/** The sheet of paper a game is drawn on. The frame is 1000 by 750 (or 750 by 1000), from its top left. Paper goes on past it. */
export class Sheet<A extends { calm: boolean } = WorldApi> {
  w = 1000; h = 750; tall = false;
  /** One pixel of the page, in units: lines stay thin on every screen. */
  px = 1;
  /** All of the paper that can be seen, in the same units. */
  all = { l: 0, t: 0, r: 1000, b: 750 };
  c!: Inks;
  constructor(readonly g: CanvasRenderingContext2D, readonly api: A) {}

  /** Draws round this point, turned, larger or fainter. */
  at(x: number, y: number, draw: () => void, { turn = 0, size = 1, alpha = 1 }: { turn?: number; size?: number; alpha?: number } = {}) {
    if (alpha <= 0.004 || size <= 0.004) return;
    const { g } = this; g.save(); g.translate(x, y); if (turn) g.rotate(turn); if (size !== 1) g.scale(size, size); if (alpha < 1) g.globalAlpha *= alpha; draw(); g.restore();
  }
  pen(colour: string, wide = 1, dash?: number[]) { const { g } = this; g.strokeStyle = colour; g.lineWidth = wide * this.px; g.lineCap = 'round'; g.lineJoin = 'round'; g.setLineDash(dash?.map((d) => d * this.px) ?? []); }
  /** A box round this point. */
  box(x: number, y: number, w: number, h: number, { fill = this.c.paper, line = this.c.line, wide = 1, r = 14, dash, lift }: Box = {}) {
    const { g } = this, R = Math.min(r, w / 2, h / 2);
    if (lift) { g.fillStyle = this.c.dark ? '#00000066' : '#26242014'; g.beginPath(); g.roundRect(x - w / 2, y - h / 2 + 2.5 * this.px, w, h, R); g.fill(); }
    g.beginPath(); g.roundRect(x - w / 2, y - h / 2, w, h, R);
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (line) { this.pen(line, wide, dash ? [5, 5] : undefined); g.stroke(); g.setLineDash([]); }
  }
  path(points: [number, number][], colour: string, wide = 1, { shut, fill, dash }: { shut?: boolean; fill?: string; dash?: number[] } = {}) {
    const { g } = this; g.beginPath(); points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); if (shut) g.closePath();
    if (fill) { g.fillStyle = fill; g.fill(); } if (wide) { this.pen(colour, wide, dash); g.stroke(); g.setLineDash([]); }
  }
  /** A path written as in SVG, in its own units round 0, 0. */
  drawn(d: string, { fill, line, wide = 1, size = 1 }: { fill?: string; line?: string; wide?: number; size?: number }) {
    const { g } = this, p = paths.get(d) ?? new Path2D(d); paths.set(d, p); g.save(); g.scale(size, size);
    if (fill) { g.fillStyle = fill; g.fill(p); } if (line) { this.pen(line, wide / size); g.stroke(p); } g.restore();
  }
  disc(x: number, y: number, r: number, fill?: string | null, line?: string, wide = 1) { const { g } = this; g.beginPath(); g.arc(x, y, Math.max(0, r), 0, 6.2832); if (fill) { g.fillStyle = fill; g.fill(); } if (line) { this.pen(line, wide); g.stroke(); } }

  private font = (n: number, t: Type) => `${t.weight ?? (t.sans ? 700 : 500)} ${n}px ${t.sans ? SANS : SERIF}`;
  /** How wide these words are when they are this size. */
  wide(text: string, size: number, t: Type = {}) { const k = this.font(100, t) + text, had = widths.get(k); if (had !== undefined) return (had * size) / 100; this.g.font = this.font(100, t); const w = this.g.measureText(text).width; if (fontsIn) widths.set(k, w); return (w * size) / 100; }
  /** The size and the lines these words have in a box: as large as fits, on more lines where that is larger. */
  fit(text: string, w: number, h: number, t: Type = {}): { lines: string[]; size: number } {
    const k = [text, Math.round(w), Math.round(h), t.most, t.lines, this.font(1, t)].join('|'), had = fits.get(k); if (had) return had;
    const most = t.most ?? 999, of = (lines: string[]) => Math.min(most, (w / Math.max(1, ...lines.map((l) => this.wide(l, 1, t)))), h / (lines.length * 1.16)), words = text.split(' ');
    let best = [text], size = of(best);
    // Broken where the lines come out as even as they can be.
    for (let n = 2; n <= Math.min(t.lines ?? 3, words.length); n++) { const lines = broken(words, n, (s) => this.wide(s, 1, t)), s = of(lines); if (s > size * 1.12) { best = lines; size = s; } }
    const out = { lines: best, size }; if (fontsIn) { if (fits.size > 900) fits.clear(); fits.set(k, out); } return out;
  }
  /** Words in the middle of a box round this point. */
  words(text: string, x: number, y: number, w: number, h: number, t: Type = {}) {
    if (!text) return; const { lines, size } = this.fit(text, w, h, t); this.write(lines, x, y, size, t);
  }
  /** Lines of words at one size, their middle here. */
  write(lines: string[], x: number, y: number, size: number, t: Type & { align?: CanvasTextAlign } = {}) {
    const { g } = this; g.font = this.font(size, t); g.fillStyle = t.colour ?? this.c.ink; g.textAlign = t.align ?? 'center'; g.textBaseline = 'alphabetic';
    // Small letters are what is centred, with a little of what stands over them.
    const low = size * (t.sans ? 0.33 : 0.31);
    lines.forEach((l, i) => {
      const Y = y + low + (i - (lines.length - 1) / 2) * size * 1.16; g.fillText(l, x, Y);
      if (t.struck) { const W = this.wide(l, size, t); this.path([[x - W / 2, Y - size * 0.24], [x + W / 2, Y - size * 0.24]], t.colour ?? this.c.ink, Math.max(1, (size * 0.045) / this.px)); }
    });
  }
  /** A card with a word on it: what is read and pressed in every game. */
  card(text: string, x: number, y: number, w: number, h: number, { how = 'plain', most = 64, lift = true, alpha = 1, turn = 0, size = 1, r = 16, p }: { how?: How; most?: number; lift?: boolean; alpha?: number; turn?: number; size?: number; r?: number; /** Its picture, once it has come. */ p?: Pic } = {}) {
    const { c } = this, [fill, line, ink, wide] = ({ plain: [c.paper, c.line, c.ink, 1], on: [c.wash, c.strong, c.ink, 2], right: [c.rightWash, c.rightLine, c.right, 2], wrong: [c.wrongWash, c.wrongLine, c.wrong, 1.5], faint: [c.paper, c.hair, c.muted, 1], solid: [c.solid, null, '#ffffff', 0] } as const)[how];
    this.at(x, y, () => {
      this.box(0, 0, w, h, { fill, line, wide, r, lift: lift && how !== 'faint' });
      if (p?.img) this.picture(p, 0, 0, w - 20, h - 16); else this.words(text, 0, 0, w - Math.min(44, w * 0.16), h * 0.8, { most, colour: ink, struck: how === 'wrong' });
      if (how === 'right') this.tick(w / 2 - 4, -h / 2 + 4, 17);
    }, { alpha, turn, size });
  }
  picture(p: Pic, x: number, y: number, w: number, h: number) { const i = p.img!, k = Math.min(w / i.width, h / i.height); this.g.drawImage(i, x - (i.width * k) / 2, y - (i.height * k) / 2, i.width * k, i.height * k); }
  /** A tick in a disc, for what is right. */
  tick(x: number, y: number, r: number) { this.disc(x, y, r, this.c.right, this.c.paper, 2); this.path([[x - r * 0.42, y + r * 0.02], [x - r * 0.1, y + r * 0.34], [x + r * 0.44, y - r * 0.32]], this.c.paper, (r * 0.2) / this.px); }
  /** Whoever moves in a game: a counter, as from a board game. Its foot stands here, and it is about `s` high. lean: into its way. */
  counter(x: number, y: number, s: number, { fill = this.c.strong, line = null as string | null, lean = 0, squash = 0, face = 0 } = {}) {
    const { g } = this; this.at(x, y, () => {
      g.scale(s * (1 + squash * 0.5), s * (1 - squash)); g.beginPath(); g.moveTo(-0.27, 0); g.bezierCurveTo(-0.33, 0, -0.33, -0.07, -0.29, -0.11); g.bezierCurveTo(-0.17, -0.24, -0.13, -0.36, -0.12, -0.52); g.lineTo(0.12, -0.52); g.bezierCurveTo(0.13, -0.36, 0.17, -0.24, 0.29, -0.11); g.bezierCurveTo(0.33, -0.07, 0.33, 0, 0.27, 0); g.closePath();
      g.fillStyle = fill; g.fill(); if (line) { this.pen(line, 1.5 / s); g.stroke(); }
      g.beginPath(); g.arc(face * 0.02, -0.76, 0.235, 0, 6.2832); g.fill(); if (line) g.stroke();
      if (!line) { g.fillStyle = this.c.paper; g.fillRect(-0.13, -0.5, 0.26, 0.035); }
    }, { turn: lean });
  }
  /** Short strokes going out from a point: something burst, or was right. k: 0 to 1. */
  burst(x: number, y: number, r: number, k: number, colour = this.c.strong, n = 12) {
    if (k <= 0 || k >= 1) return; const a = ease(k), out = r * (0.75 + 0.75 * a), long = r * 0.34 * (1 - a);
    this.at(0, 0, () => { for (let i = 0; i < n; i++) { const t = (i / n) * 6.2832 + 0.2, C = Math.cos(t), S = Math.sin(t); this.path([[x + C * out, y + S * out], [x + C * (out + long), y + S * (out + long)]], colour, 2.5); } }, { alpha: 1 - a * a });
  }
  /** A cloud: flat, in the palest grey. */
  cloud(x: number, y: number, s: number, fill = this.c.soft) { this.at(x, y, () => { const { g } = this; g.fillStyle = fill; g.beginPath(); g.roundRect(-1.1, -0.3, 2.2, 0.6, 0.3); g.arc(-0.3, -0.28, 0.42, 0, 6.2832); g.moveTo(0.8, -0.3); g.arc(0.4, -0.3, 0.3, 0, 6.2832); g.fill(); }, { size: s }); }
}
export type How = 'plain' | 'on' | 'right' | 'wrong' | 'faint' | 'solid';
const paths = new Map<string, Path2D>(), widths = new Map<string, number>(), fits = new Map<string, { lines: string[]; size: number }>();
function broken(words: string[], n: number, wide: (s: string) => number): string[] {
  if (n < 2 || words.length < 2) return [words.join(' ')];
  let best: string[] = [], least = Infinity;
  for (let i = 1; i <= words.length - n + 1; i++) { const out = [words.slice(0, i).join(' '), ...broken(words.slice(i), n - 1, wide)], w = Math.max(...out.map(wide)); if (w < least) { least = w; best = out; } }
  return best;
}
let fontsIn = false;
/** The lesson's typefaces, before anything is measured with them. */
export const fonts = () => Promise.all(['500 40px Fraunces', '600 40px Fraunces', '700 40px Karla', '800 40px Karla'].map((f) => document.fonts?.load(f).catch(() => null))).then(() => { fontsIn = true; });

/** A picture of the game's own, once it has come (WorldApi, picture). */
export type Pic = { img: HTMLImageElement | null };
export function picsOf(api: { picture: (src: string) => Promise<string> }) {
  const all = new Map<string, Pic>();
  return (src?: string): Pic | undefined => {
    if (!src) return undefined; const had = all.get(src); if (had) return had; const p: Pic = { img: null }; all.set(src, p);
    void api.picture(src).then((url) => { if (!url) return; const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => { p.img = i; }; i.src = url; }).catch(() => {}); return p;
  };
}
