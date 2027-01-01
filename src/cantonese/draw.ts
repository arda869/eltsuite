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

/** Faint lines where a high, a middle and a low tone lie. */
export function stave(c: CanvasRenderingContext2D, colours: Colours, width: number, top: number, height: number) {
  c.strokeStyle = colours.line; c.lineWidth = 1; c.setLineDash([1, 5]); c.lineCap = 'round';
  for (const v of [4.7, 0.7, -5]) { const y = Math.round(yOf(v, top, height)) + 0.5; c.beginPath(); c.moveTo(0, y); c.lineTo(width, y); c.stroke(); }
  c.setLineDash([]);
}

/** The melody as runs of points, a run for each stretch with a pitch. Gaps too short to hear are joined. */
function runs(sound: Pick<Sound, 'curve'>, cols: Column[], top: number, height: number) {
  const out: [number, number][][] = [];
  if (!cols.length) return out;
  const a = Math.max(0, Math.ceil(cols[0].from / HOP)), b = Math.min(sound.curve.length - 1, Math.floor(cols.at(-1)!.to / HOP));
  let run: [number, number][] = [], gap = 0;
  for (let f = a; f <= b; f++) {
    const v = sound.curve[f];
    if (v === null) { if (++gap > 3 && run.length) { out.push(run); run = []; } continue; }
    gap = 0; run.push([xOf(cols, f * HOP), yOf(v, top, height)]);
  }
  if (run.length) out.push(run);
  return out.filter((r) => r.length > 2);
}
function trace(c: CanvasRenderingContext2D, pts: [number, number][]) {
  c.beginPath(); c.moveTo(...pts[0]);
  for (let i = 1; i < pts.length - 1; i++) c.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
  c.lineTo(...pts.at(-1)!);
}
/** The voice's melody: a soft wide ribbon, lighter where it is high. upTo: how far across it is lit. */
export function ribbon(c: CanvasRenderingContext2D, colours: Colours, sound: Sound, cols: Column[], { top, height, wide = 15, pale = 0.2, full = 1, upTo = Infinity, after = -Infinity }: { top: number; height: number; wide?: number; pale?: number; full?: number; upTo?: number; after?: number }) {
  const all = runs(sound, cols, top, height), g = c.createLinearGradient(0, yOf(5.5, top, height), 0, yOf(-6, top, height));
  g.addColorStop(0, colours.high); g.addColorStop(1, colours.low);
  c.save(); c.strokeStyle = g; c.lineWidth = wide; c.lineCap = c.lineJoin = 'round';
  const all0 = () => all.forEach((r) => { trace(c, r); c.stroke(); });
  // One layer for the whole ribbon: where runs meet, a see-through colour would show twice.
  c.globalAlpha = pale; all0();
  if (upTo > -Infinity) { c.save(); c.beginPath(); c.rect(Math.max(-50, after), top - 40, Math.min(5000, upTo) - Math.max(-50, after), height + 80); c.clip(); c.globalAlpha = full; all0(); c.restore(); }
  c.restore();
}
/** The owner's melody: a crisp line, with a little paper round it so that it is clear over the ribbon. */
export function line(c: CanvasRenderingContext2D, colours: Colours, sound: Pick<Sound, 'curve'>, cols: Column[], { top, height, lit = 1 }: { top: number; height: number; lit?: number }) {
  const all = runs(sound, cols, top, height);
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
