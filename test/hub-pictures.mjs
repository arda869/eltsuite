// The release making the Resource Hub's worksheet pictures again (scripts/hub-pictures.mjs), against disposable
// Firestore and Auth emulators, after the release that publishes the prepared worksheets.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';

const projectId = process.env.GCLOUD_PROJECT;
if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST || !projectId?.startsWith('demo-')) throw Error('Disposable Firestore and Auth emulators are required.');
const deps = createRequire(new URL('../functions/package.json', import.meta.url));
const { initializeApp, deleteApp } = deps('firebase-admin/app'), { getFirestore } = deps('firebase-admin/firestore'), { getAuth } = deps('firebase-admin/auth');
const env = await initializeTestEnvironment({ projectId, firestore: { rules: await readFile('firestore.rules', 'utf8') } });
const firebase = initializeApp({ projectId }), db = getFirestore(firebase), auth = getAuth(firebase);
const run = (script, ...args) => new Promise(resolve => execFile(process.execPath, [`scripts/${script}.mjs`, ...args], { env: { ...process.env, GITHUB_ACTIONS: '', GOOGLE_APPLICATION_CREDENTIALS: '' }, maxBuffer: 1e8 }, (error, out, err) => resolve({ code: error ? error.code ?? 1 : 0, out: out + err })));
const TEACHERS = 'resourceHubPreviews', VISITORS = 'resourceHubPublicPreviews';
const isPicture = path => path.startsWith(TEACHERS + '/') || path.startsWith(VISITORS + '/');
async function all() {
  const rows = {};
  const visit = async list => { for (const col of list) for (const ref of await col.listDocuments()) { const snap = await ref.get(); if (snap.exists) rows[ref.path] = snap.data(); await visit(await ref.listCollections()); } };
  await visit(await db.listCollections());
  return rows;
}
const but = (rows, test) => Object.fromEntries(Object.entries(rows).filter(([path]) => !test(path)));
const work = await mkdtemp(join(tmpdir(), 'hub-pictures-'));
const pass = name => console.log('PASS', name);

try {
  await env.clearFirestore();
  const email = /OWNER_EMAIL = '([^']+)'/.exec(await readFile('src/lib/phonAudio.ts', 'utf8'))[1];
  await auth.createUser({ uid: 'owner1', email, emailVerified: true, displayName: 'Arda' }).catch(error => { if (error.code !== 'auth/uid-already-exists') throw error; });
  await db.doc('users/owner1').set({ role: 'teacher', displayName: 'Arda' });
  await db.doc('accounts/owner1').set({ suspended: false });
  const listed = (await readdir('resource-hub/prepared')).filter(name => /^uncontrolled.*\.json$/.test(name)).sort(), N = listed.length;
  await writeFile(join(work, 'publish.json'), JSON.stringify({ publish: listed }));
  const published = await run('hub-publish', '--publish', `--list=${work}/publish.json`, `--folder=${process.cwd()}/resource-hub/prepared`);
  assert.equal(published.code, 0, published.out);
  const before = await all(), editions = Object.entries(before).filter(([path]) => /^resourceHubPublished\/[^/]+$/.test(path)).map(([, data]) => data);
  assert.equal(editions.length, N);
  assert.equal(Object.keys(before).filter(isPicture).length, 0, 'the release alone made no pictures, as it used to be');

  let made = await run('hub-pictures');
  assert.equal(made.code, 0, made.out); assert.match(made.out, new RegExp(`0 already right, ${N} to make`));
  assert.deepEqual(await all(), before);
  pass('a rehearsal says what it would make and writes nothing');

  made = await run('hub-pictures', '--save');
  assert.equal(made.code, 0, made.out); assert.match(made.out, new RegExp(`0 already right, ${N} made\\.`));
  const after = await all();
  assert.deepEqual(but(after, isPicture), before, 'the lessons, drafts and published copies are untouched');
  for (const { id, edition, publishedAt } of editions) {
    const saved = after[`${TEACHERS}/${id}`], visitor = after[`${VISITORS}/${id}`];
    assert.equal(saved.edition, edition); assert.ok(saved.pages.length >= 1 && saved.pages.length <= 2 && saved.count >= saved.pages.length);
    // Where its card starts: under the header band that every worksheet shares, with a card's worth of page left.
    assert.ok(saved.start >= 0.1 && saved.start <= 0.55, `${id} starts at ${saved.start}`); assert.ok(!('start' in visitor));
    for (const page of saved.pages) assert.ok(page.startsWith('data:image/jpeg;base64,') && page.length > 20000, 'a real picture of a page');
    assert.deepEqual([visitor.page, visitor.publishedAt, visitor.look, visitor.print], [saved.pages[0], publishedAt, saved.look, saved.print]);
  }
  // What it writes is what the rules let the app write, and the app reads.
  const owner = env.authenticatedContext('owner1', { email, email_verified: true }).firestore();
  await owner.doc(`${TEACHERS}/${editions[0].id}`).set(after[`${TEACHERS}/${editions[0].id}`]);
  await owner.doc(`${VISITORS}/${editions[0].id}`).set(after[`${VISITORS}/${editions[0].id}`]);
  pass('every published worksheet gets its pictures, and nothing else changes');

  const settled = await all();
  made = await run('hub-pictures', '--save');
  assert.match(made.out, new RegExp(`${N} already right, 0 made\\.`), made.out);
  assert.deepEqual(await all(), settled);
  // One saved before cards knew where to start on the page.
  const { start, ...older } = settled[`${TEACHERS}/${editions[0].id}`];
  await db.doc(`${TEACHERS}/${editions[0].id}`).set(older);
  made = await run('hub-pictures', '--save');
  assert.match(made.out, new RegExp(`${N - 1} already right, 1 made\\.`), made.out);
  assert.equal((await all())[`${TEACHERS}/${editions[0].id}`].start, start);
  pass('pictures that match the print are left alone');

  // One in an older look, one of an older edition, and an edition with a recording, whose details only its class has.
  const [one, two, three] = editions;
  await db.doc(`${TEACHERS}/${one.id}`).set({ pages: ['data:image/jpeg;base64,OLD'], count: 1, edition: one.edition, madeAt: 1 });
  await db.doc(`resourceHubPublished/${two.id}`).update({ edition: two.edition + 1, publishedAt: two.publishedAt + 5 });
  const sections = structuredClone(three.sections);
  sections.find(section => section.audience === 'learner').content.content.unshift({ type: 'media', attrs: { media: 'none', kind: 'audio', title: 'A talk' } });
  await db.doc(`resourceHubPublished/${three.id}`).update({ sections });
  const kept = await all();
  made = await run('hub-pictures', '--save');
  assert.equal(made.code, 0, 'one it can’t make never fails the release: ' + made.out);
  const last = await all();
  assert.ok(last[`${TEACHERS}/${one.id}`].pages[0].length > 20000);
  assert.equal(last[`${TEACHERS}/${two.id}`].edition, two.edition + 1); assert.equal(last[`${VISITORS}/${two.id}`].publishedAt, two.publishedAt + 5);
  assert.deepEqual(but(last, isPicture), but(kept, isPicture));
  assert.match(made.out, new RegExp(`“${three.title.replace('?', '\\?')}”: it has a sound or video`));
  pass('an older look, a new edition and a recording');

  for (const args of [['--publish'], ['--save', 'x']]) assert.equal((await run('hub-pictures', ...args)).code, 1);
  pass('it refuses what it doesn’t know');
} finally { await rm(work, { recursive: true, force: true }); await env.cleanup(); await deleteApp(firebase); }
