import type { FixAsk } from './fixEngine';

// Which word has just been typed, and whether it may be looked at at all. Pure: the text up to the cursor goes in.

/** The keys that end a word. */
export const ENDS = /[\s.,?!;:)”’"]/;
/** Phonemic letters: a transcription is never English spelling. */
const PHONEMIC = /[\u0250-\u02af\u02b0-\u02ff\u0300-\u036fθðŋæɪʊ]/;
export type WordAt = { from: number; to: number; /** Where the word before it starts, for a space in the wrong place. */ joinFrom: number; ask: FixAsk };

/** The word that ends where `text` does, with the words before it in the same sentence. Null when it is to be left alone:
 *  a link, an address, a code, a tag, a number, phonemic script, a sentence marked wrong with *, words in brackets of code. */
export function wordBefore(text: string): WordAt | null {
  const line = text.slice(Math.max(text.lastIndexOf('\n'), text.length - 400) + 1), cut = text.length - line.length;
  const token = /[^\s\uFFFC]*$/.exec(line)![0], word = /[A-Za-z]+(?:['’][A-Za-z]+)*$/.exec(token)?.[0];
  if (!word) return null;
  const start = line.length - word.length;
  // It runs on from a gap or a picture, or something else stands right before it: only an opening quote or bracket may.
  if (line[start - 1] === '\uFFFC' || !/^[("“‘'[\-–—]*$/.test(token.slice(0, -word.length))) return null;
  if (/[-–—[]/.test(token[token.length - word.length - 1] ?? '')) return null;
  if (PHONEMIC.test(token)) return null;
  const sentence = line.split(/(?<=[.!?…:]["”’')\]]*)\s+/).pop() ?? '';
  if (/^\s*[*✗✘❌]/.test(sentence) || /^\s*[*✗✘❌]/.test(line)) return null;
  // Inside slashes or square brackets that are still open, or between code marks.
  if (/(?:^|\s)\/[^/\s][^/]*$/.test(line) || /\[[^\]]*$/.test(line) || (line.match(/`/g)?.length ?? 0) % 2) return null;
  const head = sentence.slice(0, sentence.length - word.length).replace(/["“‘(']+$/, ''), before = head.split(/[\s–—/]+/).map((w) => w.replace(/^[^\p{L}\p{N}#@]+|[^\p{L}\p{N}]+$/gu, '')).filter(Boolean).slice(-6);
  const gap = /([A-Za-z]+) $/.exec(line.slice(0, start));
  return { from: cut + start, to: cut + line.length, joinFrom: gap ? cut + start - gap[0].length : cut + start, ask: { word, before } };
}
