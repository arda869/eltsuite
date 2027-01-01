// Whether the sounds of a syllable match, apart from its tone: its start, its vowel and its end. No service hears a learner's
// Cantonese perfectly, so more than one is asked and each counts only for what it can show:
//   a listener writes down what it heard, and isn't told the phrase. It tends to write the word that was meant, so the right
//     word is weak proof and another word is stronger. There are two of them where two can be had;
//   Microsoft gives a mark for each word, and can't say what it heard in its place (for Cantonese it names no sounds).
// Something is called wrong only when two of them agree, or one is clearly sure and nothing speaks against it. The rest is
// “we couldn't tell”. Free of Firebase and of the browser: the functions, the app and the tests all use it.
import { partsOf, soundsLike, syllablesOf } from './jyutping.js';

/** The limits, all in one place. mark: Microsoft's, 0 to 100. sure: how sure a listener is of a word, 0 to 1. Not yet tried on real speech (scripts in owner-steps). */
export const LIMITS = { low: 40, high: 80, sure: 0.8 };

/** start, vowel and end. A glide (-i, -u) belongs to the vowel; m4 and ng5 are all vowel. */
function pieces(syllable) {
  const p = partsOf(syllable);
  if (!p) return null;
  const [, vowel, end] = /^(m|ng|.*?)(m|ng|n|p|t|k)?$/.exec(p.rime);
  return vowel ? { start: p.onset, vowel, end: end ?? '' } : { start: p.onset, vowel: p.rime, end: '' };
}
/** Which part differs: { part: 'start' | 'vowel' | 'end' | 'all', missing? }, or null when the sounds are the same, also the way many people in Hong Kong say them. */
export function partsApart(want, heard) {
  const a = pieces(want), b = pieces(heard);
  if (!a || !b || soundsLike(want, heard)) return null;
  const off = ['start', 'vowel', 'end'].filter(k => a[k] !== b[k] && !(k === 'start' && soundsLike(`${a.start}${partsOf(heard).rime}1`, `${b.start}${partsOf(heard).rime}1`)));
  if (off.length !== 1) return { part: 'all' };
  return { part: off[0], ...(a[off[0]] && !b[off[0]] ? { missing: true } : {}) };
}
/** The same syllable said another way that people use too: nei5 as lei5, ngo5 as o5, gwok3 as gok3. */
const another = (want, heard) => { const a = partsOf(want), b = partsOf(heard); return !!a && !!b && !!soundsLike(want, heard) && (a.onset !== b.onset || a.rime !== b.rime); };

/** What is known about one syllable. heard: what each listener made of it (heard.js). mark: Microsoft's, when there is one. */
export function soundOf(syllable, heard, mark) {
  const low = mark !== undefined && mark < LIMITS.low, high = mark !== undefined && mark >= LIMITS.high;
  const own = heard.filter(h => h.state === 'clear' || h.state === 'tone'), not = heard.filter(h => h.state === 'other' && h.as);
  const away = not.map(h => ({ h, ...partsApart(syllable, h.as) })).filter(x => x.part);
  if (!away.length) {
    if (!own.length || low) return { result: 'unsure' };
    return { result: 'match', ...(high ? { sure: true } : {}), ...(own.every(h => h.as && another(syllable, h.as)) ? { also: true } : {}) };
  }
  const first = away[0], agree = away.length > 1 && away.every(x => x.part === first.part), said = { as: first.h.as, part: first.part, ...(first.missing ? { missing: true } : {}) };
  const two = agree || low, one = away.length === 1 && !own.length && heard.length === 1 && (first.h.prob ?? 0) >= LIMITS.sure;
  // What was heard is kept when we can't tell: the page's own comparison of the two recordings may settle it (settle).
  if (high || own.length && !low || !(two || one)) return { result: 'unsure', maybe: said };
  return { result: 'other', ...said, ...(two ? { sure: true } : {}) };
}
/** The listeners' answers as one, with `sound` on each syllable that somebody heard. marks: Microsoft's, by syllable. */
export function withSounds(listeners, marks) {
  const [first = [], ...others] = listeners;
  return first.map((h, i) => {
    const all = [h, ...others.map(o => o[i])].filter(x => x && x.state !== 'missing'), { prob: _, ...shown } = h.state === 'missing' ? all[0] ?? h : h;
    return all.length ? { ...shown, sound: h.state === 'missing' ? { result: 'unsure' } : soundOf(h.syllable, all, marks?.find(m => m.i === i)?.score) } : shown;
  });
}
/**
 * What the two recordings themselves say, added on the page. seen: 'start' | 'vowel' | 'end' when the owner's syllable is
 * clearly unlike the voice's in that part, '' when it is like it, undefined when it couldn't be compared. It never makes
 * something wrong by itself: it confirms what a listener heard, or takes the certainty out of a match.
 */
export function settle(sound, seen) {
  if (!sound || !seen) return sound;
  if (sound.maybe && (sound.maybe.part === seen || sound.maybe.part === 'all')) return { result: 'other', ...sound.maybe, sure: true };
  return sound.result === 'match' && !sound.sure ? { result: 'unsure' } : sound;
}

const NAMES = { start: 'start', vowel: 'vowel', end: 'end' };
/** In words, for the sheet: “final -k in sik6 wasn’t heard”, “b- in bui1 sounded like p- (pui1)”. The tone is never in it. */
export function soundWords({ syllable, as, part, missing }) {
  const a = pieces(syllable), b = pieces(as), like = as ? String(as).replace(/[1-6]$/, String(syllable).slice(-1)) : '';
  if (!a || part === 'all' || !part || !b) return like ? `${syllable} sounded like ${like}` : `the sounds of ${syllable ?? 'one syllable'} weren’t clear`;
  const name = part === 'vowel' ? 'the vowel' : a[part] ? (part === 'start' ? `${a.start}-` : `final -${a.end}`) : `the ${NAMES[part]}`;
  if (missing) return `${name} in ${syllable} wasn’t heard`;
  const was = part === 'vowel' ? like : a[part] && b[part] ? `${part === 'start' ? `${b.start}-` : `-${b.end}`} (${like})` : like;
  return `${name} ${a[part] ? 'in' : 'of'} ${syllable} sounded like ${was}`;
}

/* ---- How often is it right? ---- */
/** A try on purpose: wrong is the place of the syllable said wrongly, or null when the phrase was said well. Adds up what was found. */
export function trialSums(trials) {
  const out = { well: { syllables: 0, calledWrong: 0, unsure: 0 }, wrong: { tries: 0, found: 0, rightPart: 0, missed: 0, unsure: 0 } };
  for (const t of trials) (t.heard ?? []).forEach((h, i) => {
    const got = h.state === 'missing' ? 'other' : h.sound?.result ?? 'unsure';
    if (i === t.wrong) { out.wrong.tries++; out.wrong[{ other: 'found', match: 'missed', unsure: 'unsure' }[got]]++; if (got === 'other' && t.part && h.sound?.part === t.part) out.wrong.rightPart++; }
    else { out.well.syllables++; if (got === 'other') out.well.calledWrong++; if (got === 'unsure') out.well.unsure++; }
  });
  return out;
}
export const trialOf = (trial, jyutping) => {
  if (!trial || typeof trial !== 'object') return null;
  const n = syllablesOf(jyutping).length, wrong = Number.isInteger(trial.wrong) && trial.wrong >= 0 && trial.wrong < n ? trial.wrong : null;
  return { wrong, part: wrong !== null && ['start', 'vowel', 'end'].includes(trial.part) ? trial.part : null };
};
