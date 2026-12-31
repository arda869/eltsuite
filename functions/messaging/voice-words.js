// The words of a voice note and when each is said: plain logic, used by the server (voice-notes.js), the page and tests.
// They are kept as two lists of one length and twice it: the words, and the start and end of each in hundredths of a second.

export const VOICE_LONGEST = 300; // seconds in one note
export const VOICE_A_DAY = 30 * 60; // seconds written down for one person in a day
/** How words are written down now. Older ones have no `made`, or a smaller one, and can be written again once. */
export const WORDS_NOW = 2;
const cs = (s) => Math.round(s * 100);

/** A language as its short code ('tr' for 'tur'), or '' when it isn't one. */
export function langOf(code) { try { return code ? Intl.getCanonicalLocales(code)[0].split('-')[0] : ''; } catch { return ''; } }
const JOINED = new Set(['zh', 'yue', 'ja', 'th', 'lo', 'km', 'my']); // written without spaces between words
export const betweenWords = (lang) => (JOINED.has(lang) ? '' : ' ');
export const textOf = (w, lang) => w.join(betweenWords(lang));

// A sound somebody makes while they think: um, uh, er, erm. Nothing else is left out, and nothing is put right: a learner's
// own mistakes, words said twice and sentences begun again are what their teacher listens for.
const THINKING = /^([Uu]+h*m+|[Uu]+h+|[Ee]+r|[Ee]+r+m+)$/; // not ER, a place, or err
/** The words without those sounds. The mark after one goes with it, but the end of a sentence stays. */
export function withoutThinking(words) {
  const out = [];
  let capital = false;
  for (const x of words) {
    const [, bare, mark] = x.text.trim().match(/^(.*?)([\p{P}…]*)$/u);
    if (!THINKING.test(bare)) { out.push(capital ? { ...x, text: x.text.trim().replace(/^\p{Ll}/u, (c) => c.toUpperCase()) } : x); capital = false; continue; }
    const last = out[out.length - 1];
    if (/^\p{Lu}/u.test(bare)) capital = true;
    if (last && /[.?!]/.test(mark) && !/[.?!…]$/.test(last.text.trim())) last.text = last.text.trim().replace(/[,;:]$/, '') + mark;
    else if (last && mark.startsWith(',')) last.text = last.text.trim().replace(/,$/, '');
  }
  return out;
}

const SURE = Math.log(0.5); // less likely right than wrong, as the service itself says
/** From a service that gives a time for each word. `u` holds the places of the words it wasn't sure of. */
export function fromWords(words, secs, { english = false } = {}) {
  const w = [], t = [], u = [];
  const said = [...(words ?? [])].filter((x) => (x.type ?? 'word') === 'word' && typeof x.text === 'string' && x.text.trim() && Number.isFinite(x.start) && Number.isFinite(x.end) && x.end >= x.start && x.start < secs).sort((a, b) => a.start - b.start).map((x) => ({ ...x }));
  for (const x of (english ? withoutThinking(said) : said).slice(0, 2000)) {
    if (x.logprob < SURE) u.push(w.length);
    w.push(x.text.trim().slice(0, 80));
    t.push(cs(Math.max(0, x.start)), cs(Math.min(secs, Math.max(x.end, x.start + 0.05))));
  }
  return { w, t, ...(u.length ? { u } : {}) };
}

/** From a service that only gives a time for each line. When each word is said isn't known, so it isn't made up: the words
 *  of a sentence all have the sentence's time, and light together. Sentences in one line share its time by their length. */
export function fromSegments(segments, secs, how) {
  const out = [];
  for (const s of segments ?? []) {
    const parts = s.text.trim().split(/(?<=[.?!…]["'”’]?)\s+/).filter(Boolean), all = parts.reduce((n, x) => n + x.length, 0), long = Math.min(secs, s.end) - s.start;
    let at = s.start;
    for (const part of parts) { const end = at + (long * part.length) / all; for (const text of part.split(/\s+/)) out.push({ text, start: at, end }); at = end; }
  }
  return fromWords(out, secs, how);
}

/** The last word begun by this moment, or -1 before the first. */
export function begunAt(t, time) {
  let a = 0, b = t.length / 2 - 1, i = -1;
  while (a <= b) { const m = (a + b) >> 1; if (t[m * 2] <= time * 100 + 2) { i = m; a = m + 1; } else b = m - 1; }
  return i;
}
/** The word being said at this moment, or -1 before the first and in a long silence. */
export function wordAt(t, time) {
  const now = time * 100, i = begunAt(t, time);
  // A word stays lit through the short gap after it, so nothing flickers between two words.
  return i >= 0 && now > t[i * 2 + 1] + 60 ? -1 : i;
}

const RATES = { 1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], 2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160] };
/** How long an MP3 like ours lasts, from its first sound frame, or 0 when it isn’t one. */
export function mp3Seconds(bytes) {
  let i = 0;
  if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) i = 10 + ((bytes[6] & 127) << 21 | (bytes[7] & 127) << 14 | (bytes[8] & 127) << 7 | bytes[9] & 127);
  for (const end = Math.min(bytes.length - 3, i + 4096); i < end; i++) {
    if (bytes[i] !== 0xff || (bytes[i + 1] & 0xe6) !== 0xe2) continue; // layer 3
    const kbps = RATES[(bytes[i + 1] >> 3 & 3) === 3 ? 1 : 2][bytes[i + 2] >> 4];
    if (kbps) return (bytes.length - i) * 8 / (kbps * 1000);
  }
  return 0;
}
