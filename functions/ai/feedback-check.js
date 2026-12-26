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

const MANY = '(?:two|three|four|five|six|seven|eight|nine|ten|\\d+)';
const COUNT = new RegExp(`\\b(?:twice|thrice)\\b|\\b${MANY}\\s+(?:[a-z’'-]+\\s+){0,3}(?:times|mistakes|errors|examples|words|phrases|places|sentences|questions|answers|reasons|ideas|points|verbs|links|linkers|articles|paragraphs)\\b`, 'i');
const bare = words => String(words ?? '').replace(/[\u201c"][^\u201d"]*[\u201d"]/g, ' ');
/** Whether words for a learner say how many of something there were. AI counts badly, so it never does; code may. */
export const saysACount = words => COUNT.test(bare(words));
// In advice a number can be what to do (“Give two reasons”), so only what the learner did counts.
const counted = words => bare(words).split(/[.?!]/).some(x => /\b(?:you (?:have |also )?(?:used|made|had|wrote|said|gave|asked|repeated)|there (?:are|were))\b/i.test(x) && COUNT.test(x));
/** Whether they say that everything was right. */
export const saysAllRight = words => /\b(?:all|every|each|always|never)\b[^.]*\b(?:right|correct(?:ly)?|well|perfect(?:ly)?)\b|\b(?:no|without(?: any)?) (?:mistakes?|errors?)\b|\bperfect(?:ly)?\b/i.test(bare(words));

const obj = properties => ({ type: 'object', additionalProperties: false, properties, required: Object.keys(properties) });
/** Certain areas: every use in the whole text is listed before anything is said about it. */
export const usesSchema = areas => ({ type: 'array', maxItems: areas.length, items: obj({ area: { type: 'string', enum: areas }, uses: { type: 'array', maxItems: 20, items: obj({ quote: { type: 'string', maxLength: 200, description: 'Word for word.' }, right: { type: 'boolean' }, better: { type: 'string', maxLength: 200, description: 'All of the quoted words put right; empty when right.' }, why: { type: 'string', maxLength: 200 } }) } }) });
export const usesInstructions = 'Go through the whole text once for each area, from its first word to its last, and list every place where the learner used it or needed it in checked, right or wrong. Only then write well: praise an area only for the uses that are right, and never say or suggest it is right all the way through when any use is wrong.';
/** What was found for each area: only what is really in the text. An area AI didn't look at makes the whole reply unsafe. */
export function checkUses(list, areas, find) {
  return areas.map(area => {
    const got = (Array.isArray(list) ? list : []).find(x => x?.area === area);
    if (!got || !Array.isArray(got.uses)) throw Error('An area was not checked.');
    return { area, uses: got.uses.slice(0, 20).map(u => ({ quote: find(u?.quote), right: u?.right === true, better: u?.right === true ? '' : String(u?.better ?? '').trim().slice(0, 200), why: String(u?.why ?? '').trim().slice(0, 200) })).filter(u => u.quote && (u.right || (u.better && u.better !== u.quote))) };
  });
}
/** The same checks for everything written to a learner. `texts`: their own words. Throws when it can't be shown. */
export function safeWords(list, { texts, mark, uses }) {
  const said = list.filter(Boolean);
  if (!mark && said.some(givesAMark) && !texts.some(givesAMark)) throw Error('The feedback carried a mark.');
  if (saysACount(said[0]) || said.slice(1).some(counted)) throw Error('The feedback counted something.');
  if (uses?.some(a => a.uses.some(u => !u.right)) && saysAllRight(said[0])) throw Error('The feedback called an area right that isn’t.');
}
/** What to try next, when it asks for certain words: not ones that are there already. */
export const alreadyThere = (use, texts) => !!String(use ?? '').trim() && texts.some(t => placeOf(t, use));
export const nextInstructions = 'next is one thing to try next. It must fit this text, this task and who the learner is in it: nothing a person in that place wouldn’t really say or write, and nothing the learner has already done. Choose a mistake that comes back over one made once. When next or a correction is about words with two mistakes in them, put both right, so that neither is left hidden. In nextUse, give the exact new words next asks for, or leave it empty. Never say how many of anything there were.';
