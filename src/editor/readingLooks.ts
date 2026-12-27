import { besidePhoto } from '../lib/pictureCredits';
import type { JSONContent } from '@tiptap/core';

// The ten reading texts that look like the real thing: a magazine feature, a newspaper cutting, a menu…
// They are styles of the same text box (src/editor/TextBox.tsx), so the text in them is ordinary text: gaps,
// marks, search, undo and working together are the same as anywhere else.
//
// A box is saved as { style, tone, label, meta, … } as before, with one new attribute, `more`, for what only
// these looks need. Looks made of several pieces (people, questions, places, ads, sections of a menu) hold
// `textBoxPart` nodes, and a piece's own lines (a name, an answer, a price) are `boxLine` nodes in it.
// Everything here is plain data: no React and no editor, so tests and the servers' tests can use it.

export type ReadingStyle = 'feature' | 'cutting' | 'interview' | 'profiles' | 'quiz' | 'review' | 'guide' | 'postcard' | 'ads' | 'menu';
export type LineAs = 'title' | 'note' | 'option' | 'dish' | 'price' | 'desc';
export type HeadType = 'glossy' | 'bold' | 'house' | 'classic' | 'hand' | 'mixed';

/** What only the newer looks save. Every key is optional; one left out has the look's own setting. */
export type BoxMore = {
  type?: HeadType;
  cols?: 1 | 2 | 3;
  /** The introduction, the line under a headline, or what learners do in a quiz. */
  intro?: string;
  byline?: string;
  /** A newspaper's name. */
  paper?: string;
  /** A small line: the section of a newspaper, a film's details, a guide's kicker, a postmark, opening hours. */
  extra?: string;
  /** What a newspaper cost. */
  price?: string;
  /** The description of the box’s photo, which is the box’s own `src`. */
  alt?: string;
  credit?: string;
  caption?: string;
  edges?: 'torn' | 'scissors' | 'straight';
  tilt?: boolean;
  shape?: 'round' | 'square' | 'snapshot';
  answers?: 'letters' | 'bubbles';
  photo?: 'left' | 'right';
  numbers?: 'circles' | 'big';
  board?: 'cork' | 'plain';
  strips?: boolean;
  stamp?: boolean;
  address?: string;
  rating?: number;
  scale?: 'stars' | 'ten';
  verdict?: string;
  verdictOn?: boolean;
  tips?: boolean;
  abouts?: boolean;
  results?: boolean;
  descs?: boolean;
  currency?: '£' | '€' | '$' | '';
  speakers?: 'qa' | 'names';
  asks?: string;
  answersName?: string;
  /** An email: in a window, like a web page in a browser. An information box: one of the livelier looks (INFO_LOOKS). */
  look?: 'simple' | 'window' | InfoLook;
  /** Words and photos of the frame that a look had no place for, so they are in the text now (boxInStyle). */
  moved?: Moved[];
};
/** One thing moved into the text: what it became there (a paragraph, a longer title or a picture), and the fields it came from. */
type Moved = { t?: string; title?: string; pic?: string; bold?: boolean; end?: boolean; f: Record<string, unknown>; /** The look it came from. */ by: string };

type Spec = {
  label: string;
  tone: 'grey' | 'mist' | 'sand' | 'sage' | 'sky' | 'rose';
  types: HeadType[];
  /** What the headline type is called in its settings. */
  typeName: string;
  /** Looks made of pieces: what one is called, the button that adds one, and the lines it can hold. */
  part?: { one: string; many: string; add: string; lines: LineAs[]; max: number };
  numbering: boolean;
  photo?: string;
};

