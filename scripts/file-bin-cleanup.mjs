// Shared by scheduled storage accounting and tests. Metadata remains until all payloads are gone.
import { placesOf } from '../functions/media/places.js';
import { purgeDeletedLessons } from '../functions/learning/lesson-bin.js';
import { purgeDeletedTasks } from '../functions/learning/task-bin.js';
import { clearSurvey } from '../functions/surveys/clear.js';
import { mayDelete, noteTracks } from './recording-tracks.mjs';
import { ownsWords } from '../functions/collab/owner.js';
import { UNDO_MS } from '../functions/collab/deleted-core.js';
export const BIN_RETENTION_MS = 30 * 864e5;
export const dueForPurge = (data, now = Date.now()) => Number.isFinite(data.deletedAt) && data.deletedAt > 0 && (data.deletedAt <= now - BIN_RETENTION_MS || (Number.isFinite(data.purgeRequestedAt) && data.purgeRequestedAt > 0));
export async function purgeFileBin(db, rtdb, now = Date.now()) {
  let removed = 0;
  const claim = (ref) => db.runTransaction(async (tx) => {
    const s = await tx.get(ref);
    if (!s.exists || !dueForPurge(s.data(), now)) return null;
    tx.update(ref, { purgingAt: now });
    return s.data();
  });
  const purge = async (row, uid = '') => {
    const data = await claim(row.ref);
    if (!data) return;
    try {
      if (uid) {
        // The teacher writes the list of places, so only their own files and the classes they teach count.
        for (const [space, id] of placesOf(data)) {
          if (!(await mayDelete(db, space, uid))) continue;
          const head = space.startsWith('user:') ? db.collection('users').doc(space.slice(5)).collection('media').doc(id) : db.collection('classes').doc(space).collection('media').doc(id);
          const m = await head.get();
          // Its separate tracks are written down first: once it is gone nothing says which they were.
          await noteTracks(db, uid, space, id, m.data(), data, now);
          const parts = Number(m.data()?.parts) || 0, first = Number(m.data()?.first) || 0;
          for (let k = 0; k < parts; k++) await head.parent.doc(`${id}_p${first + k}`).delete();
          await head.delete();
        }
      } else if (data.docKey) {
        // The words go with the file they were made for, never with another record that names them.
        const key = data.docKey.replace(/[.#$[\]]/g, '_');
        if (await ownsWords(db, rtdb, key, { id: row.id, owner: data.owner, createTime: row.createTime })) await rtdb.ref('collab/' + key).remove();
      }
      // A survey's answers, totals and rounds go with its questions.
      if (!uid && data.kind === 'survey') await clearSurvey(db, row.id);
      await db.recursiveDelete(row.ref);
      removed++;
    } catch (e) {
      // Keep the tombstone and payload metadata so the next scheduled run can retry.
      console.error(`Recycle bin cleanup failed for ${row.ref.path}: ${e.message}`);
      throw e;
    }
  };
  const failures = [];
  const attempt = async (row, uid = '') => { try { await purge(row, uid); } catch (e) { failures.push(e); } };
  const docs = await db.collection('sharedDocs').where('deletedAt', '>', 0).get();
  for (const row of docs.docs) if (dueForPurge(row.data(), now)) await attempt(row);
  for (const user of (await db.collection('users').select().get()).docs) {
    const items = await user.ref.collection('archive').where('deletedAt', '>', 0).get();
    for (const row of items.docs) if (dueForPurge(row.data(), now)) await attempt(row, user.id);
  }
  for (const c of (await db.collection('classes').select('status').get()).docs) if (c.data().status !== 'session') removed += await purgeNotebookBin(c.ref, rtdb, now, claim, failures);
  removed += await purgeDeletedLessons(db, now, failures);
  removed += await purgeDeletedTasks(db, now, failures);
  if (failures.length) throw new Error(`Recycle bin cleanup left ${failures.length} files for retry: ${failures[0].message}`);
  return removed;
}

/** A class notebook's deleted pages (classes/{c}/nbPages), with their pictures, files, earlier versions and what was written on them. */
async function purgeNotebookBin(ref, rtdb, now, claim, failures) {
  const due = async (name) => (await ref.collection(name).where('deletedAt', '>', 0).get()).docs.filter((d) => dueForPurge(d.data(), now));
  let removed = 0;
  // Earlier versions of its pages (src/notebook/historyCore.ts) are kept as long as a page in the bin.
  try {
    for (const c of ['nbVersionData', 'nbVersions']) for (const d of (await ref.collection(c).where('at', '<=', now - BIN_RETENTION_MS).select().get()).docs) await d.ref.delete();
  } catch (e) { console.error(`Notebook versions cleanup failed for ${ref.path}: ${e.message}`); failures.push(e); }
  for (const page of await due('nbPages')) {
    try {
      if (!(await claim(page.ref))) continue;
      for (const c of ['nbMedia', 'nbFiles', 'nbVersionData', 'nbVersions']) for (const d of (await ref.collection(c).where('page', '==', page.id).select().get()).docs) await d.ref.delete();
      for (const node of [`notebookPages/${ref.id}/${page.id}`, `notebookPoint/${ref.id}/${page.id}`, `notebookFlags/${ref.id}/p/${page.id}`]) await rtdb.ref(node).remove();
      await page.ref.delete();
      removed++;
    } catch (e) { console.error(`Notebook bin cleanup failed for ${page.ref.path}: ${e.message}`); failures.push(e); }
  }
  for (const section of await due('nbSections')) {
    try {
      // Its last page goes first: one that failed above, or is still kept, keeps its section.
      if (!(await ref.collection('nbPages').where('sid', '==', section.id).limit(1).get()).empty || !(await claim(section.ref))) continue;
      await rtdb.ref(`notebookFlags/${ref.id}/s/${section.id}`).remove();
      await section.ref.delete();
    } catch (e) { console.error(`Notebook bin cleanup failed for ${section.ref.path}: ${e.message}`); failures.push(e); }
  }
  return removed;
}

/** Comments somebody deleted, kept only while their Undo works (functions/collab/deleted-core.js). */
export async function purgeDeletedComments(db, now = Date.now()) {
  const old = (await db.collection('deletedComments').where('at', '<=', now - UNDO_MS).select().get()).docs;
  for (const d of old) await d.ref.delete();
  return old.length;
}
