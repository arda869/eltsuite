import { HttpsError } from 'firebase-functions/v2/https';
import { canPlan } from './contract.js';

// Where an import goes: a class, or a lesson file in My Files. Both keep the import itself in the same private place
// and check it the same way. They differ in who may use it and where the finished task and its pictures are kept.
// `of` names the place on the import's job, and `holds` says whether a job is this place's own.

export const classPlace = cls => ({
  of: { classId: cls.id },
  training: cls.get('kind') === 'training', kind: cls.get('kind') ?? 'language',
  holds: job => job.get('classId') === cls.id,
  /** Still a teacher of this class, read again inside the write. */
  open: async (tx, uid, profile, account) => canPlan(uid, profile, account, (await tx.get(cls.ref)).data()),
  items: cls.ref.collection('items'),
  media: cls.ref.collection('media'),
});

const ownLesson = (file, uid) => file.exists && file.get('kind') === 'lesson' && file.get('owner') === uid && !file.get('deletedAt');

/** A lesson file, for its owner alone, as in the other AI tools for files (file-task-tools.js). */
export async function filePlace(db, uid, fileId) {
  if (typeof fileId !== 'string' || !/^[\w-]{1,100}$/.test(fileId)) throw new HttpsError('invalid-argument', 'Open a lesson file first.');
  const ref = db.doc(`sharedDocs/${fileId}`);
  const [file, profile, account] = await Promise.all([ref.get(), db.doc(`users/${uid}`).get(), db.doc(`accounts/${uid}`).get()]);
  const teaches = (p, a) => canPlan(uid, p, a, { teacherId: uid });
  if (!ownLesson(file, uid) || !teaches(profile.data(), account.data())) throw new HttpsError('permission-denied', 'You need to own this lesson file to import a task into it.');
  return {
    of: { fileId }, file: ref, training: false, kind: 'language',
    holds: job => job.get('fileId') === fileId,
    open: async (tx, _uid, p, a) => teaches(p, a) && ownLesson(await tx.get(ref), uid),
    // A file's pictures are its owner's, as when they add one by hand.
    media: db.collection(`users/${uid}/media`),
  };
}
