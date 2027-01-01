// A lesson taught in a call is shown inside the call, in a frame of its own: the same lesson page people get with a lesson
// code. The frame is signed in as its own seat in that lesson, kept apart, so whoever is in the call stays signed in as themselves.
// Nothing is imported here: lib/firebase.ts asks it whose page this is before anyone signs in.

export const FRAME = 'call-lesson';
export const SEAT = 'll.callSeat';
/** A hand that was up in the call as the lesson came on: it goes up in the lesson, where the teacher sees the answers. */
export const HAND = 'll.callHand';
/** This page is the lesson inside a call. */
export const inCallLesson = (() => {
  try { return typeof window !== 'undefined' && window.name === FRAME && window.parent !== window && window.parent.location.origin === window.location.origin; } catch { return false; }
})();
