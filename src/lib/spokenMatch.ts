// What somebody said, matched to one of the things they could have meant. Pure, for any game or task where a
// learner speaks. It is kind to small slips (a missing ’s, “have you got” for “do you have”, a word the browser
// heard a little wrong), and it never guesses: where two things are about as likely, it says so and the screen
// shows both to tap.

import { plainI } from './plainI';

export type SpokenChoice = {
  id: string;
  /** What to listen for. Each part counts the same: “Omar” and “bike”, not every word of the sentence. A list is one thing with other fair names: [“sofa”, “couch”]. */
  parts: (string | string[])[];
};
export type SpokenResult = { sure?: string; maybe: string[] };

const NUMBERS: Record<string, string> = { '0': 'zero', '1': 'one', '2': 'two', '3': 'three', '4': 'four', '5': 'five', '6': 'six', '7': 'seven', '8': 'eight', '9': 'nine', '10': 'ten' };
const SMALL = new Set(['a', 'an', 'the', 'some', 'any', 'of', 'to']);
export const spokenWords = (text: string): string[] => plainI(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase()
  .replace(/[’'`]s\b/g, '').replace(/[’'`]/g, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean).map(w => NUMBERS[w] ?? w);
// “bikes” and “bike”, “Omars” and “Omar”: the same word to somebody listening.
const stem = (w: string) => (w.length > 3 ? w.replace(/(ies)$/, 'y').replace(/(?<=(?:s|x|z|ch|sh))es$/, '').replace(/(?<!s)s$/, '') : w);

function apart(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, n) => n);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
/** How alike two words sound, from their spelling: 1 the same, 0 nothing like. */
export function alike(a: string, b: string): number {
  const x = stem(a), y = stem(b);
  if (x === y) return 1;
  const long = Math.max(x.length, y.length);
  // Short words are too easily one letter apart: pen, ten, pan.
  if (long < 4) return 0;
  const close = 1 - apart(x, y) / long;
  return close >= 0.6 ? close : 0;
}

/** How much of a part was heard, from 0 to 1. A word split in two by the browser (“skate board”) still counts. */
export function heardPart(said: string[], part: string): number {
  const all = spokenWords(part), wanted = all.filter(w => !SMALL.has(w)), list = wanted.length ? wanted : all;
  if (!list.length) return 0;
  const pairs = said.slice(1).map((w, n) => said[n] + w);
  const word = (w: string) => Math.max(0, ...said.map(h => alike(h, w)), ...pairs.map(h => alike(h, w)));
  const each = list.reduce((sum, w) => sum + word(w), 0) / list.length;
  const joined = list.length > 1 ? Math.max(0, ...said.map(h => alike(h, list.join('')))) : 0;
  return Math.max(each, joined);
}

const names = (part: string | string[]) => (Array.isArray(part) ? part : [part]);
/** Both were said in full, but one of them is inside the other: “coloured pencils” isn’t “pencils”, “orange juice” isn’t “orange”. */
function inside(said: string[][], short: SpokenChoice, long: SpokenChoice): boolean {
  const full = (c: SpokenChoice) => c.parts.flatMap(names).filter(n => said.some(v => heardPart(v, n) >= 0.95)).map(n => spokenWords(n).filter(w => !SMALL.has(w)).map(stem));
  const small = full(short);
  return small.length > 0 && full(long).some(b => small.every(a => a.length < b.length && a.every(w => b.includes(w))));
}
const SURE = 0.78, CLEAR = 0.14, POSSIBLE = 0.45;
/** `heard` is one or more versions of what was said, the likeliest first (browsers often give a few). */
export function matchSpoken(heard: string | string[], choices: readonly SpokenChoice[], most = 3): SpokenResult {
  const versions = (Array.isArray(heard) ? heard : [heard]).map(spokenWords).filter(v => v.length);
  if (!versions.length) return { maybe: [] };
  const scored = choices.map(c => ({ id: c.id, score: Math.max(...versions.map((v, n) => c.parts.reduce((sum, p) => sum + Math.max(...names(p).map(n => heardPart(v, n))), 0) / Math.max(1, c.parts.length) - Math.min(0.12, n * 0.04))) }))
    .sort((a, b) => b.score - a.score);
  const [first, second] = scored;
  if (second && first.score >= SURE && first.score - second.score < CLEAR && first.score - (scored[2]?.score ?? 0) >= CLEAR) {
    const [a, b] = [first, second].map(x => choices.find(c => c.id === x.id)!);
    if (inside(versions, b, a)) return { sure: a.id, maybe: [a.id] };
    if (inside(versions, a, b)) return { sure: b.id, maybe: [b.id] };
  }
  if (first && first.score >= SURE && first.score - (second?.score ?? 0) >= CLEAR) return { sure: first.id, maybe: [first.id] };
  return { maybe: scored.filter(c => c.score >= POSSIBLE && c.score >= first.score - 0.35).slice(0, most).map(c => c.id) };
}

/** Yes, no, or neither: for an answer that is one or the other. */
export function yesOrNo(heard: string | string[]): 'yes' | 'no' | null {
  for (const version of Array.isArray(heard) ? heard : [heard]) {
    const w = spokenWords(version);
    const yes = w.some(x => ['yes', 'yeah', 'yep', 'yup', 'sure'].includes(x)) || /\bhere (you|it) (are|is)\b/.test(w.join(' ')) || /\bi do\b/.test(w.join(' '));
    const no = w.some(x => ['no', 'nope', 'sorry', 'dont', 'havent'].includes(x));
    if (yes !== no) return yes ? 'yes' : 'no';
  }
  return null;
}

/** How much of `wanted` was heard, in the best of the versions: 1 all of it, 0 none. */
export const heardOf = (heard: string | string[], wanted: string | string[]) => Math.max(0, ...(Array.isArray(heard) ? heard : [heard]).flatMap(v => names(wanted).map(n => heardPart(spokenWords(v), n))));

/**
 * Whether it was said in the right form, small words and all: “Do you have an apple?” is, “Do you have apple?” isn’t.
 * A name before it and a please after it are fine. A game understands both; this only says whether to show the form.
 */
export function saidWell(heard: string | string[], rightOnes: readonly string[]): boolean {
  const tidy = (t: string) => spokenWords(t).join(' ').replace(/ please$/, '');
  return (Array.isArray(heard) ? heard : [heard]).some(v => { const said = ` ${tidy(v)}`; return rightOnes.some(r => said.endsWith(` ${tidy(r)}`)); });
}
