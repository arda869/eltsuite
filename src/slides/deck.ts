// A lesson as slides: what is on each one, in inches, before anything is written to a file. The PowerPoint
// file (pptx.ts) and the preview in the window (SlideView.tsx) are both made from this, so they are the same.
import type { Face } from './metrics';
import { contrastWithWhite, strongAccent, type LessonStyle } from '../lib/lessonStyle';

export const SLIDE = { w: 13.333, h: 7.5 } as const;
/** Nothing on a slide is smaller than this, in points: it has to be read from the back of a classroom. */
export const LEAST = 18;
/** Text learners read is at least this. */
export const BODY = 20;

/** Some text with one look. */
export type TR = {
  t: string; face: Face; size: number; color: string;
  bold?: boolean; italic?: boolean; u?: boolean; uc?: string; strike?: boolean; hl?: string; sup?: boolean; link?: string;
  /** A new line inside the paragraph, before this text. */
  br?: boolean;
  /** Drawn over or under these letters: a stress mark, or a grammar label. */
  mark?: { k: 'dot' | 'ring' | 'label'; text?: string; at: 'above' | 'below'; color: string };
};
/** lead: from one line to the next, in points. hang: the first line starts at the left, the others here, in inches. */
/** over and under: room above and below every line for the marks over its letters, in points (textEls draws them there). */
export type Para = { runs: TR[]; lead: number; before?: number; align?: 'left' | 'center' | 'right'; hang?: number; over?: number; under?: number };
type Box = { x: number; y: number; w: number; h: number };
export type Shape = 'rect' | 'round' | 'ellipse' | 'triangle' | 'bubble' | 'arrow' | 'down';
type Look = { fill?: string; line?: string; lw?: number; dash?: boolean; /** Corners, in inches. */ radius?: number };
export type Cell = { r: number; c: number; rs: number; cs: number; paras: Para[]; fill?: string; align?: 'left' | 'center' | 'right'; valign?: 'top' | 'middle' | 'bottom'; lines: [top: string, right: string, bottom: string, left: string] };
export type El =
  | (Box & Look & { k: 'text'; name: string; paras: Para[]; valign?: 'top' | 'middle' | 'bottom'; shape?: Shape; pad?: [top: number, right: number, bottom: number, left: number] })
  | (Box & Look & { k: 'shape'; name: string; shape: Shape; /** Clear, from 0 to 100. */ clear?: number; turn?: number })
  | { k: 'line'; name: string; x1: number; y1: number; x2: number; y2: number; color: string; lw: number; dash?: boolean; arrow?: 'end' | 'both' }
  | (Box & { k: 'table'; name: string; cols: number[]; rows: number[]; cells: Cell[]; pad: [number, number] })
  | (Box & { k: 'pic'; name: string; data: string; alt: string; link?: string })
  | (Box & { k: 'media'; name: string; data: string; ext: string; video: boolean; cover: string; alt: string });

export type SlideKind = 'title' | 'section' | 'task' | 'answers';
export type Slide = { kind: SlideKind; /** What it is, for the preview and people who can't see it. */ name: string; back: string; els: El[]; notes: string[]; task?: string; number?: boolean };
/** left: what isn't on the slides, and why. also: what to print or bring as well. */
export type Deck = { title: string; slides: Slide[]; left: LeftOut[]; theme: Theme };
export type LeftOut = { task: string; what: string; why: 'live' | 'link' | 'print' };

export type Theme = {
  style: LessonStyle;
  /** The class colour, dark enough for words on the paper and on its own tint. */
  accent: string;
  /** The class colour as it is, for shapes with nothing written on them. */
  bright: string;
  tint: string; tint2: string;
  back: string; card: string; ink: string; soft: string; hair: string; line: string;
  /** What learners read, and labels, numbers and instructions. */
  read: Face; label: Face; heading: Face;
  radius: number;
};

const rgb = (hex: string) => { const n = parseInt(hex.replace('#', ''), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
/** Some of one colour in another: how much of the second, from 0 to 1. */
export const mix = (a: string, b: string, much: number) => { const x = rgb(a), y = rgb(b); return '#' + x.map((v, i) => Math.round(v * (1 - much) + y[i] * much).toString(16).padStart(2, '0')).join(''); };
export const contrast = (a: string, b: string) => { const x = 1.05 / contrastWithWhite(a), y = 1.05 / contrastWithWhite(b); return Math.max(x, y) / Math.min(x, y); };
/** The same colour, darker until it can be read on another. */
export function readable(color: string, on: string, least = 4.5): string {
  let out = color;
  for (let k = 0; k < 50 && contrast(out, on) < least; k++) out = mix(out, '#000000', 0.05);
  return out;
}

export function themeOf(accentHex: string, style: LessonStyle): Theme {
  const bright = /^#[0-9a-f]{6}$/i.test(accentHex) ? accentHex : '#d98f63';
  const back = style === 'exam' ? '#ffffff' : style === 'young' ? mix(bright, '#ffffff', 0.9) : '#fbf9f5';
  const tint = mix(bright, '#ffffff', style === 'young' ? 0.78 : 0.86);
  return {
    style, bright, back, tint, tint2: mix(bright, '#ffffff', 0.7), accent: readable(strongAccent(bright), tint, 4.6),
    card: '#ffffff', ink: '#262420', soft: '#5f5a54', hair: '#d6d3cd', line: '#a9a49d',
    read: style === 'young' ? 'calibri' : 'georgia', label: style === 'exam' ? 'arial' : 'calibri', heading: style === 'exam' ? 'arial' : style === 'young' ? 'calibri' : 'georgia',
    radius: style === 'exam' ? 0 : style === 'young' ? 0.22 : 0.1,
  };
}

/** Whether two elements look the same: a slide whose answers change nothing needs no answer slide. */
export const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
