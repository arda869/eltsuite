// How well a phrase is known, in words, from how far it has come in the spacing (src/flash/evidence.ts: box 0 to 5).
// The app and the sheet say the same.
export const LEVELS = ['New', 'Learning', 'Known', 'Well known'];
/** 0 new, 1 learning, 2 known, 3 well known. */
export const levelOf = progress => (!progress?.seen ? 0 : progress.box >= 4 ? 3 : progress.box === 3 ? 2 : 1);

/** What can be done with a phrase, in the words of the practice log, in the app and in the sheet. */
export const DID = {
  opened: 'Opened the phrase', listened: 'Listened', said: 'Said it', 'flashcard-say': 'Flashcard: say it', 'flashcard-understand': 'Flashcard: understand it',
  'flashcard-read': 'Flashcard: read the characters', choice: 'Listened and chose the meaning', match: 'Matching',
  'listened-slowly': 'Listened slowly', 'listened-back': 'Listened to my recording',
  // These two are about a visit, not about one phrase.
  visit: 'Opened the app', session: 'Finished a session',
};
export const didWords = event => DID[event?.did] ?? 'Practised';
