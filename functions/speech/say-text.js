// What the AI voice is asked to say, for the app and the server: plain words with nothing in them that shouldn't be
// read aloud, which of two pronunciations is meant, and the one key that a sound is kept under. No server code here.
import { spoken } from '../emoji/teaching.js';

/** The longest piece made and kept as one sound. Anything longer is said in pieces. */
export const PIECE = 300;
export const ACCENTS = ['en-GB', 'en-US', 'en-AU'];
/** Three voices, so three people can talk to each other. 0 is the voice everything else uses. */
export const VOICE_COUNT = 3;
export const accentOf = value => (value === 'en-US' || value === 'GA' ? 'en-US' : value === 'en-AU' ? 'en-AU' : 'en-GB');

const IPA = /[ɑæɐɒʌɔəɜɛɪʊʒʃθðŋɹɡˈˌːʔɾɚɝ]/;
const LABEL = /^(?:n|v|vb|adj|adv|prep|conj|pron|det|num|noun|verb|adjective|adverb|preposition|pl|plural|sing|singular|u|c|uncountable|countable|uk|us|br|am|bre|ame|inf|informal|formal|esp|usu|phr|phr v|phrasal verb|idiom|\d+)\.?$/i;
// Small words that belong to what is said: “look after (someone)”, “(to) apologise”.
const SAID = /^(?:to|the|a|an|of|on|in|at|for|with|up|out|off|down|away|and|or|not|be|sb|sth|smb|smth|someone|somebody|something|somewhere|it|them|him|her|me|you|us|very|so)$/i;
const words = s => s.match(/[\p{L}\p{N}]+(?:['’][\p{L}]+)*/gu) ?? [];

/** The words to say, or '' when there is nothing that can be said. */
export function sayable(value) {
  if (typeof value !== 'string') return '';
  let s = spoken(value.normalize('NFC')) || '';
  s = s.replace(/<\/?[a-z][^<>]{0,200}>/gi, ' ').replace(/https?:\/\/(?:www\.)?([^\s/]+)\S*/gi, '$1')
    // Emoji and other pictures, zero-width letters and the like.
    .replace(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}\uFE0F\u20E3\u200B-\u200F\u2060\uFEFF\uE000-\uF8FF]/gu, ' ')
    .replace(/[‘’`´]/g, '’').replace(/[“”«»„]/g, '"');
  // A pronunciation written beside the word: “read /red/”. “big/large” has no such letters and stays.
  s = s.replace(/(^|\s)\/[^/\s][^/]{0,60}\/(?=$|[\s.,;:!?)])/g, '$1').replace(/\/([^/\s][^/]{0,60})\//g, (all, inside) => (IPA.test(inside) ? ' ' : all)).replace(/\[([^[\]]{1,60})\]/g, (all, inside) => (IPA.test(inside) ? ' ' : all));
  const outside = words(s.replace(/[([][^()[\]]*[)\]]/g, ' ')).length, phrase = outside <= 6;
  s = s.replace(/[([]([^()[\]]*)[)\]]/g, (_, inside, at, all) => {
    const said = inside.trim(), list = words(said);
    if (!list.length || LABEL.test(said)) return ' ';
    if (!phrase) return `, ${said}, `;
    if (list.every(w => SAID.test(w))) return ` ${said} `;
    // “borrow (some money) from”: part of the phrase. “mouse (computer)”: a note after it.
    return outside && words(all.slice(at).replace(/^[([][^()[\]]*[)\]]/, '')).length && words(all.slice(0, at)).length && list.length <= 3 ? ` ${said} ` : outside ? ' ' : said;
  }).replace(/[()[\]{}]/g, ' ');
  s = s.replace(/_{2,}|\.{4,}|(?:\s_){2,}/g, ' … ').replace(/\.{3}/g, '…')
    .replace(/\bkm\s*\/\s*h\b/gi, 'kilometres an hour').replace(/\band\s*\/\s*or\b/gi, 'and or').replace(/(\p{L})\s*\/\s*(?=\p{L})/gu, '$1, ')
    .replace(/[*_~|\\^<>#=]+/g, ' ').replace(/^\s*[-–—•→·]+\s*/gm, '').replace(/\s*[→•]\s*/g, ', ').replace(/&/g, ' and ')
    .replace(/\b(?:sb|smb)\b(\/s)?/gi, 'somebody').replace(/\b(?:sth|smth)\b/gi, 'something')
    .replace(/\s+/g, ' ').replace(/\s+([,.;:!?])/g, '$1').replace(/(?:,\s*){2,}/g, ', ').replace(/,\s*([.!?…])/g, '$1').replace(/^[\s,;:.]+|[\s,;:]+$/g, '').trim();
  return /[\p{L}\p{N}]/u.test(s) ? s : '';
}

// ---- two pronunciations ----------------------------------------------------------------------------------------
// Each word: its ways, the usual one first. as: which word classes it is · uk, us: how it sounds · like: said to the
// voice, to show which is meant · heard: other spellings a listener may write for it.
const WAYS = {
  a: [{ as: '', uk: 'ə', us: 'ə', like: 'the word in “a book”, short and weak', heard: ['uh', 'ah', 'er'] }, { as: 'n', uk: 'eɪ', us: 'eɪ', like: 'the name of the first letter of the alphabet', heard: ['eh', 'hey', 'ay'] }],
  read: [{ as: 'v', uk: 'riːd', us: 'riːd', like: 'as in “I read every day”, like “reed”', heard: ['reed'] }, { as: 'p', uk: 'red', us: 'red', like: 'the past form, as in “I read it yesterday”, like “red”', heard: ['red'] }],
  live: [{ as: 'v', uk: 'lɪv', us: 'lɪv', like: 'as in “I live here”' }, { as: 'ar', uk: 'laɪv', us: 'laɪv', like: 'as in “live music”, like “five”' }],
  lives: [{ as: 'v', uk: 'lɪvz', us: 'lɪvz', like: 'as in “she lives here”' }, { as: 'n', uk: 'laɪvz', us: 'laɪvz', like: 'the plural of “life”' }],
  lead: [{ as: 'v', uk: 'liːd', us: 'liːd', like: 'as in “lead the way”', heard: ['leed'] }, { as: 'n', uk: 'led', us: 'led', like: 'the metal, like “led”', heard: ['led'] }],
  wind: [{ as: 'n', uk: 'wɪnd', us: 'wɪnd', like: 'moving air, as in “a strong wind”' }, { as: 'v', uk: 'waɪnd', us: 'waɪnd', like: 'as in “wind the clock”, like “find”', heard: ['wined', 'whined'] }],
  tear: [{ as: 'n', uk: 'tɪə', us: 'tɪr', like: 'from the eye when somebody cries, like “ear”', heard: ['tier', 'teer'] }, { as: 'v', uk: 'teə', us: 'ter', like: 'as in “tear the paper”, like “hair”', heard: ['tare'] }],
  tears: [{ as: 'n', uk: 'tɪəz', us: 'tɪrz', like: 'from the eyes when somebody cries', heard: ['tiers'] }, { as: 'v', uk: 'teəz', us: 'terz', like: 'as in “she tears the paper”' }],
  minute: [{ as: 'n', uk: 'ˈmɪnɪt', us: 'ˈmɪnɪt', like: 'sixty seconds' }, { as: 'a', uk: 'maɪˈnjuːt', us: 'maɪˈnuːt', like: 'very small: the second syllable is strong', heard: ['mynute'] }],
  use: [{ as: 'v', uk: 'juːz', us: 'juːz', like: 'as in “use a pen”, with a z sound', heard: ['yews', 'youse', 'ewes'] }, { as: 'n', uk: 'juːs', us: 'juːs', like: 'as in “it’s no use”, with an s sound' }],
  used: [{ as: 'v', uk: 'juːzd', us: 'juːzd', like: 'as in “I used a pen”' }, { as: 'a', uk: 'juːst', us: 'juːst', like: 'as in “I’m used to it”' }],
  close: [{ as: 'v', uk: 'kləʊz', us: 'kloʊz', like: 'as in “close the door”, with a z sound', heard: ['clothes', 'cloze'] }, { as: 'ar', uk: 'kləʊs', us: 'kloʊs', like: 'near, with an s sound' }],
  house: [{ as: 'n', uk: 'haʊs', us: 'haʊs', like: 'a building, with an s sound' }, { as: 'v', uk: 'haʊz', us: 'haʊz', like: 'to give somebody a place to live, with a z sound', heard: ['hows'] }],
  excuse: [{ as: 'v', uk: 'ɪkˈskjuːz', us: 'ɪkˈskjuːz', like: 'as in “excuse me”, with a z sound' }, { as: 'n', uk: 'ɪkˈskjuːs', us: 'ɪkˈskjuːs', like: 'a reason, with an s sound' }],
  abuse: [{ as: 'n', uk: 'əˈbjuːs', us: 'əˈbjuːs', like: 'the noun, with an s sound' }, { as: 'v', uk: 'əˈbjuːz', us: 'əˈbjuːz', like: 'the verb, with a z sound' }],
  bow: [{ as: 'v', uk: 'baʊ', us: 'baʊ', like: 'to bend forward politely, like “now”', heard: ['bough'] }, { as: 'n', uk: 'bəʊ', us: 'boʊ', like: 'a ribbon tied in a knot, like “go”', heard: ['beau', 'bo'] }],
  row: [{ as: 'nv', uk: 'rəʊ', us: 'roʊ', like: 'a line of things, like “go”', heard: ['roe'] }, { as: '', uk: 'raʊ', us: 'raʊ', like: 'a noisy argument, like “now”', heard: ['rao', 'raw', 'wow'] }],
  bass: [{ as: 'a', uk: 'beɪs', us: 'beɪs', like: 'low music notes, like “base”', heard: ['base'] }, { as: 'n', uk: 'bæs', us: 'bæs', like: 'the fish' }],
  wound: [{ as: 'nv', uk: 'wuːnd', us: 'wuːnd', like: 'an injury' }, { as: 'p', uk: 'waʊnd', us: 'waʊnd', like: 'the past of “wind”, like “found”' }],
  mouth: [{ as: 'n', uk: 'maʊθ', us: 'maʊθ', like: 'the part of the face' }, { as: 'v', uk: 'maʊð', us: 'maʊð', like: 'to say words with no sound' }],
  learned: [{ as: 'vp', uk: 'lɜːnd', us: 'lɜːrnd', like: 'the past of “learn”, one syllable' }, { as: 'a', uk: 'ˈlɜːnɪd', us: 'ˈlɜːrnɪd', like: 'knowing a lot, two syllables' }],
  resume: [{ as: 'v', uk: 'rɪˈzjuːm', us: 'rɪˈzuːm', like: 'to start again' }, { as: 'n', uk: 'ˈrezjʊmeɪ', us: 'ˈrezəmeɪ', like: 'a list of somebody’s jobs, three syllables' }],
  invalid: [{ as: 'a', uk: 'ɪnˈvælɪd', us: 'ɪnˈvælɪd', like: 'not correct: the second syllable is strong' }, { as: 'n', uk: 'ˈɪnvəlɪd', us: 'ˈɪnvəlɪd', like: 'a person who is ill: the first syllable is strong' }],
  content: [{ as: 'n', uk: 'ˈkɒntent', us: 'ˈkɑːntent', like: 'what is inside: the first syllable is strong' }, { as: 'av', uk: 'kənˈtent', us: 'kənˈtent', like: 'happy: the second syllable is strong' }],
  perfect: [{ as: 'an', uk: 'ˈpɜːfɪkt', us: 'ˈpɜːrfɪkt', like: 'as in “a perfect day”: the first syllable is strong' }, { as: 'v', uk: 'pəˈfekt', us: 'pərˈfekt', like: 'to make perfect: the second syllable is strong' }],
  separate: [{ as: 'a', uk: 'ˈseprət', us: 'ˈseprət', like: 'as in “separate rooms”, two syllables' }, { as: 'v', uk: 'ˈsepəreɪt', us: 'ˈsepəreɪt', like: 'to divide, ending like “rate”' }],
};
// The first syllable is strong in the noun, the second in the verb.
for (const line of `record ˈrekɔːd ˈrekərd rɪˈkɔːd rɪˈkɔːrd|present ˈprezənt ˈprezənt prɪˈzent prɪˈzent|object ˈɒbdʒɪkt ˈɑːbdʒɪkt əbˈdʒekt əbˈdʒekt|project ˈprɒdʒekt ˈprɑːdʒekt prəˈdʒekt prəˈdʒekt|produce ˈprɒdjuːs ˈproʊduːs prəˈdjuːs prəˈduːs|progress ˈprəʊɡres ˈprɑːɡres prəˈɡres prəˈɡres|contract ˈkɒntrækt ˈkɑːntrækt kənˈtrækt kənˈtrækt|contrast ˈkɒntrɑːst ˈkɑːntræst kənˈtrɑːst kənˈtræst|conduct ˈkɒndʌkt ˈkɑːndʌkt kənˈdʌkt kənˈdʌkt|conflict ˈkɒnflɪkt ˈkɑːnflɪkt kənˈflɪkt kənˈflɪkt|contest ˈkɒntest ˈkɑːntest kənˈtest kənˈtest|convict ˈkɒnvɪkt ˈkɑːnvɪkt kənˈvɪkt kənˈvɪkt|desert ˈdezət ˈdezərt dɪˈzɜːt dɪˈzɜːrt|decrease ˈdiːkriːs ˈdiːkriːs dɪˈkriːs dɪˈkriːs|increase ˈɪnkriːs ˈɪnkriːs ɪnˈkriːs ɪnˈkriːs|export ˈekspɔːt ˈekspɔːrt ɪkˈspɔːt ɪkˈspɔːrt|import ˈɪmpɔːt ˈɪmpɔːrt ɪmˈpɔːt ɪmˈpɔːrt|insult ˈɪnsʌlt ˈɪnsʌlt ɪnˈsʌlt ɪnˈsʌlt|permit ˈpɜːmɪt ˈpɜːrmɪt pəˈmɪt pərˈmɪt|protest ˈprəʊtest ˈproʊtest prəˈtest prəˈtest|rebel ˈrebəl ˈrebəl rɪˈbel rɪˈbel|refuse ˈrefjuːs ˈrefjuːs rɪˈfjuːz rɪˈfjuːz|subject ˈsʌbdʒɪkt ˈsʌbdʒɪkt səbˈdʒekt səbˈdʒekt|suspect ˈsʌspekt ˈsʌspekt səˈspekt səˈspekt|transfer ˈtrænsfɜː ˈtrænsfɜːr trænsˈfɜː trænsˈfɜːr|transport ˈtrænspɔːt ˈtrænspɔːrt trænˈspɔːt trænˈspɔːrt|upset ˈʌpset ˈʌpset ʌpˈset ʌpˈset|extract ˈekstrækt ˈekstrækt ɪkˈstrækt ɪkˈstrækt|entrance ˈentrəns ˈentrəns ɪnˈtrɑːns ɪnˈtræns`.split('|')) {
  const [w, uk, us, uk2, us2] = line.split(' '), verb = ['decrease', 'increase', 'refuse', 'upset'].includes(w);
  const n = { as: w === 'present' ? 'na' : 'n', uk, us, like: 'the noun: the first syllable is strong' }, v = { as: w === 'upset' ? 'va' : 'v', uk: uk2, us: us2, like: 'the verb: the second syllable is strong' };
  WAYS[w] = verb ? [v, n] : [n, v];
}
for (const [w, end, uk, us] of [['estimate', 'ˈestɪm'], ['graduate', 'ˈɡrædʒu'], ['moderate', 'ˈmɒdər', 'ˈmɑːdər'], ['duplicate', 'ˈdjuːplɪk', 'ˈduːplɪk'], ['deliberate', 'dɪˈlɪbər'], ['associate', 'əˈsəʊʃi', 'əˈsoʊʃi'], ['advocate', 'ˈædvək'], ['alternate', 'ˈɔːltən', 'ˈɔːltərn'], ['appropriate', 'əˈprəʊpri', 'əˈproʊpri']].map(([w, a, b = a]) => [w, w, a, b])) {
  const weak = { as: 'na', uk: uk + 'ət', us: us + 'ət', like: 'the noun or adjective: the last syllable is weak' }, full = { as: 'v', uk: uk + 'eɪt', us: us + 'eɪt', like: 'the verb: it ends like “ate”' };
  WAYS[end] = ['estimate', 'graduate', 'alternate'].includes(w) ? [full, weak] : [weak, full];
}

const CLASS = { noun: 'n', n: 'n', verb: 'v', v: 'v', 'phrasal verb': 'v', adjective: 'a', adj: 'a', a: 'a', adverb: 'r', adv: 'r', r: 'r', past: 'p', p: 'p' };
const classOf = value => CLASS[String(value ?? '').trim().toLowerCase().replace(/[.()]/g, '')] ?? '';
/** A pronunciation as plain letters, so /ˈrekɔːd/ and [ˈrekɔːd] are the same. '' when it isn't one. */
export const plainIpa = value => {
  const s = typeof value === 'string' ? value.normalize('NFC').split(/[,;]|\s\/|\/\s/).map(x => x.replace(/[/[\]().\s‿]/g, '')).find(Boolean) ?? '' : '';
  return s.length <= 60 && /^[\p{L}\p{M}ˈˌːˑ'ʰʲʷ]+$/u.test(s) ? s.replace(/'/g, 'ˈ').replace(/ɹ/g, 'r').replace(/g/g, 'ɡ').replace(/ɛ/g, 'e').replace(/ɚ/g, 'ər').replace(/ɝ/g, 'ɜːr').replace(/ˌ/g, '') : '';
};
export function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = next; }
  return row[b.length];
}
const bare = text => text.toLowerCase().replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '');
/** The ways a word can be said, when there is more than one. */
export const waysToSay = text => (Object.hasOwn(WAYS, bare(text)) ? WAYS[bare(text)] : null);

/** Which way is meant: its place in the list, or null when only the sentence can tell. */
function wayMeant(list, { pos, ipa, sentence, stress }) {
  const said = plainIpa(ipa);
  if (said) {
    const far = list.map(w => Math.min(distance(said, w.uk), distance(said, w.us))), best = Math.min(...far);
    if (far.filter(x => x === best).length === 1) return far.indexOf(best);
  }
  // Which syllable is strong tells “REcord” from “reCORD”.
  if (Number.isInteger(stress)) { const at = list.findIndex(w => w.uk.startsWith('ˈ') === (stress === 0)); if (at >= 0 && list.some((w, i) => i !== at && w.uk.startsWith('ˈ') !== (stress === 0))) return at; }
  const c = classOf(pos), at = c ? list.findIndex(w => w.as.includes(c)) : -1;
  if (at >= 0) return at;
  return sentence ? null : 0;
}

/**
 * What is asked for, made plain: the same words asked for in two places come out the same, so they are made once.
 * null when there is nothing to say. `passing`: said once and not kept (a paragraph of somebody's own document).
 */
export function sayItem(raw) {
  const text = sayable(raw?.text);
  if (!text || text.length > PIECE) return null;
  const item = { text, accent: accentOf(raw.accent), voice: Number.isInteger(raw.voice) && raw.voice > 0 && raw.voice < VOICE_COUNT ? raw.voice : 0 };
  if (raw.passing === true) return { ...item, passing: true };
  const ways = waysToSay(text);
  if (ways) {
    const sentence = sayable(raw.sentence).slice(0, 200), at = ways[raw.way] ? raw.way : wayMeant(ways, { ...raw, sentence });
    if (at === null) item.sentence = sentence; else item.way = at;
    item.text = bare(text);
  }
  // The words it must not be mixed up with: the other half of a pair.
  const against = [...new Set((Array.isArray(raw.against) ? raw.against : []).map(x => bare(sayable(x))).filter(w => w && w.length <= 40 && w !== bare(text)))].sort().slice(0, 5);
  if (against.length && text.length <= 40) item.against = against;
  // One word looks the same with a capital or a full stop: it is the same sound. Not “Polish” or “I”.
  if (/^\p{L}+[.!,]?$/u.test(item.text)) item.text = item.text.replace(/[.!,]$/, '');
  return item;
}
/** The words a sound is found by, in the app. The server keeps only a hash made from the same. */
export const itemKey = i => JSON.stringify([i.accent, i.voice, i.text, i.way ?? null, i.sentence ?? null, i.against ?? null, i.passing ? 1 : 0]);

// The end of a sentence, and not of “Mr.” or “B.”
const ENDS = () => /(?<!\b(?:Mr|Mrs|Ms|Dr|St|Prof|vs|e\.g|i\.e|\p{Lu}))[.!?…]["”’)]*\s/gu;
/** A longer text in pieces, cut at the ends of sentences, then at commas, then at spaces. The first may be shorter, so it starts sooner. */
export function pieces(value, most = PIECE, first = most) {
  const text = sayable(value), out = [];
  for (let left = text; left; ) {
    const max = out.length ? most : first;
    if (left.length <= max) { out.push(left); break; }
    const part = left.slice(0, max + 1);
    const ends = [...part.matchAll(ENDS())].map(m => m.index + m[0].length), commas = [...part.matchAll(/[,;:–—]\s/g)].map(m => m.index + m[0].length);
    const at = ends.at(-1) ?? (out.length || !ENDS().test(left.slice(0, most)) ? commas.at(-1) ?? (part.lastIndexOf(' ') > 0 ? part.lastIndexOf(' ') : max) : [...left.slice(0, most).matchAll(ENDS())][0].index + 1);
    out.push(left.slice(0, at).trim()); left = left.slice(at).trim();
  }
  return out.filter(Boolean);
}