export const READING: Record<ReadingStyle, Spec> = {
  feature: { label: 'Magazine feature', tone: 'sand', types: ['glossy', 'bold', 'house'], typeName: 'Headline', numbering: true, photo: 'Feature photo' },
  cutting: { label: 'Newspaper cutting', tone: 'grey', types: ['classic', 'bold', 'house'], typeName: 'Headline', numbering: true },
  interview: { label: 'Interview', tone: 'sage', types: ['glossy', 'bold', 'house'], typeName: 'Headline', numbering: true, photo: 'Portrait', part: { one: 'question', many: 'Questions', add: 'Add a question', lines: ['title'], max: 40 } },
  profiles: { label: 'People profiles', tone: 'sage', types: ['hand', 'bold', 'house'], typeName: 'Names', numbering: false, part: { one: 'person', many: 'People', add: 'Add a person', lines: ['title', 'note'], max: 4 } },
  quiz: { label: 'Magazine quiz', tone: 'rose', types: ['bold', 'glossy', 'house'], typeName: 'Heading', numbering: false, part: { one: 'question', many: 'Questions', add: 'Add a question', lines: ['title', 'option'], max: 20 } },
  review: { label: 'Review', tone: 'rose', types: ['glossy', 'bold', 'house'], typeName: 'Title', numbering: true, photo: 'Poster or photo' },
  guide: { label: 'City guide', tone: 'sky', types: ['bold', 'glossy', 'house'], typeName: 'Place name', numbering: false, photo: 'Photo', part: { one: 'place', many: 'Places', add: 'Add a place', lines: ['title', 'note'], max: 20 } },
  postcard: { label: 'Postcard', tone: 'sky', types: ['hand', 'house'], typeName: 'Writing', numbering: false, photo: 'Picture side' },
  ads: { label: 'Small ads', tone: 'grey', types: ['mixed', 'house'], typeName: 'Type', numbering: false, part: { one: 'ad', many: 'Ads', add: 'Add an ad', lines: ['title', 'note'], max: 12 } },
  menu: { label: 'Café menu', tone: 'sage', types: ['glossy', 'bold', 'house'], typeName: 'Name type', numbering: false, part: { one: 'section', many: 'Sections', add: 'Add a section', lines: ['title', 'dish', 'price', 'desc'], max: 12 } },
};
export const isReading = (style: unknown): style is ReadingStyle => typeof style === 'string' && Object.prototype.hasOwnProperty.call(READING, style);
export const TYPE_NAMES: Record<HeadType, string> = { glossy: 'Glossy', bold: 'Bold', house: 'Plain', classic: 'Classic', hand: 'Hand', mixed: 'Mixed' };

/** The livelier looks of an information box, made for young learners and there in every lesson style. */
export type InfoLook = 'label' | 'ribbon' | 'notepad' | 'owl';
export const INFO_LOOKS: { key: InfoLook | ''; label: string }[] = [
  { key: '', label: 'Simple' },
  { key: 'label', label: 'Label' },
  { key: 'ribbon', label: 'Ribbon' },
  { key: 'notepad', label: 'Notepad' },
  { key: 'owl', label: 'Owl' },
];
export const infoLook = (attrs: Record<string, unknown> | undefined): InfoLook | '' => { const k = moreOf(attrs).look; return k && k !== 'simple' && k !== 'window' ? k : ''; };
export const moreOf = (attrs: Record<string, unknown> | undefined): BoxMore => (attrs?.more && typeof attrs.more === 'object' ? (attrs.more as BoxMore) : {});
export const headType = (style: ReadingStyle, m: BoxMore): HeadType => (m.type && READING[style].types.includes(m.type) ? m.type : READING[style].types[0]);
/** Columns: a newspaper story has up to three, a feature two; line numbers need one column. */
export const colsOf = (style: string, m: BoxMore, numbering?: string): number => (numbering === 'lines' ? 1 : style === 'feature' ? Math.min(2, m.cols ?? 2) : style === 'cutting' ? Math.min(3, m.cols ?? 2) : 1);
export const ratingOf = (m: BoxMore) => Math.max(0, Math.min(m.scale === 'ten' ? 10 : 5, Math.round(Number(m.rating) || 0)));

// ------------------------------------------------------------------ the pieces

