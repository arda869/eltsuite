// What the feedback jobs share: a learner's words are only ever quoted as they wrote or said them, and feedback that is
// not a mark never carries one.

const plain = s => String(s ?? '').normalize('NFC').replace(/[\u2018\u2019\u02bc]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, '-');
/** Where a quoted phrase is in the learner's text: curly and straight quotes and any spaces count as the same. Null when it
 *  isn't there. `used` keeps the places already taken, so a phrase quoted twice is found twice. */
export function placeOf(text, quote, used = []) {
  const source = plain(text), want = plain(quote).trim().replace(/^["'\u2026.\s]+|["'\u2026\s]+$/g, '');
  // Normalising must not move anything, or the places would be wrong.
  if (!want || source.length !== String(text).length) return source.length !== String(text).length && want ? exact(text, quote, used) : null;
  const words = want.split(/\s+/).map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), before = /^\w/.test(want) ? '(?<![\\p{L}\\p{N}])' : '', after = /\w$/.test(want) ? '(?![\\p{L}\\p{N}])' : '';
  const find = new RegExp(before + words.join('\\s+') + after, 'giu');
  for (let m; (m = find.exec(source)); ) {
    const at = { start: m.index, end: m.index + m[0].length };
    if (!used.some(u => u.start < at.end && at.start < u.end)) return { ...at, quote: String(text).slice(at.start, at.end) };
  }
  return null;
}
function exact(text, quote, used) {
  for (let at = String(text).indexOf(quote); at >= 0; at = String(text).indexOf(quote, at + 1)) if (!used.some(u => u.start < at + quote.length && at < u.end)) return { start: at, end: at + quote.length, quote };
  return null;
}

const MARK = /\b(?:band|grade|score|mark|marks|level|points?)\s*(?:of|is|:)?\s*(?:about|around)?\s*\d|\b\d+(?:\.\d)?\s*(?:\/|out of)\s*\d+|\b\d+(?:\.\d)?\s*(?:marks|points|bands?|%|per cent)|\b(?:[ABC][12]|IELTS|TOEFL)\b/i;
/** Whether words for a learner give a mark, a level or a band, which feedback without a mark must never do. */
export const givesAMark = words => MARK.test(String(words ?? ''));
/** Whether what is quoted inside a sentence (“like this”) is really the learner's. */
export const quotesHold = (words, text) => [...String(words ?? '').matchAll(/[\u201c"]([^\u201d"]{2,}?)[\u201d"]/g)].every(m => placeOf(text, m[1]));
