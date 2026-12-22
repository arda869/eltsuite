import type { Item } from './classes';
import { modeOfItem, MODE_ICON, MODE_LABEL, type LessonMode } from './lessonMode';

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

export type KindKey = LessonMode | 'self' | 'exam';
type Kinded = { type?: unknown; ltype?: unknown; mode?: unknown } | null | undefined;
export const kindOfItem = (x: Kinded): KindKey => {
  const type = x?.type ?? x?.ltype ?? 'lesson';
  return type === 'exam' ? 'exam' : isSelfPractice(type) ? 'self' : modeOfItem({ mode: x?.mode })!;
};
export const KIND_LABEL: Record<KindKey, string> = { ...MODE_LABEL, self: SELF_PRACTICE, exam: 'Exam' };
export const KIND_ICON: Record<KindKey, string> = { ...MODE_ICON, self: 'selfPractice', exam: 'timer' };
export const kindLabel = (x: Kinded) => KIND_LABEL[kindOfItem(x)];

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
