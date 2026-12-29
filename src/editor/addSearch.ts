import { norm, tokens } from '../search/engine';
import { ADD_CARDS, ADD_GOTO, addName, groupOf, liveKinds, realKinds, startKinds, type AddCard, type AddGoTo, type AddGroupId, type AddKind } from './addCatalogue';
import { PLAY_WAY_NAME } from '../lib/playWays';

// Search in the Add window and the "/" menu (SOW-016 item 7), with the words and rules of Search
// everything (src/search/engine.ts): every word must be found, at the start of a word or inside a
// longer one, names count more than other words, accents and case don't matter. It reads names,
// kinds, the words teachers use (with every old name), the tags and the one line. A thing whose name
// is exactly what was typed comes first, then names that start with it, then the rest. Small words are
// skipped, plurals match, and when nothing matches one wrong letter is forgiven; after that
// the nearest matches are listed. Nothing typed is kept.

export type AddHit =
  | { type: 'card'; card: AddCard; kind?: AddKind; key: string; score: number; also?: string; group: AddGroupId }
  | { type: 'goto'; goto: AddGoTo; score: number; group: AddGroupId }
  | { type: 'own'; own: OwnGame; key: string; score: number; group: AddGroupId };
/** One of the teacher's own minigames, as the search needs it. */
export type OwnGame = { id: string; title: string };

export type AddFound = { hits: AddHit[]; didYouMean?: string; notHere: AddCard[]; words: string[]; /** Not every word was found: these are the nearest. */ nearest?: true };

const SMALL = new Set(['in', 'a', 'an', 'the', 'for', 'with', 'of', 'to', 'and', 'on', 'at', 'my', 'some', 'into']);
const singular = (t: string) => (t.length > 3 && /(x|ch|sh)es$/.test(t) ? t.slice(0, -2) : t.length > 3 && t.endsWith('ies') ? t.slice(0, -3) + 'y' : t.length > 3 && t.endsWith('s') && !t.endsWith('ss') ? t.slice(0, -1) : t);
/** The words of a query that count: no leading “/”, no small words, plurals made singular. */
export const queryWords = (q: string) => tokens(q.replace(/^\s*\/+/, '')).filter((t) => !SMALL.has(t)).map(singular);

const wordAt = (hay: string, t: string) => {
  let i = hay.indexOf(t);
  while (i >= 0) {
    if (i === 0 || !/[\p{L}\p{N}]/u.test(hay[i - 1])) return i;
    i = hay.indexOf(t, i + 1);
  }
  return -1;
};

// What was typed against a name, every word of both: the name itself, a name that starts so, or neither.
const plain = (s: string) => norm(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const nameRank = (typed: string, ...names: string[]) => Math.max(0, ...names.map(plain).map((n) => (n === typed ? 2 : n.startsWith(typed) ? 1 : 0)));

// Pinned words settle ties (“video” is Sound or video, not a video in a line).
const PINS: Record<string, string[]> = {
  video: ['card:sound-or-video'], line: ['card:writing'], photo: ['card:picture'], 'word bank': ['kind:drop'],
  sound: ['card:sound-or-video', 'card:sounds'],
  listen: ['card:sound-or-video', 'card:dictation'], listening: ['card:sound-or-video', 'card:dictation'],
  cloze: ['card:gap-fill'], flashcard: ['card:flashcards'], note: ['goto:teacher-s-notes'], picture: ['card:picture'],
  'speaking pair': ['card:speaking-prompt'], table: ['card:table'], heading: ['card:heading'],
  'text box': ['card:reading-text'], match: ['card:matching'], phonemic: ['card:sounds'], 'phonemic chart': ['card:sounds'],
};

type Fields = { name: string; kinds: string; words: string[]; line: string };
const cardFields = new Map<string, Fields>();
for (const c of ADD_CARDS) cardFields.set(c.id, { name: norm(c.name), kinds: norm([...realKinds(c), ...startKinds(c)].map((k) => k.name).join(' · ')), words: [...c.words, ...c.old, ...(c.ways ?? []).map((w) => PLAY_WAY_NAME[w]), c.paper].filter(Boolean).map(norm), line: norm(c.line) });

/** Scores one set of words against the fields; -1 when a word isn't found. */
function score(ws: string[], f: Fields, phrase: string): { s: number; also?: string } {
  let s = 0;
  let also: string | undefined;
  for (const t of ws) {
    const n = wordAt(f.name, t);
    if (n >= 0) { s += n === 0 ? 40 : 30; continue; }
    if (t.length > 2 && f.name.includes(t)) { s += 16; continue; }
    if (wordAt(f.kinds, t) >= 0) { s += 20; continue; }
    const w = f.words.find((x) => wordAt(x, t) >= 0);
    if (w) { s += 14; also ??= w; continue; }
    if (wordAt(f.line, t) >= 0) { s += 8; continue; }
    if (t.length > 3 && f.line.includes(t)) { s += 4; continue; }
    return { s: -1 };
  }
  if (f.name === phrase) s += 80;
  else if (f.name.startsWith(phrase)) s += 40;
  else if (ws.length > 1 && f.name.includes(phrase)) s += 30;
  const exact = f.words.find((x) => x === phrase || x.startsWith(phrase + ' '));
  if (exact) { s += 24; also = exact; }
  return { s, also };
}

const lev1 = (a: string, b: string) => {
  if (a === b || Math.abs(a.length - b.length) > 1) return a === b;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i);
};
/** How many nearest matches are listed. */
const NEAREST_MOST = 12;
let vocab: string[] | null = null;
const vocabulary = () => (vocab ??= [...new Set(ADD_CARDS.flatMap((c) => [c.name, ...c.kinds.map((k) => k.name), ...c.words, ...c.old]).flatMap((s) => norm(s).split(/[^\p{L}\p{N}]+/u)).filter((w) => w.length > 3))]);

