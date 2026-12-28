// Sounds and videos that open from a printed QR code, without signing in: whose they are, and when that ends.
// It ends when the teacher puts the recording in the bin (and opens again if they take it out), when it is
// deleted, and when the teacher deletes their account.
import { getFirestore } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { id, placesOf, teachesIn } from './places.js';

/** The account is deleted, or being deleted. */
export async function accountGone(db, uid) {
  if (!uid) return true;
  const a = await db.doc(`accounts/${uid}`).get();
  return a.get('deletionRequested') === true || a.get('deleted') === true;
}

/** The teacher and their organisation, as the foot of the worksheet names them. */
export async function creditOf(db, uid) {
  const [user, account] = await Promise.all([db.doc(`users/${uid}`).get(), db.doc(`accounts/${uid}`).get()]);
  const text = v => (typeof v === 'string' ? v.trim().slice(0, 120) : '');
  const orgId = account.get('org');
  const org = id(orgId) ? (await db.doc(`orgs/${orgId}`).get()).get('name') : '';
  return { name: text(user.get('displayName')) || text(account.get('name')), org: text(org) };
}

/** A code for one recording (a Collab document's or a PDF's): is it still there, and whose is it. */
export async function openMediaPage(db, input) {
  const { classId, mediaId } = input || {};
  const gone = () => new HttpsError('not-found', 'We couldn’t find this sound or video. It may have been deleted.');
  if (!id(classId) || !id(mediaId)) throw gone();
  const cls = db.doc(`classes/${classId}`);
  const [classSnap, media] = await Promise.all([cls.get(), cls.collection('media').doc(mediaId).get()]);
  if (!classSnap.exists || classSnap.get('status') === 'deleted' || !media.exists || media.get('public') !== true) throw gone();
  const owner = classSnap.get('teacherId');
  if (await accountGone(db, owner)) throw gone();
  return { credit: await creditOf(db, owner) };
}

/** Close a recording to people without an account, in every class it is in, or open it again. Learners of the
 *  class still have it in their lessons. Only what this closed is opened again. */
export async function setOpen(db, uid, row, open) {
  for (const [space, mediaId] of placesOf(row)) {
    if (space.startsWith('user:')) continue; // never opened without signing in
    const cls = db.doc(`classes/${space}`);
    if (!teachesIn((await cls.get()).data(), uid)) continue;
    const head = cls.collection('media').doc(mediaId), m = await head.get();
    if (!m.exists || (open ? m.get('closedInBin') !== true : m.get('public') !== true)) continue;
    const parts = Math.min(400, Math.max(0, Number(m.get('parts')) || 0));
    const first = Number(m.get('first')) || 0; // a replaced recording’s pieces don’t start at 0
    for (let from = 0; from < parts; from += 200) {
      const refs = Array.from({ length: Math.min(200, parts - from) }, (_, k) => cls.collection('media').doc(`${mediaId}_p${first + from + k}`));
      const found = await db.getAll(...refs, { fieldMask: ['part'] });
      const batch = db.batch();
      found.filter(s => s.exists).forEach(s => batch.update(s.ref, { public: open }));
      await batch.commit();
    }
    await head.update({ public: open, closedInBin: !open });
  }
}

/** The teacher is leaving: what they put in other teachers' classes stays there for those learners, and closes
 *  to everyone else. */
export async function closeAllOf(db, uid) {
  for (const row of (await db.collection(`users/${uid}/archive`).get()).docs) await setOpen(db, uid, row.data(), false);
}

const binned = row => !row || Number(row.deletedAt) > 0;
export async function archiveChanged(db, uid, before, after) {
  if (binned(before) === binned(after)) return;
  // The account's own deletion does this itself, before its files go.
  await setOpen(db, uid, after ?? before, !binned(after));
}

export const mediaPage = onCall({ region: 'us-central1', maxInstances: 10 }, req => openMediaPage(getFirestore(), req.data));
export const recordingBinned = onDocumentWritten({ document: 'users/{uid}/archive/{itemId}', region: 'us-central1', maxInstances: 5, retry: true }, event =>
  archiveChanged(getFirestore(), event.params.uid, event.data?.before?.data(), event.data?.after?.data()));
