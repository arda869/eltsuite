// Disposable emulator only; never reads or writes a production project.
// admin/stock (which stock services have a key) is read by everyone signed in and written only by
// the server. The server's own notes about stock keys can't be read by any browser.
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc } from 'firebase/firestore';
if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('Firestore emulator required.');
const env = await initializeTestEnvironment({ projectId: process.env.STOCK_TEST_PROJECT || 'demo-stock-keys', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
const facts = { services: { pexels: { set: true, last4: '7f2c', checkedAt: 1797465600000 }, pixabay: { set: false, last4: '', checkedAt: null } }, updatedAt: 1797465600000 };
try {
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    await setDoc(doc(db, 'users', 'teacher'), { role: 'teacher' });
    await setDoc(doc(db, 'users', 'learner'), { role: 'learner' });
    await setDoc(doc(db, 'superAdmins', 'second@example.com'), { name: 'Second' });
    await setDoc(doc(db, 'admin', 'stock'), facts);
    await setDoc(doc(db, 'stockKeyState', 'pexels'), { set: true, last4: '7f2c', checkedAt: 1797465600000, secretVersion: '1' });
    await setDoc(doc(db, 'stockKeyAudit', 'a'), { action: 'save', service: 'pexels', at: 1797465600000, by: 'owner' });
    await setDoc(doc(db, 'stockSearches', 'abc'), { service: 'pixabay', pictures: [], at: 1 });
    await setDoc(doc(db, 'stockUse', 'pixabay'), { counts: {} });
    await setDoc(doc(db, 'stockTeacherUse', 'teacher'), { counts: {} });
  });
  const as = (uid, email, extra = {}) => env.authenticatedContext(uid, { email, email_verified: true, ...extra }).firestore();
  const owner = as('owner', 'ardanurioglu@gmail.com');
  const second = as('second', 'second@example.com');
  const teacher = as('teacher', 'teacher@example.com');
  const learner = as('learner', 'learner@example.com');

  // Everyone signed in reads the facts, and they hold no key.
  for (const db of [owner, second, teacher, learner]) {
    const snap = await assertSucceeds(getDoc(doc(db, 'admin', 'stock')));
    const text = JSON.stringify(snap.data());
    if (/fixture|secret|key"/i.test(text) || snap.data().services.pexels.last4.length > 4) throw Error('admin/stock must hold only set, last four and checked date');
  }
  await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'admin', 'stock')));

  // No browser writes them, not even a super admin's: only the server does.
  for (const db of [owner, second, teacher, learner]) {
    await assertFails(setDoc(doc(db, 'admin', 'stock'), { services: { pexels: { set: true, last4: 'abcd', checkedAt: 1 } } }));
    await assertFails(updateDoc(doc(db, 'admin', 'stock'), { 'services.pexels.key': 'a-whole-key-would-be-visible-to-everyone' }));
    await assertFails(deleteDoc(doc(db, 'admin', 'stock')));
  }

  // The server's notes and audit trail stay server-only.
  for (const db of [owner, second, teacher]) {
    await assertFails(getDoc(doc(db, 'stockKeyState', 'pexels')));
    await assertFails(setDoc(doc(db, 'stockKeyState', 'pexels'), { set: false }));
    await assertFails(getDoc(doc(db, 'stockKeyAudit', 'a')));
  }

  // So do the kept searches and the counts: nobody reads what was searched, or clears their own count.
  for (const db of [owner, second, teacher, learner]) for (const [name, id] of [['stockSearches', 'abc'], ['stockUse', 'pixabay'], ['stockTeacherUse', 'teacher']]) {
    await assertFails(getDoc(doc(db, name, id)));
    await assertFails(setDoc(doc(db, name, id), { counts: {} }));
    await assertFails(deleteDoc(doc(db, name, id)));
  }

  // Other admin switches work as before: super admins write them, teachers don't.
  await assertSucceeds(setDoc(doc(owner, 'admin', 'gif'), { giphyKey: 'public-web-sdk-key' }, { merge: true }));
  await assertSucceeds(setDoc(doc(second, 'admin', 'studio'), { maxMinutes: 20 }, { merge: true }));
  await assertFails(setDoc(doc(teacher, 'admin', 'gif'), { giphyKey: 'x' }, { merge: true }));
  await assertSucceeds(getDoc(doc(teacher, 'admin', 'gif')));
  console.log('Stock key rules passed: admin/stock is readable when signed in, holds no key, and only the server writes it; other admin switches are unchanged.');
} finally { await env.cleanup(); }
