// What to say about a recording, decided by fixed rules and never by AI. Being understood is the aim. It is better to miss
// something than to correct something that was right.
//
// What comes in (from any speech service, or from a test):
//   { words: [{ word, start, end, confidence, loudness, missing?, sounds: [{ expected, heard, confidence, start, end }],
//               syllables?: [{ start, end, loudness }], repeated? }],
//     pauses: [{ after, seconds }], strongest: { index, confidence } | null }
// `expected` and `heard` are the sounds in SOUNDS below ('' for a sound that wasn't heard, or one that was added).
//
// What goes out: { clear, work, alone, unsure, words }. `clear` and `work` are for the learner, once the teacher sends
// them; `alone` and `unsure` are for the teacher only.
import { AREA_IDS, PROVEN_AREAS, chosenWords, lengthPair, partnerOf, plainWord } from './areas.js';
import { mayBecome, mayGo, mayStart } from './joins.js';

const LONG = new Set(['iy', 'uw', 'aa', 'ao', 'er', 'ey', 'ay', 'oy', 'aw', 'ow']);
const SHORT = new Set(['ih', 'uh', 'eh', 'ae', 'ah']);
const WEAK = 'ax';
const VOWELS = new Set([...LONG, ...SHORT, WEAK]);
const VOICELESS = new Set(['p', 't', 'k', 'f', 's', 'th', 'ch', 'sh']);
export const SOUNDS = new Set([...VOWELS, 'p', 'b', 't', 'd', 'k', 'g', 'f', 'v', 'th', 'dh', 's', 'z', 'sh', 'zh', 'ch', 'jh', 'm', 'n', 'ng', 'l', 'r', 'w', 'y', 'h']);
const isVowel = s => VOWELS.has(s);
const PUFF = { p: 'b', t: 'd', k: 'g' };
// A long vowel and the short one it is most often taken for, and the other way round.
const OTHER_LENGTH = { iy: ['ih'], uw: ['uh'], aa: ['ah', 'ae'], ao: ['ah'], ih: ['iy'], uh: ['uw'], ah: ['aa', 'ao'], ae: ['aa'] };
const FINAL_PAIR = { b: 'p', d: 't', g: 'k', v: 'f', z: 's', jh: 'ch' };
// Different ways to say these are part of an accent, and listeners understand them.
const TH_AS = new Set(['t', 'd', 'f', 'v', 's', 'z', 'th', 'dh']);
// Small words are said short and quietly by everyone. Nothing is ever said about them, one way or the other.
const SMALL = new Set('a an the and but or as at by for from in of on to with than that this these those am is are was were be been do does did has have had can could will would shall should must he him his she her it its we us our you your they them their i me my there some so if not no'.split(' '));

/** Sure enough to say to a learner; below that the teacher listens; below the second, nothing is said. */
export const SURE = 0.8, MAYBE = 0.5;
// How much longer a long vowel is than a short one in the same place. Between the two, nobody can say.
export const LONGER = 1.35, SAME = 1.12;
const ORDER = { groups: 6, ends: 5, main: 5, vowels: 4, start: 3, bv: 3, sounds: 3, stress: 2 };

const dur = s => (Number.isFinite(s?.start) && Number.isFinite(s?.end) && s.end > s.start ? s.end - s.start : null);
const median = list => { const l = [...list].sort((a, b) => a - b); return l.length ? (l[(l.length - 1) >> 1] + l[l.length >> 1]) / 2 : null; };
const spoken = w => (w.sounds ?? []).filter(s => s.expected);
const vowelAt = w => spoken(w).findIndex(s => isVowel(s.expected));

// A sound held for a long time, or a word that was started more than once. Some people speak like this, and it is never a
// mistake: nothing is said about such a word, and nothing is measured against it.
const HELD = 0.45, HELD_BY = 3.5;
export const smoothOf = words => { const usual = median(words.flatMap(w => spoken(w).map(dur)).filter(Boolean)) ?? 0; return w => !w.repeated && !(w.sounds ?? []).some(s => (dur(s) ?? 0) > Math.max(HELD, usual * HELD_BY)); };
const STOPS = new Set(['p', 'b', 't', 'd', 'k', 'g']);