const text = (t: string): JSONContent[] => (t ? [{ type: 'text', text: t }] : []);
export const line = (as: LineAs, t: string | JSONContent[] = ''): JSONContent => ({ type: 'boxLine', attrs: { as }, content: typeof t === 'string' ? text(t) : t });
export const para = (t: string | JSONContent[] = ''): JSONContent => ({ type: 'paragraph', content: typeof t === 'string' ? text(t) : t });
export const piece = (content: JSONContent[], kind: 'item' | 'result' = 'item', src = '', alt = ''): JSONContent => ({ type: 'textBoxPart', attrs: { kind, src, alt }, content });

/** A new, empty piece of a look, with its lines ready to type in. */
export function newPiece(style: ReadingStyle): JSONContent {
  switch (style) {
    case 'quiz': return piece([line('title'), line('option'), line('option'), line('option')]);
    case 'menu': return piece([line('title'), line('dish'), line('price'), line('desc')]);
    case 'interview': return piece([line('title'), para()]);
    default: return piece([line('title'), ...(style === 'profiles' ? [line('note'), para()] : [para(), line('note')])]);
  }
}
/** What a new box of this look starts with. */
export function startContent(style: ReadingStyle): JSONContent[] {
  if (!READING[style].part) return [para()];
  if (style === 'profiles' || style === 'ads') return [newPiece(style), newPiece(style)];
  if (style === 'quiz') return [newPiece(style), ...['a', 'b', 'c'].map(() => piece([para()], 'result'))];
  return [newPiece(style)];
}

/** The words a look usually opens with, ready to change. */
export const firstWords = (style: string) => (style === 'interview' ? 'Interview' : style === 'profiles' ? 'Meet' : '');

// ------------------------------------------------------------------ reading the text

export function plainWords(n: JSONContent | undefined): string {
  if (!n) return '';
  return (n.text ?? '') + (n.content ?? []).map(plainWords).join('');
}
const LEAVES = new Set(['text', 'paragraph', 'boxLine', 'textBoxPart', 'hardBreak', 'heading', 'bulletList', 'orderedList', 'listItem']);
/** Nothing in it yet: no words, and no question, picture or other element either. */
export function isBlank(n: JSONContent): boolean {
  if (n.type === 'text') return !(n.text ?? '').trim();
  if (n.type && !LEAVES.has(n.type)) return false;
  if (n.type === 'textBoxPart' && n.attrs?.src) return false;
  return (n.content ?? []).every(isBlank);
}
/** A price typed as a number gets the menu's sign; anything else (“from £3”, “free”) stays as it was typed. */
export const pricePrefix = (words: string, m: BoxMore) => (/^\s*\d/.test(words) ? m.currency ?? '£' : '');
/** Lines a look has been told to leave out (tips, descriptions…). They stay in the text, only hidden. */
export function lineOff(style: string, as: string, m: BoxMore): boolean {
  if (as === 'note') return (style === 'guide' && m.tips === false) || (style === 'profiles' && m.abouts === false);
  return style === 'menu' && as === 'desc' && m.descs === false;
}

// ------------------------------------------------------------------ changing the style

const boldLine = (inline: JSONContent[]): JSONContent => para(inline.map((n) => (n.type === 'text' ? { ...n, marks: [...(n.marks ?? []).filter((m) => m.type !== 'bold'), { type: 'bold' }] } : n)));
const allBold = (n: JSONContent) => n.type === 'paragraph' && !!n.content?.length && n.content.every((c) => c.type === 'text' && c.marks?.some((m) => m.type === 'bold'));
const unbold = (inline: JSONContent[]) => inline.map((n) => ({ ...n, marks: (n.marks ?? []).filter((m) => m.type !== 'bold') }));

