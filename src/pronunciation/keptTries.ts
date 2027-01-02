import { drafts, flagDrafts, mayHaveDrafts, type KeptTake } from '../media/draftStore';
import type { SayAnswer } from './model';
import type { Correction, Mark } from '../lib/tasks';

// A learner's recordings of a sentence, until one of them is sent. They are kept on this device the way a voice note is
// (messages/voice/recorder.ts), for the person who made them, so a reload or a look at Home loses nothing. What is being
// said when the page closes is kept too, a moment behind.

export type Try = { id: string; n: number; secs: number };
const all = (...parts: string[]) => 'say:' + parts.join('/');
/** '' where nothing is kept: a teacher looking at the task. */
export const placeOfTries = (classId: string, itemId: string, taskId: string, nodeId: string) => (classId && taskId && nodeId ? all(classId, itemId, taskId, nodeId) : '');

/** False when this browser can't keep it: then it is only on this page. */
export const keepTry = (uid: string, where: string, t: Pick<KeptTake, 'id' | 'blob' | 'more' | 'round' | 'duration'>) =>
  drafts.keepTake({ uid, where, at: Date.now(), name: 'Pronunciation', ...t }).then(() => { flagDrafts(true); return true; }, () => false);
export const dropTry = (uid: string, where: string, id: string) => drafts.dropTake({ uid, where, id }).catch(() => {});
export const triesKept = (uid: string, where: string): Promise<KeptTake[]> => (uid && where && mayHaveDrafts() ? drafts.takes(uid, where).catch(() => []) : Promise.resolve([]));
/** One of them was sent: the others were only for this learner. */
export const dropTries = async (uid: string, where: string) => { for (const t of await triesKept(uid, where)) await dropTry(uid, where, t.id); };

/** The tasks of a lesson with a recording that was made here and not sent, and the sentence in each. */
export async function unsentTries(uid: string, classId: string, itemId: string): Promise<{ taskId: string; nodeId: string }[]> {
  if (!uid || !mayHaveDrafts()) return [];
  const from = all(classId, itemId, ''), places = await drafts.placesOfTakes(uid).catch(() => [] as string[]);
  return [...new Set(places)].filter((p) => p.startsWith(from)).map((p) => { const [taskId, nodeId] = p.slice(from.length).split('/'); return { taskId, nodeId }; });
}
/** Whether a new recording can go to the teacher: not while feedback on the last one asks for nothing. */
export const mayRecordAgain = (value: SayAnswer | undefined, mark: Mark | undefined, correction: Correction | undefined) => {
  const files = value?.files ?? [];
  return files.length > 0 && files.length < 20 && (correction?.status === 'open' || !(mark?.say ?? []).some((b) => b.file === files.at(-1)?.id));
};
