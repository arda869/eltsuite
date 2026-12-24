import type { JSONContent } from '@tiptap/core';
import type { Care } from './syntax';

// What the plain form is made of. forms.ts lists every element and how it is written; read.ts and write.ts
// follow that list, so a new element needs one entry there and nothing anywhere else.

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Node = JSONContent;
export type Attrs = Record<string, any>;

/** Something the teacher should know about the text they pasted: which line, and what to write instead. */
export type Note = { line: number; text: string; /** What stayed as it was typed. */ typed?: string };

/** One setting: its everyday name, where it is kept (a path in the element’s attributes) and what it can be. */
export type Setting = {
  n: string; also?: string[];
  p: string;
  /** Words, true or false, a number, a list with “/”, or one of these names (each with what it is saved as). */
  t: 'text' | 'flag' | 'number' | 'list' | Record<string, unknown>;
  /** Its value can stand on its own, without the setting’s name: “; winding path”. */
  bare?: true;
  /** For a value that needs working out: from what was typed, and back. */
  read?: (typed: string, attrs: Attrs) => unknown;
  write?: (value: any, attrs: Attrs) => string | null;
  /** Written even when it is what a new element has. */
  always?: true;
};

/** An element as it was typed, taken apart. */
export type Item = { main: string; body: string[] | null; line: number; set: Set<string>; /** The element it stands for was found, so only its words are read. */ kept: boolean };

export type Reader = {
  /** Words with their formatting, and any elements in them. */
  inline: (text: string) => Node[];
  /** One line as paragraphs: “ // ” starts a new one. */
  line: (text: string) => Node[];
  /** Lines of text as paragraphs, lists, tables and elements. */
  blocks: (lines: string[]) => Node[];
  /** A line with settings of its own after “;”. What isn’t a setting stays in the words. */
  settings: (line: string, settings: Setting[], attrs: Attrs) => string;
  note: (line: number, text: string) => void;
  id: () => string;
};
export type Writer = {
  care: Care;
  field: (text: unknown) => string;
  inline: (nodes: Node[] | undefined) => string;
  line: (blocks: Node[] | undefined) => string;
  blocks: (blocks: Node[] | undefined) => string;
  list: (values: unknown[]) => string;
  settings: (attrs: Attrs, base: Attrs, settings: Setting[]) => string;
};

export type Form = {
  /** Its everyday name, as the Add window has it. */
  n: string; also?: string[];
  type: string;
  /** Which elements of this type are written with this name. The first form that fits is used. */
  is?: (attrs: Attrs, node: Node) => boolean;
  /** It stands inside a sentence. */
  inline?: true;
  /** A new one, as the Add window makes it. */
  base: () => Node;
  /** The setting that comes straight after the name. */
  main?: Setting;
  settings?: Setting[];
  /** What it holds is text of its own (paragraphs, lists, questions), not lines with a meaning. */
  rich?: true;
  /** Its lines. `main` is what came after the name when there is no main setting. */
  read?: (it: Item, node: Node, r: Reader) => Node | Node[] | void;
  write?: (node: Node, w: Writer, base: Node) => { main?: string; lines?: string[]; after?: string; /** Settings it has already written. */ done?: string[] } | void;
  /** One good example, for the notes, the guide and the tests. */
  eg: string;
  /** What the guide says about it, and whether it is there at all. */
  tell?: string;
};