const picturePara = (src: unknown, alt: unknown, credit?: unknown): JSONContent => para([{ type: 'picture', attrs: { src, alt: alt ?? '', ...(credit ? { credit } : {}) } }]);
const pictureIn = (n: JSONContent) => (n.type === 'paragraph' && n.content?.length === 1 && n.content[0].type === 'picture' ? n.content[0] : null);
/** A picture on its own that nobody has cropped, sized or written on. */
const isPlainPicture = (n: JSONContent) => { const a = pictureIn(n)?.attrs; return !!a?.src && !a.credit && !a.crop && !a.w && !a.h && !a.mark && !a.cover && !a.filter && !a.tags?.length && (a.size ?? 'm') === 'm'; };

/** A piece as ordinary paragraphs, for a style without pieces. Nothing a teacher wrote is lost. */
function unpack(p: JSONContent): JSONContent[] {
  const out: JSONContent[] = [];
  let items: JSONContent[] = [];
  const flush = () => { if (items.length) out.push({ type: 'bulletList', content: items }); items = []; };
  if (p.attrs?.src) out.push(picturePara(p.attrs.src, p.attrs.alt));
  for (const n of p.content ?? []) {
    if (n.type !== 'boxLine') { flush(); if (!isBlank(n)) out.push(n); continue; }
    const as = String(n.attrs?.as ?? 'title');
    if (isBlank(n)) continue;
    if (as === 'option') { items.push({ type: 'listItem', content: [para(n.content ?? [])] }); continue; }
    flush();
    if (as === 'title') out.push(boldLine(n.content ?? []));
    else if (as === 'price' && out.length) { const last = out[out.length - 1]; out[out.length - 1] = { ...last, content: [...(last.content ?? []), { type: 'text', text: ' · ' }, ...(n.content ?? [])] }; }
    else out.push(para(n.content ?? []));
  }
  flush();
  return out;
}

/** A list item as an answer of a quiz: its paragraphs and the lists in it are lines of the answer, and anything
 *  that can't stand in a line (a table, a question) comes after it. */
function asOption(li: JSONContent): JSONContent[] {
  const lines: JSONContent[][] = [], rest: JSONContent[] = [];
  const read = (n: JSONContent) => {
    if (n.type === 'paragraph' || n.type === 'heading') { if (!isBlank(n)) lines.push(n.content ?? []); }
    else if (n.type === 'bulletList' || n.type === 'orderedList' || n.type === 'listItem') (n.content ?? []).forEach(read);
    else rest.push(n);
  };
  read(li);
  return [line('option', lines.flatMap((l, i) => (i ? [{ type: 'hardBreak' }, ...l] : l))), ...rest];
}

