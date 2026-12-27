// The AI voice against a real database: who can ask it, that no browser can read or write what it keeps, and that a
// game's link gives out that game's words only. No provider is called: a stand-in voice says what it is told.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { initializeTestEnvironment, assertFails } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, setDoc } from 'firebase/firestore';
import { minigameLinkService } from '../functions/minigames/link.js';
import { soundId, spokenWordsService } from '../functions/speech/spoken-words.js';
import { whoAsks } from '../functions/speech/spoken-words-call.js';
import { sayItem } from '../functions/speech/say-text.js';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('A disposable Firestore emulator is required.');
const projectId = process.env.GCLOUD_PROJECT || 'demo-spoken-words';
const env = await initializeTestEnvironment({ projectId, firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
const deps = createRequire(new URL('../functions/package.json', import.meta.url));
const { initializeApp, deleteApp } = deps('firebase-admin/app'), { getFirestore } = deps('firebase-admin/firestore');
const app = initializeApp({ projectId }, 'spoken-words'), db = getFirestore(app);
const fails = (code, promise) => assert.rejects(promise, (e) => e?.code === code, `should be refused as ${code}`);
const signedIn = (uid, token = {}) => ({ auth: { uid, token }, data: {} }), withCode = (code) => ({ data: { code } });
let made = 0;
const tone = Buffer.alloc(24000 * 2 * 0.8); for (let i = 0; i < tone.length / 2; i++) tone.writeInt16LE(Math.round(Math.sin(i / 12) * 9000), i * 2);
let said = '';
const voices = { model: async () => 'gemini-3.8-flash-tts', elevenVoices: async () => [], speak: async (_, r) => { made++; said = r.text; await new Promise((ok) => setTimeout(ok, 40)); return { pcm: tone.toString('base64'), rate: 24000 }; }, hear: async () => said, pack: async () => Buffer.from([255, 243, 1, 2, 3]) };
const ask = async (req, action, items) => spokenWordsService(db, await whoAsks(db, { ...req, data: { ...req.data } }), { action, items }, voices);
try {
  await db.doc('users/t').set({ role: 'teacher', displayName: 'Sam' }); await db.doc('users/l').set({ role: 'learner', classId: 'c' }); await db.doc('users/off').set({ role: 'teacher' }); await db.doc('accounts/off').set({ suspended: true });

  // ---- who can ask
  for (const guest of [{ data: {} }, signedIn('guest', { firebase: { sign_in_provider: 'anonymous' } })]) assert.deepEqual(await whoAsks(db, guest), { uid: null, role: 'guest' });
  await fails('permission-denied', whoAsks(db, signedIn('off')));
  assert.deepEqual(await whoAsks(db, signedIn('t')), { uid: 't', role: 'teacher' });
  assert.deepEqual(await whoAsks(db, signedIn('l')), { uid: 'l', role: 'learner' });
  assert.equal((await whoAsks(db, signedIn('nobody'))).role, 'learner', 'an account with no profile has the smaller number');

  // ---- made once, though ten ask together
  const all = await Promise.all(Array.from({ length: 10 }, () => ask(signedIn('l'), 'make', [{ text: 'library' }])));
  assert.ok(all.every((r) => r.sounds[0].sound === Buffer.from([255, 243, 1, 2, 3]).toString('base64'))); assert.equal(made, 1);
  assert.ok((await ask(signedIn('t'), 'look', [{ text: 'library' }, { text: 'station' }])).sounds.map((s) => !!s.sound).join() === 'true,false');
  // Somebody not signed in has what is kept, and nothing is made for them, whatever they ask for.
  for (const action of ['look', 'make']) assert.deepEqual((await ask({ data: {} }, action, [{ text: 'library' }, { text: 'station' }, { text: 'A paragraph.', passing: true }])).sounds.map((s) => !!s.sound), [true, false, false]);
  assert.equal(made, 1);
  const kept = await db.collection('spokenWords').get();
  assert.deepEqual(kept.docs.map((d) => d.id), [soundId(sayItem({ text: 'library' }))]); assert.deepEqual(Object.keys(kept.docs[0].data()).sort(), ['at', 'data']);
  assert.equal((await db.collection('spokenWordWork').get()).size, 0); assert.equal((await db.doc('spokenWordUse/l').get()).get('made'), 1);

  // ---- no browser reads or writes any of it
  await db.doc('spokenWordWork/x').set({ until: 1 });
  for (const uid of ['t', 'l']) {
    const mine = env.authenticatedContext(uid, { email: `${uid}@example.test`, email_verified: true }).firestore();
    for (const [name, id] of [['spokenWords', kept.docs[0].id], ['spokenWordWork', 'x'], ['spokenWordUse', 'l']]) { await assertFails(getDoc(doc(mine, name, id))); await assertFails(getDocs(collection(mine, name))); await assertFails(setDoc(doc(mine, name, id), { made: 0 })); }
  }
  await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'spokenWords', kept.docs[0].id)));

  // ---- a game's own link
  const mini = { game: 'safari', title: '', items: [{ w: 'ship', c: 'sheep' }], settings: {}, look: 'simple' };
  await db.doc('sharedDocs/game').set({ owner: 't', kind: 'minigame', title: 'Sounds', mini, members: {}, memberIds: [] });
  const { code } = await minigameLinkService(db, { uid: 't', token: {} }, { action: 'on', docId: 'game' });
  const ship = { text: 'ship', against: ['sheep'] };
  assert.ok((await ask(withCode(code), 'make', [ship])).sounds[0].sound); assert.equal(made, 2);
  assert.equal((await db.doc('spokenWordUse/t').get()).get('made'), 1, 'it counts for the teacher whose game it is');
  assert.deepEqual((await ask(withCode(code), 'make', [{ text: 'anything else' }, { ...ship, accent: 'en-US' }])).sounds, [{ why: 'wrong' }, { why: 'wrong' }]);
  assert.deepEqual((await ask(withCode(code), 'look', [{ text: 'library' }])).sounds, [{}]);
  assert.equal(made, 2);
  await minigameLinkService(db, { uid: 't', token: {} }, { action: 'off', docId: 'game' });
  await fails('not-found', whoAsks(db, withCode(code))); await fails('not-found', whoAsks(db, withCode('aaaaaaaaaaaa'))); await fails('not-found', whoAsks(db, withCode(null)));
  console.log('The AI voice: who can ask, what is kept and a game’s own link all hold.');
} finally { await env.cleanup(); await deleteApp(app); }
