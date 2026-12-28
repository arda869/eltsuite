// Find and replace in a Collab document, as Word does it: match case, whole words, only in the
// selection, special characters (^p, ^t…) and a documented set of wildcards. The search runs on
// the document's text laid out as one string, so a search can cross formatting and go from one
// paragraph to the next (^p). Pure functions: test/collab-word.test.mjs checks them in Node.
//
// Special characters, in Find and in Replace with:
//   ^p paragraph mark · ^t tab · ^l line break · ^^ a caret
// In Find only:
//   ^? any character · ^# any digit · ^$ any letter · ^w white space
// In Replace with only:
//   ^& what was found
// Wildcards (Use wildcards on):
//   ?        any one character               b?t finds bat, bet, bit
//   *        any characters, as few as can be  s*d finds sad and started
//   [abc]    one of these characters          b[ai]t finds bat and bit
//   [a-z]    one character in this range      [0-9] finds a digit
//   [!abc]   any character but these          b[!a]t finds bit, not bat
//   <  >     the start or the end of a word    <re finds re at the start of a word
//   {n} {n,} {n,m}  the one before, n times (or n or more, or n to m)  lo{2} finds loo
//   @        the one before, once or more      lo@ finds lo and loo
//   ( )      a group; in Replace with, \1 to \9 put it back   (Mr) (Smith) → \2 \1
//   \        the next character as it is       \? finds a question mark

export type FindOptions = { matchCase?: boolean; wholeWord?: boolean; wildcards?: boolean };
export type Found = { from: number; to: number };

// Characters that stand for things in the flat text.
export const PARA = '\n'; // between two paragraphs side by side
export const TAB = '\t';
export const LINE = '\u000b'; // a line break inside a paragraph
export const OBJECT = '\ufffc'; // a picture, chip or other object in a line
export const WALL = '\u0000'; // between blocks that are not side by side: nothing matches across it

const WORD = '[\\p{L}\\p{M}\\p{N}_]';
// A word starts where no letter comes before it, and an apostrophe inside a word ("don’t") does not
// end it.
const START = `(?<!${WORD}|[\\p{L}\\p{N}]['’])`;
const END = `(?!${WORD}|['’][\\p{L}\\p{N}])`;
const IN_LINE = '\\n\\u0000\\ufffc';
const ANY = `[^${IN_LINE}]`;

export class FindError extends Error {}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
// A letter written either way: é as one character or as e and an accent.
function unit(u: string): string {
  const nfc = u.normalize('NFC'), nfd = u.normalize('NFD');
  return nfc === nfd ? esc(nfc) : `(?:${esc(nfc)}|${esc(nfd)})`;
}
// The query split into letters with their accents.
const units = (q: string) => q.normalize('NFC').match(/\P{M}\p{M}*|\p{M}+/gu) ?? [];

const CARET: Record<string, string> = { p: '\\n', t: '\\t', l: '\\u000b', '^': '\\^', '?': ANY, '#': '\\p{Nd}', $: '\\p{L}', w: '[ \\t\\u00a0]+' };

