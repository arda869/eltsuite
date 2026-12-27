// Minigames in messages: each person writes only their own score, within what a game can give, and never a worse one.
// Who reads them follows the answers in a message.
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc } from 'firebase/firestore';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('A disposable Firestore emulator is required.');
const env = await initializeTestEnvironment({ projectId: 'demo-chat-games', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
try {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore(), members = ['ana', 'ben', 'cem'];
    for (const t of [...members, 'dan']) await setDoc(doc(db, 'users', t), { role: 'teacher' });
    await setDoc(doc(db, 'chats', 'g'), { kind: 'group', members, roles: Object.fromEntries(members.map((k) => [k, 'teacher'])), names: {}, classId: null, lastAt: 1 });
    for (const [id, more] of [['open', { shareAnswers: true, blocks: 1 }], ['closed', { shareAnswers: false, blocks: 1 }], ['words', { blocks: 0 }]]) await setDoc(doc(db, 'chats', 'g', 'msgs', id), { by: 'ana', name: 'Ana', role: 'teacher', at: 1, text: 'x', ...more });
  });
  const as = (who) => env.authenticatedContext(who, { email: `${who}@example.com`, email_verified: true }).firestore();
  const at = (who, whose = who, msg = 'open') => doc(as(who), 'chats', 'g', 'msgs', msg, 'games', 'm1', 'plays', whose), all = (who, msg = 'open') => getDocs(collection(as(who), 'chats', 'g', 'msgs', msg, 'games', 'm1', 'plays'));
  const play = (by, more = {}) => ({ by, name: by, at: 5, s: 90, r: 3, of: 4, sec: 40, st: 2, goes: 1, ...more });

  await assertSucceeds(getDoc(at('ben')));
  await assertFails(all('ben')); // not before playing
  for (const bad of [{ s: -1 }, { s: 1.5 }, { s: 1000001 }, { r: 5 }, { r: -1 }, { of: 2000 }, { st: 4 }, { goes: 0 }, { sec: -1 }, { by: 'cem' }, { mark: 10 }, { name: 'x'.repeat(200) }]) await assertFails(setDoc(at('ben'), play('ben', bad)));
  await assertFails(setDoc(at('ben', 'cem'), play('cem')));
  await assertFails(setDoc(at('ana'), play('ana'))); // who sent it keeps no score
  await assertFails(setDoc(at('dan'), play('dan'))); // not in the chat
  await assertFails(setDoc(at('ben', 'ben', 'words'), play('ben')));
  await assertSucceeds(setDoc(at('ben'), play('ben')));
  const { st, ...plain } = play('cem'); void st; await assertSucceeds(setDoc(at('cem', 'cem', 'closed'), plain)); // a game with no stars
  await assertFails(setDoc(at('ben'), play('ben', { s: 200 }))); // another go has to count
  await assertFails(setDoc(at('ben'), play('ben', { s: 80, goes: 2 }))); // never worse
  await assertSucceeds(setDoc(at('ben'), play('ben', { s: 120, r: 4, goes: 2 })));
  await assertFails(deleteDoc(at('ben')));

  await assertSucceeds(all('ana')); await assertSucceeds(all('ben')); await assertFails(all('cem')); await assertFails(all('dan'));
  await assertSucceeds(all('ana', 'closed')); await assertFails(all('cem', 'closed')); await assertSucceeds(getDoc(at('cem', 'cem', 'closed'))); await assertFails(getDoc(at('ben', 'cem', 'closed')));
  console.log('Scores of minigames in messages are each person’s own, possible, and read like answers.');
} finally { await env.cleanup(); }
