import type { AnswerKey } from './questions';
import { deleteField, doc, serverTimestamp, setDoc, writeBatch, type Timestamp } from 'firebase/firestore';
import { db } from './firebase';
import { serverNow } from './serverTime';
import { clearSignals } from './session';
import { keptBefore } from './lastTime';
import type { Had } from './sessions';
import type { PdfPlace } from './pdfPlace';

// Where the teacher is in a lesson. One document per class.
export type LiveState = {
  teaching: boolean;
  itemId: string;
  taskId: string;
  teacherName: string;
  teacherUid?: string; // which teacher is presenting (co-teachers)
  sync?: boolean; showMarker?: boolean; // learners follow the teacher's task
  follow?: boolean; // what the teacher last chose with Follow me in this class, kept for its next lesson (startsFollowing)
  revealed?: Record<string, number>; // taskId -> how many answers are revealed (-1 = all)
  revealedQs?: Record<string, string[]>; // taskId -> single questions the teacher revealed
  timer?: { endsAt: number; total: number; up?: boolean; startedAt?: number } | null; // countdown (or count-up stopwatch) everyone sees
  taskTimer?: { id: string; startedAt: number | null; banked: number } | null; // the whole-class timer inside the task, as the teacher runs it (communicative/classTimer.ts)
  picked?: { name: string; learnerId: string; at: number } | null; // random learner picker
  turns?: string[] | null; // who has come up in this round of Pick, the latest last (lib/turns.ts)
  spotlight?: { taskId: string; qid: string; text: string; at: number; activity?: {config: import('../communicative/model').ActivityConfig; state: import('../communicative/state').ActivityState; selfId: string; classId: string} } | null; // one answer shown to the class, name hidden
  teams?: { itemId: string; list: { id: string; name: string }[] } | null; // the teams last played with in this lesson, for the next game (communicative/playTeams.ts); the server writes them
  groupSetId?: string | null; // the group set in use (breakout rooms)
  syncRoom?: string | null; // when set, "Sync" moves only this room with the teacher
  roomTask?: Record<string, string> | null; // room -> task the room is synced to
  poll?: { id: string; q: import('./survey').SurveyQ; anonymous: boolean; open: boolean; at: number } | null; // a quick live poll
  quiz?: boolean | null; // a team quiz is running (details in the Realtime Database)
  liveQuiz?: { runId: string; code: string; title: string; itemId: string; taskId: string; at: number } | null; // a game is being played live (set by the game service)
  games?: Record<string, { runId: string; code: string; title: string; mode: 'live' | 'self'; itemId: string; taskId: string; blockId: string | null; at: number } | null>; // games running in the class, by game block (or task)
  pdf?: PdfPlace | null; // where the teacher is in the task's PDF, while learners follow (lib/pdfPlace.ts)
  board?: { open: boolean; page: string } | null; // the lesson board, and the page the teacher is on
  notebook?: { page: string } | null; // the teacher is in the class notebook, on this page
  video?: boolean | null; // the teacher is in the class video room: learners are asked to join
  videoRooms?: Record<string, { url: string; name: string }> | null; // the earlier call screen only (lib/roomsSwitch): its group rooms, by group
  groupsOn?: { at: number; taskId: string } | null; // learners are working in groups on this task; who is where is in groupRooms
  mics?: 'off' | 'on' | null; // learners' microphones start off while the teacher explains
  chat?: 'all' | 'teachers' | 'off' | null; // an online lesson: who can write in the class chat beside it (messages/classChat)
  show?: 'teacher' | 'task' | null; // what learners look at: the teacher's video large, or the task
  compare?: Compare | null; // two groups' answers, side by side for the class
  stay?: boolean | null; // chosen from inside the class's call: the call goes on when the lesson ends
  opened?: Opened | null; // the lesson was hidden or locked before it was taught, so it can be closed again when it ends
  before?: { itemId: string; taskId: string; teacherUid: string; teacherName: string; startedAt: Timestamp | null; updatedAt: Timestamp | null } | null; // the last lesson really taught before this one (lib/lastTime.ts)
  startedAt?: Timestamp;
  updatedAt?: Timestamp;
};

/** Where Join goes: the task the teacher is on, whichever one the learner had open last. */
export const joinTo = (live: Pick<LiveState, 'itemId' | 'taskId'>) => `/learn/${live.itemId}${live.taskId ? `?task=${encodeURIComponent(live.taskId)}` : ''}`;

/** What kept learners out of a lesson before it was taught. */
export type Opened = { hidden?: true; locked?: true };
/** What has to open before this lesson is taught: only the lesson itself. Its tasks, and who each one is for, stay as the
 *  teacher left them, and a hidden or locked topic lets in the lesson being taught (topicLetsIn in firestore.rules). */
