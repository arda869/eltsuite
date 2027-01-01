// Jyutping: what a syllable is made of, which character it belongs to, and when two syllables sound the same.
// No Firebase and no browser here: the functions, the app and the tests all use it.

const ONSET = '(?:gw|kw|ng|[bpmfdtnlgkhwzcsj])?';
const RIME = '(?:aa(?:i|u|m|n|ng|p|t|k)?|a(?:i|u|m|n|ng|p|t|k)?|eo(?:i|n|t)|oe(?:ng|k|t|n)?|e(?:i|u|m|n|ng|p|t|k)?|i(?:u|m|n|ng|p|t|k)?|o(?:i|u|m|n|ng|p|t|k)?|u(?:i|m|n|ng|p|t|k)?|yu(?:n|t)?)';
const SYLLABLE = new RegExp(`^(?:(${ONSET})(${RIME})|(h?(?:ng|m)))([1-6])$`);

/** {onset, rime, tone} of one syllable, or null when it isn't one. */
export function partsOf(syllable) {
  const m = SYLLABLE.exec(String(syllable ?? ''));
  return m ? { onset: m[3] ? (m[3][0] === 'h' ? 'h' : '') : m[1] ?? '', rime: m[3] ? m[3].replace(/^h/, '') : m[2], tone: Number(m[4]) } : null;
}
/** A syllable's start, vowel and end as they are written, with its tone: “sik6” is s, i, k and 6. A glide belongs to the
 *  vowel (“jiu3” is j and iu), and “m4” is all vowel, as in sounds.js. */
export function splitOf(syllable) {
  const p = partsOf(syllable);
  if (!p) return null;
  const [, vowel, end] = /^(m|ng|.*?)(m|ng|n|p|t|k)?$/.exec(p.rime);
  return { start: p.onset, vowel: vowel || p.rime, end: vowel ? end ?? '' : '', tone: p.tone };
}
export const toneOf = syllable => partsOf(syllable)?.tone ?? 0;
/** Jyutping as somebody types it: small letters, one space between syllables, no marks. “ngo5soeng2” is two syllables. */
export const tidyJyutping = value => String(value ?? '').normalize('NFKC').toLowerCase().replace(/([1-6])(?=[a-z])/g, '$1 ').replace(/[^a-z1-6]+/g, ' ').trim();
export const syllablesOf = jyutping => tidyJyutping(jyutping).split(' ').filter(Boolean);
/** Whether every piece is a real syllable with its tone. */
export const isJyutping = jyutping => { const all = syllablesOf(jyutping); return all.length > 0 && all.every(s => partsOf(s)); };

export const isHan = char => /\p{Script=Han}/u.test(char);
export const hasHan = text => /\p{Script=Han}/u.test(String(text ?? ''));
/** The same phrase whatever its marks and spaces: what a row of a sheet is matched by. */
export const bareText = text => String(text ?? '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

/** A phrase in pieces to show: each character with its syllable, and words in other letters and marks as they are.
 *  `fits` is false when the syllables and the characters don't pair up: then no character is given one. */
export function pairUp(text, jyutping) {
  const pieces = [];
  for (const char of String(text ?? '')) {
    const last = pieces.at(-1);
    if (isHan(char)) pieces.push({ text: char, han: true });
    else if (last && !last.han && /[\p{L}\p{N}'’]/u.test(char) && /[\p{L}\p{N}'’]$/u.test(last.text)) last.text += char;
    else pieces.push({ text: char, han: false });
  }
  const han = pieces.filter(p => p.han), said = syllablesOf(jyutping), fits = han.length > 0 && said.length === han.length;
  if (fits) han.forEach((p, i) => { p.syllable = said[i]; p.at = i; });
  return { pieces, fits };
}

// How many people in Hong Kong say these today: n as l, ng- left out, gwo as go. All of them are understood, so none is a mistake.
const easy = p => ({ onset: p.onset === 'n' ? 'l' : p.onset === 'ng' ? '' : /^o/.test(p.rime) && p.onset === 'gw' ? 'g' : /^o/.test(p.rime) && p.onset === 'kw' ? 'k' : p.onset, rime: p.rime === 'ng' ? 'm' : p.rime });
/** 'same', 'tone' (the same sounds with another tone) or '' (another syllable). */
export function soundsLike(a, b) {
  const x = partsOf(a), y = partsOf(b);
  if (!x || !y) return '';
  const p = easy(x), q = easy(y);
  return p.onset !== q.onset || p.rime !== q.rime ? '' : x.tone === y.tone ? 'same' : 'tone';
}

/** The first meaning, and the rest: other meanings after “ / ”, and what stands in brackets at the end. */
export function meaningsOf(english) {
  const [first = '', ...others] = String(english ?? '').split(/\s+\/\s+|\s*[;；]\s*/).map(s => s.trim()).filter(Boolean);
  const m = /^(.+?)\s*[(（]([^()（）]+)[)）]\s*$/.exec(first);
  return { first: m ? m[1] : first, rest: [...(m ? [m[2].trim()] : []), ...others] };
}
