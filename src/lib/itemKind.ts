import type { Item } from './classes';
import { modeOfItem, MODE_ICON, MODE_LABEL, type LessonMode } from './lessonMode';
import { miniName } from '../minigames/model';

// A class holds lessons (of three types, lessonMode.ts) and self-practice: tasks or a flashcard set
// that learners do in their own time. Self-practice set before it had this name is stored as
// homework, practice or flashcards, and new self-practice as practice or flashcards. All are read
// as self-practice, and each keeps behaving as it did. Exams can't be made any more; the ones there
// already are keep their name, their timer, their hand-in and their locked answers.
export type ItemType = Item['type'];
export const SELF_PRACTICE = 'Self-practice';
export const isSelfPractice = (type: unknown) => type === 'homework' || type === 'practice' || type === 'flashcards';

// The type written for new self-practice made of tasks: open, at the learner's own pace, and they
// can try again. With or without a due date.
export const NEW_SELF_PRACTICE = 'practice' as const;

// What an app makes can also stand beside the lessons in a class, on its own: a set of flashcards (`flashcards`), one
// thing from AI Language Feedback, or a minigame. That is self-practice with one task in it, and `tool` says which it is, so dates,
// results, checking, copies, notices and the access rules are the ones self-practice has (src/tools/toLesson.ts).
export type FeedbackAlone = 'write' | 'talk' | 'say';
// Beside the lessons there can also be materials: things learners read, watch or open, with nothing to hand in. They are items
// of type `material`, never unfinished work and never marked. So is a quick question: it is answered with one press. So is a survey: its answers are in Surveys. A document learners write in, and a PDF each learner has a copy
// of, are self-practice like the rest, because something is handed in.
export type MaterialKind = 'doc' | 'pdf' | 'link' | 'media' | 'file' | 'folder' | 'note';
export type ToolAlone = FeedbackAlone | 'minigame' | 'ask' | 'survey' | MaterialKind;
const ALONE: Record<ToolAlone, string> = { write: 'Writing task', talk: 'AI conversation', say: 'Pronunciation practice', minigame: 'Minigame', ask: 'Quick question', survey: 'Survey', doc: 'Collab document', pdf: 'PDF', link: 'Web link', media: 'Recording or video', file: 'File', folder: 'Folder', note: 'Note' };
/** Which of these this item is, or null. */
export const toolOf = (x: Kinded): ToolAlone | null => {
  const type = x?.type ?? x?.ltype;
  return x?.givenPdf ? 'pdf' : (type === 'practice' || type === 'material') && typeof x?.tool === 'string' && Object.hasOwn(ALONE, x.tool) ? (x.tool as ToolAlone) : null;
};
/** Something to read, watch or open: nothing is handed in, so nothing counts it, checks it or gives it a date. */
export const isMaterial = (x: Kinded) => (x?.type ?? x?.ltype) === 'material';
/** Learners open it to do something. */
export const isWork = (x: Kinded) => !isMaterial(x);

export type KindKey = LessonMode | 'self' | 'exam' | 'flash' | ToolAlone;
/** The same, when it is one of AI Language Feedback's three: work the teacher checks. */
export const feedbackOf = (x: Kinded): FeedbackAlone | null => { const t = toolOf(x); return t === 'write' || t === 'talk' || t === 'say' ? t : null; };
export type Kinded = { type?: unknown; ltype?: unknown; mode?: unknown; tool?: unknown; game?: unknown; givenPdf?: unknown; video?: unknown } | null | undefined;
export const kindOfItem = (x: Kinded): KindKey => {
  const type = x?.type ?? x?.ltype ?? 'lesson';
  return type === 'exam' ? 'exam' : type === 'flashcards' ? 'flash' : isMaterial(x) ? toolOf(x) ?? 'file' : isSelfPractice(type) ? toolOf(x) ?? 'self' : modeOfItem({ mode: x?.mode })!;
};
export const KIND_LABEL: Record<KindKey, string> = { ...MODE_LABEL, self: SELF_PRACTICE, exam: 'Exam', flash: 'Flashcards', ...ALONE };
export const KIND_ICON: Record<KindKey, string> = { ...MODE_ICON, self: 'selfPractice', exam: 'timer', flash: 'cards', write: 'edit', talk: 'message', say: 'mic', minigame: 'minigames', ask: 'poll', survey: 'poll', doc: 'task', pdf: 'task', link: 'link', media: 'present', file: 'task', folder: 'folder', note: 'notebook' };
/** Made in an app and on its own in the class: it has no lesson type to change. */
export const isAlone = (x: Kinded) => kindOfItem(x) === 'flash' || !!toolOf(x);
/** The same in the middle of a sentence: “this writing task”. */
export const kindNoun = (x: Kinded) => (toolOf(x) === 'media' ? kindLine(x) : kindLabel(x)).replace(/^(?!Collab)[A-Z](?=[a-z])/, (c) => c.toLowerCase());
/** Opened as the thing itself, with no list of tasks beside it: for as long as it holds that one task. */
export const opensAlone = (x: Kinded, tasks: { kind?: string }[], loading = false) => !!toolOf(x) && (tasks.length === 1 ? tasks[0].kind !== 'section' : loading && !tasks.length);
export const kindLabel = (x: Kinded) => KIND_LABEL[kindOfItem(x)];
/** The small line under its name in a list: what it is, and for a minigame which game (“Word bridge”). */
export const kindLine = (x: Kinded) => (toolOf(x) === 'media' && typeof x?.video === 'boolean' ? (x.video ? 'Video' : 'Recording') : toolOf(x) === 'minigame' && typeof x?.game === 'string' ? miniName(x.game) : kindLabel(x));

// The three groups in reports and in a learner's list, by what is stored.
export type Group = 'lesson' | 'self' | 'exam';
export const GROUP_LABEL: Record<Group, string> = { lesson: 'Lessons', self: SELF_PRACTICE, exam: 'Exams' };
export const GROUP_ONE: Record<Group, string> = { lesson: 'Lesson', self: SELF_PRACTICE, exam: 'Exam' };
export const groupOf = (type: unknown): Group => (type === 'exam' ? 'exam' : isSelfPractice(type) ? 'self' : 'lesson');

// New exams can't be made, so a copy of one is self-practice and a copied task has no exam mode. The
// exam that was copied keeps both.
export function withoutExam<T extends Record<string, unknown>>(data: T): Omit<T, 'exam' | 'examReleased'> {
  const { exam: _exam, examReleased: _released, ...rest } = data;
  return rest;
}
// A copied task that was in exam mode starts hidden: without the exam its answers open on Check, so
// learners must not reach the copy before the teacher shows it. Any other task keeps what it had.
export function copyOfTask<T extends Record<string, unknown>>(task: T): Omit<T, 'exam' | 'examReleased'> {
  const rest = withoutExam(task);
  return task.exam ? { ...rest, hidden: true } : rest;
}
export const copyOfItem = <T extends Record<string, unknown>>(item: T) => ({ ...withoutExam(item), ...(item.type === 'exam' ? { type: NEW_SELF_PRACTICE } : {}) });
