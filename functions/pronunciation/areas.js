// What a pronunciation practice can comment on, and the practices teachers can start from. The browser and the functions
// both read this file. The aim is always the same: other people understand the learner, wherever those people are from.
// Nothing here is about sounding like one country.

/** The areas a teacher can choose under “Feedback on certain areas”. Their names are what the teacher and the learner read. */
export const AREAS = [
  { id: 'vowels', name: 'Long and short vowels', eg: 'live, leave' },
  { id: 'start', name: 'p, t and k at the start', eg: 'pear, bear' },
  { id: 'bv', name: 'b and v', eg: 'boat, vote' },
  { id: 'ends', name: 'Sounds at the end of words', eg: 'asked, months' },
  { id: 'groups', name: 'Sounds in a group', eg: 'plan, bread' },
  { id: 'main', name: 'The word that matters', eg: 'I said TWO tickets' },
  { id: 'stress', name: 'Stress in long words', eg: 'phoTOgraphy' },
];
export const AREA_IDS = AREAS.map(a => a.id);
export const areaByName = name => AREAS.find(a => a.name === name) ?? null;
export const areaName = id => AREAS.find(a => a.id === id)?.name ?? '';

export const LEVELS = ['A1', 'A2', 'A2–B1', 'B1', 'B2', 'C1'];

// `say` helps a voice with a word that is written the same as another. `stress` is the place of the strong part, from 0.
export const CARDS = [
  { id: 'vowels', name: 'Long and short vowels', about: 'live or leave, full or fool', level: 'A2–B1', title: 'Live or leave?',
    pairs: [['live', 'leave'], ['full', 'fool'], ['sit', 'seat'], ['fill', 'feel']], text: 'They live near the station, but they leave early.', main: '', stress: {}, say: { live: 'rhymes with “give”' },
    talk: 'Tell your partner about your week', questions: ['When do you leave home?', 'Where do you live?', 'What do you feel like doing at the weekend?'] },
  { id: 'start', name: 'p, t and k at the start', about: 'pear or bear, town or down', level: 'A2–B1', title: 'Pears and bears',
    pairs: [['pear', 'bear'], ['town', 'down'], ['coat', 'goat'], ['pack', 'back']], text: 'I took my coat to town and packed a pear.', main: '', stress: {}, say: {},
    talk: 'Plan a day out with your partner', questions: ['What will you pack?', 'Will you take a coat?', 'What will you do in town?'] },
  { id: 'bv', name: 'b and v', about: 'boat or vote, best or vest', level: 'A2', title: 'Boat or vote?',
    pairs: [['boat', 'vote'], ['best', 'vest'], ['berry', 'very'], ['ban', 'van']], text: 'The best boat is very big.', main: '', stress: {}, say: {},
    talk: 'Talk about places you visit', questions: ['Which place is the best to visit?', 'Have you travelled by boat?', 'Where is it very busy?'] },
  { id: 'ends', name: 'Sounds at the end of words', about: 'asked or ask, months or month', level: 'A2–B1', title: 'To the end of the word',
    pairs: [['ask', 'asked'], ['month', 'months'], ['seat', 'seats'], ['lie', 'life']], text: 'We asked about our seats three months ago.', main: '', stress: {}, say: {},
    talk: 'Talk about the last few months', questions: ['What have you asked about this week?', 'Which months do you like best?', 'What has changed in your life?'] },
  { id: 'groups', name: 'Sounds in a group', about: 'plan or pan, bread or bed', level: 'A2–B1', title: 'Every sound that matters',
    pairs: [['pan', 'plan'], ['bed', 'bread'], ['soon', 'spoon'], ['pay', 'play']], text: 'The plan is to bring bread and a spoon.', main: '', stress: {}, say: {},
    talk: 'Plan a picnic with your partner', questions: ['Who will bring bread?', 'What else do you need?', 'What will you play there?'] },
  { id: 'main', name: 'The word that matters', about: 'Make one word stand out', level: 'B1', title: 'Two tickets, please',
    pairs: [], text: 'No, I said two tickets, not three.', main: 'two', stress: {}, say: {},
    talk: 'Put your partner right', questions: ['Your partner says something about you that isn’t true. Put it right.', 'Make the word that matters strong.'] },
  { id: 'stress', name: 'Stress in long words', about: 'Find the strong part', level: 'B1', title: 'Find the strong part',
    pairs: [], text: 'My favourite hobby is photography, but I study economics.', main: '', stress: { photography: 1, economics: 2 }, say: {},
    talk: 'Talk about what you study or do', questions: ['What did you study at school?', 'Do you like photography?', 'What information do you look for online?'] },
];