/** Ordinary text as pieces: a heading, a bold line or (for questions) a line ending in “?” starts a new one. */
function pack(blocks: JSONContent[], style: ReadingStyle): JSONContent[] {
  const asks = style === 'quiz' || style === 'interview';
  const out: JSONContent[] = [];
  let cur: JSONContent[] | null = null;
  const open = (inline: JSONContent[] = []) => { cur = [line('title', inline)]; out.push(piece(cur)); return cur; };
  for (const b of blocks) {
    if (isBlank(b)) continue;
    const starts = b.type === 'heading' || allBold(b) || (asks && b.type === 'paragraph' && /[?…]\s*$/.test(plainWords(b)));
    if (starts) { open(allBold(b) ? unbold(b.content ?? []) : b.content ?? []); continue; }
    const into: JSONContent[] = cur ?? open();
    if (style === 'quiz' && (b.type === 'bulletList' || b.type === 'orderedList')) (b.content ?? []).forEach((li) => into.push(...asOption(li)));
    else if (style === 'menu' && b.type === 'paragraph') into.push(line('dish', b.content ?? []), line('price'), line('desc'));
    else into.push(b);
  }
  return out.map((p) => fill(p, style));
}
/** Give a piece the lines its look has and lacks, so there is always somewhere to type. */
function fill(p: JSONContent, style: ReadingStyle): JSONContent {
  const has = (as: LineAs) => p.content?.some((n) => n.type === 'boxLine' && n.attrs?.as === as);
  let c = [...(p.content ?? [])];
  if (!has('title')) c = [line('title'), ...c];
  if (style === 'quiz' && !has('option')) c.push(line('option'), line('option'));
  if (style === 'menu' && !has('dish')) c.push(line('dish'), line('price'), line('desc'));
  if (!['quiz', 'menu'].includes(style) && !c.some((n) => n.type !== 'boxLine')) c.splice(style === 'profiles' && has('note') ? 2 : 1, 0, para());
  if ((style === 'guide' || style === 'ads') && !has('note')) c.push(line('note'));
  if (style === 'profiles' && !has('note')) c.splice(1, 0, line('note'));
  // Only people have a photo of their own: anywhere else it is a picture in the text, and back again.
  if (style !== 'profiles' && p.attrs?.src) return { ...p, attrs: { ...p.attrs, src: '', alt: '' }, content: [...c.filter((n) => !isBlank(n) || n.type === 'boxLine'), picturePara(p.attrs.src, p.attrs.alt)] };
  const at = style === 'profiles' && !p.attrs?.src ? c.findIndex(isPlainPicture) : -1;
  if (at >= 0) { const { src, alt } = c[at].content![0].attrs!; c = c.filter((_, i) => i !== at); return { ...p, attrs: { ...p.attrs, src, alt: alt ?? '' }, content: c.some((n) => n.type !== 'boxLine') ? c : [...c, para()] }; }
  return { ...p, content: c };
}
/** A piece of one look in another: lines the new look has no place for become ordinary text. */
function recast(p: JSONContent, style: ReadingStyle): JSONContent {
  const lines = READING[style].part!.lines;
  const content: JSONContent[] = [];
  for (const n of p.content ?? []) {
    if (n.type !== 'boxLine') { if (!isBlank(n)) content.push(n); continue; }
    const as = n.attrs?.as as LineAs;
    if (lines.includes(as)) { content.push(n); continue; }
    if (isBlank(n)) continue;
    if (as === 'option' && style === 'menu') content.push(line('dish', n.content ?? []), line('price'), line('desc'));
    else if (as === 'dish' && style === 'quiz') content.push(line('option', n.content ?? []));
    else if (as === 'price' && content.length) { const last = content[content.length - 1]; content[content.length - 1] = { ...last, content: [...(last.content ?? []), { type: 'text', text: ' · ' }, ...(n.content ?? [])] }; }
    else content.push(para(n.content ?? []));
  }
  return fill({ ...p, attrs: { ...p.attrs, kind: 'item' }, content }, style);
}

/** The text of a box, made ready for another style. The words always come along. */
export function restyle(content: JSONContent[], from: string, to: string): JSONContent[] {
  const parts = isReading(to) && !!READING[to].part;
  if (from === to) return content;
  if (!parts) {
    const flat = content.flatMap((n) => (n.type === 'textBoxPart' ? unpack(n) : [n]));
    return flat.length ? flat : [para()];
  }
  if (content.every(isBlank)) return startContent(to as ReadingStyle);
  const style = to as ReadingStyle;
  const out: JSONContent[] = [];
  let loose: JSONContent[] = [];
  const flush = () => { out.push(...pack(loose, style)); loose = []; };
  for (const n of content) {
    if (n.type !== 'textBoxPart') { loose.push(n); continue; }
    flush();
    if (isBlank(n)) continue;
    // A quiz's results have no place in another look: their words stay, as a piece of their own.
    out.push(recast(n, style));
  }
  flush();
  return out.length ? out : startContent(style);
}

// ------------------------------------------------------------------ the frame's own words

