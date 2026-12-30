import type { Store, Who } from '../store';
import { adminOf } from './admin';

// What the server does when a learner checks a task, plays or hands in. The server's own rules run here, over the desk's
// store. They are fetched only when a device first needs them. What would reach somebody, cost something or use a service
// outside is refused with a short sentence: AI, songs, recording, files, calls, emails.

export const NOT_HERE = 'This doesn’t work in the preview.';
const no = (message: string, code = 'failed-precondition') => Object.assign(new Error(message), { code });
type Data = Record<string, unknown>;
type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

// Asked for without anybody pressing anything: an empty answer, and nothing is said.
const QUIET: Record<string, unknown> = { wordsNotAllowed: { words: [] }, openClassChats: { chats: [] }, reportError: {}, aiWeek: null, recordResourceHubMetric: {}, recordResourceHubSearch: {}, signalUsage: {} };
// One after another for the whole desk, as the server does with one game.
let turn: Promise<unknown> = Promise.resolve();
const inTurn = <T>(run: () => Promise<T>): Promise<T> => { const mine = turn.then(run, run); turn = mine.catch(() => {}); return mine; };

export async function callServer(store: Store, who: Who, name: string, d: Data): Promise<unknown> {
  if (name in QUIET) return QUIET[name];
  const { db, rtdb } = adminOf(store), auth = { uid: who.uid, token: { email: who.email } } as Any, now = store.now();
  switch (name) {
    case 'assessTask': {
      if (!d.shared) return (await import('../../../functions/learning/assessment.js') as Any).assessTaskForLearner(db, auth, d, now);
      if (d.action === 'keep') return (await import('../../../functions/learning/shared-copy.js') as Any).keepForTeacher(db, rtdb, auth, d);
      return (await import('../../../functions/learning/assessment.js') as Any).assessCopyForLearner(db, rtdb, auth, d);
    }
    case 'manageExam': {
      const A = await import('../../../functions/learning/assessment.js') as Any;
      return (d.action === 'reopen' ? A.reopenExam : d.action === 'settle' ? A.settleExam : A.runExamForLearner)(db, auth, d, now);
    }
    case 'resubmitCorrection': return (await import('../../../functions/learning/assessment.js') as Any).resubmitCorrectionForLearner(db, auth, d, now);
    case 'checkSubTask': return (await import('../../../functions/learning/check-subtask.js') as Any).checkSubTaskForLearner(db, auth, d, now);
    case 'communicativeActivity': return inTurn(async () => (await import('../../../functions/communicative/service.js') as Any).runCommunicativeActivity(db, auth, d));
    case 'quizShow': return inTurn(async () => (await import('../../../functions/quiz/service.js') as Any).quizService(db, rtdb, auth, d));
    case 'claimLiveClass': {
      const c = await store.load(`classes/${d.classId}`);
      if (!who.teacher || !c) throw no('Only this class’s teachers can teach it.', 'permission-denied');
      store.treeWrite([[`classOwners/${d.classId}`, c.teacherId]]);
      return { owner: c.teacherId };
    }
    case 'openClassNotebook': {
      const role = who.teacher ? 'teacher' : 'learner';
      store.treeWrite([[`notebookAccess/${d.classId}/who/${who.uid}`, role]]);
      return { role };
    }
    // An investigation in a training task is only read, with the teacher's own rights. Everything else of it is refused.
    case 'appliedLinguistics': if (d.action === 'openEmbed') return (await import('../../linguistics/model')).api('openEmbed', { id: d.id }); break;
    case 'submitAnonymousSurvey': {
      const done = `classes/${d.classId}/surveyDone/${d.surveyId}_${who.uid}`;
      if (await store.load(done)) return { saved: true, alreadyDone: true };
      await store.commit([
        { k: 'set', p: `classes/${d.classId}/surveyResponses/${crypto.randomUUID()}`, d: { surveyId: d.surveyId, itemId: d.itemId, taskId: d.taskId, answers: d.answers, at: now } },
        { k: 'set', p: done, d: { surveyId: d.surveyId, uid: who.uid, learnerId: who.learnerId, at: now } },
      ]);
      return { saved: true, alreadyDone: false };
    }
  }
  throw no(NOT_HERE);
}

/** The end of a lesson: what was written together becomes each one's own answers (functions/learning/shared-copy.js). */
export async function lessonEnded(store: Store, classId: string, itemId: string) {
  const { db, rtdb } = adminOf(store);
  await (await import('../../../functions/learning/shared-copy.js') as Any).keepSharedAnswers(db, rtdb, classId, itemId);
}