// Which starting practices come first, by the learners' first language. Only what is both hard for many speakers of that
// language and on the list above. A language we aren't sure about isn't here: then the usual order stays.
export const FIRST_LANGUAGES = {
  Arabic: ['start', 'groups'],
  Chinese: ['ends', 'vowels', 'groups'],
  Czech: ['start', 'stress'],
  Filipino: ['start', 'vowels', 'bv'],
  French: ['stress', 'vowels', 'start'],
  Greek: ['vowels', 'start'],
  Hindi: ['start'],
  Hungarian: ['start', 'stress'],
  Indonesian: ['vowels', 'ends', 'start'],
  Italian: ['vowels', 'start'],
  Japanese: ['bv', 'groups'],
  Korean: ['vowels', 'ends', 'bv'],
  Polish: ['vowels', 'start'],
  Portuguese: ['vowels', 'start'],
  Russian: ['vowels', 'start'],
  Spanish: ['vowels', 'start', 'bv', 'ends'],
  Thai: ['ends', 'groups', 'vowels'],
  Turkish: ['vowels', 'stress'],
  Ukrainian: ['vowels', 'start'],
  Vietnamese: ['ends', 'groups', 'vowels'],
};
export const SEVERAL = 'Several languages';
/** The areas in the order that suits a first language: its own first, then the rest as they are. */
export function areasFor(language) {
  const first = FIRST_LANGUAGES[language] ?? [];
  return [...first.map(id => AREAS.find(a => a.id === id)), ...AREAS.filter(a => !first.includes(a.id))];
}
export const cardsFor = language => areasFor(language).map(a => CARDS.find(c => c.id === a.id));

// Areas checked against real recordings and a teacher's ears (scripts/pronunciation-check.mjs), with the date and the
// result. Until an area is here, a suggestion about it always says “Not sure. Please listen.”, and it can't be sent
// before a teacher has kept it. Add one only when it is right in at least 9 of 10 cases and wrongly corrects fewer
// than 1 in 50: { bv: { on: '2027-02-01', recordings: 200, agrees: 0.94, wrong: 0.01 } }.
export const PROVEN_AREAS = {};

/** What learners get back: general feedback, feedback on certain areas, or a mark for the chosen words. */
export const kindOf = feedback => (['areas', 'mark'].includes(feedback?.kind) ? feedback.kind : 'general');

// Pairs that differ in a long and a short vowel, for the tip when a partner heard the other word: [short, long], and the long sound.
const BY_LENGTH = { iy: ['live leave', 'sit seat', 'fill feel', 'ship sheep', 'bit beat', 'hit heat', 'it eat', 'chip cheap', 'slip sleep', 'rich reach', 'lick leak', 'still steal', 'will wheel', 'bin bean', 'list least', 'pick peak', 'grin green', 'fit feet'], uw: ['full fool', 'pull pool', 'look luke'] };
export function lengthPair(a, b) {
  const x = plainWord(a), y = plainWord(b);
  for (const [sound, list] of Object.entries(BY_LENGTH)) for (const p of list) { const [short, long] = p.split(' '); if (x === short && y === long || x === long && y === short) return { short, long, sound }; }
  return null;
}

const line = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
export const plainWord = w => String(w ?? '').toLowerCase().replace(/[‘’]/g, '\'').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
export const wordsOf = text => String(text ?? '').split(/\s+/).map(w => ({ shown: w, word: plainWord(w) })).filter(w => w.word);

/** A practice as it was saved, made whole. */
export function cleanPractice(p) {
  const pairs = (Array.isArray(p?.pairs) ? p.pairs : []).map(x => (Array.isArray(x) ? x : [x?.a, x?.b])).map(x => [line(x[0], 40), line(x[1], 40)]).filter(x => x[0] || x[1]).slice(0, 12);
  const text = line(p?.text, 400), there = new Set(wordsOf(text).map(w => w.word)), main = plainWord(line(p?.main, 40));
  return {
    pairs, text, main: there.has(main) ? main : '',
    stress: Object.fromEntries(Object.entries(p?.stress ?? {}).filter(([w, n]) => there.has(w) && Number.isInteger(n) && n >= 0 && n < 8)),
    say: Object.fromEntries(Object.entries(p?.say ?? {}).filter(([w, h]) => pairs.flat().includes(w) && typeof h === 'string').map(([w, h]) => [w, line(h, 120)])),
    talk: line(p?.talk, 200), questions: (Array.isArray(p?.questions) ? p.questions : []).map(q => line(q, 200)).filter(Boolean).slice(0, 8),
    language: line(p?.language, 40), level: line(p?.level, 12),
  };
}
/** The word at the other side of a pair. Pairs are saved as objects in lessons, because lists can't hold lists there. */
export const partnerOf = (pairs, word) => { const w = plainWord(word), hit = pairs.find(p => p.some(x => plainWord(x) === w)); return hit ? hit.find(x => plainWord(x) !== w) ?? '' : ''; };
/** The words of the practice that are in what learners record: the ones underlined, and the ones a mark counts. */
export function chosenWords(p) {
  const want = new Set([...p.pairs.flat().map(plainWord), ...Object.keys(p.stress ?? {}), ...(p.main ? [p.main] : [])]);
  return [...new Set(wordsOf(p.text).map(w => w.word))].filter(w => want.has(w));
}