/** The lines and the photo each look has a place for, besides its text. */
const FRAME: Record<ReadingStyle, string[]> = {
  feature: ['label', 'meta', 'intro', 'byline', 'src', 'credit'],
  cutting: ['label', 'meta', 'paper', 'extra', 'price', 'intro', 'byline'],
  interview: ['label', 'meta', 'intro', 'src', 'caption', 'credit'],
  profiles: ['label', 'meta'],
  quiz: ['label', 'meta', 'intro'],
  review: ['label', 'meta', 'rating', 'extra', 'verdict', 'byline', 'src', 'credit'],
  guide: ['label', 'meta', 'extra', 'src', 'caption', 'credit'],
  postcard: ['label', 'meta', 'extra', 'address', 'src', 'credit'],
  ads: [],
  menu: ['label', 'extra'],
};
const placesOf = (style: string, m: BoxMore): string[] => (isReading(style) ? FRAME[style] : ['label', ...(['browser', 'email', 'message'].includes(style) ? ['meta'] : []), ...(style === 'email' && m.look === 'window' ? ['extra'] : [])]);
/** Looks whose title is in two parts: “48 hours in” and “Lisbon”. */
const TWO_PART = ['profiles', 'quiz', 'guide', 'postcard'];
const OF_BOX = ['label', 'meta', 'src', 'suiteRef'];
const starsOf = (m: BoxMore) => (ratingOf(m) ? (m.scale === 'ten' ? `${ratingOf(m)}/10` : '★'.repeat(ratingOf(m)) + '☆'.repeat(5 - ratingOf(m))) : '');
const withLines = (t: string): JSONContent[] => t.split('\n').flatMap((x, i) => [...(i ? [{ type: 'hardBreak' }] : []), ...text(x)]);
/** The words of a paragraph we put in the text, if it is still only words, looking as we left them. */
function ownWords(n: JSONContent, bold: boolean): string | null {
  if (n.type !== 'paragraph') return null;
  let t = '';
  for (const c of n.content ?? []) {
    if (c.type === 'hardBreak') { t += '\n'; continue; }
    const marks = (c.marks ?? []).map((m) => m.type).join();
    if (c.type !== 'text' || marks !== (bold ? 'bold' : '')) return null;
    t += c.text ?? '';
  }
  return t;
}

/** Put back in the frame what an earlier change of look moved into the text, unless the teacher has changed it since. */
function unmove(attrs: Record<string, unknown>, m: BoxMore, content: JSONContent[]): { content: JSONContent[]; back: Map<string, string> } {
  const back = new Map<string, string>(), out = [...content];
  for (const x of m.moved ?? []) {
    const holder = (k: string) => (OF_BOX.includes(k) ? attrs : (m as Record<string, unknown>));
    if (Object.keys(x.f).some((k) => holder(k)[k] && !(x.title !== undefined && k === 'label'))) continue;
    if (x.title !== undefined) { if (attrs.label !== x.title) continue; }
    else {
      const is = (n: JSONContent) => (x.pic ? pictureIn(n)?.attrs?.src === x.pic : ownWords(n, !!x.bold) === x.t);
      const fits = out.flatMap((n, i) => (is(n) ? [i] : [])), at = (x.end ? fits.pop() : fits[0]) ?? -1;
      if (at < 0) continue;
      if (x.pic && pictureIn(out[at])!.attrs!.alt) x.f.alt = pictureIn(out[at])!.attrs!.alt;
      out.splice(at, 1);
    }
    for (const [k, v] of Object.entries(x.f)) { holder(k)[k] = v; back.set(k, x.by); }
  }
  delete m.moved;
  return { content: out, back };
}

/** The document with one box in another style: its text, title and photo come with it. What the new look has no
 *  place for goes into the text, where it can be seen, and back to its place with the old look. */
