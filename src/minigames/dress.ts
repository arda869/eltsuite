import type { JSONContent } from '@tiptap/core';
import type { MiniGame, MiniItem, MiniKind } from './model';

// How the words of a game are dressed: their formatting and their pictures. An item's own words (w, c) stay plain, and
// they are what is compared, said, searched and scored. What stands beside them is kept here:
// - rich.w, rich.c: the same words as a one-paragraph document with its marks, as a card of an activity keeps them. It is only
//   used while it says exactly the plain words, so a list changed anywhere else never shows old formatting.
// - p: a picture for each part of w, cp: for each part of c, by the part's place (went | goed | gone has three).
// - about: for a picture (“w0”, “c1”), what it shows, for somebody who can't see it, and whether its words stand with it.
// Everything is read through here, so nothing that was saved is ever shown without being checked first. Nothing is drawn here.

export type Side = 'w' | 'c';
export type About = { alt?: string; words?: boolean; /** Whose picture it is, when it came from a library that asks for that. */ credit?: string };
/** Words with their marks, their picture, or both. given: the game itself says when the picture is seen (Odd one out,
 * What’s missing, Track dash). late: these words are only shown like this once the item is over. */
export type Dress = { nodes?: JSONContent[]; pic?: string; alt?: string; only?: boolean; given?: boolean; late?: boolean; /** Late, but its picture gives nothing away, so it is there from the start. */ early?: boolean };
/** What can be seen of a dress now. over: the item is done. */
export const seenNow = (d: Dress | undefined, over = false): Dress | undefined => (!d?.late || over ? d : d.early && d.pic ? { pic: d.pic, alt: d.alt, only: d.only } : undefined);

// Reading what was saved ------------------------------------------------------------------------