/** How long a word's first vowel is, as if every word stood in the same place: a vowel is shorter before p t k f s, and
 *  longer before a pause. */
function evenLength(w, last) {
  const list = spoken(w), i = vowelAt(w), d = i < 0 ? null : dur(list[i]);
  if (!d) return null;
  const after = list.slice(i + 1).find(s => !isVowel(s.expected));
  return d / (after && VOICELESS.has(after.expected) ? 0.65 : 1) / (last ? 1.3 : 1);
}
/** What comes after a word's first vowel: seat and leave are never measured against each other. */
const place = w => { const after = spoken(w).slice(vowelAt(w) + 1).find(s => !isVowel(s.expected)); return after && VOICELESS.has(after.expected) ? 'short' : 'long'; };
/** How much longer one vowel is than another in the same recording. `loose`: no word in the same place to compare with. */
function lengthOf(words, at, pairs, lastOf, smooth) {
  const me = evenLength(words[at], lastOf(at));
  if (!me) return null;
  const partner = plainWord(partnerOf(pairs, words[at].word)), other = partner ? words.findIndex((w, i) => i !== at && plainWord(w.word) === partner && smooth(w)) : -1;
  const there = other < 0 ? null : evenLength(words[other], lastOf(other));
  if (there) return { by: me / there, against: 'partner' };
  const isLong = LONG.has(spoken(words[at])[vowelAt(words[at])].expected), want = isLong ? SHORT : LONG;
  const others = words.map((w, i) => ({ w, i })).filter(({ w, i }) => i !== at && !w.missing && smooth(w) && !SMALL.has(plainWord(w.word)) && want.has(spoken(w)[vowelAt(w)]?.expected));
  const like = others.filter(({ w }) => place(w) === place(words[at])), base = median((like.length ? like : others).map(({ w, i }) => evenLength(w, lastOf(i))).filter(Boolean));
  return base ? { by: me / base, against: 'others', loose: !like.length } : null;
}

