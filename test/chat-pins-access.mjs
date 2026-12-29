// Which chats a person pinned is theirs alone: against the real rules.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, setDoc } from 'firebase/firestore';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('A disposable Firestore emulator is required.');
const projectId = process.env.GCLOUD_PROJECT || 'demo-guides', require = createRequire(new URL('../functions/package.json', import.meta.url));
require('firebase-admin/app').initializeApp({ projectId });
const db = require('firebase-admin/firestore').getFirestore();
const { clearOwnChats } = await import('../functions/messaging/later-clear.js');
const env = await initializeTestEnvironment({ projectId, firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
await env.clearFirestore();
try {
  for (const [k, v] of Object.entries({ 'users/ana': { role: 'teacher' }, 'accounts/ana': {}, 'users/ben': { role: 'teacher' }, 'accounts/ben': {}, 'users/u-mia': { role: 'learner', learnerId: 'mia', classId: 'c1' }, 'classes/c1': { teacherId: 'ana' } })) await db.doc(k).set(v);
  const as = (uid) => env.authenticatedContext(uid, uid.startsWith('u-') ? { email: `${uid}@learners.lesson-lit.firebaseapp.com`, email_verified: true } : { email: `${uid}@example.com`, email_verified: true }).firestore();
  const pins = (uid, key) => doc(as(uid), 'chatPins/' + key);
  await assertSucceeds(getDoc(pins('ana', 'ana'))); // none yet
  await assertSucceeds(setDoc(pins('ana', 'ana'), { chats: ['a', 'b', 'c', 'd', 'e'] }));
  await assertSucceeds(setDoc(pins('u-mia', 'mia'), { chats: ['a'] }));
  await assertSucceeds(getDoc(pins('u-mia', 'mia')));
  await assertFails(setDoc(pins('ana', 'ana'), { chats: ['a', 'b', 'c', 'd', 'e', 'f'] }));
  await assertFails(setDoc(pins('ana', 'ana'), { chats: [], more: 1 }));
  for (const [uid, key] of [['ben', 'ana'], ['ana', 'mia'], ['u-mia', 'ana'], ['u-mia', 'u-mia']]) { await assertFails(getDoc(pins(uid, key))); await assertFails(setDoc(pins(uid, key), { chats: [] })); }
  await assertFails(getDocs(collection(as('ana'), 'chatPins')));
  await clearOwnChats(db, 'mia'); assert.equal((await db.doc('chatPins/mia').get()).exists, false); assert.equal((await db.doc('chatPins/ana').get()).exists, true);
  console.log('Pinned chats: rules pass.');
} finally { await env.cleanup(); }
