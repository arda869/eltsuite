// Older notes on teachers go to the place only super admins can read, whatever happens on the way. Needs the Firestore emulator.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { moveTeacherNotes } from '../scripts/teacher-notes.mjs';
if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('Firestore emulator required');
const need = createRequire(new URL('../functions/package.json', import.meta.url)), { initializeApp } = need('firebase-admin/app'), { FieldValue, getFirestore } = need('firebase-admin/firestore');
initializeApp({ projectId: 'demo-teacher-notes' }); const db = getFirestore();
const accounts = async () => (await db.collection('accounts').get()).docs, at = async (p) => (await db.doc(p).get()).data();
const seed = async () => {
  for (const c of ['accounts', 'teacherNotes']) for (const d of (await db.collection(c).get()).docs) await d.ref.delete();
  const put = (id, note, x = {}) => db.doc('accounts/' + id).set({ plan: 'teacher', limitGb: 25, ...(note === undefined ? {} : { note }), ...x });
  await Promise.all([put('old', 'Met in Leeds'), put('both', 'Older words'), put('same', 'The same'), put('emptied', 'Taken off since'), put('blank', ''), put('none'), put('long', 'x'.repeat(2000))]);
  for (const [id, note] of [['both', 'Newer words'], ['same', 'The same'], ['emptied', ''], ['long', 'y'.repeat(2000)]]) await db.doc('teacherNotes/' + id).set({ note, by: 'boss' });
};
const right = async () => {
  for (const d of await accounts()) { assert.equal('note' in d.data(), false, d.id); assert.equal(d.data().limitGb, 25); assert.equal(d.data().plan, 'teacher'); }
  assert.equal((await at('teacherNotes/old')).note, 'Met in Leeds'); assert.equal((await at('teacherNotes/both')).note, 'Newer words\n\nOlder words'); assert.equal((await at('teacherNotes/both')).by, 'boss');
  assert.equal((await at('teacherNotes/same')).note, 'The same'); assert.equal((await at('teacherNotes/emptied')).note, ''); assert.equal((await at('teacherNotes/long')).note.length, 4002);
  assert.equal(await at('teacherNotes/blank'), undefined); assert.equal(await at('teacherNotes/none'), undefined);
};
await seed(); assert.deepEqual(await moveTeacherNotes(db, await accounts(), FieldValue), { found: 6, moved: 6, failed: 0 }); await right();
assert.deepEqual(await moveTeacherNotes(db, await accounts(), FieldValue), { found: 0, moved: 0, failed: 0 }); await right();
// Stopped at any step, then run again: nothing lost, nothing twice.
for (let stop = 1; stop <= 11; stop++) {
  await seed(); let n = 0;
  const breaks = new Proxy(db, { get: (t, k) => (k === 'runTransaction' ? (f) => (++n >= stop ? Promise.reject(Error('stopped')) : t.runTransaction(f)) : typeof t[k] === 'function' ? t[k].bind(t) : t[k]) });
  const first = await moveTeacherNotes(breaks, await accounts(), FieldValue); assert.equal(first.moved + first.failed, 6); assert.ok(first.failed);
  // An older note only goes once its words are in the new place, or were taken off there.
  for (const d of await accounts()) if (['old', 'both', 'same', 'long'].includes(d.id) && !('note' in d.data())) assert.ok((await at('teacherNotes/' + d.id)).note);
  await moveTeacherNotes(db, await accounts(), FieldValue); await right();
}
// A copy that doesn't read back the same keeps the older note; so does an account changed on the way.
await seed(); const lies = new Proxy(db, { get: (t, k) => (k === 'doc' ? (p) => { const r = t.doc(p); return p === 'teacherNotes/old' ? new Proxy(r, { get: (x, y) => (y === 'get' ? async () => ({ data: () => ({ note: 'cut' }) }) : typeof x[y] === 'function' ? x[y].bind(x) : x[y]) }) : r; } : typeof t[k] === 'function' ? t[k].bind(t) : t[k]) });
const lied = await moveTeacherNotes(lies, await accounts(), FieldValue); assert.ok(lied.failed >= 1); assert.equal((await at('accounts/old')).note, 'Met in Leeds');
await seed(); const before = await accounts(); await db.doc('accounts/old').update({ note: 'Changed since' }); assert.equal((await moveTeacherNotes(db, before, FieldValue)).failed, 1); assert.equal((await at('accounts/old')).note, 'Changed since');
await moveTeacherNotes(db, await accounts(), FieldValue); assert.equal((await at('teacherNotes/old')).note, 'Met in Leeds\n\nChanged since');
console.log('PASS older notes on teachers move once, survive a stop at every step, and never write over a newer one');
process.exit(0);
