import { ALSO_NAMES, PLAIN_WORDS, bankLines } from './bank';
import { commonWords } from './words';

// Predictive typing: what a teacher is likely to write next. It runs in the browser and nothing typed leaves the device.
//
// Everything rests on whole remembered sentences, each with how often and how lately it was written. For the words so
// far it finds every place in them that reads the same (the whole sentence from its start counts most, the last few
// words count a little), lets those places vote on the next word, and goes on word by word for as long as it is still
// sure. “Sure” is a number: the share of the vote, less the chance that this teacher is writing something new, less the
// chance that a rare word (a topic) is different this time. Below SURE nothing is shown. The numbers in TUNE come from
// test/predict-measure.mjs, never from taste.

export type Kind = 'title' | 'instruction' | 'text' | 'doc' | 'heading';
export type Ctx = { kind: Kind; /** The text just before this one: the title above an instruction, the line above this line. */ prev?: string; /** The first question in the task. */ task?: string; level?: string };
export type Offer = { /** What Tab adds, with its space. */ text: string; sure: number; key: string };
export type Kept = { v: 1; seq: number; rows: KeptRow[]; no: [string, number, number][]; hints: number; score?: [number, number]; words?: [string, number][] };
type KeptRow = [text: string, flags: number, n: number, ok: number, seq: number, at: number, tags: Record<string, number>];

export const TUNE = {
  sure: 0.7,
  /** Turned down more than it is taken, it asks more of itself for this teacher, up to this. */
  most: 0.92,
  /** Two words or more are offered only where this teacher has written them there before: this many times, or once as a
   *  whole line of the same kind, after this many of its words. */
  long: { times: 2, from: 2, sure: 0.7 },
  /** A title or an instruction in a lesson made before, against one written now: below 1, so it counts once however often it is opened. */
  read: 0.99,
  strict: 1.2,
  /** A bank sentence against one the teacher has written once, after 0, 1, 2… whole words of it. */
  bank: [0.1, 0.1, 0.15, 0.25, 0.35, 0.45],
  /** How much of something new to expect after 0, 1, 2, 3, 4… whole words from the start of a sentence. */
  fresh: [2.6, 1, 0.6, 0.22, 0.08, 0.05],
  /** The same when only the last 2, 3, 4… words were met before. */
  freshMid: [9, 9, 9, 2.2, 1, 0.5],
  mid: [0, 0, 0.1, 0.3, 0.5, 0.5],
  /** The chance that a word is another one this time: a classroom word, one of the bank's, any other. */
  turn: [0.012, 0.03, 0.15],
  /** The bank has not met this teacher, so its sentences turn sooner. */
  bankTurn: 0.06,
  beside: 0.15,
  /** After “about” or a colon comes the topic, which is new nearly every time. */
  topic: 0.8,
  /** A whole next sentence, from what has followed this one before. */
  freshNext: 2,
  /** How much each letter typed of a word tells: the chance that something new starts the same way. */
  letter: 0.85,
  slotLetter: 0.1,
  /** Rare words so far make the sentence plain to see. */
  rare: 0.5,
  /** A sentence that tells a story (“Your class wants…”) is said again less often than one that asks for something. */
  tale: 4,
  /** A line in a task or a document is newer than an instruction or a title. */
  line: 2.5,
  /** Suggestions with fewer letters than this are not worth a look. */
  least: 5,
  /** The rest of a word (when no more than that is sure): how sure, from how many letters, and how many must be left. */
  word: { sure: 0.65, from: 2, least: 3,
    /** A word this teacher has used, for each time; one from the text being written; one that has followed this word before. */
    own: 20, here: 25, after: 10,
    /** Words that are in no list, and how much less likely each letter makes one. */
    other: 12, letter: 0.55, capital: 8 },
};

type Tok = { w: string; s: string; sp: boolean };
type Row = { t: Tok[]; start: boolean; end: boolean; n: number; ok: number; seq: number; at: number; tags: Record<string, number>; bank: number; name?: string; dead?: boolean };

