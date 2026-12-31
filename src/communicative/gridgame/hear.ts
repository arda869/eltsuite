// What a learner said or typed, against the sentence of a square. Pure: the server's engine decides with it, and the
// screen uses it for its hints. It is built on the parts every speaking game shares (src/lib/spokenMatch.ts): those
// forgive a word the browser heard a little wrong; this keeps the grammar strict, because the sentence is the game.
import { plainI } from '../../lib/plainI';
import { alike, matchSpoken, spokenWords } from '../../lib/spokenMatch';
import { cellId, goesTogether, otherWays, sentenceAt, twoThings, type GridWords } from './sentences';
import { ingOf, OTHER_FORMS, pastOf, sOf, verbOf } from './verbs';

/** Why it wasn't right yet: said as a quiet hint, never with the answer. word: what to look at again. */
export type Slip = { why: 'other' | 'question' | 'ending' | 'missing' | 'word' | 'again'; word?: string };
export type Judged = { ok: true } | ({ ok: false } & Slip);

// “she’s” may be “she is” or “she has”, so what was heard is read both ways.
const SHORT: [RegExp, string][] = [[/\bcan'?t\b|\bcannot\b/g, 'can not'], [/\bwon'?t\b/g, 'will not'], [/\bshan'?t\b/g, 'shall not'], [/n't\b/g, ' not'], [/\b(do|does|did|is|are|was|were|has|have|should|would|could)nt\b/g, '$1 not'], [/'re\b/g, ' are'], [/'ll\b/g, ' will'], [/'ve\b/g, ' have'], [/\bi'm\b|\bim\b/g, 'i am'], [/\bgonna\b/g, 'going to'], [/\bgotta\b/g, 'have to'], [/\blet'?s\b/g, 'let us']];
const open = (t: string) => SHORT.reduce((s, [a, b]) => s.replace(a, b), plainI(t).toLocaleLowerCase().replace(/[’`]/g, "'"));
const NUMBERS = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' '), TENS = 'x x twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
/** A number in words: 2,500 is “two thousand five hundred”. */
export function inWords(n: number): string {
  if (n < 20) return NUMBERS[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + NUMBERS[n % 10] : '');
  if (n < 1000) return `${NUMBERS[Math.floor(n / 100)]} hundred${n % 100 ? ' and ' + inWords(n % 100) : ''}`;
  if (n < 1e6) return `${inWords(Math.floor(n / 1000))} thousand${n % 1000 ? (n % 1000 < 100 ? ' and ' : ' ') + inWords(n % 1000) : ''}`;
  return `${inWords(Math.floor(n / 1e6))} million${n % 1e6 ? ' ' + inWords(n % 1e6) : ''}`;
}
const ORDINAL: Record<string, string> = { one: 'first', two: 'second', three: 'third', five: 'fifth', eight: 'eighth', nine: 'ninth', twelve: 'twelfth' };
const ordinal = (n: number) => { const w = inWords(n).split(' '), last = w.pop()!; return [...w, ORDINAL[last] ?? (/y$/.test(last) ? last.slice(0, -1) + 'ieth' : last + 'th')].join(' '); };
const words = (t: string) => spokenWords(open(t));
/** The ways one version of what was said can be read. */
const readings = (t: string) => { const o = open(t); return (/'s\b/.test(o) ? [o.replace(/'s\b/g, ' is'), o.replace(/'s\b/g, ' has'), o] : [o]).map((x) => spokenWords(x)); };

const SAME: string[][] = 'their there|to too two|for four|write right|see sea|meet meat|by buy bye|wear where|hour our|son sun|no know|won one|flour flower|week weak|new knew|be bee|i eye|mail male|pair pear|plane plain|road rode|whether weather|wait weight|hole whole|piece peace|break brake|tail tale|here hear|steak stake|theatre theater|favourite favorite|colour color|centre center|grey gray|practise practice|programme program|tv television|taxi cab|mum mom|ok okay'.split('|').map((x) => x.split(' '));
// Words that carry the grammar: near enough is not enough.
const GRAMMAR = new Set('i you he she it we they my your his her its our their am is are was were be been being do does did have has had will would can could should not a an the to than more less in on at under over behind between next front this that these those going go goes gone went used use'.split(' '));
const ASKS = new Set('am is are was were do does did has have will can should'.split(' '));
const forms = (heading: string) => { const { v } = verbOf(heading); return new Set([v, sOf(v), ingOf(v), ...pastOf(v), ...pastOf(v).map((x) => OTHER_FORMS[x] ?? x)]); };

type Sentence = { r: number; c: number; ways: string[][]; verb: Set<string>; names: Set<string> };
const lines = new WeakMap<GridWords, Sentence[]>();
function sentences(g: GridWords): Sentence[] {
  let all = lines.get(g);
  if (!all) lines.set(g, all = g.side.flatMap((side, r) => g.top.flatMap((top, c) => {
    const main = sentenceAt(g, r, c); if (!main || !goesTogether(g, r, c)) return [];
    const name = side.replace(/\s*\([^)]*\)/, '').trim();
    return [{ r, c, ways: [main, ...otherWays(g, r, c)].map(words), verb: g.pattern === 'verbs' ? forms(top) : new Set<string>(), names: new Set(/^[A-Z]/.test(name) && name !== 'I' ? words(name) : []) }];
  })));
  return all;
}

type Fit = { ok: boolean; slip?: Slip; near: number };
/** One heard word for one wanted: the same to somebody listening, a slip in the grammar, or another word. */
function pair(h: string, w: string, s: Sentence): 'same' | 'ending' | 'other' {
  if (h === w || OTHER_FORMS[w] === h || SAME.some((x) => x.includes(h) && x.includes(w))) return 'same';
  if (s.verb.has(h) && s.verb.has(w)) return 'ending';
  if (GRAMMAR.has(h) || GRAMMAR.has(w)) return 'other';
  if (s.names.has(w)) return h.length > 1 && (h[0] === w[0] || alike(h, w) > 0) ? 'same' : 'other';
  const near = alike(h, w);
  if (near === 1) return s.verb.has(w) || w.replace(/e?s$/, '') === h || h.replace(/e?s$/, '') === w ? 'ending' : 'same';
  return near >= 0.7 ? 'same' : 'other';
}
function fits(said: string[], want: string[], s: Sentence): Fit {
  // Extra words before or after are fine: “Um, she plays tennis.” So is putting it right yourself: “She play, she plays tennis.”
  const whole = want.join('');
  // The browser may split or join a word: “week ends”, “skate board”.
  for (let a = 0; a < said.length; a++) for (let b = a + 1, t = said[a]; t.length <= whole.length; t += said[b++]) { if (t === whole) return { ok: true, near: 1 }; if (b >= said.length) break; }
  for (let at = 0; at + want.length <= said.length; at++) if (want.every((w, i) => pair(said[at + i], w, s) === 'same')) return { ok: true, near: 1 };
  // Not right: line the two up, and say where they part.
  const n = said.length, m = want.length, cost = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) cost[i][j] = !i ? j : !j ? i * 0.6 : Math.min(cost[i - 1][j] + 0.6, cost[i][j - 1] + 1, cost[i - 1][j - 1] + { same: 0, ending: 0.4, other: 1.2 }[pair(said[i - 1], want[j - 1], s)]);
  const told = (i: number) => (said[i + 1] === 'not' ? `${said[i]}n’t` : said[i]);
  const missing: string[] = [], ending: string[] = [], other: string[] = [];
  for (let i = n, j = m; i > 0 || j > 0;) {
    const how = i && j ? pair(said[i - 1], want[j - 1], s) : 'other', by = i && j ? cost[i - 1][j - 1] + { same: 0, ending: 0.4, other: 1.2 }[how] : Infinity;
    if (by <= cost[i][j] + 1e-9) { if (how === 'ending') ending.push(told(i - 1)); if (how === 'other') other.push(told(i - 1)); i--; j--; }
    else if (j && cost[i][j - 1] + 1 <= cost[i][j] + 1e-9) { missing.push(want[j - 1]); j--; } else { if (i > 1) other.push(told(i - 1)); i--; }
  }
  const near = Math.max(0, 1 - cost[n][m] / Math.max(1, m));
  return { ok: false, near, slip: near < 0.5 ? { why: 'again' } : ending.length ? { why: 'ending', word: ending[0] } : other.length ? { why: 'word', word: other[0] } : missing.length ? { why: 'missing' } : { why: 'again' } };
}
const bestFit = (versions: string[][], s: Sentence): Fit => {
  let best: Fit = { ok: false, near: -1, slip: { why: 'again' } };
  for (const v of versions) for (const w of s.ways) { const f = fits(v, w, s); if (f.ok) return f; if (f.near > best.near) best = f; }
  return best;
};
const versionsOf = (heard: readonly string[]) => heard.slice(0, 6).flatMap((h) => readings(String(h).slice(0, 240))).filter((v) => v.length);

/** Was the sentence of this square said, and said right? */
export function judge(heard: readonly string[], g: GridWords, r: number, c: number): Judged {
  const s = sentences(g).find((x) => x.r === r && x.c === c), versions = versionsOf(heard);
  if (!s || !versions.length) return { ok: false, why: 'again' };
  if (isPlain(g)) { const p = hearSquare(heard, g); return p.sure === cellId(r, c) || (!p.sure && p.maybe.includes(cellId(r, c)) && p.maybe.length < 3) ? { ok: true } : { ok: false, why: p.sure ? 'other' : 'again' }; }
  const f = bestFit(versions, s);
  if (f.ok) return { ok: true };
  if (g.form === 'ask' && g.pattern !== 'collocation' && !versions.some((v) => v.slice(0, 2).some((w) => ASKS.has(w)))) return { ok: false, why: 'question' };
  if (sentences(g).some((x) => x !== s && bestFit(versions, x).ok)) return { ok: false, why: 'other' };
  return { ok: false, ...f.slip! };
}
export const slipText = (s: Slip): string => ({
  other: 'That’s the sentence for another square. Look at both headings again.',
  question: 'Nearly. Make it a question.',
  ending: `Nearly. Look at “${s.word}” again.`, word: `Nearly. Look at “${s.word}” again.`, missing: 'Nearly. A small word is missing.',
  again: 'Not quite. Look at both headings and try again.',
}[s.why]);

// Which square was it? For Secret picture, where the listener marks what was heard ---------------------------

const LETTERS: Record<string, string> = { a: 'a ay eh hey', b: 'b be bee', c: 'c see sea', d: 'd dee', e: 'e ee', f: 'f eff ef if', g: 'g gee jee', h: 'h aitch haitch age', i: 'i eye aye', j: 'j jay', k: 'k kay ok', l: 'l el elle ell hell', m: 'm em am', n: 'n en an and', o: 'o oh owe', p: 'p pee pea', q: 'q queue cue', r: 'r are our ar', s: 's ess as yes', t: 't tea tee', u: 'u you', v: 'v vee we', w: 'w double-u double-you', x: 'x ex eggs', y: 'y why', z: 'z zed zee said' };
const isPlain = (g: GridWords) => g.pattern === 'own';
const variants = new Map<string, string[]>();
/** The ways a heading may be written down by somebody, or some machine, who heard it. */
export function waysToHear(heading: string): string[] {
  const had = variants.get(heading); if (had) return had;
  const h = heading.trim(), out = new Set([words(h).join(' ')]), num = /^[£$€]?(\d[\d,]*)(?:\.(\d\d?))?(st|nd|rd|th)?$/.exec(h);
  if (/^[a-z]$/i.test(h)) for (const x of LETTERS[h.toLowerCase()].split(' ')) out.add(x.replace(/-/g, ' '));
  if (num) {
    const n = Number(num[1].replace(/,/g, '')), full = inWords(n), plain = num[1].replace(/,/g, '');
    if (num[3]) { out.add(ordinal(n)); out.add(plain + num[3]); out.add(plain); }
    else {
      for (const x of [plain, full, full.replace(/ and /g, ' '), full.replace(/^one /, 'a ')]) out.add(x);
      if (n >= 1000 && n < 2100) { const a = Math.floor(n / 100), b = n % 100; out.add(`${inWords(a)} ${b ? (b < 10 ? 'oh ' : '') + inWords(b) : 'hundred'}`); out.add(`${a} ${String(b).padStart(2, '0')}`); }
      if (num[2]) { for (const x of [`${full} pounds ${inWords(Number(num[2]))}`, `${full} ${inWords(Number(num[2]))}`, `${plain} ${num[2]}`]) out.add(x); } else if (/^[£$€]/.test(h)) for (const x of ['pounds', 'dollars', 'euros']) { out.add(`${plain} ${x}`); out.add(`${full} ${x}`); }
    }
    if (n < 10 && !num[3]) for (const x of { 1: ['won'], 2: ['to', 'too'], 4: ['for'], 6: ['sick'], 8: ['ate'] }[n] ?? []) out.add(x);
  }
  const all = [...out].map((x) => x.trim()).filter(Boolean); variants.set(heading, all); return all;
}
export type Square = { /** One square, clearly. */ sure?: string; /** The ones it could have been. */ maybe: string[] };
export function hearSquare(heard: readonly string[], g: GridWords): Square {
  const cells = g.side.flatMap((_, r) => g.top.map((_, c) => cellId(r, c))).filter((id) => { const [r, c] = id.split(':').map(Number); return goesTogether(g, r, c); });
  if (!isPlain(g)) {
    const versions = versionsOf(heard); if (!versions.length) return { maybe: [] };
    const right = sentences(g).filter((s) => bestFit(versions, s).ok).map((s) => cellId(s.r, s.c));
    if (right.length === 1) return { sure: right[0], maybe: right };
    const m = matchSpoken([...heard], cells.map((id) => { const [r, c] = id.split(':').map(Number); return { id, parts: [g.pattern === 'compare' ? twoThings(g.side[r])[0] : g.side[r].replace(/\s*\([^)]*\)/, ''), g.top[c]] }; }));
    return right.length ? { maybe: right } : m;
  }
  const fill = /\b(?:the|letter|number|of|on|at|point|square|and|um|er|please|it is|its|that is)\b/g, found: string[][] = [];
  for (const h of heard.slice(0, 6)) {
    const said = ' ' + open(String(h).slice(0, 120)).replace(/(\d),(?=\d{3})/g, '$1').replace(/(\d)(?!st|nd|rd|th|\d|\s)/g, '$1 ').replace(/(st|nd|rd|th)(?=[a-z])/g, '$1').replace(/[^\p{L}\p{N}']+/gu, ' ').trim() + ' ';
    const exact = said.trim(), loose = (t: string) => t.replace(fill, ' ').replace(/\s+/g, ' ').trim(), a = loose(said), here: string[] = [];
    for (const id of cells) {
      const [r, c] = id.split(':').map(Number), tops = waysToHear(g.top[c]), sides = waysToHear(g.side[r]);
      const same = (x: string, y: string) => { const j = `${x} ${y}`, k = loose(j); return exact === j || (a === k && !!k) || a.replace(/ /g, '') === k.replace(/ /g, ''); };
      if (tops.some((t) => sides.some((s) => same(t, s) || same(s, t)))) here.push(id);
    }
    if (here.length) found.push(here);
  }
  if (!found.length) {
    // Longer headings (months, times, words) may be heard a little wrong.
    const m = matchSpoken([...heard], cells.map((id) => { const [r, c] = id.split(':').map(Number); return { id, parts: [g.side[r], g.top[c]] }; }));
    return g.side.some((x) => x.length < 3) || g.top.some((x) => x.length < 3) ? { maybe: [] } : m;
  }
  return found[0].length === 1 ? { sure: found[0][0], maybe: [found[0][0]] } : { maybe: found[0].slice(0, 3) };
}