export function boxInStyle(node: JSONContent, style: string): JSONContent {
  const from = String(node.attrs?.style ?? 'box');
  const attrs: Record<string, unknown> = { ...node.attrs, style };
  // Nothing written yet: the look starts with its own colour and first words.
  if (isReading(style) && !attrs.label && !attrs.meta && (node.content ?? []).every(isBlank)) Object.assign(attrs, { tone: READING[style].tone, meta: firstWords(style) });
  if (from === style) return { ...node, attrs };
  const m = structuredClone(moreOf(attrs)) as BoxMore & Record<string, unknown>;
  const { content, back } = unmove(attrs, m, node.content ?? []);
  const has = new Set(placesOf(style, m)), moved: Moved[] = [], before: JSONContent[] = [], after: JSONContent[] = [];
  const had = new Set([...placesOf(from, m), ...back.keys()]);
  // Who an email is from, a web address and a time are nobody else's small line, and no other look's is theirs.
  const source = back.get('meta') ?? from;
  const ownSmallLine = source !== style && [source, style].some((k) => ['browser', 'email', 'message'].includes(k));
  if (ownSmallLine) has.delete('meta');
  // Turned off by the teacher in the old look: it stays out of sight.
  if (from === 'review' && m.verdictOn === false) had.delete('verdict');
  if (from === 'postcard' && m.stamp === false) had.delete('extra');
  const of = (k: string) => (OF_BOX.includes(k) ? attrs : m)[k];
  // A look's own first word (“Interview”) is not the teacher's: it waits for the look to come back.
  const goes = (k: string) => had.has(k) && !has.has(k) && !!String(of(k) ?? '').trim() && !(k === 'meta' && !placesOf(style, m).includes(k) && of(k) === firstWords(source) && !(TWO_PART.includes(source) && attrs.label));
  const take = (keys: string[]) => Object.fromEntries(keys.map((k) => { const v = of(k); if (OF_BOX.includes(k)) attrs[k] = ''; else delete m[k]; return [k, v]; }));
  const put = (t: string, f: Record<string, unknown>, end = false, bold = false) => {
    const words = t.trim();
    (end ? after : before).push(bold ? boldLine(text(words)) : para(withLines(words)));
    moved.push({ t: words, f, by: source, ...(end ? { end } : {}), ...(bold ? { bold } : {}) });
  };
  const say = (k: string) => String(of(k) ?? '').replace(/\s*\n\s*/g, ', ').trim();
  if (goes('meta') && attrs.label && TWO_PART.includes(source)) {
    const title = `${say('meta')} ${say('label')}`;
    const f = take(['meta', 'label']);
    if (has.has('label')) { attrs.label = title; moved.push({ title, f, by: source }); } else put(title, f, false, true);
  } else if (goes('label')) put(say('label'), take(['label']), false, true);
  const small = ['paper', 'meta', 'extra', 'price', 'rating'].filter((k) => (k === 'rating' ? had.has(k) && !has.has(k) && !!ratingOf(m) : goes(k)));
  if (small.length) { const t = small.map((k) => (k === 'rating' ? starsOf(m) : say(k))).join(' · '); put(t, take(small)); }
  if (goes('src')) {
    const pic = String(attrs.src);
    before.push(picturePara(pic, m.alt, m.credit));
    moved.push({ pic, by: source, f: take(['src', 'alt', 'credit', 'suiteRef'].filter((k) => of(k))) });
  }
  for (const k of ['caption', 'intro', 'byline']) if (goes(k)) put(say(k), take([k]));
  if (goes('verdict')) put(`Verdict: ${say('verdict')}`, take(['verdict']), true);
  if (goes('address')) put(String(m.address), take(['address']), true);
  if (moved.length) m.moved = moved;
  attrs.more = Object.keys(m).length ? m : null;
  const rest = restyle(content.length ? content : [para()], from, style);
  return { ...node, attrs, content: [...before, ...rest, ...after] };
}

// ------------------------------------------------------------------ typing places

