// Run only against a disposable Firestore emulator:
//   npx firebase-tools@14 emulators:exec --only firestore --project demo-remove-standalone-tasks 'node test/remove-standalone-tasks.mjs'
//
// It runs scripts/remove-standalone-tasks.mjs the way .github/workflows/remove-standalone-tasks.yml does
// (a separate process, the same arguments, counts only) and compares everything in the database
// before and after: only standalone tasks go, only lesson tasks' links are cleared, and every other
// record and field is the same.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('A disposable Firestore emulator is required.');
const require = createRequire(new URL('../functions/package.json', import.meta.url));
const { initializeApp, deleteApp } = require('firebase-admin/app');
const { getFirestore, Timestamp, GeoPoint, DocumentReference } = require('firebase-admin/firestore');
const projectId = 'demo-remove-standalone-tasks';
const app = initializeApp({ projectId });
const db = getFirestore();
const root = fileURLToPath(new URL('..', import.meta.url));
const faults = pathToFileURL(fileURLToPath(new URL('./remove-standalone-tasks-faults.mjs', import.meta.url))).href;

let checks = 0;
const pass = (label) => {
  checks++;
  console.log('PASS', label);
};

// The script, as a process of its own. `summary` is CLEANUP_SUMMARY_ONLY=1, as the workflow sets it;
// `github` is GITHUB_ACTIONS=true, as GitHub sets it for every step (these checks run there too, so
// it is taken away unless asked for). `fault` makes something go wrong once (see the faults file),
// at the record `at` when one is named.
function envFor({ summary = true, github = false, fault, at } = {}) {
  const env = { ...process.env, GCLOUD_PROJECT: projectId };
  delete env.GOOGLE_APPLICATION_CREDENTIALS;
  delete env.CLEANUP_SUMMARY_ONLY;
  delete env.GITHUB_ACTIONS;
  delete env.CLEANUP_TEST_FAULT;
  delete env.CLEANUP_TEST_FAULT_AT;
  if (summary) env.CLEANUP_SUMMARY_ONLY = '1';
  if (github) env.GITHUB_ACTIONS = 'true';
  if (fault) {
    env.CLEANUP_TEST_FAULT = fault;
    if (at) env.CLEANUP_TEST_FAULT_AT = at;
    env.NODE_OPTIONS = `${env.NODE_OPTIONS ?? ''} --import=${faults}`.trim();
  }
  return env;
}
function run(args = [], { timeout = 240_000, ...how } = {}) {
  const started = Date.now();
  const r = spawnSync(process.execPath, ['scripts/remove-standalone-tasks.mjs', ...args], { cwd: root, env: envFor(how), encoding: 'utf8', timeout, maxBuffer: 64 * 1024 * 1024 });
  return { status: r.status, signal: r.signal, stdout: r.stdout, stderr: r.stderr, out: r.stdout + r.stderr, ms: Date.now() - started };
}
// The same, without waiting for it: for two runs at once.
function start(args = [], how = {}) {
  return new Promise((done, failed) => {
    const child = spawn(process.execPath, ['scripts/remove-standalone-tasks.mjs', ...args], { cwd: root, env: envFor(how), stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => (stdout += d));
    child.stderr.on('data', (d) => (stderr += d));
    child.on('error', failed);
    child.on('close', (status, signal) => done({ status, signal, stdout, stderr, out: stdout + stderr }));
  });
}

const reset = async () => {
  const r = await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${projectId}/databases/(default)/documents`, { method: 'DELETE' });
  assert.equal(r.ok, true, 'The emulator could not be emptied.');
};

// Everything in the database: each record's fields, readable, and when it was last written.
function plain(v) {
  if (v instanceof Timestamp) return { $timestamp: `${v.seconds}.${String(v.nanoseconds).padStart(9, '0')}` };
  if (v instanceof GeoPoint) return { $geo: [v.latitude, v.longitude] };
  if (v instanceof DocumentReference) return { $ref: v.path };
  if (v instanceof Uint8Array) return { $bytes: Buffer.from(v).toString('hex') };
  if (Array.isArray(v)) return v.map(plain);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)]));
  return v;
}
async function dump() {
  const out = {};
  const walk = async (cols) => {
    for (const col of cols) {
      for (const ref of await col.listDocuments()) {
        const s = await ref.get();
        if (s.exists) out[ref.path] = { fields: plain(s.data()), written: plain(s.updateTime) };
        await walk(await ref.listCollections());
      }
    }
  };
  await walk(await db.listCollections());
  return out;
}
const fieldsOf = (d) => Object.fromEntries(Object.entries(d).map(([path, r]) => [path, r.fields]));
// One record, as dump() gives it.
async function dump1(path) {
  const s = await db.doc(path).get();
  return { fields: plain(s.data()), written: plain(s.updateTime) };
}

// ---------------------------------------------------------------------------------------- the data

const day = (n) => Timestamp.fromMillis(Date.UTC(2026, 10, n, 9, 30));
// A task body as the editor saves it: nested nodes, marks, attributes, answers. One of its gaps has
// an attribute that happens to be called lib, deep inside the content: it is not the link.
const body = (text) => ({
  type: 'doc',
  content: [
    { type: 'paragraph', content: [{ type: 'text', text, marks: [{ type: 'bold' }, { type: 'textStyle', attrs: { color: '#a8473a' } }] }, { type: 'hardBreak' }] },
    { type: 'gap', attrs: { id: 'g1', answers: ['went', 'has gone'], points: 1.5, lib: 'not the link', hint: null } },
    { type: 'table', content: [{ type: 'tableRow', content: [{ type: 'tableCell', attrs: { colspan: 1, colwidth: [120, 80] }, content: [{ type: 'paragraph' }] }] }] },
  ],
});
const lessonTask = (title, order, more = {}) => ({
  kind: 'task',
  title,
  instructions: 'Read and complete.',
  instrDoc: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Read and complete.' }] }] },
  content: body(title),
  order,
  hidden: false,
  locked: false,
  layout: 'two',
  audience: { mode: 'groups', groups: ['red', 'blue'], sets: { red: ['learnerDee1'], blue: [] } },
  variants: ['versionB', 'versionC'],
  print: { gap: 'long', lines: 4, instr: 'Write your answers.', show: 'both', icon: 'none' },
  exam: null,
  allowed: [],
  createdAt: day(2),
  updatedAt: day(3),
  ...more,
});
const linkTo = (uid, id) => ({ uid, id });

function data() {
  return {
    // People, and what is theirs apart from standalone tasks.
    'users/teacherAda7': { role: 'teacher', name: 'Ada Quillfeather', email: 'ada7@example.test', starredFiles: ['t:libAlpha01', 'fileNorth'], stars: { fileNorth: 1765000000000 }, createdAt: day(1) },
    'users/teacherBen8': { role: 'teacher', name: 'Ben Hollowell', email: 'ben8@example.test' },
    'users/teacherCal9': { role: 'teacher', name: 'Cal Underhay' },
    'users/learnerDee1': { role: 'learner', name: 'Dee Marrow' },
    'accounts/teacherAda7': { plan: 'teacher', usedBytes: 123456, lessonBytes: 4567, over: false },
    'users/teacherAda7/libPlaces/classKiwi__taskLinkedOne': { folder: 'Grammar', at: 1765000000001 },
    'users/teacherAda7/libPlaces/classKiwi__taskCopied': { folder: 'Grammar/Past', at: 1765000000002 },
    'users/teacherBen8/libPlaces/classLime__taskLinkedTwo': { folder: '', at: 1765000000003 },
    'users/teacherAda7/archiveFolders/Grammar': { name: 'Grammar', at: 1765000000004 },
    'users/teacherAda7/archive/archOne': { kind: 'image', name: 'Harbour photo', size: 2048, home: { classId: 'user:teacherAda7', mediaId: 'mediaOne' }, copies: { classKiwi: 'mediaKiwi' }, tags: ['places'] },
    'users/teacherAda7/media/mediaOne': { data: 'data:image/png;base64,iVBORw0KGgo=', type: 'image/png', size: 2048, createdAt: day(1) },
    'users/teacherAda7/activityMedia/assetOne': { type: 'image/jpeg', size: 9, chunks: 1, createdAt: day(1) },
    'users/teacherAda7/activityMedia/assetOne/chunks/0': { data: 'data:image/jpeg;base64,c3ludGhldGlj', bytes: 37 },
    'users/teacherBen8/media/mediaTwo': { data: 'data:audio/mpeg;base64,SUQz', type: 'audio/mpeg', size: 512 },

    // Standalone tasks: two teachers, some with records under them.
    'users/teacherAda7/libTasks/libAlpha01': {
      title: 'Zebra crossing gap fill',
      instructions: 'Complete the story.',
      content: body('Zebra crossing gap fill'),
      folder: 'Grammar/Past',
      kinds: ['gap'],
      // One lesson task that is linked, one that is gone, and one that now links to another standalone task.
      uses: ['classKiwi/lessonMango/taskLinkedOne', 'classKiwi/lessonMango/taskGoneAway', 'classLime/lessonPlum/taskNowBravo'],
      createdAt: 1764000000000,
      updatedAt: 1764000005000,
    },
    'users/teacherAda7/libTasks/libAlpha01/private/activities': { nodes: { a1: { type: 'communicativeActivity', attrs: { cards: ['one', 'two'] } } } },
    'users/teacherAda7/libTasks/libAlpha01/private/key': { g1: { answers: ['went'] } },
    'users/teacherAda7/libTasks/libAlpha01/versions/verTwo': { title: 'Zebra crossing gap fill, earlier', at: day(1) },
    // Its parent (versions/verOne) has no record of its own.
    'users/teacherAda7/libTasks/libAlpha01/versions/verOne/parts/partOne': { text: 'An older part' },
    // A collection called libTasks under a standalone task is part of that task.
    'users/teacherAda7/libTasks/libAlpha01/libTasks/nestedOdd': { title: 'Nested oddity' },
    'users/teacherAda7/libTasks/libBravo02': { title: 'Bravo listening notes', instructions: '', content: body('Bravo listening notes'), folder: '', uses: [], createdAt: 1764000100000, updatedAt: 1764000100000 },
    'users/teacherBen8/libTasks/libCharlie03': {
      title: 'Charlie debate cards',
      content: body('Charlie debate cards'),
      folder: 'Speaking',
      // A lesson file written the way the lesson editor names one, and entries that are not places at all.
      uses: ['classLime/lessonPlum/taskLinkedTwo', 'file:fileNorth/fileNorth/rowLinked', 'nonsense', '', 42],
      createdAt: 1764000200000,
    },
    'users/teacherBen8/libTasks/libCharlie03/private/activities': { nodes: {} },
    'users/teacherBen8/libTasks/libDelta04': { title: 'Delta dictation' },
    // No lesson task is linked to this one: nothing says a lesson holds a copy of it.
    'users/teacherCal9/libTasks/libEcho05': { title: 'Echo role play', instructions: 'Work with a partner.', content: body('Echo role play'), folder: '', uses: [], createdAt: 1764000300000, updatedAt: 1764000300000 },

    // Class lessons.
    'classes/classKiwi': { name: 'Kiwi evening class', teacherId: 'teacherAda7', status: 'active', learnerCount: 1, color: '#356859', createdAt: day(1) },
    'classes/classKiwi/members/learnerDee1': { name: 'Dee Marrow', joinedAt: day(2) },
    'classes/classKiwi/media/mediaKiwi': { data: 'data:image/png;base64,iVBORw0KGgo=', type: 'image/png', size: 2048 },
    'classes/classKiwi/items/lessonMango': { title: 'Mango market lesson', type: 'lesson', order: 0, hidden: false, taskCount: 4, topicId: null },
    'classes/classKiwi/items/lessonMango/tasks/taskLinkedOne': lessonTask('Kiwi linked one', 0, {
      lib: linkTo('teacherAda7', 'libAlpha01'),
      // Fields with names close to the link's, and every kind of value Firestore keeps.
      library: 'A field of its own',
      libs: ['also', 'kept'],
      extras: { when: day(4), where: new GeoPoint(51.5, -0.12), from: db.doc('classes/classKiwi'), bytes: Buffer.from([0, 1, 2, 255]), big: 9007199254740991, small: -0.5, nan: NaN, empty: {}, none: [], nil: null, deep: { a: { b: { c: [1, { x: [2, 3] }, 'four'] } } } },
    }),
    'classes/classKiwi/items/lessonMango/tasks/taskLinkedOne/private/key': { g1: { answers: ['went', 'has gone'], points: 1.5 } },
    'classes/classKiwi/items/lessonMango/tasks/taskLinkedOne/private/activities': { nodes: {} },
    'classes/classKiwi/items/lessonMango/tasks/taskLinkedOne/private/notes': { text: 'Check the past participles.', doc: null, updatedAt: day(3) },
    'classes/classKiwi/items/lessonMango/tasks/taskLinkedOne/versions/versionOne': { title: 'Kiwi linked one', instructions: '', instrDoc: null, content: body('Kiwi linked one, earlier'), by: 'Ada Quillfeather', at: day(2) },
    // A copy of a linked task: it carries the link, and the standalone task's list doesn't have it.
    'classes/classKiwi/items/lessonMango/tasks/taskCopied': lessonTask('Kiwi copied task', 1, { lib: linkTo('teacherAda7', 'libAlpha01'), anchor: 'taskLinkedOne', family: 'taskCopied', variant: 'A' }),
    'classes/classKiwi/items/lessonMango/tasks/taskPlain': lessonTask('Kiwi plain task', 2),
    // Not a link.
    'classes/classKiwi/items/lessonMango/tasks/taskNullLink': lessonTask('Kiwi task with an empty link', 3, { lib: null }),
    'classes/classKiwi/answers/taskLinkedOne_learnerDee1': { learnerUid: 'learnerDee1', itemId: 'lessonMango', taskId: 'taskLinkedOne', responses: { g1: 'went' }, checked: true, score: 1, total: 1 },

    'classes/classLime': { name: 'Lime morning class', teacherId: 'teacherBen8', status: 'active' },
    'classes/classLime/items/lessonPlum': { title: 'Plum orchard lesson', type: 'homework', order: 0, taskCount: 5 },
    // On libAlpha01's list, but linked to libBravo02 now.
    'classes/classLime/items/lessonPlum/tasks/taskNowBravo': lessonTask('Lime task now with Bravo', 0, { lib: linkTo('teacherAda7', 'libBravo02') }),
    'classes/classLime/items/lessonPlum/tasks/taskLinkedTwo': lessonTask('Lime linked two', 1, { lib: linkTo('teacherBen8', 'libCharlie03'), restricted: true, content: null }),
    'classes/classLime/items/lessonPlum/tasks/taskLinkedTwo/private/body': { content: body('Lime linked two') },
    // Linked to a standalone task its teacher deleted long ago.
    'classes/classLime/items/lessonPlum/tasks/taskOrphanLink': lessonTask('Lime task with a link to nothing', 2, { lib: linkTo('teacherAda7', 'libLongGone') }),
    // Copied from a colleague's shared lesson: the link is to another teacher's standalone task.
    'classes/classLime/items/lessonPlum/tasks/taskFromColleague': lessonTask('Lime task from a colleague', 3, { lib: linkTo('teacherAda7', 'libAlpha01') }),
    // Not a link as the app wrote one ({ uid, id }): it is left alone.
    'classes/classLime/items/lessonPlum/tasks/taskOddLink': lessonTask('Lime task with an odd link', 4, { lib: 'libAlpha01' }),
    'classes/classLime/items/lessonPlum/tasks/sectionOne': { kind: 'section', title: 'Warm-up', order: 5, hidden: false, locked: false },

    // A class with nothing to do with any of this.
    'classes/classPear': { name: 'Pear weekend class', teacherId: 'teacherCal9', status: 'active' },
    'classes/classPear/items/lessonFig': { title: 'Fig tree lesson', type: 'lesson', order: 0 },
    'classes/classPear/items/lessonFig/tasks/taskFree': lessonTask('Pear free task', 0),
    'classes/classPear/items/lessonFig/tasks/taskFree/private/key': {},
    'classes/classPear/collabs/docKey1': { kind: 'doc', title: 'Shared notes' },
    'classes/classPear/activityMedia/assetPear': { type: 'image/png', size: 5, chunks: 1 },
    'classes/classPear/activityMedia/assetPear/chunks/0': { data: 'data:image/png;base64,AAAA', bytes: 26 },
    // A lesson whose class and lesson records are gone; its task is still a lesson task.
    'classes/classGhost/items/lessonGhost/tasks/taskGhost': lessonTask('Ghost task', 0, { lib: linkTo('teacherBen8', 'libDelta04') }),

    // Lesson files.
    'sharedDocs/fileNorth': { kind: 'lesson', owner: 'teacherBen8', title: 'North coast lesson file', size: 900, path: '' },
    'sharedDocs/fileNorth/tasks/rowLinked': { order: 0, kind: 'task', title: 'North linked row', instructions: 'Match the halves.', instrDoc: null, content: body('North linked row'), print: null, layout: 'single', colScroll: 'separate', anchor: 'rowLinked', lib: linkTo('teacherBen8', 'libCharlie03') },
    'sharedDocs/fileNorth/tasks/rowPlain': { order: 1, kind: 'task', title: 'North plain row', instructions: '', content: body('North plain row'), layout: 'single' },
    'sharedDocs/fileNorth/taskNotes/rowLinked': { text: 'Give them five minutes.', doc: null },
    'sharedDocs/fileSouth': { kind: 'doc', owner: 'teacherAda7', title: 'South coast notes' },
    'sharedDocs/fileSouth/media/mediaSouth': { data: 'data:image/png;base64,AAAA', type: 'image/png', size: 3 },

    // Shared copies for colleagues: the task's fields are under data.
    'shares/shareEast': { kind: 'lesson', title: 'Mango market lesson', by: 'teacherAda7', with: ['teacherBen8'], src: { classId: 'classKiwi', itemId: 'lessonMango' }, count: 2 },
    'shares/shareEast/tasks/taskLinkedOne': { data: lessonTask('Kiwi linked one', 0, { lib: linkTo('teacherAda7', 'libAlpha01'), anchor: 'taskLinkedOne' }), key: { g1: { answers: ['went'] } }, notes: { text: 'Check the past participles.' }, order: 0 },
    'shares/shareEast/tasks/taskPlain': { data: { kind: 'task', title: 'Kiwi plain task', content: body('Kiwi plain task'), order: 2 }, key: {}, order: 1 },
    'shares/shareEast/media/mediaShared': { data: 'data:image/png;base64,AAAA', type: 'image/png', size: 3 },
    'shares/shareWest': { kind: 'task', title: 'Only a link', by: 'teacherBen8', with: [], src: { classId: 'classLime', itemId: 'lessonPlum', taskId: 'taskLinkedTwo' } },
    'shares/shareWest/tasks/taskOnlyLink': { data: { lib: linkTo('teacherBen8', 'libCharlie03') }, key: {}, order: 0 },

    // Collections that happen to be called libTasks, somewhere else. They must stay.
    'libTasks/rootLevel': { title: 'A root collection with the same name', uses: ['classKiwi/lessonMango/taskLinkedOne'] },
    'orgs/orgOak': { name: 'Oak Language School', teachers: { teacherAda7: { gb: 2 } } },
    'orgs/orgOak/libTasks/orgShared': { title: 'An organisation record', content: body('An organisation record') },
    'users/teacherAda7/archive/archOne/libTasks/deepOne': { title: 'Deeper under a teacher' },
    'classes/classPear/libTasks/classOne': { title: 'Inside a class' },
    'classes/classPear/libTasks/classOne/private/key': { g1: 1 },

    // Collections called tasks that are not lesson tasks. Their lib field is not ours to clear.
    'tasks/rootTask': { title: 'A root to-do', lib: linkTo('teacherAda7', 'libAlpha01') },
    'orgs/orgOak/tasks/orgTask': { title: 'An organisation to-do', lib: linkTo('teacherAda7', 'libAlpha01') },
    'users/teacherAda7/tasks/todoOne': { title: 'A personal to-do', lib: 'reading list' },
    'classes/classPear/items/lessonFig/tasks/taskFree/tasks/nestedTask': { title: 'A record under a task', lib: linkTo('teacherBen8', 'libCharlie03') },
  };
}

// What the delete run must do to that data, written out by hand.
const GONE = [
  'users/teacherAda7/libTasks/libAlpha01',
  'users/teacherAda7/libTasks/libAlpha01/private/activities',
  'users/teacherAda7/libTasks/libAlpha01/private/key',
  'users/teacherAda7/libTasks/libAlpha01/versions/verTwo',
  'users/teacherAda7/libTasks/libAlpha01/versions/verOne/parts/partOne',
  'users/teacherAda7/libTasks/libAlpha01/libTasks/nestedOdd',
  'users/teacherAda7/libTasks/libBravo02',
  'users/teacherBen8/libTasks/libCharlie03',
  'users/teacherBen8/libTasks/libCharlie03/private/activities',
  'users/teacherBen8/libTasks/libDelta04',
  'users/teacherCal9/libTasks/libEcho05',
];
const STANDALONE = GONE.filter((p) => p.split('/').length === 4);
const CLEARED = [
  'classes/classKiwi/items/lessonMango/tasks/taskLinkedOne',
  'classes/classKiwi/items/lessonMango/tasks/taskCopied',
  'classes/classLime/items/lessonPlum/tasks/taskNowBravo',
  'classes/classLime/items/lessonPlum/tasks/taskLinkedTwo',
  'classes/classLime/items/lessonPlum/tasks/taskOrphanLink',
  'classes/classLime/items/lessonPlum/tasks/taskFromColleague',
  'classes/classGhost/items/lessonGhost/tasks/taskGhost',
  'sharedDocs/fileNorth/tasks/rowLinked',
  'shares/shareEast/tasks/taskLinkedOne',
  'shares/shareWest/tasks/taskOnlyLink',
];
const LINKS = CLEARED.length; // 10: one of them (taskOrphanLink) to a standalone task that is already gone
const PLACES = '7 in class lessons, 1 in lesson files, 2 in shared copies';
const LEFT_ALONE = 'Left alone: 4 record(s) in other collections called libTasks, 4 lib field(s) in other collections called tasks, 1 lib field(s) in lesson tasks that are not a link.';
// Every record at classes/{id}/items/{id}/tasks/{id}, sharedDocs/{id}/tasks/{id} and shares/{id}/tasks/{id}, linked or not.
const LOOKED_AT = 'Lesson tasks looked at: 17 (12 in class lessons, 2 in lesson files, 3 in shared copies).';
// libEcho05.
const UNLINKED = 'Standalone tasks with no lesson task linked to them: 1.';
// Nothing a teacher would recognise may reach a GitHub log: no ids, names or titles from the data.
const PRIVATE = [...new Set(Object.keys(data()).flatMap((p) => p.split('/').filter((_, i) => i % 2)))]
  .filter((id) => id.length > 5)
  .concat(['Zebra', 'Bravo listening', 'Charlie debate', 'Delta dictation', 'Echo role', 'Quillfeather', 'Hollowell', 'Kiwi', 'Lime', 'Mango', 'Plum', 'North', 'libLongGone', 'taskGoneAway', 'example.test']);
// ------------------------------------------------------------------------------- hostile data
// Ids as long as Firestore allows, and with every character that might confuse a path.
const LONG = 'L'.repeat(1400);
const ODD = 'odd id %2F ∕ .. # ? [x] * ~ é 語 \\ "q"';
// What a lesson task's lib may hold that is not a link as the app wrote one ({ uid, id }, two plain
// ids). None of these may be cleared.
const NOT_LINKS = [
  'reading list', '', 0, false, NaN, [], {}, { id: 'libAlpha01' }, { uid: 'teacherAda7' }, { uid: 'teacherAda7', id: 'libAlpha01', extra: 1 },
  { uid: '', id: 'libAlpha01' }, { uid: 'teacherAda7', id: '' }, { uid: 'teacher/Ada7', id: 'libAlpha01' }, { uid: 'teacherAda7', id: 'lib/Alpha01' },
  { uid: 7, id: 'libAlpha01' }, { uid: 'teacherAda7', id: null }, { uid: 'teacherAda7', id: ['libAlpha01'] }, { uid: 'teacherAda7', id: day(1) },
  [linkTo('teacherAda7', 'libAlpha01')], { lib: linkTo('teacherAda7', 'libAlpha01') }, day(1), new GeoPoint(1, 2), db.doc('users/teacherAda7/libTasks/libAlpha01'), Buffer.from('libAlpha01'),
];
function hostile() {
  const base = data();
  const link = linkTo('teacherAda7', 'libAlpha01');
  const all = {
    ...base,
    // Records that are nobody's standalone task, each with a lib field that looks like a link.
    'orgs/orgOak': { ...base['orgs/orgOak'], limits: { teachers: 5, classes: 10, learners: 200, callMinutes: 600 }, usage: { classes: 3, learners: 41, bytes: 123456, callMinutes: 12 }, lib: link },
    'classes/classPear': { ...base['classes/classPear'], lib: link },
    'sharedDocs/fileSouth': { ...base['sharedDocs/fileSouth'], lib: link },
    'users/teacherCal9': { ...base['users/teacherCal9'], lib: link },
    'classes/classPear/answers/taskFree_learnerDee1': { learnerUid: 'learnerDee1', itemId: 'lessonFig', taskId: 'taskFree', responses: { g1: 'gone' }, checked: false, lib: link },
    'classes/classPear/items/lessonFig/tasks/taskFree/versions/verWithLib': { title: 'An earlier version', content: body('An earlier version'), lib: link },
    'classes/classPear/items/lessonFig/tasks/taskFree/private/body': { content: body('The body'), lib: link },

    // A standalone task whose list of lessons points at everything but a lesson task of its own.
    'users/teacherEve5/libTasks/libEvil': {
      title: 'Evil list',
      uses: [
        'users/teacherAda7', 'users/teacherAda7/media/mediaOne', 'accounts/teacherAda7', 'orgs/orgOak', 'classes/classPear', 'classes/classPear/items/lessonFig/tasks/taskFree',
        'classPear/lessonFig/taskFree', 'classPear/answers/taskFree_learnerDee1', 'classKiwi/lessonMango/taskPlain', '../../accounts/teacherAda7', '../..', '.', '..', '/', '//', '///',
        'a/b', 'a/b/c/d/e/f', 'classes//items//tasks/', 'classPear//taskFree', '__name__', '__id__/__id__/__id__', LONG, `${LONG}/${LONG}/${LONG}`, ODD,
        { classId: 'classPear', itemId: 'lessonFig', taskId: 'taskFree' }, null, true, 0, day(1), db.doc('classes/classPear/items/lessonFig/tasks/taskFree'),
      ],
    },
    // Under it, a record at a path that ends like a lesson task's. It is part of the standalone task.
    'users/teacherEve5/libTasks/libEvil/classes/classPear/items/lessonFig/tasks/taskFree': lessonTask('Under a standalone task', 0, { lib: link }),
    // The same id as another teacher's standalone task, and a list naming a task whose lib has that id.
    'users/teacherEve5/libTasks/libAlpha01': { title: 'Same id, another teacher', uses: ['classPear/lessonFig/notLink7', 'classKiwi/lessonMango/taskNullLink', 'classLime/lessonPlum/taskOddLink'] },
    // Ids that are the names of collections, as long as an id can be, and full of odd characters.
    'users/teacherEve5/libTasks/tasks': { title: 'A standalone task called tasks' },
    'users/teacherEve5/libTasks/tasks/tasks/tasks': { title: 'Under it', lib: linkTo('teacherEve5', 'tasks') },
    [`users/teacherEve5/libTasks/${LONG}`]: { title: 'A very long id' },
    [`users/teacherEve5/libTasks/${ODD}`]: { title: 'An odd id' },
    [`users/${ODD}/libTasks/plain`]: {},
    'users/libTasks/libTasks/libTasks': { title: 'A teacher whose id is libTasks' },
    'users/users/libTasks/users': { title: 'A teacher whose id is users' },

    // Collections called libTasks that are not users/{uid}/libTasks.
    'libTasks/users/libTasks/nearMiss1': { title: 'Under a root collection called libTasks' },
    'users/teacherEve5/archive/archEve/libTasks/nearMiss2': { title: 'Deeper under a teacher' },
    'orgs/orgOak/users/teacherEve5/libTasks/nearMiss3': { title: 'Under an organisation' },
    'classes/users/libTasks/nearMiss4': { title: 'Under a class called users' },
    'usersx/teacherEve5/libTasks/nearMiss5': { title: 'Under a collection that only starts with users' },
    // Under a standalone task that is itself gone: the script starts from the tasks that exist.
    'users/teacherEve5/libTasks/ghostParent/libTasks/nearMiss6': { title: 'Under a standalone task that is gone' },
    'users/teacherEve5/libTasks/ghostParent/private/key': { g1: 1 },

    // Collections called tasks that are not lesson tasks, each with a lib that looks like a link.
    'classes/classPear/tasks/nearTask1': { title: 'Straight under a class', lib: link },
    'sharedDocs/fileNorth/tasks/rowLinked/tasks/nearTask2': { title: 'Under a lesson file task', lib: link },
    'shares/shareEast/tasks/taskLinkedOne/tasks/nearTask3': { title: 'Under a shared copy', data: { lib: link }, lib: link },
    'shares/shareEast/items/itemX/tasks/nearTask4': { title: 'A class path under a shared copy', lib: link, data: { lib: link } },
    'sharedDocs/fileNorth/items/itemX/tasks/nearTask5': { title: 'A class path under a file', lib: link },
    'users/teacherEve5/classes/classPear/items/lessonFig/tasks/nearTask6': { title: 'A class path under a teacher', lib: link },
    'classes/classPear/lessons/lessonFig/tasks/nearTask7': { title: 'Not under items', lib: link },
    'classesx/classPear/items/lessonFig/tasks/nearTask8': { title: 'Not under classes', lib: link },
    'tasks/tasks/tasks/tasks': { title: 'tasks all the way down', lib: link },

    // Lesson tasks whose link-shaped value is not in the field that holds the link there.
    'shares/shareEast/tasks/topLevelLib': { data: { kind: 'task', title: 'A shared copy with lib at the top' }, lib: link, key: {}, order: 5 },
    'classes/classPear/items/lessonFig/tasks/dataLib': lessonTask('A class task with data.lib', 60, { data: { lib: link } }),
    'shares/shareEast/tasks/dataNotAMap': { data: 'not a map', key: {}, order: 6 },
    // Lesson tasks in a file and a shared copy whose lib is not a link.
    'sharedDocs/fileNorth/tasks/notLinkRow': { order: 2, kind: 'task', title: 'North row with an odd lib', content: body('North row with an odd lib'), lib: 'libCharlie03' },
    'shares/shareEast/tasks/notLinkShare': { data: { kind: 'task', title: 'A shared copy with an odd lib', lib: ['teacherAda7', 'libAlpha01'] }, key: {}, order: 7 },

    // Real links, to be cleared: to these standalone tasks, to one that is nowhere, from long and odd ids.
    'classes/classPear/items/lessonFig/tasks/linkedEvil': lessonTask('Linked to the evil list', 40, { lib: linkTo('teacherEve5', 'libEvil') }),
    'classes/classPear/items/lessonFig/tasks/linkedSameId': lessonTask('Linked to the same id', 41, { lib: linkTo('teacherEve5', 'libAlpha01') }),
    'classes/classPear/items/lessonFig/tasks/linkedLong': lessonTask('Linked to the long id', 42, { lib: linkTo('teacherEve5', LONG) }),
    'classes/classPear/items/lessonFig/tasks/linkedOdd': lessonTask('Linked to the odd id', 43, { lib: linkTo(ODD, 'plain') }),
    // An organisation's record has this id, but no teacher's standalone task does.
    'classes/classPear/items/lessonFig/tasks/linkedNowhere': lessonTask('Linked to nothing', 44, { lib: linkTo('orgOak', 'orgShared') }),
    // Fields whose names have a dot in them are fields of their own, not the link.
    'classes/classPear/items/lessonFig/tasks/linkedDotted': lessonTask('Linked, with dotted names', 45, { lib: link, 'data.lib': 'a field of its own, not the link', 'lib.id': 'a field of its own' }),
    [`classes/classPear/items/lessonFig/tasks/${LONG}`]: lessonTask('A lesson task with a very long id', 46, { lib: link }),
    [`classes/${ODD}/items/${ODD}/tasks/${ODD}`]: lessonTask('A lesson task with odd ids', 0, { lib: link }),
    // Fields whose names are one letter, one space or one mark away from lib: not the link.
    'classes/classPear/items/lessonFig/tasks/linkedNearNames': lessonTask('Linked, with names near lib', 47, { lib: link, Lib: link, LIB: link, ' lib': link, 'lib ': link, '`lib`': link, libId: 'libAlpha01', lib_: link, 'lib.uid': 'teacherAda7', ['li\u200bb']: link }),
    // As large as a record gets, near enough: the whole of it is compared.
    'classes/classPear/items/lessonFig/tasks/linkedLarge': lessonTask('Linked, and very large', 48, { lib: link, transcript: 'A long transcript. '.repeat(50_000) }),
    'shares/shareWest/tasks/shareDotted': { data: { kind: 'task', title: 'A shared copy with dotted names', lib: linkTo('teacherBen8', 'libCharlie03'), 'lib.id': 'a field of its own, inside' }, 'data.lib': 'a field of its own, at the top', key: {}, order: 1 },
  };
  NOT_LINKS.forEach((lib, i) => {
    all[`classes/classPear/items/lessonFig/tasks/notLink${i}`] = lessonTask(`Not a link ${i}`, 100 + i, { lib });
  });
  return all;
}
const GONE_HOSTILE = [
  ...GONE,
  'users/teacherEve5/libTasks/libEvil',
  'users/teacherEve5/libTasks/libEvil/classes/classPear/items/lessonFig/tasks/taskFree',
  'users/teacherEve5/libTasks/libAlpha01',
  'users/teacherEve5/libTasks/tasks',
  'users/teacherEve5/libTasks/tasks/tasks/tasks',
  `users/teacherEve5/libTasks/${LONG}`,
  `users/teacherEve5/libTasks/${ODD}`,
  `users/${ODD}/libTasks/plain`,
  'users/libTasks/libTasks/libTasks',
  'users/users/libTasks/users',
];
const CLEARED_HOSTILE = [
  ...CLEARED,
  'classes/classPear/items/lessonFig/tasks/linkedEvil',
  'classes/classPear/items/lessonFig/tasks/linkedSameId',
  'classes/classPear/items/lessonFig/tasks/linkedLong',
  'classes/classPear/items/lessonFig/tasks/linkedOdd',
  'classes/classPear/items/lessonFig/tasks/linkedNowhere',
  'classes/classPear/items/lessonFig/tasks/linkedDotted',
  'classes/classPear/items/lessonFig/tasks/linkedNearNames',
  'classes/classPear/items/lessonFig/tasks/linkedLarge',
  `classes/classPear/items/lessonFig/tasks/${LONG}`,
  `classes/${ODD}/items/${ODD}/tasks/${ODD}`,
  'shares/shareWest/tasks/shareDotted',
];
// One step away from a standalone task or a lesson task: each must be exactly as it was.
const STAYS_HOSTILE = [
  'libTasks/users/libTasks/nearMiss1',
  'users/teacherEve5/archive/archEve/libTasks/nearMiss2',
  'orgs/orgOak/users/teacherEve5/libTasks/nearMiss3',
  'classes/users/libTasks/nearMiss4',
  'usersx/teacherEve5/libTasks/nearMiss5',
  'users/teacherEve5/libTasks/ghostParent/libTasks/nearMiss6',
  'users/teacherEve5/libTasks/ghostParent/private/key',
  'classes/classPear/tasks/nearTask1',
  'sharedDocs/fileNorth/tasks/rowLinked/tasks/nearTask2',
  'shares/shareEast/tasks/taskLinkedOne/tasks/nearTask3',
  'shares/shareEast/items/itemX/tasks/nearTask4',
  'sharedDocs/fileNorth/items/itemX/tasks/nearTask5',
  'users/teacherEve5/classes/classPear/items/lessonFig/tasks/nearTask6',
  'classes/classPear/lessons/lessonFig/tasks/nearTask7',
  'classesx/classPear/items/lessonFig/tasks/nearTask8',
  'tasks/tasks/tasks/tasks',
  'shares/shareEast/tasks/topLevelLib',
  'classes/classPear/items/lessonFig/tasks/dataLib',
  'shares/shareEast/tasks/dataNotAMap',
  'sharedDocs/fileNorth/tasks/notLinkRow',
  'shares/shareEast/tasks/notLinkShare',
  'classes/classPear/items/lessonFig/tasks/taskFree/versions/verWithLib',
  'classes/classPear/items/lessonFig/tasks/taskFree/private/body',
  'users/teacherCal9',
];
const PRIVATE_HOSTILE = [...new Set([...PRIVATE, 'teacherEve5', 'Evil list', ...Object.keys(hostile()).flatMap((p) => p.split('/').filter((_, i) => i % 2))])].filter((id) => id.length > 5 && id !== 'libTasks');

// Every line the script may print when it is asked for counts only.
const COUNT_LINES = [
  /^Would delete \d+ standalone task\(s\) from \d+ teacher\(s\), with \d+ record\(s\) under them\. Would clear \d+ link\(s\): \d+ in class lessons, \d+ in lesson files, \d+ in shared copies; \d+ of them to a standalone task that is already gone\.$/,
  /^Deleted \d+ standalone task\(s\) from \d+ teacher\(s\), with \d+ record\(s\) under them\. Cleared \d+ link\(s\) of \d+ found: \d+ in class lessons, \d+ in lesson files, \d+ in shared copies; \d+ of them to a standalone task that was already gone\.$/,
  /^Left alone: \d+ record\(s\) in other collections called libTasks, \d+ lib field\(s\) in other collections called tasks, \d+ lib field\(s\) in lesson tasks that are not a link\.$/,
  /^Standalone tasks with no lesson task linked to them: \d+\.$/,
  /^Lesson tasks looked at: \d+ \(\d+ in class lessons, \d+ in lesson files, \d+ in shared copies\)\.$/,
  /^Compared \d+ lesson task\(s\) before and after: only the link changed\.$/,
  /^Nothing was changed\. To delete, run again with --confirm --expect=(\d+) \(on GitHub: tick the box and give \1\)\. This can’t be undone\.$/,
  /^Stopped: this run found \d+ standalone task\(s\), not the \d+ expected\. Nothing was changed\. Run the preview again and read its counts before deleting\.$/,
  /^Standalone tasks left: \d+\.$/,
  /^Lesson tasks still linked to a standalone task: \d+ \(\d+ in class lessons, \d+ in lesson files, \d+ in shared copies\)\.$/,
  /^Something is left\. Nothing was changed\. Run the delete again, then check again\.$/,
  /^Nothing is left: no standalone tasks, and no lesson task is linked to one\.$/,
  /^Stopped: A lesson task was not the same after its link was cleared\. Nothing was deleted in this run\.$/,
  /^Stopped: A (record that is not|standalone task was still) [a-z ]+\.$/,
  // An error is a number, a name in capitals, or its kind: never a message.
  /^Stopped while [a-z ]+: error (\d+|[A-Z][A-Z0-9_]+|TypeError|RangeError|unknown)\.$/,
  /^Before it stopped: \d+ link\(s\) cleared, \d+ standalone task\(s\) deleted\. (It is safe to run this again|Don’t run this again until someone has looked at why it stopped)\.$/,
  /^Nothing was changed\.$/,
];
function countsOnly(r, label, words = PRIVATE) {
  for (const word of words) assert.equal(r.out.includes(word), false, `${label}: the output names “${word.slice(0, 60)}”.`);
  // Node's own warnings are not the script's; every other line must be a known line of counts.
  const lines = [...r.stdout.split('\n'), ...r.stderr.split('\n').filter((l) => !/^\(node:\d+\) |^\(Use `node --trace-/.test(l))].filter(Boolean);
  assert.ok(lines.length > 0, `${label}: nothing was printed.`);
  for (const line of lines) assert.ok(COUNT_LINES.some((re) => re.test(line)), `${label}: unexpected line: ${line}`);
}