function judgeWord(words, at, pairs, lastOf, smooth) {
  const w = words[at], word = plainWord(w.word), found = [], alone = [];
  const say = (area, kind, confidence, more = {}) => found.push({ area, kind, word, at, confidence, ...more });
  const leave = (kind, more = {}) => { if (!alone.some(a => a.kind === kind)) alone.push({ kind, word, at, ...more }); };
  if (w.missing) { if (!SMALL.has(word)) say('groups', 'word-missing', w.confidence ?? 0); return { found, alone }; }
  if (!smooth(w)) { leave('held'); return { found, alone }; }
  const list = w.sounds ?? [], small = SMALL.has(word);
  let strongStart = 0;
  if (w.syllables?.length > 1) strongStart = [...w.syllables.keys()].sort((a, b) => (w.syllables[b].loudness ?? 0) - (w.syllables[a].loudness ?? 0))[0];
  list.forEach((s, i) => {
    const { expected: e, heard: h } = s, sure = s.confidence ?? 0;
    const before = list.slice(0, i).filter(x => x.expected).at(-1)?.expected ?? '', after = list.slice(i + 1).find(x => x.expected)?.expected ?? '';
    const first = !before, last = !after;
    if (e === h) return;
    const next = last && at + 1 < words.length && !lastOf(at) ? spoken(words[at + 1])[0]?.expected ?? '' : '', prev = first && at > 0 && !lastOf(at - 1) ? spoken(words[at - 1]).at(-1)?.expected ?? '' : '';
    // Where two words meet, sounds go and change. Joining words and keeping them apart are both fine.
    if (e && last && (h === '' ? mayGo(e, before, next) : mayBecome(e, next).includes(h))) return leave(h === '' && ['t', 'd'].includes(e) && before && !isVowel(before) ? 'middle-dropped' : 'end-joined', { sound: e });
    if (e && first && mayStart(e, prev).includes(h)) return;
    if ((e === 't' && h === 'ch' || e === 'd' && h === 'jh') && ['r', 'y'].includes(after)) return; // “train”, “Tuesday”
    if (!e) { if (isVowel(h) || h === WEAK) leave('added-vowel', { sound: h }); return; } // a little vowel that was added: easy to understand
    if (e === 'th' || e === 'dh') { if (h === '' ? false : TH_AS.has(h)) return leave('th', { sound: h }); }
    // Every kind of r is fine. An l in its place, before a vowel, makes another word: right and light.
    if (e === 'r' && (h !== 'l' || !isVowel(after))) return leave('r');
    if (e === 'l' && !first && !isVowel(after)) return h === '' || isVowel(h) || h === 'w' ? leave('dark-l') : undefined;
    if (small) return; // small words: only what was left alone is worth a note
    if (e === WEAK) return;
    if (isVowel(e)) {
      if (!isVowel(h)) { if (h === '' && vowelAt(w) === list.filter(x => x.expected).indexOf(s) && sure >= MAYBE) say('groups', 'vowel-missing', Math.min(sure, SURE - 0.01)); return; }
      if (OTHER_LENGTH[e]?.includes(h)) return; // length: decided below, by the clock
      return leave('vowel-colour', { sound: h });
    }
    if (h === '') {
      if (e === 'h' && !first) return;
      if (e === 'y') return;
      const group = !isVowel(before) && before !== '' || !isVowel(after) && after !== '';
      const onset = list.slice(0, i).every(x => !x.expected || !isVowel(x.expected));
      if (onset && group) return say('groups', 'missing-start', sure, { sound: e });
      // In the middle of three, almost everyone drops it: “asked”, “months”.
      if (!first && !last && !isVowel(before) && !isVowel(after)) return leave('middle-dropped', { sound: e });
      if (!last) return say('groups', 'missing', sure, { sound: e });
      // Heard at the start of the next word instead: “leave early” said as one.
      if (at + 1 < words.length && !words[at + 1].sounds?.[0]?.expected && words[at + 1].sounds?.[0]?.heard === e) return leave('end-joined', { sound: e });
      // Before a pause many people close their mouth for p, t or k and let nothing out: only an ear can tell.
      return say('ends', 'missing-end', STOPS.has(e) && !next ? Math.min(sure, SURE - 0.01) : sure, { sound: e });
    }
    if (isVowel(h)) return;
    if (PUFF[e]) {
      const startsStrong = first || (w.syllables?.length > 1 && Math.abs((s.start ?? -1) - (w.syllables[strongStart]?.start ?? -2)) < 0.02);
      if (h === PUFF[e]) {
        if (startsStrong && before !== 's') return say('start', 'no-puff', sure, { sound: e, heard: h });
        return; // “spin”, “water”, “top” before a vowel: fine
      }
    }
    if ((e === 'b' && h === 'v') || (e === 'v' && ['b', 'w', 'f'].includes(h) && !last) || (e === 'w' && h === 'v')) return say(e === 'w' || h === 'w' || h === 'f' ? 'sounds' : 'bv', 'other-sound', sure, { sound: e, heard: h });
    if (e === 'v' && h === 'b') return say('bv', 'other-sound', sure, { sound: e, heard: h });
    if (last && FINAL_PAIR[e] === h) return leave('final-voice', { sound: h }); // the length of the vowel tells listeners which word it is
    if (FINAL_PAIR[h] === e || FINAL_PAIR[e] === h) { if (first) say('sounds', 'other-sound', sure, { sound: e, heard: h }); return; }
    if (e === 'ng' && h === 'n') return word.endsWith('ing') && vowelAt(w) < list.filter(x => x.expected).length - 2 ? leave('ing') : say('sounds', 'other-sound', sure, { sound: e, heard: h });
    if (['zh', 'jh'].includes(e) && ['zh', 'jh', 'sh', 'y'].includes(h) && !first) return;
    if (h === 'th' || h === 'dh' || h === 'r' && e !== 'l' || !SOUNDS.has(h)) return; // what was heard isn't something to be sure of
    say('sounds', 'other-sound', sure, { sound: e, heard: h });
  });
  // The length of the vowel, from the recording itself.
  const i = vowelAt(w), v = spoken(w)[i];
  if (!small && v && v.expected !== WEAK) {
    const e = v.expected, other = !!OTHER_LENGTH[e]?.includes(v.heard), len = lengthOf(words, at, pairs, lastOf, smooth), partner = plainWord(partnerOf(pairs, word));
    const pairIsLength = !partner || (LONG.has(e) ? true : SHORT.has(e));
    const wantsLong = LONG.has(e), by = len ? (wantsLong ? len.by : 1 / len.by) : null;
    if (other && pairIsLength) {
      if (by !== null && by >= LONGER) leave('vowel-colour', { sound: v.heard });
      // Only a long vowel said too short is called that. A short one said long has to be against its own partner.
      else if (by !== null && by <= SAME && (wantsLong || len.against === 'partner')) {
        // In a pair said the same way, one word was right: the one whose vowel was heard as it should be.
        say('vowels', wantsLong ? 'too-short' : 'too-long', len.loose ? Math.min(v.confidence ?? 0, SURE - 0.01) : v.confidence ?? 0, { sound: e, heard: v.heard });
      } else say('vowels', wantsLong ? 'too-short' : 'too-long', Math.min(v.confidence ?? 0, SURE - 0.01), { sound: e, heard: v.heard });
    }
    // “bag” and “back”: the same vowel, longer before a sound made with the voice.
    const end = spoken(w).at(-1), p = partner && words.find((x, k) => k !== at && plainWord(x.word) === partner && smooth(x));
    if (p && FINAL_PAIR[end?.expected] && FINAL_PAIR[end.expected] === spoken(p).at(-1)?.expected && spoken(p)[vowelAt(p)]?.expected === e) {
      const mine = dur(v), theirs = dur(spoken(p)[vowelAt(p)]);
      if (mine && theirs && mine / theirs <= SAME && end.heard === FINAL_PAIR[end.expected]) say('vowels', 'too-short', Math.min(v.confidence ?? 0, end.confidence ?? 0), { sound: e, heard: v.heard });
    }
  }
  return { found, alone };
}

