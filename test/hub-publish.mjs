// The release publishing prepared worksheets to the Resource Hub (scripts/hub-publish.mjs), against disposable
// Firestore and Auth emulators, and compared with the app's own Load a prepared lesson and Publish, run as the
// owner through the real rules.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { bundleApp } from '../scripts/hub-publish/bundle.mjs';

const projectId = process.env.GCLOUD_PROJECT;
if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST || !projectId?.startsWith('demo-')) throw Error('Disposable Firestore and Auth emulators are required.');
const deps = createRequire(new URL('../functions/package.json', import.meta.url));
const { initializeApp, deleteApp } = deps('firebase-admin/app'), { getFirestore } = deps('firebase-admin/firestore'), { getAuth } = deps('firebase-admin/auth');
const env = await initializeTestEnvironment({ projectId, firestore: { rules: await readFile('firestore.rules', 'utf8') } });
const firebase = initializeApp({ projectId }), db = getFirestore(firebase), auth = getAuth(firebase);
// Inside the project, so the bundle finds firebase/firestore: the same copy the test environment uses.
const work = await mkdtemp(join(process.cwd(), 'test/.hub-publish-'));
// The checks below work with the first three worksheets; every file in the folder is published once, further down.
const OWNER = 'owner1', ALL = (await readdir('resource-hub/prepared')).filter(name => name.endsWith('.json')).sort(), FILES = ALL.slice(0, 3);
const [ONE, TWO, THREE] = FILES;
const everything = Object.fromEntries(await Promise.all(ALL.map(async file => [file, JSON.parse(await readFile('resource-hub/prepared/' + file, 'utf8'))])));
const original = Object.fromEntries(FILES.map(file => [file, everything[file]]));

const run = (args = ['--publish'], extra = {}) => new Promise(resolve => execFile(process.execPath, ['scripts/hub-publish.mjs', `--list=${work}/publish.json`, `--folder=${work}`, ...args], { env: { ...process.env, GITHUB_ACTIONS: '', ...extra } }, (error, stdout, stderr) => resolve({ code: error?.code ?? 0, out: stdout + stderr })));
const files = async (map, list = Object.keys(map)) => { for (const [file, data] of Object.entries(map)) await writeFile(join(work, file), typeof data === 'string' ? data : JSON.stringify(data)); await writeFile(join(work, 'publish.json'), JSON.stringify({ publish: list })); };
const changed = (file, change) => { const copy = structuredClone(original[file]); change(copy); return copy; };
/** Every document, by path. */
async function all() {
  const rows = {};
  const visit = async list => { for (const col of list) for (const ref of await col.listDocuments()) { const snap = await ref.get(); if (snap.exists) rows[ref.path] = { data: snap.data(), at: `${snap.updateTime.seconds}.${snap.updateTime.nanoseconds}` }; await visit(await ref.listCollections()); } };
  await visit(await db.listCollections());
  return rows;
}
const under = (rows, start) => Object.keys(rows).filter(path => path.startsWith(start) && path.split('/').length === start.split('/').length);
const fresh = async () => { await env.clearFirestore(); await db.doc(`users/${OWNER}`).set({ role: 'teacher', displayName: 'Arda' }); await db.doc(`accounts/${OWNER}`).set({ suspended: false }); await db.doc('sharedDocs/other').set({ owner: 'someone', title: 'What would you do?', kind: 'lesson', memberIds: [], members: {} }); };
const release = async file => (await db.doc(`resourceHubReleases/${file.slice(0, -5)}`).get()).data();
const editions = async id => (await db.collection(`resourceHubPublished/${id}/editions`).get()).size;
let checks = 0;
const test = async (name, work) => { await fresh(); await files(original); await work(); checks++; console.log('PASS', name); };

