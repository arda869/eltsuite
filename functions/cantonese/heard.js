// What a listener made of a recording, set against the phrase: which syllables came through, and what was heard in place of
// the others. Characters are only how a listener writes sounds down, so a syllable counts by its sound, not its character.
import { isHan, soundsLike, syllablesOf } from './jyutping.js';

const DIGITS = { 0: '零', 1: '一', 2: '二', 3: '三', 4: '四', 5: '五', 6: '六', 7: '七', 8: '八', 9: '九' };
/** The characters in a transcript's words, each with its time: a word of several shares its time between them. */
export function heardChars(words, readingsOf) {
  return (Array.isArray(words) ? words : []).flatMap(w => {
    const chars = [...String(w?.text ?? '')].map(c => DIGITS[c] ?? c).filter(isHan), start = Number(w?.start), end = Number(w?.end), timed = Number.isFinite(start) && end > start;
    return chars.map((char, i) => ({ char, readings: readingsOf(char), ...(timed ? { start: start + (end - start) * i / chars.length, end: start + (end - start) * (i + 1) / chars.length } : {}) }));
  });
}

// How far apart a syllable and a heard character are: 0 the same sound, a little for its tone, 1 for another syllable.
function apart(syllable, char, heard) {
  if (char && char === heard.char) return 0;
  const how = heard.readings.map(r => soundsLike(syllable, r));
  return how.includes('same') ? 0 : how.includes('tone') ? 0.4 : 1;
}

/**
 * phrase: { text, jyutping } · heard: what heardChars gives.
 * For each syllable: { syllable, state, heard?, as?, start?, end? }. state: 'clear' | 'tone' (the sounds came through, as
 * another tone) | 'other' (heard as something else) | 'missing'. `as` is how what was heard is read.
 */
export function compareHeard({ text, jyutping }, heard) {
  const said = syllablesOf(jyutping), han = [...String(text ?? '')].filter(isHan), chars = han.length === said.length ? han : [];
  const n = said.length, m = heard.length, d = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = 1; i <= n; i++) d[i][0] = i;
  // What is said before the phrase, or after it, costs little: “um” isn't a mistake in the phrase.
  for (let j = 1; j <= m; j++) d[0][j] = j * 0.6;
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) d[i][j] = Math.min(d[i - 1][j - 1] + apart(said[i - 1], chars[i - 1], heard[j - 1]) * 1.5, d[i - 1][j] + 1, d[i][j - 1] + 0.6);
  const out = new Array(n);
  for (let i = n, j = m; i > 0;) {
    const cost = j > 0 ? apart(said[i - 1], chars[i - 1], heard[j - 1]) : 0;
    if (j > 0 && Math.abs(d[i][j] - (d[i - 1][j - 1] + cost * 1.5)) < 1e-9) {
      const h = heard[j - 1], near = h.readings.find(r => soundsLike(said[i - 1], r)) ?? h.readings[0];
      out[i - 1] = { syllable: said[i - 1], state: !cost ? 'clear' : cost < 1 ? 'tone' : 'other', ...(cost ? { heard: h.char, ...(near ? { as: near } : {}) } : {}), ...(h.end !== undefined ? { start: h.start, end: h.end } : {}) };
      i--; j--;
    } else if (j > 0 && Math.abs(d[i][j] - (d[i][j - 1] + 0.6)) < 1e-9) j--;
    else { out[i - 1] = { syllable: said[i - 1], state: 'missing' }; i--; }
  }
  return out;
}