// The regular expression for a query. Throws FindError for a wildcard pattern we can't search for.
export function compileFind(query: string, o: FindOptions = {}): RegExp {
  if (!query) throw new FindError('Type something to find.');
  const u = units(query);
  let src = '';
  let groups = 0, depth = 0;
  for (let i = 0; i < u.length; i++) {
    const c = u[i];
    if (c === '^' && i + 1 < u.length && CARET[u[i + 1]] !== undefined) { src += CARET[u[++i]]; continue; }
    if (!o.wildcards) { src += unit(c); continue; }
    if (c === '\\') { if (i + 1 < u.length) src += unit(u[++i]); else src += '\\\\'; continue; }
    if (c === '?') src += ANY;
    else if (c === '*') src += `${ANY}*?`;
    else if (c === '@') { if (!src) throw new FindError('Put a letter or a group before @.'); src += '+'; }
    else if (c === '<') src += `(?<!${WORD})(?=${WORD})`;
    else if (c === '>') src += `(?<=${WORD})(?!${WORD})`;
    else if (c === '(') { groups++; depth++; if (groups > 9) throw new FindError('Use up to nine groups in brackets.'); src += '('; }
    else if (c === ')') { if (!depth--) throw new FindError('A closing bracket has no opening bracket.'); src += ')'; }
    else if (c === '{') {
      let j = i + 1, body = '';
      while (j < u.length && u[j] !== '}') body += u[j++];
      const m = /^(\d+)(?:[,;](\d*))?$/.exec(body);
      if (j >= u.length || !m || !src) throw new FindError('Write a count in braces like this: {2} or {1,3}.');
      if (m[2] && Number(m[2]) < Number(m[1])) throw new FindError('In {n,m}, the second number can’t be smaller than the first.');
      src += `{${m[1]}${m[2] !== undefined ? ',' + m[2] : ''}}`;
      i = j;
    } else if (c === '[') {
      let j = i + 1, body = '', not = false;
      if (u[j] === '!') { not = true; j++; }
      while (j < u.length && u[j] !== ']') {
        const a = u[j];
        if (u[j + 1] === '-' && j + 2 < u.length && u[j + 2] !== ']') { if (a > u[j + 2]) throw new FindError('In [a-z], put the first letter of the alphabet first.'); body += `${esc(a)}-${esc(u[j + 2])}`; j += 3; }
        else { body += a === '-' ? '\\-' : esc(a); j++; }
      }
      if (j >= u.length || !body) throw new FindError('Close the square bracket, and put at least one character inside.');
      src += not ? `[^${body}${IN_LINE}]` : `[${body}]`;
      i = j;
    } else src += unit(c);
  }
  if (depth) throw new FindError('An opening bracket has no closing bracket.');
  // Whole words: the edges that are letters or digits must be the edges of words. An edge that is a
  // space, a full stop or a paragraph mark already is one ("cat." or ".^p" still find).
  if (o.wholeWord && !o.wildcards) {
    const n = u.length, code = (i: number) => i > 0 && u[i - 1] === '^' && CARET[u[i]] !== undefined && (i < 2 || u[i - 2] !== '^');
    const wordy = (c: string | undefined, isCode: boolean) => c === undefined ? false : isCode ? c === '#' || c === '$' : new RegExp(`^${WORD}`, 'u').test(c);
    const first = u[0] === '^' && n > 1 && CARET[u[1]] !== undefined ? wordy(u[1], true) : wordy(u[0], false);
    const last = code(n - 1) ? wordy(u[n - 1], true) : wordy(u[n - 1], false);
    src = `${first ? START : ''}(?:${src})${last ? END : ''}`;
  }
  try {
    return new RegExp(src, o.matchCase ? 'gu' : 'giu');
  } catch {
    throw new FindError('We can’t search for that pattern. Check the brackets and braces.');
  }
}

// Every match in the text, in order, within from–to when given. A match never has no length.
export function findIn(text: string, query: string, o: FindOptions & { from?: number; to?: number } = {}): (Found & { groups: string[]; text: string })[] {
  if (!query) return [];
  const re = compileFind(query, o);
  const out: (Found & { groups: string[]; text: string })[] = [];
  const from = o.from ?? 0, to = o.to ?? text.length;
  for (const m of text.matchAll(re)) {
    if (!m[0].length) continue;
    const at = m.index!, end = at + m[0].length;
    if (at < from || end > to) continue;
    out.push({ from: at, to: end, groups: m.slice(1).map((g) => g ?? ''), text: m[0] });
  }
  return out;
}

// What a match becomes: the codes and, with wildcards, \1 to \9 filled in.
export function replacementFor(replace: string, found: { text: string; groups: string[] }, wildcards = false): string {
  let out = '';
  for (let i = 0; i < replace.length; i++) {
    const c = replace[i], n = replace[i + 1];
    if (c === '^' && n !== undefined) {
      const code: Record<string, string> = { p: PARA, t: TAB, l: LINE, '^': '^', '&': found.text };
      if (code[n] !== undefined) { out += code[n]; i++; continue; }
    }
    if (wildcards && c === '\\' && n !== undefined) {
      if (/[1-9]/.test(n)) out += found.groups[Number(n) - 1] ?? '';
      else out += n;
      i++;
      continue;
    }
    out += c;
  }
  return out;
}

// The research's own checks: whole words in a range, written either way.
export function findWholeWords(text: string, term: string, o: { matchCase?: boolean; from?: number; to?: number } = {}): Found[] {
  if (!term.trim()) throw new FindError('Type a word to find.');
  return findIn(text, term, { ...o, wholeWord: true }).map(({ from, to }) => ({ from, to }));
}

// ------------------------------------------------------------------ the document as text
// Structural types, so this file needs no editor code to load.
type PMNode = {
  isTextblock: boolean; isText: boolean; isAtom: boolean; isLeaf: boolean; nodeSize: number; text?: string;
  type: { name: string };
  marks: readonly { type: { name: string }; attrs: Record<string, unknown> }[];
  forEach: (f: (child: PMNode, offset: number, index: number) => void) => void;
  nodesBetween: (from: number, to: number, f: (n: PMNode, pos: number) => boolean | void) => void;
};
export type Flat = { text: string; start: number[]; end: number[] };

