import { onDocumentUpdated } from 'firebase-functions/v2/firestore';
import { FieldPath, getFirestore } from 'firebase-admin/firestore';

// A teacher's name is kept beside them in many places, so a list of people doesn't read a profile for each one: with their
// colleagues, organisation, classes, chats, files, shared folders and shares. When they change it in Settings, it changes in all
// of them. What they already wrote (messages, comments) keeps the name it was sent with, as Settings says.
const MOST = 400;
/** Every place that has an older name: [ref, where in it]. */
export async function namePlaces(db, uid, name) {
  const at = (d, ...path) => { const was = d.get(new FieldPath(...path)); return typeof was === 'string' && was !== name ? [[d.ref, path]] : []; };
  const all = (q) => q.get().then((s) => s.docs), mine = (c, field) => all(db.collection(c).where(field, '==', uid)), has = (c, field) => all(db.collection(c).where(field, 'array-contains', uid));
  const [colleagues, orgs, classes, chats, files, given, folders, inFolders, shares] = await Promise.all([
    all(db.collection(`users/${uid}/colleagues`)), all(db.collection('orgs').where(new FieldPath('teachers', uid, 'name'), '>', '')), has('classes', 'teacherIds'), has('chats', 'members'),
    mine('sharedDocs', 'owner'), has('sharedDocs', 'memberIds'), mine('sharedFolders', 'owner'), has('sharedFolders', 'memberIds'), mine('shares', 'owner')]);
  // They are in each colleague's own list. A colleague who took them out of it isn't given them back.
  const theirs = colleagues.length ? await db.getAll(...colleagues.map((d) => db.doc(`users/${d.id}/colleagues/${uid}`))) : [];
  const own = await mine('classes', 'teacherId');
  return [
    ...theirs.filter((d) => d.exists).flatMap((d) => at(d, 'name')),
    ...orgs.flatMap((d) => at(d, 'teachers', uid, 'name')),
    ...own.flatMap((d) => at(d, 'teacherName')), ...classes.flatMap((d) => at(d, 'coTeachers', uid, 'name')),
    ...chats.flatMap((d) => at(d, 'names', uid)),
    ...files.flatMap((d) => at(d, 'ownerName')), ...given.flatMap((d) => at(d, 'members', uid, 'name')),
    // An organisation's folder carries the organisation's name.
    ...folders.filter((d) => !d.get('org')).flatMap((d) => at(d, 'ownerName')), ...inFolders.flatMap((d) => at(d, 'members', uid, 'name')),
    ...shares.flatMap((d) => at(d, 'ownerName')),
  ];
}
export async function nameFollows(db, uid, before, after) {
  const name = String(after?.displayName ?? '').trim();
  if (after?.role !== 'teacher' || !name || String(before?.displayName ?? '').trim() === name) return 0;
  // A newer name may have come since: that change brings its own.
  if (String((await db.doc(`users/${uid}`).get()).get('displayName') ?? '').trim() !== name) return 0;
  const places = await namePlaces(db, uid, name);
  for (let i = 0; i < places.length; i += MOST) {
    const some = places.slice(i, i + MOST), batch = db.batch();
    for (const [ref, path] of some) batch.update(ref, new FieldPath(...path), name);
    // One that was deleted a moment ago stops the rest of its batch: then each goes on its own.
    await batch.commit().catch(() => Promise.all(some.map(([ref, path]) => ref.update(new FieldPath(...path), name).catch((e) => { if (e?.code !== 5) throw e; }))));
  }
  return places.length;
}
export const teacherNameChanged = onDocumentUpdated({ document: 'users/{uid}', region: 'us-central1', maxInstances: 5, timeoutSeconds: 300, retry: true },
  (event) => nameFollows(getFirestore(), event.params.uid, event.data?.before.data(), event.data?.after.data()));
