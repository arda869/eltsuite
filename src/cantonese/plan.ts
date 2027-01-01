import { meaningsOf } from '../../functions/cantonese/jyutping.js';
import { reviewPlan } from '../flash/review';
import type { Phrase } from './data';
import type { Known, Side } from './spacing';

// What a practice is made of. The spacing is the Flashcards app's own (reviewPlan, evidence.ts): what is due comes first,
// the longest overdue first, then a few new phrases. Saying a phrase, following it by ear and reading its characters each
// come back on their own day (spacing.ts). Free of browser code, so test/cantonese/plan.test.mjs can check it.

export type Kind = 'mix' | 'hear' | 'say' | 'match' | 'read';
/** meet: a new phrase is heard with its meaning and said once. Nothing is asked yet. */
export type Way = 'meet' | 'say' | 'understand' | 'read' | 'choice';
export type Item = { key: string; way: Way; id: string; /** Asked once more in the same practice. */ again?: boolean } | { key: string; way: 'match'; ids: string[] };

/** FEW: new phrases in one practice. ANYWAY: cards when nothing is waiting and the owner wants to practise all the same. */
const MOST = 20, FEW = 5, ANYWAY = 10, PAIRS = 5;
const whole = (p: Phrase) => !!p.jyutping && !!p.english && !!p.text && !p.hidden;
const SIDES: Record<Kind, Side[]> = { mix: ['say', 'hear', 'read'], say: ['say'], hear: ['hear'], match: ['hear'], read: ['read'] };
type Card = { side: Side; p: Phrase; due: number };
/** Everything to ask, by side. New is a phrase that was neither said nor heard; one that was heard only is waiting to be said. */
function cardsOf(phrases: Phrase[], known: Known, kind: Kind, now: number) {
  const all = phrases.filter(whole), met = (p: Phrase) => !!known.say[p.id]?.seen || !!known.hear[p.id]?.seen, fresh = kind === 'read' ? [] : all.filter((p) => !met(p)), cards: Card[] = [];
  for (const side of SIDES[kind]) for (const p of side === 'read' ? all.filter((p) => p.learn && (kind === 'read' || met(p))) : all.filter(met)) cards.push({ side, p, due: known[side][p.id]?.seen ? known[side][p.id].due : 0 });
  const due = cards.filter((c) => c.due <= now).sort((a, b) => a.due - b.due), later = cards.filter((c) => c.due > now).sort((a, b) => a.due - b.due);
  return { all, fresh: reviewPlan(fresh, {}, { now }).fresh, due, later };
}

/** How much is waiting: the count on the button and the practice itself agree. */
export function readyIn(phrases: Phrase[], known: Known, kind: Kind, now = Date.now()) {
  const { fresh, due, later } = cardsOf(phrases, known, kind, now);
  return { due: due.length, fresh: Math.min(fresh.length, FEW), next: later[0]?.due ?? null };
}

/** Other meanings to choose from: never one that means the same. */
export function othersFor(p: Phrase, phrases: Phrase[], n = 3, random = Math.random): Phrase[] {
  const mine = meaningsOf(p.english).first.toLowerCase(), seen = new Set([mine]), out: Phrase[] = [], near = (x: Phrase) => Math.abs(x.jyutping.split(' ').length - p.jyutping.split(' ').length) + random() * 2;
  for (const x of phrases.filter((x) => whole(x) && x.id !== p.id && x.text !== p.text).map((x) => [near(x), x] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1])) { const m = meaningsOf(x.english).first.toLowerCase(); if (seen.has(m)) continue; seen.add(m); out.push(x); if (out.length === n) break; }
  return out;
}
/** Phrases whose meanings differ, so that each pair has one answer. */
const apart = (list: Phrase[], n: number) => { const seen = new Set<string>(); return list.filter((p) => { const m = meaningsOf(p.english).first.toLowerCase(), t = p.jyutping; if (seen.has(m) || seen.has(t)) return false; seen.add(m); seen.add(t); return true; }).slice(0, n); };

