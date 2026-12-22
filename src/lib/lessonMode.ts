// Every lesson is one of three types, stored as its mode.
//   online  – everyone joins from their own place, by video. Lessons with no mode are online.
//   devices – face-to-face, everyone in the room with a phone, tablet or laptop.
//   f2f     – face-to-face with printouts: everyone in the room, with paper. (The stored value is
//             older than the name, so it stays 'f2f'.)
// A lesson file keeps its mode (sharedDocs/{id}.mode); a class lesson keeps its own (items/{id}.mode),
// which starts as the file's when it is copied in and can be changed for that class.
// Nothing is written to a lesson until the teacher changes its type, and changing it writes only the
// mode: tasks, paper settings, versions, notes and answers stay, so changing back loses nothing.
export type LessonMode = 'online' | 'devices' | 'f2f';

export const DEFAULT_MODE: LessonMode = 'online';
export const MODES: LessonMode[] = ['online', 'devices', 'f2f'];
export const MODE_LABEL: Record<LessonMode, string> = { online: 'Online lesson', devices: 'Face-to-face, with devices', f2f: 'Face-to-face, with printouts' };
// What each type is for, in a few words: tooltips and the choices when adding a lesson.
export const MODE_ABOUT: Record<LessonMode, string> = {
  online: 'Everyone joins from their own place, by video',
  devices: 'Everyone is in the room, with a phone, tablet or laptop',
  f2f: 'Everyone is in the room, with paper',
};
// The lesson's icon in every list and in search (UiIcon).
export const MODE_ICON: Record<LessonMode, string> = { online: 'lessonOnline', devices: 'lessonDevices', f2f: 'lessonF2f' };

const isMode = (m: unknown): m is LessonMode => m === 'online' || m === 'devices' || m === 'f2f';

// The mode written on the lesson, if any (old lessons have none).
export const storedModeOf = (...from: ({ mode?: unknown } | null | undefined)[]): LessonMode | undefined => {
  for (const x of from) if (isMode(x?.mode)) return x.mode;
  return undefined;
};

// The lesson's mode: the one written on it, or online for lessons made before modes.
export const lessonModeOf = (...from: ({ mode?: unknown } | null | undefined)[]): LessonMode => storedModeOf(...from) ?? DEFAULT_MODE;
export const modeOrDefault = (m?: unknown): LessonMode => (isMode(m) ? m : DEFAULT_MODE);

// Types are for lessons. Self-practice and exams have none (null). A lesson file says what it
// becomes in a class in `ltype`.
export const modeOfItem = (x: { type?: unknown; ltype?: unknown; mode?: unknown } | null | undefined): LessonMode | null => {
  const type = x?.type ?? x?.ltype ?? 'lesson';
  return type === 'lesson' ? lessonModeOf(x) : null;
};

// What each type can do, in one table. Screens ask the functions under it and never decide for
// themselves. `own` is self-practice and exams: they keep every option but video, which is only
// for teaching online.
type Can = {
  plan: 'screen' | 'paper'; // the view the teacher plans in
  tryAsLearner: boolean;
  print: boolean; // Print, cut-out cards, the answer key and offline HTML
  pdf: boolean; // a PDF to send or save
  teachLive: boolean; // Teach live, and leading the class to a task
  track: boolean; // answers and progress as they work
  interact: boolean; // polls, raised hands, reactions
  video: boolean; // the class's video room, group rooms and call controls: online lessons only
  playOnScreen: boolean; // communicative activities on screen (otherwise printed boards and cards)
  checks: boolean; // automatic checking and its settings (otherwise the answer key)
  reports: boolean; // the lesson recap and results
  learnersOpen: boolean; // learners open the tasks (otherwise they only see the name and date)
};
const CAN: Record<LessonMode | 'own', Can> = {
  online: { plan: 'screen', tryAsLearner: true, print: false, pdf: true, teachLive: true, track: true, interact: true, video: true, playOnScreen: true, checks: true, reports: true, learnersOpen: true },
  devices: { plan: 'screen', tryAsLearner: true, print: true, pdf: true, teachLive: true, track: true, interact: true, video: false, playOnScreen: true, checks: true, reports: true, learnersOpen: true },
  f2f: { plan: 'paper', tryAsLearner: false, print: true, pdf: true, teachLive: false, track: false, interact: false, video: false, playOnScreen: false, checks: false, reports: false, learnersOpen: false },
  own: { plan: 'screen', tryAsLearner: true, print: true, pdf: true, teachLive: true, track: true, interact: true, video: false, playOnScreen: true, checks: true, reports: true, learnersOpen: true },
};
type M = LessonMode | null; // null: not a lesson (self-practice, an exam)
const can = (m: M) => CAN[m ?? 'own'];
export const plansOnPaper = (m: M) => can(m).plan === 'paper';
export const canTryAsLearner = (m: M) => can(m).tryAsLearner;
export const canPrint = (m: M) => can(m).print;
export const canSendPdf = (m: M) => can(m).pdf;
export const canTeachLive = (m: M) => can(m).teachLive;
export const canTrack = (m: M) => can(m).track;
export const canInteract = (m: M) => can(m).interact;
export const hasVideoRoom = (m: M) => can(m).video;
export const playsOnScreen = (m: M) => can(m).playOnScreen;
export const checksAnswers = (m: M) => can(m).checks;
export const hasReports = (m: M) => can(m).reports;
export const learnersOpenIt = (m: M) => can(m).learnersOpen;

// What the teacher is told after changing the type, with Undo beside it.
export const switchedMessage = (to: LessonMode) =>
  to === 'f2f' ? 'This is a face-to-face lesson with printouts now. You can print it as a worksheet.'
    : to === 'devices' ? 'This is a face-to-face lesson with devices now. You can teach it live or print it.'
      : 'This is an online lesson now. You can teach it live.';
