import type { Align } from './blocks';

// What a saved change to a PDF's own words looks like. One record per block of text or picture,
// kept in the file's shared data. `g` names letters by their number on the page, which stay the same
// for as long as the original file does (`base` goes up when “Remove for good” replaces it).
export type Range = [number, number]; // from, up to (not including)
export type EditRun = { t: string; s: number; r?: number; u?: boolean; b?: boolean; i?: boolean; z?: number; c?: string; f?: string };
//   t the words · s the letter they look like · r raised by · u underlined · b, i, z, c, f: changed bold, italic, size, colour, font
export type TextEdit = {
  k: 'text'; id: string; page: number; base: number; at?: number; by?: string;
  g: Range[]; keep?: Range[]; // letters of the block; those left where they are
  runs: EditRun[]; from: number; to: number; // [] when deleted; the characters laid out again
  al: Align; lead: number; ind: number; ang: number;
  u: number; v: number; w: number; // left edge, first new line, width, along and across the text
  fit?: number; // “Make it fit”: a share of the size
  gap?: boolean; // made by replaceWithGap
};
export type PictureEdit = { k: 'picture'; id: string; page: number; base: number; at?: number; by?: string; n: number; del?: boolean; m?: [number, number, number, number]; src?: string }; // m: left, bottom, right, top in points
export type PdfEdit = TextEdit | PictureEdit;

export type ViewBox = { x: number; y: number; w: number; h: number; turn: number }; // shares of the page as shown, turned round its top left
export type BlockStyle = { font: string; label: string; key: string; kind: 'serif' | 'sans' | 'mono' | 'hand'; size: number; color: string; bold: boolean; italic: boolean };
// u: their left edge, in points · view: the words themselves · room: how wide the paragraph may run, as a share of the page as shown
export type Block = {
  id: string; page: number; g: Range[]; text: string; runs: EditRun[]; styles: Record<number, BlockStyle>;
  align: Align; track: number; lead: number; size: number; indent: number; lines: number; width: number;
  u: number; view: ViewBox; room: number; locked: '' | 'unreadable' | 'vertical' | 'rtl' | 'script';
  marker?: string; markerView?: ViewBox; edit?: TextEdit; clash?: Clash;
};
export type Clash = 'text' | 'picture' | 'line' | 'box' | 'page' | null;
export type PagePicture = { id: string; n: number; view: ViewBox; m: [number, number, number, number]; locked: '' | 'turned' | 'inline'; edit?: PictureEdit };
export type PageBlocks = { page: number; kind: 'text' | 'scan' | 'empty'; ocr: boolean; blocks: Block[]; pictures: PagePicture[]; width: number; height: number };
export type FontNote = { from: string; to: string; missing: string[] };
export type Change = { runs: EditRun[]; align?: Align; width?: number; moveX?: number; moveY?: number; lead?: number; fit?: number };
export type Made = { edit: TextEdit | null; note: FontNote | null; clash: Clash; noLetters?: string[]; face?: string }; // face: which of our fonts draws it, if any
// Everything a screen can ask the worker. `key` names the PDF, already sent with 'open'.
export type Ask =
  | { kind: 'open'; key: string; bytes: Uint8Array }
  | { kind: 'blocks'; key: string; page: number; edits: PdfEdit[] }
  | { kind: 'edit' | 'fit'; key: string; page: number; block: string; change: Change; base: number; edits: PdfEdit[] }
  | { kind: 'gap'; key: string; page: number; block: string; from: number; to: number; length: 'same' | number; base: number; edits: PdfEdit[] }
  | { kind: 'font'; key: string; page: number; letter: number }
  | { kind: 'page' | 'apply'; key: string; page: number; edits: PdfEdit[]; pictures: Record<string, { type: string; bytes: Uint8Array }> };
export type Refusal = 'password' | 'restricted' | 'encrypted' | 'damaged' | 'locked';
