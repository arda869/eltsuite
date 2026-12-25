// Publishes the finished worksheets listed in resource-hub/publish.json to the Resource Hub, as the owner,
// after a release. For each file it does what Load a prepared lesson and Publish do, with the same code
// (hub-publish/app.ts): the lesson in the owner's My Files, the draft linked to it and the published edition.
//
//   node scripts/hub-publish.mjs             a rehearsal: says what it would do and writes nothing
//   node scripts/hub-publish.mjs --publish   does it: only in the deploy workflow, or against the emulator
//
// It only adds. Each file is saved in one write with its record in resourceHubReleases/{file}, so a run that
// stops halfway leaves nothing half made, and the next run does nothing twice. It leaves alone anything the
// owner loaded, edited or took out by hand.
import { createHash } from 'node:crypto';
import { appendFile, mkdtemp, readFile, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { bundleApp } from './hub-publish/bundle.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const args = process.argv.slice(2);
const option = name => args.find(arg => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
const listPath = option('list') ?? join(root, 'resource-hub/publish.json');
const folder = option('folder') ?? join(root, 'resource-hub/prepared');
const publishing = args.includes('--publish') && !args.includes('--dry-run');
const unknown = args.filter(arg => !['--publish', '--dry-run'].includes(arg) && !/^--(list|folder)=./.test(arg));
const emulator = process.env.FIRESTORE_EMULATOR_HOST;
const local = host => /^(127\.0\.0\.1|localhost|\[::1\]):\d+$/.test(host ?? '');
const inDeploy = process.env.GITHUB_ACTIONS === 'true' && process.env.GITHUB_WORKFLOW === 'Deploy to Firebase' && process.env.GITHUB_REF === 'refs/heads/main';
const inActions = process.env.GITHUB_ACTIONS === 'true';

const RELEASES = 'resourceHubReleases';
/** Every place it may write. */
const PLACES = {
  names: /^fileNamespaces\/[0-9a-f]{64}$/,
  lesson: /^sharedDocs\/([^/]+)(\/(tasks|taskNotes)\/[^/]+)?$/,
  draft: /^resourceHubDrafts\/([^/]+)$/,
  published: /^resourceHubPublished\/([^/]+)$/,
  edition: /^resourceHubPublished\/([^/]+)\/editions\/\d+$/,
  card: /^resourceHubPublic\/([^/]+)$/,
  claim: /^resourceHubNumberClaims\/[a-z]+-\d{3}$/,
  release: /^resourceHubReleases\/[^/]+$/,
};

// Addresses never reach the log, whatever an error says.
const clean = text => String(text).replace(/[^\s@"'<>()]+@[^\s@"'<>()]+/g, '(an address)').replace(/\s+/g, ' ').trim();
const say = (line, kind = '') => {
  const text = clean(line);
  console.log(kind && inActions ? `::${kind} title=Resource Hub::${text}` : `${kind === 'error' ? 'ERROR: ' : ''}${text}`);
  if (inActions && process.env.GITHUB_STEP_SUMMARY) return appendFile(process.env.GITHUB_STEP_SUMMARY, `- ${text}\n`);
};
const reason = error => clean(error?.message || error?.code || error);

const sorted = value => Array.isArray(value) ? value.map(sorted) : value && Object.getPrototypeOf(value) === Object.prototype ? Object.fromEntries(Object.keys(value).sort().map(key => [key, sorted(value[key])])) : value;
const print = value => createHash('sha256').update(JSON.stringify(sorted(value))).digest('hex');
const pick = (value, keys) => Object.fromEntries(keys.filter(key => value[key] !== undefined).map(key => [key, value[key]]));
const without = (value, keys) => Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key)));
const sameTitle = title => String(title ?? '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const numberOf = hub => (hub.resourceType ?? 'activity') === 'lesson' ? '' : String(hub.number ?? '').trim().padStart(3, '0');
const nameOf = item => `“${item.prepared.hub.title.trim()}” (${item.number ? `${item.prepared.hub.collectionId} ${item.number}` : 'a lesson'})`;

/** Reads and checks the list and every file on it. Throws with everything that is wrong. */
async function readList(app) {
  let list;
  try { list = JSON.parse(await readFile(listPath, 'utf8')); } catch { throw new Error('resource-hub/publish.json isn’t a file we can read.'); }
  if (!Array.isArray(list?.publish)) throw new Error('resource-hub/publish.json needs a “publish” list.');
  const items = [], wrong = [];
  for (const file of list.publish) {
    if (typeof file !== 'string' || !/^[a-z0-9][a-z0-9-]*\.json$/.test(file)) { wrong.push(`“${String(file)}” isn’t the name of a file in resource-hub/prepared.`); continue; }
    try {
      const prepared = app.parsePreparedLesson(await readFile(join(folder, file), 'utf8'));
      const item = { file, key: file.slice(0, -5), prepared, number: numberOf(prepared.hub), fileHash: print(prepared) };
      const twin = items.find(other => other.file === file || (item.number && other.number === item.number && other.prepared.hub.collectionId === prepared.hub.collectionId) || sameTitle(other.prepared.hub.title) === sameTitle(prepared.hub.title));
      if (twin) wrong.push(`${file} is on the list twice, or has the number or title of ${twin.file}.`);
      items.push(item);
    } catch (error) { wrong.push(`${file}: ${error?.code === 'ENOENT' ? 'it isn’t in resource-hub/prepared.' : reason(error)}`); }
  }
  // Loaded and published against nothing, so a file that can't be published is found before anything is written.
  for (const item of wrong.length ? [] : items) {
    app.store.start({ get: async () => null, list: async () => [] });
    try { await publishNew(app, item, { uid: 'owner', name: 'Owner' }); checkWrites(await app.store.writes(), { uid: 'owner' }); }
    catch (error) { wrong.push(`${item.file}: ${reason(error)}`); }
  }
  if (wrong.length) throw new Error(wrong.join(' '));
  return items;
}

/** Stops the run unless every write is to a place it may write, new or its own. */
function checkWrites(writes, { uid, release }) {
  const lesson = writes.find(write => /^sharedDocs\/[^/]+$/.test(write.path))?.path.split('/')[1] ?? release?.lessonId;
  const resource = writes.find(write => PLACES.draft.test(write.path))?.path.split('/')[1];
  if (release && (lesson !== release.lessonId || resource !== release.resourceId)) throw new Error('It would write to another lesson or draft.');
  for (const { path, data, existed } of writes) {
    const place = Object.keys(PLACES).find(name => PLACES[name].test(path));
    const id = place && PLACES[place].exec(path)[1];
    const own = place === 'names' ? data.owner === uid : place === 'release' ? data.lessonId === lesson && data.resourceId === resource
      : place === 'lesson' ? id === lesson && (path.includes('/tasks/') || path.includes('/taskNotes/') || data.owner === uid)
      : place === 'claim' ? data.resourceId === resource : place ? id === resource : false;
    if (!own) throw new Error(`It may not write to ${path}.`);
    if (existed && place !== 'names' && (!release || place === 'edition')) throw new Error(`${path} is already there.`);
    if (Buffer.byteLength(JSON.stringify(data)) > 1_000_000) throw new Error(`${path} is too large to save.`);
  }
}

/** What the owner could edit by hand, as it is now: the lesson with its tasks and notes, and the draft's details. */
async function lessonPrint(read, lessonId) {
  const file = await read.get(`sharedDocs/${lessonId}`);
  const rows = async part => (await read.list(`sharedDocs/${lessonId}/${part}`)).map(row => [row.id, without(row.data, ['createdAt', 'updatedAt'])]).filter(([, data]) => part !== 'taskNotes' || data.text || data.doc);
  return print([pick(file ?? {}, ['title', 'mode', 'lessonStyle', 'density', 'ltype']), Object.fromEntries(await rows('tasks')), Object.fromEntries(await rows('taskNotes'))]);
}
const detailsPrint = draft => print(without(draft, ['sections', 'sourceHash', 'state', 'revision', 'publishedRevision', 'publishedAt', 'updatedAt', 'authorUid', 'openToVisitors', 'onHomeAt']));

/** The app's own reads, for what this run has written so far. */
const waitingReads = app => ({
  get: async path => (await app.getDoc(app.doc({}, path))).data() ?? null,
  list: async path => (await app.getDocs(app.collection({}, path))).docs.map(row => ({ id: row.id, data: row.data() })),
});

async function record(app, item, { draft, edition }, before) {
  const tasks = (await app.getDocs(app.collection({}, `sharedDocs/${draft.sourceFile}/tasks`))).docs.sort((a, b) => a.get('order') - b.get('order'));
  await app.setDoc(app.doc({}, RELEASES, item.key), {
    file: item.file, fileHash: item.fileHash, collectionId: draft.collectionId, number: draft.number, title: draft.title,
    resourceId: draft.id, lessonId: draft.sourceFile, taskIds: tasks.map(task => task.id), edition: edition.edition,
    lessonPrint: await lessonPrint(waitingReads(app), draft.sourceFile), detailsPrint: detailsPrint(draft),
    firstPublishedAt: before?.firstPublishedAt ?? edition.publishedAt, publishedAt: edition.publishedAt,
  });
}
async function publishNew(app, item, owner) {
  app.signIn(owner.uid);
  const draft = await app.loadPreparedLesson(item.prepared, owner);
  await record(app, item, await app.publishFromLesson(draft, draft.revision, owner.uid));
}
async function publishAgain(app, item, owner, release) {
  app.signIn(owner.uid);
  const draft = await app.getResourceDraft(release.resourceId);
  const card = (await app.getDoc(app.doc({}, 'resourceHubPublic', release.resourceId))).data();
  // The tick boxes for the public site act at once, before the draft is saved: keep what visitors see now.
  // There is no card while its collection is hidden.
  const next = { ...await app.reloadPreparedLesson(item.prepared, draft), ...(card ? { openToVisitors: !!card.open, onHomeAt: card.homeAt ?? null } : {}) };
  await record(app, item, await app.publishFromLesson(next, draft.revision, owner.uid), release);
}

/** What to do with a file, looking only: { act: 'new' | 'again' | 'none' | 'leave', why }. */
async function decide(db, item, owner) {
  const { hub, lesson } = item.prepared;
  const get = async path => { const snap = await db.doc(path).get(); return snap.exists ? snap.data() : null; };
  const list = async path => (await db.collection(path).get()).docs.map(row => ({ id: row.id, data: row.data() }));
  const leave = why => ({ act: 'leave', why });
  const releases = await list(RELEASES);
  const release = releases.find(row => row.id === item.key)?.data;
  const matches = data => (item.number && data.collectionId === hub.collectionId && (data.resourceType ?? 'activity') !== 'lesson' && String(data.number ?? '').padStart(3, '0') === item.number) || sameTitle(data.title) === sameTitle(hub.title);

  if (!release) {
    const other = releases.find(row => matches(row.data));
    if (other) return leave(`a release already published this number or title from ${other.data.file}. If the file was renamed, give it its old name back`);
    const [drafts, published, lessons] = await Promise.all([
      db.collection('resourceHubDrafts').select('collectionId', 'number', 'title', 'resourceType').get(),
      db.collection('resourceHubPublished').select('collectionId', 'number', 'title', 'resourceType').get(),
      db.collection('sharedDocs').where('owner', '==', owner.uid).select('title', 'kind', 'deletedAt').get(),
    ]);
    if (published.docs.some(row => matches(row.data()))) return leave('the Resource Hub already has one with this number or title, published by hand');
    if (drafts.docs.some(row => matches(row.data()))) return leave('there is already a draft with this number or title in Publishing, made by hand');
    if (item.number && await get(`resourceHubNumberClaims/${hub.collectionId}-${item.number}`)) return leave('its number already belongs to another activity');
    const titles = [hub.title, lesson.title].map(sameTitle);
    if (lessons.docs.some(row => row.get('kind') === 'lesson' && !row.get('deletedAt') && titles.includes(sameTitle(row.get('title'))))) return leave('My Files already has a lesson with this title. If it isn’t needed, delete it and the next release publishes this one');
    return { act: 'new' };
  }

  const [edition, draft, file, card] = await Promise.all([`resourceHubPublished/${release.resourceId}`, `resourceHubDrafts/${release.resourceId}`, `sharedDocs/${release.lessonId}`, `resourceHubPublic/${release.resourceId}`].map(get));
  if (!edition) return leave('it was taken out of the Resource Hub by hand, so it stays out');
  if (release.fileHash === item.fileHash) return { act: 'none' };
  const changed = 'The file has changed since it was published, but ';
  if (!draft || !card) return leave(`${changed}its draft in Publishing has gone`);
  if (!file || file.deletedAt || file.purgeRequestedAt || file.purgingAt) return leave(`${changed}the lesson in My Files was deleted`);
  if (edition.edition !== release.edition || draft.publishedRevision !== release.edition) return leave(`${changed}someone has published it again by hand since`);
  if (draft.sourceFile !== release.lessonId || detailsPrint(draft) !== release.detailsPrint) return leave(`${changed}its details in Publishing were edited by hand`);
  if (await lessonPrint({ get, list }, release.lessonId) !== release.lessonPrint) return leave(`${changed}the lesson in My Files was edited by hand`);
  if (release.collectionId !== hub.collectionId || release.number !== item.number || edition.resourceType !== (hub.resourceType ?? 'activity')) return leave(`${changed}a published activity’s kind, collection and number can’t change`);
  if (item.prepared.lesson.tasks.length < release.taskIds.length) return leave(`${changed}it has fewer tasks now, and a release never deletes one. Change the lesson in My Files and publish it there`);
  return { act: 'again', release };
}

const databaseReads = db => ({
  get: async path => { const snap = await db.doc(path).get(); return snap.exists ? { data: snap.data(), version: `${snap.updateTime.seconds}.${snap.updateTime.nanoseconds}` } : null; },
  list: async (path, filters) => (await filters.reduce((from, filter) => from.where(filter.field, filter.op, filter.value), db.collection(path)).get()).docs.map(row => ({ path: row.ref.path, data: row.data() })),
});

/** Saves everything waiting in one write, unless anything it was based on has changed. */
async function commit(db, store, writes) {
  if (process.env.HUB_PUBLISH_TEST_STOP && emulator) throw new Error('Stopped for a test.');
  const seen = [...store.seen()];
  await db.runTransaction(async tx => {
    const now = await tx.getAll(...seen.map(([path]) => db.doc(path)));
    if (now.some((snap, index) => (snap.exists ? `${snap.updateTime.seconds}.${snap.updateTime.nanoseconds}` : null) !== seen[index][1])) throw new Error('Something changed while it was being published. The next release tries again.');
    for (const { path, data, existed } of writes) { if (existed) tx.set(db.doc(path), data); else tx.create(db.doc(path), data); }
  });
}

async function main() {
  if (unknown.length) throw new Error(`We don’t know ${unknown.join(' ')}. Use --publish or --dry-run.`);
  if (emulator && (!local(emulator) || !local(process.env.FIREBASE_AUTH_EMULATOR_HOST))) throw new Error('With the emulator, both FIRESTORE_EMULATOR_HOST and FIREBASE_AUTH_EMULATOR_HOST must be on this computer.');
  if (publishing && !emulator && !inDeploy) throw new Error('Publishing runs only in the deploy workflow on main. On a computer, use the emulator, or leave out --publish to rehearse.');

  const work = await mkdtemp(join(tmpdir(), 'hub-publish-'));
  try {
    await bundleApp(join(work, 'app.mjs'));
    const bundle = await import(pathToFileURL(join(work, 'app.mjs')));
    const app = { ...bundle, ...bundle.store.api };
    const items = await readList(app);
    await say(`${items.length === 1 ? '1 worksheet' : `${items.length} worksheets`} on the list. Every file was read and checked.`);
    if (!emulator && !process.env.GOOGLE_APPLICATION_CREDENTIALS) { await say('No database here, so that is all this rehearsal can check. Nothing was written.'); return; }

    const deps = createRequire(new URL('../functions/package.json', import.meta.url));
    const { initializeApp, applicationDefault } = deps('firebase-admin/app');
    const { getAuth } = deps('firebase-admin/auth');
    const { FieldValue, getFirestore } = deps('firebase-admin/firestore');
    const projectId = emulator ? process.env.GCLOUD_PROJECT || 'demo-hub-publish' : 'lesson-lit';
    if (emulator && !projectId.startsWith('demo-')) throw new Error('The emulator needs a demo- project.');
    initializeApp(emulator ? { projectId } : { credential: applicationDefault(), projectId });
    const db = getFirestore();
    const account = await getAuth().getUserByEmail(app.OWNER_EMAIL).catch(error => { throw new Error(`We couldn’t find the owner’s account (${error?.code ?? 'no answer'}).`); });
    const profile = await db.doc(`users/${account.uid}`).get();
    if (profile.get('role') !== 'teacher') throw new Error('The owner’s account has no teacher profile.');
    const owner = { uid: account.uid, name: profile.get('displayName') || account.displayName || 'Teacher' };

    let failed = 0;
    for (const item of items) {
      try {
        const plan = await decide(db, item, owner);
        if (plan.act === 'none') { await say(`${nameOf(item)}: already published. Nothing to do.`); continue; }
        if (plan.act === 'leave') { await say(`${nameOf(item)}: left alone. ${plan.why[0].toUpperCase()}${plan.why.slice(1)}.`, 'warning'); continue; }
        app.store.start(databaseReads(db), { serverTime: () => FieldValue.serverTimestamp(), ids: plan.release ? { [`sharedDocs/${plan.release.lessonId}/tasks`]: plan.release.taskIds } : {} });
        await (plan.act === 'new' ? publishNew(app, item, owner) : publishAgain(app, item, owner, plan.release));
        const writes = await app.store.writes();
        checkWrites(writes, { uid: owner.uid, release: plan.release });
        const what = plan.act === 'new' ? 'published' : 'published a new edition';
        if (!publishing) { await say(`${nameOf(item)}: would be ${plan.act === 'new' ? 'published' : 'published again, as a new edition'} (${writes.length} documents). Nothing was written.`); continue; }
        await commit(db, app.store, writes);
        await say(`${nameOf(item)}: ${what}.`, 'notice');
      } catch (error) { failed++; await say(`${nameOf(item)}: we couldn’t publish it. ${reason(error)} Nothing of it was saved, and the site’s release is not affected.`, 'error'); }
    }
    if (failed) process.exitCode = 1;
  } finally { await rm(work, { recursive: true, force: true }); }
}

await main().catch(async error => { await say(`Nothing was published. ${reason(error)} The site’s release is not affected.`, 'error'); process.exitCode = 1; });
