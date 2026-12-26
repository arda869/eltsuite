import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, increment, setDoc } from 'firebase/firestore';

// Flashcard progress in a class: each learner writes only their own record for a deck; the teacher
// reads every learner's; other learners read none.
if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('A disposable Firestore emulator is required.');
const env = await initializeTestEnvironment({ projectId: 'demo-deck-access', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
try {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'classes', 'class1'), { teacherId: 'teacher' });
    await setDoc(doc(db, 'classes', 'class1', 'members', 'learner'), { learnerId: 'L1' });
    await setDoc(doc(db, 'classes', 'class1', 'items', 'item1'), { type: 'flashcards', hidden: false, locked: false });
    await setDoc(doc(db, 'classes', 'class1', 'members', 'other'), { learnerId: 'L2' });
  });
  const learner = env.authenticatedContext('learner').firestore();
  const other = env.authenticatedContext('other').firestore();
  const teacher = env.authenticatedContext('teacher').firestore();
  const mine = doc(learner, 'classes', 'class1', 'deckProgress', 'i_item1_learner');
  const record = { uid: 'learner', learnerId: 'L1', deckKey: 'i_item1', cards: { c1: { box: 2, due: 0, right: 1, wrong: 0, seen: 1 } }, name: 'Ana', updatedAt: 1 };
  await assertSucceeds(getDoc(mine));
  await assertSucceeds(setDoc(mine, record));
  await assertSucceeds(setDoc(mine, { cards: { c2: { box: 0, due: 0, right: 0, wrong: 1, seen: 1 } }, updatedAt: 2, uid: 'learner', deckKey: 'i_item1' }, { merge: true }));
  await assertFails(setDoc(doc(learner, 'classes', 'class1', 'deckProgress', 'i_item1_other'), { ...record, uid: 'other' }));
  await assertFails(setDoc(doc(learner, 'classes', 'class1', 'deckProgress', 'i_item2_learner'), record));
  await assertFails(setDoc(doc(learner, 'classes', 'class1', 'deckProgress', 'i_item1_learner'), { ...record, score: 100 }));
  // Opening the set and each way of studying is recorded for the teacher's view.
  await assertSucceeds(setDoc(mine, { uid: 'learner', learnerId: 'L1', deckKey: 'i_item1', name: 'Ana', lastAt: 3, firstAt: 1, modes: { learn: 3 } }, { merge: true }));
  await assertFails(setDoc(mine, { uid: 'learner', deckKey: 'i_item1', modes: 'learn' }, { merge: true }));
  // Practice time (added up as they study) and Test scores are kept in the same record.
  await assertSucceeds(setDoc(mine, { uid: 'learner', learnerId: 'L1', deckKey: 'i_item1', time: increment(42000) }, { merge: true }));
  await assertSucceeds(setDoc(mine, { uid: 'learner', learnerId: 'L1', deckKey: 'i_item1', time: increment(18000) }, { merge: true }));
  await assertSucceeds(setDoc(mine, { uid: 'learner', learnerId: 'L1', deckKey: 'i_item1', name: 'Ana', updatedAt: 4, test: { best: 80, last: 80, n: 1, at: 4 } }, { merge: true }));
  await assertFails(setDoc(mine, { uid: 'learner', deckKey: 'i_item1', time: 'long' }, { merge: true }));
  await assertFails(setDoc(mine, { uid: 'learner', deckKey: 'i_item1', time: increment(-9999999) }, { merge: true }));
  await assertFails(setDoc(mine, { uid: 'learner', deckKey: 'i_item1', test: 100 }, { merge: true }));
  await assertFails(setDoc(doc(other, 'classes', 'class1', 'deckProgress', 'i_item1_learner'), { uid: 'learner', deckKey: 'i_item1', time: increment(1000) }, { merge: true }));
  await env.withSecurityRulesDisabled(async (ctx) => {
    const kept = (await getDoc(doc(ctx.firestore(), 'classes', 'class1', 'deckProgress', 'i_item1_learner'))).data();
    if (kept.time !== 60000 || kept.test?.best !== 80 || !kept.cards?.c1 || !kept.cards?.c2) throw Error('Practice time, the Test score and the cards should all be kept: ' + JSON.stringify(kept));
  });
  await assertSucceeds(getDoc(doc(teacher, 'classes', 'class1', 'deckProgress', 'i_item1_learner')));
  await assertFails(getDoc(doc(other, 'classes', 'class1', 'deckProgress', 'i_item1_learner')));
  await assertFails(setDoc(doc(other, 'classes', 'class1', 'deckProgress', 'i_item1_learner'), { ...record, uid: 'other' }));
  console.log('Flashcard progress in a class (cards, when it was opened, the ways used, practice time and Test scores) is each learner’s own, and the teacher reads it.');
} finally {
  await env.cleanup();
}
