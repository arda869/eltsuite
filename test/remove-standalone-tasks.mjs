// Run only against a disposable Firestore emulator:
//   npx firebase-tools@14 emulators:exec --only firestore --project demo-remove-standalone-tasks 'node test/remove-standalone-tasks.mjs'
//
// It runs scripts/remove-standalone-tasks.mjs the way .github/workflows/remove-standalone-tasks.yml does
// (a separate process, the same arguments, counts only) and compares everything in the database
// before and after: only standalone tasks go, only lesson tasks' links are cleared, and every other
// record and field is the same.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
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

// The script, as a process of its own. `summary` is CLEANUP_SUMMARY_ONLY=1, as the workflow sets it.
function run(args = [], { summary = true, fault } = {}) {
  const env = { ...process.env, GCLOUD_PROJECT: projectId };
  delete env.GOOGLE_APPLICATION_CREDENTIALS;
  delete env.CLEANUP_SUMMARY_ONLY;
  delete env.CLEANUP_TEST_FAULT;
  if (summary) env.CLEANUP_SUMMARY_ONLY = '1';
  if (fault) {
    env.CLEANUP_TEST_FAULT = fault;
    env.NODE_OPTIONS = `${env.NODE_OPTIONS ?? ''} --import=${faults}`.trim();
  }
  const r = spawnSync(process.execPath, ['scripts/remove-standalone-tasks.mjs', ...args], { cwd: root, env, encoding: 'utf8', timeout: 240_000 });
  return { status: r.status, signal: r.signal, stdout: r.stdout, stderr: r.stderr, out: r.stdout + r.stderr };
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
    // A link that is not the usual shape.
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
];
const STANDALONE = GONE.filter((p) => p.split('/').length === 4);
const CLEARED = [
  'classes/classKiwi/items/lessonMango/tasks/taskLinkedOne',
  'classes/classKiwi/items/lessonMango/tasks/taskCopied',
  'classes/classLime/items/lessonPlum/tasks/taskNowBravo',
  'classes/classLime/items/lessonPlum/tasks/taskLinkedTwo',
  'classes/classLime/items/lessonPlum/tasks/taskOrphanLink',
  'classes/classLime/items/lessonPlum/tasks/taskFromColleague',
  'classes/classLime/items/lessonPlum/tasks/taskOddLink',
  'classes/classGhost/items/lessonGhost/tasks/taskGhost',
  'sharedDocs/fileNorth/tasks/rowLinked',
  'shares/shareEast/tasks/taskLinkedOne',
  'shares/shareWest/tasks/taskOnlyLink',
];
const PLACES = '8 in class lessons, 1 in lesson files, 2 in shared copies';
const LEFT_ALONE = 'Left alone: 4 record(s) in other collections called libTasks, 4 lib field(s) in other collections called tasks.';
// Nothing a teacher would recognise may reach a GitHub log: no ids, names or titles from the data.
const PRIVATE = [...new Set(Object.keys(data()).flatMap((p) => p.split('/').filter((_, i) => i % 2)))]
  .filter((id) => id.length > 5)
  .concat(['Zebra', 'Bravo listening', 'Charlie debate', 'Delta dictation', 'Quillfeather', 'Hollowell', 'Kiwi', 'Lime', 'Mango', 'Plum', 'North', 'libLongGone', 'taskGoneAway', 'example.test']);