function judgeStrong(analysis, practice, smooth) {
  const { words } = analysis, out = [], at = practice.main ? words.findIndex(w => plainWord(w.word) === practice.main) : -1, s = analysis.strongest;
  if (at < 0 || !s || !words[s.index] || words[at].missing || !smooth(words[at]) || !smooth(words[s.index])) return { out, clear: false };
  if (s.index === at) return { out, clear: (s.confidence ?? 0) >= SURE };
  out.push({ area: 'main', kind: 'other-word', word: practice.main, at, other: plainWord(words[s.index].word), confidence: s.confidence ?? 0 });
  return { out, clear: false };
}
function judgeStress(words, practice, smooth) {
  const out = [], clear = new Set();
  words.forEach((w, at) => {
    const word = plainWord(w.word), want = practice.stress?.[word], syl = w.syllables ?? [];
    if (!Number.isInteger(want) || syl.length < 2 || !syl[want] || w.missing || !smooth(w)) return;
    // Longer and louder together make a part strong. Neither alone is enough.
    const weight = syl.map((s, i) => (dur(s) ?? 0) / (i === syl.length - 1 ? 1.3 : 1) * (s.loudness ?? 0)), most = Math.max(...weight), top = weight.indexOf(most);
    if (!most) return;
    if (top === want) { clear.add(word); return; }
    const by = most / (weight[want] || 1e-6);
    if (by < 1.15) return;
    out.push({ area: 'stress', kind: 'other-part', word, at, part: want, heardPart: top, confidence: by >= 1.6 ? w.confidence ?? 0 : Math.min(w.confidence ?? 0, SURE - 0.01) });
  });
  return { out, clear };
}

