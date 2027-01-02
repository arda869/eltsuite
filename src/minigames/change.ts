import type { JSONContent } from '@tiptap/core';
import { answerOf } from './classicRules';
import { aboutAt, cutLine, partsIn, pictureAt, richLine, withPicture, withWords, type About, type Side } from './dress';
import { MINI_GAMES, miniLabels, miniName, type MiniGame, type MiniItem, type MiniKind } from './model';

// Changing game. What a line holds differs from game to game: a word and its clue, a question with its answers, a sentence
// with its mistakes. So a line is turned into what the next game asks for, and only what still means something there comes
// along. The rest is kept out of sight, and is back when the teacher changes back:
// - kept, on a line: the same line as it was typed for the games that share its word (or its sentence).
// - aside, on the game: the whole list, where the next game needs something else altogether.
// Nothing here is played or shown: playable() leaves both out.

/** Games that read a line the same way. */
export type Column = 'clue' | 'quiz' | 'prompt' | 'group' | 'alike' | 'beats' | 'thing' | 'order' | 'mend' | 'set' | 'topic';
/** Lists that have a word (or a sentence) in common, so a line can go from one to the other. */
export type World = 'words' | 'sentences' | 'sets' | 'topics';
const COLUMN: Record<MiniKind, Column> = { bridge: 'clue', popup: 'clue', maze: 'clue', balloon: 'clue', fruit: 'clue', track: 'quiz', ladder: 'quiz', double: 'quiz', noughts: 'prompt', sort: 'group', safari: 'alike', drums: 'beats', missing: 'thing', train: 'order', echo: 'order', bugs: 'mend', odd: 'set', potato: 'topic' };
/** What the second column of a game is. */
export const columnOf = (k: MiniKind): Column => COLUMN[k];
const WORLD: Partial<Record<Column, World>> = { order: 'sentences', mend: 'sentences', set: 'sets', topic: 'topics' };
const worldOf = (k: MiniKind): World => WORLD[COLUMN[k]] ?? 'words';
export type Kept = Partial<Record<Column, MiniItem>>;
export type Aside = Partial<Record<World, { game: MiniKind; items: MiniItem[] }>>;

// A line, as what it says -------------------------------------------------------------------------

/** Some words with their formatting and their picture. */
type Part = { w: string; nodes?: JSONContent[]; pic?: string; about?: About };
/** The right answer, what is asked, and the wrong answers. Left out: this game doesn't say. */
type Said = { right: Part; ask?: Part; wrong?: Part[] };
const NONE: Part = { w: '' };
const has = (p?: Part) => !!p && !!(p.w || p.pic);
const bare = ({ kept, ...it }: MiniItem): MiniItem => it;
const filled = (it: MiniItem) => !!(it.w.trim() || it.c.trim() || it.p?.some(Boolean) || it.cp?.some(Boolean));

/** The parts of a field, cut at “|” or whole. */
function partsOf(it: MiniItem, side: Side, cut?: RegExp): Part[] {
  const line = richLine(it, side), nodes = line && cutLine(line, cut ?? /\uE001/);
  return (cut ? it[side].split(cut) : [it[side]]).map((x, k) => {
    const pic = pictureAt(it, side, k), about = aboutAt(it, side, k), w = x.trim();
    return { w: w.replace(/^\*\s*/, ''), ...(nodes?.[k]?.length && !w.startsWith('*') ? { nodes: nodes[k] } : {}), ...(pic ? { pic, about } : {}) };
  });
}
function put(it: MiniItem, side: Side, parts: Part[]): MiniItem {
  const text = (w: string): JSONContent[] => (w ? [{ type: 'text', text: w }] : []);
  const doc = parts.some((p) => p.nodes) ? { type: 'doc', content: [{ type: 'paragraph', content: parts.flatMap((p, i) => [...(i ? text(' | ') : []), ...(p.nodes ?? text(p.w))]) }] } : null;
  return parts.reduce((now, p, k) => (p.pic ? withPicture(now, side, k, p.pic, p.about) : now), withWords(it, side, parts.map((p) => p.w).join(' | '), doc));
}
/** Something to say aloud (“Talk about your family”) is asked; a word typed on its own is the word. */
const isAsked = (w: string) => /[…?]|_{2,}|\.{3}/.test(w) || w.trim().split(/\s+/).length > 3;

