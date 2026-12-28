// Blocking somebody: the two can't write to each other or ring each other alone. blocks/{me}/people/{them} is a person's
// own list, which only they read. blockedPairs/{pair} is what firestore.rules look at, and nobody reads it: the person
// who was blocked isn't told. Lessons, classes and groups stay as they are.
import { HttpsError } from 'firebase-functions/v2/https';
import { FieldValue } from 'firebase-admin/firestore';
import { isKey, pairOf } from './pairs.js';
import { teachersOf, whoIs } from './people.js';

export const OWN_TEACHER = 'You can’t block your own teacher, because you need them for your lessons. You can report them.';
const MOST = 500;

export async function ownTeacher(db, me, key) {
  return me.role === 'learner' && !!me.classId && teachersOf((await db.doc(`classes/${me.classId}`).get()).data()).includes(key);
}
export async function blockFor(db, auth, data, now = Date.now()) {
  const me = await whoIs(db, auth), key = data?.key, on = data?.on === true;
  if (!isKey(key) || key === me.key) throw new HttpsError('invalid-argument', 'Choose who to block.');
  if (on && await ownTeacher(db, me, key)) throw new HttpsError('failed-precondition', OWN_TEACHER, { reason: 'own-teacher' });
  const mine = db.collection('blocks').doc(me.key).collection('people'), row = mine.doc(key), pair = db.doc(`blockedPairs/${pairOf(me.key, key)}`);
  if (on && (await mine.limit(MOST).get()).docs.length >= MOST) throw new HttpsError('failed-precondition', `You can block up to ${MOST} people.`);
  await db.runTransaction(async (tx) => {
    const by = (await tx.get(pair)).get('by') ?? {};
    if (on) {
      tx.set(row, { name: String(data?.name ?? '').trim().slice(0, 120), at: now });
      tx.set(pair, { by: { ...by, [me.key]: true } });
    } else {
      tx.delete(row);
      // The other person may have blocked them too: that stays.
      if (Object.keys(by).some((k) => k !== me.key)) tx.set(pair, { by: Object.fromEntries(Object.entries(by).filter(([k]) => k !== me.key)) });
      else tx.delete(pair);
    }
  });
  return { blocked: on };
}
/** An account or a learner is deleted: their list, and the pairs it made. */
export async function clearBlocks(db, key) {
  const rows = (await db.collection('blocks').doc(key).collection('people').get()).docs;
  for (const r of rows) {
    const ref = db.doc(`blockedPairs/${pairOf(key, r.id)}`), pair = await ref.get(), others = Object.keys(pair.get('by') ?? {}).filter((k) => k !== key);
    if (others.length) await ref.update({ [`by.${key}`]: FieldValue.delete() }); else await ref.delete();
    await r.ref.delete();
  }
}
