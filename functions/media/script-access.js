import { randomUUID } from 'node:crypto';
import { getFirestore } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { onSchedule } from '../errors/schedule.js';
import { linesIn, partOf, partsIn, samePart } from './recording-part.js';
import { savedMediaMode } from './media-mode.js';
import { teachesNow } from '../learning/cover-rules.js';
import { sharedLesson } from '../learning/shared-lesson.js';

const id = value => typeof value === 'string' && /^[\w-]{1,150}$/.test(value);
const denied = () => new HttpsError('permission-denied', 'You don’t have access to this script here.');
export { savedMediaMode };

/** Has their teacher turned on “The script is always there” for this learner (classes/{c}/support)? */
export async function alwaysHasScript(cls, { uid, learnerId, itemId, item, taskId, task }) {
  if (!id(learnerId)) return false;
  // Not in a test, unless its teacher allows it there (`exam.scripts`): it may be a test of what they hear. It is there
  // again once this learner has handed it in and the results are out.
  const whole = item?.type === 'exam', exam = whole ? item.exam ?? {} : task?.exam;
  if (exam && exam.scripts !== true) {
    if (!(whole ? item.examReleased : task.examReleased)) return false;
    const run = await cls.collection('examRuns').doc(`${whole ? `i_${itemId}` : `t_${taskId}`}_${uid}`).get();
    if (!run.get('submittedMs') || run.get('held')) return false;
  }
  return (await cls.collection('support').doc(learnerId).get()).get('script') === true;
}

/** The grant for one placement of a recording: the same one each time. Its caller checks who asks. */
export async function qrGrant(db, { classId, itemId, taskId, mediaId }) {
  const key=[classId,itemId,taskId,mediaId].join('/');
  const grants=db.collection('mediaQrGrants');
  const old=await grants.where('key','==',key).limit(1).get();
  if(!old.empty)return old.docs[0].id;
  const ref=grants.doc();
  await ref.set({key,classId,itemId,taskId,mediaId,createdAt:new Date()});
  return ref.id;
}

export async function issueMediaQrGrantForTeacher(db, auth, input) {
  const {classId,itemId,taskId,mediaId}=input||{};
  if (![classId,itemId,taskId,mediaId].every(id)) throw new HttpsError('invalid-argument','Choose a recording in a task.');
  if(!auth?.uid||auth.token?.proxyBy)throw denied();
  const cls=db.doc(`classes/${classId}`),itemRef=cls.collection('items').doc(itemId),taskRef=itemRef.collection('tasks').doc(taskId);
  const [classSnap,itemSnap,taskSnap,accountSnap]=await Promise.all([cls.get(),itemRef.get(),taskRef.get(),db.doc(`accounts/${auth.uid}`).get()]);
  if(accountSnap.get('suspended')===true)throw denied();
  if(!classSnap.exists||!itemSnap.exists||!taskSnap.exists||classSnap.get('status')==='deleted')throw denied();
  if(!teachesNow(classSnap.data(),auth.uid))throw denied();
  const task=taskSnap.data(),content=task.restricted?(await taskRef.collection('private').doc('body').get()).get('content'):task.content;
  // A teacher may print before showing the task. The access callable checks
  // this placement's current visibility when a learner scans the QR code.
  if(task.kind==='section'||!savedMediaMode(content,mediaId))throw denied();
  return {grant:await qrGrant(db,{classId,itemId,taskId,mediaId})};
}

