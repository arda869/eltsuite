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
/** Pressing Accept this answer (or its Undo) is one change, not a teacher typing, so it is marked sooner. */
export const ASKED_MS = 1000;
const LEFT_MS = 60_000;
const placesOf = (db, { classId, itemId, taskId }) => { const item = db.doc(`classes/${classId}/items/${itemId}`); return { item, key: item.collection('tasks').doc(taskId).collection('private').doc('key') }; };
// The same words whatever order its fields are read in.
const inOrder = v => (Array.isArray(v) ? v.map(inOrder) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, inOrder(v[k])])) : v);
const sameKey = (a, b) => JSON.stringify(inOrder(a ?? null)) === JSON.stringify(inOrder(b ?? null));

/** Says on the lesson that the scores are old ones until they are worked out again (src/lib/markingAgain.ts). A page that
 *  changed the key may have said so in the same write. Gives back how long the key has to stay as it is, or null when it
 *  has changed again already: that change has a turn of its own. */
export function markingStarts(db, at, key) {
  const places = placesOf(db, at);
  return db.runTransaction(async tx => {
    const [now, item] = [await tx.get(places.key), await tx.get(places.item)];
    if (!now.exists || !item.exists || !sameKey(now.data(), key)) return null;
    const said = item.get('remarking')?.[at.taskId];
    if (!said || !(Date.now() - (said.at?.toMillis?.() ?? 0) < LEFT_MS)) tx.update(places.item, { [`remarking.${at.taskId}`]: { at: FieldValue.serverTimestamp() } });
    return said?.asked ? ASKED_MS : SETTLED_MS;
  });
}

/** Marks with the key as it is now, and says it is done only while that is still the key: one that changes in the
 *  meantime is marked with too, whichever of the two turns ends last. */
export async function markAgain(db, at) {
  const places = placesOf(db, at);
  for (let n = 0; n < 5; n++) {
    const used = await places.key.get();
    if (used.exists) await noteRemarked(db, at, await remarkTask(db, at));
    const done = await db.runTransaction(async tx => {
      const [now, item] = [await tx.get(places.key), await tx.get(places.item)];
      if (now.exists !== used.exists || !sameKey(now.data(), used.data())) return false;
      if (item.exists && item.get('remarking')?.[at.taskId]) tx.update(places.item, { [`remarking.${at.taskId}`]: FieldValue.delete() });
      return true;
    });
    if (done) return;
  }
  throw Error('The answer key kept changing'); // tried again later (retry)
}

/** Nearly always the lesson is still being written, and nobody has answered it: one read, and no waiting. */
export async function anyWork(db, { classId, itemId, taskId }) {
  const root = db.doc(`classes/${classId}`), item = root.collection('items').doc(itemId);
  if ((await root.collection('answers').where('taskId', '==', taskId).limit(1).get()).size) return true;
  return (await item.get()).get('type') === 'exam' || !!(await item.collection('tasks').doc(taskId).get()).get('exam');
}

export async function keyChanged(db, event, wait = pause) {
  const after = event.data?.after;
  if (!after?.exists || Date.now() - Date.parse(event.time ?? '') > TOO_OLD_MS) return;
  const { classId, itemId, taskId } = event.params, at = { classId, itemId, taskId };
  if (!(await anyWork(db, at))) return;
  const ms = await markingStarts(db, at, after.data());
  if (ms === null) return;
  await wait(ms);
  const now = await after.ref.get();
  if (now.exists && !now.updateTime.isEqual(after.updateTime)) return; // changed again since: that change has a turn of its own
  await markAgain(db, at);
}

export const answerKeyChanged = onDocumentWritten({
  document: 'classes/{classId}/items/{itemId}/tasks/{taskId}/private/key', region: 'us-central1', maxInstances: 5, timeoutSeconds: 180, retry: true,
}, event => keyChanged(getFirestore(), event));