const NOTES = {
  th: (w, s) => [`“${w}” had a sound like ${s === 'dh' ? 'th' : s}`, 'Listeners still understand it.'],
  r: w => [`The r in “${w}”`, 'Part of their accent. Nothing to correct.'],
  'dark-l': w => [`The l in “${w}”`, 'Many speakers say it this way.'],
  'vowel-colour': w => [`The vowel in “${w}” sounded a little different`, 'Its length was fine, and that matters more.'],
  'added-vowel': w => [`A small extra vowel in “${w}”`, 'Easy to understand. All the sounds are there.'],
  'middle-dropped': w => [`A sound in the middle of “${w}” wasn’t there`, 'Almost everyone leaves it out.'],
  'final-voice': (w, s) => [`“${w}” ended with a sound like ${s}`, 'The length of the vowel tells listeners which word it is.'],
  held: w => [`“${w}” was held or said more than once`, 'Never counted as a mistake.'],
  'end-joined': w => [`The end of “${w}” ran into the next word`, 'Most people do this.'],
  ing: w => [`“${w}” ended with n`, 'Listeners still understand it.'],
};
const NOTE_ORDER = ['held', 'th', 'r', 'vowel-colour', 'final-voice', 'added-vowel', 'end-joined', 'middle-dropped', 'dark-l', 'ing'];

/**
 * What to say. `feedback` is what learners get back: { kind: 'general' | 'areas' | 'mark', areas: [ids] }.
 * `proven` is the list of areas checked against real recordings.
 */