// The document's text in one string, with where each character is in the document.
export function flatten(doc: PMNode): Flat {
  const flat: Flat = { text: '', start: [], end: [] };
  const push = (c: string, s: number, e: number) => { flat.text += c; flat.start.push(s); flat.end.push(e); };
  let last: { end: number; parent: PMNode | null; index: number } | null = null;
  const blocks = (parent: PMNode, base: number) => {
    parent.forEach((child, offset, index) => {
      const pos = base + offset;
      if (child.isTextblock) {
        if (last) push(last.parent === parent && last.index === index - 1 ? PARA : WALL, last.end, pos + 1);
        child.forEach((inl, o) => {
          const p = pos + 1 + o;
          if (inl.isText) for (let i = 0; i < (inl.text ?? '').length; i++) push(inl.text![i], p + i, p + i + 1);
          else if (inl.type.name === 'docTab') push(TAB, p, p + 1);
          else if (inl.type.name === 'hardBreak') push(LINE, p, p + 1);
          else push(OBJECT, p, p + inl.nodeSize);
        });
        last = { end: pos + child.nodeSize - 1, parent, index };
      } else {
        if (last) last.parent = null;
        if (!child.isAtom && !child.isLeaf) blocks(child, pos + 1);
      }
    });
  };
  blocks(doc, 0);
  return flat;
}

// Formatting a match must have (Find → Formatting options).
export type FormatFilter = { bold?: boolean; italic?: boolean; underline?: boolean; highlight?: boolean; font?: string };
export const hasFilter = (f: FormatFilter) => !!(f.bold || f.italic || f.underline || f.highlight || f.font);
export function formatted(doc: PMNode, from: number, to: number, f: FormatFilter, defaultFont = ''): boolean {
  if (!hasFilter(f)) return true;
  let yes = true, any = false;
  doc.nodesBetween(from, to, (n) => {
    if (!n.isText) return;
    any = true;
    const has = (name: string) => n.marks.some((m) => m.type.name === name);
    if (f.bold && !has('bold')) yes = false;
    if (f.italic && !has('italic')) yes = false;
    if (f.underline && !has('underline')) yes = false;
    if (f.highlight && !has('highlight')) yes = false;
    if (f.font && ((n.marks.find((m) => m.type.name === 'fontStyle')?.attrs.family as string | undefined) || defaultFont) !== f.font) yes = false;
  });
  return yes && any;
}

export type DocMatch = Found & { groups: string[]; text: string };
// Matches in a document, in document positions.
export function findInDoc(doc: PMNode, query: string, o: FindOptions & { scope?: Found | null; format?: FormatFilter; defaultFont?: string } = {}): DocMatch[] {
  const flat = flatten(doc);
  return findIn(flat.text, query, o)
    .map((m) => ({ from: flat.start[m.from], to: flat.end[m.to - 1], groups: m.groups, text: m.text }))
    .filter((m) => (!o.scope || (m.from >= o.scope.from && m.to <= o.scope.to)) && formatted(doc, m.from, m.to, o.format ?? {}, o.defaultFont));
}

// Puts text in place of from–to in a transaction: ^p splits the paragraph, ^t is a tab stop, ^l a
// line break, and the text keeps the formatting of what it replaces.
type Tr = {
  insertText: (text: string, from: number, to?: number) => unknown;
  delete: (from: number, to: number) => unknown;
  split: (pos: number) => unknown;
  insert: (pos: number, node: unknown) => unknown;
  doc: { resolve: (pos: number) => { parent: { inlineContent: boolean } } };
};
type Schema = { nodes: Record<string, { create: () => unknown } | undefined> };
export function replaceRange(tr: Tr, schema: Schema, from: number, to: number, text: string) {
  const paras = text.split(PARA);
  let pos = from;
  paras.forEach((para, p) => {
    if (p > 0) { tr.split(pos); pos += 2; }
    const pieces = para.split(/(\t|\u000b)/);
    pieces.forEach((piece, k) => {
      const first = p === 0 && k === 0;
      if (piece === TAB || piece === LINE) {
        const node = schema.nodes[piece === TAB ? 'docTab' : 'hardBreak'];
        if (first && to > from) { tr.delete(from, to); to = from; }
        if (node) { tr.insert(pos, node.create()); pos += 1; }
        else { tr.insertText(piece === TAB ? '\t' : ' ', pos); pos += 1; }
        return;
      }
      if (first) { if (piece) tr.insertText(piece, from, to); else if (to > from) tr.delete(from, to); to = from; pos = from + piece.length; return; }
      if (piece) { tr.insertText(piece, pos); pos += piece.length; }
    });
  });
  return pos;
}
