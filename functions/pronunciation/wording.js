// The words a learner reads. Every point has our own words for it (templateFor), so nothing here needs AI. AI may only say
// the same points in a warmer or simpler way for the level; anything it adds is refused and our own words are used.
import { plainWord, wordsOf } from './areas.js';

const cap = w => w.charAt(0).toUpperCase() + w.slice(1);
const q = (w, start = false) => `“${start ? cap(w) : w}”`;
const list = (words, start) => { const l = words.map((w, i) => q(w, start && !i)); return l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0]; };
const were = words => (words.length > 1 ? 'were' : 'was');
const LETTERS = { sh: 'sh', zh: 's in “usually”', ch: 'ch', jh: 'j', ng: 'ng', y: 'y', dh: 'th', th: 'th' };
const letter = s => LETTERS[s] ?? s;
/** The word with its first vowel held: “leeeave”. */
export const held = w => w.replace(/[aeiou]/i, v => v + v + v);
/** What the mouth does for a vowel, before anything about how long it is. */
export const LIPS = {
  iy: 'Pull your lips wide, like a small smile', uw: 'Push your lips into a small circle', aa: 'Open your mouth wide', ao: 'Make your lips round',
  ih: 'Relax your lips and open your mouth a little', uh: 'Relax your lips', ah: 'Relax your mouth', ae: 'Open your mouth wide',
};
const MOUTH = {
  v: 'Put your top teeth on your bottom lip and let the air out', b: 'Close your lips, then open them', w: 'Make your lips round, with no teeth on them', f: 'Put your top teeth on your bottom lip and blow',
  l: 'Put the tip of your tongue behind your top teeth', r: 'Keep the tip of your tongue away from the top of your mouth', sh: 'Make your lips round and let the air out slowly', s: 'Keep your teeth close together and let the air out',
  n: 'Put the tip of your tongue behind your top teeth and hum', m: 'Close your lips and hum', ng: 'Keep the back of your tongue up and hum',
};
const ORDINAL = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh'];

