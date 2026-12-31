import type { Box, Zones } from './playPlan';
import { mixUps } from './english';
import { besideWords } from './dress';
import type { MiniGame, MiniItem } from './model';
import { baseOf, mix } from './spell';

// The rules of the games made from whole sentences: Sentence train, Bug hunt and Echo cave. What stands on a
// carriage, which orders are right, where the mistakes in a sentence are, and where everything is at a moment.
// Nothing is drawn here.

/** The most words a sentence can have, so each stays large enough to read and tap on a small phone. */
export const MOST_WORDS = 12;
const straight = (w: string) => w.normalize('NFC').replace(/[‘’`´]/g, "'");
const low = (w: string) => straight(w).toLocaleLowerCase('en');

/** The words as they are written. A dash standing alone stays with the word before it. */
export function tokensOf(s: string): string[] {
  const out: string[] = [];
  for (const t of s.normalize('NFC').trim().split(/\s+/)) if (/[\p{L}\p{N}]/u.test(t) || !out.length) { if (t) out.push(t); } else out[out.length - 1] += ' ' + t;
  return out;
}
/** A word without the punctuation round it: “home.” is home, “(late)” is late. What belongs to it stays: don’t, a.m., £5. */
export function bare(t: string): string {
  const w = t.replace(/^[\s"“”„«»(\[{¿¡‘']+(?=[\p{L}\p{N}£$€])/u, ''), quoted = /^[‘']/.test(t);
  const cut = w.replace(/[\s"“”«»)\]},;:!?…–—]+$/u, '').replace(/^(\p{L}\.(?:\p{L}\.)+).*$/u, '$1');
  const dots = /^(\p{L}\.)+$/u.test(cut) ? cut : cut.replace(/[\s"“”«»)\]},;:!?….–—]+$/u, '');
  return (quoted ? dots.replace(/[’']$/, '') : dots) || t;
}
const ends = (t: string) => /[.!?…]["”’')\]]*$/.test(t) && !/^(\p{L}\.)+$/u.test(t) && !/^(mr|mrs|ms|dr|st|prof)\.$/i.test(t);

// Words that keep their capital wherever they stand. A name the teacher starts a sentence with can't be known from
// the sentence alone: it is found if it is used inside another sentence, or the teacher keeps all the capitals.
const CAPITAL = new Set(("i i'm i've i'll i'd mr mrs ms dr monday tuesday wednesday thursday friday saturday sunday january february march april june july august september october november december christmas easter ramadan eid diwali "
  + 'english french german spanish italian turkish arabic chinese japanese korean russian portuguese greek polish dutch british american australian canadian irish scottish welsh indian mexican brazilian '
  + 'england france germany spain italy turkey china japan korea russia portugal greece poland britain america australia canada ireland scotland wales india mexico brazil egypt europe asia africa london paris rome madrid berlin istanbul tokyo').split(' '));

// Orders ----------------------------------------------------------------------------------

/** One sentence to put in order. cars: what stands on each carriage (or in each bubble), in the order of the
 * teacher's sentence. ways: each right order, as places in cars, with the words as they are written in it. */
export type Line = { cars: string[]; ways: { cars: number[]; words: string[] }[] };
export const MOST_WAYS = 8;
/** A teacher gives other right orders after a slash: “She often gets up late. / Often she gets up late.” */
const written = (w: string) => w.split(/\s+\/\s+/).map((s) => s.trim()).filter(Boolean);
export const sentenceOf = (w: string) => written(w)[0] ?? '';
const sorted = (list: string[]) => list.map((t) => low(bare(t))).sort().join(' ');

/** Words with a capital in the middle of any of these sentences: names, mostly. */
export function namesIn(items: MiniItem[]): Set<string> {
  const out = new Set<string>();
  for (const i of items) for (const s of written(i.w)) { const t = tokensOf(s); t.forEach((w, k) => { if (k && !ends(t[k - 1]) && /^\p{Lu}/u.test(bare(w))) out.add(low(bare(w))); }); }
  return out;
}
/** The capital that starts a sentence would say which word is first, so a carriage shows the word without it. */
export function lineOf(item: MiniItem, names: Set<string> = new Set(), capitals = false): Line {
  const all = written(item.w).map(tokensOf), main = all[0] ?? [];
  const card = (t: string[], k: number) => {
    const w = bare(t[k]), first = !k || ends(t[k - 1]);
    if (capitals || !first || CAPITAL.has(low(w)) || names.has(low(w)) || /\p{Lu}.*\p{Lu}/u.test(w)) return w;
    return w.replace(/^\p{Lu}/u, (c) => c.toLocaleLowerCase('en'));
  };
  const cars = main.map((_, k) => card(main, k)), seen = new Set<string>();
  const ways = all.filter((t) => sorted(t) === sorted(main)).map((t) => {
    const left = cars.map((_, i) => i);
    return { cars: t.map((w) => left.splice(left.findIndex((i) => low(cars[i]) === low(bare(w))), 1)[0]), words: t };
  }).filter((w) => { const k = w.cars.join(); return !seen.has(k) && !!seen.add(k); }).slice(0, MOST_WAYS);
  return { cars, ways };
}

// How far the learners are is one number, so it is saved and put together like the letters of Word bridge: how many
// carriages are coupled, and after the point which of the right orders they follow (none for the first).
export const stepOf = (n: number, way: number) => (n ? n + way / 10 : 0);
export const coupled = (p: number) => Math.floor(p + 0.01);
const wayOf = (line: Line, p: number) => line.ways[Math.round((p % 1) * 10)] ?? line.ways[0];
/** The carriages in the train so far, by their place in cars. */
export const trainOf = (line: Line, p: number): number[] => wayOf(line, p)?.cars.slice(0, coupled(p)) ?? [];
/** The sentence so far as it is written, with its capitals and punctuation, and what closes it. */
export const textOf = (line: Line, p: number): string => wayOf(line, p)?.words.slice(0, coupled(p)).join(' ') ?? '';
export const endOf = (line: Line): string => { const t = line.ways[0]?.words.at(-1) ?? ''; return /[!?]/.test(t.slice(bare(t).length)) ? (/\?/.test(t) ? '?' : '!') : '.'; };
const like = (line: Line, a: number, b: number) => low(line.cars[a]) === low(line.cars[b]);
/** Where the learners are once this carriage is coupled, or null when it can't come next. Carriages with the same word
 * are the same. */
export function couple(line: Line, p: number, car: number): number | null {
  const now = trainOf(line, p), n = now.length;
  const way = line.ways.findIndex((w) => now.every((c, k) => like(line, w.cars[k], c)) && w.cars[n] !== undefined && like(line, w.cars[n], car));
  return way < 0 ? null : stepOf(n + 1, way);
}
export const complete = (line: Line, p: number) => line.cars.length > 0 && coupled(p) >= line.cars.length;
/** What a learner tried, to show the teacher: the sentence so far with the word that can't come next. */
export const tried = (line: Line, p: number, car: number) => [...trainOf(line, p).map((c) => line.cars[c]), line.cars[car]].join(' ');
/** The loose carriages, mixed, never standing in a right order already. */
export function looseOf(line: Line, seed: string): number[] {
  const all = line.cars.map((_, i) => i), text = (o: number[]) => o.map((i) => low(line.cars[i])).join(' '), right = new Set(line.ways.map((w) => text(w.cars)));
  for (let k = 0; k < 8; k++) { const o = mix(all, `${seed}:${k}`); if (!right.has(text(o))) return o; }
  return [...all].reverse();
}

/** Seconds until the train leaves: plenty for a short sentence, and more for a longer one. */
export const trainLeaves = (words: number) => 16 + words * 6;

// Bug hunt: the mistakes ----------------------------------------------------------------------

/** One mistake. at: the words it stands on, by their place in the sentence with the mistake. from, to: the words that
 * go (none when a word is missing). put: what comes in their place (nothing when a word is extra). */
export type Bug = { kind: 'wrong' | 'missing' | 'extra'; at: number[]; from: number; to: number; put: string[] };
/** Each word of the sentence with the mistakes, and the mistakes. */
export type Hunt = { words: string[]; bugs: Bug[] };
export const MOST_BUGS = 5;

const alike = (x: string, y: string) => { const [p, q] = [low(bare(x)), low(bare(y))]; return (p.length > 1 && q.length > 1 && p.slice(0, 2) === q.slice(0, 2)) || mixUps(bare(y), 'x').some((w) => low(w) === p); };
/** Some words became more or fewer: when each of the shorter side is a form of one on the other, in order, every
 * change is a mistake of its own. */
function split(now: string[], put: string[], from: number, bugs: Bug[]): boolean {
  const less = now.length < put.length, few = less ? now : put, many = less ? put : now, pair: number[] = [];
  for (const w of few) { const k = many.findIndex((m, i) => i > (pair.at(-1) ?? -1) && (less ? alike(w, m) : alike(m, w))); if (k < 0) return false; pair.push(k); }
  let f = 0;
  for (let k = 0; k < many.length; k++) {
    if (pair[f] === k) { const i = from + (less ? f : k); bugs.push({ kind: 'wrong', at: [i], from: i, to: i + 1, put: [put[less ? k : f]] }); f++; continue; }
    if (!less) { bugs.push({ kind: 'extra', at: [from + k], from: from + k, to: from + k + 1, put: [] }); continue; }
    const last = bugs.at(-1), i = from + f;
    if (last?.kind === 'missing' && last.from === i && pair[f - 1] !== k - 1) last.put.push(put[k]); else bugs.push({ kind: 'missing', at: [], from: i, to: i, put: [put[k]] });
  }
  return true;
}
/** Words in the wrong order (“I have” for “have I”) are one mistake, not a word too many here and one missing there. */
const NEAR = 5, inOrder = (l: string[]) => l.map((w) => low(bare(w))).sort().join(' ');
function moved(bugs: Bug[], a: string[], b: string[]) {
  for (let k = 0; k + 1 < bugs.length; k++) {
    const [x, y] = [bugs[k], bugs[k + 1]], kinds = x.kind + y.kind; if (kinds !== 'extramissing' && kinds !== 'missingextra') continue;
    const before = bugs.slice(0, k).reduce((n, o) => n + o.put.length - (o.to - o.from), 0), from = x.from, to = y.to, now = a.slice(from, to);
    const put = b.slice(from + before, from + before + now.length);
    if (now.length > NEAR || inOrder(now) !== inOrder(put)) continue;
    bugs.splice(k, 2, { kind: 'wrong', at: now.map((_, i) => from + i), from, to, put });
  }
}
/** What else could be chosen for words in the wrong order: other orders of the same words, then one of them left out. */
function orders(put: string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < put.length; i++) for (let j = 0; j < put.length; j++) if (i !== j) { const rest = put.filter((_, k) => k !== i); out.push([...rest.slice(0, j), put[i], ...rest.slice(j)].join(' ')); }
  return [...out, ...put.map((_, i) => put.filter((_, k) => k !== i).join(' '))];
}
export function huntOf(item: MiniItem): Hunt {
  const a = tokensOf(item.c), b = tokensOf(sentenceOf(item.w));
  // A capital counts, except where a word has only moved to or from the start of a sentence.
  const first = (t: string[], i: number) => !i || ends(t[i - 1]);
  const same = (i: number, j: number) => { const x = straight(bare(a[i])), y = straight(bare(b[j])); return x === y || (low(x) === low(y) && first(a, i) !== first(b, j)); };
  const L = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) L[i][j] = same(i, j) ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const bugs: Bug[] = [];
  let i = 0, j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && same(i, j)) { i++; j++; continue; }
    const from = i, start = j;
    while ((i < a.length || j < b.length) && !(i < a.length && j < b.length && same(i, j))) { if (j >= b.length || (i < a.length && L[i + 1][j] >= L[i][j + 1])) i++; else j++; }
    const put = b.slice(start, j), n = i - from;
    // As many words as before: each is a mistake of its own.
    if (n === put.length) put.forEach((w, k) => bugs.push({ kind: 'wrong', at: [from + k], from: from + k, to: from + k + 1, put: [w] }));
    // “go school” for “goes to school” is a wrong word and a missing one: they are mended one at a time.
    else if (n && put.length && split(a.slice(from, i), put, from, bugs)) continue;
    else bugs.push({ kind: !n ? 'missing' : !put.length ? 'extra' : 'wrong', at: Array.from({ length: n }, (_, k) => from + k), from, to: i, put });
  }
  moved(bugs, a, b);
  // A missing word is found on either of the words beside the gap, unless another mistake is nearer to one of them.
  const taken = new Set(bugs.flatMap((x) => x.at));
  for (const x of bugs) if (x.kind === 'missing') {
    for (const k of [x.from, x.from - 1]) if (k >= 0 && k < a.length && !taken.has(k)) { x.at.push(k); taken.add(k); }
  }
  return { words: a, bugs: bugs.filter((x) => x.at.length) };
}
/** Which mistake this word belongs to, or -1 when the word is right. */
export const bugOn = (hunt: Hunt, word: number, mended = 0) => hunt.bugs.findIndex((b, k) => !(mended & (1 << k)) && b.at.includes(word));

/** A word as it stands now. id stays the same while the sentence changes. was: its place in the sentence with the
 * mistakes, or -1 for a word that was put in. */
export type Word = { id: string; text: string; was: number };
/** The sentence with these mistakes mended (one bit each). */
export function wordsNow(hunt: Hunt, mended: number): Word[] {
  const out: Word[] = [];
  const gap = (i: number) => hunt.bugs.forEach((b, k) => { if (b.from === i && b.from === b.to && mended & (1 << k)) b.put.forEach((w, n) => out.push({ id: `n${k}.${n}`, text: w, was: -1 })); });
  for (let i = 0; i <= hunt.words.length; i++) {
    gap(i);
    const k = hunt.bugs.findIndex((b, n) => mended & (1 << n) && i >= b.from && i < b.to);
    if (k < 0) { if (i < hunt.words.length) out.push({ id: 'w' + i, text: hunt.words[i], was: i }); } else if (i === hunt.bugs[k].from) hunt.bugs[k].put.forEach((w, n) => out.push({ id: `n${k}.${n}`, text: w, was: -1 }));
  }
  // The start of the sentence keeps its capital when the first word has gone or a new one has come before it.
  return out.map((w, i) => (w.was < 0 || !mended ? w : { ...w, text: i ? (w.was === 0 && !CAPITAL.has(low(bare(w.text))) ? w.text.replace(/^\p{Lu}/u, (c) => c.toLocaleLowerCase('en')) : w.text) : w.text.replace(/^\p{Ll}/u, (c) => c.toLocaleUpperCase('en')) }));
}
export const allMended = (hunt: Hunt, mended: number) => hunt.bugs.length > 0 && hunt.bugs.every((_, k) => mended & (1 << k));

export const TAKE_OUT = 'Remove the word';
/** What can be chosen for a mistake: the right one and others like it, mixed. For a missing word, with its neighbour:
 * “to school”. The first is never always the right one, and what stands there now is not offered again. */
export function mends(hunt: Hunt, k: number, seed: string, most = 4): { text: string; ok: boolean }[] {
  const b = hunt.bugs[k];
  if (!b) return [];
  const now = hunt.words.slice(b.from, b.to).map(bare).join(' '), put = b.put.map(bare).join(' ');
  const next = b.from < hunt.words.length, near = b.kind === 'missing' ? bare(hunt.words[next ? b.from : b.from - 1] ?? '') : '';
  const start = b.kind === 'missing' && !b.from, beside = start && !CAPITAL.has(low(near)) ? near.replace(/^\p{Lu}/u, (c) => c.toLocaleLowerCase('en')) : near;
  const show = (w: string) => (!near ? w : next ? `${w} ${beside}` : `${near} ${w}`);
  const ok = b.kind === 'extra' ? TAKE_OUT : show(put), out = [ok];
  const add = (w: string) => { const t = w === TAKE_OUT ? w : show(/^\p{Lu}/u.test(b.put[0] ?? hunt.words[b.from] ?? '') && !b.from ? w.replace(/^\p{Ll}/u, (c) => c.toLocaleUpperCase('en')) : w); if (out.length < most && low(t) !== low(now) && !out.some((o) => low(o) === low(t))) out.push(t); };
  // Of several words, the one that changed most often has others like it.
  const parts = b.put.map(bare);
  if (b.kind === 'extra') mixUps(now.split(' ')[0]).slice(0, 2).forEach(add);
  else if (inOrder(parts) === inOrder(now.split(' ')) && parts.length > 1) orders(parts).forEach(add);
  else if (parts.length === 1) mixUps(put, now).forEach(add);
  else parts.forEach((w, n) => mixUps(w).slice(0, 2).forEach((m) => add(parts.map((p, q) => (q === n ? m : p)).join(' '))));
  // Fewer than three to choose from would be a guess.
  if (b.kind === 'wrong' && out.length < 3) add(TAKE_OUT);
  hunt.bugs.forEach((o, n) => { if (n !== k && out.length < 3 && o.put.length) add(o.put.map(bare).join(' ')); });
  for (const w of ['the', 'to', 'is', 'of']) if (out.length < 3) add(b.kind === 'missing' ? w : `${w} ${put || now}`);
  return mix(out, `${seed}:${k}:mends`).map((text) => ({ text, ok: text === ok }));
}

/** What a learner chose for a mistake, to show the teacher: “go → going”, or with a word put in, “go at school”. */
export function chose(hunt: Hunt, k: number, text: string): string {
  const b = hunt.bugs[k], now = hunt.words.slice(b.from, b.to).map(bare).join(' ');
  if (b.kind === 'missing') return b.from && b.from < hunt.words.length ? `${bare(hunt.words[b.from - 1])} ${text}` : text;
  return `${now} → ${text === TAKE_OUT ? 'taken out' : text}`;
}

/** A bug and the word it sits on. mistake: which one it sits on, or -1 when the word is fine. */
export type Crawler = { id: string; word: number; mistake: number };
/** Where the bugs sit. One on each mistake, and at least as many on words that are fine, so a bug alone gives nothing
 * away. `said`: the wrong catches so far. A bug caught on a word that is fine wakes up and moves to another. */
export function crawlers(hunt: Hunt, mended: number, said: string[], seed: string): Crawler[] {
  const fine = mix(hunt.words.map((_, i) => i).filter((i) => bugOn(hunt, i) < 0), `${seed}:fine`), n = Math.min(Math.max(2, hunt.bugs.length), Math.ceil(fine.length / 2));
  const at = fine.slice(0, n), rest = fine.slice(n);
  for (const s of said) {
    const k = at.findIndex((w) => low(bare(hunt.words[w])) === low(s));
    if (k >= 0 && rest.length) { rest.push(at[k]); at[k] = rest.shift()!; }
  }
  const real = hunt.bugs.map((b, k) => ({ id: 'm' + k, word: mix(b.at, `${seed}:${k}:at`)[0], mistake: k })).filter((c) => !(mended & (1 << c.mistake)));
  // Which one is which must not show in their order either.
  return mix([...real, ...at.map((word, k) => ({ id: 'f' + k, word, mistake: -1 }))], `${seed}:crawl`);
}
/** How far a bug has crawled from the middle of its word, -1 to 1 each way, at this game second. */
export function crawl(id: string, seed: string, g: number): { x: number; y: number; turn: number } {
  let h = 7; for (const c of seed + id) h = (h * 31 + c.charCodeAt(0)) % 9973;
  const a = g * (0.55 + (h % 7) * 0.05) + h, x = Math.sin(a) * 0.7 + Math.sin(a * 0.37 + h) * 0.3, y = Math.sin(a * 0.8 + 1.7 * h) * 0.6;
  return { x, y, turn: Math.cos(a) };
}

// Echo cave --------------------------------------------------------------------------------------

/** How long the words stay in the bubbles after the sentence is heard, and how long they take to go. */
export const staysFor = (words: number) => 3 + words * 0.7;
const FADES = 1.6, AGAIN = 9, LIT = 1.8;
/** How clearly the word in a bubble can be read, 0 to 1, so many seconds after the sentence was heard. `i`: the place
 * of the bubble in the cave, not in the sentence. Once the words have gone, an echo of them comes round again. */
export function echoAt(t: number, i: number, words: number): number {
  const stay = staysFor(words);
  if (t < 0) return 0;
  if (t < stay) return Math.min(1, t / 0.4);
  if (t < stay + FADES) return 1 - (t - stay) / FADES;
  const q = (t - stay - FADES - 3) % AGAIN - i * 0.35;
  return t - stay - FADES < 3 || q < 0 || q > LIT ? 0 : Math.sin((q / LIT) * Math.PI) * 0.85;
}
export const PLAYS = 1;
/** How many times people have heard this sentence together, as it is kept in the play. */
export const timesHeard = (v: unknown): number => { const n = (v as { heard?: number } | null)?.heard; return Number.isFinite(n) ? n! : 0; };

// Laying words out -------------------------------------------------------------------------------

type Size = { w: number; h: number };
/** The smallest a target may be: 44 px when the frame is 320 px wide. Fractions of the frame. */
export const LEAST: Size = { w: 0.1375, h: 0.1835 };
// How wide our typeface is, in hundredths of its size. Every screen must lay the words out alike, so it is not measured.
const NARROW = "ijl.,'’!|:;1", WIDE = 'mwMWOQ@%&';
const widthOf = (s: string) => [...s].reduce((n, c) => n + (c === ' ' ? 0.2 : NARROW.includes(c) ? 0.3 : WIDE.includes(c) ? 0.8 : /\p{Lu}/u.test(c) ? 0.62 : /\p{Script=Latin}|\p{N}/u.test(c) ? 0.51 : 1), 0);
export type Laid = { rows: number[][]; wide: number[]; size: number };
/** Words in rows, as large as they can be in this part of the frame. size: how large the letters are, across the
 * frame (0.05 is 16 px when it is 320 wide). wide: the room of each word, never less than a target. */
export function layOut(words: string[], room: { w: number; rows: number; least?: number }, pad = 0.045, sizes = [0.075, 0.07, 0.065, 0.06, 0.055, 0.052, 0.05, 0.047, 0.044, 0.041, 0.038]): Laid {
  const wrap = (wide: number[], most: number) => {
    const rows: number[][] = [[]];
    let x = 0;
    wide.forEach((w, i) => { if (x + w > most + 1e-6 && rows[rows.length - 1].length) { rows.push([]); x = 0; } rows[rows.length - 1].push(i); x += w; });
    return rows;
  };
  const fill = (size: number, squeeze = 1) => {
    const wide = words.map((w) => Math.min(room.w, Math.max(room.least ?? LEAST.w, (widthOf(w) * size + pad) * squeeze)));
    let rows = wrap(wide, room.w);
    // Rows about as long as each other, never one word alone under a full row when it can be helped.
    for (let w = room.w - 0.02; w > 0.3; w -= 0.02) { const even = wrap(wide, w); if (even.length > rows.length || wide.some((x) => x > w)) break; rows = even; }
    return { rows, wide, size };
  };
  for (const s of sizes) { const l = fill(s); if (l.rows.length <= room.rows) return l; }
  // Very long words: narrower places, and the letters inside them smaller.
  const s = sizes[sizes.length - 1];
  for (let k = 0.95; k > 0.3; k -= 0.05) { const l = fill(s, k); if (l.rows.length <= room.rows) return { ...l, size: s * k }; }
  return fill(s, 0.3);
}

// Where things stand ----------------------------------------------------------------------------
// Fractions of the frame, from the top left, worked out from the places the game has on this screen (playPlan.ts).
// `foot`: where each row of words ends, the one nearest the learner first. `high`: how high a row is.

const sizes = (most: number, by: number, n = 18) => Array.from({ length: n }, (_, i) => most * by ** i);
export type RowPlan = { foot: number[]; high: number; room: { w: number; rows: number; least: number }; pad: number; type: number[]; board: Box };
const longestOf = (all: string[]) => Math.max(0, ...all.map((x) => x.length));
/** How many rows the words of these sentences need: two for short ones with few words, so they are larger. */
export const rowsFor = (all: string[]) => (longestOf(all) < 34 && all.every((x) => x.trim().split(/\s+/).length < 9) ? 2 : 3);
/** The same in Bug hunt, where a row is as wide as the screen. */
export const bugRowsFor = (all: string[]) => { const n = longestOf(all); return n < 27 ? 1 : n < 62 ? 2 : 3; };
export type TrainPlan = RowPlan & { /** Where the wheels are. */ track: number; /** Where the engine starts, and how wide it is. */ rail: number; engine: number; clock: Box };
/** The engine pulls the sentence itself on one long wagon, and the words stand in rows under it, the first row nearest. */
export function trainPlan(z: Zones, clock: boolean, most = 3): TrainPlan {
  const tall = z.how === 'tall', side = z.how === 'side', f = z.field, t = z.tray, rows = tall ? 4 : !side && t.h < 0.4 ? 2 : most, pitch = t.h / rows, row = Math.min(pitch, tall ? 0.13 : 0.2), high = row * 0.94;
  const e = f.w * (side ? 0.115 : 0.2), c = clock ? f.w * (side ? 0.07 : 0.1) : 0, w = f.w - e - c - (clock ? 0.012 : 0), y = f.y + f.h * 0.42;
  return { foot: Array.from({ length: rows }, (_, i) => t.y + t.h - i * pitch - (pitch - row) * 0.5), high, room: { w: t.w, rows, least: high * (tall ? 1.3 : 0.75) }, pad: high * (tall ? 0.45 : 0.27), type: sizes(((0.55 * high) / (tall ? 3 / 4 : 4 / 3)), 0.94, 16),
    track: f.y + f.h, rail: f.x, engine: e, board: { x: f.x + e + w / 2, y, w, h: f.h * 0.79 }, clock: { x: f.x + f.w - c / 2, y, w: c, h: Math.min(f.h * 0.7, c * (tall ? 0.75 : 1.333)) } };
}
export type EchoPlan = RowPlan & { hear: Box; seat: Box; /** How large the player is. */ size: number; /** The middle of the rows, and of row r of n. */ cx: number; rowY: (r: number, n: number) => number };
/** The sentence on a light card under the question, Listen under it, and the words in rows as large as they fit. */
export function echoPlan(z: Zones, most = 3): EchoPlan {
  const tall = z.how === 'tall', side = z.how === 'side', f = z.field, t = z.tray, rows = tall ? most + 1 : most, pitch = t.h / rows, high = Math.min(pitch, tall ? 0.15 : 0.2) * 0.96, foot = side ? t.y + t.h * 0.68 : t.y - (tall ? 0.05 : 0.055), x = side ? f.x + (t.x - f.x) / 2 : 0.5;
  return { foot: Array.from({ length: rows }, (_, i) => t.y + t.h - i * pitch), high, room: { w: t.w, rows, least: high * (tall ? 1.3 : 0.75) }, pad: tall ? 0.085 : 0.05, type: sizes((high * 0.52 * z.high) / z.px, 0.95), board: { x: f.x + f.w / 2, y: f.y + f.h / 2, w: f.w, h: f.h },
    seat: { x, y: foot, w: 0.3, h: 0.05 }, hear: { x, y: foot - 0.045, w: side ? (t.x - f.x) * 0.95 : tall ? 0.6 : 0.34, h: 0.2 }, size: tall ? 0.95 : side ? 0.9 : 0.72, cx: t.x + t.w / 2, rowY: (r, n) => t.y + t.h / 2 + (r - (n - 1) / 2) * pitch };
}
/** `page`: where the page the sentence is on begins, its height and width. `pick`: the rows of answers under it. */
export type BugsPlan = { page: { top: number; h: number; w: number }; high: number; room: RowPlan['room']; pad: number; type: number[]; pick: { y: number[]; w: number; h: number; dx: number; type: number } };
/** The sentence fills its own place across the screen, its words as large as the rows let them be with a bug over each. */
export function bugsPlan(z: Zones, most = 3): BugsPlan {
  const tall = z.how === 'tall', f = z.field, t = z.tray, rows = tall ? (most < 2 ? 2 : 4) : most, high = Math.min(0.24, (f.h * 0.94) / rows), a = z.px / z.high, large = (high * 0.43) / a, h = t.h * 0.47, w = t.w * 0.49;
  return { page: { top: f.y, h: f.h, w: f.w }, high, room: { w: f.w * 0.965, rows, least: Math.min(tall ? 0.13 : 0.1, high) }, pad: large * 0.75, type: sizes(large, 0.95), pick: { y: [t.y + t.h * 0.25, t.y + t.h * 0.75], w, h, dx: t.w * 0.252, type: (h * 0.44) / (w * a) } };
}

// What the teacher should change --------------------------------------------------------------------

export const SENTENCE_KINDS = ['train', 'bugs', 'echo'] as const;
export const isSentenceGame = (k: string) => (SENTENCE_KINDS as readonly string[]).includes(k);
/** What the teacher should change before a line can be played, or '' when it can. An empty line is not a problem. */
export function lineProblem(game: string, item: MiniItem): string {
  const w = item.w.trim(), c = item.c.trim();
  if (!isSentenceGame(game) || (!w && !(game === 'bugs' && c))) return '';
  const words = tokensOf(sentenceOf(w)), long = (n: number) => `This sentence has ${n} words. Use up to ${MOST_WORDS}, so the words are large enough to read and tap on a phone.`;
  if (game === 'bugs') {
    if (!c) return 'Write the sentence with the mistake.';
    if (!w) return 'Write the correct sentence.';
    const n = Math.max(words.length, tokensOf(c).length);
    if (n > MOST_WORDS) return long(n);
    const { bugs, words: now } = huntOf({ w, c });
    if (!bugs.length) return 'The two sentences are the same. Put a mistake in one of them.';
    if (bugs.length > MOST_BUGS) return `There are ${bugs.length} mistakes in this sentence. Use up to ${MOST_BUGS}.`;
    return now.length - new Set(bugs.flatMap((b) => b.at)).size < 1 ? 'Every word has a mistake. Leave some words that are right.' : '';
  }
  if (words.length < 2) return 'Write a sentence of two words or more.';
  if (words.length > MOST_WORDS) return long(words.length);
  if (game === 'train') {
    const ways = written(w).map(tokensOf), odd = ways.findIndex((t) => sorted(t) !== sorted(ways[0]));
    if (odd > 0) return 'Another order after the slash must use exactly the same words.';
    if (ways.length > MOST_WAYS) return `Give up to ${MOST_WAYS} orders.`;
    if (new Set(ways[0].map((t) => low(bare(t)))).size < 2) return 'Use at least two different words.';
  }
  return '';
}
/** The lines a sentence game can play: Sentence train and Echo cave need no clue. */
export const playableLines = (game: string, items: MiniItem[]): MiniItem[] => items.map((i) => ({ w: i.w.trim(), c: i.c.trim(), ...besideWords(i) })).filter((i) => i.w && (game !== 'bugs' || i.c) && !lineProblem(game, i));
export const lineIn = (game: MiniGame, words: MiniItem[], i: number): Line => lineOf(words[baseOf(i)], namesIn(words), !!game.settings.capitals);
