// Feedback that AI wrote waits here until a teacher of the class has checked it: classes/{id}/feedbackChecks/{id}. Only
// they can read it (firestore.rules), and what they send is what the learner's own record gets. Writing, conversations and
// pronunciation all use it.

/** Keeps a draft for the teacher, and tells them when it is the first one waiting for this task.
 *  `check`: { kind: 'talk' | 'write' | 'say', taskKey, title, uid, name, itemId, draft, mistakes, … } */
export async function holdForTeacher(db, classId, id, check, now = Date.now()) {
  const root = db.doc(`classes/${classId}`), checks = root.collection('feedbackChecks'), ref = checks.doc(id);
  const others = await checks.where('taskKey', '==', check.taskKey).get();
  const first = !others.docs.some(d => d.id !== id && d.get('state') === 'waiting');
  const batch = db.batch();
  batch.set(ref, { mistakes: [], itemId: '', ...check, state: 'waiting', opened: false, edit: null, at: now });
  // A draft of writing or pronunciation is asked for by the teacher in person: they don't need telling.
  if (first && check.kind === 'talk') batch.set(root.collection('notices').doc(`check_${id}`), { to: 'teacher', fromUid: check.uid, fromName: check.name, what: '', text: check.title, itemId: 'check', taskId: check.taskKey, link: check.link ?? '', at: new Date(now) });
  return batch;
}
/** Everything of one learner's that waits or was sent, when their account goes. */
export async function clearChecks(db, classId, uid) {
  const all = await db.collection(`classes/${classId}/feedbackChecks`).where('uid', '==', uid).get();
  for (const d of all.docs) await d.ref.delete();
}
