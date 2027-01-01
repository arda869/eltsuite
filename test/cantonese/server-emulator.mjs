// The Cantonese page's server with the real Firestore emulator and stand-ins for every service: a sheet linked, phrases
// filled in, a sound made, and the practice written back once. Also: no browser reaches the counts kept in cantoneseUse.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { assertFails, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { fakeSheets, LINK } from './fake-sheets.mjs';
if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('A disposable Firestore emulator is required.');
const projectId = 'demo-cantonese', require = createRequire(new URL('../../functions/package.json', import.meta.url));
require('firebase-admin/app').initializeApp({ projectId });
const db = require('firebase-admin/firestore').getFirestore();
const { sheetWork } = await import('../../functions/cantonese/sheet.js'), { fillPhrases } = await import('../../functions/cantonese/fill.js'), { speakPhrase } = await import('../../functions/cantonese/speak.js');
const { wavOf } = await import('../../functions/pronunciation/measure.js'), { OWNER } = await import('../../functions/messaging/owner.js');
const env = await initializeTestEnvironment({ projectId, firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
await env.clearFirestore();
try {
  const google = fakeSheets({ rows: [['Cantonese', 'Jyutping', 'English'], ['唔該', 'm4 goi1', 'thank you'], ['早晨', '', '']] }), deps = { fetchImpl: google.fetch }, zone = 'Europe/London', home = db.doc('cantonese/o');
  await home.set({ voice: '' });
  const r = await sheetWork(db, 'o', { do: 'link', link: LINK, tab: 7, columns: { cantonese: 0, jyutping: 1, english: 2 } }, deps);
  assert.equal(r.added, 2); assert.equal(r.filling.length, 1);
  const filled = await fillPhrases(db, 'o', { phrases: r.filling }, { generateImpl: async () => ({ value: { phrases: [{ n: 0, text: '早晨', jyutping: 'zou2 san4', english: 'good morning', note: '', better: { text: '', jyutping: '', english: '', why: '' } }] } }) });
  assert.deepEqual(filled.done, r.filling);
  const audioContent = Buffer.from(wavOf(Float32Array.from({ length: 12000 }, (_, i) => Math.sin(i / 9) / 2), 24000)).toString('base64');
  const voice = { voice: 'google:yue-HK-Standard-A', phrase: r.filling[0] }, sounds = { token: async () => 'made-up', fetchImpl: async () => new Response(JSON.stringify({ audioContent })) };
  assert.equal((await speakPhrase(db, 'o', voice, sounds)).made, true); assert.equal((await speakPhrase(db, 'o', voice, sounds)).made, false);
  const at = Date.now() - 5000; for (const n of [1, 2, 3]) await home.collection('events').doc('e' + n).set({ at: at + n, zone, session: 's', phrase: r.filling[0], text: '早晨', jyutping: 'zou2 san4', english: 'good morning', did: 'said', result: 'clear', hard: [], seconds: 5, level: 1, logged: '' });
  await home.collection('study').doc('speak').set({ cards: { [r.filling[0]]: { box: 1, due: at, seen: 1, right: 1, wrong: 0, last: at } } });
  const go = () => sheetWork(db, 'o', { do: 'write', zone }, deps); assert.equal((await go()).written, 3); assert.deepEqual([(await go()).written, (await go()).rows], [0, 0]);
  assert.equal(google.values('Practice log').length, 4); assert.deepEqual(google.values('List')[2].slice(0, 3), ['早晨', 'zou2 san4', 'good morning']);
  // Saying and hearing in one old record, and then each in its own.
  const level = n => { const [head, , row] = google.values('List'); return row[head.indexOf(n)]; }; assert.equal(level('Following it by ear'), 'Learning'); assert.ok(!level('Saying it'));
  await home.collection('study').doc('say').set({ from: 'speak', cards: { [r.filling[0]]: { box: 3, due: at, seen: 3, last: at, said: ['2027-01-01', '2027-01-02'] } } }); await home.collection('study').doc('hear').set({ cards: { [r.filling[0]]: { box: 4, due: at, seen: 3, last: at } } });
  await go(); assert.deepEqual([level('Saying it'), level('Following it by ear'), level('How well I know it')], ['Known', 'Well known', 'Known']);
  for (const c of [env.unauthenticatedContext(), env.authenticatedContext('o', { email: OWNER, email_verified: true })]) { await assertFails(getDoc(doc(c.firestore(), 'cantoneseUse/o'))); await assertFails(setDoc(doc(c.firestore(), 'cantoneseUse/o'), { today: {} })); }
  console.log('PASS the Cantonese server with the real Firestore emulator');
} finally { await env.cleanup(); }
