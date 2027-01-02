import { HOP } from './pitch';
import type { Sound } from './sound';

// Drawing the melody and the sound of a phrase on a canvas. Plain functions: the pictures (SoundPicture, TimingPicture) say
// where each syllable stands, and call these at every frame while something plays.

/** One syllable's place: where it stands across, and which part of the sound is in it. */
export type Column = { left: number; width: number; from: number; to: number };
export type Colours = { high: string; low: string; ink: string; paper: string; line: string; words: string; wave: string };
export const HIGH = 6.6, LOW = -7.8;
export const yOf = (v: number, top: number, height: number) => top + ((HIGH - Math.max(LOW, Math.min(HIGH, v))) / (HIGH - LOW)) * height;

export function coloursOf(el: Element): Colours {
  const s = getComputedStyle(el), v = (n: string) => s.getPropertyValue(n).trim();
  return { high: v('--cy-high'), low: v('--cy-low'), ink: v('--ink'), paper: v('--paper'), line: v('--cy-stave'), words: v('--muted'), wave: v('--cy-wave') };
}
/** Room at both sides of a canvas, for the round ends of the ribbon. */
export const SIDE = 10;
/** A canvas at the sharpness of the screen, cleared. */
export function open(canvas: HTMLCanvasElement, inner: number, height: number) {
  const width = inner + SIDE * 2;
  const k = Math.min(3, window.devicePixelRatio || 1), w = Math.round(width * k), h = Math.round(height * k), c = canvas.getContext('2d')!;
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, width, height); c.translate(SIDE, 0);
  return c;
}
export const xOf = (cols: Column[], t: number) => { const c = cols.find((k) => t < k.to) ?? cols.at(-1)!; return c.left + Math.max(0, Math.min(1, (t - c.from) / (c.to - c.from))) * c.width; };

/** What is drawn from `a` to `b` goes pale. */
export function fadeOut(c: CanvasRenderingContext2D, a: number, b: number, height: number) { c.save(); c.globalCompositeOperation = 'destination-out'; c.globalAlpha = 0.72; c.fillRect(a, 0, b - a, height); c.restore(); }

/** Faint lines where a high, a middle and a low tone lie. */
export function stave(c: CanvasRenderingContext2D, colours: Colours, width: number, top: number, height: number) {
  c.strokeStyle = colours.line; c.lineWidth = 1; c.setLineDash([1, 5]); c.lineCap = 'round';
  for (const v of [4.7, 0.7, -5]) { const y = Math.round(yOf(v, top, height)) + 0.5; c.beginPath(); c.moveTo(0, y); c.lineTo(width, y); c.stroke(); }
  c.setLineDash([]);
}

/** The same inside the syllable's own piece of line, which leaves `pad` free at both sides. */
export const inside = (cols: Column[], t: number, pad: number) => { const c = cols.find((k) => t < k.to) ?? cols.at(-1)!, p = Math.min(pad, c.width * 0.25); return c.left + p + Math.max(0, Math.min(1, (t - c.from) / (c.to - c.from))) * (c.width - p * 2); };
/** The melody as strokes of points, one for each syllable and for each stretch with a pitch in it. A voice slides from one tone to
 *  the next: that isn't the tone, and drawn it looks like one, so it is left out. Gaps too short to hear are joined.
 *  joined: one line through all of it, for a recording whose syllables aren't known yet. */
export function strokes(sound: Pick<Sound, 'curve'>, cols: Column[], top: number, height: number, { pad = 0, joined = false } = {}) {
  const out: [number, number][][] = [], { curve } = sound, parts = joined && cols.length ? [[cols[0].from, cols.at(-1)!.to]] : cols.map((c) => [c.from, c.to]);
  parts.forEach(([from, to], k) => {
    let a = Math.max(0, Math.round(from / HOP)), b = Math.min(curve.length - 1, Math.round(to / HOP) - (joined ? 0 : 1)), run: [number, number][] = [], gap = 0;
    const has = (f: number) => curve[f] !== null && curve[f] !== undefined;
    if (!joined && b - a > 9) { if (a > 0 && has(a - 1) && has(a)) a += 3; if (has(b) && has(b + 1)) b -= 2; }
    for (let f = a; f <= b; f++) {
      const v = curve[f];
      if (v === null) { if (++gap > 3 && run.length) { out.push(run); run = []; } continue; }
      // Nobody knows yet where its syllables are, but a jump is the way from one to the next, not a part of either.
      if (Number.isNaN(v)) { if (run.length) out.push(run); run = []; continue; }
      gap = 0; run.push([joined ? xOf(cols, f * HOP) : inside([cols[k]], f * HOP, pad), yOf(v, top, height)]);
    }
    if (run.length) out.push(run);
  });
  return out.filter((r) => r.length > 2);
}
/** Faster than this, in semitones a second, a voice is on its way to another tone. */
const SLIDE = 38;
/** What the microphone heard so far as a melody: at the places `along` gives, joined where the voice runs on,
 *  and broken (NaN) where it is on its way to another tone. */
