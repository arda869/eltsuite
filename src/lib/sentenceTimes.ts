import type { ScriptLine } from './archive';

// When each line of a script is said, and each sentence in it, worked out in this one place: the line that lights up,
// “Say that again”, stopping after each line and silencing a speaker all use it.

export type Said = { /** Its place in the script it came from. */ i: number; text: string; who?: string; a: number; b: number; /** Said inside somebody else’s line, like a listener’s “mm”. */ inside: boolean };
export type Sentence = { text: string; /** The line it is in. */ i: number; a: number; b: number; /** Worked out from how long its words are, not measured. */ guess?: boolean };

/** The lines that have a time, in the order they are said. */
export function saidLines(lines: readonly ScriptLine[], duration = Infinity): Said[] {
  const list = lines.map((l, i) => ({ l, i })).filter((x) => x.l.t !== null && x.l.text.trim()).sort((x, y) => (x.l.t as number) - (y.l.t as number) || x.i - y.i);
  let until = -1;
  return list.map(({ l, i }, k) => {
    const a = l.t as number, b = l.e ?? list[k + 1]?.l.t ?? (duration || Infinity), inside = l.e !== undefined && b <= until;
    if (b < Infinity) until = Math.max(until, b);
    return { i, text: l.text, ...(l.who ? { who: l.who } : {}), a, b, inside };
  });
}
/** The line being said, or the last one said, at this moment. -1: none yet. */
export function saidAt(said: readonly Said[], t: number): number {
  let now = -1;
  for (let k = 0; k < said.length && said[k].a <= t + 0.05; k++) if (!said[k].inside) now = k;
  return now;
}

const LONG = 6; // seconds: a shorter line is one breath, and is repeated whole
const EARLY = 0.35; // a guessed sentence begins a little early, in the pause before it
/** Every sentence and when it is said. A long line of several sentences is shared out by the length of its words. */
export function sentencesOf(lines: readonly ScriptLine[], duration = Infinity): Sentence[] {
  return saidLines(lines, duration).filter((x) => !x.inside).flatMap((x): Sentence[] => {
    const whole = [{ text: x.text.trim(), i: x.i, a: x.a, b: x.b }], parts = x.text.trim().match(/[^.!?…]+(?:[.!?…]+["”’)\]]*|$)\s*/gu)?.map((p) => p.trim()).filter((p) => /[\p{L}\p{N}]/u.test(p)) ?? [];
    if (parts.length < 2 || !(x.b - x.a > LONG) || x.b === Infinity) return whole;
    const all = parts.reduce((n, p) => n + p.length, 0);
    let done = 0;
    return parts.map((text, k) => {
      const a = x.a + ((x.b - x.a) * done) / all;
      done += text.length;
      return { text, i: x.i, a: k ? Math.max(x.a, a - EARLY) : x.a, b: x.a + ((x.b - x.a) * done) / all, ...(k ? { guess: true } : {}) };
    });
  });
}
const SLOW = 0.12; // seconds for a letter at the slowest: a line that ends in a long pause isn’t said all through it
export type Word = { text: string; /** Where to play from to hear it. null: its line has no time. */ t: number | null };
/** Each word of a line and about when it is said: shared out by length inside its sentence, and a little early. */
export function wordsOf(lines: readonly ScriptLine[], duration = Infinity): Word[][] {
  const said = saidLines(lines, duration), sentences = sentencesOf(lines, duration);
  return lines.map((l, i) => {
    const words = l.text.trim().split(/\s+/).filter(Boolean), at = said.find((x) => x.i === i), mine = sentences.filter((s) => s.i === i), list = mine.length ? mine : at ? [at] : [];
    let k = 0, before = 0;
    return words.map((text) => {
      // The next sentence begins when all the words of this one are used.
      while (k < list.length - 1 && before >= list[k].text.length) { before = 0; k++; }
      const s = list[k];
      if (!s) return { text, t: null };
      const share = before / Math.max(1, s.text.length), long = Math.min(s.b - s.a, s.text.length * SLOW);
      before += text.length + 1;
      return { text, t: Math.round((share ? Math.max(s.a, s.a + long * share - 0.15) : s.a) * 100) / 100 };
    });
  });
}
const JUST = 1; // second: pressed this soon after a sentence began, the one before it is meant
/** Where the last sentence began. null: none has been said yet. */
export function againFrom(sentences: readonly Sentence[], t: number): number | null {
  let k = -1;
  while (k + 1 < sentences.length && sentences[k + 1].a <= t + 0.05) k++;
  if (k < 0) return null;
  return sentences[k > 0 && t - sentences[k].a < JUST ? k - 1 : k].a;
}