async function seed(all = data()) {
  await reset();
  let batch = db.batch();
  for (const [path, fields] of Object.entries(all)) batch.set(db.doc(path), fields);
  await batch.commit();
  return dump();
}
// The data after a complete delete run: the standalone tasks gone, the links cleared, the rest as it was.
function expected(before, gone = GONE, cleared = CLEARED) {
  const want = structuredClone(fieldsOf(before));
  for (const path of gone) delete want[path];
  for (const path of cleared) {
    if (path.startsWith('shares/')) delete want[path].data.lib;
    else delete want[path].lib;
  }
  return want;
}
// After a run: what is there is what should be, and nothing but the cleared tasks was written at all.
function onlyTheseChanged(before, after, changed, label) {
  for (const path of Object.keys(after)) {
    if (changed.includes(path)) assert.notDeepEqual(after[path].written, before[path].written, `${label}: ${path} was not written.`);
    else assert.deepEqual(after[path].written, before[path].written, `${label}: ${path} was written, and should not have been.`);
  }
}

// --------------------------------------------------------------------------------------- the checks

try {
  // Wrong arguments: nothing runs.
  {
    const before = await seed();
    for (const args of [['--delete'], ['--confirm', '--check'], ['--confirm', 'extra'], ['--expect=5'], ['--check', '--expect=5'], ['--confirm', '--expect=five'], ['--confirm', '--expect='], ['--confirm', '--expect=-5'], ['--confirm', '--expect=5 '], ['--confirm', '--expect=1e3'], ['--confirm', '--expect=5', '--expect=6'], ['--confirm', '--expect=5', '--expect=5'], ['--confirm', '--confirm'], ['--confirm', '--expect=1234567890']]) {
      const r = run(args);
      assert.equal(r.status, 2, `${args.join(' ')} should be refused.`);
    }
    assert.deepEqual(await dump(), before);
    pass('Arguments it does not know are refused, and nothing changes');
  }

  // Preview, delete, check: the journey the workflow takes.
  {
    const before = await seed();
    // Every expectation below is about this data, so make sure the seed is what it says.
    for (const path of [...GONE, ...CLEARED]) assert.ok(before[path], `The seed has no ${path}.`);

    let r = run(['--check']);
    assert.equal(r.status, 1, r.out);
    assert.match(r.stdout, /^Standalone tasks left: 5\.$/m);
    assert.match(r.stdout, new RegExp(`^Lesson tasks still linked to a standalone task: ${LINKS} \\(${PLACES}\\)\\.$`, 'm'));
    assert.ok(r.stdout.includes(LEFT_ALONE), r.stdout);
    assert.ok(r.stdout.includes(LOOKED_AT), r.stdout);
    countsOnly(r, 'check before');
    assert.deepEqual(await dump(), before);
    pass('--check fails before the delete, says what is left and changes nothing');

    r = run([], { summary: false });
    assert.equal(r.status, 0, r.out);
    assert.match(r.stdout, /^task {2}teacherAda7\/libAlpha01 {2}“Zebra crossing gap fill” {2}used in 3 lesson\(s\), 5 record\(s\) under it$/m);
    assert.match(r.stdout, /^task {2}teacherBen8\/libDelta04 {2}“Delta dictation” {2}used in 0 lesson\(s\), 0 record\(s\) under it$/m);
    assert.match(r.stdout, /^task {2}teacherCal9\/libEcho05 {2}“Echo role play” {2}used in 0 lesson\(s\), 0 record\(s\) under it$/m);
    assert.match(r.stdout, /^link {2}classes\/classKiwi\/items\/lessonMango\/tasks\/taskCopied {2}to teacherAda7\/libAlpha01$/m);
    assert.match(r.stdout, /^link {2}shares\/shareEast\/tasks\/taskLinkedOne {2}to teacherAda7\/libAlpha01$/m);
    assert.match(r.stdout, /^link {2}classes\/classLime\/items\/lessonPlum\/tasks\/taskOrphanLink {2}to teacherAda7\/libLongGone {2}\(already gone\)$/m);
    assert.match(r.stdout, /^left alone {2}orgs\/orgOak\/libTasks\/orgShared$/m);
    assert.match(r.stdout, /^left alone, not a link {2}classes\/classLime\/items\/lessonPlum\/tasks\/taskOddLink$/m);
    assert.equal(r.stdout.match(/^left alone, not a link {2}/gm).length, 1);
    assert.equal(r.stdout.match(/\(already gone\)$/gm).length, 1);
    for (const path of CLEARED) assert.ok(r.stdout.includes(`link  ${path}  to `), `The listing has no link for ${path}.`);
    assert.equal(r.stdout.match(/^link {2}/gm).length, CLEARED.length);
    assert.equal(r.stdout.match(/^task {2}/gm).length, STANDALONE.length);
    assert.equal(r.stdout.match(/^left alone {2}/gm).length, 4);
    assert.ok(r.stdout.includes('Nothing was changed.'));
    assert.deepEqual(await dump(), before);
    pass('A preview lists every standalone task and link, and changes nothing at all');

    r = run([]);
    assert.equal(r.status, 0, r.out);
    assert.ok(r.stdout.includes(`Would delete 5 standalone task(s) from 3 teacher(s), with 6 record(s) under them. Would clear ${LINKS} link(s): ${PLACES}; 1 of them to a standalone task that is already gone.`), r.stdout);
    assert.ok(r.stdout.includes(LEFT_ALONE), r.stdout);
    assert.ok(r.stdout.includes(UNLINKED), r.stdout);
    assert.ok(r.stdout.includes(LOOKED_AT), r.stdout);
    countsOnly(r, 'preview, counts only');
    assert.match(r.stdout, /^Nothing was changed\. To delete, run again with --confirm --expect=5 \(on GitHub: tick the box and give 5\)\. This can’t be undone\.$/m);
    assert.deepEqual(await dump(), before);
    pass('With CLEANUP_SUMMARY_ONLY=1 the preview prints counts only: no ids, names or titles');

    // The delete acts only on what the preview counted: any other number and it changes nothing.
    for (const expect of ['0', '4', '6', '05000', '999999999']) {
      for (const summary of [true, false]) {
        r = run(['--confirm', `--expect=${expect}`], { summary });
        assert.equal(r.status, 1, r.out);
        assert.ok(r.stderr.includes(`Stopped: this run found 5 standalone task(s), not the ${Number(expect)} expected. Nothing was changed. Run the preview again and read its counts before deleting.`), r.out);
        assert.equal(/Deleted|Cleared|Before it stopped|link {2}|task {2}/.test(r.out), false, r.out);
        if (summary) countsOnly(r, `delete expecting ${expect}`);
        assert.deepEqual(await dump(), before);
      }
    }
    pass('A delete given another number than the preview found stops before it changes anything');

    r = run(['--confirm', '--expect=5']);
    assert.equal(r.status, 0, r.out);
    assert.ok(r.stdout.includes(`Deleted 5 standalone task(s) from 3 teacher(s), with 6 record(s) under them. Cleared ${LINKS} link(s) of ${LINKS} found: ${PLACES}; 1 of them to a standalone task that was already gone.`), r.stdout);
    assert.ok(r.stdout.includes(LEFT_ALONE), r.stdout);
    assert.ok(r.stdout.includes(`Compared ${LINKS} lesson task(s) before and after: only the link changed.`), r.stdout);
    assert.ok(r.stdout.includes(UNLINKED), r.stdout);
    assert.ok(r.stdout.includes(LOOKED_AT), r.stdout);
    countsOnly(r, 'delete, counts only');
    const after = await dump();
    assert.deepEqual(fieldsOf(after), expected(before));
    onlyTheseChanged(before, after, CLEARED, 'delete');
    // Said once more in plain sight, for the records that matter most.
    for (const path of STANDALONE) assert.equal((await db.doc(path).get()).exists, false);
    assert.equal((await db.collection('users/teacherAda7/libTasks').listDocuments()).length, 0);
    assert.equal((await db.collection('users/teacherBen8/libTasks').listDocuments()).length, 0);
    for (const path of ['libTasks/rootLevel', 'orgs/orgOak/libTasks/orgShared', 'users/teacherAda7/archive/archOne/libTasks/deepOne', 'classes/classPear/libTasks/classOne', 'classes/classPear/libTasks/classOne/private/key']) assert.deepEqual(after[path], before[path], path);
    for (const path of ['tasks/rootTask', 'orgs/orgOak/tasks/orgTask', 'users/teacherAda7/tasks/todoOne', 'classes/classPear/items/lessonFig/tasks/taskFree/tasks/nestedTask']) assert.ok(after[path].fields.lib, path);
    assert.equal(after['classes/classKiwi/items/lessonMango/tasks/taskNullLink'].fields.lib, null);
    assert.equal(after['classes/classLime/items/lessonPlum/tasks/taskOddLink'].fields.lib, 'libAlpha01');
    assert.equal(after['classes/classKiwi/items/lessonMango/tasks/taskLinkedOne'].fields.content.content[1].attrs.lib, 'not the link');
    assert.deepEqual(after['users/teacherAda7/libPlaces/classKiwi__taskLinkedOne'], before['users/teacherAda7/libPlaces/classKiwi__taskLinkedOne']);
    pass('--confirm deletes exactly the standalone tasks and what is under them, clears exactly the links, and leaves every other record and field as it was');

    r = run(['--check']);
    assert.equal(r.status, 0, r.out);
    assert.match(r.stdout, /^Standalone tasks left: 0\.$/m);
    assert.match(r.stdout, /^Lesson tasks still linked to a standalone task: 0 \(0 in class lessons, 0 in lesson files, 0 in shared copies\)\.$/m);
    assert.ok(r.stdout.includes('Nothing is left'));
    // As many lesson tasks as before the delete: none went with the standalone tasks.
    assert.ok(r.stdout.includes(LOOKED_AT), r.stdout);
    countsOnly(r, 'check after');
    assert.deepEqual(await dump(), after);
    pass('--check passes after the delete and changes nothing');

    r = run(['--confirm']);
    assert.equal(r.status, 0, r.out);
    assert.ok(r.stdout.includes('Deleted 0 standalone task(s) from 0 teacher(s), with 0 record(s) under them. Cleared 0 link(s) of 0 found: 0 in class lessons, 0 in lesson files, 0 in shared copies; 0 of them to a standalone task that was already gone.'), r.stdout);
    assert.deepEqual(await dump(), after);
    r = run([]);
    assert.equal(r.status, 0, r.out);
    assert.ok(r.stdout.includes('Would delete 0 standalone task(s)'), r.stdout);
    assert.deepEqual(await dump(), after);
    pass('A second --confirm, and a preview after it, find nothing to do and write nothing');

    // A link put back after the delete (an old copy of a lesson would do it): no standalone task is
    // left, so the check must fail on the link alone, in each place a link can be.
    const back = { uid: 'teacherAda7', id: 'libAlpha01' };
    for (const [path, field, places] of [
      ['classes/classKiwi/items/lessonMango/tasks/taskLinkedOne', 'lib', '1 in class lessons, 0 in lesson files, 0 in shared copies'],
      ['sharedDocs/fileNorth/tasks/rowLinked', 'lib', '0 in class lessons, 1 in lesson files, 0 in shared copies'],
      ['shares/shareEast/tasks/taskLinkedOne', 'data.lib', '0 in class lessons, 0 in lesson files, 1 in shared copies'],
    ]) {
      assert.ok(CLEARED.includes(path), path);
      await db.doc(path).update({ [field]: back });
      const withLink = await dump();
      r = run(['--check']);
      assert.equal(r.status, 1, r.out);
      assert.match(r.stdout, /^Standalone tasks left: 0\.$/m);
      assert.ok(r.stdout.includes(`Lesson tasks still linked to a standalone task: 1 (${places}).`), r.stdout);
      assert.ok(r.stdout.includes('Something is left. Nothing was changed.'), r.stdout);
      countsOnly(r, 'check with a link put back');
      assert.deepEqual(await dump(), withLink);
      r = run(['--confirm']);
      assert.equal(r.status, 0, r.out);
      assert.ok(r.stdout.includes(`Deleted 0 standalone task(s) from 0 teacher(s), with 0 record(s) under them. Cleared 1 link(s) of 1 found: ${places}; 1 of them to a standalone task that was already gone.`), r.stdout);
      const again = await dump();
      onlyTheseChanged(withLink, again, [path], 'a link put back');
      assert.deepEqual(fieldsOf(again), fieldsOf(after));
      assert.equal(run(['--check']).status, 0);
    }
    pass('A link put back after the delete fails the check on its own, in a class lesson, a lesson file and a shared copy, and the next delete clears only it');
  }

  // A run that dies half-way, then is run again, ends where a clean run ends.
  for (const [fault, label, halfWay] of [
    ['kill-after-first-link', 'killed after the first link was cleared', (before, mid) => {
      assert.equal(CLEARED.filter((p) => JSON.stringify(mid[p].fields) !== JSON.stringify(before[p].fields)).length, 1, 'One link should be cleared.');
      for (const path of GONE) assert.deepEqual(mid[path], before[path], `${path} should not be touched before every link is cleared.`);
    }],
    ['kill-under-task', 'killed while deleting what is under a standalone task', (before, mid) => {
      for (const path of CLEARED) assert.notDeepEqual(mid[path].written, before[path].written, `${path} should be cleared before anything is deleted.`);
      assert.equal(GONE.filter((p) => !mid[p]).length, 1, 'One record under a task should be gone.');
      // The task itself is deleted last, so the next run still finds it.
      for (const path of STANDALONE) assert.deepEqual(mid[path], before[path]);
    }],
    ['kill-after-first-task', 'killed after the first standalone task was deleted', (before, mid) => {
      const left = STANDALONE.filter((p) => mid[p]);
      assert.equal(left.length, STANDALONE.length - 1, 'One standalone task should be gone.');
      // Nothing is left under the one that went, and the others are whole.
      for (const path of GONE) assert.equal(!!mid[path], left.some((t) => path === t || path.startsWith(t + '/')), path);
    }],
  ]) {
    const before = await seed();
    let r = run(['--confirm'], { fault });
    assert.equal(r.signal, 'SIGKILL', r.out);
    const mid = await dump();
    halfWay(before, mid);
    // Whatever was reached, nothing outside the plan was written.
    assert.deepEqual(Object.keys(mid).filter((p) => !GONE.includes(p)).sort(), Object.keys(before).filter((p) => !GONE.includes(p)).sort());
    onlyTheseChanged(before, mid, CLEARED.filter((p) => mid[p].written.$timestamp !== before[p].written.$timestamp), fault);
    assert.equal(run(['--check']).status, 1);
    r = run(['--confirm']);
    assert.equal(r.status, 0, r.out);
    countsOnly(r, fault);
    const after = await dump();
    assert.deepEqual(fieldsOf(after), expected(before));
    onlyTheseChanged(before, after, CLEARED, fault);
    assert.equal(run(['--check']).status, 0);
    pass(`A run ${label}, then run again, ends in the same place as a clean run`);
  }

  // A write that changes more than the link: the run stops there, before any standalone task is deleted.
  {
    const before = await seed();
    const r = run(['--confirm'], { fault: 'tamper' });
    assert.equal(r.status, 1, r.out);
    assert.equal(r.signal, null);
    assert.ok(r.stderr.includes('Stopped: A lesson task was not the same after its link was cleared. Nothing was deleted in this run.'), r.out);
    // It is the script's own alarm, not a passing fault: it must not say that running again is safe.
    assert.ok(r.stderr.includes('Before it stopped: 0 link(s) cleared, 0 standalone task(s) deleted. Don’t run this again until someone has looked at why it stopped.'), r.out);
    assert.equal(r.out.includes('It is safe to run this again'), false, r.out);
    countsOnly(r, 'tamper');
    const after = await dump();
    for (const path of GONE) assert.deepEqual(after[path], before[path], `${path} must not be deleted after a difference.`);
    const touched = Object.keys(after).filter((p) => after[p].written.$timestamp !== before[p].written.$timestamp);
    assert.equal(touched.length, 1, 'It should stop at the first difference.');
    assert.ok(CLEARED.includes(touched[0]));
    assert.equal(after[touched[0]].fields.title, 'Changed by a fault');
    const named = run(['--confirm'], { fault: 'tamper', summary: false });
    assert.equal(named.status, 1, named.out);
    assert.match(named.stderr, /^Stopped: A lesson task was not the same after its link was cleared\. Nothing was deleted in this run\. {2}(classes|sharedDocs|shares)\/\S+$/m);
    const again = await dump();
    for (const path of GONE) assert.deepEqual(again[path], before[path]);
    pass('If a task is not the same after its link is cleared, the run stops with an error and deletes nothing');
  }

  // A teacher saving or deleting the task at the same moment is not a difference, and is not lost.
  for (const [fault, label] of [['saved-before', 'before the link is cleared'], ['saved-after', 'just after the link is cleared']]) {
    const before = await seed();
    const r = run(['--confirm'], { fault });
    assert.equal(r.status, 0, r.out);
    assert.ok(r.stdout.includes('Deleted 5 standalone task(s)') && r.stdout.includes(`Cleared ${LINKS} link(s) of ${LINKS} found`), r.stdout);
    const after = await dump();
    const saved = Object.keys(after).filter((p) => after[p].fields.savedMeanwhile);
    assert.equal(saved.length, 1);
    assert.ok(CLEARED.includes(saved[0]));
    const want = expected(before);
    want[saved[0]].savedMeanwhile = fault === 'saved-before' ? 'before' : 'after';
    assert.deepEqual(fieldsOf(after), want);
    assert.equal(run(['--check']).status, 0);
    pass(`A teacher saving the task ${label} keeps their change, and the run finishes`);
  }
  // A write that got through although its reply was lost is still checked, and still counted.
  {
    const before = await seed();
    const r = run(['--confirm'], { fault: 'lost-reply' });
    assert.equal(r.status, 0, r.out);
    assert.ok(r.stdout.includes('Deleted 5 standalone task(s)') && r.stdout.includes(`Cleared ${LINKS} link(s) of ${LINKS} found`), r.stdout);
    const after = await dump();
    assert.deepEqual(fieldsOf(after), expected(before));
    onlyTheseChanged(before, after, CLEARED, 'lost-reply');
    pass('A write whose reply is lost is found to have got through, and the run finishes');
  }
  {
    const before = await seed();
    const r = run(['--confirm'], { fault: 'gone-before' });
    assert.equal(r.status, 0, r.out);
    assert.ok(r.stdout.includes('Deleted 5 standalone task(s)') && r.stdout.includes(`Cleared ${LINKS - 1} link(s) of ${LINKS} found`), r.stdout);
    const after = await dump();
    const want = expected(before);
    const gone = CLEARED.filter((p) => !after[p]);
    assert.equal(gone.length, 1);
    delete want[gone[0]];
    assert.deepEqual(fieldsOf(after), want);
    assert.equal(run(['--check']).status, 0);
    pass('A teacher deleting the task at that moment is not an error, and the run finishes');
  }

  // The link becomes something else between the listing and the write: it is no longer ours to clear.
  {
    const at = 'classes/classKiwi/items/lessonMango/tasks/taskCopied';
    const before = await seed();
    const r = run(['--confirm'], { fault: 'reshaped-before', at });
    assert.equal(r.status, 0, r.out);
    assert.ok(r.stdout.includes('Deleted 5 standalone task(s)') && r.stdout.includes(`Cleared ${LINKS - 1} link(s) of ${LINKS} found`), r.stdout);
    const after = await dump();
    const want = expected(before);
    want[at] = { ...fieldsOf(before)[at], lib: 'not a link now' };
    assert.deepEqual(fieldsOf(after), want);
    const check = run(['--check']);
    assert.equal(check.status, 0, check.out);
    assert.ok(check.stdout.includes('2 lib field(s) in lesson tasks that are not a link.'), check.stdout);
    pass('A lib that stops being a link before the script reaches it is left as it is');
  }

  // More than one page of each: 520 standalone tasks, and 520 linked tasks among 550 in one lesson.
  {
    await reset();
    const n = (i) => String(i).padStart(4, '0');
    const writes = [];
    for (let i = 0; i < 520; i++) {
      writes.push([`users/teacherPage/libTasks/page${n(i)}`, { title: `Page task ${i}`, uses: [`classPage/lessonPage/task${n(i)}`] }]);
      writes.push([`classes/classPage/items/lessonPage/tasks/task${n(i)}`, lessonTask(`Page lesson task ${i}`, i, { lib: linkTo('teacherPage', `page${n(i)}`) })]);
    }
    for (let i = 0; i < 30; i++) writes.push([`classes/classPage/items/lessonPage/tasks/plain${n(i)}`, lessonTask(`Page plain task ${i}`, 600 + i)]);
    for (let i = 0; i < writes.length; i += 400) {
      const batch = db.batch();
      for (const [path, fields] of writes.slice(i, i + 400)) batch.set(db.doc(path), fields);
      await batch.commit();
    }
    const lesson = async () => Object.fromEntries((await db.collection('classes/classPage/items/lessonPage/tasks').get()).docs.map((d) => [d.id, plain(d.data())]));
    const before = await lesson();
    let r = run([]);
    assert.ok(r.stdout.includes('Would delete 520 standalone task(s) from 1 teacher(s), with 0 record(s) under them. Would clear 520 link(s): 520 in class lessons, 0 in lesson files, 0 in shared copies; 0 of them to a standalone task that is already gone.'), r.out);
    assert.deepEqual(await lesson(), before);
    r = run(['--confirm']);
    assert.equal(r.status, 0, r.out);
    assert.ok(r.stdout.includes('Deleted 520 standalone task(s) from 1 teacher(s), with 0 record(s) under them. Cleared 520 link(s) of 520 found: 520 in class lessons, 0 in lesson files, 0 in shared copies; 0 of them to a standalone task that was already gone.'), r.out);
    const want = structuredClone(before);
    for (const id of Object.keys(want)) delete want[id].lib;
    assert.equal(Object.keys(before).filter((id) => before[id].lib).length, 520);
    assert.deepEqual(await lesson(), want);
    assert.equal((await db.collection('users/teacherPage/libTasks').listDocuments()).length, 0);
    assert.equal(run(['--check']).status, 0);
    pass('More than a page of standalone tasks and of linked lesson tasks are all found, cleared and deleted');
  }

  // ------------------------------------------------------------------------ attempts to do harm
  // Data made to mislead the script: lists of lessons that point at other people's records, ids that
  // look like collection names, records one step away from a standalone task or a lesson task, and
  // lib fields that are not links. Only the standalone tasks and the links may change.
  {
    const before = await seed(hostile());
    for (const path of [...GONE_HOSTILE, ...CLEARED_HOSTILE]) assert.ok(before[path], `The seed has no ${path}.`);
    const counts = `13 standalone task(s) from 7 teacher(s), with 8 record(s) under them`;
    const places = '17 in class lessons, 1 in lesson files, 3 in shared copies';
    // libEcho05, and four of the hostile ones.
    const unlinked = 'Standalone tasks with no lesson task linked to them: 5.';
    const lookedAt = 'Lesson tasks looked at: 57 (47 in class lessons, 3 in lesson files, 7 in shared copies).';
    const leftAlone = `Left alone: 10 record(s) in other collections called libTasks, 13 lib field(s) in other collections called tasks, ${1 + NOT_LINKS.length + 2} lib field(s) in lesson tasks that are not a link.`;

    let r = run([]);
    assert.equal(r.status, 0, r.out);
    assert.ok(r.stdout.includes(`Would delete ${counts}. Would clear 21 link(s): ${places}; 2 of them to a standalone task that is already gone.`), r.stdout);
    assert.ok(r.stdout.includes(leftAlone), r.stdout);
    assert.ok(r.stdout.includes(unlinked), r.stdout);
    assert.ok(r.stdout.includes(lookedAt), r.stdout);
    countsOnly(r, 'hostile preview', PRIVATE_HOSTILE);
    assert.deepEqual(await dump(), before);
    r = run(['--check']);
    assert.equal(r.status, 1, r.out);
    countsOnly(r, 'hostile check before', PRIVATE_HOSTILE);
    assert.deepEqual(await dump(), before);
    // The full listing copes with every id and value too, and still changes nothing.
    r = run([], { summary: false });
    assert.equal(r.status, 0, r.out);
    assert.equal(r.stdout.match(/^task {2}/gm).length, 13);
    assert.equal(r.stdout.match(/^link {2}/gm).length, 21);
    assert.equal(r.stdout.match(/^left alone {2}/gm).length, 10);
    assert.equal(r.stdout.match(/^left alone, not a link {2}/gm).length, 1 + NOT_LINKS.length + 2);
    assert.deepEqual(await dump(), before);
    pass('Hostile data: the preview and --check count it, name no one, and change nothing');

    r = run(['--confirm']);
    assert.equal(r.status, 0, r.out);
    // The delete acts on exactly what the preview counted.
    assert.ok(r.stdout.includes(`Deleted ${counts}. Cleared 21 link(s) of 21 found: ${places}; 2 of them to a standalone task that was already gone.`), r.stdout);
    assert.ok(r.stdout.includes(leftAlone), r.stdout);
    assert.ok(r.stdout.includes(unlinked), r.stdout);
    assert.ok(r.stdout.includes(lookedAt), r.stdout);
    countsOnly(r, 'hostile delete', PRIVATE_HOSTILE);
    const after = await dump();
    assert.deepEqual(fieldsOf(after), expected(before, GONE_HOSTILE, CLEARED_HOSTILE));
    onlyTheseChanged(before, after, CLEARED_HOSTILE, 'hostile delete');
    // In plain sight: what a list of lessons pointed at, and the records one step away.
    for (const path of ['users/teacherAda7', 'users/teacherAda7/media/mediaOne', 'accounts/teacherAda7', 'orgs/orgOak', 'classes/classPear', 'classes/classPear/items/lessonFig', 'classes/classPear/items/lessonFig/tasks/taskFree', 'classes/classKiwi/answers/taskLinkedOne_learnerDee1', 'classes/classPear/answers/taskFree_learnerDee1', 'sharedDocs/fileNorth', 'sharedDocs/fileSouth', ...STAYS_HOSTILE]) assert.deepEqual(after[path], before[path], path);
    assert.deepEqual(after['orgs/orgOak'].fields.usage, { classes: 3, learners: 41, bytes: 123456, callMinutes: 12 });
    for (const id of NOT_LINKS.keys()) assert.deepEqual(after[`classes/classPear/items/lessonFig/tasks/notLink${id}`], before[`classes/classPear/items/lessonFig/tasks/notLink${id}`]);
    // Fields with names near lib are all still there, and the large task is whole.
    const near = after['classes/classPear/items/lessonFig/tasks/linkedNearNames'].fields;
    assert.deepEqual(Object.keys(near).filter((k) => /lib/i.test(k.replace('\u200b', ''))).sort(), [' lib', 'LIB', 'Lib', '`lib`', 'lib ', 'lib.uid', 'libId', 'lib_', 'li\u200bb'].sort());
    assert.equal(after['classes/classPear/items/lessonFig/tasks/linkedLarge'].fields.transcript.length, 950_000);
    // A field whose name has a dot in it is not the link either.
    assert.equal(after['classes/classPear/items/lessonFig/tasks/linkedDotted'].fields['data.lib'], 'a field of its own, not the link');
    assert.equal(after['classes/classPear/items/lessonFig/tasks/linkedDotted'].fields['lib.id'], 'a field of its own');
    assert.equal(after['shares/shareWest/tasks/shareDotted'].fields['data.lib'], 'a field of its own, at the top');
    assert.deepEqual(after['shares/shareWest/tasks/shareDotted'].fields.data, { kind: 'task', title: 'A shared copy with dotted names', 'lib.id': 'a field of its own, inside' });
    for (const path of GONE_HOSTILE.filter((p) => p.split('/').length === 4)) assert.equal((await db.doc(path).get()).exists, false, path);
    pass('Hostile data: --confirm deletes only users/{uid}/libTasks/{id} and below, clears only { uid, id } links in lesson tasks, and leaves every other record and field as it was');

    r = run(['--check']);
    assert.equal(r.status, 0, r.out);
    assert.ok(r.stdout.includes(leftAlone), r.stdout);
    assert.ok(r.stdout.includes(lookedAt), r.stdout);
    assert.deepEqual(await dump(), after);
    r = run(['--confirm']);
    assert.equal(r.status, 0, r.out);
    assert.deepEqual(await dump(), after);
    pass('Hostile data: --check passes afterwards, and a second --confirm writes nothing');
  }

  // The comparison notices every kind of difference, not only a changed title: each of these writes
  // changes one more thing in the task, and each time the run must stop before anything is deleted.
  {
    const classTask = 'classes/classKiwi/items/lessonMango/tasks/taskLinkedOne';
    const sharedCopy = 'shares/shareEast/tasks/taskLinkedOne';
    const kinds = [
      ['tamper-deep-map', classTask], ['tamper-map-key', classTask], ['tamper-list-order', classTask], ['tamper-list-length', classTask], ['tamper-time', classTask],
      ['tamper-reference', classTask], ['tamper-bytes', classTask], ['tamper-place', classTask], ['tamper-number', classTask], ['tamper-minus-zero', classTask],
      ['tamper-added', classTask], ['tamper-removed', classTask], ['tamper-null-to-missing', classTask], ['tamper-empty-map-to-list', classTask], ['tamper-false-to-null', classTask],
      ['tamper-text-to-number', classTask], ['tamper-content', classTask], ['tamper-share-key', sharedCopy], ['tamper-share-data', sharedCopy],
    ];
    const before = await seed();
    const want = expected(before);
    for (const [fault, at] of kinds) {
      const r = run(['--confirm'], { fault, at });
      assert.equal(r.status, 1, `${fault}: ${r.out}`);
      assert.ok(r.stderr.includes('Stopped: A lesson task was not the same after its link was cleared. Nothing was deleted in this run.'), `${fault}: ${r.out}`);
      assert.ok(r.stderr.includes('Don’t run this again until someone has looked at why it stopped.') && !r.out.includes('It is safe to run this again'), `${fault}: ${r.out}`);
      countsOnly(r, fault);
      const now = await dump();
      // The fault did happen: that task is neither as it was nor as a clean run would leave it.
      assert.notDeepEqual(now[at].fields, before[at].fields, `${fault} did not happen.`);
      assert.notDeepEqual(now[at].fields, want[at], `${fault} did not happen.`);
      // Nothing was deleted, and every other record is as it was or has only lost its link.
      for (const path of GONE) assert.deepEqual(now[path], before[path], `${fault}: ${path} must not be deleted after a difference.`);
      for (const path of Object.keys(before)) {
        if (path === at) continue;
        if (CLEARED.includes(path) && now[path].written.$timestamp !== before[path].written.$timestamp) assert.deepEqual(now[path].fields, want[path], `${fault}: ${path}`);
        else assert.deepEqual(now[path], before[path], `${fault}: ${path}`);
      }
      // Put the tasks back as they were for the next kind.
      const fresh = data();
      const batch = db.batch();
      for (const path of CLEARED) batch.set(db.doc(path), fresh[path]);
      await batch.commit();
      for (const path of CLEARED) before[path] = await dump1(path);
      assert.deepEqual(fieldsOf(before), fieldsOf(await dump()), 'The tasks were not put back as they were.');
    }
    pass(`The comparison stops the run for each of ${kinds.length} kinds of difference: nested maps, lists, times, references, bytes, places, numbers, fields added and taken away, content, and a shared copy's answers`);
  }

  // A run that stops with an error says so with a code, and names no one: an error's message can
  // hold a teacher's id, a record's path or a title.
  {
    const before = await seed();
    for (const [fault, args, code] of [
      ['error-list', [], '7'], ['error-list', ['--check'], '7'], ['error-list', ['--confirm'], '7'],
      ['error-list-names-in-code', [], 'unknown'], ['error-list-names-in-code', ['--confirm'], 'unknown'],
      ['error-uncaught', [], '13'], ['error-uncaught', ['--check'], '13'], ['error-unhandled', [], '13'],
    ]) {
      const r = run(args, { fault });
      assert.equal(r.status, 1, `${fault} ${args}: ${r.out}`);
      assert.match(r.stderr, new RegExp(`^Stopped while [a-z ]+: error ${code}\\.$`, 'm'), `${fault} ${args}: ${r.out}`);
      countsOnly(r, `${fault} ${args}`);
      assert.deepEqual(await dump(), before, `${fault} ${args}: an error before anything is done must change nothing.`);
    }
    // While a link is being cleared: nothing is deleted, and running again finishes the job.
    let r = run(['--confirm'], { fault: 'error-link' });
    assert.equal(r.status, 1, r.out);
    assert.match(r.stderr, /^Stopped while clearing a link: error 14\.$/m, r.out);
    assert.match(r.stderr, /^Before it stopped: 0 link\(s\) cleared, 0 standalone task\(s\) deleted\. It is safe to run this again\.$/m, r.out);
    countsOnly(r, 'error-link');
    assert.deepEqual(await dump(), before);
    // While the second standalone task is being deleted: one is gone, three are whole.
    r = run(['--confirm'], { fault: 'error-second-task' });
    assert.equal(r.status, 1, r.out);
    assert.match(r.stderr, /^Stopped while deleting a standalone task: error 4\.$/m, r.out);
    assert.match(r.stderr, new RegExp(`^Before it stopped: ${LINKS} link\\(s\\) cleared, 1 standalone task\\(s\\) deleted\\. It is safe to run this again\\.$`, 'm'), r.out);
    countsOnly(r, 'error-second-task');
    const mid = await dump();
    assert.equal(STANDALONE.filter((p) => mid[p]).length, STANDALONE.length - 1);
    assert.deepEqual(Object.keys(mid).filter((p) => !GONE.includes(p)).sort(), Object.keys(before).filter((p) => !GONE.includes(p)).sort());
    assert.equal(run(['--check']).status, 1);
    r = run(['--confirm']);
    assert.equal(r.status, 0, r.out);
    const after = await dump();
    assert.deepEqual(fieldsOf(after), expected(before));
    onlyTheseChanged(before, after, CLEARED, 'error-second-task');
    assert.equal(run(['--check']).status, 0);
    // Without counts only, the same error is shown in full to the person running it by hand.
    await seed();
    r = run([], { fault: 'error-list', summary: false });
    assert.equal(r.status, 1, r.out);
    assert.ok(r.stderr.includes('Zebra crossing gap fill'), r.out);
    pass('An error at any point stops the run with a code and no names, changes nothing it should not, and the run can be finished by running it again');
  }

  // Killed after the last link is cleared and before anything is deleted: the next run deletes.
  {
    const before = await seed();
    let r = run(['--confirm'], { fault: 'kill-before-first-delete' });
    assert.equal(r.signal, 'SIGKILL', r.out);
    const mid = await dump();
    for (const path of GONE) assert.deepEqual(mid[path], before[path], path);
    for (const path of CLEARED) assert.notDeepEqual(mid[path].written, before[path].written, path);
    assert.deepEqual(fieldsOf(mid), expected(before, [], CLEARED));
    r = run(['--check']);
    assert.equal(r.status, 1, r.out);
    assert.match(r.stdout, /^Standalone tasks left: 5\.$/m);
    assert.match(r.stdout, /^Lesson tasks still linked to a standalone task: 0 /m);
    r = run(['--confirm']);
    assert.equal(r.status, 0, r.out);
    assert.ok(r.stdout.includes('Deleted 5 standalone task(s)') && r.stdout.includes('Cleared 0 link(s) of 0 found'), r.stdout);
    const after = await dump();
    assert.deepEqual(fieldsOf(after), expected(before));
    onlyTheseChanged(before, after, CLEARED, 'kill-before-first-delete');
    assert.equal(run(['--check']).status, 0);
    pass('A run killed between the last link and the first delete, then run again, ends in the same place as a clean run');
  }

  // On GitHub the log is kept and others can read it. There the script names no one, even if the
  // workflow forgot to ask for counts only.
  {
    const before = await seed();
    for (const args of [[], ['--check']]) {
      const r = run(args, { summary: false, github: true });
      assert.equal(r.status, args.length ? 1 : 0, r.out);
      countsOnly(r, `on GitHub ${args}`);
      assert.deepEqual(await dump(), before);
    }
    let r = run([], { summary: false, github: true, fault: 'error-list' });
    assert.equal(r.status, 1, r.out);
    countsOnly(r, 'on GitHub, an error');
    r = run(['--confirm'], { summary: false, github: true, fault: 'error-uncaught' });
    assert.equal(r.status, 1, r.out);
    countsOnly(r, 'on GitHub, an error nothing catches');
    assert.deepEqual(await dump(), before);
    r = run(['--confirm'], { summary: false, github: true });
    assert.equal(r.status, 0, r.out);
    countsOnly(r, 'on GitHub, delete');
    assert.deepEqual(fieldsOf(await dump()), expected(before));
    // Away from GitHub, and not asked for counts only, the same run would have named them.
    await seed();
    r = run([], { summary: false });
    assert.ok(r.stdout.includes('Zebra crossing gap fill'), r.out);
    pass('On GitHub the script prints counts only, whether or not it is asked to');
  }

  // Two delete runs at the same moment. The workflow's group does not allow it, but nothing in the
  // script may depend on that: together they must end where one run ends, and change nothing else.
  {
    const before = await seed();
    const both = await Promise.all([start(['--confirm']), start(['--confirm'])]);
    for (const r of both) {
      assert.equal(r.status, 0, r.out);
      countsOnly(r, 'two at once');
    }
    const after = await dump();
    assert.deepEqual(fieldsOf(after), expected(before));
    onlyTheseChanged(before, after, CLEARED, 'two at once');
    assert.equal(run(['--check']).status, 0);
    pass('Two delete runs at the same moment end where one run ends, and neither changes anything else');
  }

  // A few thousand of each. Slow, so only when asked: CLEANUP_TEST_SCALE=3000 (the number of standalone
  // tasks; there are as many links, and twice as many lesson tasks without one).
  if (process.env.CLEANUP_TEST_SCALE) {
    const size = Number(process.env.CLEANUP_TEST_SCALE);
    await reset();
    const n = (i) => String(i).padStart(6, '0');
    let batch = db.batch();
    let inBatch = 0;
    const put = async (path, fields) => {
      batch.set(db.doc(path), fields);
      if (++inBatch === 400) {
        await batch.commit();
        batch = db.batch();
        inBatch = 0;
      }
    };
    for (let i = 0; i < size; i++) {
      const teacher = `teacherScale${i % 40}`;
      const lesson = `classes/classScale${i % 60}/items/lessonScale${i % 7}/tasks`;
      await put(`users/${teacher}/libTasks/scale${n(i)}`, { title: `Scale task ${i}`, content: body(`Scale task ${i}`), uses: [`classScale${i % 60}/lessonScale${i % 7}/linked${n(i)}`] });
      await put(`${lesson}/linked${n(i)}`, lessonTask(`Scale lesson task ${i}`, i, { lib: linkTo(teacher, `scale${n(i)}`) }));
      await put(`${lesson}/plainA${n(i)}`, lessonTask(`Scale plain task ${i}`, i));
      await put(`sharedDocs/fileScale${i % 50}/tasks/plainB${n(i)}`, { order: i, kind: 'task', title: `Scale file task ${i}`, content: body(`Scale file task ${i}`) });
    }
    await batch.commit();
    const lessonTasks = async () => {
      const out = {};
      for (const name of ['tasks']) for (const d of (await db.collectionGroup(name).get()).docs) out[d.ref.path] = plain(d.data());
      return out;
    };
    const before = await lessonTasks();
    assert.equal(Object.keys(before).length, size * 3);
    let r = run([], { timeout: 3_600_000 });
    assert.equal(r.status, 0, r.out);
    assert.ok(r.stdout.includes(`Would delete ${size} standalone task(s) from ${Math.min(size, 40)} teacher(s), with 0 record(s) under them. Would clear ${size} link(s): ${size} in class lessons, 0 in lesson files, 0 in shared copies; 0 of them to a standalone task that is already gone.`), r.out);
    const scaleLooked = `Lesson tasks looked at: ${size * 3} (${size * 2} in class lessons, ${size} in lesson files, 0 in shared copies).`;
    assert.ok(r.stdout.includes('Standalone tasks with no lesson task linked to them: 0.'), r.out);
    assert.ok(r.stdout.includes(scaleLooked), r.out);
    console.log(`     preview of ${size}: ${(r.ms / 1000).toFixed(1)} s`);
    assert.deepEqual(await lessonTasks(), before);
    r = run(['--confirm'], { timeout: 3_600_000, fault: 'meter' });
    assert.equal(r.status, 0, r.out);
    assert.ok(r.stdout.includes(`Deleted ${size} standalone task(s) from ${Math.min(size, 40)} teacher(s), with 0 record(s) under them. Cleared ${size} link(s) of ${size} found: ${size} in class lessons, 0 in lesson files, 0 in shared copies; 0 of them to a standalone task that was already gone.`), r.out);
    assert.ok(r.stdout.includes(scaleLooked), r.out);
    assert.ok(r.stdout.includes(`Compared ${size} lesson task(s) before and after: only the link changed.`), r.out);
    console.log(`     delete of ${size}: ${(r.ms / 1000).toFixed(1)} s, ${((r.ms / size)).toFixed(1)} ms for each standalone task and its link; most memory used ${/most memory used: (\d+) MB/.exec(r.stderr)?.[1]} MB`);
    const want = structuredClone(before);
    for (const path of Object.keys(want)) delete want[path].lib;
    assert.deepEqual(await lessonTasks(), want);
    assert.equal((await db.collectionGroup('libTasks').get()).size, 0);
    r = run(['--check'], { timeout: 3_600_000 });
    assert.equal(r.status, 0, r.out);
    assert.ok(r.stdout.includes(scaleLooked), r.out);
    assert.ok(r.stdout.includes('Nothing is left: no standalone tasks, and no lesson task is linked to one.'), r.out);
    console.log(`     check of ${size}: ${(r.ms / 1000).toFixed(1)} s`);
    pass(`${size} standalone tasks and ${size} links among ${size * 3} lesson tasks: the preview and the delete give the same counts, and only the links change`);
  }

  console.log(`${checks} checks passed: removing standalone tasks deletes only them and leaves lessons as they were.`);
} finally {
  await reset().catch(() => {});
  await deleteApp(app);
}
