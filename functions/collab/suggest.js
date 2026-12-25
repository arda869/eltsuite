import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { getDatabase, ServerValue } from 'firebase-admin/database';
import { getFirestore } from 'firebase-admin/firestore';
import { suggestionKeeper } from './suggest-core.js';

const RTDB = 'https://lesson-lit-default-rtdb.asia-southeast1.firebasedatabase.app';

/** Where the documents are: the same places the page reads, and `ids`, whose number is whose (only written here). */
export function databaseStore(db, files, stamp = ServerValue.TIMESTAMP) {
  const read = async (path) => (await db.ref(path).get()).val();
  return {
    // Somebody who edits may send a suggestion too: their stored access can still be from before it was a grant of its own.
    may: async (key, uid) => {
      const [suggest, edit, peer] = await Promise.all(['suggest', 'edit', 'peerSuggest'].map((g) => read(`collabAccess/${key}/${g}/${uid}`)));
      return suggest === true || edit === true || (peer === true && (await read(`collab/${key}/flags/shared`)) === true);
    },
    rows: async (key, from) => { const all = db.ref(`collab/${key}/u`); return (await (from ? all.orderByKey().startAt(from) : all).get()).val(); },
    snap: (key) => read(`collab/${key}/snap`),
    owner: (key, id) => read(`collab/${key}/ids/${id}`),
    here: (key, id) => read(`collab/${key}/aw/${id}`),
    save: async (key, row, ids) => {
      const k = db.ref(`collab/${key}/u`).push().key;
      await db.ref().update({ [`collab/${key}/u/${k}`]: { ...row, at: stamp }, ...Object.fromEntries(ids.map((id) => [`collab/${key}/ids/${id}`, row.by])) });
      return k;
    },
    fold: async (key, whole, keys) => {
      const done = await db.ref(`collab/${key}/snap`).transaction((was) => ({ s: whole(was?.s), at: stamp, by: 'server' }));
      if (done.committed) await db.ref(`collab/${key}/u`).update(Object.fromEntries(keys.map((k) => [k, null])));
    },
    // A lesson's document (its own key, or a group's or a learner's copy of it) begins with the lesson's starting text, which
    // is kept with the class for this; a file with the size its owner's new documents have. Whoever is first claims it.
    begin: async (key, classId) => {
      // Only the class or file the document was made for (owner.js) says what it begins with.
      const kept = await read(`collabAccessIndex/${key.replace(/~.*$/, '')}`), mine = kept?.owner?.record ?? '';
      if (classId ? mine !== `classes/${classId}` && !kept?.links?.[classId] : !mine.startsWith('sharedDocs/')) return null;
      const lesson = classId ? await files.doc(`classes/${classId}/collabs/${key.replace(/~[glp][A-Za-z0-9_-]+$/, '')}`).get() : null;
      if (classId && !lesson.exists) return null;
      const file = classId ? null : await files.doc(mine).get();
      if (file?.get('start')) return null; // the whole of it is made on the owner's page
      const pt = Number((lesson ?? file)?.get('textSize')) || 0, words = lesson?.get('start'), content = typeof words === 'string' && words ? JSON.parse(words).content ?? [] : [];
      if (!pt && !content.length) return null;
      const there = await Promise.all(['u', 'snap'].map((part) => db.ref(`collab/${key}/${part}`).limitToFirst(1).get()));
      if (there.some((x) => x.exists())) return null;
      const claim = await db.ref(`collab/${key}/init`).transaction((was) => (was ? undefined : { at: Date.now() }));
      return claim.committed ? { content, pt } : null;
    },
  };
}

let keeper = null;
// What somebody who can only suggest wrote in a document. It says only whether it is saved.
export const saveSuggestions = onCall({ region: 'us-central1', maxInstances: 20, memory: '512MiB', timeoutSeconds: 60 }, async (req) => {
  const uid = req.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Sign in first.');
  keeper ??= suggestionKeeper(databaseStore(getDatabase(undefined, RTDB), getFirestore()), { log: (why) => console.info('saveSuggestions', why) });
  return { status: await keeper(uid, req.data) };
});