// Every line the script may print when it is asked for counts only.
const COUNT_LINES = [
  /^Would delete \d+ standalone task\(s\) from \d+ teacher\(s\), with \d+ record\(s\) under them\. Would clear \d+ link\(s\): \d+ in class lessons, \d+ in lesson files, \d+ in shared copies\.$/,
  /^Deleted \d+ standalone task\(s\) from \d+ teacher\(s\), with \d+ record\(s\) under them\. Cleared \d+ link\(s\) of \d+ found: \d+ in class lessons, \d+ in lesson files, \d+ in shared copies\.$/,
  /^Left alone: \d+ record\(s\) in other collections called libTasks, \d+ lib field\(s\) in other collections called tasks\.$/,
  /^Compared \d+ lesson task\(s\) before and after: only the link changed\.$/,
  /^Nothing was changed\. Run again with --confirm to delete\. This can’t be undone\.$/,
  /^Standalone tasks left: \d+\.$/,
  /^Lesson tasks still linked to a standalone task: \d+ \(\d+ in class lessons, \d+ in lesson files, \d+ in shared copies\)\.$/,
  /^Something is left\. Nothing was changed\. Run the delete again, then check again\.$/,
  /^Nothing is left: no standalone tasks, and no lesson task is linked to one\.$/,
  /^Stopped: A lesson task was not the same after its link was cleared\. Nothing was deleted in this run\.$/,
  /^Stopped: A (record that is not|standalone task was still) [a-z ]+\.$/,
  /^Stopped while [a-z ]+: error \w+\.$/,
  /^Before it stopped: \d+ link\(s\) cleared, \d+ standalone task\(s\) deleted\. It is safe to run this again\.$/,
  /^Nothing was changed\.$/,
];
function countsOnly(r, label) {
  for (const word of PRIVATE) assert.equal(r.out.includes(word), false, `${label}: the output names “${word}”.`);
  // Node's own warnings are not the script's; every other line must be a known line of counts.
  const lines = [...r.stdout.split('\n'), ...r.stderr.split('\n').filter((l) => !/^\(node:\d+\) |^\(Use `node --trace-/.test(l))].filter(Boolean);
  assert.ok(lines.length > 0, `${label}: nothing was printed.`);
  for (const line of lines) assert.ok(COUNT_LINES.some((re) => re.test(line)), `${label}: unexpected line: ${line}`);
}

async function seed() {
  await reset();
  const all = data();
  let batch = db.batch();
  for (const [path, fields] of Object.entries(all)) batch.set(db.doc(path), fields);
  await batch.commit();
  return dump();
}
// The data after a complete delete run: the standalone tasks gone, the links cleared, the rest as it was.
function expected(before) {
  const want = structuredClone(fieldsOf(before));
  for (const path of GONE) delete want[path];
  for (const path of CLEARED) {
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
    for (const args of [['--delete'], ['--confirm', '--check'], ['--confirm', 'extra']]) {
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
    assert.match(r.stdout, /^Standalone tasks left: 4\.$/m);
    assert.match(r.stdout, new RegExp(`^Lesson tasks still linked to a standalone task: 11 \\(${PLACES}\\)\\.$`, 'm'));
    countsOnly(r, 'check before');
    assert.deepEqual(await dump(), before);
    pass('--check fails before the delete, says what is left and changes nothing');

    r = run([], { summary: false });
    assert.equal(r.status, 0, r.out);
    assert.match(r.stdout, /^task {2}teacherAda7\/libAlpha01 {2}“Zebra crossing gap fill” {2}used in 3 lesson\(s\), 5 record\(s\) under it$/m);
    assert.match(r.stdout, /^task {2}teacherBen8\/libDelta04 {2}“Delta dictation” {2}used in 0 lesson\(s\), 0 record\(s\) under it$/m);
    assert.match(r.stdout, /^link {2}classes\/classKiwi\/items\/lessonMango\/tasks\/taskCopied {2}to teacherAda7\/libAlpha01$/m);
    assert.match(r.stdout, /^link {2}shares\/shareEast\/tasks\/taskLinkedOne {2}to teacherAda7\/libAlpha01$/m);
    assert.match(r.stdout, /^left alone {2}orgs\/orgOak\/libTasks\/orgShared$/m);
    for (const path of CLEARED) assert.ok(r.stdout.includes(`link  ${path}  to `), `The listing has no link for ${path}.`);
    assert.equal(r.stdout.match(/^link {2}/gm).length, CLEARED.length);
    assert.equal(r.stdout.match(/^task {2}/gm).length, STANDALONE.length);
    assert.equal(r.stdout.match(/^left alone {2}/gm).length, 4);
    assert.ok(r.stdout.includes('Nothing was changed.'));
    assert.deepEqual(await dump(), before);
    pass('A preview lists every standalone task and link, and changes nothing at all');

    r = run([]);
    assert.equal(r.status, 0, r.out);
    assert.ok(r.stdout.includes(`Would delete 4 standalone task(s) from 2 teacher(s), with 6 record(s) under them. Would clear 11 link(s): ${PLACES}.`), r.stdout);
    assert.ok(r.stdout.includes(LEFT_ALONE), r.stdout);
    countsOnly(r, 'preview, counts only');
    assert.deepEqual(await dump(), before);
    pass('With CLEANUP_SUMMARY_ONLY=1 the preview prints counts only: no ids, names or titles');

    r = run(['--confirm']);
    assert.equal(r.status, 0, r.out);
    assert.ok(r.stdout.includes(`Deleted 4 standalone task(s) from 2 teacher(s), with 6 record(s) under them. Cleared 11 link(s) of 11 found: ${PLACES}.`), r.stdout);
    assert.ok(r.stdout.includes(LEFT_ALONE), r.stdout);
    assert.ok(r.stdout.includes('Compared 11 lesson task(s) before and after: only the link changed.'), r.stdout);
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
    assert.equal(after['classes/classKiwi/items/lessonMango/tasks/taskLinkedOne'].fields.content.content[1].attrs.lib, 'not the link');
    assert.deepEqual(after['users/teacherAda7/libPlaces/classKiwi__taskLinkedOne'], before['users/teacherAda7/libPlaces/classKiwi__taskLinkedOne']);
    pass('--confirm deletes exactly the standalone tasks and what is under them, clears exactly the links, and leaves every other record and field as it was');

    r = run(['--check']);
    assert.equal(r.status, 0, r.out);
    assert.match(r.stdout, /^Standalone tasks left: 0\.$/m);
    assert.match(r.stdout, /^Lesson tasks still linked to a standalone task: 0 \(0 in class lessons, 0 in lesson files, 0 in shared copies\)\.$/m);
    assert.ok(r.stdout.includes('Nothing is left'));
    countsOnly(r, 'check after');
    assert.deepEqual(await dump(), after);
    pass('--check passes after the delete and changes nothing');

    r = run(['--confirm']);
    assert.equal(r.status, 0, r.out);
    assert.ok(r.stdout.includes('Deleted 0 standalone task(s) from 0 teacher(s), with 0 record(s) under them. Cleared 0 link(s) of 0 found: 0 in class lessons, 0 in lesson files, 0 in shared copies.'), r.stdout);
    assert.deepEqual(await dump(), after);
    r = run([]);
    assert.equal(r.status, 0, r.out);
    assert.ok(r.stdout.includes('Would delete 0 standalone task(s)'), r.stdout);
    assert.deepEqual(await dump(), after);
    pass('A second --confirm, and a preview after it, find nothing to do and write nothing');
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
    assert.ok(r.stderr.includes('Before it stopped: 0 link(s) cleared, 0 standalone task(s) deleted.'), r.out);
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
    assert.ok(r.stdout.includes('Deleted 4 standalone task(s)') && r.stdout.includes('Cleared 11 link(s) of 11 found'), r.stdout);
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
    assert.ok(r.stdout.includes('Deleted 4 standalone task(s)') && r.stdout.includes('Cleared 11 link(s) of 11 found'), r.stdout);
    const after = await dump();
    assert.deepEqual(fieldsOf(after), expected(before));
    onlyTheseChanged(before, after, CLEARED, 'lost-reply');
    pass('A write whose reply is lost is found to have got through, and the run finishes');
  }
  {
    const before = await seed();
    const r = run(['--confirm'], { fault: 'gone-before' });
    assert.equal(r.status, 0, r.out);
    assert.ok(r.stdout.includes('Deleted 4 standalone task(s)') && r.stdout.includes('Cleared 10 link(s) of 11 found'), r.stdout);
    const after = await dump();
    const want = expected(before);
    const gone = CLEARED.filter((p) => !after[p]);
    assert.equal(gone.length, 1);
    delete want[gone[0]];
    assert.deepEqual(fieldsOf(after), want);
    assert.equal(run(['--check']).status, 0);
    pass('A teacher deleting the task at that moment is not an error, and the run finishes');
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
    assert.ok(r.stdout.includes('Would delete 520 standalone task(s) from 1 teacher(s), with 0 record(s) under them. Would clear 520 link(s): 520 in class lessons, 0 in lesson files, 0 in shared copies.'), r.out);
    assert.deepEqual(await lesson(), before);
    r = run(['--confirm']);
    assert.equal(r.status, 0, r.out);
    assert.ok(r.stdout.includes('Deleted 520 standalone task(s) from 1 teacher(s), with 0 record(s) under them. Cleared 520 link(s) of 520 found: 520 in class lessons, 0 in lesson files, 0 in shared copies.'), r.out);
    const want = structuredClone(before);
    for (const id of Object.keys(want)) delete want[id].lib;
    assert.equal(Object.keys(before).filter((id) => before[id].lib).length, 520);
    assert.deepEqual(await lesson(), want);
    assert.equal((await db.collection('users/teacherPage/libTasks').listDocuments()).length, 0);
    assert.equal(run(['--check']).status, 0);
    pass('More than a page of standalone tasks and of linked lesson tasks are all found, cleared and deleted');
  }

  console.log(`${checks} checks passed: removing standalone tasks deletes only them and leaves lessons as they were.`);
} finally {
  await reset().catch(() => {});
  await deleteApp(app);
}