export function liveCurve(points: { t: number; hz: number; loud: number }[], n: number, along: (t: number) => number, height: (hz: number) => number | null) {
  const curve: (number | null)[] = new Array(n).fill(null), loud = new Float32Array(n), top = Math.max(-34, ...points.map((p) => p.loud));
  const at = points.map((p) => (p.hz ? height(p.hz) : null)), speed = points.map((p, k) => { const a = at[k - 1], b = at[k]; return a === null || a === undefined || b === null ? 0 : (b - a) / Math.max(0.02, p.t - points[k - 1].t); }), fast = (k: number) => Math.abs(speed[k] ?? 0) > SLIDE;
  // The listening smears a jump over two or three moments: what goes on the same way beside it belongs to it.
  const slide = (k: number) => fast(k) || (Math.abs(speed[k]) > SLIDE / 2 && [k - 1, k + 1].some((j) => fast(j) && Math.sign(speed[j]) === Math.sign(speed[k])));
  points.forEach((p, k) => {
    const last = points[k - 1], f = Math.min(n - 1, Math.round(along(p.t) / HOP)), g0 = last ? Math.round(along(last.t) / HOP) : f, a = at[k - 1] ?? null, b = at[k], joined = a !== null && b !== null && Math.abs(a - b) < 2.5 && f - g0 < 14;
    for (let g = Math.max(0, g0 + 1); g <= f; g++) { curve[g] = b === null ? null : slide(k) ? NaN : joined ? a + ((b - a) * (g - g0)) / Math.max(1, f - g0) : b; loud[g] = 10 ** ((p.loud - top) / 28); }
  });
  return { curve, loud };
}
/** While recording, a second always takes the same room: a little less than in the voice's own, because a learner takes longer.
 *  Once the line is at the end it moves along. gone: how long it has been. long: how much time there is room for. */
export const PACE = 0.62;
export const liveAt = (t: number, gone: number, long: number) => t * PACE - Math.max(0, gone * PACE - long);
function trace(c: CanvasRenderingContext2D, pts: [number, number][]) {
  c.beginPath(); c.moveTo(...pts[0]);
  for (let i = 1; i < pts.length - 1; i++) c.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
  c.lineTo(...pts.at(-1)!);
}
/** The voice's melody: a soft wide ribbon, lighter where it is high. upTo: how far across it is lit. */
export function ribbon(c: CanvasRenderingContext2D, colours: Colours, sound: Sound, cols: Column[], { top, height, wide = 15, pale = 0.2, full = 1, upTo = Infinity, pad = wide / 2 + 1 }: { top: number; height: number; wide?: number; pale?: number; full?: number; upTo?: number; pad?: number }) {
  const all = strokes(sound, cols, top, height, { pad }), g = c.createLinearGradient(0, yOf(5.5, top, height), 0, yOf(-6, top, height));
  g.addColorStop(0, colours.high); g.addColorStop(1, colours.low);
  c.save(); c.strokeStyle = g; c.lineWidth = wide; c.lineCap = c.lineJoin = 'round';
  const all0 = () => all.forEach((r) => { trace(c, r); c.stroke(); });
  // One layer for the whole ribbon: where runs meet, a see-through colour would show twice.
  c.globalAlpha = pale; all0();
  if (upTo > -Infinity) { c.save(); c.beginPath(); c.rect(-50, top - 40, Math.min(5000, upTo) + 50, height + 80); c.clip(); c.globalAlpha = full; all0(); c.restore(); }
  c.restore();
}
/** The owner's melody: a crisp line, with a little paper round it so that it is clear over the ribbon. */
export function line(c: CanvasRenderingContext2D, colours: Colours, sound: Pick<Sound, 'curve'>, cols: Column[], { top, height, lit = 1, pad = 0, joined = false }: { top: number; height: number; lit?: number; pad?: number; joined?: boolean }) {
  const all = strokes(sound, cols, top, height, { pad, joined });
  c.save(); c.lineCap = c.lineJoin = 'round'; c.globalAlpha = lit;
  c.strokeStyle = colours.paper; c.lineWidth = 7; all.forEach((r) => { trace(c, r); c.stroke(); });
  c.strokeStyle = colours.ink; c.lineWidth = 3; all.forEach((r) => { trace(c, r); c.stroke(); });
  c.restore();
}
/** Loudness as rounded bars. way: 0 both sides of the middle, -1 up from it, 1 down from it. */
export function wave(c: CanvasRenderingContext2D, colour: string, loud: Float32Array, cols: Column[], { middle, height, way = 0, pale = 0.28, upTo = Infinity, after = -Infinity }: { middle: number; height: number; way?: -1 | 0 | 1; pale?: number; upTo?: number; after?: number }) {
  c.save(); c.fillStyle = colour;
  for (const k of cols) {
    const n = Math.max(1, Math.floor(k.width / 5)), step = k.width / n;
    for (let i = 0; i < n; i++) {
      const a = Math.floor((k.from + ((k.to - k.from) * i) / n) / HOP), b = Math.max(a + 1, Math.floor((k.from + ((k.to - k.from) * (i + 1)) / n) / HOP));
      let v = 0; for (let f = a; f < b && f < loud.length; f++) v = Math.max(v, loud[f]);
      const h = Math.max(2.5, v * height), x = k.left + i * step + (step - 3) / 2;
      c.globalAlpha = x + 1.5 <= upTo && x + 1.5 >= after ? 1 : pale;
      c.beginPath(); c.roundRect(x, way === 0 ? middle - h / 2 : way < 0 ? middle - 1.5 - h / 2 : middle + 1.5, 3, way === 0 ? h : h / 2, 1.5); c.fill();
    }
  }
  c.restore();
}
