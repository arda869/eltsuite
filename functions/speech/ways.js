// How people speak in a listening: one list for the app and the server. The way changes how the script is written,
// what the voices are told and how the turns are mixed. The learners' level is a separate choice.
import { breaksOff, factBetween, guessSeconds, isNoise, noiseSpot } from './talk.js';
export { sameFillers } from './talk.js';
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
  messy: `People speak fast and messily. In this script only, the rules against fillers do not apply. In every ten or so turns use about:
- four hesitations where people plan: um or er after and, but or so, or before a noun, or, once at most, a small word said twice with a comma (“the, the”);
- two starts that change direction (“I was— we could go later”);
- two people cutting in: the line before stops with a dash, sometimes to be picked up a turn later;
- three listening noises over somebody who goes on talking (mm, yeah, right, oh really);
- three vague bits (sort of, and stuff, or something, you know);
- four turns that are not sentences (“Monday?” “Same here.”), one of them repeating or correcting the last word.
Start some turns with well, oh, so or I mean. End some with the topic (“It’s nice, that café”). Tell longer things in pieces joined with and, so and because. Leave a third straight: too many ums sound false.
Each line has begins: “cuts” when it cuts in on the line before, “over” for a noise of one to three words, written straight after the line it is said over, and “after” for the rest.
Say everything that a question tests once, clearly, in a full turn: never with a hesitation in it, only vaguely, in an unfinished line, at the end of a line somebody cuts into, or under another voice.
Never cut a word in half. Write normal spelling (going to, because). The mess is in how people talk, not in rarer words.`,
};
export const scriptRules = way => isWay(way) ? `HOW PEOPLE SPEAK IN THE LISTENING: ${SCRIPT[way]} Keep the learners’ level as asked.` : '';

// ------------------------------------------------------------ what the voices are told
const DELIVERY = {
  careful: 'Speak slowly and clearly. Say each word on its own and in its full sound, with a small pause between phrases. Stay warm, with normal stress and intonation.',
  natural: 'Speak at an ordinary conversational pace, not in an announcer voice. Join words together and use weak forms, as people do when they talk.',
  messy: 'Speak fast and casually, as to a friend, never like somebody reading. Run words together: only the important word in each phrase is strong, and the small words (a, the, of, to, for, and, was, can, have, them) are short and weak, almost lost. Spellings such as gonna, d’you, ’em and ’n are how the words sound: say them so. Say um and er on a low, level note while you think, and hurry over words said twice. Do not slow down for a learner, but say every scripted word.',
};
export const delivery = way => DELIVERY[way] ?? '';
/** What a voice is told about this one line of a Fast and messy listening. */
export const lineDelivery = (text, way) => way !== 'messy' ? ''
  : isNoise(text) ? 'This is only a small sound a listener makes while somebody else goes on talking: short, quiet and low, not the start of a turn.'
  : breaksOff(text) ? 'Somebody cuts in at the end: go into the last word as if there is more to say, then stop dead, with no fall in the voice.' : '';
// For voices that take numbers and no directions. Natural is the voice as it is.
export const voiceSettings = way => way === 'careful' ? { speed: 0.8, stability: 0.7 } : way === 'messy' ? { speed: 1.15, stability: 0.35 } : null;

