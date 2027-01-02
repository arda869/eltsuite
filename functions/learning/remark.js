// A right answer put right after learners have checked: their saved scores are worked out again, with the marking Check
// uses. It starts from the saved answer key, so it doesn't wait for the teacher's page to stay open, and it runs once,
// after the changes have stopped. Only what marking wrote is written again. Learners' answers, the marks, comments and
// corrections teachers give, and when the work was handed in stay as they are.
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { agreedPairResponses } from './calendar-pair-answers.js';
import { firstAgain } from './first-try.js';
import { paperFor, readTask, resultOf, resultChange, scoreOf } from './assessment.js';

/** How long the key has to stay as it is first. The editor saves while a teacher types. */
export const SETTLED_MS = 8000;
const TOO_OLD_MS = 3600_000, AT_ONCE = 20;

/** What the teacher has of work that is open (versions.js, taken-in.js), marked again, or null when its score stays. */
function keptAgain(answer, mark) {
  const kept = answer.checked ? null : answer.handedIn;
  if (!kept) return null;
  const { score, total } = mark(kept.responses ?? {});
  return score === (kept.score ?? 0) && total === (kept.total ?? 0) ? null : { ...kept, score, total };
}
const points = r => `${r?.score ?? 0}/${r?.total ?? 0}`;

/** Marks one task again for everybody who has a score. `changed`: how many learners' scores are different now. */
export async function remarkTask(db, { classId, itemId, taskId }) {
  const root = db.doc(`classes/${classId}`), itemRef = root.collection('items').doc(itemId), taskRef = itemRef.collection('tasks').doc(taskId);
  const answers = root.collection('answers');
  const [item, task, there] = await Promise.all([itemRef.get(), taskRef.get(), answers.where('taskId', '==', taskId).get()]);
  if (!item.exists || !task.exists || task.get('kind') === 'section') return { changed: 0, exam: null };
  // One that is being done again has no score, but its first try has (first-try.js), and what the teacher has of it.
  const checked = there.docs.filter(d => d.get('checked') === true || d.get('first') || d.get('handedIn'));
  const whole = item.get('type') === 'exam', scope = whole ? `i_${itemId}` : task.get('exam') ? `t_${taskId}` : null;
  // An exam's scores are kept beside it (examMarks). They are on the learners' answers too once the results are released.
  const released = !!scope && !!(whole ? item : task).get('examReleased');
  const beside = scope ? (await root.collection('examMarks').where('scope', '==', scope).get()).docs.filter(d => d.get('tasks')?.[taskId]) : [];
  const own = scope && !released ? [] : checked.filter(d => d.get('itemId') === itemId);
  if (!own.length && !beside.length) return { changed: 0, exam: null };
  const paper = await readTask(root, taskRef, task.data()), changed = new Set();
  const people = [...new Set([...own, ...beside].map(d => d.get('learnerUid')))];
  const markOf = new Map(beside.map(d => [d.get('learnerUid'), d.ref])), answerOf = new Map(own.map(d => [d.get('learnerUid'), d]));
  const again = async uid => {
    const agreed = await agreedPairResponses(root, taskId, uid, paper.key), markRef = markOf.get(uid), mine = answerOf.get(uid);
    // Nothing to read again, and nothing to write, for a learner whose score stays: most of a large class.
    const firstOf = answer => firstAgain(answer.first, responses => resultOf(paperFor(paper, answer), responses, agreed));
    const keptOf = answer => keptAgain(answer, responses => resultOf(paperFor(paper, answer), responses, agreed));
    if (!markRef && !firstOf(mine.data()) && !keptOf(mine.data()) && !(mine.get('checked') && resultChange(mine.data(), scoreOf(paperFor(paper, mine.data()), mine.data(), agreed, false)))) return;
    const ref = answers.doc(`${taskId}_${uid}`);
    const different = await db.runTransaction(async tx => {
      const snap = await tx.get(ref), marks = markRef ? await tx.get(markRef) : null;
      const now = snap.exists && snap.get('itemId') === itemId ? snap.data() : null;
      const kept = marks?.get('tasks')?.[taskId], result = scoreOf(paperFor(paper, kept ?? now), now, agreed, !!scope);
      let other = false;
      if (kept && resultChange(kept, result, false)) {
        tx.update(markRef, { [`tasks.${taskId}`]: result });
        other ||= points(kept) !== points(result);
      }
      if (mine && now) {
        const fields = now.checked ? resultChange(now, result) : null, first = scope ? null : firstOf(now), held = scope ? null : keptOf(now);
        if (fields || first || held) { tx.update(ref, { ...fields, ...(first ? { first } : {}), ...(held ? { handedIn: held } : {}) }); other ||= !!first || !!held || points(now) !== points(result); }
      }
      return other;
    });
    if (different) changed.add(uid);
  };
  for (let n = 0; n < people.length; n += AT_ONCE) await Promise.all(people.slice(n, n + AT_ONCE).map(again));
  return { changed: changed.size, exam: scope ? (released ? 'released' : 'private') : null };
}

/** For the teacher who changed it (src/lib/remarked.ts): what is different, where only the class's teachers can read it. */
export async function noteRemarked(db, { classId, itemId, taskId }, { changed, exam }) {
  if (!changed) return;
  await db.doc(`classes/${classId}/items/${itemId}/private/remarked`).set({ tasks: { [taskId]: { changed, exam, at: FieldValue.serverTimestamp() } } }, { merge: true });
}

const pause = ms => new Promise(done => setTimeout(done, ms));
export async function keyChanged(db, event, wait = pause) {
  const after = event.data?.after;
  if (!after?.exists || Date.now() - Date.parse(event.time ?? '') > TOO_OLD_MS) return;
  const { classId, itemId, taskId } = event.params, at = { classId, itemId, taskId }, root = db.doc(`classes/${classId}`);
  // Nearly always the lesson is still being written, and nobody has answered it: one read, and no waiting.
  if (!(await root.collection('answers').where('taskId', '==', taskId).limit(1).get()).size) {
    const item = await root.collection('items').doc(itemId).get();
    if (item.get('type') !== 'exam' && !(await after.ref.parent.parent.get()).get('exam')) return;
  }
  await wait(SETTLED_MS);
  const now = await after.ref.get();
  if (!now.exists || !now.updateTime.isEqual(after.updateTime)) return; // changed again since: that change has a turn of its own
  await noteRemarked(db, at, await remarkTask(db, at));
}

export const answerKeyChanged = onDocumentWritten({
  document: 'classes/{classId}/items/{itemId}/tasks/{taskId}/private/key', region: 'us-central1', maxInstances: 5, timeoutSeconds: 180, retry: true,
}, event => keyChanged(getFirestore(), event));