const TOKEN = /[\p{L}\p{N}]+(?:['’\-/][\p{L}\p{N}]+)*|[^\s\p{L}\p{N}]/gu;
const flat = (s: string) => s.toLowerCase().replace(/[’‘]/g, "'").replace(/[“”]/g, '"');
const isWord = (w: string) => /^[\p{L}\p{N}]/u.test(w);
const TOPIC = new Set(['about', ':', 'called', 'on']);
const ORDERS = new Set('the a an your each every all these those this some any one two three four five more only'.split(' '));
const NUMBERED = /^\s*(?:\d{1,3}|[a-zA-Z])[.)]\s+/;
export const MOST = 1500;
const LONGEST = 40, MET = 1000;

export function tokens(text: string): Tok[] {
  const out: Tok[] = [];
  for (const m of text.matchAll(TOKEN)) out.push({ w: flat(m[0]), s: m[0], sp: /\s/.test(text[m.index! - 1] ?? '') });
  return out;
}
/** The sentences of a text; the last may be unfinished. A number or letter that starts a line is not part of one. */
export function sentences(text: string): string[] {
  const out: string[] = [];
  for (const line of text.split(/[\n\u0000]/)) {
    let from = 0;
    for (const m of line.matchAll(/[.!?…]+["”’)]*\s+/g)) {
      // “e.g. ” and “A. ” do not end anything.
      const word = /[\p{L}.]*$/u.exec(line.slice(from, m.index))?.[0] ?? '';
      if (m[0].startsWith('.') && (word.length === 1 || word.includes('.')) || /^\s*\d+$/.test(line.slice(from, m.index))) continue;
      out.push(line.slice(from, m.index + m[0].length));
      from = m.index! + m[0].length;
    }
    out.push(line.slice(from));
  }
  return out;
}
const bare = (s: string) => s.replace(NUMBERED, '').trimStart();
/** The sentence being written, and the one before it. */
function writing(before: string): { now: string; prev: string; said: Set<string> } {
  const all = sentences(before);
  const now = all.pop() ?? '';
  return { now: bare(now), prev: all.filter((s) => s.trim()).pop() ?? '', said: new Set(all.map(label)) };
}
const label = (s: string) => tokens(bare(s)).filter((t) => isWord(t.w)).slice(0, 12).map((t) => t.w).join(' ');

export class Predictor {
  private rows: Row[] = [];
  private byKey = new Map<string, Row>();
  /** The last two words before a place → the places. */
  private at = new Map<string, [Row, number][]>();
  private vocab = new Map<string, number>();
  /** The first words of the bank's instructions: read, listen, choose… */
  private orders = new Set<string>();
  private names = new Set<string>();
  private told = '';
  private refused = new Map<string, { n: number; at: number }>();
  private taken: string[] = [];
  /** How often each word is used, by its first two letters: everyone’s, then this teacher’s own. */
  private words = new Map<string, Map<string, number>>();
  private own = new Map<string, number>();
  private met = new Map<string, number>();
  /** The words that have come after a word. */
  private after = new Map<string, Map<string, number>>();
  seq = 0;
  /** Lately: suggestions that were right, and that were not. */
  private score: [number, number] = [0, 0];
  /** How many times the little Tab key has been shown and used. */
  hints = 0;

  constructor(bank = true, private now: () => number = Date.now, /** Filled by grow(), a little at a time. */ later = false) {
    if (!later) for (const _ of this.fill(bank)) { /* all of it now */ }
  }
  /** One with what was kept in it, made in small steps so that the page is never held up. The last value is the predictor. */
  static *grow(kept: Kept | undefined): Generator<Predictor, void> {
    const p = new Predictor(true, Date.now, true);
    for (const _ of p.fill(true)) yield p;
    for (const _ of p.loading(kept)) yield p;
    yield p;
  }
  private *fill(bank: boolean) {
    for (const w of PLAIN_WORDS) this.vocab.set(flat(w), 1);
    yield;
    const words = commonWords();
    yield;
    for (const [w, n] of words) this.common(w, n);
    if (bank) for (const b of bankLines()) {
      const t = tokens(b.text);
      for (const x of t) if (isWord(x.w)) this.vocab.set(x.w, (this.vocab.get(x.w) ?? 0) + b.share);
      if (b.kind === 'instruction' && !/\?$/.test(b.text) && !/^(?:the|there|you|do|when|if|before)\b/i.test(b.text)) this.orders.add(t[0].w);
      this.put({ t, start: true, end: !/ (?:to|about|that|on|confirm|attached|read|listen|write)$/.test(b.text), n: 0, ok: 0, seq: 0, at: 0, tags: { ['k:' + b.kind]: 1 }, bank: /\?$/.test(b.text) ? b.share * 0.4 : b.share });
      yield;
    }
  }

  // ------------------------------------------------------------------ remembering
  private key = (r: Pick<Row, 't' | 'start' | 'end'>) => (r.start ? '^' : '~') + r.t.map((x) => x.w).join(' ') + (r.end ? '$' : '');
  private common(w: string, n: number) {
    const k = w.slice(0, 2), list = this.words.get(k);
    if (!list) this.words.set(k, new Map([[w, n]])); else if (!list.has(w) || n) list.set(w, Math.max(n, list.get(w) ?? 0));
  }
  /** Counts a sentence’s words. Names never get here: parts() has cut them out. */
  private count1(t: Tok[], n: number, own: boolean) {
    t.forEach((x, i) => {
      if (!isWord(x.w) || (i && /^\p{Lu}/u.test(x.s))) return;
      if (own) this.own.set(x.w, (this.own.get(x.w) ?? 0) + n);
      this.common(x.w, 0);
      const last = i ? t[i - 1].w : '^', list = this.after.get(last);
      if (list) list.set(x.w, (list.get(x.w) ?? 0) + n); else this.after.set(last, new Map([[x.w, n]]));
    });
  }
  /** The words of a line that is only read: they may be wanted again, the sentence isn’t kept. */
  private meet(t: Tok[]) {
    t.forEach((x, i) => {
      if (!isWord(x.w) || x.w.length < 5 || (i && /^\p{Lu}/u.test(x.s))) return;
      const n = this.met.get(x.w) ?? 0;
      this.met.delete(x.w); this.met.set(x.w, Math.min(4, n + 0.5)); this.common(x.w, 0);
    });
    while (this.met.size > MET) this.met.delete(this.met.keys().next().value!);
  }
  private put(r: Row) {
    this.rows.push(r);
    if (r.bank) this.count1(r.t, r.bank, false); else if (r.n) this.count1(r.t, r.n, true);
    this.byKey.set(this.key(r), r);
    // Every place a word can be next, by the two words before it.
    for (let i = r.start ? 0 : 2; i <= r.t.length; i++) {
      const k = this.two(r.t, i, r.start), list = this.at.get(k);
      if (list) list.push([r, i]); else this.at.set(k, [[r, i]]);
    }
  }
  private two = (t: Tok[], i: number, start: boolean) => `${i > 1 ? t[i - 2].w : start ? '^' : '~'} ${i > 0 ? t[i - 1].w : start ? '^' : '~'}`;

  /** The people in this class: their names are never learnt and never offered. */
  setNames(names: string[]) {
    const all = names.join('\n');
    if (all === this.told) return; // asked with every suggestion
    this.told = all;
    for (const n of names) for (const t of tokens(n)) if (t.w.length > 1) this.names.add(t.w);
  }
  /** Words with a capital that nothing here knows: they may be somebody's name. */
  strangers = (text: string) => tokens(text).filter((x) => /^\p{Lu}/u.test(x.s) && (!this.vocab.has(x.w) || ALSO_NAMES.has(x.w) || this.names.has(x.w))).map((x) => x.s);
  /** A word that is not kept: a name, a number, an address, a password. What stands on each side of it still is. */
  private wall(t: Tok[], i: number, first: boolean, line: string): boolean {
    const { w, s } = t[i];
    if (/\p{N}/u.test(s) || s.length > 20 || /[@_\\=#<>{}|~^*$€£\uFFFC]/.test(s)) return true;
    if (!isWord(w)) return false;
    const capital = /^\p{Lu}/u.test(s), known = this.vocab.has(w);
    if (/\p{Ll}\p{Lu}/u.test(s)) return true; // aBcD
    const own = w.replace(/'s$/, '');
    if (this.names.has(own) && (capital || !known)) return true;
    if (!capital) return false;
    // “Sketch the…” tells somebody to do something; “Omar read the…” is about a person.
    if (first && !known && !ALSO_NAMES.has(own) && ORDERS.has(t[1]?.w ?? '')) return false;
    if (!first && ALSO_NAMES.has(own)) return true;
    // A capital in the middle of a sentence is a person or a place unless it is a word we know.
    return !(known || w.split(/[-/]/).every((x) => this.vocab.has(x))) || (/^\p{Lu}{2,}$/u.test(s) && line !== line.toUpperCase() && !known);
  }
  /** The parts of a sentence worth keeping. */
  private parts(text: string, kind: Kind): { t: Tok[]; start: boolean; end: boolean }[] {
    const line = bare(text).trim().replace(/\S*(?:@|:\/\/|www\.|\.(?:com|org|net|co|uk|edu|io)\b)\S*/gi, ' \uFFFC ');
    if (/\b(?:pass(?:word|code|phrase)|log ?in|user ?name|pin (?:code|number)|pin is)\b/i.test(line)) return [];
    const t = tokens(line), out: { t: Tok[]; start: boolean; end: boolean }[] = [];
    if (t.length > 0) t[0] = { ...t[0], sp: false };
    let from = 0;
    const cut = (to: number, end: boolean) => {
      const part = t.slice(from, Math.min(to, from + LONGEST));
      const least = kind === 'title' || kind === 'heading' ? 2 : 3;
      if (part.filter((x) => isWord(x.w)).length >= (from ? 3 : least)) out.push({ t: part, start: from === 0, end: end && part.length === to - from });
    };
    for (let i = 0; i < t.length; i++) if (this.wall(t, i, i === 0, line)) { cut(i, false); from = i + 1; }
    cut(t.length, true);
    return out;
  }
  private tags(ctx: Ctx, prev: string): string[] {
    const p = label(prev);
    return ['k:' + ctx.kind, ...(ctx.task ? ['t:' + ctx.task] : []), ...(ctx.level ? ['l:' + ctx.level] : []), ...(p ? ['p:' + p] : [])];
  }
  /** What the teacher has written: every sentence of `text` that is not in `had`. weight < 1 for what was only opened. */
  learn(text: string, ctx: Ctx, had: ReadonlySet<string> = new Set(), weight = 1): number {
    let prev = ctx.prev ?? '', kept = 0;
    const alone = sentences(text).filter((x) => x.trim()).length === 1;
    for (const s of sentences(text)) {
      if (!s.trim()) continue;
      const before = prev;
      prev = s;
      if (had.has(label(s))) continue;
      for (const p of this.parts(s, ctx.kind)) {
        if (p.end && this.brokenOff(p.t, ctx.kind)) p.end = false;
        const key = this.key(p);
        let r = this.byKey.get(key);
        // An opened task is met again and again, so it counts once.
        if (r && weight < 1 && r.n) continue;
        this.seq += weight < 1 ? 0 : 1;
        if (!r) this.put(r = { ...p, n: 0, ok: 0, seq: 0, at: 0, tags: {}, bank: 0 });
        r.n += weight;
        this.count1(p.t, weight, true);
        r.seq = this.seq;
        r.at = this.now();
        for (const g of this.tags(ctx, before)) r.tags[g] = (r.tags[g] ?? 0) + 1;
        if (alone && p.start && p.end) r.tags.line = 1;
        for (const x of p.t) if (/^\p{Ll}/u.test(x.s) && !this.names.has(x.w)) this.vocab.set(x.w, Math.max(this.vocab.get(x.w) ?? 0, 0.4));
        const said = p.t.map((x) => x.w).join(' '), took = this.taken.findIndex((x) => said.includes(x));
        if (took >= 0) { r.ok += 1; this.taken.splice(took, 1); }
        // Written by hand after all: what was turned down there is welcome again.
        for (let i = p.start ? 0 : 2; i < p.t.length; i++) this.refused.delete(this.place(this.two(p.t, i, p.start), p.t[i].w));
        kept++;
      }
    }
    if (kept && this.size > MOST) this.forgetOldest();
    return kept;
  }
  /** The start of a sentence known already, with no full stop: it was left half written, so it does not end there. */
  private brokenOff(t: Tok[], kind: Kind): boolean {
    if (kind === 'title' || kind === 'heading' || !isWord(t[t.length - 1].w)) return false;
    return (this.at.get(this.two(t, t.length, true)) ?? []).some(([r, i]) => r.start && i === t.length && i < r.t.length && isWord(r.t[i].w) && t.every((x, j) => x.w === r.t[j].w));
  }
  /** Takes back one use of a sentence that has been changed into another. */
  unlearn(text: string, kind: Kind) {
    for (const p of this.parts(text, kind)) { const r = this.byKey.get(this.key(p)); if (r) r.n = Math.max(0, r.n - 1); }
  }
  /** What a teacher's own task says when they open it. Only its words for learners: a reading text is not how they write. */
  read(text: string, ctx: Ctx, all = true) {
    if (all) return void this.learn(text, ctx, undefined, TUNE.read);
    let prev = ctx.prev ?? '';
    for (const s of sentences(text)) { const first = tokens(bare(s))[0]?.w ?? ''; if (this.orders.has(first)) this.learn(s, { ...ctx, prev }, undefined, 0.5); else for (const p of this.parts(s, ctx.kind)) this.meet(p.t); prev = s; }
  }
  /** The labels of the sentences in a text, to tell later which are new. */
  labels = (text: string) => new Set(sentences(text).map(label).filter(Boolean));
  newIn = (text: string, had: ReadonlySet<string>) => sentences(text).filter((s) => label(s) && !had.has(label(s)));

  private forgetOldest() {
    const own = this.rows.filter((r) => !r.bank && !r.dead), worth = (r: Row) => (r.n + r.ok / 2) * this.lately(r);
    if (own.length <= MOST) return;
    own.sort((a, b) => worth(a) - worth(b));
    for (const r of own.slice(0, own.length - Math.floor(MOST * 0.9))) r.dead = true;
    const live = this.rows.filter((r) => !r.dead);
    this.rows = []; this.at.clear(); this.byKey.clear();
    for (const r of live) this.put(r);
  }

  // ------------------------------------------------------------------ predicting
  private lately = (r: Row) => 0.25 + 0.75 * Math.exp(-(this.seq - r.seq) / 250 - Math.max(0, this.now() - r.at) / (60 * 86400e3));
  private worth(r: Row, ctx: Ctx, prev: string, same: number, sure: { own: boolean }): number {
    let w = r.bank ? TUNE.bank[Math.min(same, 5)] * r.bank : 0;
    if (r.n) { w += (r.n + r.ok * 0.5) * this.lately(r); sure.own = true; }
    const n = r.n + (r.bank ? 1 : 0) || 1, has = (g: string) => Math.min(1, (r.tags[g] ?? 0) / n);
    w *= 0.6 + 0.8 * has('k:' + ctx.kind) + (ctx.task ? 0.4 * has('t:' + ctx.task) : 0) + (ctx.level ? 0.2 * has('l:' + ctx.level) : 0) + (prev ? 3 * has('p:' + prev) : 0);
    return w;
  }
  /** The chance that the word at this place is another one this time. */
  private turnAt(r: Row, i: number, own: boolean, times = own ? r.n : 0): number {
    const word = r.t[i].w, plain = (this.vocab.get(word) ?? 0) >= 1;
    const h = !isWord(word) ? 0.01 : TOPIC.has(r.t[i - 1]?.w ?? '') && !plain ? TUNE.topic : TUNE.turn[plain ? 0 : this.vocab.has(word) ? 1 : 2];
    return Math.max(own ? h / Math.max(1, times) : Math.max(h, TUNE.bankTurn), times < 3 ? this.varies(r, i) : 0);
  }
  /** How much what follows these two words changes from one time to the next, in this teacher's own writing. */
  private varies(r: Row, i: number): number {
    const by = new Set<string>(); let n = 0;
    for (const [x, j] of this.at.get(this.two(r.t, i, r.start)) ?? []) if (x.n && !x.dead && x.t[j]) { n += x.n; by.add(x.t[j].w); }
    return n >= 2 ? (0.8 * (by.size - 1)) / n : 0;
  }
  private place = (two: string, word: string) => two + ' › ' + word;

  private name = (r: Row) => (r.name ??= r.t.filter((t) => isWord(t.w)).slice(0, 12).map((t) => t.w).join(' '));
  /** What comes next after these words, or null when it isn't sure: the rest of the sentence, or of the word at least. */
  offer(before: string, ctx: Ctx): Offer | null {
    if (before.length > 1200) before = before.slice(-1200);
    return this.line(before, ctx) ?? this.word(before, ctx);
  }
  /** The rest of the word being typed, and what follows it where that is sure too. */
  private word(before: string, ctx: Ctx): Offer | null {
    const W = TUNE.word, part = /[\p{L}]+(?:['’-][\p{L}]+)*$/u.exec(before)?.[0] ?? '';
    if (part.length < W.from || /[\p{N}@/\\_.#-]$/u.test(before.slice(0, -part.length)) || /^\p{Lu}{2}/u.test(part)) return null;
    const p = flat(part), t = tokens(writing(before).now), first = t.length < 2, capital = /^\p{Lu}/u.test(part);
    if (capital && !first) return null; // a name, as likely as not
    const here = new Set(tokens(before.slice(0, -part.length)).map((x) => x.w)), next = this.after.get(first ? '^' : t[t.length - 2].w);
    let total = W.other * W.letter ** (p.length - 2) * (capital ? W.capital : 1), best = '', most = 0;
    for (const [w, n] of this.words.get(p.slice(0, 2)) ?? []) {
      if (!w.startsWith(p) || this.names.has(w)) continue;
      const v = (n + ((this.own.get(w) ?? 0) + (this.met.get(w) ?? 0)) * W.own + (here.has(w) ? W.here : 0)) * (1 + W.after * Math.min(3, next?.get(w) ?? 0));
      total += v;
      if (v > most) { most = v; best = w; }
    }
    const sure = most / total, key = 'w ' + best, no = this.refused.get(key);
    if (best.length - p.length < W.least || sure < (W.sure + this.sure - TUNE.sure) * (no ? 1 + 0.15 * no.n : 1)) return null;
    const text = best.slice(p.length).replace(/'/g, '’'), more = this.line(before + text, ctx, true);
    return more && more.sure * sure >= this.sure ? { text: text + more.text, sure: more.sure * sure, key } : { text, sure, key };
  }
  /** `on`: it goes on from a word that is a suggestion itself. */
  private line(before: string, ctx: Ctx, on = false): Offer | null {
    const { now, prev: last, said } = writing(before), prev = label(last || ctx.prev || '');
    const all = tokens(now), open = !!now && !/\s$/.test(now), part = open ? all.pop() : undefined, m = all.length;
    // Nothing yet, or too little to go on; a new sentence is offered only for what has followed the last one before.
    const letters = now.trim().length, opening = letters === 0;
    if (opening ? !prev || (!!before && !/\s$/.test(before)) : letters < 3) return null;
    if (/\uFFFC/.test(now.slice(-1))) return null;
    const two = this.two(all, m, true), places = this.at.get(two);
    if (!places) return null;

    // Everywhere these words were met before, and how much of what stands before them is the same.
    let votes: { r: Row; i: number; w: number; own: boolean; whole: boolean }[] = [], fresh = Infinity, slot = 0, anywhole = false;
    for (const [r, i] of places) {
      if (r.dead || (!r.n && !r.bank) || (i === r.t.length && !r.end)) continue;
      let same = Math.min(m, i, 2);
      while (same < 6 && same < m && same < i && r.t[i - same - 1].w === all[m - same - 1].w) same++;
      const whole = r.start && same === m && i === m;
      if (!whole && (same < 2 || same === m && m < 2)) continue;
      const tell = { own: false };
      let w = this.worth(r, ctx, prev, whole ? same : 0, tell);
      if (opening) { if (!r.tags['p:' + prev]) continue; }
      if (r.start && said.has(this.name(r))) w *= 0.05; // it is in this text already
      if (!whole) w *= TUNE.mid[Math.min(same, 5)];
      const f = (whole ? TUNE.fresh : TUNE.freshMid)[Math.min(same, 5)];
      fresh = Math.min(fresh, f);
      slot += w;
      if (part && !r.t[i]?.w.startsWith(part.w)) continue;
      if (whole) anywhole = true;
      votes.push({ r, i, w, own: tell.own, whole });
    }
    if (!votes.length) return null;
    // Where the whole sentence so far is known, what follows its last few words elsewhere says little.
    if (anywhole) for (const v of votes) if (!v.whole) v.w *= TUNE.beside;
    if (opening) fresh = TUNE.freshNext;
    if (ctx.kind === 'text') fresh *= TUNE.line;
    // Some of these words are only ever met in one or two sentences, and then it is one of those.
    const plain = (w: string) => (this.vocab.get(w) ?? 0) >= 1;
    fresh *= TUNE.rare ** Math.min(2, all.filter((t) => isWord(t.w) && !plain(t.w)).length);
    if (all.length && plain(all[0].w) && !this.orders.has(all[0].w) && !votes.some((v) => v.whole && v.r.bank)) fresh *= TUNE.tale;
    if (part) {
      // The word being typed can be a new one that starts with the same letters: likely where the topic goes.
      const top = votes.reduce((a, v) => (v.w > a.w ? v : a)), h = this.turnAt(top.r, top.i, top.own);
      fresh = fresh * TUNE.letter ** part.w.length + (slot * Math.min(0.9, h) / (1 - Math.min(0.9, h))) * TUNE.slotLetter ** part.w.length;
    }
    const total = votes.reduce((a, v) => a + v.w, 0) + fresh;

    const enough = this.sure;
    let turn = 1, text = '', best: { text: string; sure: number } | null = null, first = '', sofar = '', step = 0;
    for (; step < 24; step++) {
      const by = new Map<string, { w: number; own: number; top: { r: Row; i: number; w: number } }>();
      for (const v of votes) {
        const next = v.r.t[v.i + step], k = next ? next.w : v.r.end ? '$' : null;
        if (k === null) continue; // it was cut there, so it says nothing about what comes next
        const g = by.get(k);
        if (!g) by.set(k, { w: v.w, own: v.own ? v.r.n : 0, top: v }); else { g.w += v.w; if (v.own) g.own += v.r.n; if (v.w > g.top.w) g.top = v; }
      }
      let word = '', win: { w: number; own: number; top: { r: Row; i: number; w: number } } | null = null;
      for (const [k, g] of by) if (!win || g.w > win.w) { word = k; win = g; }
      if (!win || word === '$') break;
      const tok = win.top.r.t[win.top.i + step];
      if (this.names.has(tok.w.replace(/'s$/, '')) && (/^\p{Lu}/u.test(tok.s) || !this.vocab.has(tok.w))) break;
      if (step || !part) {
        turn *= 1 - this.turnAt(win.top.r, win.top.i + step, win.own > 0, win.own);
      }
      const sure = (win.w / total) * turn;
      if (sure < enough * 0.9) break;
      const next = isWord(word) && (/[\p{L}\p{N}]/u.test(text) || (on && step > 0));
      if (next && win.own < TUNE.long.times - 0.05 && !(ctx.kind !== 'text' && m >= TUNE.long.from && votes.some((v) => v.own && v.whole && v.r.end && v.r.tags.line && v.r.tags['k:' + ctx.kind] && v.r.t[v.i + step]?.w === word))) break;
      text += step === 0 && part ? tok.s.slice(part.s.length) : (tok.sp && !(step === 0 && (!now || /\s$/.test(now))) ? ' ' : '') + tok.s;
      first ||= word;
      votes = votes.filter((v) => v.r.t[v.i + step]?.w === word);
      // The full stop comes with a sentence that is finished.
      const stop = /^[.?]$/.test(word) && !!sofar && sofar === text.slice(0, -1);
      if (text && sure >= (stop ? enough * 0.9 : next ? Math.max(enough, TUNE.long.sure) : enough)) { best = { text, sure: stop ? Math.max(sure, enough) : sure }; sofar = text; }
    }
    if (!best) return null;
    // Turned down here before: it has to be surer, and soon it says nothing.
    const key = this.place(two, first), no = this.refused.get(key);
    if (no) {
      best.sure *= 1 / (1 + 0.35 * no.n * Math.exp(-Math.max(0, this.now() - no.at) / (30 * 86400e3)));
      if (best.sure < enough) return null;
    }
    // Not worth a look: a letter or two, or a full stop.
    if (best.text.replace(/[^\p{L}\p{N}]/gu, '').length < TUNE.least) return null;
    return { ...best, key };
  }

  // ------------------------------------------------------------------ what became of a suggestion
  private count(right: boolean) { this.score = [this.score[0] * 0.97 + (right ? 1 : 0), this.score[1] * 0.97 + (right ? 0 : 1)]; }
  /** How sure it has to be for this teacher. */
  get sure() { const [yes, no] = this.score, right = (yes + 16) / (yes + no + 20); return Math.min(TUNE.most, TUNE.sure + Math.max(0, 0.78 - right) * TUNE.strict); }
  /** Typed to its end by hand: it was right. */
  cameTrue(offer: Offer) { this.count(true); this.refused.delete(offer.key); }
  took(offer: Offer) {
    this.count(true);
    this.refused.delete(offer.key);
    this.taken.push(tokens(offer.text).filter((_, i) => i || /^\s/.test(offer.text)).map((t) => t.w).join(' '));
    if (this.taken.length > 8) this.taken.shift();
  }
  /** Typed over, or put away with Escape (which says more). */
  turnedDown(offer: Offer, escape = false) {
    this.count(false);
    const was = this.refused.get(offer.key)?.n ?? 0;
    this.refused.set(offer.key, { n: was + (escape ? 1.5 : 0.6), at: this.now() });
    if (this.refused.size > 400) this.refused.delete(this.refused.keys().next().value!);
  }

  // ------------------------------------------------------------------ keeping
  get size() { return this.rows.reduce((n, r) => n + (r.n && !r.dead ? 1 : 0), 0); }
  save(): Kept {
    const rows = this.rows.filter((r) => r.n > 0 && !r.dead).map((r): KeptRow => [r.t.map((x) => (x.sp ? ' ' : '') + x.s).join(''), (r.start ? 1 : 0) + (r.end ? 2 : 0), r.n, r.ok, r.seq, r.at, r.tags]);
    return { v: 1, seq: this.seq, rows, no: [...this.refused].map(([k, x]) => [k, x.n, x.at]), hints: this.hints, score: this.score, words: [...this.met] };
  }
  load(k: Kept | undefined) { for (const _ of this.loading(k)) { /* all of it now */ } }
  private *loading(k: Kept | undefined) {
    if (k?.v !== 1) return;
    this.seq = k.seq; this.hints = k.hints ?? 0; this.score = k.score ?? [0, 0];
    for (const [text, flags, n, ok, seq, at, tags] of k.rows) {
      const t = tokens(text), start = !!(flags & 1), end = !!(flags & 2), had = this.byKey.get(this.key({ t, start, end }));
      if (had) { Object.assign(had, { n, ok, seq, at, tags: { ...had.tags, ...tags } }); this.count1(t, n, true); } else this.put({ t, start, end, n, ok, seq, at, tags, bank: 0 });
      for (const x of t) if (/^\p{Ll}/u.test(x.s)) this.vocab.set(x.w, Math.max(this.vocab.get(x.w) ?? 0, 0.4));
      yield;
    }
    for (const [w, n] of k.words ?? []) { this.met.set(w, n); this.common(w, 0); }
    for (const [w, n, at] of k.no) this.refused.set(w, { n, at });
  }
}