export const toOpen = (item: { hidden?: boolean; locked?: boolean } | null | undefined): Opened | null =>
  item?.hidden || item?.locked ? { ...(item.hidden ? { hidden: true } : {}), ...(item.locked ? { locked: true } : {}) } : null;

// Two answers the class compares. A name is written here only once the teacher shows it.
export type Compare = { taskId: string; title: string; answers: { group: string; text: string; who: { sheet: number | null; name: string | null }[] }[]; at: number };

// Whether learners join with their microphones off: as the teacher chose, or off in a class of more than three.
export const micsStartOff = (live: LiveState | null | undefined, learners = 0) => (live?.mics ?? (learners > 3 ? 'off' : 'on')) === 'off';

export const liveRef = (classId: string) => doc(db, 'classes', classId, 'live', 'state');

// What the last lesson left on the class's screens. Starting to teach clears it, so no answers it showed, poll or
// clock come back. The answers to a poll are kept with the class's surveys.
const LEFT_OVER = ['revealed', 'revealedQs', 'timer', 'picked', 'turns', 'spotlight', 'poll', 'teams', 'syncRoom', 'roomTask', 'chat', 'pdf'] as const;

export async function setLive(classId: string, patch: Partial<LiveState>) {
  const starts = patch.teaching === true && !!patch.itemId;
  // A hand up, or “I’m stuck”, was for that lesson: it goes when the lesson ends, and before the next one starts.
  if (starts || patch.teaching === false) void clearSignals(classId);
  const now = { ...(starts ? Object.fromEntries(LEFT_OVER.map((k) => [k, deleteField()])) : {}), ...patch, ...(starts ? { startedAt: serverTimestamp() } : {}), updatedAt: serverTimestamp() };
  // A lesson learners can't open yet is opened in the same write, so nobody joins one that is still closed.
  if (starts && patch.opened) {
    const batch = writeBatch(db);
    batch.update(doc(db, 'classes', classId, 'items', patch.itemId!), Object.fromEntries(Object.keys(patch.opened).map((k) => [k, false])));
    batch.set(liveRef(classId), now, { merge: true });
    await batch.commit();
  } else await setDoc(liveRef(classId), now, { merge: true });
}

// A lesson counts as live only while the teacher's teaching screen is open: it checks in every
// minute, and a lesson with no check-in for 10 minutes (screen closed, laptop asleep) has ended.
export const LIVE_BEAT = 60 * 1000;
export function isLive(s: LiveState | null | undefined) {
  if (!s?.teaching) return false;
  const now = serverNow(), t = s.updatedAt?.toMillis?.() ?? now;
  return now - t < 10 * 60 * 1000;
}

/** The lesson last taught live in a class, once it is over. */
export const taughtIn = (s: LiveState | null | undefined) => (s && !isLive(s) ? keptBefore(s)?.itemId : undefined);
/** The lesson a class has had, and when it ended: its time isn't next or now any more, also when it ended early (comingUp). */
export function hadIn(s: LiveState | null | undefined): Had | undefined {
  const last = s && !isLive(s) ? keptBefore(s) : null, ended = last?.updatedAt?.toMillis?.();
  return last && ended ? { itemId: last.itemId, ended } : undefined;
}
export const hadInEach = (live: Record<string, LiveState | null>) => Object.fromEntries(Object.entries(live).map(([id, s]) => [id, hadIn(s)]));
/** The same for each class. */
export const taughtInEach = (live: Record<string, LiveState | null>) => Object.fromEntries(Object.entries(live).map(([id, s]) => [id, taughtIn(s)]));
/** Follow me is on when a lesson starts, unless the teacher turned it off in this class last time. */
export const startsFollowing = (s: LiveState | null | undefined) => s?.follow !== false;
export const isSynced = (s: LiveState | null | undefined, itemId: string) => isLive(s) && s!.itemId === itemId && !!s!.sync;
export const revealedCount = (s: LiveState | null | undefined, itemId: string, taskId: string) =>
  isLive(s) && s!.itemId === itemId ? s!.revealed?.[taskId] ?? 0 : 0;

/** The questions with an answer to show. The teacher's “one at a time” counts these, so every press shows one. */
export const revealable = (key: AnswerKey, qs: { id: string }[]) => qs.map((q) => q.id).filter((id) => key[id] && !key[id].ungraded && key[id].kind !== 'writing');

// The part of the answer key the teacher has revealed: the first n questions, or all (-1).
export function revealedSubset(key: AnswerKey, qs: { id: string }[], n: number, extra: string[] = []): AnswerKey {
  const all = revealable(key, qs);
  const ids = [...(n < 0 ? all : all.slice(0, n)), ...extra.filter((id) => all.includes(id))];
  return Object.fromEntries(ids.filter((id) => key[id]).map((id) => [id, key[id]]));
}

export const revealedSingles = (s: LiveState | null | undefined, itemId: string, taskId: string) => (isLive(s) && s!.itemId === itemId ? s!.revealedQs?.[taskId] ?? [] : []);
