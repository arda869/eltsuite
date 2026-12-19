// Screen or Paper for the lesson open in the editor. The bar has no switch for it: the lesson's own
// settings decide (online lessons are on screen, face-to-face ones on paper) and call this.
export type LessonView = 'screen' | 'paper';
export const LESSON_VIEW_EVENT = 'elt:lesson-view';
export const setLessonView = (view: LessonView) => {
  // Kept on this device, so a lesson opened next starts the same way.
  try { localStorage.setItem('ll.sheetView', view === 'paper' ? '1' : ''); } catch { /* fine */ }
  window.dispatchEvent(new CustomEvent<LessonView>(LESSON_VIEW_EVENT, { detail: view }));
};
// What the editor shows now (the editor keeps it on this device, as before).
export const lessonView = (): LessonView => {
  try { return localStorage.getItem('ll.sheetView') === '1' ? 'paper' : 'screen'; } catch { return 'screen'; }
};