// ------------------------------------------------------------ hesitations
const FILLER = /\b(?:[Uu]m+|[Uu]h+|[Ee]r+m*)\b(?:,|…|\.\.\.)?\s*/g;
const RESTART = /\b((?:[\p{L}’']+\s+){0,3}[\p{L}’']+)\s*—\s*(?=\1(?![\p{L}’']))/giu;
// A small word said twice while somebody thinks. “So so” and “no, no” mean something, so they stay.
const TWICE = /\b(the|a|I|we|they|my|to|at|in|and)\s+\1\b|\b(the|my),\s+\2\b/giu;
// “and, er, see”: the comma before the hesitation goes with it.
const PLANNING = /\b(and|but|so|because), (?:um|uh|er|erm), /giu;
const capital = (from, to) => /^\p{Lu}/u.test(from.trim()) ? to.replace(/^\p{Ll}/u, c => c.toUpperCase()) : to;
/** The same words with no hesitations. A line that is only a hesitation stays as it is. */
export function plainWords(text) {
  let out = text.replace(PLANNING, '$1 ').replace(FILLER, '');
  out = out.replace(RESTART, '').replace(TWICE, '$1$2').replace(/\s+([,.?!])/g, '$1').replace(/ {2,}/g, ' ').trim();
  return /[\p{L}\p{N}]/u.test(out) ? capital(text, out) : text;
}
// Words that are written small in the middle of a sentence. Any other first word may be a name.
const SMALL = /^(?:the|a|an|it|it’s|it's|that|that’s|that's|this|we|you|he|she|they|what|when|where|how|why|who|yes|no|so|but|and|can|could|do|did|is|are|there|my|your|our|if|maybe|well|okay)\b/i;
/** The same words with one hesitation or restart. n is the line's place, so a conversation gets different kinds. */
export function messyWords(text, n = 0) {
  if (plainWords(text) !== text || text.trim().split(/\s+/).length < 4) return text;
  const um = () => /^[(\[]/.test(text) ? text : `Um, ${SMALL.test(text) ? text[0].toLowerCase() + text.slice(1) : text}`;
  const again = () => text.replace(/^((?:I|We|You|He|She|They|It) [\p{L}’']+)(?= )/u, (_, two) => `${two}— ${two[0] === 'I' && two[1] === ' ' ? two : two[0].toLowerCase() + two.slice(1)}`);
  const er = () => text.replace(/\b(and|but|so|because)\s(?=\p{L})/u, '$1, er, ');
  const kinds = [again, er, um], keep = [];
  // Every fourth line is said straight, as people do.
  if (n % 4 === 3) return text;
  for (let i = 0; i < kinds.length; i++) keep.push(kinds[(n + i) % kinds.length]());
  return keep.find(out => out !== text && plainWords(out) === text) ?? text;
}
/** The words of a line in another way of speaking. Only Fast and messy has hesitations. */
export const wordsFor = (text, way, n = 0) => way === 'messy' ? messyWords(text, n) : plainWords(text);

// ------------------------------------------------------------ turns
const MOST_OVER = 0.4; // seconds two people may talk at once, where the script doesn't say who cuts in
const MOST_CUT = 0.7; // and where it does: the one who is cut off fades away under it
/** How loud a listener's noise is beside the person talking. */
export const NOISE_GAIN = 0.6;
/** How a line starts: after the last one, over its end (cuts), or inside it (over). A line with none is from before there was a choice. */
export const BEGINS = ['after', 'cuts', 'over'];
/**
 * How each turn starts. gap: the seconds from the end of all that was said before it (less than 0: before that end).
 * how: what really happens to a line that asks to cut in or go over, once there is room for it and no fact is lost.
 * fade: the seconds over which the turn before, cut off, drops away.
 * keep: the answers to questions about this listening. Nobody speaks over them, or over a number or a name.
 */
export function turnPlan(turns, way, keep = []) {
  const plain = { careful: 0.7, natural: 0.25 }[way];
  if (way !== 'messy') return turns.map((_, i) => ({ gap: i ? plain ?? 0.25 : 0, how: 'after', fade: 0 }));
  const long = turn => Number.isFinite(turn.seconds) ? turn.seconds : guessSeconds(turn.text);
  // Never over more than a fifth of the shorter turn, so what is said can still be heard.
  const over = (i, most) => -Math.round(1000 * Math.min(most, ...[turns[i - 1].seconds, turns[i].seconds].map(s => Number.isFinite(s) ? s / 5 : most))) / 1000;
  // host: whoever has the turn. A listener's noise doesn't take it. busy: the end of the last noise over them.
  let since = 0, host = 0, busy = 0;
  return turns.map((turn, i) => {
    if (!i) return { gap: 0, how: 'after', fade: 0 };
    const last = turns[host], other = last.who !== turn.who, seconds = long(last), mine = long(turn);
    if (turn.begins === 'over' && other && isNoise(turn.text)) {
      const at = noiseSpot(last.text, seconds, mine, keep, busy);
      if (at !== null) { busy = at + mine + 0.2; return { gap: Math.round(1000 * (at - seconds)) / 1000, how: 'over', fade: 0 }; }
    }
    host = i; busy = 0;
    if (!other) return { gap: 0.1, how: 'after', fade: 0 };
    if (turn.begins === 'cuts') {
      const off = breaksOff(last.text), most = off ? Math.min(MOST_CUT, seconds * 0.35, mine * 0.5) : Math.min(0.3, seconds / 5, mine / 5), cut = Math.round(1000 * most) / 1000;
      const heard = !factBetween(last.text, seconds, keep, seconds - cut, seconds) && !factBetween(turn.text, mine, keep, 0, cut);
      if (cut > 0 && heard) return { gap: -cut, how: 'cuts', fade: off ? cut : 0 };
    }
    if (turn.begins) return { gap: 0.05, how: 'after', fade: 0 };
    since++;
    const cut = breaksOff(last.text), short = turn.text.trim().split(/\s+/).length <= 3;
    if (!cut && !short && since < 3) return { gap: 0.05, how: 'after', fade: 0 };
    since = 0;
    return { gap: over(i, cut ? MOST_OVER : 0.3), how: 'after', fade: 0 };
  });
}
/** The seconds before each turn, from the end of all that was said before it. Less than 0 starts it before that. */
export const turnGaps = (turns, way, keep) => turnPlan(turns, way, keep).map(t => t.gap);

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