export function judge(analysis, practice, { kind = 'general', areas = [], proven = PROVEN_AREAS, all = false } = {}) {
  const words = analysis?.words ?? [], pauses = new Set((analysis?.pauses ?? []).map(p => p.after));
  const lastOf = i => i === words.length - 1 || pauses.has(i);
  const smooth = smoothOf(words), pairs = practice.pairs ?? [], chosen = new Set(chosenWords(practice));
  const each = words.map((_, i) => judgeWord(words, i, pairs, lastOf, smooth));
  const strong = judgeStrong(analysis ?? { words: [] }, practice, smooth), stress = judgeStress(words, practice, smooth);
  let found = [...each.flatMap(e => e.found), ...strong.out, ...stress.out].filter(f => f.confidence >= MAYBE);
  // Both words of a pair heard the same way: only the one that was wrong is spoken about.
  found = found.filter(f => !(f.kind === 'too-long' && found.some(g => g.kind === 'too-short' && partnerOf(pairs, f.word) && plainWord(partnerOf(pairs, f.word)) === g.word)));
  const wanted = f => (kind === 'general' ? true : kind === 'areas' ? areas.includes(f.area) : chosen.has(f.word));
  const isProven = f => !!proven[f.area];
  const sure = f => f.confidence >= SURE && isProven(f);
  const rank = f => ORDER[f.area] * 2 + (chosen.has(f.word) ? 3 : 0) + (f.confidence >= SURE ? 4 : 0);
  // One comment for one thing: several words with the same trouble are told together.
  const groups = [];
  for (const f of found.filter(wanted).sort((a, b) => rank(b) - rank(a) || a.at - b.at)) {
    const same = groups.find(g => g.kind === f.kind && g.area === f.area && (g.kind !== 'other-sound' || (g.sound === f.sound && g.heard === f.heard)));
    if (same) { if (!same.words.includes(f.word) && (all || same.words.length < 3)) same.words.push(f.word); same.unsure ||= !sure(f); continue; }
    const partner = plainWord(partnerOf(pairs, f.word));
    groups.push({ id: `${f.area}-${f.kind}-${f.word}`, area: f.area, kind: f.kind, words: [f.word], at: f.at, ...(f.sound ? { sound: f.sound } : {}), ...(f.heard ? { heard: f.heard } : {}), ...(f.other ? { other: f.other } : {}), ...(Number.isInteger(f.part) ? { part: f.part, heardPart: f.heardPart } : {}),
      ...(partner && ['too-short', 'too-long', 'no-puff', 'missing-start', 'missing-end', 'missing', 'other-sound'].includes(f.kind) ? { partner } : {}), unsure: !sure(f), ...(isProven(f) ? {} : { unproven: true }) });
  }
  const work = all ? groups : groups.slice(0, 2); // all: for the testing kit (scripts/pronunciation-check.mjs)

  // One thing that was clear: what they practised first, then another word that carries the meaning.
  const troubled = new Set(found.map(f => f.word));
  const good = words.map((w, at) => ({ at, word: plainWord(w.word), ok: !w.missing && smooth(w) && (w.confidence ?? 0) >= SURE && (w.sounds ?? []).every(s => s.expected === s.heard ? (s.confidence ?? 0) >= MAYBE : true) }))
    .filter((w, i, all) => w.ok && !SMALL.has(w.word) && !troubled.has(w.word) && all.findIndex(x => x.word === w.word) === i);
  const mainClear = strong.clear && (kind === 'general' || (kind === 'areas' ? areas.includes('main') : chosen.has(practice.main)));
  const best = [...good.filter(w => chosen.has(w.word)), ...good.filter(w => !chosen.has(w.word) && kind !== 'mark')].slice(0, 2);
  // “Clear” is only sure when every area it rests on has been checked against real recordings.
  const restsOn = word => { if (word === practice.main) return ['main']; if (Number.isInteger(practice.stress?.[word])) return ['stress']; const p = partnerOf(pairs, word); return p && lengthPair(word, p) ? ['vowels'] : AREA_IDS.filter(x => x !== 'main'); };
  const checked = word => restsOn(word).every(x => proven[x]);
  const praised = mainClear ? { id: 'clear-main', kind: 'main', words: [practice.main] } : best.length ? { id: 'clear-words', kind: 'words', words: best.map(w => w.word) } : null;
  const clear = praised && { ...praised, ...(praised.words.every(checked) ? {} : { unproven: true }) };

  // The chosen words, for a mark: right, not yet, or for the teacher to decide.
  const marked = [...chosen].map(word => {
    const mine = found.filter(f => f.word === word), at = words.findIndex(w => plainWord(w.word) === word), g = good.find(w => w.word === word);
    const bad = mine.find(sure), area = mine[0]?.area;
    return { word, ok: at < 0 ? null : bad ? false : mine.length ? null : g || stress.clear.has(word) || (word === practice.main && strong.clear) ? checked(word) || null : null, ...(area ? { area } : {}), ...(mine[0] ? { kind: mine[0].kind } : {}) };
  });
  const alone = each.flatMap(e => e.alone).filter(a => !troubled.has(a.word)).sort((a, b) => NOTE_ORDER.indexOf(a.kind) - NOTE_ORDER.indexOf(b.kind) || a.at - b.at)
    .filter((a, i, all) => all.findIndex(x => x.kind === a.kind) === i).slice(0, 4)
    .map(a => { const [what, why] = NOTES[a.kind](a.word, a.sound); return { kind: a.kind, word: a.word, what, why }; });
  const unsure = groups.filter(g => g.unsure).map(g => ({ id: g.id, word: g.words[0], area: g.area }));
  return { clear, work, alone, unsure, words: marked, more: groups.slice(2).map(g => g.id) };
}

/** Kept for anyone reading a saved result: the areas a comment may be about, with the everyday sounds that have no area of their own. */
export const COMMENT_AREAS = [...AREA_IDS, 'sounds'];