/**
 * Finds what the words name. `has` says which keys can be added here; `host` names the place for
 * the “goes in a lesson, not in a document” line; `goto` lists the Go to rows this place offers.
 */
export function searchAdds(q: string, { has, goto = [], hide = [] }: { has: (key: string) => boolean; goto?: string[]; hide?: AddGroupId[] }): AddFound {
  const first = queryWords(q);
  if (!first.length) return { hits: [], notHere: [], words: [] };
  const run = (ws: string[], typed: string) => {
    const phrase = ws.join(' ');
    const hits: AddHit[] = [];
    const named = new Map<AddHit, number>(); // how well each one's own name fits
    const put = (h: AddHit, rank: number) => { hits.push(h); named.set(h, rank); };
    const notHere: AddCard[] = [];
    for (const c of ADD_CARDS) {
      if (hide.includes(c.group)) continue;
      const r = score(ws, cardFields.get(c.id)!, phrase);
      const ranks = new Map([...realKinds(c), ...startKinds(c)].map((k) => [k, (k.words ?? []).some((w) => plain(w) === typed) ? 2 : nameRank(typed, k.name, addName(k.key))]));
      const cardRank = nameRank(typed, c.name);
      if (r.s < 0 && !cardRank && ![...ranks.values()].some(Boolean)) continue;
      const live = liveKinds(c, has);
      if (!live.length) { if (realKinds(c).length) notHere.push(c); continue; }
      const hidden = !ws.every((t) => wordAt(cardFields.get(c.id)!.name, t) >= 0 || cardFields.get(c.id)!.name.includes(t));
      put({ type: 'card', card: c, key: live[0].key, score: Math.max(0, r.s), also: hidden ? r.also : undefined, group: c.group }, Math.max(cardRank * 2, ranks.get(live[0]) === 2 ? 3 : 0));
      // A kind your words name is its own row, and so is a way to start one (“word formation”).
      const starts = startKinds(c).filter((k) => has(k.key));
      if (live.length > 1 || starts.length) {
        const f = cardFields.get(c.id)!;
        for (const k of [...live, ...starts]) {
          const kn = norm(k.name);
          const kw = (k.words ?? []).map(norm);
          // Only when your words name the kind, not just the card.
          const rank = ranks.get(k) ?? 0;
          const own = ws.filter((t) => (wordAt(kn, t) >= 0 || kw.some((x) => wordAt(x, t) >= 0)) && wordAt(f.name, t) < 0);
          if (k.key === live[0].key || (!own.length && rank < 2)) continue;
          if (!rank && !ws.every((t) => wordAt(kn, t) >= 0 || kw.some((x) => wordAt(x, t) >= 0) || wordAt(f.name, t) >= 0)) continue;
          const ks = score(ws, { name: kn + ' ' + f.name, kinds: '', words: [...kw, ...f.words], line: norm(k.line) }, phrase);
          if (ks.s < 0 && !rank) continue;
          put({ type: 'card', card: c, kind: k, key: k.key, score: Math.max(0, ks.s) + 6 * own.length + (kn.includes(phrase) ? 30 : 0), group: c.group }, rank * 2 - 1);
        }
      }
    }
    for (const g of ADD_GOTO) {
      if (!goto.includes(g.id)) continue;
      const r = score(ws, { name: norm(g.name), kinds: '', words: g.words.map(norm), line: norm(g.line) }, phrase);
      if (r.s >= 0) put({ type: 'goto', goto: g, score: r.s - 10, group: 'boxes' }, nameRank(typed, g.name) * 2 - 1);
    }
    // Pinned words come first, in their order, after a card of that very name.
    const pins = PINS[phrase] ?? [];
    for (const h of hits) {
      const id = h.type === 'goto' ? 'goto:' + h.goto.id : h.type === 'own' ? h.key : h.kind ? 'kind:' + h.key : 'card:' + h.card.id;
      const at = pins.indexOf(id);
      if (at >= 0) { h.score += 1000 - at * 100; if (typed.split(' ').length === ws.length) named.set(h, Math.max(named.get(h) ?? 0, 3.5)); }
    }
    // The name itself, then names that start with what was typed (a card before one of its kinds), then the best of the rest.
    const rankOf = (h: AddHit) => Math.max(0, named.get(h) ?? 0);
    hits.sort((a, b) => rankOf(b) - rankOf(a) || b.score - a.score);
    return { hits, notHere };
  };
  let found = run(first, plain(q));
  let didYouMean: string | undefined;
  let words = first;
  let nearest: true | undefined;
  if (!found.hits.length) {
    // One wrong letter is forgiven: “crosword” finds Crossword.
    const v = vocabulary();
    const fixed = first.map((t) => (t.length > 3 && !v.some((w) => w.startsWith(t)) ? v.find((w) => lev1(t, w)) ?? t : t));
    if (fixed.some((t, i) => t !== first[i])) {
      const again = run(fixed, fixed.join(' '));
      if (again.hits.length) { found = again; words = fixed; didYouMean = fixed.join(' '); }
    }
    // Several words and nothing has them all: whatever has the most of them, then the best of those.
    if (!found.hits.length && !found.notHere.length && fixed.length > 1) {
      const byKey = new Map<string, { hit: AddHit; count: number; sum: number }>();
      for (const t of new Set(fixed)) for (const h of run([t], t).hits) {
        const key = h.type === 'goto' ? 'goto:' + h.goto.id : h.key, at = byKey.get(key) ?? { hit: h, count: 0, sum: 0 };
        byKey.set(key, { hit: at.hit, count: at.count + 1, sum: at.sum + Math.min(100, h.score) });
      }
      const near = [...byKey.values()].sort((a, b) => b.count - a.count || b.sum - a.sum).slice(0, NEAREST_MOST);
      if (near.length) { found = { hits: near.map((n) => n.hit), notHere: [] }; words = fixed; nearest = true; }
    }
  }
  return { hits: found.hits, notHere: found.hits.length ? [] : found.notHere, didYouMean, words, ...(nearest ? { nearest } : {}) };
}

