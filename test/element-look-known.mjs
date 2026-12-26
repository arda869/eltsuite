// Elements that still change what they show when clicked in the lesson editor (test/element-look.mjs).
// The list may only shrink: an element put right must be taken out, and a new one fails the journey.
// Since the firm check (nothing moves, changes size or appears, to half a pixel; test/shape.mjs):
//  tt-plan     the field being typed in shows its edge (the box is the same size)
//  tt-observe  a click on one of its tick boxes, once it is chosen, ticks it
//  x diagram   the box holding the cursor shows the + that adds a branch to it
export const STILL_SWITCHES = ['tt-plan', 'tt-observe', 'x diagram'];
// The same in a Collab document (test/element-look-collab.mjs).
// A document shows an element as it prints, and the element itself once it is clicked into. Still to do there:
//  the words bar (bold, italic…) stands over a field as it is typed in: chart, map, reveal, linkcard, the tt- forms,
//    the choices (radio, multi, truefalse, notgiven), x diagram;
//  the choices' words are 1 to 2 px narrower in the element than as printed (and dropdown with them);
//  a second click opens the element in place of its printed look: bank, x timeline;
//  tt-observe and x diagram as in a lesson.
export const STILL_SWITCHES_COLLAB = ['radio', 'dropdown', 'multi', 'truefalse', 'notgiven', 'bank', 'reveal', 'linkcard',
  'tt-custom', 'tt-analysis', 'tt-plan', 'tt-observe', 'tt-loop', 'tt-rehearsal', 'tt-exam', 'tt-reflection', 'x timeline', 'x diagram'];
// Kinds a Collab document does not hold (its page has no such element).
export const NOT_IN_COLLAB = [
  'clock', 'upload', 'board', 'postits', 'drawboard', 'collab', 'flashdeck', 'speaking', 'pronunciation',
  'activity board', 'activity bingo', 'activity taboo', 'activity dominoes', 'activity memory', 'activity findSomeone', 'activity survey', 'activity cue', 'activity strips', 'activity ranking',
  'x subTask', 'x mediaBrief', 'x mention', 'x activityRef', 'x bankLink', 'x columnBreak', 'x pdfBlock',
];
// Registered element kinds (src/editor/elementKinds.ts) that no fixture makes in a lesson, so their small bar is not
// compared with their settings there. cite and refList belong to Collab documents (a lesson's page has no such element;
// the Collab journey makes them). mcq is an older kind of question that the editor turns into a choice as it opens.
export const BAR_NOT_CHECKED = ['cite', 'mcq', 'refList'];
