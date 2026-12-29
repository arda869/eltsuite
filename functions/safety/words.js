// The words we don't allow in chats with learners, class discussions and class boards. The list itself is never in the
// app or in these files: a super admin adds it in Super Admin → Reports, and it is kept in filters/words, which nobody's
// browser can read. Here it becomes one pattern of whole words. firestore.rules matches a message against that pattern
// before the message is saved, so nothing is sent on a slower path and a word inside another word never counts.

const LETTER = '\\p{L}\\p{N}', LOOKS = { a: '[a@]', s: '[s$]', i: '[i1!]', o: '[o0]', e: '[e3]' };

/** One entry of the list as it is kept: small letters and single spaces, or '' when it can't be one. */
export const entryOf = (v) => { const w = String(v ?? '').normalize('NFC').toLowerCase().replace(/[’']/g, '').replace(/\s+/g, ' ').trim(); return /^[\p{L}\p{N} -]{2,40}$/u.test(w) ? w : ''; };
export const entriesOf = (v) => [...new Set(String(v ?? '').split(/[\n,;]+/).map(entryOf).filter(Boolean))];

// A letter once, or three times and more (“soooo”), but not twice: “good” is not a long “god”.
const letter = (c) => { const x = LOOKS[c] ?? c; return `${x}(${x}{2,})?`; };
const one = (word) => word.split(/[ -]+/).filter(Boolean).map((part) => [...part].map(letter).join('')).join(`[^${LETTER}]*`);
/** The whole list as one pattern, for a text in small letters. '' when the list is empty. Both the rules and JavaScript read it. */
export function patternOf(words) {
  const list = words.map(entryOf).filter(Boolean);
  return list.length ? `(^|[^${LETTER}])(${list.map(one).join('|')})(s|es|ed|er|ers|ing)?([^${LETTER}]|$)` : '';
}
let made = { from: null, re: null };
export function hasWords(pattern, text) {
  if (!pattern) return false;
  if (made.from !== pattern) made = { from: pattern, re: new RegExp(pattern, 'u') };
  return made.re.test(String(text ?? '').toLowerCase());
}

/** Every word written in a message, also in a table or a question. Letters that only look different stay one word. */
export function wordsIn(node) {
  if (!node || typeof node !== 'object') return '';
  if (node.type === 'text') return String(node.text ?? '');
  const inside = (Array.isArray(node.content) ? node.content : []).map(wordsIn);
  return ['paragraph', 'heading'].includes(node.type) ? inside.join('') + '\n' : inside.join('');
}

export const patternNow = async (db) => String((await db.doc('filters/words').get()).get('plain') ?? '');


/** Words written down from a voice note, with the ones we don't allow left out. */
export const blankWords = (pattern, list) => (pattern ? list.map((w) => (hasWords(pattern, w) ? '•••' : w)) : list);

/** A message's own words as they are shown, when the plain copy of them says something else: the rules read the plain copy. */
export function hiddenWords(pattern, m) {
  const shown = wordsIn(m?.content);
  return !!shown && hasWords(pattern, shown) && !hasWords(pattern, m.text);
}
