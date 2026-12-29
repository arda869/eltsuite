// Finds the word somebody meant to type. Pure and fast, with no page and no network: the data goes in (fixData.ts),
// a word and the words before it go in, and what to put there comes out, or nothing. Being wrong is worse than doing
// nothing, so nothing is said below SURE. The numbers in TUNE come from test/typo-measure.mjs, never from taste.

export type FixData = {
  /** Every word in the chosen English: small letters in `real`, names and the like as they are written in `names`. */
  real: Set<string>; names: Set<string>;
  /** Common words, the commonest first. */
  common: string[];
  /** Words that look like typos and are not: other Englishes, classroom words, first names, other languages. */
  known: Set<string>;
  /** Hashes of words never to put in anybody's text. */
  never: Set<number>;
  /** Pairs of common words that often stand together: the first word, then the ones after it, the likeliest first. */
  pairs: Map<string, string[]>;
};
export type FixAsk = {
  word: string;
  /** What stands before it in the same sentence, the nearest last. Empty at the start of a sentence. */
  before: string[];
  /** The key that ended the word. */
  end?: string;
  /** Leave i alone: something else puts it right here. */
  leaveI?: boolean;
};
/** `text` takes the place of the word, or with `join` of the word before it too, and the space between them. */
export type FixFound = { text: string; join?: boolean };

export const TUNE = {
  /** How much more likely than everything else together the word must be. */
  sure: 0.9, sureShort: 0.77, sureStart: 0.95,
  /** How much the commonness of a word counts, beside how close it is. */
  common: 0.66,
  /** The chance that it is a word we don't know, by its length. */
  odd: [9, 9, 9, -8.4, -8.7, -12.4, -13.7, -15, -16.5, -17, -17],
  swap: 1.3, swapFirst: 1.3,
  miss: 2.3, missDouble: 1.4, missLast: 4,
  extra: 3.6, extraDouble: 0.3, extraNear: 3.1, extraLast: 6,
  near: 3.1, vowel: 4.9, sound: 5.2, other: 5.2,
  first: 3.2, second: 2,
  pair: 2.5, noPair: 0,
  /** Two real words run together, or a real word with an ending: maybe a word on purpose, and this many times likelier. */
  built: 15,
  /** A space missed between two words that often stand together. */
  space: 4.8,
  past: 3, most: 11,
};

