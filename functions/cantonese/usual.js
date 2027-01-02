// Jyutping set against how each character is read, for the server and for a correction by hand; and the Cantonese inside a note.
import { hasHan, isHan, pairUp, partsOf, soundsLike, syllablesOf, tidyJyutping } from './jyutping.js';
import { readingsOf } from './readings.js';

/**
 * → { jyutping, issues: [words for the repair], unsure: [i], odd: [{ i, char, said, usual }] }
 * A reading only a changed tone away is right (女 neoi2), and one that is only said the easy way is put in its full form.
 */
export function checkJyutping(phrase, jyutping) {
  const said = syllablesOf(jyutping), han = [...String(phrase ?? '')].filter(isHan), no = issue => ({ jyutping: '', issues: [issue], unsure: [], odd: [] });
  if (!han.length) return no('text has no Chinese characters');
  const wrong = said.filter(s => !partsOf(s));
  if (wrong.length) return no(`not Jyutping with a tone number: ${wrong.slice(0, 5).join(', ')}`);
  if (!pairUp(phrase, said.join(' ')).fits) return no(`${han.length} characters but ${said.length} syllables: ${han.join(' ')}`);
  const odd = [];
  const out = said.map((s, i) => {
    const all = readingsOf(han[i]);
    if (!all.length || all.includes(s)) return s;
    const easy = all.find(r => soundsLike(r, s) === 'same');
    if (easy) return easy;
    if ([1, 2].includes(partsOf(s).tone) && all.some(r => soundsLike(r, s) === 'tone')) return s;
    odd.push({ i, char: han[i], said: s, usual: all.slice(0, 6) });
    return s;
  });
  return { jyutping: out.join(' '), issues: odd.map(o => `${o.char} (syllable ${o.i + 1}) is read ${o.usual.join(' or ')}, not ${o.said}`), unsure: odd.map(o => o.i), odd };
}

const RUN = /(\p{Script=Han}(?:[\p{Script=Han}，、？！]*\p{Script=Han})?)(\s*[（(]\s*([a-z]{1,6}[1-6](?:[\s,]+[a-z]{1,6}[1-6])*)\s*[)）])?/giu;
/** A note in pieces: { text } for plain words, { text, jyutping } for Cantonese. Jyutping written after it in brackets counts;
 *  without it, `known` may know it, and then each character that can only be read one way. */
export function notePieces(note, known = () => '') {
  const all = String(note ?? ''), out = []; let at = 0;
  for (const m of all.matchAll(RUN)) {
    if (m.index > at) out.push({ text: all.slice(at, m.index) });
    at = m.index + m[0].length;
    const given = m[3] ? tidyJyutping(m[3].replace(/,/g, ' ')) : '', each = [...m[1]].filter(isHan).map(c => readingsOf(c));
    const jyutping = given && pairUp(m[1], given).fits ? given : known(m[1]) || (each.every(r => r.length === 1) ? each.map(r => r[0]).join(' ') : '');
    out.push({ text: m[1], jyutping });
    // Brackets that weren't its Jyutping stay as they were written.
    if (m[2] && jyutping !== given) out.push({ text: m[2] });
  }
  if (at < all.length) out.push({ text: all.slice(at) });
  return out;
}
/** An AI's note: every bit of Cantonese in it with Jyutping that is right. → { note, issues } */
export function checkNote(note) {
  const issues = [], out = notePieces(note).map(p => {
    if (!hasHan(p.text)) return p.text;
    const how = p.jyutping ? checkJyutping(p.text, p.jyutping) : { jyutping: '', issues: ['no Jyutping'] };
    if (how.issues.length || !how.jyutping) { issues.push(`note: give the right Jyutping in round brackets straight after ${p.text}`); return p.text; }
    return `${p.text} (${how.jyutping})`;
  }).join('');
  return { note: out, issues };
}
