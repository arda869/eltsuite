// How well a phrase is known, in words, from how far it has come in the spacing (src/flash/evidence.ts: box 0 to 5).
// The app and the sheet say the same.
export const LEVELS = ['New', 'Learning', 'Known', 'Well known'];
/** 0 new, 1 learning, 2 known, 3 well known. */
export const levelOf = progress => (!progress?.seen ? 0 : progress.box >= 4 ? 3 : progress.box === 3 ? 2 : 1);

/** Saying is known only when it was said well into the microphone on two different days (`said` keeps the days). */
export const SAID_DAYS = 2;
export const sayLevel = progress => { const n = levelOf(progress); return n > 1 && (progress.said?.length ?? 0) < SAID_DAYS ? 1 : n; };
/** One word for both: the lower of the two, and at least learning once either was practised. */
export const bothLevel = (say, hear) => (say?.seen || hear?.seen ? Math.max(1, Math.min(sayLevel(say), levelOf(hear))) : 0);

/** What is known about following a reply is kept beside the phrases, under a name of its own. */
export const replyCard = (phrase, reply) => `${phrase}~${reply}`;

const DAY = 86400e3, GAP = [0, 1, 3, 7, 16, 35], dayOf = at => new Date(at).toISOString().slice(0, 10);
/**
 * Saying and hearing had one record at first. Hearing keeps it. Saying starts from what was really said, and never higher.
 * sayings: [{ at, good, spoken }], spoken when it was recorded and checked, and not only judged by the learner.
 */
export function sayingFrom(old, sayings, day = dayOf) {
  const all = [...sayings].sort((a, b) => a.at - b.at), last = all.at(-1), said = [...new Set(all.filter(s => s.good && s.spoken).map(s => day(s.at)))];
  if (!last) return undefined;
  const box = old?.seen ? Math.min(old.box ?? 0, !last.good ? 0 : said.length > SAID_DAYS ? 5 : said.length + 1) : 0;
  return { box, due: !old?.seen ? 0 : box === old.box ? old.due : last.at + GAP[box] * DAY, last: last.at, seen: old?.seen ? all.length : 0, right: all.filter(s => s.good).length, wrong: all.filter(s => !s.good).length, said: said.slice(-3) };
}
/** What the log says about saying, and what a phrase keeps of its last recordings, for a phrase the log doesn't reach. */
export const sayingsIn = events => events.flatMap(e => (e.did === 'said' && ['clear', 'some parts unclear'].includes(e.result) ? [{ at: e.at, good: e.result === 'clear', spoken: true }] : e.did === 'flashcard-say' && ['got it', 'again'].includes(e.result) ? [{ at: e.at, good: e.result === 'got it', spoken: false }] : []));
export const sayingsOf = phrase => (phrase?.tries ?? []).map(t => ({ at: t.at, good: !!t.clear, spoken: true }));

/** What can be done with a phrase, in the words of the practice log, in the app and in the sheet. */
export const DID = {
  opened: 'Opened the phrase', met: 'Met it: heard it and said it', listened: 'Listened', said: 'Said it', 'said-part': 'Said a part of it', 'flashcard-say': 'Flashcard: say it', 'flashcard-understand': 'Flashcard: understand it',
  'flashcard-read': 'Flashcard: read the characters', choice: 'Listened and chose the meaning', 'reply-heard': 'Followed a reply by ear', 'said-back': 'Said something back', match: 'Matching', number: 'Numbers by ear',
  'listened-slowly': 'Listened slowly', 'listened-back': 'Listened to my recording',
  // These two are about a visit, not about one phrase.
  visit: 'Opened the app', session: 'Finished a session',
};
export const didWords = event => DID[event?.did] ?? 'Practised';
