// Every lesson is taught online or face-to-face, never both at once.
// Online: taught with ELT Suite (teach live, learners join), so no Print to PDF and no offline HTML.
// Face-to-face: printed or offline, so no As a learner view.
// A lesson file keeps its mode (sharedDocs/{id}.mode); a class lesson keeps its own (items/{id}.mode),
// which starts as the file's when it is copied in and can be changed for that class.
// Lessons made before modes have none stored. They are online (Arda, 15 December): nothing is
// written to them until the teacher switches, so their content and settings stay exactly as they were.
// Switching is like paged and pageless in Google Docs: one control, and what the other mode uses
// (paper settings, versions, notes) is kept, only hidden, so switching back loses nothing.
export type LessonMode = 'online' | 'f2f';

export const DEFAULT_MODE: LessonMode = 'online';
export const MODES: LessonMode[] = ['online', 'f2f'];
export const MODE_LABEL: Record<LessonMode, string> = { online: 'Online', f2f: 'Face-to-face' };
// What each mode is for, in a few words: tooltips and the switch.
export const MODE_ABOUT: Record<LessonMode, string> = { online: 'Taught with ELT Suite: teach live and try it as a learner', f2f: 'Taught in the room: print it, make a PDF or take it offline' };
// The lesson's icon in every list and in search: a screen for online, the classroom board for face-to-face.
export const MODE_ICON: Record<LessonMode, string> = { online: 'lessonOnline', f2f: 'lessonF2f' };

const isMode = (m: unknown): m is LessonMode => m === 'online' || m === 'f2f';

// The mode written on the lesson, if any (old lessons have none).
export const storedModeOf = (...from: ({ mode?: unknown } | null | undefined)[]): LessonMode | undefined => {
  for (const x of from) if (isMode(x?.mode)) return x.mode;
  return undefined;
};

// The lesson's mode: the one written on it, or online for lessons made before modes.
export const lessonModeOf = (...from: ({ mode?: unknown } | null | undefined)[]): LessonMode => storedModeOf(...from) ?? DEFAULT_MODE;
export const modeOrDefault = (m?: unknown): LessonMode => (isMode(m) ? m : DEFAULT_MODE);
export const otherMode = (m?: LessonMode): LessonMode => (modeOrDefault(m) === 'online' ? 'f2f' : 'online');

// Modes are for lessons. Homework, exams, practice and flashcards have none (null): they keep every
// option, as before. A lesson file says what it becomes in a class in `ltype`.
export const modeOfItem = (x: { type?: unknown; ltype?: unknown; mode?: unknown } | null | undefined): LessonMode | null => {
  const type = x?.type ?? x?.ltype ?? 'lesson';
  return type === 'lesson' ? lessonModeOf(x) : null;
};

// What each mode allows. Something that is not a lesson (null) allows both.
export const canPrint = (m: LessonMode | null) => m === null || m === 'f2f';
export const canTryAsLearner = (m: LessonMode | null) => m === null || m === 'online';

// What the teacher is told after switching, with Undo beside it.
export const switchedMessage = (to: LessonMode) =>
  to === 'f2f' ? 'This lesson is face-to-face now. You can print it. Nothing in it has changed.' : 'This lesson is online now. You can try it as a learner. Nothing in it has changed.';
