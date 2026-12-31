import type { MiniItem } from './model';
import type { MiniSteer } from './rules';
import { baseOf } from './spell';

// The rules of the three sound games, with nothing drawn. The random number comes from the shared seed, so every
// screen in a copy works out the same thing by itself.

/** A number from 0 to 1 that is the same for the same words. */
export function chance(seed: string): number {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  let t = (h + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const shuffled = <T,>(list: T[], seed: string): T[] => list.map((x, i) => [chance(`${seed}:${i}`), x] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
const same = (a: string, b: string) => a.toLocaleLowerCase('en') === b.toLocaleLowerCase('en');

// Sound safari ------------------------------------------------------------------------

/** The words a heard word can be mixed up with: written with commas between them. */
export const mixedUpWith = (it: MiniItem): string[] => {
  const out: string[] = [];
  for (const w of it.c.split(/[,;/\n]+/).map((x) => x.trim().replace(/\s+/g, ' ')).filter(Boolean)) if (!same(w, it.w.trim()) && !out.some((o) => same(o, w))) out.push(w);
  return out;
};
/** Words that many speakers say the same, British or American: no use for telling two sounds apart. */
const ALIKE = ['cot caught', 'don dawn', 'collar caller', 'stock stalk', 'tock talk', 'wok walk', 'court caught', 'sort sought', 'sauce source', 'father farther', 'spa spar', 'lore law', 'sore saw', 'soar saw', 'paw pour pore poor', 'raw roar', 'floor flaw', 'pawn porn', 'marry merry mary', 'bitter bidder', 'writer rider', 'latter ladder', 'metal medal', 'petal pedal', 'liter leader', 'winter winner', 'aunt ant', 'which witch', 'where wear', 'whale wail', 'whine wine', 'tune toon', 'dew do', 'due do'].map((x) => x.split(' '));
/** The words written beside a heard word that many people say just like it. */
export const saidAlike = (it: MiniItem): string[] => mixedUpWith(it).filter((o) => ALIKE.some((g) => g.some((w) => same(w, it.w.trim())) && g.some((w) => same(w, o))));
/** Seconds an animal needs to cross the frame, one behind the other, and how far apart they walk (in frames). lead: seconds from the question to the first
 * step; rest: between one walk and the next. */
export const WALK = { cross: 7.5, lead: 0.2, rest: 0.6, apart: 0.37, wide: 0.33, most: 4 };
/** One walk past: the words the animals carry, in the order they come, and which way they go. The word that is heard is
 * always there. A walk with only two words gets a third from the rest of the list, so there is something to look for. */
export function herd(words: MiniItem[], i: number, walk: number, seed: string): { signs: string[]; to: 1 | -1 } {
  const k = `${seed}:${i}:${walk}`, it = words[baseOf(i)], signs = [it.w, ...mixedUpWith(it)].slice(0, WALK.most);
  if (signs.length < 3) for (const o of shuffled(words.filter((x) => x !== it).map((x) => x.w), `${k}:more`)) { if (signs.length >= 3) break; if (!signs.some((s) => same(s, o))) signs.push(o); }
  return { signs: shuffled(signs, `${k}:order`), to: chance(`${k}:way`) < 0.5 ? 1 : -1 };
}
/** How long a walk of n animals takes, until the last one has gone. */
export const walkTime = (n: number) => ((1 + WALK.wide + (n - 1) * WALK.apart) * WALK.cross);

// Stress drums ------------------------------------------------------------------------

export type Beat = { s: string; strong: boolean; either: boolean };
const cut = (c: string) => c.trim().split(/[-·•.|/\s]+/).filter(Boolean);
const upper = (s: string) => s !== s.toLocaleLowerCase('en') && s === s.toLocaleUpperCase('en');
/** The beats of a word, from its syllables with the strong one in capitals: pho-TO-gra-pher. A word of one syllable
 * is strong however it is written. Where two are in capitals the last is the strong one, and the other may go on
 * either drum: a second, lighter stress is not a mistake. Empty when nothing says which is strong. */
export function beatsOf(c: string): Beat[] {
  const parts = cut(c);
  if (parts.length === 1) return [{ s: parts[0].toLocaleLowerCase('en'), strong: true, either: false }];
  const caps = parts.map(upper), last = caps.lastIndexOf(true);
  return last < 0 ? [] : parts.map((s, i) => ({ s: s.toLocaleLowerCase('en'), strong: i === last, either: caps[i] && i !== last }));
}
/** What a teacher should put right in a word's syllables, or nothing. */
export function beatsProblem(it: MiniItem): string {
  const parts = cut(it.c), letters = (s: string) => s.toLocaleLowerCase('en').replace(/[^\p{L}\p{N}]/gu, '');
  if (!it.w.trim() || !parts.length) return '';
  if (letters(it.c) !== letters(it.w)) return `The syllables don’t spell “${it.w.trim()}”.`;
  if (parts.length > 1 && !parts.some(upper)) return 'Put the strong syllable in capitals.';
  if (parts.filter(upper).length > 1) return 'Put only the strongest syllable in capitals.';
  return '';
}
/** Words that good speakers stress in more than one way, most of them British one way and American the other (AD-dress,
 * ad-DRESS). Tapping either is right: each has the syllables, from 0, that can be the strong one. */
const TWO_WAYS = new Map<string, number[]>();
for (const [strong, words] of [
  ['0 1', 'address adult ally ballet baton beret brochure buffet cafe chauffeur cliche croissant debris decade detail dictate donate finance frustrate garage gourmet harass icecream locate massage migrate moustache mustache narrate pate perfume princess research resource robust romance rotate salon translate vibrate weekend applicable attribute contribute controversy distribute formidable hospitable kilometre kilometer premier premiere'],
  ['0 2', 'cigarette magazine mayonnaise margarine employee'], ['1 2', 'advertisement'],
] as const) for (const w of words.split(' ')) TWO_WAYS.set(w, strong.split(' ').map(Number));
const plainWord = (s: string) => s.toLocaleLowerCase('en').normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '');
/** Every way the drums may go for these beats: as the teacher wrote them first. */
const ways = (beats: Beat[]): Beat[][] => {
  const also = TWO_WAYS.get(plainWord(beats.map((b) => b.s).join('')))?.filter((k) => k < beats.length && !beats[k].strong) ?? [];
  // The other pattern counts only for a word written with one of the two.
  return [beats, ...(beats.length > 1 ? also : []).map((k) => beats.map((b, i) => ({ ...b, strong: i === k })))];
};
export type Tap = { big: boolean; t: number };
/** Seconds without a tap that mean the learner has finished. */
export const PAUSE = 2.2;
export type Tapped = { state: 'going' | 'right' | 'wrong'; why?: 'few' | 'many' | 'strong'; slow?: boolean };
/** How a rhythm is going. The order of the drums decides; the timing only earns a kind word (`slow`). */
export function judge(beats: Beat[], taps: Tap[], now: number): Tapped {
  const n = beats.length;
  if (!taps.length || !n) return { state: 'going' };
  if (taps.length > n) return { state: 'wrong', why: 'many' };
  if (taps.length < n) return now - taps[taps.length - 1].t >= PAUSE ? { state: 'wrong', why: 'few' } : { state: 'going' };
  if (!ways(beats).some((w) => taps.every((x, i) => w[i].either || x.big === w[i].strong))) return { state: 'wrong', why: 'strong' };
  const gaps = taps.slice(1).map((x, i) => x.t - taps[i].t);
  return { state: 'right', ...(gaps.some((g) => g > 1.1) ? { slow: true } : {}) };
}
// The taps of the try that is on are steered (world.ts), so everyone hears the drums: k is which try they belong to.
export type Tapping = { k: number; taps: Tap[] };
/** The taps made so far in try n. */
export function tapsIn(m: MiniSteer | null | undefined, n: number): Tap[] {
  const v = m?.v as Tapping | undefined;
  return v && v.k === n && Array.isArray(v.taps) ? v.taps.map((t) => ({ big: !!t.big, t: Number(t.t) || 0 })) : [];
}
/** How long after the last tap another screen says what came of it, if the one that tapped has gone. */
const GONE = 3.6;
/** One tap more, or null when it doesn't count: the beats are all in, or somebody else is tapping this one. */
export function tapOnto(m: MiniSteer | null | undefined, me: string, n: number, beats: Beat[], big: boolean, now: number): Tapping | null {
  const taps = tapsIn(m, n), last = taps[taps.length - 1];
  if (last && (taps.length >= beats.length || (m!.u !== me && now - last.t < GONE))) return null;
  return { k: n, taps: [...taps, { big, t: Math.round(now * 1000) / 1000 }] };
}
/** What came of try n, for this screen to say: 'going' while there is nothing to say, or while it is another's to say. */
export function verdict(m: MiniSteer | null | undefined, me: string, n: number, beats: Beat[], now: number): Tapped {
  const taps = tapsIn(m, n), last = taps[taps.length - 1];
  return !last || (m!.u !== me && now - last.t < GONE) ? { state: 'going' } : judge(beats, taps, now);
}
/** Taps as the teacher reads them: small BIG small. */
export const tapsSaid = (taps: Tap[]) => taps.map((x) => (x.big ? 'BIG' : 'small')).join(' ');
/** When each beat should sound, in seconds: the strong one is longer. */
export function rhythm(beats: Beat[]): { at: number[]; long: number } {
  let t = 0; const at = beats.map((b) => { const was = t; t += b.strong ? 0.52 : 0.34; return was; });
  return { at, long: t };
}

const V = 'iː|uː|ɑː|ɔː|ɜː|eɪ|aɪ|ɔɪ|aʊ|əʊ|oʊ|ɪə|eə|ʊə|[iɪeæʌɒʊuəɑɔɜa]';
/** How many syllables a pronunciation has, and which is the strong one (from 0). */
export function stressIn(ipa: string): { n: number; strong: number } | null {
  const all = [...ipa.matchAll(new RegExp(V, 'g'))].map((m) => m.index!), mark = ipa.indexOf('ˈ');
  if (!all.length || (all.length > 1 && mark < 0)) return null;
  return { n: all.length, strong: all.length === 1 ? 0 : Math.min(all.length - 1, all.filter((i) => i < mark).length) };
}
/** A word's syllables with the strong one in capitals, from how it is said, for the teacher to check: where a syllable
 * ends on paper is partly a matter of taste. Empty when the letters and the sounds can't be matched up. */
export function beatsFrom(word: string, ipa: string): string {
  const w = word.trim().toLocaleLowerCase('en'), said = stressIn(ipa);
  if (!said || !/^[a-z']+$/.test(w)) return '';
  if (said.n === 1) return w.toLocaleUpperCase('en');
  const parts = syllables(w, said.n, said.strong, !/[iɪeəuʊaɒʌɔɑɜː]$/.test(ipa));
  return parts.length === said.n ? parts.map((x, i) => (i === said.strong ? x.toLocaleUpperCase('en') : x)).join('-') : '';
}
const lastWhere = <T,>(list: T[], is: (x: T) => boolean) => { for (let i = list.length - 1; i >= 0; i--) if (is(list[i])) return i; return -1; };
/** The letters of a word cut into n syllables, or fewer when it can't be done. */
function syllables(w: string, n: number, strong: number, closed: boolean): string[] {
  let at: [number, number][] = [...w.matchAll(/[aeiouy]+/g)].map((m) => { let a = m.index!; const b = a + m[0].length; if (a > 0 && w[a] === 'u' && /[qg]/.test(w[a - 1]) && b - a > 1) a++; if (a === 0 && w[0] === 'y' && b > 1) a++; return [a, b] as [number, number]; });
  const drop = (i: number) => { at = at.filter((_, k) => k !== i); }, one = (i: number, c = 'e') => at[i] && at[i][1] - at[i][0] === 1 && w[at[i][0]] === c;
  // An e that is not said: at the end, before an ending, then anywhere it is weak.
  if ((at.length > n || (closed && w.endsWith('e'))) && at.length > 1 && one(at.length - 1) && /e(s|d)?$/.test(w) && w.length - at[at.length - 1][0] <= 2 && !/[^aeiouy]les?$/.test(w)) drop(at.length - 1);
  while (at.length > n) {
    const k = at.findIndex(([a], i) => i > 0 && one(i) && /^e(ful|ment|less|ness|ly|some|time|r|l|n)/.test(w.slice(a)) && i !== strong);
    const weak = k > 0 ? k : at.findIndex(([a, b], i) => i > 0 && i < at.length - 1 && i !== strong && b - a === 1);
    if (weak < 1) return [];
    drop(weak);
  }
  // Two vowels said apart: pi-A-no, cre-ATE. The last pair first.
  while (at.length < n) {
    const k = lastWhere(at, ([a, b]) => b - a > 1 && !/[tscgx]i[aou]/.test(w.slice(a - 1, b)) && !/^(ee|ea|oo|ou|ai|ay|ey|oy|oi|au|ew)$/.test(w.slice(a, b))), any = k >= 0 ? k : lastWhere(at, ([a, b]) => b - a > 1);
    if (any < 0) return [];
    const [a, b] = at[any], mid = b - a > 2 ? b - 1 : a + 1;
    at = [...at.slice(0, any), [a, mid], [mid, b], ...at.slice(any + 1)];
  }
  const cuts = at.slice(1).map(([b], i) => {
    const a = at[i][1], c = w.slice(a, b);
    if (c.length < 2) return a;
    if (/^[^aeiouy]les?$/.test(w.slice(b - 2))) return b - 2;
    // Letters that begin a syllable together stay together.
    const start = /(str|spr|scr|squ|thr|chr|phr|shr|ch|sh|th|ph|wh|qu|bl|br|cl|cr|dr|fl|fr|gl|gr|pl|pr|tr|tw|gu)$/.exec(c)?.[0] ?? (c.length > 2 ? /(st|sp|sk|sc|sm|sn)$/.exec(c)?.[0] : undefined) ?? c.slice(-1);
    return c === 'ck' ? b : b - start.length;
  });
  return [0, ...cuts].map((from, i) => w.slice(from, cuts[i] ?? w.length));
}

// Hot potato --------------------------------------------------------------------------

/** Seconds until the potato goes off in this round. Nothing on the screen may give it away. */
export const fuse = (seed: string, i: number) => 16 + chance(`${seed}:${i}:potato`) * 26;
export type Person = { id: string; name: string };
/** How hot the potato is, 0 to 2, and how quickly it ticks then. It gets hotter and cools again at moments of its own,
 * the same on every screen; they have nothing to do with when it goes off, so a hot one is no sign of the end. */
export const TICKS = [1, 0.7, 0.45];
export function heatAt(seed: string, i: number, t: number): { heat: number; /** Which tick it is, counted from the start of the round. */ tick: number } {
  let from = 0, heat = 0, ticks = 0;
  for (let n = 0; ; n++) {
    // A whole number of ticks, so two never come close together as it changes.
    const beats = Math.round((3 + chance(`${seed}:${i}:heat:${n}`) * 4) / TICKS[heat]), long = beats * TICKS[heat];
    if (t < from + long || n > 60) return { heat, tick: ticks + Math.min(beats, Math.max(0, Math.floor((t - from) / TICKS[heat]))) };
    ticks += beats; from += long; heat = heat === 1 ? (chance(`${seed}:${i}:to:${n}`) < 0.6 ? 2 : 0) : 1;
  }
}
/** Seconds of silence between the end of the ticking and the bang, and seconds a throw takes. */
export const HUSH = 0.2, THROW = 0.42;

/** Everyone there, in the order the potato goes round: the same on every screen. */
export const circle = (there: Person[], seed: string): Person[] => [...there].sort((a, b) => chance(`${seed}:${a.id}`) - chance(`${seed}:${b.id}`) || (a.id < b.id ? -1 : 1));
/** Who the potato is with. v: who it was last passed to. Someone who has gone is skipped: it goes to the next one
 * round. Nobody has passed it yet: it starts with a different person each round. */
export function holder(there: Person[], seed: string, i: number, v?: string | null): string {
  const round = circle(there, seed);
  if (!round.length) return '';
  if (!v) return round[Math.floor(chance(`${seed}:${i}:first`) * round.length)].id;
  if (round.some((p) => p.id === v)) return v;
  const at = chance(`${seed}:${v}`);
  return (round.find((p) => chance(`${seed}:${p.id}`) > at) ?? round[0]).id;
}
/** Who it goes to next. Alone, or on one screen, it comes back to the same person. */
export function nextHolder(there: Person[], seed: string, from: string): string {
  const round = circle(there, seed), k = round.findIndex((p) => p.id === from);
  return round.length ? round[(k + 1) % round.length].id : from;
}
/** Everyone in the picture, up to eight: first the one with the potato, then the others the way it goes round. `place`
 * is where they sit (places.ts, picnic). Of more than eight, those it goes to next and those it has just been with. */
export function seats(there: Person[], seed: string, at: string): { p: Person; place: number }[] {
  const round = circle(there, seed), n = round.length, k = Math.max(0, round.findIndex((p) => p.id === at)), most = Math.min(8, n);
  return Array.from({ length: most }, (_, i) => ({ p: round[(k + (i < 5 || n <= 8 ? i : n - most + i)) % n], place: i }));
}

/** What is steered: who it was passed to, and how many times it has been passed in this round. */
export type Passed = { to: string; n: number };
export const passedTo = (m: MiniSteer | null | undefined): string | null => { const v = m?.v as Passed | undefined; return typeof v?.to === 'string' ? v.to : null; };
/** Friends to pass it round when there is one screen for the whole room. They have no names. */
export const FRIENDS: Person[] = Array.from({ length: 5 }, (_, i) => ({ id: 'friend' + i, name: '' }));
/** A name on its card at the table, in letters everybody can read: a long one is cut short. Names that would then look
 * the same keep more: the letters up to where they part, or the start and the letters where they part. small: a phone,
 * either way up. */
export function cardName(name: string, everyone: string[], small: boolean): string {
  const most = small ? 8 : 12, chars = [...name], others = [...new Set(everyone)].filter((x) => x !== name).map((x) => [...x]);
  if (chars.length <= most) return name;
  const cut = (all: string[], n: number) => (all.length > n ? all.slice(0, n - 1).join('').trimEnd() + '…' : all.join('')), alike = others.filter((x) => cut(x, most) === cut(chars, most));
  if (!alike.length) return cut(chars, most);
  const part = Math.max(...alike.map((x) => { let i = 0; while (i < x.length && x[i] === chars[i]) i++; return i; }));
  if (part + 2 <= most + 3) return cut(chars, Math.max(most, part + 2));
  const ends = (all: string[]) => all.slice(0, most - 4).join('').trimEnd() + '…' + all.slice(part, part + 3).join('').trim();
  return alike.some((x) => ends(x) === ends(chars)) ? name : ends(chars);
}