/** The matches with the teacher's own minigames among them, found by their names. Things whose own name has the words come
 * first, so what Enter adds stays the same; then their games; then what only mentions the words. A guess gives way to them. */
export function withOwnGames(found: AddFound, own: OwnGame[], q: string): AddFound {
  const ws = queryWords(q), typed = tokens(q.replace(/^\s*\/+/, '')).filter((t) => !SMALL.has(t));
  if (!ws.length) return found;
  const mine = own.filter((g) => { const n = norm(g.title); return ws.every((t, i) => wordAt(n, t) >= 0 || wordAt(n, typed[i]) >= 0); })
    .map((g): AddHit & { type: 'own' } => ({ type: 'own', own: g, key: 'own:' + g.id, score: nameRank(plain(q), g.title), group: 'minigames' }))
    .sort((a, b) => b.score - a.score).slice(0, NEAREST_MOST);
  if (!mine.length) return found;
  if (found.nearest || found.didYouMean) return { hits: mine, notHere: [], words: ws };
  const named = (h: AddHit) => { const n = norm(h.type === 'card' ? `${h.card.name} ${h.kind?.name ?? ''} ${addName(h.key)}` : h.type === 'goto' ? h.goto.name : h.own.title); return ws.every((t) => wordAt(n, t) >= 0); };
  let at = 0;
  while (at < found.hits.length && named(found.hits[at])) at++;
  return { ...found, hits: [...found.hits.slice(0, at), ...mine, ...found.hits.slice(at)], notHere: [] };
}

/** The group a hit belongs to, for the rail counts. */
export const hitGroup = (h: AddHit) => h.group;
export const groupName = (id: AddGroupId) => groupOf(id)?.name ?? '';