/** What went well, and what to work on, in our own words. */
export function templateFor(point) {
  const w = point.words?.[0] ?? '', all = point.words ?? [];
  if (point.id === 'clear-main') return `You made ${q(w)} stand out, so the meaning was clear.`;
  if (point.id === 'clear-words') return `${list(all, true)} ${were(all)} easy to understand.`;
  const like = point.partner ? `${q(w, true)} sounded like ${q(point.partner)}. ` : '';
  const alsoIn = all.length > 1 ? ` Do the same in ${list(all.slice(1))}.` : '';
  switch (point.kind) {
    case 'too-short': return `${like || `The vowel in ${q(w)} was short. `}${LIPS[point.sound] ?? 'Keep your mouth still'}, and hold the sound for longer: ${held(w)}.${alsoIn}`;
    case 'too-long': return `${like || `The vowel in ${q(w)} was long. `}${LIPS[point.sound] ?? 'Relax your mouth'}, and make the sound shorter.${alsoIn}`;
    case 'no-puff': return `${like || `The start of ${q(w)} was soft. `}Let some air out when you say the ${letter(point.sound)}. Hold your hand in front of your mouth: you should feel it.${alsoIn}`;
    case 'missing-start': return `The ${letter(point.sound)} near the start of ${q(w)} wasn’t there. Say it slowly with every sound, then a little faster.${alsoIn}`;
    case 'missing-end': return `The end of ${q(w)} wasn’t there. Say the ${letter(point.sound)} at the end, so listeners know which word it is.${alsoIn}`;
    case 'missing': return `The ${letter(point.sound)} in ${q(w)} wasn’t there. Say it slowly with every sound, then a little faster.${alsoIn}`;
    case 'vowel-missing': return `Part of ${q(w)} wasn’t there. Say it slowly with every sound, then a little faster.${alsoIn}`;
    case 'word-missing': return `${q(w, true)} wasn’t in your recording. Say every word that carries the meaning.${alsoIn}`;
    case 'other-sound': return `${like || `The ${letter(point.sound)} in ${q(w)} sounded like ${letter(point.heard)}. `}${MOUTH[point.sound] ?? `Listen to the example, and say the ${letter(point.sound)} slowly`}.${alsoIn}`;
    case 'other-word': return `The strongest word was ${q(point.other)}. Make ${q(w)} the strongest: say it louder and longer than the rest.`;
    case 'other-part': return `The strong part of ${q(w)} is the ${ORDINAL[point.part] ?? 'other'} part. Say that part louder and longer.${alsoIn}`;
    default: return `Listen to ${q(w)} in the example, then say it again.${alsoIn}`;
  }
}
/** For two learners together, when one heard the other word of the pair: both ways round. */
export function partnerTips(pair) {
  const short = pair.sound === 'uw' ? 'uh' : 'ih';
  return [`You said ${q(pair.long)}, but they heard ${q(pair.short)}? ${LIPS[pair.sound]}, and make the sound longer: ${held(pair.long)}.`,
    `You said ${q(pair.short)}, but they heard ${q(pair.long)}? ${LIPS[short]}, and make the sound shorter.`];
}
/** What a listener may hear, when a word sounded like the other word of its pair. */
export function heardAs(text, work) {
  const hits = work.filter(p => p.partner && ['too-short', 'too-long', 'no-puff', 'other-sound'].includes(p.kind));
  if (!hits.length) return '';
  return String(text).split(/(\s+)/).map(x => { const p = hits.find(h => h.words[0] === plainWord(x)); return p ? x.replace(/[\p{L}'’]+/u, m => (m[0] === m[0].toUpperCase() ? cap(p.partner) : p.partner)) : x; }).join('');
}

export const WORDING_JOB = 'pronunciation_wording';
export const wordingSchema = { type: 'object', additionalProperties: false, properties: { points: { type: 'array', minItems: 1, maxItems: 3, items: { type: 'object', additionalProperties: false, properties: { id: { type: 'string' }, text: { type: 'string', minLength: 1, maxLength: 260 } }, required: ['id', 'text'] } } }, required: ['points'] };
export const wordingInstructions = `You reword short pronunciation feedback for an English learner. Each point has an id and our own words. Give back the same points with the same ids, one text for each, in the same order. Keep exactly the same meaning: the same words, the same sound, the same advice. Never add a point, a word, a sound, a reason, praise or advice that is not there. Never mention an accent, a country, a native speaker, a mark or a score. Use very simple words for the stated level, at most three short sentences, British spelling, no exclamation marks. Keep every word that is in curly quotes, in curly quotes.`;
export const wordingInput = (level, points) => ({ level: level || 'A2', points: points.map(p => ({ id: p.id, text: templateFor(p) })) });

// What feedback is never about, and words that would add a judgement.
const NEVER = /\b(accents?|native|foreign|countr(y|ies)|british|american|schwa|weak form|intonation|rhythm|linking|melody|tune|perfect|excellent|amazing|wrong|bad|terrible|mistakes?|errors?|score|marks?|grade|percent)\b|%|!|\p{Extended_Pictographic}/iu;
const quoted = t => [...t.matchAll(/“([^”]+)”/g)].map(m => plainWord(m[1]));
const MOUTHS = /\b(lips?|teeth|tongue|smile|hand|air|breath|jaw|throat|nose|mouth)\b/gi;
const soundWords = t => new Set((t.toLowerCase().match(MOUTHS) ?? []).map(x => x.toLowerCase().replace(/s$/, '')));
/** The reworded points, each checked. One that says more, less or something else is replaced with our own words. */
export function checkWording(value, points, text = '') {
  const back = new Map((Array.isArray(value?.points) ? value.points : []).map(p => [p?.id, typeof p?.text === 'string' ? p.text.replace(/\s+/g, ' ').trim() : '']));
  const spoken = new Set(wordsOf(text).map(w => w.word));
  return points.map(p => {
    const own = templateFor(p), t = back.get(p.id) ?? '';
    const ownWords = new Set(quoted(own)), said = quoted(t), about = new Set([...ownWords, ...(p.words ?? []), ...(p.partner ? [p.partner] : []), ...(p.other ? [p.other] : [])]);
    // A word of the sentence that isn't in this point is a new point, quoted or not. Everyday words don't count.
    const extra = [...spoken].filter(w => w.length > 3 && !about.has(w) && !wordsOf(own).some(x => x.word === w)).some(w => wordsOf(t).some(x => x.word === w));
    const advice = soundWords(own);
    const ok = t && t.length <= Math.max(200, own.length + 60) && !NEVER.test(t) && said.length > 0 && said.every(w => about.has(w)) && [...ownWords].every(w => said.includes(w)) && !extra && [...soundWords(t)].every(m => advice.has(m))
      && (t.match(/[.?]/g) ?? []).length <= (own.match(/[.?]/g) ?? []).length + 1;
    return { id: p.id, text: ok ? t : own, own: !ok };
  });
}
