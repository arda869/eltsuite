// Elements that still change what they show when clicked in the lesson editor (test/element-look.mjs).
// The list may only shrink: an element put right must be taken out, and a new one fails the journey.
export const STILL_SWITCHES = [
  'lettergap', // the chosen gap shows its answer in place of its letter lines
  'dropdown', // the chosen choice letters its options (a, b, c)
  'drawcard', 'wheel', 'boxes', // Random pick: its cards are typed in the element, so its form opens in place
  'speaking', // Speaking practice opens its own set-up in place, with no small bar
  'ipa', // the sound chart opens under the chosen transcription
  'stress', // the chosen word shows its syllable dots
  'tt-observe', // the first thing in an observation form is one of its own tick boxes: the click ticks it
  'activity strips', // the chosen strip shows its words
];
// The same in a Collab document (test/element-look-collab.mjs).
export const STILL_SWITCHES_COLLAB = [
  'lettergap', 'dropdown', 'ipa', 'stress', 'tt-observe', // as above
  'bank', // the word box leaves its printed look for its editor, with a hint
  'subst', // the substitution table leaves its printed look for its editor
];
// Kinds a Collab document does not hold (its page has no such element).
export const NOT_IN_COLLAB = [
  'clock', 'upload', 'board', 'postits', 'drawboard', 'collab', 'flashdeck', 'speaking',
  'activity board', 'activity bingo', 'activity taboo', 'activity dominoes', 'activity memory', 'activity findSomeone', 'activity survey', 'activity cue', 'activity strips', 'activity ranking',
];
// Registered element kinds (src/editor/elementKinds.ts) that no fixture of element-look.mjs makes, so their small
// bar is not compared with their settings there.
export const BAR_NOT_CHECKED = ['activityRef', 'bankLink', 'cite', 'columnBreak', 'diagram', 'icon', 'inlineMedia', 'investigation', 'mcq', 'media', 'mediaBrief', 'mention', 'pdfBlock', 'plink', 'refList', 'subTask', 'sym', 'timeline'];