function read(it: MiniItem, col: Column): Said {
  if (col === 'clue') return { right: partsOf(it, 'w')[0], ask: partsOf(it, 'c')[0] };
  if (col === 'quiz') { const [right, ...wrong] = partsOf(it, 'w', /\|/); return { right, ask: partsOf(it, 'c')[0], wrong: wrong.filter(has) }; }
  if (col === 'prompt') {
    const ask = partsOf(it, 'w')[0], { how, right } = answerOf(it.c);
    if (how === 'say') return isAsked(ask.w) || !ask.w ? { right: NONE, ask } : { right: ask, ask: NONE };
    if (how === 'type') return { right: right.length > 1 ? { w: right[0] ?? '' } : partsOf(it, 'c')[0], ask };
    const all = partsOf(it, 'c', /\|/).filter(has), at = all.findIndex((p) => p.w === right[0]);
    return { right: all[at] ?? NONE, ask, wrong: all.filter((p, k) => k !== at && !right.includes(p.w)) };
  }
  return { right: partsOf(it, 'w')[0] };
}
const NEW: MiniItem = { w: '', c: '' }, ASKS: Column[] = ['quiz', 'clue', 'prompt'];
function write({ right, ask = NONE, wrong = [] }: Said, col: Column, groups = false): MiniItem {
  const word = put(NEW, 'w', [right]);
  if (col === 'clue' || (col === 'group' && groups)) return put(word, 'c', [ask]);
  if (col === 'quiz') return put(put(NEW, 'w', [right, ...wrong.slice(0, 3)]), 'c', [ask]);
  if (col === 'prompt') return !has(ask) ? word : !has(right) ? put(NEW, 'w', [ask]) : put(put(NEW, 'w', [ask]), 'c', [right, ...wrong]);
  return word;
}
const same = (a: Part, b: Part) => a.w === b.w && (a.pic ?? '') === (b.pic ?? '') && JSON.stringify(a.nodes ?? 0) === JSON.stringify(b.nodes ?? 0);

/** What was typed for this column, with whatever the teacher has changed since. */
function renewed(had: MiniItem, now: MiniItem, from: Column, to: Column): MiniItem {
  if (WORLD[to] === 'sentences') return had.w === now.w ? had : withWords(had, 'w', now.w, now.rich?.w);
  const was = read(had, to), is = read(now, from);
  const right = !same(was.right, is.right), ask = !!was.ask && !!is.ask && !same(was.ask, is.ask), wrong = !!was.wrong && !!is.wrong && !(was.wrong.length === is.wrong.length && was.wrong.every((p, i) => same(p, is.wrong![i])));
  if (!right && !ask && !wrong) return had;
  if (to === 'clue' || to === 'quiz' || to === 'prompt') return write({ right: is.right, ask: is.ask ?? was.ask, wrong: is.wrong ?? was.wrong }, to);
  const c = put(NEW, 'w', [is.right]); // the group, the similar words and the stress stay with the word
  return { ...withWords(c, 'c', had.c, had.rich?.c), ...(had.cp ? { cp: had.cp } : {}), ...(had.about ? { about: { ...Object.fromEntries(Object.entries(had.about).filter(([k]) => k[0] === 'c')), ...c.about } } : {}) };
}
function turn(it: MiniItem, a: MiniKind, b: MiniKind, groups = false): MiniItem {
  const from = COLUMN[a], to = COLUMN[b]; if (from === to) return it;
  const now = bare(it), { [to]: had, ...rest } = it.kept ?? {}, others: Kept = rest, kept: Kept = { ...others, ...(filled(now) ? { [from]: now } : {}) };
  // Words alone, on their way to a game that asks: the clue or question they had before comes along.
  const asked = !had && ASKS.includes(to) && !ASKS.includes(from) ? ASKS.find((k) => others[k]) : undefined;
  const next = had ? renewed(had, now, from, to) : asked ? write(read(renewed(others[asked]!, now, from, asked), asked), to) : WORLD[to] === 'sentences' ? withWords(NEW, 'w', now.w, now.rich?.w) : write(read(now, from), to, groups);
  return Object.keys(kept).length ? { ...next, kept } : next;
}
/** Clues that are really groups: two to four of them, each on two words or more. */
function grouped(items: MiniItem[], k: MiniKind): boolean {
  if (COLUMN[k] !== 'clue') return false;
  const all = new Map<string, number>(); for (const i of items) if (i.w.trim()) { const g = i.c.trim().toLowerCase(); all.set(g, (all.get(g) ?? 0) + 1); }
  return all.size > 1 && all.size < 5 && [...all].every(([g, n]) => g && n > 1);
}
const turnAll = (items: MiniItem[], a: MiniKind, b: MiniKind) => { const groups = grouped(items, a); return items.map((i) => turn(i, a, b, groups)); };

// Another kind of list ----------------------------------------------------------------------------