export async function accessMediaScript(db, auth, input, now = Date.now()) {
  const { classId, itemId, taskId, mediaId, action = 'read', session = '', grant = '', part = null } = input || {};
  const shared = typeof classId === 'string' && classId.startsWith('lesson:') ? classId.slice(7) : '';
  if (![shared || classId, itemId, taskId, mediaId].every(id) || !['read', 'start'].includes(action) || (session && !id(session)) || (grant && !id(grant)))
    throw new HttpsError('invalid-argument', 'Choose a recording in a task.');
  if (auth?.token?.proxyBy) throw denied();
  // A lesson file somebody shared: the same settings, for whoever it is shared with.
  if (shared) {
    const { ref, teacher } = await sharedLesson(db, auth, shared), task = await ref.collection('tasks').doc(taskId).get();
    const mode = task.exists && !(!teacher && (task.get('hidden') || task.get('locked'))) ? savedMediaMode(task.get('content'), mediaId) : null;
    if (!mode) throw denied();
    return !teacher && mode === 'none' ? { mode, script: [] } : giveScript(db, auth, { root: ref, content: task.get('content'), mode, teacher, input, now });
  }
  const cls = db.doc(`classes/${classId}`);
  const itemRef = cls.collection('items').doc(itemId);
  const taskRef = itemRef.collection('tasks').doc(taskId);
  const [classSnap, itemSnap, taskSnap, memberSnap, accountSnap] = await Promise.all([
    cls.get(), itemRef.get(), taskRef.get(), auth?.uid ? cls.collection('members').doc(auth.uid).get() : null,
    auth?.uid ? db.doc(`accounts/${auth.uid}`).get() : null,
  ]);
  if(accountSnap?.get('suspended')===true)throw denied();
  if (!classSnap.exists || !itemSnap.exists || !taskSnap.exists || classSnap.get('status') === 'deleted') throw denied();
  const teacher = teachesNow(classSnap.data(), auth?.uid);
  if (!teacher && !memberSnap?.exists) {
    if (!grant) throw denied();
    const qr = await db.doc(`mediaQrGrants/${grant}`).get();
    if (!qr.exists || qr.get('classId') !== classId || qr.get('itemId') !== itemId
        || qr.get('taskId') !== taskId || qr.get('mediaId') !== mediaId) throw denied();
  }
  const item = itemSnap.data(), task = taskSnap.data();
  if (!teacher && (item.hidden || item.locked || task.hidden || task.locked || task.kind === 'section'
      || task.restricted && (!memberSnap?.exists || !(task.allowed ?? []).includes(memberSnap.get('learnerId'))))) throw denied();
  if (!teacher && !memberSnap?.exists && task.restricted) throw denied();
  const content = task.restricted ? (await taskRef.collection('private').doc('body').get()).get('content') : task.content;
  let mode = savedMediaMode(content, mediaId);
  if (!mode) throw denied();
  if (!teacher && memberSnap?.exists && (mode === 'none' || mode === 'after') && await alwaysHasScript(cls, { uid: auth.uid, learnerId: memberSnap.get('learnerId'), itemId, item, taskId, task })) mode = 'button';
  if (!teacher && mode === 'none') return { mode, script: [] };
  return giveScript(db, auth, { root: cls, content, mode, teacher, input, now });
}

/** The words of a recording in a task, in the mode its teacher chose. `root`: the class or the shared lesson it is in. */
async function giveScript(db, auth, { root: cls, content, mode, teacher, input, now }) {
  const { classId, itemId, taskId, mediaId, action = 'read', session = '', part = null } = input;
  const privateRef = cls.collection('mediaScripts').doc(mediaId);
  const whole = (await privateRef.get()).get('script');
  // Only of the part this player has: one that is in the task, or all the parts there are.
  const parts = partsIn(content, mediaId), asked = partOf({ part }), mine = parts.filter(p => samePart(p, asked)), used = teacher ? [null] : mine.length ? mine.slice(0, 1) : parts;
  const script = Array.isArray(whole) ? linesIn(whole, used) : whole;
  if (!Array.isArray(script) || !script.length) return { mode, script: [] };
  if (teacher || mode !== 'after') return { mode, script };

  if (action === 'start') {
    const media = await cls.collection('media').doc(mediaId).get();
    if (!media.exists) throw denied();
    const seconds = used.some(p => !p) ? Number(media.get('duration')) : Math.max(...used.map(p => p.b - p.a));
    const waitMs = Number.isFinite(seconds) && seconds > 0 ? Math.min(4 * 3600e3, Math.max(1000, Math.ceil(seconds * 1000))) : 30000;
    const token = randomUUID();
    await db.doc(`mediaScriptSessions/${token}`).set({ classId, itemId, taskId, mediaId, uid: auth?.uid || '', notBefore: now + waitMs, expiresAt: new Date(now + Math.max(waitMs + 3600e3, 2 * 3600e3)) });
    return { mode, session: token, waitMs };
  }
  if (!session) return { mode, script: [], waitMs: 0 };
  const saved = await db.doc(`mediaScriptSessions/${session}`).get();
  const expiresAt = saved.get('expiresAt');
  const expiresMs = expiresAt?.toMillis?.() ?? expiresAt?.getTime?.() ?? 0;
  if (!saved.exists || saved.get('classId') !== classId || saved.get('itemId') !== itemId
      || saved.get('taskId') !== taskId || saved.get('mediaId') !== mediaId || saved.get('uid') !== (auth?.uid || '')
      || expiresMs <= now) throw denied();
  const waitMs = Math.max(0, Number(saved.get('notBefore')) - now);
  return waitMs ? { mode, script: [], waitMs } : { mode, script };
}

export const mediaScriptAccess = onCall({ region: 'us-central1', maxInstances: 10 }, req =>
  accessMediaScript(getFirestore(), req.auth, req.data));

export const issueMediaScriptQr = onCall({region:'us-central1',maxInstances:10},req=>
  issueMediaQrGrantForTeacher(getFirestore(),req.auth,req.data));

// Firestore does not delete an expiresAt field by itself. Keep this bounded and
// independent of the optional project TTL policy.
export const clearMediaScriptSessions = onSchedule('Tidying: script links', {schedule:'every 15 minutes',region:'us-central1',maxInstances:1},async()=>{
  const db=getFirestore();
  const expired=await db.collection('mediaScriptSessions').where('expiresAt','<=',new Date()).limit(400).get();
  if(expired.empty)return;
  const batch=db.batch();
  expired.docs.forEach(s=>batch.delete(s.ref));
  await batch.commit();
});