export function planOf(phrases: Phrase[], known: Known, kind: Kind, now = Date.now()): Item[] {
  const { all, fresh, due, later } = cardsOf(phrases, known, kind, now), some = due.slice(0, MOST), few = fresh.slice(0, FEW);
  // Nothing is waiting, and the owner wants to practise all the same: what comes back soonest.
  if (!some.length && !few.length) some.push(...later.slice(0, ANYWAY));
  if (kind === 'match') {
    const list = [...new Set([...some.map((c) => c.p), ...few])], rounds: Item[] = [];
    for (let left = list; left.length && rounds.length < 3;) { const some = apart(left, PAIRS); if (some.length < 3) { if (!rounds.length) { const more = apart([...some, ...all.filter((p) => !some.includes(p))], PAIRS); if (more.length >= 3) rounds.push({ key: 'm0', way: 'match', ids: more.map((p) => p.id) }); } break; } rounds.push({ key: `m${rounds.length}`, way: 'match', ids: some.map((p) => p.id) }); left = left.filter((p) => !some.includes(p)); }
    return rounds;
  }
  const choices = all.length >= 4, item = (side: Side, p: Phrase): Item => {
    const x = known.hear[p.id], way: Way = side === 'hear' ? (choices && (x?.box ?? 0) < 2 && (x?.seen ?? 0) % 2 === 0 ? 'choice' : 'understand') : side;
    return { key: `${side[0]}${p.id}`, way, id: p.id };
  };
  // The same phrase on another side waits until every other one had its turn.
  const firsts = some.filter((c, i) => some.findIndex((x) => x.p.id === c.p.id) === i), rest = some.filter((c) => !firsts.includes(c));
  if (rest.length > 1 && rest[0].p.id === firsts.at(-1)!.p.id) rest.push(rest.shift()!);
  const old = [...firsts, ...rest].map((c) => item(c.side, c.p)), out: Item[] = [], asked: { at: number; item: Item }[] = [];
  // A new phrase is taught, and asked once two other things have been done.
  let since = 0;
  while (old.length || few.length || asked.length) {
    if (asked.length && (out.length >= asked[0].at || (!old.length && !few.length))) out.push(asked.shift()!.item);
    else if (few.length && (since >= 2 || !old.length)) { const p = few.shift()!; out.push({ key: `n${p.id}`, way: 'meet', id: p.id }); asked.push({ at: out.length + 2, item: item(kind === 'hear' ? 'hear' : 'say', p) }); since = 0; }
    else { out.push(old.shift()!); since++; }
  }
  // A mixed practice ends with a round of matching, with what was in it.
  if (kind === 'mix') { const ids = [...new Set(out.flatMap((x) => (x.way === 'match' ? [] : [x.id])))], pairs = apart(ids.map((id) => all.find((p) => p.id === id)!), PAIRS); if (pairs.length >= 4) out.push({ key: 'm', way: 'match', ids: pairs.map((p) => p.id) }); }
  return out;
}
const baseOf = (x: Item) => x.key.split('+')[0];
/** What a practice counts: each card once, however often it is asked. Meeting a phrase is no card of its own. */
export const cardsIn = (items: Item[]) => [...new Set(items.filter((x) => x.way !== 'meet').map(baseOf))];
export const cardOf = baseOf;
/** A phrase that didn't come is asked again a few cards later, twice at most. */
export function askAgain(items: Item[], at: number): Item[] {
  const it = items[at];
  if (it.way === 'match' || it.way === 'meet' || items.slice(0, at + 1).filter((x) => baseOf(x) === baseOf(it)).length > 2) return items;
  const next: Item = { ...it, key: `${it.key}+`, way: it.way === 'choice' ? 'understand' : it.way, again: true }, last = items.at(-1)?.way === 'match' ? items.length - 1 : items.length, to = Math.max(at + 1, Math.min(last, at + 4));
  return [...items.slice(0, to), next, ...items.slice(to)];
}

/** The two sides of a board, mixed so that no pair stands side by side before it is found. */
export function deal(ids: string[], random = Math.random): [string[], string[]] {
  const mix = () => ids.map((x) => [random(), x] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1]), left = mix();
  for (let n = 0; n < 60; n++) { const right = mix(); if (right.every((x, i) => x !== left[i])) return [left, right]; }
  return [left, [...left.slice(1), ...left.slice(0, 1)]];
}