const count = (s: string) => s.trim().split(/\s+/).filter(Boolean).length, GAP = /_{2,}|\.{3,}|…/g;
const things = (it: MiniItem) => partsIn('odd', 'w', it), CUT = (w: string) => (w.includes('|') ? /\|/ : /,/);
/** A set for Odd one out: three things or more, one of them with a star. */
const isSet = (w: string) => { const all = w.split(CUT(w)).filter((x) => x.trim()); return all.length > 2 && all.some((x) => x.trim().startsWith('*')); };
/** The one that doesn’t belong is the answer, its reason is what is asked, and the others are the wrong answers. */
function fromSet(it: MiniItem, b: MiniKind): MiniItem[] {
  const all = partsOf(it, 'w', CUT(it.w)), odd = it.w.split(CUT(it.w)).findIndex((x) => x.trim().startsWith('*'));
  if (b === 'missing') return things(it).map(({ k }) => put(NEW, 'w', [all[k]]));
  if (odd < 0) return [];
  const why = it.c.split(/\s+\/\s+|\s*;\s*/)[0].trim(), quiz = write({ right: all[odd], ask: { w: why || 'Which one doesn’t belong?' }, wrong: all.filter((p, k) => k !== odd && has(p)) }, 'quiz');
  return [turn(why || ['quiz', 'prompt'].includes(COLUMN[b]) ? quiz : { ...quiz, c: '' }, 'ladder', b)];
}
/** What of a list still means something in a game that needs another kind of list. */
function across(items: MiniItem[], a: MiniKind, b: MiniKind): MiniItem[] {
  const to = worldOf(b);
  if (worldOf(a) === 'sets') return to === 'words' ? items.flatMap((i) => fromSet(bare(i), b)) : [];
  if (worldOf(a) === 'sentences') return to === 'words' ? items.filter((i) => i.w.trim() && count(i.w) < 3).map((i) => turn(COLUMN[a] === 'order' ? bare(i) : { ...bare(i), c: '' }, 'bridge', b)) : [];
  if (worldOf(a) === 'topics') return [];
  return items.flatMap((i): MiniItem[] => {
    const { right, ask } = read(bare(i), COLUMN[a]);
    if (to === 'topics') return has(right) || has(ask) ? [put(NEW, 'w', [has(right) ? right : ask!])] : [];
    if (to === 'sets') return isSet(i.w) ? [bare(i)] : [];
    // “She … a doctor” and “is” make a sentence. A sentence typed in another game is one already.
    const whole = ask && ask.w.match(GAP)?.length === 1 && right.w ? ask.w.replace(GAP, right.w) : right.w;
    return count(whole) > 2 ? [{ w: whole, c: whole === right.w && COLUMN[b] === 'order' ? ask?.w ?? '' : '' }] : [];
  });
}

const words = (items: MiniItem[]) => JSON.stringify(items.map((i) => [i.w, i.c, i.p ?? 0, i.cp ?? 0]));
/** The game with its lines ready for another one. Changing back loses nothing. */
export function changeGame(g: MiniGame, to: MiniKind): MiniGame {
  if (g.game === to) return g;
  const f = worldOf(g.game), t = worldOf(to), { aside: was, ...rest } = g;
  if (f === t) return { ...g, game: to, items: turnAll(g.items, g.game, to) };
  const { [t]: back, ...others } = was ?? {}, aside: Aside = others;
  // A list that only came from the other one, and wasn’t changed, isn’t worth keeping: it can be made again.
  if (g.items.some(filled) && !(back && words(across(back.items, back.game, g.game)) === words(g.items))) aside[f] = { game: g.game, items: g.items };
  const items = back ? turnAll(back.items, back.game, to) : across(g.items, g.game, to).slice(0, 40);
  return { ...rest, game: to, items: items.length ? items : Array.from({ length: 4 }, () => ({ ...NEW })), ...(Object.keys(aside).length ? { aside } : {}) };
}
const NEEDS: Record<World, string> = { words: 'words', sentences: 'sentences', sets: 'sets of things', topics: 'topics' };
/** What to tell the teacher about a change that put something aside, or ''. */
export function changeSays(was: MiniGame, now: MiniGame): string {
  const had = was.items.filter(filled), here = now.items.filter(filled), name = miniName(now.game); if (!had.length) return '';
  if (!here.length) return `${name} needs ${NEEDS[worldOf(now.game)]}. What you typed for ${miniName(was.game)} is saved in case you change back.`;
  const [word, second] = miniLabels(now.game).map((x) => x.toLowerCase()), { optional, one } = MINI_GAMES.find((x) => x.k === now.game)!;
  if (!optional && !one && here.every((i) => !i.c.trim() && !i.cp?.some(Boolean)) && had.some((i) => i.c.trim())) return `${name} needs ${/s$/.test(second) ? '' : 'a '}${second} for each ${word}. What you typed for ${miniName(was.game)} is saved in case you change back.`;
  if (worldOf(was.game) !== worldOf(now.game) && here.length < had.length) return `Some lines don’t work in ${name}. They’re kept in case you change back.`;
  return '';
}

/** Lines saved for another game, before changing game turned them: shown and played as they are meant. The same list when there
 * is nothing to turn. */
export function meant(items: MiniItem[], game: MiniKind): MiniItem[] {
  const col = COLUMN[game]; if (col === 'set' || col === 'quiz' || !items.some((i) => unmeant(i, game))) return items;
  return items.flatMap((i) => (!unmeant(i, game) ? [i] : isSet(i.w) ? (worldOf(game) === 'words' ? fromSet(bare(i), game).map((x) => ({ ...x, kept: { ...x.kept, set: bare(i) } })) : []) : [turn(i, 'ladder', game)]));
}
/** Whether a line is written for another game: wrong answers beside the right one, or a set with its odd one marked. */
export const unmeant = (i: MiniItem, game: MiniKind) => { const col = COLUMN[game]; return col !== 'set' && col !== 'quiz' && (isSet(i.w) || (worldOf(game) === 'words' && col !== 'prompt' && i.w.includes('|'))); };
