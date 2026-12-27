// The words of a voice note and when each is said: plain logic, used by the server (voice-notes.js), the page and tests.
// They are kept as two lists of one length and twice it: the words, and the start and end of each in hundredths of a second.

export const VOICE_LONGEST = 300; // seconds in one note
export const VOICE_A_DAY = 30 * 60; // seconds written down for one person in a day
const cs = (s) => Math.round(s * 100);

/** From a service that gives a time for each word. */
export function fromWords(words, secs) {
  const w = [], t = [];
  for (const x of [...(words ?? [])].filter((x) => (x.type ?? 'word') === 'word' && typeof x.text === 'string' && x.text.trim() && Number.isFinite(x.start) && Number.isFinite(x.end) && x.end >= x.start && x.start < secs).sort((a, b) => a.start - b.start)) {
    w.push(x.text.trim().slice(0, 80));
    t.push(cs(Math.max(0, x.start)), cs(Math.min(secs, Math.max(x.end, x.start + 0.05))));
  }
  return { w: w.slice(0, 2000), t: t.slice(0, 4000) };
}

/** From a service that only gives a time for each sentence: its words share the time by their length. */
export function fromSegments(segments, secs) {
  const out = [];
  for (const s of segments ?? []) {
    const words = s.text.split(/\s+/).filter(Boolean), size = (x) => x.length + 1.5, all = words.reduce((n, x) => n + size(x), 0), long = Math.min(secs, s.end) - s.start;
    let at = s.start;
    for (const text of words) { const end = at + (long * size(text)) / all; out.push({ text, start: at, end }); at = end; }
  }
  return fromWords(out, secs);
}

/** The word being said at this moment, or -1 before the first and in a long silence. */
export function wordAt(t, time) {
  const now = time * 100;
  let a = 0, b = t.length / 2 - 1, i = -1;
  while (a <= b) { const m = (a + b) >> 1; if (t[m * 2] <= now + 2) { i = m; a = m + 1; } else b = m - 1; }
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
