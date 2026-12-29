// Predictive typing with AI, the plain part: what may leave the page, and what of the answer may be shown. The browser
// (src/predict/ai.ts) and the server (typing.js) both use it, so nothing is sent that the server would not take.

/** The most of what stands before the cursor that is ever sent. */
export const MOST_SENT = 600;
export const MOST_WORDS = 12;
/** Too little to go on. */
export const FEWEST_WORDS = 3;
export const TYPING_KINDS = ['instruction', 'text', 'doc'];
export const TYPING_LEVELS = ['Pre-A1', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

const LINK = /(?:https?:\/\/|www\.)\S*|\S+@\S+|\S+\.(?:com|org|net|edu|gov|io|uk|tr|de|fr|es|it)\b\S*/giu;
// Five digits or more, with or without spaces, dots or dashes in them: a telephone number, an account, a code.
const DIGITS = /\+?\d(?:[\s().-]{0,2}\d){4,}/gu;
const SECRET = /\S*(?=\S*\d)(?=\S*\p{L})[\p{L}\d]{6,}\S*|\b(?:password|passcode|pin code|log ?in)\b.*/giu;
// Words with a capital in the middle of a sentence that are nobody's name.
const KNOWN = new Set(('I I’m I’ve I’ll I’d English British American Monday Tuesday Wednesday Thursday Friday Saturday Sunday January February March April May June July August September October November December '
  + 'French Spanish Italian German Turkish Chinese Japanese Arabic Portuguese Russian Polish CEFR A1 A2 B1 B2 C1 C2 Student Learner Teacher Part Task Exercise Unit Text Picture Section Group Team Pair Step Stage Class Lesson A B C D E Yes No True False OK TV UK USA IPA PDF QR').split(' '));
// Names that are everyday words too (“will”, “may”, “long”). Alone, they are a name only with a capital; a whole name
// is one in any case.
const EVERYDAY = new Set(('will mark may rose grace hope joy faith bill pat sue dawn april june july august summer autumn winter grant lance penny ruby amber ivy iris violet heather holly olive eve dean guy max miles nick drew ray rich peg hunter cooper parker taylor carter mason star sky jade pearl crystal daisy lily '
  + 'art jack frank gene chase angel victor page read price good new old best short long little small young green brown white black grey gray gold silver day days week night hill hills wood woods stone field fields bush rice cook baker king queen prince knight west north south east lake river brook ford banks bank bell ball case cross cole park parks church castle house hall street wells pool bridge power rush love friend major chance moon sun rain snow fox wolf bird fish lamb bishop pope '
  + 'an so to do he she ho be in on my me see can as at or by is it no go we us up if am all any and the for from with one two three four five six seven eight nine ten').split(' '));
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * What of the text before the cursor may be sent: the last two sentences and the words so far, from after the last
 * name, address, link or long number in it. '' when there is too little left. `names`: people, the class, the organisation.
 */
export function mayBeSent(before, names = []) {
  // What ends in a gap, a picture or an answer is not words to go on from.
  let text = String(before ?? '').replace(/[\u200b\u00ad]/g, '').replace(/\s+/g, ' ').slice(-MOST_SENT * 2);
  if (!/ $/.test(text)) return '';
  let from = text.lastIndexOf('\uFFFC') + 1;
  const after = (re) => { for (const m of text.matchAll(re)) if (m[0]) from = Math.max(from, m.index + m[0].length); };
  after(LINK); after(DIGITS); after(SECRET);
  const known = [...new Set(names.flatMap((n) => [String(n), ...String(n).split(/\s+/)]))].map((n) => n.trim()).filter((n) => n.length > 1);
  if (known.length) for (const m of text.matchAll(new RegExp(`(?<![\\p{L}\\p{N}])(${known.sort((a, b) => b.length - a.length).map(escape).join('|')})(?:['’]s)?(?![\\p{L}\\p{N}])`, 'giu')))
    if (m[1] !== m[1].toLowerCase() || !EVERYDAY.has(m[1])) from = Math.max(from, m.index + m[0].length);
  // Any other word with a capital inside a sentence may be a person or a place, so what stands up to it stays here.
  for (const m of text.matchAll(/(?<=[^\s.?!:“"‘(•–-][)”"’]*[,;]? )[“"‘(]?(\p{Lu}[\p{L}’'-]*)/gu)) if (!KNOWN.has(m[1].replace(/['’]s$/, '').replace(/'/g, '’'))) from = Math.max(from, m.index + m[0].length);
  text = text.slice(from).replace(/^['’]s\b/, '').replace(/^[\s.,;:?!)”"’-]+/, '');
  // The last two sentences, and the one being written.
  const starts = [0, ...[...text.matchAll(/[.?!][)”"’]* (?=\S)/g)].map((m) => m.index + m[0].length)];
  text = text.slice(starts[Math.max(0, starts.length - 3)]);
  if (text.length > MOST_SENT) text = text.slice(-MOST_SENT).replace(/^\S*\s/, '');
  const now = text.split(/[.?!][)”"’]* /).at(-1);
  return now.trim().split(/\s+/).filter((w) => /\p{L}/u.test(w)).length >= FEWEST_WORDS ? text : '';
}
/** What the lesson is about, in a few words, or nothing if a name or a number is in it. */
export function topicFor(topic, names = []) {
  const text = String(topic ?? '').replace(/\s+/g, ' ').trim().slice(0, 60);
  return text && mayBeSent(`they will talk about ${text.replace(/^\p{Lu}(?=\p{Ll})/u, (c) => c.toLowerCase())}: and so on `, names).startsWith('they') ? text : '';
}
/** A request as the server takes it, or null. */
export function typingInput(d) {
  const text = mayBeSent(d?.text);
  if (!text || !TYPING_KINDS.includes(d.kind)) return null;
  const topic = topicFor(d.topic);
  return { text, writing: { instruction: 'an instruction to learners', text: 'part of a task for learners', doc: 'a teacher’s own document' }[d.kind], ...(TYPING_LEVELS.includes(d.level) ? { level: d.level } : {}), ...(topic ? { topic } : {}) };
}

const BRITISH = [[/\b(c)olor/gi, '$1olour'], [/\b(f)avorite/gi, '$1avourite'], [/\b(c)enter(s?)\b/gi, '$1entre$2'], [/\b(b)ehavior/gi, '$1ehaviour'], [/\b(n)eighbor/gi, '$1eighbour'], [/\b(h)umor\b/gi, '$1umour'], [/\b(t)raveling\b/gi, '$1ravelling'], [/\b(p)rogram(s?)\b/gi, '$1rogramme$2'],
  [/\b(organ|real|recogn|summar|memor|emphas|general|categor|apolog|personal|priorit)iz(e|es|ed|ing|ation|ations)\b/gi, '$1is$2'], [/\b(anal)yz(e|es|ed|ing)\b/gi, '$1ys$2']];
/** The answer, made fit to stand after `text`: one line of at most a dozen words, British, with nothing said twice. null when there is nothing worth showing. */
export function fitNext(raw, text) {
  if (typeof raw !== 'string') return null;
  let next = raw.split(/\r?\n/).find((l) => l.trim()) ?? '';
  next = next.replace(/\s+/g, ' ').trim().replace(/^(?:…|\.{2,})\s*/, '').replace(/^[“"‘'`](.*)[”"’'`]$/u, '$1').replace(/^[“"`]+|[”"`]+$/gu, '').trim();
  // Said again: everything so far, or its last words.
  const plain = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '').split(/\s+/).filter(Boolean), had = plain(text), words = next.split(' ');
  for (let n = Math.min(had.length, words.length); n > 0; n--) if (plain(words.slice(0, n).join(' ')).join(' ') === had.slice(-n).join(' ')) { next = words.slice(n).join(' '); break; }
  // One sentence is enough, and no more than a dozen words of it.
  next = /^.*?[.?!](?=\s|$)/.exec(next)?.[0] ?? next;
  const all = next.split(' ').filter(Boolean);
  if (all.length > MOST_WORDS) next = all.slice(0, MOST_WORDS).join(' ').replace(/[,;:–-]+$/, '').replace(/(?: (?:a|an|the|to|of|and|or|in|on|with|for|your|their))+$/i, '');
  for (const [re, to] of BRITISH) next = next.replace(re, to);
  next = next.replace(/!/g, '.').replace(/\bstudents\b/g, 'learners').trim();
  if (next.replace(/[^\p{L}]/gu, '').length < 3 || next.match(LINK) || next.match(DIGITS) || /[<>{}[\]\\|]/.test(next)) return null;
  return next;
}
