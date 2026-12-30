// Run against a disposable Firestore emulator: the totals of what a class played again. A learner adds one at a time and
// reads nothing; the class's teachers read totals; nothing about a person can be put in.
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, increment, setDoc, updateDoc } from 'firebase/firestore';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('Firestore emulator required');
const env = await initializeTestEnvironment({ projectId: 'demo-replays', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
try {
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    for (const u of ['owner', 'other']) await setDoc(doc(db, 'users', u), { role: 'teacher' });
    for (const u of ['mia', 'leo', 'out']) { await setDoc(doc(db, 'users', u), { role: 'learner', classId: u === 'out' ? 'c2' : 'c1' }); await setDoc(doc(db, 'accounts', u), { suspended: false }); }
    await setDoc(doc(db, 'classes/c1'), { teacherId: 'owner' });
    for (const u of ['mia', 'leo']) await setDoc(doc(db, 'classes/c1/members', u), { name: u, learnerId: 'l-' + u });
  });
  const at = (uid) => doc(env.authenticatedContext(uid, { email: `${uid}@example.com` }).firestore(), 'classes/c1/replays/t_m_0'), base = { itemId: 'i', taskId: 't', media: 'm', v: 0 };
  const add = (uid, more) => setDoc(at(uid), { ...base, ...more }, { merge: true }), played = (uid, more = {}) => add(uid, { all: increment(1), now: [], ...more });
  const again = (uid, now, more = {}) => add(uid, { n: Object.fromEntries(now.map((k) => [k, increment(1)])), now, ...more });
  // The first is that the recording was played: not a part of it, and not more than one.
  await assertFails(again('mia', ['2'])); await assertFails(played('out')); await assertFails(played('owner')); await assertFails(played('mia', { all: 5 })); await assertFails(played('mia', { v: 1 })); await assertFails(played('mia', { taskId: 'x' }));
  for (const who of [{ uid: 'mia' }, { name: 'Mia' }, { at: 1 }]) await assertFails(played('mia', who));
  await assertSucceeds(played('mia')); await assertSucceeds(played('leo'));
  // Then the parts: one more for each that is named, and never more than have played.
  await assertSucceeds(again('mia', ['2', '3'])); await assertSucceeds(again('leo', ['3', '4'])); await assertFails(again('leo', ['3']));
  await assertFails(again('mia', ['5'], { n: { 5: 2 } })); await assertFails(again('mia', ['5'], { n: { 5: increment(1), 6: increment(1) } })); await assertFails(again('mia', ['mia'])); await assertFails(again('mia', ['5', '5']));
  await assertFails(again('mia', ['10', '11', '12', '13', '14', '15', '16', '17', '18'])); await assertSucceeds(again('mia', ['10', '11', '12', '13', '14', '15', '16', '17'])); await assertFails(again('mia', ['5'], { all: increment(1) })); await assertFails(again('mia', ['5'], { uid: 'mia' }));
  await assertFails(updateDoc(at('mia'), { n: {}, now: [] })); await assertFails(updateDoc(at('mia'), { 'n.2': increment(-1), now: ['2'] }));
  for (const u of ['mia', 'leo', 'out', 'other']) { await assertFails(getDoc(at(u))); await assertFails(deleteDoc(at(u))); }
  const kept = (await assertSucceeds(getDoc(at('owner')))).data();
  if (kept.all !== 2 || kept.n[3] !== 2 || kept.n[2] !== 1 || kept.n[5] !== undefined) throw Error('the totals: ' + JSON.stringify(kept));
  await assertFails(updateDoc(at('owner'), { all: 9 })); await assertSucceeds(deleteDoc(at('owner')));
  console.log('PASS what a class played again is kept as totals, one more at a time, and only its teachers read them.');
} finally { await env.cleanup(); }