const NEAR: Record<string, string> = { q: 'wa', w: 'qeas', e: 'wrsd', r: 'etdf', t: 'ryfg', y: 'tugh', u: 'yihj', i: 'uojk', o: 'ipkl', p: 'ol', a: 'qwsz', s: 'awedzx', d: 'serfxc', f: 'drtgcv', g: 'ftyhvb', h: 'gyujbn', j: 'huiknm', k: 'jiolm', l: 'kop', z: 'asx', x: 'zsdc', c: 'xdfv', v: 'cfgb', b: 'vghn', n: 'bhjm', m: 'njk' };
const SOUNDS = new Set(['sc', 'cs', 'ck', 'kc', 'sz', 'zs', 'gj', 'jg', 'iy', 'yi', 'dt', 'td', 'fv', 'vf', 'uw', 'wu', 'ey', 'ye', 'xc', 'cx', 'kq', 'qk', 'mn', 'nm', 'bp', 'pb']);
const vowel = (c: string) => 'aeiou'.includes(c);
const RUN: Record<string, string> = {
  dont: "don't", doesnt: "doesn't", didnt: "didn't", isnt: "isn't", arent: "aren't", wasnt: "wasn't", werent: "weren't", havent: "haven't", hasnt: "hasn't", hadnt: "hadn't", couldnt: "couldn't", wouldnt: "wouldn't", shouldnt: "shouldn't", mustnt: "mustn't", neednt: "needn't", mightnt: "mightn't",
  im: "I'm", ive: "I've", youre: "you're", youve: "you've", youll: "you'll", youd: "you'd", theyre: "they're", theyve: "they've", theyll: "they'll", theyd: "they'd", weve: "we've", itll: "it'll", thats: "that's", thatll: "that'll", whats: "what's", wheres: "where's", theres: "there's", heres: "here's", hows: "how's", whos: "who's", couldve: "could've", wouldve: "would've", shouldve: "should've", oclock: "o'clock",
};
/** The slips everyone makes, where another word is close enough to make it unsure. */
const SURE: Record<string, string> = {
  teh: 'the', hte: 'the', adn: 'and', nad: 'and', thier: 'their', recieve: 'receive', recieved: 'received', becuase: 'because', beacuse: 'because', seperate: 'separate', definately: 'definitely', occured: 'occurred', untill: 'until', wich: 'which', woudl: 'would', shoudl: 'should', coudl: 'could', langauge: 'language', exmaple: 'example', studnet: 'student', studnets: 'students', teachre: 'teacher',
  yuo: 'you', waht: 'what', taht: 'that', tihs: 'this', thsi: 'this', htis: 'this', jsut: 'just', knwo: 'know', konw: 'know', wiht: 'with', freind: 'friend', freinds: 'friends', grammer: 'grammar', becouse: 'because', becasue: 'because', bcause: 'because', peopel: 'people', poeple: 'people', truely: 'truly', tommorow: 'tomorrow', tomorow: 'tomorrow', wnat: 'want', liek: 'like', ahve: 'have', hvae: 'have', haev: 'have', wtih: 'with', whcih: 'which', whihc: 'which', tehy: 'they', thye: 'they', tehn: 'then', thna: 'than', soem: 'some', mroe: 'more', omre: 'more', siad: 'said', abotu: 'about', aobut: 'about', wehn: 'when', whne: 'when', thigns: 'things', goign: 'going', wokr: 'work', hwo: 'how', todya: 'today', amd: 'and', btu: 'but', lsat: 'last',
};
/** Typed as one word, always two. The pairs find others by themselves. */
const APART: Record<string, string> = { alot: 'a lot', atleast: 'at least', aswell: 'as well', infact: 'in fact', eachother: 'each other', incase: 'in case', inorder: 'in order', ofcourse: 'of course', noone: 'no one', highschool: 'high school' };
/** Names that everyone writes with a capital, for englsih and wendesday. */
const CAPITAL = 'Monday Tuesday Wednesday Thursday Friday Saturday Sunday January February April June July September October November December English British American Spanish French German Italian Turkish Chinese Japanese Russian Arabic Portuguese Christmas Easter London England Britain Europe'.split(' ');
/** From this many letters a word can have two slips in it. */
const TWO_FROM = 6;
/** What is put right with nothing else to go on: the slips everyone makes. The page has these before the words have come. */
export function sureFix(ask: FixAsk): FixFound | null {
  const { word } = ask, w = flat(word), out = Object.hasOwn(SURE, w) ? SURE[w] : Object.hasOwn(RUN, w) ? RUN[w] : null, capital = /^[A-Z][a-z'’]*$/.test(word);
  if (!out || (word !== word.toLowerCase() && !(capital && !ask.before.length)) || ask.before.some((b) => /[^\x00-\x7f’é…]/.test(b))) return null;
  return { text: capital ? out[0].toUpperCase() + out.slice(1) : out };
}
const LETTERS = /^(?:a|e|i|o|u|y|vowel|vowels|letter|letters|sound|sounds|part|section|question|option|point|item|page|type|phoneme|an|and|or)$/;
/** Endings, and how long the word before one must be. */
const ENDINGS: [string, number][] = [['ed', 2], ['er', 3], ['est', 3], ['es', 3], ['s', 3], ['ly', 4], ['ish', 4], ['y', 4], ['ness', 4], ['less', 4], ['ful', 4], ['able', 4]];
const STARTS = /^(?:un|re|pre|non|mis|over|under|co|sub|multi|anti|semi|out|micro|mini|super|inter|self|post|de|up)(.{3,})$/;

export const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const bits = (n: number) => { n -= (n >>> 1) & 0x55555555; n = (n & 0x33333333) + ((n >>> 2) & 0x33333333); return Math.imul((n + (n >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24; };
const mask = (s: string) => { let m = 0; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i) - 97; if (c >= 0 && c < 26) m |= 1 << c; } return m; };
const flat = (s: string) => s.toLowerCase().replace(/’/g, "'");

/** Two keys next to each other, two vowels, two letters that sound alike: a table, so a look-up is quick. */
const KIND = new Uint8Array(1024);
for (let i = 0; i < 26; i++) for (let j = 0; j < 26; j++) { const a = String.fromCharCode(97 + i), b = String.fromCharCode(97 + j); KIND[(i + 1) * 32 + j + 1] = NEAR[a].includes(b) ? 1 : vowel(a) && vowel(b) ? 2 : SOUNDS.has(a + b) ? 3 : 0; }
const code = (c: number) => (c >= 97 && c <= 122 ? c - 96 : 0);
const WIDE = 32, cost = [new Float64Array(WIDE), new Float64Array(WIDE), new Float64Array(WIDE)], edits = [new Uint8Array(WIDE), new Uint8Array(WIDE), new Uint8Array(WIDE)];

/** How unlikely it is that someone who means `want` types `got`, in edits that weigh what they should. */
export function distance(got: string, want: string, most = TUNE.most): number {
  const T = TUNE, n = got.length, m = want.length, far = 2;
  if (n >= WIDE || m >= WIDE || Math.abs(n - m) > far) return Infinity;
  let [c2, c1, c0] = cost, [e2, e1, e0] = edits;
  const miss = (j: number) => (want.charCodeAt(j) === want.charCodeAt(j - 1) || want.charCodeAt(j) === want.charCodeAt(j + 1) ? T.missDouble : j === m - 1 && !want.endsWith('ing') ? T.missLast : T.miss) + (j === 0 ? T.first : 0);
  const extra = (i: number) => { const a = got.charCodeAt(i), p = got.charCodeAt(i - 1), q = got.charCodeAt(i + 1); return (a === p || a === q ? T.extraDouble : KIND[code(a) * 32 + code(p)] === 1 || KIND[code(a) * 32 + code(q)] === 1 ? T.extraNear : i === n - 1 ? T.extraLast : T.extra) + (i === 0 ? T.first : 0); };
  c1.fill(Infinity); c1[0] = 0; e1[0] = 0;
  for (let j = 1; j <= Math.min(m, far); j++) { c1[j] = c1[j - 1] + miss(j - 1) + T.second * e1[j - 1]; e1[j] = e1[j - 1] + 1; }
  for (let i = 1; i <= n; i++) {
    c0.fill(Infinity); let least = Infinity; const a = got.charCodeAt(i - 1), from = Math.max(0, i - far), to = Math.min(m, i + far), ex = extra(i - 1);
    for (let j = from; j <= to; j++) {
      let c = c1[j] + ex + T.second * e1[j], k = e1[j] + 1;
      if (j > 0) {
        const b = want.charCodeAt(j - 1);
        if (a === b) { if (c1[j - 1] <= c) { c = c1[j - 1]; k = e1[j - 1]; } }
        else {
          const kind = KIND[code(a) * 32 + code(b)], s = c1[j - 1] + (kind === 1 ? T.near : kind === 2 ? T.vowel : kind === 3 ? T.sound : T.other) + (i === 1 && j === 1 ? T.first : 0) + T.second * e1[j - 1];
          if (s < c) { c = s; k = e1[j - 1] + 1; }
          if (i > 1 && j > 1 && a === want.charCodeAt(j - 2) && got.charCodeAt(i - 2) === b) { const t = c2[j - 2] + (j === 2 ? T.swapFirst : T.swap) + T.second * e2[j - 2]; if (t < c) { c = t; k = e2[j - 2] + 1; } }
        }
        const left = c0[j - 1] + miss(j - 1) + T.second * e0[j - 1];
        if (left < c) { c = left; k = e0[j - 1] + 1; }
      }
      c0[j] = c; e0[j] = k;
      if (c < least) least = c;
    }
    if (least > most) return Infinity;
    [c2, c1, c0] = [c1, c0, c2]; [e2, e1, e0] = [e1, e0, e2];
  }
  return c1[m];
}

export class Fixer {
  private words: string[] = []; private masks!: Int32Array; private score!: Float32Array; private lengths: number[][] = [];
  private rank = new Map<string, number>(); private cap = new Map<string, string>();
  private data: FixData;
  constructor(data: FixData) {
    this.data = data;
    data.common.forEach((w, i) => { if (!this.rank.has(w)) this.rank.set(w, i); });
    for (const w of CAPITAL) this.cap.set(w.toLowerCase(), w);
    const list = new Set<string>([...data.real].filter((w) => w.length > 1 && /^[a-z']+$/.test(w) && !w.endsWith("'s")));
    for (const w of Object.values(RUN)) list.add(w);
    for (const w of this.cap.keys()) list.add(w);
    this.words = [...list];
    this.masks = new Int32Array(this.words.length); this.score = new Float32Array(this.words.length);
    this.words.forEach((w, i) => { this.masks[i] = mask(w); this.score[i] = this.likely(w); (this.lengths[w.length] ??= []).push(i); });
    for (const l of this.lengths) l?.sort((a, b) => this.score[b] - this.score[a]);
  }
  private likely(w: string) { return -TUNE.common * Math.log((this.rank.get(w) ?? (w.includes("'") ? 400 : this.cap.has(w) ? 1500 : 60000)) + 20); }
  private set(w: string): string | undefined { for (const list of [SURE, RUN, APART]) if (Object.hasOwn(list, w)) return list[w]; return undefined; }
  private at(w: string) { return this.rank.get(w) ?? 1e9; }
  /** A word somebody may well have meant as it is. */
  known(word: string): boolean {
    const w = flat(word), { real, names, known } = this.data;
    if (real.has(w) || this.rank.has(w) || known.has(w) || names.has(word) || names.has(w[0]?.toUpperCase() + w.slice(1)) || names.has(w.toUpperCase())) return true;
    const own = /^(.+)'s?$/.exec(w);
    return !!own && !(w in RUN) && (this.known(own[1]) || this.known(own[1] + 's'));
  }
  /** Made from real words, so maybe on purpose: goed, prelisten, wordwall. */
  private built(w: string, want: string): boolean {
    const { real } = this.data, ends = (stem: string, least: number) => stem.length >= least && real.has(stem) && this.at(stem) < 15000;
    for (const [end, least] of ENDINGS) {
      if (!w.endsWith(end)) continue;
      const a = w.slice(0, -end.length), verb = end !== 's' && least < 4;
      for (const stem of verb ? [a, a + 'e', a.replace(/(.)\1$/, '$1')] : [a]) if (ends(stem, least)) {
        // occured for occurred is a typo; teached for teaches is not.
        if (want.length === w.length + 1 && want === stem + stem[stem.length - 1] + end) continue;
        return true;
      }
    }
    const start = STARTS.exec(w);
    if (start && real.has(start[1]) && this.at(start[1]) < 15000) return true;
    for (let i = 3; i <= w.length - 3; i++) if (this.at(w.slice(0, i)) < 6000 && this.at(w.slice(i)) < 6000) return true;
    return false;
  }
  private follows(prev: string | undefined, w: string): number {
    const row = prev ? this.data.pairs.get(prev) : undefined;
    return row ? row.indexOf(w) : -1;
  }
  find(ask: FixAsk): FixFound | null {
    this.last = null;
    const { word } = ask, w = flat(word), before = ask.before.map(flat), prev = before[before.length - 1];
    if (!/^[A-Za-z][A-Za-z'’]*$/.test(word) || w.length > 24) return null;
    if (word === 'i') return !ask.leaveI && (ask.end === ' ' || ask.end === ',') && !(prev && (prev.length === 1 || LETTERS.test(prev) || !this.known(prev))) && before.every((b) => this.known(b)) ? { text: 'I' } : null;
    const upper = word !== w.replace(/'/g, word.includes('’') ? '’' : "'") && word.length > 1 && word === word.toUpperCase(), capital = /^[A-Z][a-z'’]*$/.test(word);
    if (!upper && !capital && /[A-Z]/.test(word)) return null;
    if (capital && before.length) return null; // a name, or somebody else's word
    if (upper && !(before.length && ask.before.slice(-2).every((b) => b.length > 1 && b === b.toUpperCase()))) return null; // short for something
    if (this.known(w) && (!Object.hasOwn(SURE, w) || this.data.real.has(w) || word !== w)) return this.joined(word, w, ask, prev, before);
    // Words that aren't English before it: this one may be the same.
    const odd = ask.before.slice(-4).filter((b) => b.length > 1 && !/\d/.test(b) && !/^[A-Z]/.test(b) && !this.known(b)).length;
    if (ask.before.slice(-6).some((b) => /[^\x00-\x7f’é…]/.test(b)) || odd >= 2 || (odd && before.length <= 3 && odd * 2 >= Math.min(4, before.length))) return this.joined(word, w, ask, prev, before);
    const joined = this.joined(word, w, ask, prev, before);
    if (joined) return joined;
    const out = this.nearest(w, prev, capital);
    if (!out || this.data.never.has(hash(out.split(' ')[0]))) return null;
    return { text: this.dressed(out, word, capital, upper) };
  }
  private dressed(out: string, word: string, capital: boolean, upper: boolean) {
    let s = this.cap.get(out) ?? out;
    if (upper) s = s.toUpperCase(); else if (capital) s = s[0].toUpperCase() + s.slice(1);
    return word.includes('’') ? s.replace(/'/g, '’') : s;
  }
  /** A space in the wrong place: “th ebook”, “t he”, “langu age”. */
  private joined(word: string, w: string, ask: FixAsk, prev: string | undefined, before: string[]): FixFound | null {
    const raw = ask.before[ask.before.length - 1], older = before[before.length - 2];
    if (!prev || !/^[A-Za-z]+$/.test(raw) || /^[A-Z]/.test(word) || this.data.real.has(prev) || (this.known(prev) && (prev !== 'th' || /\d$/.test(older ?? ''))) || (/^[A-Z]/.test(raw) && ask.before.length > 1)) return null;
    const cap = /^[A-Z]/.test(raw), put = (s: string) => ({ text: cap ? s[0].toUpperCase() + s.slice(1) : s, join: true });
    if (raw.length > 1 && raw === raw.toUpperCase()) return null;
    const whole = prev + w;
    if (whole.length > 2 && this.at(whole) < (this.data.real.has(w) ? 3000 : 12000) && this.data.real.has(whole) && !(prev.length === 1 && w.length === 1)) return put(whole);
    if (w.length > 2) {
      const a = prev + w[0], b = w.slice(1);
      if (this.at(a) < 2000 && this.at(b) < 8000 && this.data.real.has(a) && this.data.real.has(b) && (this.follows(a, b) >= 0 || this.at(a) < 60) && (older === undefined || this.known(older))) return put(a + ' ' + b);
    }
    return null;
  }
  private nearest(w: string, prev: string | undefined, start: boolean): string | null {
    const T = TUNE, set = this.set(w);
    if (set) return set;
    if (w.length < 3 || w.includes("'") && w.length < 5) return null;
    const found = this.near(w, prev);
    if (!found.length) return null;
    let all = Math.exp(T.odd[w.length] ?? T.odd[T.odd.length - 1]), top = found[0];
    for (const f of found) { all += Math.exp(f.s); if (f.s > top.s) top = f; }
    if (!top.w.includes(' ') && this.built(w, top.w)) all += Math.exp(top.s) * T.built;
    const p = Math.exp(top.s) / all;
    this.last = { word: top.w, p };
    return p >= (w.length < 5 ? T.sureShort : start ? T.sureStart : T.sure) ? top.w : null;
  }
  /** Every word close enough to be meant, with how likely each is. */
  near(w: string, prev: string | undefined): { s: number; w: string }[] {
    const T = TUNE, m = mask(w), n = w.length, found: { s: number; w: string }[] = [], seen = new Set<number>(), row = prev ? this.data.pairs.get(prev) : undefined;
    let best = -Infinity;
    // The e of a past form is the letter most often missed: likd is liked, not like.
    const past = /[^aeiou]d$/.test(w) ? w.slice(0, -1) + 'ed' : '';
    // One edit first, then two for longer words, and in each length the commonest first: once a word is too rare to
    // matter beside the best so far, so are all the ones after it.
    for (const far of n >= TWO_FROM ? [1, 2] : [1]) for (const len of [n, n + 1, n - 1, n + 2, n - 2]) {
      if (len < 2 || Math.abs(len - n) > far) continue;
      const least = far === 1 ? T.swap : T.swap + T.extraDouble + T.second;
      for (const i of this.lengths[len] ?? []) {
        const base = this.score[i];
        if (base + T.pair - least < best - 6) break;
        if (bits(this.masks[i] ^ m) > far * 2 || seen.has(i)) continue;
        const d = distance(w, this.words[i], T.most);
        if (d > T.most) continue;
        const k = row ? row.indexOf(this.words[i]) : -1, s = base - d + (past === this.words[i] ? T.past : 0) + (k >= 0 ? T.pair * (1 - k / (row!.length + 10)) : row ? -T.noPair : 0);
        seen.add(i); found.push({ s, w: this.words[i] });
        if (s > best) best = s;
      }
    }
    // Two words with the space missed: “ofthe”.
    for (let i = 1; i < n; i++) {
      const a = w.slice(0, i), b = w.slice(i), ra = this.at(a), rb = this.at(b);
      if (ra > 3000 || rb > 5000 || (a.length === 1 && a !== 'a' && a !== 'i') || (b.length === 1 && b !== 'a')) continue;
      const k = this.follows(a, b);
      if (k >= 0) found.push({ s: -T.common * Math.log(Math.max(ra, rb) + 20) - T.space - 0.12 * k - (Math.min(ra, rb) > 150 ? 3 : 0), w: a + ' ' + b });
    }
    return found;
  }
  /** For choosing the numbers: everything the choice rests on. */
  probe(w: string, prev: string | undefined) {
    const row = prev ? this.data.pairs.get(prev) : undefined;
    return { fixed: this.set(w), c: this.near(w, prev).sort((a, b) => b.s - a.s).slice(0, 14).map((f) => {
      const [a, b] = f.w.split(' ');
      return b ? { w: f.w, two: true, r: Math.max(this.at(a), this.at(b)), k: this.follows(a, b), weak: Math.min(this.at(a), this.at(b)) > 150 } : { w: f.w, lr: -this.likely(f.w) / TUNE.common, k: row ? row.indexOf(f.w) : -1, n: row?.length ?? 0, built: this.built(w, f.w) };
    }) };
  }
  /** For the measurement: how sure it was about the last word. */
  last: { word: string; p: number } | null = null;
}
