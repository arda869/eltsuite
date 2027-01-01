import type { Row } from './plain';
import type { Who } from './store';

// What a learner's device may read: the same as firestore.rules lets a learner of the class read, so a device never shows
// what a learner would not get. The teacher's device sees all the desk has, and the desk has only what the teacher may
// read. A place that isn't named here is closed to a learner.

export type Look = { who: Who; row: (path: string) => Row | null; load: (path: string) => Promise<Row | null>; now: number };
const ms = (v: unknown) => Number((v as { __ts?: number } | null)?.__ts ?? 0);

async function openItem(l: Look, c: string, itemId: unknown): Promise<boolean> {
  if (typeof itemId !== 'string' || !itemId) return false;
  const item = await l.load(`${c}/items/${itemId}`);
  if (!item || item.hidden || item.locked) return false;
  const topicId = item.topicId;
  if (typeof topicId !== 'string' || !topicId) return true;
  const topic = await l.load(`${c}/topics/${topicId}`);
  if (!topic || (topic.hidden !== true && topic.locked !== true)) return true;
  const live = l.row(`${c}/live/state`); // taught now, or in the last three hours
  return live?.itemId === itemId && ms(live.updatedAt) > l.now - 3 * 3600_000;
}
const lets = (task: Row, who: Who) => !task.restricted || (Array.isArray(task.allowed) && task.allowed.includes(who.learnerId));

async function mayHaveKey(l: Look, c: string, itemId: string, taskId: string, task: Row): Promise<boolean> {
  const { uid } = l.who;
  if (task.givenPdf) return false;
  const [answer, item] = await Promise.all([l.load(`${c}/answers/${taskId}_${uid}`), l.load(`${c}/items/${itemId}`)]);
  const exam = item?.type === 'exam', plain = !task.exam && !exam;
  if (answer?.checked === true && plain) return true;
  const given = async (scope: string) => { const run = await l.load(`${c}/examRuns/${scope}_${uid}`); return !!run && run.submittedMs != null && run.held !== true; };
  if (task.examReleased === true && (await given('t_' + taskId))) return true;
  if (exam && item?.examReleased === true && (await given('i_' + itemId))) return true;
  const live = l.row(`${c}/live/state`) as { revealed?: Record<string, number>; revealedQs?: Record<string, string[]> } | null;
  if (live?.revealed?.[taskId] || live?.revealedQs?.[taskId]?.length) return true;
  const printing = l.row(c)?.printing as { learners?: boolean; key?: boolean } | undefined;
  return !!printing?.learners && !!printing.key && plain;
}

// Everybody in the class, for anything under these.
const CLASS = new Set(['groupSets', 'surveyResults', 'ttnotes', 'nbFiles', 'nbMedia', 'collabs', 'media', 'avatars', 'boards', 'picks', 'live', 'presence', 'speakingActivities']);
// Only what is the learner's own, by one of its fields.
const OWN = new Set(['answers', 'gameAttempts', 'surveyResponses', 'surveyDone', 'deckProgress', 'privateNotes', 'myNotes', 'portfolio', 'attendance', 'mistakes', 'examRuns', 'plays', 'caught', 'levelChoices', 'files']);
const CLOSED = new Set(['learners', 'secrets', 'examMarks', 'extraTime', 'mediaScripts', 'activities', 'feedbackChecks', 'learningEvidence', 'learningReports', 'activityMedia', 'deletedItems', 'deletedTasks', 'registers']);
const SHARED = /^(admin|publicSettings|faces|photos|classCodes|phonemeAudio|sfxAudio|teacherSfx|teacherSounds|quizMusic|voicePreviews|videoAssets|quizRuns|quizCodes)\//;

export async function mayList(l: Look, place: string): Promise<boolean> {
  if (l.who.teacher) return true;
  const [root, id, kind, itemId, sub, ...more] = place.split('/');
  if (root !== 'classes') return true; // a search of a learner's own things; each row is looked at
  if (kind === 'items' && sub) return sub === 'tasks' && !more.length && openItem(l, `classes/${id}`, itemId);
  return !CLOSED.has(kind);
}

export async function mayRead(l: Look, path: string, row: Row | null): Promise<boolean> {
  const { who } = l;
  if (who.teacher) return true;
  const p = path.split('/'), [root, classId, kind, id, sub, subId, deep, deepId] = p, c = `classes/${classId}`;
  if (root === 'users') return classId === who.uid;
  if (root !== 'classes') {
    const top = p.length > 2 ? await l.load(`${root}/${classId}`) : row;
    // A file's comments are for the people who can comment in it, and its notes and plan for teachers.
    if (root === 'sharedDocs' && top && ['taskNotes', 'deletedTasks', 'private'].includes(kind)) return false;
    if (root === 'sharedDocs' && top && kind === 'comments') return top.owner === who.uid || ['edit', 'comment', 'suggest'].includes((top.members as Record<string, { role?: string }> | undefined)?.[who.uid]?.role ?? '');
    return SHARED.test(path) || !top || [top.owner, top.uid, top.to].includes(who.uid) || JSON.stringify(top.memberIds ?? '').includes(who.uid);
  }
  if (!kind) return true;
  const own = !row || [row.learnerUid, row.uid, row.owner].includes(who.uid);
  if (kind === 'items') {
    if (!sub) return row?.hidden === false;
    if (sub !== 'tasks') return false;
    const task = deep ? await l.load(p.slice(0, 6).join('/')) : row;
    if (!task || task.hidden !== false || task.locked !== false || !(await openItem(l, c, id))) return false;
    if (!deep) return true;
    if (deep !== 'private' || !lets(task, who)) return false;
    return deepId === 'body' ? !!task.restricted : deepId === 'key' && mayHaveKey(l, c, id, subId, task);
  }
  if (kind === 'topics') return row?.hidden === false;
  if (kind === 'members' || kind === 'ready') return id === who.uid;
  if (kind === 'groupRooms') return id === who.learnerId;
  if (kind === 'extraTime') return id.endsWith('_' + who.learnerId);
  if (kind === 'penGiven') return id.endsWith('_' + who.uid);
  if (kind === 'activities') {
    if (sub !== 'views' || subId !== who.uid) return false;
    const run = await l.load(`${c}/activities/${id}`);
    if (!run) return true; // nothing there yet: they are told as soon as there is
    const [item, task] = await Promise.all([l.load(`${c}/items/${run.itemId}`), l.load(`${c}/items/${run.itemId}/tasks/${run.taskId}`)]);
    return !!task && item?.type !== 'exam' && !task.exam && task.hidden === false && task.locked === false && lets(task, who) && openItem(l, c, run.itemId);
  }
  if (kind === 'comparisons') return sub === 'views' && subId === who.uid;
  if (kind === 'notebook') return row?.status === 'published' ? !row.hidden : row?.addedBy === who.uid;
  if (kind === 'nbSections' || kind === 'nbPages') return row?.shown === true;
  if (kind === 'annotations') return !row || row.visibility === 'class' || own;
  if (kind === 'notices') return !row || row.to === who.learnerId;
  if (kind === 'feedback') return !row || row.fromUid === who.uid || row.to === who.learnerId;
  if (kind === 'recaps') return !row || (row.uid === who.uid && row.status === 'shared');
  if (kind === 'announcements') return Number(row?.sendAt ?? 0) <= l.now;
  if (kind === 'threads') return !row || row.by === who.uid || (row.approved === true && row.hidden === false);
  return CLASS.has(kind) || (OWN.has(kind) && own);
}
