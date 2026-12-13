// Every lesson is taught online or face-to-face, never both at once.
// Online: taught with ELT Suite (teach live, learners join), so no Print to PDF and no offline HTML.
// Face-to-face: printed or offline, so no As a learner view.
// A lesson file keeps its mode (sharedDocs/{id}.mode); a class lesson keeps its own (items/{id}.mode),
// which starts as the file's when it is copied in and can be changed for that class.
// Lessons made before modes have none: they keep every option until the teacher chooses.
export type LessonMode = 'online' | 'f2f';

export const MODE_LABEL: Record<LessonMode, string> = { online: 'Online', f2f: 'Face-to-face' };

export const lessonModeOf = (...from: ({ mode?: unknown } | null | undefined)[]): LessonMode | undefined => {
  for (const x of from) if (x?.mode === 'online' || x?.mode === 'f2f') return x.mode;
  return undefined;
};

// What each mode allows. No mode: everything, as before.
export const canPrint = (m?: LessonMode) => m !== 'online';
export const canTryAsLearner = (m?: LessonMode) => m !== 'f2f';
