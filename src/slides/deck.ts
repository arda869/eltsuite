// A lesson as slides: what is on each one, in inches, before anything is written to a file. The PowerPoint
// file (pptx.ts) and the preview in the window (SlideView.tsx) are both made from this, so they are the same.
import type { Face } from './metrics';
import { contrastWithWhite, type LessonStyle } from '../lib/lessonStyle';
import { lookOf, type CardLook } from './look';

export const SLIDE = { w: 13.333, h: 7.5 } as const;
/** Nothing on a slide is smaller than this, in points: it has to be read from the back of a classroom. */
export const LEAST = 18;
/** The task card on a slide: what is round it is the lesson's page. */
export const CARD = { x: 0.28, y: 0.27, w: SLIDE.w - 0.56, h: SLIDE.h - 0.55 } as const;
/** Text learners read is at least this. */
export const BODY = 20;

/** Some text with one look. */
export type TR = {
  t: string; face: Face; size: number; color: string;
  bold?: boolean; italic?: boolean; u?: boolean; uc?: string; strike?: boolean; hl?: string; sup?: boolean; link?: string;
  /** Room between the letters, in points: small labels in capitals. */
  track?: number;
  /** A new line inside the paragraph, before this text. */
  br?: boolean;
  /** Drawn over or under these letters: a stress mark, the way the voice moves, or a grammar label. */
  mark?: { k: 'dot' | 'ring' | 'square' | 'tone' | 'label'; text?: string; at: 'above' | 'below'; color: string } | Frame;
};
/** Drawn round these letters: a gap to fill, a chosen word, a number's disc. High is how much of the letter size. */
export type Frame = { k: 'frame'; name: string; high: number; radius: number; fill?: string; line?: string; lw?: number; dash?: boolean };
/** lead: from one line to the next, in points. hang: the first line starts at the left, the others here, in inches. */
/** over and under: room above and below every line for the marks over its letters, in points (textEls draws them there). */
export type Para = { runs: TR[]; lead: number; before?: number; align?: 'left' | 'center' | 'right'; hang?: number; over?: number; under?: number };
type Box = { x: number; y: number; w: number; h: number };
/** top: only its upper corners are round. */
/** path: lines joined up (paths), each point as a part of the box, from 0 to 1. */
export type Shape = 'rect' | 'round' | 'top' | 'ellipse' | 'triangle' | 'bubble' | 'arrow' | 'down' | 'star' | 'path';
type Look = { fill?: string; /** The colour it changes to, from top to bottom. */ fade?: string; line?: string; lw?: number; dash?: boolean; /** Corners, in inches. */ radius?: number; /** The soft shadow of a card. */ shadow?: boolean };
export type Cell = { r: number; c: number; rs: number; cs: number; paras: Para[]; fill?: string; align?: 'left' | 'center' | 'right'; valign?: 'top' | 'middle' | 'bottom'; /** Its words start at the very left. */ flush?: boolean; lines: [top: string, right: string, bottom: string, left: string]; /** How thick each line is, in points: 1 where it doesn't say. */ lw?: [number, number, number, number] };
export type El =
  | (Box & Look & { k: 'text'; name: string; paras: Para[]; valign?: 'top' | 'middle' | 'bottom'; shape?: Shape; pad?: [top: number, right: number, bottom: number, left: number] })
  | (Box & Look & { k: 'shape'; name: string; shape: Shape; /** Clear, from 0 to 100: from top to bottom, when it changes. */ clear?: number | [number, number]; turn?: number; paths?: [number, number][][] })
  | { k: 'line'; name: string; x1: number; y1: number; x2: number; y2: number; color: string; lw: number; dash?: boolean; dots?: boolean; arrow?: 'end' | 'both' }
  | (Box & { k: 'table'; name: string; cols: number[]; rows: number[]; cells: Cell[]; pad: [number, number] })
  | (Box & { k: 'pic'; name: string; data: string; alt: string; link?: string; radius?: number; /** Only its upper corners are round. */ top?: boolean; /** Cut off at each side, as a part of the picture. */ crop?: [left: number, top: number, right: number, bottom: number] })
  | (Box & { k: 'media'; name: string; data: string; ext: string; video: boolean; cover: string; alt: string });

export type SlideKind = 'title' | 'section' | 'task' | 'answers' | 'credits';
export type Slide = { kind: SlideKind; /** What it is, for the preview and people who can't see it. */ name: string; back: string; els: El[]; notes: string[]; task?: string; number?: boolean };
/** left: what isn't on the slides, and why. also: what to print or bring as well. */
export type Deck = { title: string; slides: Slide[]; left: LeftOut[]; theme: Theme };
export type LeftOut = { task: string; what: string; why: 'live' | 'link' | 'print' | 'cards' };

export type Theme = {
  style: LessonStyle;
  /** The task card itself (look.ts). */
  look: CardLook;
  /** Dense: how much of the room between things, and of a line, is left. */
  space: number; lines: number;
  /** Labels, numbers and instructions, dark enough on the card and on its own tint. */
  accent: string;
  /** The class colour as it is, for shapes; and dark enough for white words on it. */
  bright: string; strong: string;
  tint: string; tint2: string;
  back: string; card: string; ink: string; soft: string; hair: string; line: string; surface: string; pen: string;
  /** What learners read, labels, headings, and what a learner writes (a wide hand is written a little smaller). */
  read: Face; label: Face; heading: Face; hand: Face; handSize: number;
  /** Corners of a box in the text, in the lesson's pixels. */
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

/** embed: the file carries the lesson's own fonts. Without them it names the nearest ones PowerPoint has. */
export function themeOf(look: CardLook, style: LessonStyle, { embed = false, dense = false }: { embed?: boolean; dense?: boolean } = {}): Theme {
  const exam = style === 'exam', face = (own: Face, near: Face): Face => (embed ? own : near);
  const read = exam ? 'arial' : style === 'young' ? face('playpen', 'arial') : face('fraunces', 'georgia'), label = exam ? 'arial' : face('karla', 'arial');
  return {
    style, look, space: dense ? look.dense.space : 1, lines: dense ? look.dense.line : 1,
    accent: readable(look.label, look.tint, 4.6), bright: look.accent, strong: look.strong, tint: look.tint, tint2: look.tint2,
    back: look.page, card: look.card, ink: look.text.color, soft: readable(look.muted, look.page, 4.6), hair: look.hair, line: look.hairStrong, surface: look.surface, pen: look.pen,
    read, label, heading: look.title.face === 'label' ? label : read, hand: face('kalam', 'segoe'), handSize: embed ? 1 : 0.88,
    radius: exam ? 0 : style === 'young' ? 16 : 12,
  };
}
export const themeFor = (accent: string, style: LessonStyle, o?: Parameters<typeof themeOf>[2]) => themeOf(lookOf(accent, style), style, o);
/** One of the lesson's pixels, in inches, beside text of this size. */
export const px = (th: Theme, size: number) => size / th.look.text.size / 72;

/** Whether two elements look the same: a slide whose answers change nothing needs no answer slide. */
export const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