const str = (v: unknown, most: number) => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '').slice(0, most);
const one = <T extends string>(v: unknown, all: readonly T[]): T => (all.includes(v as T) ? (v as T) : all[0]);
const colour = (v: unknown) => { const s = str(v, 20); return /^(#[0-9a-f]{6}|[a-z]{1,12})$/i.test(s) ? s : ''; };
const POS = ['above', 'below', 'inline'] as const, SHAPES = ['box', 'circle', 'pill', 'plain', 'mont'] as const;
/** The marks a word can have here, with nothing in them but what each needs. A link or a definition has no place on a sign. */
const MARKS: Record<string, (a: Record<string, unknown>) => Record<string, unknown> | null> = {
  bold: () => null, italic: () => null, underline: () => null, strike: () => null,
  textColor: (a) => ({ color: colour(a.color) || 'grey' }), highlight: (a) => ({ color: colour(a.color) || 'yellow' }),
  glabel: (a) => ({ text: str(a.text, 24), shape: one(a.shape, ['circle', 'box', 'pill', 'plain', 'mont']), tone: one(a.tone, ['accent', 'ink', 'soft']), at: one(a.at, POS) }),
  sstress: (a) => ({ l: one(a.l, ['strong', 'main', 'weak']), s: one(a.s, ['dot', 'size', 'caps', 'underline', 'box']) }),
  inton: (a) => ({ t: one(a.t, ['fall', 'rise', 'fallrise', 'risefall', 'level']), s: one(a.s, ['arrow', 'line']) }),
  speechSound: (a) => ({ k: one(a.k, ['drop', 'change', 'schwa']), s: one(a.s, ['cross', 'bracket']), to: str(a.to, 12) }),
};
const NODES: Record<string, (a: Record<string, unknown>) => Record<string, unknown>> = {
  // Never with its own sound: a word heard early would give an answer away.
  ipa: (a) => ({ text: str(a.text, 60).replace(/^\/|\/$/g, ''), accent: one(a.accent, ['RP', 'GA']), showAccent: a.showAccent === true, listen: 'off' }),
  stress: (a) => ({ syllables: (Array.isArray(a.syllables) ? a.syllables : []).slice(0, 12).map((s) => str(s, 24)), stressed: Math.max(0, Math.min(11, Math.round(Number(a.stressed)) || 0)), style: one(a.style, ['box', 'bold', 'big']) }),
  sym: (a) => ({ text: str(a.text, 24), shape: one(a.shape, SHAPES), tone: str(a.tone, 12).replace(/[^\w-]/g, '') || 'ink' }),
  plink: (a) => ({ k: one(a.k, ['link', 'j', 'w', 'r', 'pause', 'stop']), s: one(a.s, ['under', 'over']) }),
};
/** A saved document as one line of words and marks: only what is known, and never too much of it. */
export function cleanNodes(doc: unknown): JSONContent[] {
  const out: JSONContent[] = [];
  const walk = (n: JSONContent | null | undefined, deep: number) => {
    if (!n || typeof n !== 'object' || out.length >= 200 || deep > 6) return;
    if (n.type === 'text') {
      const text = str(n.text, 700); if (!text) return;
      const marks = (Array.isArray(n.marks) ? n.marks : []).slice(0, 12).flatMap((m) => { const read = MARKS[String(m?.type)]; if (!read || !Object.hasOwn(MARKS, String(m.type))) return []; const attrs = read((m.attrs ?? {}) as Record<string, unknown>); return [attrs ? { type: m.type, attrs } : { type: m.type }]; });
      out.push(marks.length ? { type: 'text', text, marks } : { type: 'text', text });
    } else if (n.type === 'hardBreak') out.push({ type: 'text', text: ' ' });
    else if (Object.hasOwn(NODES, String(n.type))) out.push({ type: n.type, attrs: NODES[n.type!]((n.attrs ?? {}) as Record<string, unknown>) });
    else if (Array.isArray(n.content)) n.content.forEach((c, i) => { if (n.type === 'doc' && i && out.length) out.push({ type: 'text', text: ' ' }); walk(c, deep + 1); });
  };
  walk(doc as JSONContent, 0);
  return out;
}
/** An address a picture can have: one of the game's own (media:…), a web address, or the picture itself. */
export const goodPicture = (v: unknown): string => (typeof v === 'string' && (/^media:[\w-]{1,150}$/.test(v) || (v.length <= 2000 && /^https?:\/\/[^\s"'<>]+$/.test(v)) || /^data:image\/(?!svg)[\w.+-]+;base64,/.test(v) || (/^\/(?!\/)[\w./-]{1,300}$/.test(v))) ? v : '');

// Words --------------------------------------------------------------------------------------------

/** What a node says in plain words. A symbol and a linking mark say nothing: they are only looked at. */
const says = (n: JSONContent) => (n.type === 'text' ? n.text ?? '' : n.type === 'stress' ? (n.attrs!.syllables as string[]).join('') : n.type === 'ipa' ? `/${n.attrs!.text}/` : '');
const SPLIT = /[|,;]/;
/** The words of a line, each node with what it adds to them. A pronunciation counts only where it stands alone (“/ʃɪp/”): beside its
 * word (“ship /ʃɪp/”) it is there to be looked at, so the word is still what is spelled, typed and said. */
function spoken(nodes: JSONContent[]): string[] {
  const out = nodes.map(says); let from = 0;
  const settle = (to: number, has: boolean) => { if (has) for (let i = from; i < to; i++) if (nodes[i].type === 'ipa') out[i] = ''; };
  let words = false;
  nodes.forEach((n, i) => { if (n.type === 'ipa') return; const last = out[i].split(SPLIT); if (last.length > 1) { settle(i, words || !!last[0].trim()); from = i; words = !!last[last.length - 1].trim(); } else if (last[0].trim()) words = true; });
  settle(nodes.length, words); return out;
}
const tidy = (s: string) => s.replace(/\s+/g, ' ').trim();
/** The plain words of a line with its marks: what is kept in w or c. */
export const plainOf = (nodes: JSONContent[]) => tidy(spoken(nodes).join(''));
/** The same, for what an editor holds. */
export const docWords = (doc: unknown) => plainOf(cleanNodes(doc));
const marked = (nodes: JSONContent[]) => nodes.some((n) => n.type !== 'text' || !!n.marks?.length);
/** The formatting of an item's words, or null: when there is none, or when the plain words have changed since. */
export function richLine(it: MiniItem, side: Side): JSONContent[] | null {
  const doc = it.rich?.[side]; if (!doc) return null;
  const nodes = cleanNodes(doc); return marked(nodes) && plainOf(nodes) === tidy(it[side]) ? nodes : null;
}
/** A line cut where `at` cuts its words, every part with its place, the empty ones too. */
export function cutLine(nodes: JSONContent[], at: RegExp): JSONContent[][] {
  const said = spoken(nodes), raw = said.join(''), out: JSONContent[][] = [], every = new RegExp(at.source, 'g'); let from = 0;
  for (const m of [...raw.matchAll(every), null]) { out.push(slice(nodes, said, from, m ? m.index! : raw.length)); if (m) from = m.index! + m[0].length; }
  return out;
}
function slice(nodes: JSONContent[], said: string[], a: number, b: number): JSONContent[] {
  const raw = said.join('').slice(a, b); a += raw.length - raw.trimStart().length; b = Math.max(a, b - (raw.length - raw.trimEnd().length));
  const out: JSONContent[] = []; let i = 0;
  nodes.forEach((n, k) => {
    const from = i, to = (i += said[k].length);
    if (n.type === 'text') { const t = n.text!.slice(Math.max(0, a - from), Math.max(0, b - from)); if (t) out.push({ ...n, text: t }); } else if (from >= a && to <= b) out.push(n);
  });
  return out;
}
/** The star that marks an odd one is for the teacher, never on the sign. */
const unstar = (nodes: JSONContent[]) => { const first = nodes.findIndex((n) => n.type === 'text'); if (first < 0) return nodes; const t = nodes[first].text!.replace(/^\s*\*\s*/, ''); return nodes.flatMap((n, i) => (i !== first ? [n] : t ? [{ ...n, text: t }] : [])); };

// What each game shows -------------------------------------------------------------------------------

/** Where a field of a game can hold a picture. part: each of its parts can have one, cut here. */
export type Place = { cut?: RegExp; /** The game shows it by itself, without its words unless the teacher says so. */ alone?: true };
const WHOLE: Place = {}, PARTS = /\|/, LIST = /[,;/\n]+/;
const PICTURES: Partial<Record<MiniKind, Partial<Record<Side, Place>>>> = {
  bridge: { c: WHOLE }, popup: { w: WHOLE, c: WHOLE }, maze: { w: WHOLE, c: WHOLE }, balloon: { w: WHOLE, c: WHOLE }, fruit: { w: WHOLE, c: WHOLE }, sort: { w: WHOLE, c: WHOLE },
  track: { w: { cut: PARTS, alone: true }, c: WHOLE }, ladder: { w: { cut: PARTS, alone: true }, c: WHOLE }, double: { w: { cut: PARTS, alone: true }, c: WHOLE }, safari: { w: WHOLE, c: { cut: LIST } }, drums: { w: WHOLE }, potato: { w: WHOLE }, train: { c: WHOLE }, echo: { c: WHOLE }, bugs: { w: WHOLE },
  noughts: { w: WHOLE, c: { cut: PARTS } }, odd: { w: { cut: /[,|]/, alone: true } }, missing: { w: { alone: true } },
};
/** Whether a picture can stand in this field of this game, and how. */
export const pictureIn = (k: MiniKind, side: Side): Place | null => PICTURES[k]?.[side] ?? null;
const oddCut = (w: string) => (w.includes('|') ? /\|/ : /,/);
const cutOf = (k: MiniKind, side: Side, it: MiniItem): RegExp | undefined => (k === 'odd' && side === 'w' ? oddCut(it.w) : k === 'noughts' && side === 'c' && !it.c.includes('|') ? undefined : pictureIn(k, side)?.cut);
/** The parts of a field that can each have a picture, as they are typed: their words, and their place. One when it has no parts. */
export function partsIn(k: MiniKind, side: Side, it: MiniItem): { w: string; k: number }[] {
  const cut = cutOf(k, side, it); if (!cut) return [{ w: tidy(it[side]), k: 0 }];
  return it[side].split(cut).map((x, i) => ({ w: x.trim().replace(/^\*\s*/, ''), k: i })).filter((x) => x.w);
}
export const picturesOf = (it: MiniItem, side: Side) => (side === 'w' ? it.p : it.cp);
export const pictureAt = (it: MiniItem, side: Side, k = 0) => goodPicture(picturesOf(it, side)?.[k]);
export const aboutAt = (it: MiniItem, side: Side, k = 0): About => { const a = it.about?.[side + k]; return { ...(str(a?.alt, 200) ? { alt: str(a!.alt, 200) } : {}), ...(typeof a?.words === 'boolean' ? { words: a.words } : {}), ...(str(a?.credit, 300) ? { credit: str(a!.credit, 300) } : {}) }; };
/** An item with this picture in this place, or without one ('' or nothing), and what is said about it. */
export function withPicture(it: MiniItem, side: Side, k: number, src: string, about: About = {}): MiniItem {
  const { p, cp, about: had, ...rest } = it, was = side === 'w' ? p : cp, list = Array.from({ length: Math.max(k + 1, was?.length ?? 0) }, (_, i) => (i === k ? src : was?.[i] ?? '')), all = { ...had };
  delete all[side + k]; if (src && Object.keys(about).length) all[side + k] = about;
  const w = side === 'w' ? list : p, c = side === 'c' ? list : cp;
  return { ...rest, ...(w?.some(Boolean) ? { p: w } : {}), ...(c?.some(Boolean) ? { cp: c } : {}), ...(Object.keys(all).length ? { about: all } : {}) };
}
/** A document as short as a field may be, its marks kept. */
export function shortDoc(doc: JSONContent, most: number): JSONContent {
  let left = most; const cut = (n: JSONContent): JSONContent[] => { if (left <= 0) return []; if (n.type === 'text') { const text = n.text!.slice(0, left); left -= text.length; return [{ ...n, text }]; } if (n.content) return [{ ...n, content: n.content.flatMap(cut) }]; const long = says({ ...n, attrs: { ...n.attrs, syllables: n.attrs?.syllables ?? [] } }).length; if (long > left) return []; left -= long; return [n]; };
  return cut(doc)[0] ?? { type: 'doc', content: [{ type: 'paragraph' }] };
}
/** An item with these words in a field, and their formatting when they have some. */
export function withWords(it: MiniItem, side: Side, words: string, doc?: JSONContent | null): MiniItem {
  const { rich, ...rest } = it, next = { ...rich }; if (doc) next[side] = doc; else delete next[side];
  return { ...rest, [side]: words, ...(next.w || next.c ? { rich: next } : {}) };
}
/** What a field is typed in: the document kept beside its words, or null when the words have changed since. */
export const keptDoc = (it: MiniItem, side: Side): JSONContent | null => { const doc = it.rich?.[side]; return doc && plainOf(cleanNodes(doc)) === tidy(it[side]) ? doc : null; };
/** A field of answers with the sign “|” between them, a document for each place, as they were typed. */
function placesOf(it: MiniItem): JSONContent[][] | null {
  const doc = keptDoc(it, 'w'); if (!doc) return null;
  const out: JSONContent[][] = [[]];
  for (const n of (doc.content ?? []).flatMap((p) => p.content ?? [])) {
    if (n.type !== 'text') { out[out.length - 1].push(n); continue; }
    n.text!.split('|').forEach((text, i) => { if (i) out.push([]); if (text) out[out.length - 1].push({ ...n, text }); });
  }
  const trim = (nodes: JSONContent[], end: boolean) => { const at = end ? nodes.length - 1 : 0, n = nodes[at]; if (n?.type !== 'text') return nodes; const text = n.text!.replace(end ? / $/ : /^ /, ''); return text === n.text ? nodes : nodes.flatMap((x, i) => (i !== at ? [x] : text ? [{ ...n, text }] : [])); };
  return out.map((n, i) => { const from = i ? trim(n, false) : n; return i < out.length - 1 ? trim(from, true) : from; });
}
const paragraph = (content: JSONContent[]): JSONContent => ({ type: 'doc', content: [{ type: 'paragraph', ...(content.length ? { content } : {}) }] });
/** What one answer is typed in, with its marks, or null when it has none. */
export const placeDoc = (it: MiniItem, k: number): JSONContent | null => { const n = placesOf(it)?.[k]; return n && marked(n) ? paragraph(n) : null; };
/** An item with this answer in its place, the marks of every answer kept. `join`: how plain answers are written in a line. */
export function withPlace(it: MiniItem, k: number, words: string, doc: JSONContent | null | undefined, join: (w: string, k: number, v: string) => string): MiniItem {
  const w = join(it.w, k, words), had = placesOf(it); if (!doc && !had) return withWords(it, 'w', w);
  const plain = w.split('|').map((x) => x.trim()), all = plain.map((t, i): JSONContent[] => (i === k ? doc ? (doc.content ?? []).flatMap((p) => p.content ?? []).map((n) => (n.type === 'text' ? { ...n, text: n.text!.replace(/\|/g, '/') } : n)) : t ? [{ type: 'text', text: t }] : [] : had?.[i] ?? (t ? [{ type: 'text', text: t }] : [])));
  const line = all.flatMap((n, i): JSONContent[] => [...(i ? [{ type: 'text', text: ' | ' }] : []), ...n]);
  return withWords(it, 'w', w, marked(cleanNodes(paragraph(line))) ? paragraph(line) : null);
}
/** A set with this thing marked as the odd one, or no longer, its formatting kept. */
export function markOdd(it: MiniItem, k: number): MiniItem {
  const cut = oddCut(it.w), join = it.w.includes('|') ? ' | ' : ', ', on = (x: string) => x.trim().startsWith('*'), parts = it.w.split(cut), w = parts.map((x, i) => (i === k ? (on(x) ? '' : '*') + x.trim().replace(/^\*\s*/, '') : x.trim())).join(join), line = richLine(it, 'w');
  if (!line) return withWords(it, 'w', w);
  const star = (n: JSONContent[], i: number): JSONContent[] => (i !== k ? n : on(parts[i]) ? unstar(n) : [{ type: 'text', text: '*' }, ...n]);
  const doc = { type: 'doc', content: [{ type: 'paragraph', content: cutLine(line, cut).flatMap((n, i) => [...(i ? [{ type: 'text', text: join }] : []), ...star(n, i)]) }] };
  return withWords(it, 'w', w, plainOf(cleanNodes(doc)) === tidy(w) ? doc : null);
}
/** What stands beside an item's words, for a copy of it whose words were tidied. */
export const besideWords = (it: MiniItem): Partial<MiniItem> => ({ ...(it.p?.some(Boolean) ? { p: it.p } : {}), ...(it.cp?.some(Boolean) ? { cp: it.cp } : {}), ...(it.about && Object.keys(it.about).length ? { about: it.about } : {}), ...(it.rich && (it.rich.w || it.rich.c) ? { rich: it.rich } : {}) });
/** The games whose second column is a clue, which a picture can stand for on its own. */
const CLUED: MiniKind[] = ['bridge', 'popup', 'maze', 'balloon', 'fruit', 'track', 'ladder', 'double', 'train', 'echo'];
/** Several answers typed together in the first column, the right one first. */
const LISTED: MiniKind[] = ['track', 'ladder', 'double'];
/** Its clue is a picture, with or without words. */
export const picturedClue = (it: MiniItem, k?: MiniKind) => (!k || CLUED.includes(k)) && !!pictureAt(it, 'c');

const GAPS = /\uE000|_{2,}|\.{3,}|…/g;
const keyOf = (text: string) => tidy(text.replace(GAPS, '…'));
/** Marks on one answer only, among those a teacher gave together, would point at it. So they are shown when each has some, and none
 * otherwise; the same for pictures. */
function fair(all: Dress[]): Dress[] {
  const marks = all.every((d) => d.nodes), pics = all.every((d) => d.pic);
  return all.map((d) => ({ ...(marks ? { nodes: d.nodes } : {}), ...(pics || d.given ? { pic: d.pic, alt: d.alt, only: d.only } : {}), ...(d.given ? { given: true } : {}), ...(d.late ? { late: true } : {}) }));
}
/** The fields of a line whose own answers don't all have the formatting, or the pictures, that some of them have. */
export function unfair(k: MiniKind, it: MiniItem): '' | 'formatting' | 'pictures' {
  const sets = choicesIn(k, it).map((s) => s.map((x) => x.d)); let out: '' | 'formatting' | 'pictures' = '';
  for (const s of sets) { if (s.length < 2) continue; if (s.some((d) => d.nodes) && !s.every((d) => d.nodes)) out = 'formatting'; if (s.some((d) => d.pic) && !s.every((d) => d.pic) && k !== 'odd') out = 'pictures'; }
  return out;
}
// Marks or a picture on one answer only would point at it, so they wait until every answer has some.
export const UNFAIR: Record<string, string> = { '': '', formatting: 'Format every answer here, or learners won’t see it. If only one answer is formatted, it gives the answer away.', pictures: 'Give every answer here a picture, or learners won’t see any. A picture on only one answer gives the answer away.' };
type Said = { w: string; d: Dress };
/** The parts of a field, each with how it is dressed. */
function dressed(k: MiniKind, side: Side, it: MiniItem, cut = cutOf(k, side, it)): Said[] {
  const line = richLine(it, side), place = pictureIn(k, side), marks = line && (cut ? cutLine(line, cut) : [cutLine(line, /\uE001/)[0]]), parts = cut ? it[side].split(cut) : [it[side]];
  return parts.flatMap((x, i): Said[] => {
    const w = tidy(x.replace(/^\s*\*\s*/, '')), nodes = marks?.[i] && unstar(marks[i]), pic = place ? pictureAt(it, side, i) : '', { alt, words } = aboutAt(it, side, i);
    if (!w && !(pic && !cut)) return [];
    return [{ w, d: { ...(nodes && marked(nodes) ? { nodes } : {}), ...(pic ? { pic, ...(alt ? { alt } : {}), ...((place!.alone ? words !== true : words === false) || !w ? { only: true } : {}) } : {}), ...(place?.alone ? { given: true } : {}) } }];
  });
}
/** The answers a teacher gave together, to choose between. */
function choicesIn(k: MiniKind, it: MiniItem): Said[][] {
  if (LISTED.includes(k) || k === 'odd') return [dressed(k, 'w', it)];
  if (k === 'noughts') return it.c.includes('|') ? [dressed(k, 'c', it)] : [];
  if (k === 'safari') return [[...dressed(k, 'w', it), ...dressed(k, 'c', it)]];
  return [];
}
/** Words that would give an answer away, or are the answer, until the item is over. */
const LATE: MiniKind[] = ['bridge', 'drums', 'train', 'echo', 'bugs'];

/** How the words of one game are dressed, looked up by the words themselves: whatever shows some asks here, and gets nothing for
 * plain ones. A question, a sign, a button and a line of the results all find the same. */
export type Wardrobe = { w: (text: string) => Dress | undefined; c: (text: string) => Dress | undefined; any: (text: string) => Dress | undefined; /** Every picture in it. */ pics: string[] };
export function wardrobeOf(game: Pick<MiniGame, 'game' | 'items'>): Wardrobe | null {
  const k = game.game, items = (game.items ?? []).filter((i) => i && (i.rich || i.p || i.cp)).map((i) => ({ ...i, w: String(i.w ?? ''), c: String(i.c ?? '') })); if (!items.length) return null;
  const maps = { w: new Map<string, Dress>(), c: new Map<string, Dress>() }, late = LATE.includes(k);
  const hang = (side: Side, list: Said[]) => { for (const { w, d } of list) { const key = keyOf(w); if (key && (d.nodes || d.pic) && !maps[side].has(key)) maps[side].set(key, d); } };
  for (const it of items) {
    // Answers that stand together are the first to be hung, so what is fair for them is what is found.
    for (const s of choicesIn(k, it)) hang(k === 'noughts' ? 'c' : 'w', s.length > 1 ? fair(s.map((x) => x.d)).map((d, i) => ({ w: s[i].w, d })) : s);
    if (k === 'odd') { hang('c', dressed(k, 'c', it, /\s+\/\s+|\s*;\s*/)); continue; }
    if (!LISTED.includes(k) && k !== 'safari') hang('w', dressed(k, 'w', it, k === 'train' || k === 'echo' || k === 'bugs' ? /\s+\/\s+/ : k === 'noughts' || k === 'missing' || k === 'sort' || k === 'potato' ? undefined : /\|/).slice(0, k === 'noughts' ? undefined : 1).map((x) => ({ w: x.w, d: late ? { ...x.d, late: true, ...(k === 'drums' ? { early: true } : {}) } : x.d })));
    if (!(k === 'noughts' && it.c.includes('|')) && k !== 'safari') hang('c', dressed(k, 'c', it).map((x) => (k === 'bugs' ? { w: x.w, d: { ...x.d, late: true } } : x)));
    // Hot potato reads its topic and its example in one line.
    if (k === 'potato') { const [w] = dressed(k, 'w', it), [c] = dressed(k, 'c', it); if (w && c && (w.d.nodes || c.d.nodes || w.d.pic)) hang('w', [{ w: `${w.w} (${c.w}…)`, d: { ...w.d, nodes: [...(w.d.nodes ?? [{ type: 'text', text: w.w }]), { type: 'text', text: ' (' }, ...(c.d.nodes ?? [{ type: 'text', text: c.w }]), { type: 'text', text: '…)' }] } }]); }
  }
  const w = (t: string) => maps.w.get(keyOf(t)), c = (t: string) => maps.c.get(keyOf(t));
  if (!maps.w.size && !maps.c.size && !items.some((i) => picturedClue(i, k))) return null;
  return { w, c, any: (t) => w(t) ?? c(t), pics: [...new Set([...items.flatMap((i) => [...(pictureIn(k, 'w') ? i.p ?? [] : []), ...(pictureIn(k, 'c') ? i.cp ?? [] : [])]).map(goodPicture)].filter(Boolean))] };
}
/** The dress of a clue that is a picture alone: it has no words to be found by. */
export const clueOf = (game: MiniKind, it: MiniItem): Dress | undefined => { if (!CLUED.includes(game)) return undefined; const pic = pictureAt(it, 'c'), { alt } = aboutAt(it, 'c'); return pic ? { pic, alt: alt || 'Picture clue', only: true } : undefined; };
/** How the question of this very item is dressed: two items can ask “What is it?” of different pictures, so it isn't looked up by its words.
 * Anything else the game says there (“She is a chef.”, once it is right) is. */
export function askedOf(game: MiniKind, it: MiniItem, text: string, look: Wardrobe | null): Dress | undefined {
  const t = keyOf(text); if (!t && !it.w) return undefined;
  if (CLUED.includes(game) && t === keyOf(it.c)) return (t ? dressed(game, 'c', it).find((x) => x.d.nodes || x.d.pic)?.d : undefined) ?? (t ? undefined : clueOf(game, it));
  // A picture alone as the question, where the game has words of its own to say what to do (Sentence train): both are shown.
  if (game === 'train' && !it.c.trim()) { const d = clueOf(game, it); if (d) return { pic: d.pic, alt: d.alt }; }
  if (['sort', 'potato', 'noughts'].includes(game) && t === keyOf(it.w)) { const d = dressed(game, 'w', it)[0]?.d; if (d?.nodes || d?.pic) return d; }
  return look?.any(text);
}
/** How far the marks of a line stand over or under it: not at all, a little (a dot, an arrow), or as far as a label. */
export const raised = (nodes?: JSONContent[]): 0 | 1 | 2 => { let n: 0 | 1 | 2 = 0; for (const x of nodes ?? []) { for (const m of x.marks ?? []) { if (m.type === 'glabel' && m.attrs?.at !== 'inline') return 2; if (m.type === 'inton' || (m.type === 'sstress' && m.attrs?.s === 'dot') || (m.type === 'speechSound' && m.attrs?.k !== 'drop')) n = 1; } if (x.type === 'plink' && /^[jwr]$/.test(x.attrs?.k)) n = 1; } return n; };
/** What a picture says to somebody who can't see it: its own description, or the words it stands for. */
export const altOf = (d: Dress, text: string) => (d.only ? d.alt || text : d.alt || '');
/** Who made the pictures of a game, each one once, when they came from a library that asks for that. */
export const creditsOf = (game: Pick<MiniGame, 'items'>): string[] => [...new Set((game.items ?? []).flatMap((it) => (it ? (['w', 'c'] as const).flatMap((side) => (picturesOf(it, side) ?? []).map((_, k) => (pictureAt(it, side, k) ? aboutAt(it, side, k).credit ?? '' : ''))) : [])).filter(Boolean))];
