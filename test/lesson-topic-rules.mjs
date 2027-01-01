// Run against a disposable Firestore emulator: a lesson is hidden and locked with its topic. Learners can't read its
// tasks, their content, their answers or what an activity shows, until the topic is shown or the lesson is taught.
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('Firestore emulator required');
const env = await initializeTestEnvironment({ projectId: 'demo-lesson-topic', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
const admin = (fn) => env.withSecurityRulesDisabled((context) => fn(context.firestore()));
const T = 'classes/c1/items/i1/tasks';
try {
  await admin(async (db) => {
    for (const u of ['owner', 'viewer']) await setDoc(doc(db, 'users', u), { role: 'teacher' });
    await setDoc(doc(db, 'users/learner'), { role: 'learner', classId: 'c1' }); await setDoc(doc(db, 'accounts/learner'), { suspended: false });
    await setDoc(doc(db, 'classes/c1'), { teacherId: 'owner', coTeachers: { viewer: { role: 'viewer' } }, coIds: ['viewer'], memberIds: ['learner'], printing: { learners: true, key: true } });
    await setDoc(doc(db, 'classes/c1/members/learner'), { name: 'Mia', learnerId: 'mia' });
    await setDoc(doc(db, 'classes/c1/topics/t1'), { name: 'Unit 1', order: 0, hidden: false, locked: false });
    await setDoc(doc(db, 'classes/c1/items/i1'), { title: 'A lesson', type: 'lesson', hidden: false, locked: false, topicId: 't1' });
    await setDoc(doc(db, T, 'a'), { title: 'Open', hidden: false, locked: false, content: {} });
    await setDoc(doc(db, T, 'b'), { title: 'Mia’s', hidden: false, locked: false, restricted: true, allowed: ['mia'], content: null });
    for (const t of ['a', 'b']) { await setDoc(doc(db, T, t, 'private/key'), { g: {} }); await setDoc(doc(db, T, t, 'private/body'), { content: {} }); await setDoc(doc(db, 'classes/c1/answers', `${t}_learner`), { learnerUid: 'learner', learnerId: 'mia', itemId: 'i1', taskId: t, checked: true }); }
    await setDoc(doc(db, 'classes/c1/activities/r1'), { itemId: 'i1', taskId: 'b' }); await setDoc(doc(db, 'classes/c1/activities/r1/views/learner'), { hand: [] });
  });
  const as = (uid) => env.authenticatedContext(uid, { email: `${uid}@example.com` }).firestore(), mia = as('learner');
  const reads = [
    () => getDocs(query(collection(mia, T), where('hidden', '==', false), where('locked', '==', false))), () => getDoc(doc(mia, T, 'a')),
    () => getDoc(doc(mia, T, 'b/private/body')), () => getDoc(doc(mia, T, 'a/private/key')), () => getDoc(doc(mia, T, 'b/private/key')), () => getDoc(doc(mia, 'classes/c1/activities/r1/views/learner')),
  ];
  const all = async (assert) => { for (const read of reads) await assert(read()); };
  const topic = (d) => admin((db) => updateDoc(doc(db, 'classes/c1/topics/t1'), d)), live = (d) => admin((db) => setDoc(doc(db, 'classes/c1/live/state'), d));
  await all(assertSucceeds); // as today
  // A reply a learner changes can go back to wait for the teacher, and never approves itself.
  const reply = doc(mia, 'classes/c1/threads/d1/posts/p1');
  await admin((db) => setDoc(doc(db, 'classes/c1/threads/d1/posts/p1'), { by: 'learner', body: 'a', approved: true, hidden: false }));
  await assertSucceeds(updateDoc(reply, { body: 'b', edited: 1 })); await assertSucceeds(updateDoc(reply, { body: 'c', approved: false })); await assertFails(updateDoc(reply, { body: 'd', approved: true }));
  for (const [run, taskId] of [['r1', 'b'], ['r2', 'a']]) { await admin(async (db) => { await setDoc(doc(db, 'classes/c1/activities', run), { itemId: 'i1', taskId }); await setDoc(doc(db, 'classes/c1/activities', run, 'views/stranger'), {}); }); await assertFails(getDoc(doc(as('stranger'), 'classes/c1/activities', run, 'views/stranger'))); }
  for (const shut of [{ hidden: true, locked: false }, { hidden: false, locked: true }]) {
    await live({ teaching: false }); await topic(shut); await all(assertFails);
    for (const u of ['owner', 'viewer']) await assertSucceeds(getDocs(collection(as(u), T)));
    await live({ teaching: true, itemId: 'other', updatedAt: new Date() }); await all(assertFails);
    await live({ teaching: true, itemId: 'i1', updatedAt: new Date() }); await all(assertSucceeds); // taught now
    await live({ teaching: false, itemId: 'i1', updatedAt: new Date(Date.now() - 60 * 60e3) }); await all(assertSucceeds); // still finishing it
    await live({ teaching: false, itemId: 'i1', updatedAt: new Date(Date.now() - 24 * 60 * 60e3) }); await all(assertFails);
  }
  await topic({ hidden: false, locked: false }); await all(assertSucceeds);
  // A version's answers, shown by the teacher in a live lesson or printed, before the learner has checked: the longest way through the rules.
  await admin((db) => updateDoc(doc(db, 'classes/c1/answers/b_learner'), { checked: false }));
  await live({ teaching: true, itemId: 'i1', updatedAt: new Date(), revealed: { b: 2 } }); await assertSucceeds(getDoc(doc(mia, T, 'b/private/key')));
  await live({ teaching: true, itemId: 'i1', updatedAt: new Date() }); await assertSucceeds(getDoc(doc(mia, T, 'b/private/key'))); // class prints with answers
  await topic({ locked: true }); await assertSucceeds(getDoc(doc(mia, T, 'b/private/key'))); await topic({ locked: false });
  await admin((db) => updateDoc(doc(db, 'classes/c1'), { printing: {} })); await assertFails(getDoc(doc(mia, T, 'b/private/key')));
  await assertFails(getDoc(doc(as('stranger'), T, 'a/private/key'))); await assertFails(getDoc(doc(as('stranger'), T, 'b/private/body')));
  await admin((db) => updateDoc(doc(db, 'classes/c1/answers/b_learner'), { checked: true }));
  // A lesson in no topic, or one whose topic has gone, is as it was.
  for (const topicId of [null, 'gone']) { await admin((db) => updateDoc(doc(db, 'classes/c1/items/i1'), { topicId })); await all(assertSucceeds); }
  await admin((db) => setDoc(doc(db, 'classes/c1/items/i1'), { title: 'Old', type: 'lesson', hidden: false })); await all(assertSucceeds);
  // A lesson that is hidden or locked itself: teaching opens it in the same write (setLive in src/lib/live.ts). Its teachers may, a
  // teacher who only looks and a learner may not, and what the teacher kept from learners inside it stays kept.
  await admin(async (db) => {
    await updateDoc(doc(db, 'classes/c1'), { coTeachers: { viewer: { role: 'viewer' }, co: { role: 'co' } }, teacherIds: ['owner', 'viewer', 'co'] }); await setDoc(doc(db, 'users/co'), { role: 'teacher' });
    await setDoc(doc(db, T, 'c'), { title: 'Hidden', hidden: true, locked: false, content: {} }); await setDoc(doc(db, T, 'd'), { title: 'Locked', hidden: false, locked: true, content: {} });
    await setDoc(doc(db, T, 'e'), { title: 'Leo’s', hidden: false, locked: false, restricted: true, allowed: ['leo'], content: null }); await setDoc(doc(db, T, 'e/private/body'), { content: {} });
  });
  const teach = (uid, opened) => { const db = as(uid), b = writeBatch(db); b.update(doc(db, 'classes/c1/items/i1'), opened); b.set(doc(db, 'classes/c1/live/state'), { teaching: true, itemId: 'i1', taskId: 'a', updatedAt: serverTimestamp() }, { merge: true }); return b.commit(); };
  const lesson = doc(mia, 'classes/c1/items/i1');
  for (const shut of [{ hidden: true, locked: false }, { hidden: false, locked: true }, { hidden: true, locked: true }]) {
    const open = Object.fromEntries(Object.entries(shut).filter(([, v]) => v).map(([k]) => [k, false]));
    for (const who of ['owner', 'co']) {
      await live({ teaching: false }); await admin((db) => setDoc(doc(db, 'classes/c1/items/i1'), { title: 'A lesson', type: 'lesson', topicId: null, ...shut }));
      await all(assertFails); await (shut.hidden ? assertFails : assertSucceeds)(getDoc(lesson));
      // Taught without opening it, it stays closed: the pointer alone opens a topic, not the lesson.
      await live({ teaching: true, itemId: 'i1', updatedAt: new Date() }); await all(assertFails);
      for (const not of ['viewer', 'learner', 'stranger']) await assertFails(teach(not, open));
      await assertSucceeds(teach(who, open)); await assertSucceeds(getDoc(lesson)); await all(assertSucceeds);
      for (const path of [`${T}/c`, `${T}/d`, `${T}/e/private/body`]) await assertFails(getDoc(doc(mia, path)));
    }
  }
  await assertSucceeds(updateDoc(doc(as('owner'), 'classes/c1/items/i1'), { hidden: true })); await all(assertFails); // hidden again after the lesson
  console.log('PASS a hidden or locked topic hides and locks its lessons; taught live, or in no topic, they open. A closed lesson opens in the write that starts it.');
} finally { await env.cleanup(); }
