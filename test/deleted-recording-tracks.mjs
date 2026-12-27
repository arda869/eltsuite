// The separate tracks of a recording deleted for good (scripts/recording-tracks.mjs), in the Firestore emulator:
// they go with it, and stay whenever anything at all still uses them.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assertFails, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { initializeApp } from '../functions/node_modules/firebase-admin/lib/esm/app/index.js';
import { getFirestore } from '../functions/node_modules/firebase-admin/lib/esm/firestore/index.js';
import { purgeFileBin, BIN_RETENTION_MS } from '../scripts/file-bin-cleanup.mjs';
import { purgeTracks, WAIT_MS } from '../scripts/recording-tracks.mjs';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('A disposable Firestore emulator is required.');
const projectId = process.env.TRACKS_TEST_PROJECT || process.env.GCLOUD_PROJECT || 'demo-tracks';
const env = await initializeTestEnvironment({ projectId, firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
initializeApp({ projectId });
const db = getFirestore(), T0 = 1_900_000_000_000, day = 864e5;
const here = async (path) => (await db.doc(path).get()).exists;
const mine = 'users/ada/media/';
const ref = (media, space = 'user:ada') => ({ id: media, name: 'Voice 1', classId: space, mediaId: media, len: 3, delay: 0 });
const project = (...refs) => JSON.stringify({ v: 1, project: { tracks: [] }, sources: refs });
const sound = async (col, id, more = {}, parts = 2) => {
  await db.doc(col + id).set({ kind: 'audio', title: id, parts, size: 0, ...more });
  for (let k = 0; k < parts; k++) await db.doc(`${col}${id}_p${(more.first ?? 0) + k}`).set({ part: k, data: 'AA' });
};
const track = (id, col = mine) => sound(col, id, { title: `${id} (track)` });
const row = (id, home, more = {}, uid = 'ada') => db.doc(`users/${uid}/archive/${id}`).set({ kind: 'audio', name: id, folder: '', size: 10, createdAt: 1, home, ...more });
const binned = { deletedAt: T0 - BIN_RETENTION_MS };
const whole = async (id, col = mine) => (await here(col + id)) && (await here(`${col}${id}_p0`)) && (await here(`${col}${id}_p1`));
const gone = async (id, col = mine) => !(await here(col + id)) && !(await here(`${col}${id}_p0`)) && !(await here(`${col}${id}_p1`));
const notes = async () => (await db.collection('trackBin').get()).size;

let done = 0;
const start = async () => {
  await env.clearFirestore();
  await db.doc('users/ada').set({ role: 'teacher' });
  await db.doc('users/ben').set({ role: 'teacher' });
  await db.doc('classes/a').set({ teacherId: 'ada', name: 'A' });
  await db.doc('classes/b').set({ teacherId: 'ben', name: 'B' });
  // One recording in the bin whose time is up, mixed from two tracks.
  await track('one'); await track('two');
  await sound(mine, 'rec', { project: project(ref('one'), ref('two')) });
  await row('r', { classId: 'user:ada', mediaId: 'rec' }, binned);
};
// The three visits of the clean-up: the recording goes, its tracks are marked, and later they go.
const first = async (now = T0) => { await purgeFileBin(db, null, now); return purgeTracks(db, now); };
const later = (now = T0 + WAIT_MS) => purgeTracks(db, now);
const check = async (name, run) => { await start(); await run(); done++; console.log('PASS', name); };

try {
  await check('they go with the recording, on the second visit and never before', async () => {
    assert.equal(await first(), 0);
    assert.ok(await gone('rec') && !(await here('users/ada/archive/r')));
    assert.ok(await whole('one') && await whole('two'));
    assert.equal(await later(T0 + WAIT_MS - 1), 0);
    assert.ok(await whole('one'));
    assert.equal(await later(), 2);
    assert.ok(await gone('one') && await gone('two'));
    assert.equal(await notes(), 0);
  });

  await check('a recording that isn’t being deleted keeps everything, and nothing already there is swept', async () => {
    await row('r', { classId: 'user:ada', mediaId: 'rec' }, { deletedAt: T0 - day });
    await track('left-behind'); // no recording has named it for years
    await first(); await later();
    assert.ok(await whole('rec') && await whole('one') && await whole('left-behind'));
    await row('r', { classId: 'user:ada', mediaId: 'rec' }, { deletedAt: T0 - day, purgeRequestedAt: T0 });
    await first(); await later();
    assert.ok(await gone('one') && await whole('left-behind'), 'only the tracks of what was deleted go');
  });

  // Everything that can still use a track. The other one goes all the same.
  const uses = {
    'another recording': () => sound(mine, 'other', { project: project(ref('one')) }),
    'another recording that is in the bin': async () => { await sound(mine, 'other', { project: project(ref('one')) }); await row('o', { classId: 'user:ada', mediaId: 'other' }, { deletedAt: T0 }); },
    'a copy in a class this teacher doesn’t teach': () => sound('classes/b/media/', 'copy', { project: project(ref('one')) }),
    'another teacher’s recording': () => sound('users/ben/media/', 'copy', { project: project(ref('one')) }),
    'a copy shared by a link': () => sound('shares/s/media/', 'copy', { project: project(ref('one')) }),
    'a recording kept with a file, such as flashcards or a PDF': () => sound('sharedDocs/f/media/', 'copy', { project: project(ref('one')) }),
    'a recording sent in a chat': () => sound('chats/c/media/', 'copy', { project: project(ref('one')) }),
    'a copy of a Resource Hub lesson': () => sound('resourceLessons/h/media/', 'copy', { project: project(ref('one')) }),
    'the tracks kept with a lesson’s listening': () => db.doc('classes/b/mediaScripts/x_tracks').set({ script: [], project: project(ref('one')) }),
    'a song it is a part of': () => sound(mine, 'song', { stems: { vocals: 'one', instrumental: 'else' } }),
    'a file of its own in My Files': () => row('own', { classId: 'user:ada', mediaId: 'one' }),
    'another teacher’s file': () => row('own', { classId: 'user:ben', mediaId: 'x' }, { copies: { b: 'one' } }, 'ben'),
    'a video being made': () => db.doc('users/ada/videoProjects/v').set({ project: { version: 1, assets: [{ id: 'media:user:ada/one' }], tracks: [] }, updatedAt: 1 }),
    'a lesson kept in My Files': async () => { await db.doc('sharedDocs/l').set({ owner: 'ada', kind: 'lesson' }); await db.doc('sharedDocs/l/tasks/t/private/body').set({ content: JSON.stringify([{ media: 'one' }]) }); },
    'a flashcard': async () => { await db.doc('sharedDocs/f').set({ owner: 'ada', kind: 'flashcards' }); await db.doc('sharedDocs/f/cards/c').set({ f: { sound: 'media:one' } }); },
    'a record nobody can read as a project': () => sound(mine, 'odd', { project: 'not a project, but it says one' }),
  };
  for (const [name, use] of Object.entries(uses)) await check(`kept for ${name}`, async () => {
    await use();
    await first(); await later(); await later(T0 + day);
    assert.ok(await whole('one'), 'the track that is still used');
    assert.equal((await db.doc(mine + 'one').get()).data().purgingAt, undefined, 'and it isn’t marked any more');
    assert.ok(await gone('two'), 'the one nothing uses');
    assert.equal(await notes(), 0);
  });

  await check('kept for a task in the class, where the recording was made in a class', async () => {
    const col = 'classes/a/media/';
    await track('c1', col); await track('c2', col);
    await sound(col, 'crec', { project: project(ref('c1', 'a'), ref('c2', 'a')) });
    await row('c', { classId: 'a', mediaId: 'crec' }, binned);
    await db.doc('classes/a/items/i/tasks/t').set({ content: { type: 'media', attrs: { media: 'c1' } } });
    await first(); await later();
    assert.ok(await whole('c1', col) && await gone('c2', col));
  });

  await check('the last recording that used a track takes it along', async () => {
    await sound(mine, 'other', { project: project(ref('one')) });
    await row('o', { classId: 'user:ada', mediaId: 'other' });
    await first(); await later();
    assert.ok(await whole('one'));
    await row('o', { classId: 'user:ada', mediaId: 'other' }, { deletedAt: T0, purgeRequestedAt: T0 });
    await first(T0 + day); await later(T0 + day + WAIT_MS);
    assert.ok(await gone('one'));
  });

  await check('two recordings with the same track, deleted together', async () => {
    await sound(mine, 'other', { project: project(ref('one')) });
    await row('o', { classId: 'user:ada', mediaId: 'other' }, binned);
    await first(); assert.equal(await later(), 2);
    assert.ok(await gone('one') && await gone('two'));
  });

  // Between the check and the delete.
  await check('a use that appears between the check and the delete keeps the track whole', async () => {
    await first();
    assert.ok((await db.doc(mine + 'one').get()).data().purgingAt);
    await sound(mine, 'new', { project: project(ref('one')) });
    assert.equal(await later(), 1);
    assert.ok(await whole('one') && await gone('two'));
    assert.equal((await db.doc(mine + 'one').get()).data().purgingAt, undefined);
  });
  await check('a track saved again since it was marked is left alone', async () => {
    await first();
    await track('one'); // the same sound put back: its record no longer has the mark
    await later();
    assert.ok(await whole('one') && await gone('two'));
  });

  await check('a run that stops half-way is finished by the next one', async () => {
    await first();
    const real = db.collection.bind(db);
    let broken = 0;
    const flaky = new Proxy(db, { get: (t, k) => {
      if (k === 'collection') return (name) => name !== 'users' ? real(name) : { doc: (u) => ({ collection: (c) => { const col = real('users').doc(u).collection(c); return { doc: (d) => d === 'one_p1' ? { delete: async () => { broken++; throw Error('connection lost'); } } : col.doc(d) }; } }) };
      const v = t[k]; return typeof v === 'function' ? v.bind(t) : v;
    } });
    await assert.rejects(purgeTracks(flaky, T0 + WAIT_MS), /connection lost/);
    assert.equal(broken, 1);
    assert.ok(await here(mine + 'one') && await here(mine + 'one_p1'), 'its record stays until its pieces are gone');
    assert.equal(await notes(), 1);
    assert.equal(await later(), 1);
    assert.ok(await gone('one'));
  });
  await check('a search that can’t be finished deletes nothing', async () => {
    await first();
    const flaky = new Proxy(db, { get: (t, k) => { if (k === 'collectionGroup') return (n) => { if (n === 'archive') throw Error('no index'); return t.collectionGroup(n); }; const v = t[k]; return typeof v === 'function' ? v.bind(t) : v; } });
    await assert.rejects(purgeTracks(flaky, T0 + WAIT_MS), /no index/);
    assert.ok(await whole('one') && await whole('two'));
    assert.equal(await later(), 2);
  });

  await check('a file’s own list of tracks: takes an edit left behind go too, and only tracks do', async () => {
    await track('old-take'); await sound(mine, 'another-recording');
    await sound('users/ben/media/', 'bens', { title: 'Ben (track)' }); await sound('classes/b/media/', 'theirs', { title: 'Theirs (track)' });
    await row('r', { classId: 'user:ada', mediaId: 'rec' }, { ...binned, tracks: [ref('old-take'), ref('another-recording'), ref('bens', 'user:ben'), ref('theirs', 'b'), { classId: '../x', mediaId: 'y' }, null] });
    await first(); await later();
    assert.ok(await gone('old-take') && await whole('another-recording'));
    assert.ok(await whole('bens', 'users/ben/media/') && await whole('theirs', 'classes/b/media/'), 'never in another teacher’s places');
  });

  await check('a song: the parts of its class copy go, those with files of their own stay', async () => {
    await sound(mine, 'sv', { title: 'Song · Vocals' }); await sound(mine, 'si', { title: 'Song · Sing-along backing' });
    await sound(mine, 'song', { stems: { vocals: 'sv', instrumental: 'si' } });
    await sound('classes/a/media/', 'song2', { stems: { vocals: 'cv', instrumental: 'ci' } });
    for (const k of ['cv', 'ci']) { await sound('classes/a/media/', k, { title: 'Song · ' + k }); await db.doc('classes/a/mediaScripts/' + k).set({ script: [] }); }
    await row('s1', { classId: 'user:ada', mediaId: 'sv' }); await row('s2', { classId: 'user:ada', mediaId: 'si' });
    await row('s', { classId: 'user:ada', mediaId: 'song' }, { ...binned, copies: { 'user:ada': 'song', a: 'song2' } });
    await first(); await later();
    assert.ok(await whole('sv') && await whole('si'));
    assert.ok(await gone('cv', 'classes/a/media/') && await gone('ci', 'classes/a/media/') && !(await here('classes/a/mediaScripts/cv')));
  });

  await check('a listening made with a lesson: its takes go with it, and its list of them', async () => {
    const col = 'classes/a/media/';
    await track('l_t0', col); await track('l_t1', col);
    await sound(col, 'l', { aiGenerated: true });
    await db.doc('classes/a/mediaScripts/l_tracks').set({ script: [], project: project(ref('l_t0', 'a'), ref('l_t1', 'a')) });
    await row('l', { classId: 'a', mediaId: 'l' }, binned);
    await first(); await later();
    assert.ok(await gone('l_t0', col) && await gone('l_t1', col) && !(await here('classes/a/mediaScripts/l_tracks')));
  });

  await check('the list of tracks to delete is closed to everyone', async () => {
    await first();
    const id = (await db.collection('trackBin').get()).docs[0].id, ada = env.authenticatedContext('ada').firestore();
    await assertFails(getDoc(doc(ada, 'trackBin', id)));
    await assertFails(setDoc(doc(ada, 'trackBin', 'x'), { space: 'user:ada', media: 'one', uid: 'ada', at: 1 }));
  });
  console.log(`${done} checks passed: the tracks of deleted recordings.`);
} finally { await env.cleanup(); }
process.exit(0);
