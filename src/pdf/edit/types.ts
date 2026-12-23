import type { Level } from './smaller';
import type { Align } from './blocks';

// What a saved change to a PDF's own words looks like. One record per block of text or picture,
// kept in the file's shared data. `g` names letters by their number on the page, which stay the same
// for as long as the original file does (`base` goes up when “Remove for good” replaces it).
export type Range = [number, number]; // from, up to (not including)
export type EditRun = { t: string; s: number; r?: number; u?: boolean; b?: boolean; i?: boolean; z?: number; c?: string; f?: string; k?: string; gw?: number };
//   t the words · s the letter they look like · r raised by · u underlined · b, i, z, c, f: changed bold, italic, size, colour, font
//   k the gap it belongs to · gw a gap: how wide, in points (see gaps.ts)
export type Gap = { id: string; from: number; to: number; also?: string[]; first?: boolean }; // from, to: in the block's whole words · also: other right answers · first: its first letter shows
export type TextEdit = {
  k: 'text'; id: string; page: number; base: number; at?: number; by?: string;
  g: Range[]; keep?: Range[]; // letters of the block; those left where they are
  runs: EditRun[]; from: number; to: number; // [] when deleted; the characters laid out again
  al: Align; lead: number; ind: number; ang: number;
  u: number; v: number; w: number; // left edge, first new line, width, along and across the text
  fit?: number; // “Make it fit”: a share of the size
  gaps?: Gap[]; full?: EditRun[]; // gaps made in it, and its words with nothing taken out
  fit0?: number; lead0?: number; gl?: number; long?: boolean; // the size and line spacing it had before the gaps · how long they are, in points · too full for them
};
export type PictureEdit = { k: 'picture'; id: string; page: number; base: number; at?: number; by?: string; n: number; del?: boolean; m?: [number, number, number, number]; src?: string }; // m: left, bottom, right, top in points
// A line of a scanned page, as read and looked at (scan.ts). p: where its letters stand, at its left end, a share of the
// page as shown · a: which way it runs, in degrees · w, up, dn: how long, and how far above and below, in points · size: of
// its letters · sx: how much wider or narrower than our font · words: each with its start and length · paper: the colour
// behind it, from left to right.
export type ScanLine = {
  id: string; page: number; p: [number, number]; a: number; w: number; up: number; dn: number; size: number; sx: number;
  words: [string, number, number][]; font: string; bold: boolean; italic: boolean; color: string; paper: string[]; unsure?: boolean;
};
export type ScanEdit = {
  k: 'scan'; id: string; page: number; base: number; at?: number; by?: string;
  line: ScanLine; runs: EditRun[]; from: number; to: number; // [] when deleted; the characters written again
  cover: [number, number]; x: number; wide: number[]; tail: number | null; // what is covered, along the line · where the new words start, and how long each row is · the old word the picture goes on from
  mx: number; my: number; lead: number; fit?: number; sq?: number; // moved right and up · “Make it fit” · squeezed to its place
};
export type PdfEdit = TextEdit | PictureEdit | ScanEdit;

export type ViewBox = { x: number; y: number; w: number; h: number; turn: number }; // shares of the page as shown, turned round its top left
export type BlockStyle = { font: string; label: string; key: string; kind: 'serif' | 'sans' | 'mono' | 'hand'; size: number; color: string; bold: boolean; italic: boolean };
// u: their left edge, in points · view: the words themselves · room: how wide the paragraph may run, as a share of the page as shown
export type Block = {
  id: string; page: number; g: Range[]; text: string; runs: EditRun[]; styles: Record<number, BlockStyle>;
  align: Align; track: number; lead: number; size: number; indent: number; lines: number; width: number;
  u: number; view: ViewBox; room: number; locked: '' | 'unreadable' | 'vertical' | 'rtl' | 'script' | 'crooked' | 'photo';
  marker?: string; markerView?: ViewBox; edit?: TextEdit; clash?: Clash;
  scan?: ScanLine; scanEdit?: ScanEdit; // a line of a scanned page
};
// Every word on a page with the places it takes up (two when it is cut by a hyphen); from and to count in the block's whole words.
export type WordBox = { from: number; to: number; t: string; views: ViewBox[] };
export type GapBox = Gap & { answer: string; view: ViewBox; block: string };
export type WordBlock = { id: string; text: string; bold: boolean; size: number; marker: string; view: ViewBox; locked: Block['locked']; words: WordBox[]; gaps: GapBox[]; clash: Clash; long?: boolean };
export type PageWords = { page: number; kind: PageBlocks['kind']; blocks: WordBlock[] };
export type Clash = 'text' | 'picture' | 'line' | 'box' | 'page' | null;
export type PagePicture = { id: string; n: number; view: ViewBox; m: [number, number, number, number]; locked: '' | 'turned' | 'inline'; edit?: PictureEdit };
export type PageBlocks = { page: number; kind: 'text' | 'scan' | 'empty'; ocr: boolean; blocks: Block[]; pictures: PagePicture[]; width: number; height: number; read?: boolean; conf?: number }; // read, conf: a scan whose words were read, and how surely
export type FontNote = { from: string; to: string; missing: string[] };
export type Change = { runs: EditRun[]; align?: Align; width?: number; moveX?: number; moveY?: number; lead?: number; fit?: number };
export type Made = { edit: TextEdit | null; scan?: ScanEdit | null; note: FontNote | null; clash: Clash; noLetters?: string[]; face?: string }; // face: which of our fonts draws it, if any
// Everything a screen can ask the worker. `key` names the PDF, already sent with 'open'.
export type Ask =
  | { kind: 'open'; key: string; bytes: Uint8Array }
  | { kind: 'blocks'; key: string; page: number; edits: PdfEdit[] }
  | { kind: 'edit' | 'fit'; key: string; page: number; block: string; change: Change; base: number; edits: PdfEdit[] }
  | { kind: 'words' | 'answers' | 'clearer'; key: string; page: number; edits: PdfEdit[] }
  | { kind: 'gaps'; key: string; page: number; block: string; gaps: Gap[]; length: 'same' | number; base: number; edits: PdfEdit[] }
  | { kind: 'smaller'; bytes: Uint8Array; level: Level }
  | { kind: 'finish'; bytes: Uint8Array; keep: number[] | null; stamps: Stamp[] }
  | { kind: 'scan'; line: ScanLine; runs: EditRun[]; mx: number; my: number; lead?: number; fit?: number; base: number }
  | { kind: 'font'; key: string; page: number; letter: number }
  | { kind: 'page' | 'apply'; key: string; page: number; edits: PdfEdit[]; pictures: Record<string, { type: string; bytes: Uint8Array }> };
// Words, lines and boxes put on finished pages (a header, a page number, “Teacher’s copy”), in points
// from the top left of the page as shown; y is the line the words sit on.
export type Stamp = { page: number } & ({ t: string; x: number; y: number; size: number; bold?: boolean; c: string; al?: 'left' | 'center' | 'right' } | { x: number; y: number; w: number; h: number; r?: number; c: string });
export type Refusal = 'password' | 'restricted' | 'encrypted' | 'damaged' | 'locked';
