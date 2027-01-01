import { T } from './motion';

// How something moves once a finger lets go of it, and how it holds back where there is nothing more. Only numbers, tested on
// their own (test/spring.test.mjs); touch.ts plays them.
//
// Let go, it goes on at the speed the finger had and comes to rest where it belongs, without ever going past it: a critically
// damped spring. From rest it takes as long as a pane does (--t-pane), and a quick finger makes it quicker.

const NEAR = 0.01, LEAVING = 0.08; // how near is there; what leaves the screen doesn't brake at its edge
const STIFF = 6.64 / T.pane; // so that from rest it is NEAR after a pane's time: (1 + 6.64) e^-6.64 = .01
const FAST = 6, AWAY = 0.3; // px a millisecond: no finger is faster, and one going the other way turns gently

export type Spring = { /** How long it takes. */ ms: number; /** How far along it is at `t`, from 0 to 1. */ at: (t: number) => number };
/** `far` px to go, at first at `speed` px a millisecond (more than 0 is towards the end). `leaves`: it goes off the screen. */
export function spring(far: number, speed: number, leaves = false): Spring {
  const near = leaves ? LEAVING : NEAR, x = far / (1 - near), v = x > 0 ? Math.max(-AWAY, Math.min(FAST, speed)) / x : 0;
  const w = STIFF + Math.max(0, v), b = STIFF + Math.max(0, -v), left = (t: number) => (1 + b * t) * Math.exp(-w * t);
  let ms = 1;
  while (left(ms) > near && ms < T.pane * 1.4) ms++;
  return { ms, at: (t) => (t >= ms ? 1 : (1 - left(t)) / (1 - near)) };
}

const QUIET = T.pane * 1.4; // let go without speed, or by a button
/** The same over a longer way (days, months): a quick finger's own speed fades until it is there, in `longest` ms at most. */
export function coast(far: number, speed: number, longest: number): Spring {
  const v = far > 0 ? Math.max(-AWAY, Math.min(FAST, speed)) / far : 0, ends = -Math.log(NEAR);
  const most = QUIET + (Math.max(QUIET, longest) - QUIET) * Math.max(0, Math.min(1, speed));
  let w = v;
  // At its own speed it would take too long: as little quicker as gets it there in time.
  if (ends / Math.max(v, 1e-9) > most) for (let low = Math.max(0, v), high = 1, i = 0; i < 30; i++) { w = (low + high) / 2; if ((1 + (w - v) * most) * Math.exp(-w * most) > NEAR) low = w; else high = w; }
  const b = w - v, left = (t: number) => (1 + b * t) * Math.exp(-w * t), ms = Math.max(1, Math.ceil(Math.min(most, ends / Math.max(v, 1e-9))));
  return { ms, at: (t) => (t >= ms ? 1 : (1 - left(t)) / (1 - NEAR)) };
}

type Numbers = Record<string, string | number | null | undefined>;
const PART = /(-?(?:\d*\.)?\d+(?:e[-+]?\d+)?)([a-z%]*)/gi;
const numbers = (s: string) => [...s.matchAll(PART)].map((m) => ({ n: Number(m[1]), unit: m[2] }));
/** `to` and `from` say the same in the same order (“0 12px”, “0 0”): what is between them at `p`. */
export function between(from: string, to: string, p: number): string {
  const a = numbers(from);
  let i = 0;
  return to.replace(PART, (_, n: string, unit: string) => { const was = a[i++] ?? { n: 0, unit: '' }; return `${+(was.n + (Number(n) - was.n) * p).toFixed(4)}${unit || was.unit}`; });
}
/** How far it goes, sideways and down, in px: from its `translate`. */
export function wayOf(from: unknown, to: unknown): { x: number; y: number } {
  const [a, b] = [from, to].map((s) => numbers(String(s ?? '')));
  return { x: (b[0]?.n ?? 0) - (a[0]?.n ?? 0), y: (b[1]?.n ?? 0) - (a[1]?.n ?? 0) };
}
/** The pictures of it on its way, close enough together that the browser has only straight lines to draw between them. */
export function frames(from: Numbers, to: Numbers, s: Spring): Record<string, string>[] {
  const n = Math.max(2, Math.ceil(s.ms / 10));
  return Array.from({ length: n + 1 }, (_, i) => Object.fromEntries(Object.keys(to).map((k) => [k, between(String(from[k]), String(to[k]), s.at((s.ms * i) / n))])));
}

const GIVES = 0.4;
/** The most it gives, for something this large. */
const most = (size: number) => Math.min(size / 6, 80);
/** What a finger went; or, where there is nothing that way, less and less of it, and never more than a sixth of its size. */
export const held = (d: number, open: boolean, size: number) => (open ? d : Math.sign(d) * most(size) * (1 - 1 / (1 + (GIVES * Math.abs(d)) / most(size))));
/** The other way round: how far a finger has gone for what it holds to be at `d`. */
export const reach = (d: number, open: boolean, size: number) => { const m = most(size), h = Math.min(Math.abs(d), m * 0.95); return open ? d : (Math.sign(d) * m * h) / (m - h) / GIVES; };
/** Two fingers past the smallest or the largest: the size it has, and how much more it gives, a tenth at most. */
export function stretch(wanted: number, least: number, largest: number): { size: number; more: number } {
  const size = Math.max(least, Math.min(largest, wanted)), over = Math.abs(Math.log(wanted / size));
  return { size, more: 1 + (Math.sign(wanted - size) * 0.1 * over) / (over + 0.4) };
}
/** A press: a hair smaller, whatever its size, so a small button goes in as far as a wide row. Seen only by who looks for it. */
export const pressedSize = (wide: number, high: number) => Math.max(0.985, 1 - 2 / Math.max(wide, high, 1));