const PH: Record<ReadingStyle, Partial<Record<LineAs | 'text' | 'result', string>>> = {
  feature: { text: 'Start the article here. Type / for a subheading or a quote.' },
  cutting: { text: 'Start the story here. The columns fill as you type.' },
  interview: { title: 'Write a question', text: 'Write the answer' },
  profiles: { title: 'Name', note: 'Age · job · town', text: 'What do they say?' },
  quiz: { title: 'Write a question', option: 'Write an answer', result: 'What does it mean?' },
  review: { text: 'Write the review.' },
  guide: { title: 'Heading', text: 'Write about this place.', note: 'Write a tip' },
  postcard: { text: 'Write the message' },
  ads: { title: 'Heading', text: 'What is it? Write the ad.', note: 'How to get in touch' },
  menu: { title: 'Section name', dish: 'Dish', price: 'Price', desc: 'What’s in it?' },
};
export const placeholder = (style: string, as: LineAs | 'text' | 'result'): string => (isReading(style) ? PH[style][as] ?? '' : '');

/** The single lines of a look's frame, in reading order, for places with no drawing of it (Word). */
export function boxWords(attrs: Record<string, unknown>): { before: { t: string; as: 'kick' | 'head' | 'intro' | 'small' | 'strong' }[]; after: { t: string; as: 'kick' | 'head' | 'intro' | 'small' | 'strong' }[] } {
  const m = moreOf(attrs), style = String(attrs.style);
  const label = String(attrs.label ?? ''), meta = String(attrs.meta ?? '');
  const l = (t: unknown, as: 'kick' | 'head' | 'intro' | 'small' | 'strong') => ({ t: String(t ?? '').trim(), as });
  const stars = starsOf(m);
  const joined = (parts: unknown[]) => parts.map((p) => String(p ?? '').trim()).filter(Boolean).join(' · ');
  const before = {
    feature: [l(meta, 'kick'), l(label, 'head'), l(m.intro, 'intro'), l(joined([m.byline, attrs.src && besidePhoto(m.credit)]), 'small')],
    cutting: [l(m.paper, 'strong'), l(joined([meta, m.extra, m.price]), 'small'), l(label, 'head'), l(m.intro, 'intro'), l(m.byline, 'small')],
    interview: [l(meta, 'kick'), l(label, 'head'), l(m.intro, 'intro'), l(joined([attrs.src && m.caption, attrs.src && besidePhoto(m.credit)]), 'small')],
    profiles: [l(joined([meta, label]).replace(' · ', ' '), 'head')],
    quiz: [l(joined([meta, label]).replace(' · ', ' '), 'head'), l(m.intro, 'strong')],
    review: [l(meta, 'kick'), l(label, 'head'), l(joined([stars, m.extra]), 'small')],
    guide: [l(m.extra, 'kick'), l(joined([meta, label]).replace(' · ', ' '), 'head')],
    postcard: [l(joined([meta, label]).replace(' · ', ' '), 'head')],
    ads: [],
    menu: [l(label, 'head'), l(m.extra, 'small')],
  }[style as ReadingStyle] ?? [];
  const after = style === 'review' ? [l(m.verdictOn === false || !m.verdict ? '' : `Verdict: ${m.verdict}`, 'strong'), l(m.byline, 'small')] : style === 'postcard' ? String(m.address ?? '').split('\n').map((t) => l(t, 'intro')) : style === 'guide' && attrs.src ? [l(m.caption, 'small')] : [];
  return { before: before.filter((x) => x.t), after: after.filter((x) => x.t) };
}

/** Every photo a box holds, for whatever carries its files along (copies, the Resource Hub, printing). */
export const boxPhoto = (node: JSONContent): string => (node.type === 'textBox' || node.type === 'textBoxPart' ? String(node.attrs?.src ?? '') : '');

/** The label a word box is known by. */
export const WORD_BOX = 'Word box';
/** A word box with nothing in it yet: learners don't see it and it doesn't print. */
export const emptyWordBox = (node: JSONContent): boolean => {
  const has = (n: JSONContent): boolean => (n.type === 'text' ? !!n.text?.trim() : n.type === 'hardBreak' ? false : ['paragraph', 'heading', 'bulletList', 'orderedList', 'listItem', 'textBox'].includes(n.type ?? '') ? (n.content ?? []).some(has) : true);
  return node.type === 'textBox' && String(node.attrs?.label ?? '').trim() === WORD_BOX && !has(node);
};
