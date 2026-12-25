// A minigame's link (functions/minigames/link.js): who can turn one on, exactly what a player without an account
// gets, how results are kept and read, and that it closes when it should.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, where } from 'firebase/firestore';
import { KEEP_MS, MAX_PLAYS, MOST, clearTeacherMinigames, cleanResult, keyOf, minigameLinkService, minigamePlayService, placeOf, shareId, tidyMinigameLinks } from '../functions/minigames/link.js';
import { forGuest, gameIn } from '../functions/minigames/play.js';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('A disposable Firestore emulator is required.');
const projectId = process.env.GCLOUD_PROJECT || 'demo-minigame-link';
const env = await initializeTestEnvironment({ projectId, firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
const deps = createRequire(new URL('../functions/package.json', import.meta.url));
const { initializeApp, deleteApp } = deps('firebase-admin/app');
const { getFirestore } = deps('firebase-admin/firestore');
const app = initializeApp({ projectId }, 'minigame-link'), db = getFirestore(app);
const auth = uid => ({ uid, token: {} });
const fails = (code, promise) => assert.rejects(promise, e => e?.code === code, `should be refused as ${code}`);
const link = (uid, data) => minigameLinkService(db, auth(uid), data);
const play = (data, ip = '') => minigamePlayService(db, data, ip);
const T = 'mg-teacher', CO = 'mg-co', OTHER = 'mg-other', L = 'mg-learner', DAY = 864e5;

const words = [{ w: 'library', c: 'You can borrow books here.', secret: 'x' }, { w: ' station ', c: 'You catch a train here.' }, { w: 'half', c: '' }];
const mini = { game: 'bridge', title: '', items: words, teacherNote: 'Not for learners', settings: { time: 0, lives: 3, shuffle: true, sound: true, note: 'private' }, sounds: [{ say: 'library', audioId: 'snd1', by: 'voice' }, { say: 'taken out', audioId: 'snd2', by: 'own' }, { say: 'station', audioId: '../../users/x', by: 'own' }] };
const result = { score: 120, right: 1, total: 2, seconds: 41, missed: ['station'] };
const id = n => `play_${String(n).padStart(12, '0')}`;

try {
  for (const [uid, role] of [[T, 'teacher'], [CO, 'teacher'], [OTHER, 'teacher'], [L, 'learner']]) await db.doc(`users/${uid}`).set({ role, displayName: 'Sam Reed Private' });
  await db.doc('sharedDocs/game').set({ owner: T, ownerName: 'Sam Reed Private', kind: 'minigame', title: 'Town words', mini, members: { [CO]: { role: 'edit' } }, memberIds: [CO] });
  await db.doc('sharedDocs/notes').set({ owner: T, kind: 'doc', title: 'Private notes', members: {}, memberIds: [] });
  await db.doc('sharedDocs/empty').set({ owner: T, kind: 'minigame', title: '', mini: { ...mini, items: [] }, members: {}, memberIds: [] });
  for (const s of ['snd1', 'snd2', 'other']) await db.doc(`sharedDocs/game/media/${s}`).set({ data: `data:audio/mpeg;base64,${s}`, type: 'audio/mpeg' });

  // ---- who can turn it on
  await fails('unauthenticated', minigameLinkService(db, null, { action: 'on', docId: 'game' }));
  await fails('permission-denied', minigameLinkService(db, { uid: T, token: { proxyBy: 'x' } }, { action: 'on', docId: 'game' }));
  for (const uid of [CO, OTHER, L]) await fails('permission-denied', link(uid, { action: 'on', docId: 'game' }));
  await fails('permission-denied', link(T, { action: 'on', docId: 'notes' }));
  await fails('permission-denied', link(T, { action: 'on', docId: 'nothing' }));
  await fails('failed-precondition', link(T, { action: 'on', docId: 'empty' }));
  for (const bad of [{}, { docId: '../x' }, { docId: 'game', classId: 'c' }, { classId: 'c', itemId: 'i' }]) await fails('invalid-argument', link(T, { action: 'on', ...bad }));
  assert.equal((await db.collection('miniShares').get()).size, 0, 'a refused request leaves nothing behind');
  const { code } = await link(T, { action: 'on', docId: 'game' });
  assert.match(code, /^[2-9a-z]{12}$/);
  assert.equal((await link(T, { action: 'on', docId: 'game' })).code, code, 'turned on again, it is the same link, so printed codes keep working');

  // ---- what a player gets: the game and nothing else
  const open = await play({ action: 'open', code });
  assert.deepEqual(open, { game: 'bridge', title: 'Town words', items: [{ w: 'library', c: 'You can borrow books here.' }, { w: 'station', c: 'You catch a train here.' }], settings: { time: 0, lives: 3, shuffle: true, sound: true }, sounds: [{ say: 'library', audioId: 'snd1', by: 'voice' }] });
  for (const bad of ['', 'aaaaaaaaaaaa', code.toUpperCase(), code.slice(1), null, { a: 1 }]) await fails('not-found', play({ action: 'open', code: bad }));
  assert.deepEqual(await play({ action: 'sound', code, id: 'snd1' }), { data: 'data:audio/mpeg;base64,snd1' });
  for (const bad of ['snd2', 'other', '../../users/x', 'snd1/x', null]) await fails('not-found', play({ action: 'sound', code, id: bad }));
  await db.doc('sharedDocs/game/media/snd1').update({ data: 'data:text/html;base64,x' });
  await fails('not-found', play({ action: 'sound', code, id: 'snd1' }));

  // ---- a result
  assert.deepEqual(await play({ action: 'name', name: '  Mia   K ' }), { name: 'Mia K' });
  await fails('invalid-argument', play({ action: 'name', name: '  ' }));
  assert.deepEqual(await play({ action: 'finish', code, name: 'Mia', play: id(1), result }), { kept: true });
  await play({ action: 'finish', code, name: 'Mia', play: id(1), result: { ...result, score: 999 } });
  const rows = (await db.collection('miniPlays').get()).docs.map(d => d.data());
  assert.equal(rows.length, 1, 'sent twice, it counts once');
  assert.equal(rows[0].score, 120);
  assert.deepEqual(Object.keys(rows[0]).sort(), ['at', 'deleteAt', 'missed', 'name', 'owner', 'right', 'score', 'seconds', 'share', 'total'], 'nothing else is kept: no address, no device');
  assert.equal(rows[0].deleteAt - rows[0].at, KEEP_MS);
  assert.deepEqual(cleanResult({ score: 1e12, right: 99, total: 99, seconds: -4, missed: ['station', 'station', '<b>', 7, 'x'.repeat(9999)] }, open), { score: 1_000_000, right: 8, total: 8, seconds: 0, missed: ['station'] });
  for (const bad of [{ name: '' }, { play: 'short' }, { play: '../../../../../../x' }, { result: null }]) await fails('invalid-argument', play({ action: 'finish', code, name: 'Mia', play: id(2), result, ...bad }));

  // ---- who reads them
  const as = uid => env.authenticatedContext(uid, { email: `${uid}@example.com` }).firestore(), mine = (d, c, uid) => getDocs(query(collection(d, c), where('owner', '==', uid)));
  const share = shareId({ docId: 'game' });
  for (const c of ['miniShares', 'miniPlays']) {
    await assertSucceeds(mine(as(T), c, T));
    assert.equal((await getDocs(query(collection(as(T), 'miniPlays'), where('owner', '==', T), where('share', '==', share)))).size, 1);
    for (const d of [as(CO), as(OTHER), as(L), env.unauthenticatedContext().firestore()]) { await assertFails(mine(d, c, T)); await assertFails(getDocs(collection(d, c))); }
    await assertFails(setDoc(doc(as(T), c, share), { owner: T })); await assertFails(deleteDoc(doc(as(T), c, share)));
  }
  await assertFails(getDoc(doc(as(T), 'miniLimits', 'x')));
  await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'sharedDocs', 'game')));

  // ---- it closes at once
  const closed = async (why, shut, reopen) => {
    await shut(); await fails('not-found', play({ action: 'open', code })); await fails('not-found', play({ action: 'finish', code, name: 'Mia', play: id(3), result })); await fails('not-found', play({ action: 'sound', code, id: 'snd1' }));
    await reopen(); assert.equal((await play({ action: 'open', code })).title, 'Town words', `open again after: ${why}`);
  };
  const file = db.doc('sharedDocs/game'), account = db.doc(`accounts/${T}`);
  await closed('in the bin', () => file.update({ deletedAt: Date.now() }), () => file.update({ deletedAt: 0 }));
  await closed('the account is going', () => account.set({ deletionRequested: true }), () => account.delete());
  await closed('the account is paused', () => account.set({ suspended: true }), () => account.delete());
  await closed('somebody else’s file now', () => file.update({ owner: OTHER }), () => file.update({ owner: T }));
  await fails('permission-denied', link(OTHER, { action: 'off', docId: 'game' }));
  await link(T, { action: 'off', docId: 'game' });
  await fails('not-found', play({ action: 'open', code }));
  assert.equal((await db.collection('miniPlays').get()).size, 1, 'turning the link off keeps its results');
  const next = (await link(T, { action: 'on', docId: 'game' })).code;
  assert.notEqual(next, code, 'a new link is a new code');
  await fails('not-found', play({ action: 'open', code }));
  assert.equal((await db.doc(`miniShares/${share}`).get()).get('code'), next);

  // ---- a game in a class lesson, and in a lesson file
  const node = (gid, extra = {}) => ({ type: 'doc', content: [{ type: 'paragraph' }, { type: 'box', content: [{ type: 'minigame', attrs: { id: gid, mini: { ...mini, title: 'In a lesson', ...extra } } }] }] });
  assert.equal(gameIn(node('g1'), 'g1').title, 'In a lesson'); assert.equal(gameIn(node('g1'), 'g2'), null);
  assert.equal(gameIn({ type: 'x', attrs: { id: 'g', game: 'maze', items: [] } }, 'g').game, 'maze');
  await db.doc('classes/cls').set({ teacherId: T, status: 'active', coTeachers: { [CO]: { role: 'co' } } });
  await db.doc(`classes/cls/members/${L}`).set({ learnerId: 'L1' });
  await db.doc('classes/cls/items/les').set({ title: 'Lesson', locked: false });
  const task = db.doc('classes/cls/items/les/tasks/t1'); await task.set({ kind: 'task', title: 'Private task title', content: node('g1') });
  await db.doc('classes/cls/media/snd1').set({ data: 'data:audio/mpeg;base64,cls' });
  const at = { classId: 'cls', itemId: 'les', taskId: 't1', gameId: 'g1' };
  assert.equal(keyOf(placeOf(at)), 'class/cls/les/t1/g1');
  for (const uid of [OTHER, L]) await fails('permission-denied', link(uid, { action: 'on', ...at }));
  await fails('permission-denied', link(T, { action: 'on', ...at, gameId: 'g2' }));
  const lesson = (await link(CO, { action: 'on', ...at })).code;
  assert.equal((await link(T, { action: 'on', ...at })).code, lesson, 'one link for everyone who teaches the class');
  assert.equal((await play({ action: 'open', code: lesson })).title, 'In a lesson');
  assert.deepEqual(await play({ action: 'sound', code: lesson, id: 'snd1' }), { data: 'data:audio/mpeg;base64,cls' });
  await task.update({ locked: true }); await fails('failed-precondition', play({ action: 'open', code: lesson })); await task.update({ locked: false });
  await task.update({ restricted: true, content: null }); await task.collection('private').doc('body').set({ content: node('g1') });
  assert.equal((await play({ action: 'open', code: lesson })).items.length, 2, 'a task for some learners keeps its game apart');
  await db.doc('classes/cls').update({ status: 'deleted' }); await fails('not-found', play({ action: 'open', code: lesson })); await db.doc('classes/cls').update({ status: 'active' });
  await db.doc('classes/cls').update({ coTeachers: {} }); await fails('not-found', play({ action: 'open', code: lesson }));
  await db.doc('sharedDocs/lesson').set({ owner: T, kind: 'lesson', title: 'A lesson file', members: {}, memberIds: [] }); await db.doc('sharedDocs/lesson/tasks/t1').set({ content: node('g1') });
  assert.equal((await play({ action: 'open', code: (await link(T, { action: 'on', docId: 'lesson', taskId: 't1', gameId: 'g1' })).code })).title, 'In a lesson');

  // ---- limits
  let refused = 0; for (let n = 0; n < MOST.open + 60; n++) await play({ action: 'open', code: 'aaaaaaaaaaaa' }, '203.0.113.9').catch(e => { if (e.code === 'resource-exhausted') refused++; });
  assert.ok(refused > 0, 'guessing at codes runs out');
  assert.ok(!(await db.collection('miniLimits').get()).docs.some(d => JSON.stringify([d.id, d.data()]).includes('203.0')), 'an address is never kept as it is');
  assert.equal((await play({ action: 'open', code: next }, '203.0.113.10')).title, 'Town words', 'another address is not held up');
  for (let from = 0; from < MAX_PLAYS; from += 400) { const b = db.batch(); for (let n = from; n < Math.min(MAX_PLAYS, from + 400); n++) b.set(db.doc(`miniPlays/fill${n}`), { share, owner: T, name: 'Sam', ...result, at: 1, deleteAt: Date.now() + DAY }); await b.commit(); }
  assert.deepEqual(await play({ action: 'finish', code: next, name: 'Late', play: id(9), result }), { kept: false }, 'one game never fills the database');
  await link(T, { action: 'clear', docId: 'game' });
  assert.equal((await db.collection('miniPlays').where('share', '==', share).get()).size, 0, 'the teacher can delete every result');
  assert.equal((await play({ action: 'open', code: next })).title, 'Town words', 'the link is still on');

  // ---- every day
  await play({ action: 'finish', code: next, name: 'Old', play: id(10), result }); await play({ action: 'finish', code: next, name: 'New', play: id(11), result });
  await db.doc(`miniPlays/${share}_${id(10)}`).update({ deleteAt: Date.now() - 1 });
  await db.doc('miniLimits/old').set({ from: Date.now() - 2 * DAY, count: 1 });
  const lessonShare = shareId(placeOf(at)); await db.doc('miniPlays/orphan').set({ share: lessonShare, owner: CO, name: 'Ana', at: 1, deleteAt: Date.now() + DAY }); await task.delete();
  await tidyMinigameLinks(db);
  assert.deepEqual((await db.collection('miniPlays').get()).docs.map(d => d.get('name')), ['New'], 'after 30 days a result goes, and a deleted game takes its own');
  assert.equal((await db.doc(`miniShares/${lessonShare}`).get()).exists, false);
  assert.equal((await db.doc('miniLimits/old').get()).exists, false);
  assert.equal((await play({ action: 'open', code: next })).title, 'Town words');

  // ---- the account goes
  await db.doc('miniShares/elsewhere').set({ owner: OTHER, key: 'doc/x', docId: 'x', code: 'bbbbbbbbbbbb' }); await db.doc('miniPlays/elsewhere').set({ owner: OTHER, share: 'elsewhere', deleteAt: Date.now() + DAY });
  await clearTeacherMinigames(db, T);
  for (const c of ['miniShares', 'miniPlays']) assert.deepEqual((await db.collection(c).get()).docs.map(d => d.id), ['elsewhere'], 'the account takes its own links and results, and only those');
  assert.equal(forGuest({}, null).items.length, 0);
  // What each game needs goes out, and only that.
  const odd = forGuest({ game: 'odd', items: [{ w: 'ham, *cup, egg', c: '', p: ['', 'media:pic1', 'javascript:x'], note: 'x' }], settings: { each: 20, why: 1, frame: 'x' }, look: 'young' }, 'Odd', 'adult');
  assert.deepEqual(odd, { game: 'odd', title: 'Odd', items: [{ w: 'ham, *cup, egg', c: '', p: ['', 'media:pic1', ''] }], settings: { each: 20, why: 1 }, look: 'young' });
  // The look the teacher chose goes with it, whatever the class usually has; one we don't know is the class's.
  for (const [look, usual, is] of [['simple', 'young', 'simple'], ['simple', 'adult', 'simple'], ['adult', 'young', 'adult'], [undefined, 'young', 'young'], ['neon', 'adult', 'adult']]) assert.equal(forGuest({ game: 'odd', items: [{ w: 'ham, *cup, egg', c: '' }], look }, 'Odd', usual).look, is);
  assert.equal(forGuest({ game: 'missing', items: [{ w: 'keys', c: '' }], settings: { frame: 'The … has gone.' } }, '', 'adult').settings.frame, 'The … has gone.');
  assert.equal(forGuest({ game: 'popup', items: [{ w: 'keys', c: '' }] }, '').items.length, 0, 'a word game needs its clue');
  assert.deepEqual(cleanResult({ score: 1, right: 0, total: 3, seconds: 9, missed: ['is', 'cup', 'She lives here.', 'something else'] }, { items: [{ w: 'is | are' }, { w: 'ham, *cup, egg' }, { w: 'She lives here. / Here she lives.' }] }).missed, ['is', 'cup', 'She lives here.']);
  console.log('Minigame links: made and closed by the server, a player gets the game only, results read by their teacher.');
} finally { await env.cleanup(); await deleteApp(app); }
