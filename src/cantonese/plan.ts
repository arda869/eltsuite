import { meaningsOf } from '../../functions/cantonese/jyutping.js';
import { NEW_PER_SESSION, reviewPlan } from '../flash/review';
import type { Progress } from '../flash/evidence';
import type { Phrase } from './data';

// What a practice is made of. The spacing is the Flashcards app's own (reviewPlan, evidence.ts): what is due comes first,
// the longest overdue first, then a few new phrases. Saying and hearing share one spacing, reading the characters has its
// own. Free of browser code, so test/cantonese/plan.test.mjs can check it.

export type Kind = 'mix' | 'hear' | 'say' | 'match' | 'read';
export type Way = 'say' | 'understand' | 'read' | 'choice';
export type Item = { key: string; way: Way; id: string; /** Asked once more in the same practice. */ again?: boolean } | { key: string; way: 'match'; ids: string[] };

const MOST = 20, PAIRS = 5;
const whole = (p: Phrase) => !!p.jyutping && !!p.english && !!p.text && !p.hidden;
const due = (list: Phrase[], progress: Progress, now: number) => { const r = reviewPlan(list, progress, { now }); return { ...r, due: r.due.sort((a, b) => progress[a.id].due - progress[b.id].due) }; };

/** How much is waiting: the count on the button and the practice itself agree. */
export function readyIn(phrases: Phrase[], speak: Progress, read: Progress, kind: Kind, now = Date.now()) {
  const all = phrases.filter(whole), a = due(all, speak, now), b = due(all.filter((p) => p.learn), read, now), both = kind === 'mix' ? [a, b] : kind === 'read' ? [b] : [a];
  // Matching changes nothing in the spacing: it is for warming up, with what is due first.
  const next = both.map((x) => x.next).filter((n): n is number => n !== null).sort((x, y) => x - y)[0] ?? null;
  return { due: both.reduce((s, x) => s + x.due.length, 0), fresh: both.reduce((s, x) => s + Math.min(x.fresh.length, NEW_PER_SESSION), 0), next };
}

/** Other meanings to choose from: never one that means the same. */
export function othersFor(p: Phrase, phrases: Phrase[], n = 3, random = Math.random): Phrase[] {
  const mine = meaningsOf(p.english).first.toLowerCase(), seen = new Set([mine]), out: Phrase[] = [], near = (x: Phrase) => Math.abs(x.jyutping.split(' ').length - p.jyutping.split(' ').length) + random() * 2;
  for (const x of phrases.filter((x) => whole(x) && x.id !== p.id && x.text !== p.text).map((x) => [near(x), x] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1])) { const m = meaningsOf(x.english).first.toLowerCase(); if (seen.has(m)) continue; seen.add(m); out.push(x); if (out.length === n) break; }
  return out;
}
/** Phrases whose meanings differ, so that each pair has one answer. */
const apart = (list: Phrase[], n: number) => { const seen = new Set<string>(); return list.filter((p) => { const m = meaningsOf(p.english).first.toLowerCase(), t = p.jyutping; if (seen.has(m) || seen.has(t)) return false; seen.add(m); seen.add(t); return true; }).slice(0, n); };

export function planOf(phrases: Phrase[], speak: Progress, read: Progress, kind: Kind, now = Date.now()): Item[] {
  const all = phrases.filter(whole), learn = all.filter((p) => p.learn), pick = (list: Phrase[], progress: Progress) => {
    const r = due(list, progress, now), some = [...r.due.slice(0, MOST), ...r.fresh.slice(0, NEW_PER_SESSION)];
    // Nothing is waiting, and the owner wants to practise all the same: what comes back soonest.
    return some.length ? some : [...list].sort((a, b) => (progress[a.id]?.due ?? 0) - (progress[b.id]?.due ?? 0)).slice(0, NEW_PER_SESSION);
  };
  const waiting = (list: Phrase[], progress: Progress) => { const r = due(list, progress, now); return r.due.length + r.fresh.length > 0; };
  if (kind === 'match') {
    const list = pick(all, speak), rounds: Item[] = [];
    for (let left = list; left.length && rounds.length < 3;) { const some = apart(left, PAIRS); if (some.length < 3) { if (!rounds.length) { const more = apart([...some, ...all.filter((p) => !some.includes(p))], PAIRS); if (more.length >= 3) rounds.push({ key: 'm0', way: 'match', ids: more.map((p) => p.id) }); } break; } rounds.push({ key: `m${rounds.length}`, way: 'match', ids: some.map((p) => p.id) }); left = left.filter((p) => !some.includes(p)); }
    return rounds;
  }
  const choices = all.length >= 4, wayFor = (p: Phrase): Way => {
    const seen = speak[p.id]?.seen ?? 0, box = speak[p.id]?.box ?? 0;
    if (kind === 'say') return 'say';
    if (kind === 'hear') return choices && box < 2 && seen % 2 === 0 ? 'choice' : 'understand';
    // A new phrase is met by ear. After that it takes turns, and what is known well is mostly said.
    if (!seen) return choices ? 'choice' : 'understand';
    if (box >= 3) return seen % 3 === 0 ? 'understand' : 'say';
    return (['say', 'understand', 'say', choices ? 'choice' : 'understand'] as Way[])[seen % 4];
  };
  const spoken: Item[] = kind === 'read' || (kind === 'mix' && !waiting(all, speak) && waiting(learn, read)) ? [] : pick(all, speak).map((p) => ({ key: `s${p.id}`, way: wayFor(p), id: p.id }));
  const chars: Item[] = kind === 'read' || (kind === 'mix' && learn.length && waiting(learn, read)) ? pick(learn, read).map((p) => ({ key: `r${p.id}`, way: 'read', id: p.id })) : [];
  // Reading comes in between, and never right before or after the same phrase.
  const out = [...spoken], step = spoken.length ? Math.max(1, Math.floor(spoken.length / Math.max(1, chars.length))) : 1;
  chars.forEach((c, i) => { let at = Math.min(out.length, (i + 1) * (step + 1) - 1); const same = (x?: Item) => !!x && x.way !== 'match' && c.way !== 'match' && x.id === c.id; while (at < out.length && (same(out[at]) || same(out[at - 1]))) at++; out.splice(at, 0, c); });
  // A mixed practice ends with a round of matching, with what was in it.
  if (kind === 'mix') { const ids = [...new Set(out.flatMap((x) => (x.way === 'match' ? [] : [x.id])))], some = apart(ids.map((id) => all.find((p) => p.id === id)!), PAIRS); if (some.length >= 4) out.push({ key: 'm', way: 'match', ids: some.map((p) => p.id) }); }
  return out;
}
/** A phrase that didn't come is asked again a few cards later, twice at most. */
export function askAgain(items: Item[], at: number): Item[] {
  const it = items[at];
  if (it.way === 'match' || items.slice(0, at + 1).filter((x) => x.way !== 'match' && x.key.split('+')[0] === it.key.split('+')[0]).length > 2) return items;
  const next: Item = { ...it, key: `${it.key}+`, way: it.way === 'choice' ? 'understand' : it.way, again: true }, last = items.at(-1)?.way === 'match' ? items.length - 1 : items.length, to = Math.max(at + 1, Math.min(last, at + 4));
  return [...items.slice(0, to), next, ...items.slice(to)];
}
