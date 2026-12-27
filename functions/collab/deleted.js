import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { getDatabase } from 'firebase-admin/database';
import { getFirestore } from 'firebase-admin/firestore';
import { isGenerationAdmin } from '../ai/allowance.js';
import { deletedComments } from './deleted-core.js';

const RTDB = 'https://lesson-lit-default-rtdb.asia-southeast1.firebasedatabase.app';

/** Where comments are, and `deletedComments`, which no page can read or write (firestore.rules). */
export function commentStore(db, live) {
  const bin = db.collection('deletedComments'), val = async (path) => (await live.ref(path).get()).val();
  return {
    read: async (path) => { const s = await db.doc(path).get(); return s.exists ? s.data() : null; },
    live: val,
    take: (col, id, answers, about) => db.runTransaction(async (tx) => {
      const ref = db.collection(col).doc(id), [s, more] = await Promise.all([tx.get(ref), answers ? tx.get(db.collection(col).where('parent', '==', id)) : null]);
      if (!s.exists) return { status: 'gone' };
      const kept = bin.doc();
      tx.set(kept, { ...about, was: s.data(), answers: (more?.docs ?? []).map((d) => ({ id: d.id, was: d.data() })) });
      for (const r of [ref, ...(more?.docs ?? []).map((d) => d.ref)]) tx.delete(r);
      return { status: 'ok', kept: kept.id };
    }),
    put: (kept, col, parent) => db.runTransaction(async (tx) => {
      const k = await tx.get(bin.doc(kept));
      if (!k.exists) return { status: 'gone' };
      const { id, was, answers } = k.data(), to = db.collection(col).doc(id);
      const [there, above] = await Promise.all([tx.get(to), parent ? tx.get(db.collection(col).doc(parent)) : null]);
      if (there.exists || (above && !above.exists)) return { status: 'gone' };
      tx.create(to, was);
      for (const a of answers ?? []) tx.create(db.collection(col).doc(a.id), a.was);
      tx.delete(k.ref);
      return { status: 'ok' };
    }),
    // Kept before it goes, so it is never lost in between, and what is kept is what was there at the moment it went.
    takeLive: async (path, about, may) => {
      const kept = bin.doc(), first = await val(path);
      if (!first) return { status: 'gone' };
      await kept.set({ ...about, was: first });
      let seen = null, refused = false;
      const done = await live.ref(path).transaction((c) => { seen = c; refused = !!c && !may(c); return refused ? undefined : null; });
      if (!done.committed || refused || !seen) { await kept.delete(); return { status: seen ? 'refused' : 'gone' }; }
      if (JSON.stringify(seen) !== JSON.stringify(first)) await kept.update({ was: seen });
      return { status: 'ok', kept: kept.id };
    },
    putLive: async (kept, path, reply) => {
      const ref = bin.doc(kept), was = (await ref.get()).get('was');
      if (!was || (reply && !(await val(`${path}/by`)))) return { status: 'gone' };
      const done = await live.ref(reply ? `${path}/r/${reply}` : path).transaction((c) => (c ? undefined : was));
      if (!done.committed) return { status: 'gone' };
      await ref.delete();
      return { status: 'ok' };
    },
  };
}

let act = null;
export const deletedComment = onCall({ region: 'us-central1', maxInstances: 20 }, async (req) => {
  const uid = req.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Sign in first.');
  const db = getFirestore(), learner = /@learners\.lesson-lit\.firebaseapp\.com$/.test(req.auth.token?.email ?? '');
  // A paused teacher account only reads.
  if (!learner && (await db.doc(`accounts/${uid}`).get()).get('suspended') === true && !(await isGenerationAdmin(db, req.auth))) return { status: 'refused' };
  act ??= deletedComments(commentStore(db, getDatabase(undefined, RTDB)));
  return act(uid, req.data);
});