try {
  // The app's code with the web database, for the comparison and for what the owner does by hand.
  await bundleApp(join(work, 'web.mjs'), { firestore: 'web' });
  const email = /OWNER_EMAIL = '([^']+)'/.exec(await readFile('src/lib/phonAudio.ts', 'utf8'))[1];
  const ownerDb = globalThis.hubPublishDb = env.authenticatedContext(OWNER, { email, email_verified: true }).firestore();
  const web = await import(pathToFileURL(join(work, 'web.mjs')));
  await auth.createUser({ uid: OWNER, email, emailVerified: true, displayName: 'Arda' }).catch(error => { if (error.code !== 'auth/uid-already-exists') throw error; });
  const asOwner = () => { web.signIn(OWNER); return web; };
  const byHand = async (prepared, publish) => { const app = asOwner(); const draft = await app.loadPreparedLesson(app.parsePreparedLesson(JSON.stringify(prepared)), { uid: OWNER, name: 'Arda' }); return publish ? (await app.publishFromLesson(draft, draft.revision, OWNER)).draft : draft; };
  const read = async path => { const { getDoc, doc } = await import('firebase/firestore'); return (await getDoc(doc(ownerDb, path))).data(); };

  await test('a rehearsal is the default and writes nothing', async () => {
    const before = await all();
    for (const args of [[], ['--dry-run'], ['--publish', '--dry-run']]) {
      const { code, out } = await run(args);
      assert.equal(code, 0, out); assert.equal(out.match(/would be published/g)?.length, 3, out);
    }
    assert.deepEqual(await all(), before);
  });

  await test('a real run needs the deploy workflow or the emulator', async () => {
    const none = { FIRESTORE_EMULATOR_HOST: '', FIREBASE_AUTH_EMULATOR_HOST: '', GOOGLE_APPLICATION_CREDENTIALS: '' };
    for (const extra of [none, { ...none, GITHUB_ACTIONS: 'true', GITHUB_WORKFLOW: 'Deploy to Firebase', GITHUB_REF: 'refs/heads/other' }, { ...none, GITHUB_ACTIONS: 'true', GITHUB_WORKFLOW: 'PR checks', GITHUB_REF: 'refs/heads/main' }]) {
      const { code, out } = await run(['--publish'], extra);
      assert.equal(code, 1); assert.match(out, /only in the deploy workflow/);
    }
    const mixed = await run(['--publish'], { FIREBASE_AUTH_EMULATOR_HOST: '' });
    assert.equal(mixed.code, 1); assert.match(mixed.out, /must be on this computer/);
  });

  await test('the first run publishes every file, the second changes nothing', async () => {
    const before = await all();
    const first = await run();
    assert.equal(first.code, 0, first.out); assert.equal(first.out.match(/: published\./g)?.length, 3, first.out);
    assert.ok(!first.out.includes(email) && !first.out.includes('@'), 'the log has an address');
    const rows = await all();
    for (const path of Object.keys(before)) assert.deepEqual(rows[path], before[path], `${path} changed`);
    const added = Object.keys(rows).filter(path => !before[path]).map(path => path.split('/').filter((_, index) => index % 2 === 0).join('/'));
    assert.deepEqual(Object.fromEntries([...new Set(added)].sort().map(kind => [kind, added.filter(item => item === kind).length])), {
      fileNamespaces: 1, resourceHubDrafts: 3, resourceHubNumberClaims: 3, resourceHubPublic: 3, resourceHubPublished: 3, 'resourceHubPublished/editions': 3, resourceHubReleases: 3,
      sharedDocs: 3, 'sharedDocs/taskNotes': 3, 'sharedDocs/tasks': FILES.reduce((sum, file) => sum + original[file].lesson.tasks.length, 0),
    });
    for (const file of FILES) {
      const mark = await release(file), edition = rows[`resourceHubPublished/${mark.resourceId}`].data, draft = rows[`resourceHubDrafts/${mark.resourceId}`].data;
      assert.equal(edition.publishedBy, OWNER); assert.equal(edition.title, original[file].hub.title); assert.equal(draft.sourceFile, mark.lessonId);
      const lesson = rows[`sharedDocs/${mark.lessonId}`].data;
      assert.equal(lesson.owner, OWNER); assert.equal(lesson.ownerName, 'Arda'); assert.equal(lesson.mode, file === TWO ? 'online' : 'printouts');
      assert.ok(lesson.createdAt.toMillis() > Date.now() - 60_000);
      // Publishing shows “The lesson has changed since you published it” when these differ.
      const app = asOwner(); assert.equal(draft.sourceHash, app.sectionsHash((await app.sectionsFromLesson(mark.lessonId)).sections));
    }
    const second = await run();
    assert.equal(second.code, 0); assert.equal(second.out.match(/Nothing to do/g)?.length, 3, second.out);
    assert.deepEqual(await all(), rows);
  });

  await test('what it writes is what the app’s own load and publish writes', async () => {
    /** The documents of one worksheet, with made-up ids by their place and times left out. */
    const tidy = (rows, resourceId, lessonId) => {
      const names = new Map([[resourceId, 'RESOURCE'], [lessonId, 'LESSON']]);
      Object.entries(rows).filter(([path]) => path.startsWith(`sharedDocs/${lessonId}/tasks/`)).sort(([, a], [, b]) => a.data.order - b.data.order).forEach(([path], index) => names.set(path.split('/')[3], `TASK${index + 1}`));
      const own = Object.entries(rows).filter(([path, { data }]) => path.includes(resourceId) || path.includes(lessonId) || data.resourceId === resourceId).filter(([path]) => !path.startsWith('resourceHubReleases/'));
      let text = JSON.stringify(own.map(([path, { data }]) => [path, data]).sort(([a], [b]) => a < b ? -1 : 1), (key, value) => {
        if (['createdAt', 'updatedAt', 'publishedAt'].includes(key)) { assert.ok(value, `${key} has no time`); return 'TIME'; }
        if (key === 'docKey') { assert.match(value, /^f[a-z0-9]{8,}$/); return 'KEY'; }
        if (key === 'sourceHash') { assert.match(value, /^\d+-[a-z0-9]+$/); return 'HASH'; }
        return value && typeof value === 'object' && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a < b ? -1 : 1)) : value;
      });
      for (const [id, name] of names) text = text.replaceAll(id, name);
      return JSON.parse(text).sort(([a], [b]) => a < b ? -1 : 1);
    };
    const made = await run(); assert.equal(made.code, 0, made.out);
    const released = await all(), marks = Object.fromEntries(await Promise.all(FILES.map(async file => [file, await release(file)])));
    await fresh();
    for (const file of FILES) {
      const draft = await byHand(original[file], true);
      const hand = tidy(await all(), draft.id, draft.sourceFile), ours = tidy(released, marks[file].resourceId, marks[file].lessonId);
      assert.ok(hand.length >= 8); assert.deepEqual(ours, hand);
    }
  });

  await test('a run that stops halfway leaves nothing half made, and the next one finishes', async () => {
    const before = await all();
    const stopped = await run(['--publish'], { HUB_PUBLISH_TEST_STOP: '1' });
    assert.equal(stopped.code, 1); assert.match(stopped.out, /ERROR: .*Stopped for a test/); assert.deepEqual(await all(), before);
    // Stopped after the first file.
    await files(original, [ONE]); assert.equal((await run()).code, 0);
    await files(original); const next = await run();
    assert.equal(next.code, 0); assert.equal(next.out.match(/Nothing to do/g)?.length, 1); assert.equal(next.out.match(/: published\./g)?.length, 2);
    const rows = await all();
    assert.equal(under(rows, 'resourceHubPublished/').length, 3); assert.equal(under(rows, 'sharedDocs/').length, 4); assert.equal(under(rows, 'resourceHubDrafts/').length, 3);
  });

  await test('two runs at once make one of each', async () => {
    await Promise.all([run(), run()]); await run();
    const rows = await all();
    assert.equal(under(rows, 'resourceHubPublished/').length, 3); assert.equal(under(rows, 'sharedDocs/').length, 4);
  });

  await test('what the owner loaded or published by hand is left alone', async () => {
    await byHand(original[ONE], true); await byHand(original[TWO], false);
    // The same title under another number, with its draft from the old editor gone.
    await db.doc('resourceHubPublished/old').set({ id: 'old', collectionId: 'otg', number: '009', title: 'When can we meet', sections: [] });
    const before = await all(), { code, out } = await run();
    assert.equal(code, 0); assert.deepEqual(await all(), before);
    assert.match(out, /What would you do.*left alone\. The Resource Hub already has one/); assert.match(out, /Have you ever.*left alone\. There is already a draft/); assert.match(out, /When can we meet.*left alone\. The Resource Hub already has one/);
  });
  await test('a lesson with the same title in My Files, or a number in use, is left alone; one in the bin is not in the way', async () => {
    await db.doc('sharedDocs/mine').set({ owner: OWNER, title: 'What would you do?', kind: 'lesson', memberIds: [] });
    await db.doc('sharedDocs/bin').set({ owner: OWNER, title: 'When can we meet?', kind: 'lesson', memberIds: [], deletedAt: 5 });
    await db.doc('resourceHubNumberClaims/upr-002').set({ resourceId: 'x', collectionId: 'upr', number: '002' });
    const { out } = await run();
    assert.match(out, /What would you do.*left alone\. My Files already has/); assert.match(out, /Have you ever.*left alone\. Its number already/); assert.match(out, /When can we meet.*: published\./);
    assert.equal((await db.collection('resourceHubPublished').get()).size, 1);
  });

  const newer = changed(THREE, data => { data.hub.summary = 'A new summary.'; delete data.hub.leadIn; data.lesson.tasks[0].instructions = 'Work with a partner.'; delete data.lesson.tasks[0].notes; data.lesson.tasks[1].notes = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'New notes.' }] }] }; });
  await test('a changed file becomes a new edition of the same worksheet, once', async () => {
    await run(); const first = await release(THREE);
    const app = asOwner(); await db.doc(`resourceHubPublic/${first.resourceId}`).update({ open: true, homeAt: 77 }); // the tick boxes in Publishing
    await db.doc(`sharedDocs/${first.lessonId}`).update({ path: 'Hub' }); // moved to a folder
    await files({ ...original, [THREE]: newer });
    const before = await all();
    assert.match((await run([])).out, /When can we meet.*would be published again/); assert.deepEqual(await all(), before);
    const { code, out } = await run(); assert.equal(code, 0, out); assert.match(out, /When can we meet.*published a new edition\./); assert.equal(out.match(/Nothing to do/g)?.length, 2);
    const second = await release(THREE), edition = (await db.doc(`resourceHubPublished/${first.resourceId}`).get()).data();
    assert.equal(second.resourceId, first.resourceId); assert.equal(second.lessonId, first.lessonId); assert.deepEqual(second.taskIds, first.taskIds); assert.ok(second.edition > first.edition);
    assert.equal(edition.summary, 'A new summary.'); assert.ok(!('leadIn' in edition)); assert.equal(edition.sections[0].instructions, 'Work with a partner.');
    // Every task, with the notes after the two versions they belong to.
    const audiences = newer.lesson.tasks.map(() => 'learner'); audiences.splice(2, 0, 'teacher');
    assert.deepEqual(edition.sections.map(section => section.audience), audiences); assert.match(JSON.stringify(edition.sections[2]), /New notes/); assert.equal(await editions(first.resourceId), 2);
    const lesson = (await db.doc(`sharedDocs/${first.lessonId}`).get()).data(); assert.equal(lesson.path, 'Hub'); assert.equal(lesson.docKey, before[`sharedDocs/${first.lessonId}`].data.docKey);
    const card = (await db.doc(`resourceHubPublic/${first.resourceId}`).get()).data(); assert.equal(card.open, true); assert.equal(card.homeAt, 77); assert.equal(card.sections.length, audiences.length);
    const draft = (await db.doc(`resourceHubDrafts/${first.resourceId}`).get()).data(); assert.equal(draft.sourceHash, app.sectionsHash((await app.sectionsFromLesson(first.lessonId)).sections));
    const rows = await all(); assert.equal(under(rows, 'sharedDocs/').length, 4);
    assert.equal((await run()).out.match(/Nothing to do/g)?.length, 3); assert.deepEqual(await all(), rows);
  });

  await test('a changed file with more tasks has them all, in order, as if it were published for the first time', async () => {
    const shape = async file => { const edition = (await db.doc(`resourceHubPublished/${(await release(file)).resourceId}`).get()).data(); return edition.sections.map(({ audience, title, instructions, version, content }) => ({ audience, title, instructions, version, content: JSON.stringify(content) })); };
    const LONGER = FILES.filter(file => original[file].lesson.tasks.length > 2); assert.ok(LONGER.length);
    await run(); const straight = {}; for (const file of LONGER) straight[file] = await shape(file);
    await fresh(); await files({ ...original, ...Object.fromEntries(LONGER.map(file => [file, changed(file, data => { data.lesson.tasks.splice(2); })])) }); await run();
    await files(original); const { code, out } = await run(); assert.equal(code, 0, out); assert.equal(out.match(/published a new edition/g)?.length, LONGER.length, out);
    for (const file of LONGER) assert.deepEqual(await shape(file), straight[file], file);
  });

  const { doc, updateDoc } = await import('firebase/firestore');
  const owns = path => doc(ownerDb, path);
  for (const [name, edit, says] of [
    ['a task edited in My Files', mark => updateDoc(owns(`sharedDocs/${mark.lessonId}/tasks/${mark.taskIds[0]}`), { title: 'My own title' }), /lesson in My Files was edited/],
    ['notes edited in My Files', mark => updateDoc(owns(`sharedDocs/${mark.lessonId}/taskNotes/${mark.taskIds[0]}`), { text: 'Mine', doc: null }), /lesson in My Files was edited/],
    ['details edited in Publishing', async mark => { const draft = await read(`resourceHubDrafts/${mark.resourceId}`); await updateDoc(owns(`resourceHubDrafts/${mark.resourceId}`), { summary: 'Mine', revision: draft.revision + 1 }); }, /details in Publishing were edited/],
    ['published again by hand', async mark => { const app = asOwner(), draft = await app.getResourceDraft(mark.resourceId); await app.publishFromLesson(draft, draft.revision, OWNER); }, /published it again by hand/],
    ['the lesson put in the bin', mark => updateDoc(owns(`sharedDocs/${mark.lessonId}`), { deletedAt: Date.now() }), /lesson in My Files was deleted/],
  ]) await test(`a changed file never replaces ${name}`, async () => {
    await run(); await edit(await release(THREE));
    assert.equal((await run()).out.match(/Nothing to do/g)?.length, 3);
    await files({ ...original, [THREE]: newer });
    const before = await all(), { code, out } = await run();
    assert.equal(code, 0); assert.match(out, says); assert.deepEqual(await all(), before);
  });
  await test('a changed file with fewer tasks, or another number, is left alone', async () => {
    await run();
    await files({ ...original, [TWO]: changed(TWO, data => { data.lesson.tasks.pop(); }), [THREE]: changed(THREE, data => { data.hub.number = '004'; }) });
    const before = await all(), { out } = await run();
    assert.match(out, /never deletes one/); assert.match(out, /collection and number can’t change/); assert.deepEqual(await all(), before);
  });

  await test('one the owner took out never comes back, whatever happens to its file', async () => {
    await run(); const mark = await release(THREE);
    await asOwner().deleteResource(mark.resourceId);
    await updateDoc(owns(`sharedDocs/${mark.lessonId}`), { deletedAt: Date.now() });
    const renamed = 'renamed.json', before = await all();
    for (const map of [original, { ...original, [THREE]: newer }, { [ONE]: original[ONE], [TWO]: original[TWO], [renamed]: original[THREE] }]) {
      await files(map); const { code, out } = await run();
      assert.equal(code, 0); assert.match(out, /When can we meet.*left alone/); assert.deepEqual(await all(), before);
    }
  });

  await test('a bad file or list stops the run before anything is written', async () => {
    const before = await all();
    for (const [map, list, says] of [
      [{ ...original, [THREE]: '{' }, FILES, /003.*isn’t a JSON file/],
      [{ ...original, [THREE]: changed(THREE, data => { data.hub.minutes = 0; }) }, FILES, /003.*1 to 240 minutes/],
      [{ ...original, [THREE]: changed(THREE, data => { data.lesson.tasks = [{ title: 'Empty', content: { type: 'doc', content: [{ type: 'paragraph' }] } }]; }) }, FILES, /003.*learner task with content/],
      [{ ...original, [THREE]: changed(THREE, data => { data.lesson.tasks[0].content.attrs = { cells: [[1]] }; }) }, FILES, /003.*list inside a list/],
      [{ ...original, [THREE]: changed(THREE, data => { data.hub.number = '1'; }) }, FILES, /number or title of/],
      [original, [...FILES, 'missing.json'], /missing\.json: it isn’t in/],
      [original, [...FILES, '../package.json'], /isn’t the name of a file/],
    ]) {
      await files(map, list); const { code, out } = await run();
      assert.equal(code, 1, out); assert.match(out, says); assert.match(out, /Nothing was published/); assert.deepEqual(await all(), before);
    }
  });

  await test('only files on the list are touched', async () => {
    await files(original, [TWO]); await run();
    assert.equal((await db.collection('resourceHubPublished').get()).size, 1); assert.ok(await release(TWO)); assert.ok(!await release(ONE));
  });

  await test('the release’s records can’t be read or changed from a browser', async () => {
    await run(); await assert.rejects(read(`resourceHubReleases/${ONE.slice(0, -5)}`), /permission|PERMISSION/);
  });

  await test('every worksheet in the folder publishes, and its pictures go with it', async () => {
    await files(everything);
    const first = await run();
    assert.equal(first.code, 0, first.out); assert.equal(first.out.match(/: published\./g)?.length, ALL.length, first.out);
    const rows = await all();
    for (const file of ALL) {
      const mark = await release(file), pictures = JSON.stringify(everything[file]).match(/data:image\/png;base64,/g)?.length ?? 0;
      const held = Object.entries(rows).filter(([path]) => path.startsWith(`resourceHubPublished/${mark.resourceId}/editions/`)).map(([, row]) => JSON.stringify(row.data).match(/data:image\/png;base64,/g)?.length ?? 0);
      assert.equal(held.length, 1, file); assert.equal(held[0], pictures, `${file}: the published copy has ${held[0]} of ${pictures} pictures`);
      assert.ok(!JSON.stringify(everything[file]).includes('"mediaBrief"'), `${file} still has a picture to make`);
    }
    const second = await run();
    assert.equal(second.code, 0); assert.equal(second.out.match(/Nothing to do/g)?.length, ALL.length, second.out);
  });

  await test('the worksheets on the list hold no notes to ourselves', async () => {
    // A picture's own data is letters and numbers by chance: only the words are read.
    for (const file of ALL) assert.doesNotMatch(JSON.stringify(everything[file]).replace(/data:image\/[a-z+]+;base64,[A-Za-z0-9+/=]+/g, ''), /picture prompt|suite ink|no text in the picture|coursebook|publisher|f2f|set up one|https?:/i, file);
  });
  console.log(`${checks} checks passed.`);
} finally {
  await rm(work, { recursive: true, force: true });
  await env.cleanup(); await deleteApp(firebase);
}
