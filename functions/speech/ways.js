// How people speak in a listening: one list for the app and the server. The way changes how the script is written,
// what the voices are told and how the turns are mixed. The learners' level is a separate choice.
export const WAYS = ['careful', 'natural', 'messy'];
export const DEFAULT_WAY = 'natural';
/** The room's sound is made where it is needed, never stored: a clip with this source is it. */
export const ROOM = 'room';
export const WAY_NAMES = { careful: 'Careful', natural: 'Natural', messy: 'Fast and messy' };
export const isWay = way => WAYS.includes(way);

// ------------------------------------------------------------ what the writer of the script is told
const SCRIPT = {
  careful: 'People speak carefully. Write short, complete sentences with one idea in each. Speakers take turns. No hesitations, restarts or interruptions.',
  natural: 'People speak naturally. Use contractions, short answers and replies that follow on. One person speaks at a time. Do not add hesitations, restarts or interruptions.',
  messy: 'People speak fast and messily, as in a real conversation. In this script only, the rule against fillers does not apply. Add some hesitations (um, er), restarts that repeat whole words (“I was— I was going to”) and lines that break off with a dash when somebody cuts in. Never cut a word in half. Keep every word that a question tests away from the first and last three words of a line, and give it once with no hesitation in it, so learners can hear it. Questions and instructions stay clear and complete.',
};
export const scriptRules = way => isWay(way) ? `HOW PEOPLE SPEAK IN THE LISTENING: ${SCRIPT[way]} Keep the learners’ level as asked.` : '';

// ------------------------------------------------------------ what the voices are told
const DELIVERY = {
  careful: 'Speak slowly and clearly. Say each word on its own and in its full sound, with a small pause between phrases. Stay warm, with normal stress and intonation.',
  natural: 'Speak at an ordinary conversational pace, not in an announcer voice. Join words together and use weak forms, as people do when they talk.',
  messy: 'Speak fast and casually, as to a friend. Run words together, reduce weak sounds, and make hesitations and restarts sound real. Do not slow down for a learner, but say every scripted word.',
};
export const delivery = way => DELIVERY[way] ?? '';
// For voices that take numbers and no directions. Natural is the voice as it is.
export const voiceSettings = way => way === 'careful' ? { speed: 0.8, stability: 0.7 } : way === 'messy' ? { speed: 1.15, stability: 0.35 } : null;

