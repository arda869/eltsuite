// Elements that still change what they show when clicked in the lesson editor (test/element-look.mjs).
// The list may only shrink: an element put right must be taken out, and a new one fails the journey.
export const STILL_SWITCHES = [];
// The same in a Collab document (test/element-look-collab.mjs).
export const STILL_SWITCHES_COLLAB = [];
// Kinds a Collab document does not hold (its page has no such element).
export const NOT_IN_COLLAB = [
  'clock', 'upload', 'board', 'postits', 'drawboard', 'collab', 'flashdeck', 'speaking',
  'activity board', 'activity bingo', 'activity taboo', 'activity dominoes', 'activity memory', 'activity findSomeone', 'activity survey', 'activity cue', 'activity strips', 'activity ranking',
  'x subTask', 'x mediaBrief', 'x mention', 'x activityRef', 'x bankLink', 'x columnBreak', 'x pdfBlock',
];
// Registered element kinds (src/editor/elementKinds.ts) that no fixture makes in a lesson, so their small bar is not
// compared with their settings there. cite and refList belong to Collab documents (a lesson's page has no such element;
// the Collab journey makes them). mcq is an older kind of question that the editor turns into a choice as it opens.
export const BAR_NOT_CHECKED = ['cite', 'mcq', 'refList'];