// ------------------------------------------------------------ hesitations
const FILLER = /\b(?:[Uu]m+|[Uu]h+|[Ee]r+m*)\b(?:,|…|\.\.\.)?\s*/g;
const RESTART = /\b((?:[\p{L}’']+\s+){0,3}[\p{L}’']+)\s*—\s*(?=\1(?![\p{L}’']))/giu;
const capital = (from, to) => /^\p{Lu}/u.test(from.trim()) ? to.replace(/^\p{Ll}/u, c => c.toUpperCase()) : to;
/** The same words with no hesitations. A line that is only a hesitation stays as it is. */
export function plainWords(text) {
  let out = text.replace(FILLER, '');
  out = out.replace(RESTART, '').replace(/\s+([,.?!])/g, '$1').replace(/ {2,}/g, ' ').trim();
  return /[\p{L}\p{N}]/u.test(out) ? capital(text, out) : text;
}
// Words that are written small in the middle of a sentence. Any other first word may be a name.
const SMALL = /^(?:the|a|an|it|it’s|it's|that|that’s|that's|this|we|you|he|she|they|what|when|where|how|why|who|yes|no|so|but|and|can|could|do|did|is|are|there|my|your|our|if|maybe|well|okay)\b/i;
/** The same words with one hesitation or restart. n is the line's place, so a conversation gets different kinds. */
export function messyWords(text, n = 0) {
  if (plainWords(text) !== text || text.trim().split(/\s+/).length < 4) return text;
  const um = () => /^[(\[]/.test(text) ? text : `Um, ${SMALL.test(text) ? text[0].toLowerCase() + text.slice(1) : text}`;
  const again = () => text.replace(/^((?:I|We|You|He|She|They|It) [\p{L}’']+)(?= )/u, (_, two) => `${two}— ${two[0] === 'I' && two[1] === ' ' ? two : two[0].toLowerCase() + two.slice(1)}`);
  const er = () => text.replace(/\b(and|but|so|because)\s(?=\p{L})/u, '$1 er, ');
  const kinds = [again, er, um], keep = [];
  // Every fourth line is said straight, as people do.
  if (n % 4 === 3) return text;
  for (let i = 0; i < kinds.length; i++) keep.push(kinds[(n + i) % kinds.length]());
  return keep.find(out => out !== text && plainWords(out) === text) ?? text;
}
/** The words of a line in another way of speaking. Only Fast and messy has hesitations. */
export const wordsFor = (text, way, n = 0) => way === 'messy' ? messyWords(text, n) : plainWords(text);
// A voice may write a hesitation down in its own way: “umm” is still “um”.
export const sameFillers = text => text.replace(/\b(?:u+m+|u+h+m*|e+r+m*)\b/gi, 'um');

// ------------------------------------------------------------ turns
const MOST_OVER = 0.4; // seconds two people may talk at once
/** The seconds before each turn. Less than 0 starts it before the last one ends. */
export function turnGaps(turns, way) {
  const plain = { careful: 0.7, natural: 0.25 }[way];
  if (way !== 'messy') return turns.map((_, i) => i ? plain ?? 0.25 : 0);
  // Never over more than a fifth of the shorter turn, so what is said can still be heard.
  const over = (i, most) => -Math.round(1000 * Math.min(most, ...[turns[i - 1].seconds, turns[i].seconds].map(s => Number.isFinite(s) ? s / 5 : most))) / 1000;
  let since = 0;
  return turns.map((turn, i) => {
    if (!i) return 0;
    const last = turns[i - 1];
    if (last.who === turn.who) return 0.1;
    since++;
    const cut = /(?:—|–|-|…|\.\.\.)["”’']?\s*$/.test(last.text), short = turn.text.trim().split(/\s+/).length <= 3;
    if (!cut && !short && since < 3) return 0.05;
    since = 0;
    return over(i, cut ? MOST_OVER : 0.3);
  });
}

// ------------------------------------------------------------ the room
export const ROOM_LEVEL = 0.008; // about 42 dB under full, well under a voice
/** A quiet room, made here: soft noise whose end runs into its start, so it can be repeated. */
export function roomSound(rate, seconds = 12) {
  const n = Math.round(rate * seconds), join = Math.round(rate / 2), raw = new Float32Array(n + join);
  const soft = 1 - Math.exp(-2 * Math.PI * 350 / rate), slow = 1 - Math.exp(-2 * Math.PI * 40 / rate);
  let s = 20011, low = 0, hum = 0;
  for (let i = 0; i < raw.length; i++) {
    s = s * 16807 % 2147483647;
    low += soft * (s / 1073741823.5 - 1 - low);
    hum += slow * (low - hum);
    raw[i] = low - hum;
  }
  const out = raw.slice(0, n);
  for (let i = 0; i < join; i++) { const q = i / join * Math.PI / 2; out[i] = raw[i] * Math.sin(q) + raw[n + i] * Math.cos(q); }
  let sum = 0;
  for (const v of out) sum += v * v;
  const gain = ROOM_LEVEL / Math.sqrt(sum / n);
  return out.map(v => v * gain);
}

// ------------------------------------------------------------ names
const NAMED = new RegExp(`\\s*\\((?:${Object.values(WAY_NAMES).join('|')})\\)\\s*$`);
/** “At the station (Careful)”, and “At the station, line 2 (Careful)” for one line. */
export const wayTitle = (title, way, line) => `${(title.trim() || 'Recording').replace(NAMED, '') || 'Recording'}${line ? `, line ${line}` : ''} (${WAY_NAMES[way]})`;
