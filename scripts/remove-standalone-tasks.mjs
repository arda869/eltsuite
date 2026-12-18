// Removes standalone tasks (the tasks kept on their own in My Files, users/{uid}/libTasks), now
// that every task lives in a lesson. They are deleted, not moved into a lesson.
//
//   node scripts/remove-standalone-tasks.mjs            what it would delete (changes nothing)
//   node scripts/remove-standalone-tasks.mjs --confirm  deletes it. This can't be undone.
//   node scripts/remove-standalone-tasks.mjs --check    what is left (changes nothing). Fails if anything is.
//
// It deletes the record at exactly users/{uid}/libTasks/{id}, with the records under it, and nothing
// else. A collection called libTasks anywhere else is left alone and counted.
//
// A lesson task that was linked to a standalone task keeps its own content: only its link (lib) is
// cleared. The links are found by looking at every lesson task, not by trusting the standalone
// task's list of lessons (uses): a copied task, a version of a task and a colleague's shared copy all
// carry the link without being on that list. So a link is cleared in a class lesson
// (classes/{id}/items/{id}/tasks/{id}), in a lesson file (sharedDocs/{id}/tasks/{id}) and in a shared
// copy (shares/{id}/tasks/{id}, where it is data.lib). A lib field anywhere else is left alone and
// counted. Each task is read before and after, and every other field must be the same; if one is not,
// the script stops there.
//
// Every link is cleared before any standalone task is deleted, and the records under a task go before
// the task itself. A run that stops half-way can be run again; so can one that finished.
//
// Nothing else is touched: the pictures and sounds a standalone task used live in the teacher's own
// files (users/{uid}/media, users/{uid}/activityMedia), which lessons use too. Folder places
// (users/{uid}/libPlaces) are about lesson tasks, not standalone ones.
//
// With CLEANUP_SUMMARY_ONLY=1 it prints counts only: no teacher, task or lesson is named.
// Run it with the deploy key (GOOGLE_APPLICATION_CREDENTIALS), like the other scripts; with
// FIRESTORE_EMULATOR_HOST set it uses the emulator instead and needs no key. The space each teacher
// uses is recounted by scripts/space.mjs on its next run.
import { createRequire } from 'node:module';
import { isDeepStrictEqual } from 'node:util';
const deps = createRequire(new URL('../functions/package.json', import.meta.url));
const { initializeApp, applicationDefault, deleteApp } = deps('firebase-admin/app');
const { getFirestore, FieldValue, FieldPath } = deps('firebase-admin/firestore');

const args = process.argv.slice(2);
const CONFIRM = args.includes('--confirm');
const CHECK = args.includes('--check');
if (args.some((a) => a !== '--confirm' && a !== '--check') || (CONFIRM && CHECK)) {
  console.error('Use --confirm to delete, --check to see what is left, or nothing to preview.');
  process.exit(2);
}
const SUMMARY_ONLY = process.env.CLEANUP_SUMMARY_ONLY === '1';
const app = process.env.FIRESTORE_EMULATOR_HOST
  ? initializeApp({ projectId: process.env.GCLOUD_PROJECT || 'demo-remove-standalone-tasks' })
  : initializeApp({ credential: applicationDefault(), projectId: 'lesson-lit' });
const db = getFirestore();
const PAGE = 500;
const PLACES = { classes: 'class lessons', files: 'lesson files', shares: 'shared copies' };
const tally = { tasks: 0, teachers: 0, under: 0, links: 0, cleared: 0, deleted: 0, otherLibTasks: 0, otherLinks: 0 };
const linksIn = { classes: 0, files: 0, shares: 0 };
let doing = 'starting';

// A reason to stop. `what` names no one; `where` is the record, shown only in the full listing.
class Stop extends Error {
  constructor(what, where) {
    super(what);
    this.where = where;
  }
}

// users/{uid}/libTasks/{id}, and nothing else.
function standalone(ref) {
  const p = ref.path.split('/');
  return p.length === 4 && p[0] === 'users' && p[2] === 'libTasks';
}
// Where a lesson task lives, and the field that holds its link there.
function lessonTask(ref) {
  const p = ref.path.split('/');
  if (p.length === 6 && p[0] === 'classes' && p[2] === 'items' && p[4] === 'tasks') return { place: 'classes', field: 'lib' };
  if (p.length === 4 && p[0] === 'sharedDocs' && p[2] === 'tasks') return { place: 'files', field: 'lib' };
  if (p.length === 4 && p[0] === 'shares' && p[2] === 'tasks') return { place: 'shares', field: 'data.lib' };
  return null;
}

// Every record in the collections with this name, a page at a time, with only the fields named.
// It has no filter, so it needs no index.
async function* every(name, ...fields) {
  let last;
  for (;;) {
    let q = db.collectionGroup(name).select(...fields).orderBy(FieldPath.documentId()).limit(PAGE);
    if (last) q = q.startAfter(last);
    const page = await q.get();
    yield* page.docs;
    if (page.size < PAGE) return;
    last = page.docs.at(-1);
  }
}

// Clears one link and proves nothing else in the task changed. False if there was nothing to clear.
async function clearLink(ref) {
  const at = lessonTask(ref);
  if (!at) throw new Stop('A record that is not a lesson task was about to be changed.', ref.path);
  let sent; // the task as a write would leave it, when that write was refused
  for (let tries = 0; ; tries++) {
    const before = await ref.get();
    if (!before.exists) return false;
    // No link now. It was this script's write only if an earlier try got through after all.
    if (before.get(at.field) == null) return !!sent && isDeepStrictEqual(before.data(), sent);
    const want = before.data();
    if (at.field === 'lib') delete want.lib;
    else delete want.data.lib;
    let done;
    try {
      // Only if it is still as it was read: a teacher may be saving it at this moment.
      done = await ref.update({ [at.field]: FieldValue.delete() }, { lastUpdateTime: before.updateTime });
    } catch (e) {
      if ((e?.code !== 9 && e?.code !== 5) || tries >= 5) throw e;
      sent = want; // it changed in between (or the reply was lost): read it again
      continue;
    }
    // Compare with the task as this write left it, even if someone has saved it again since.
    let after = await ref.get();
    if (!after.exists || !after.updateTime.isEqual(done.writeTime)) after = await db.runTransaction((tx) => tx.get(ref), { readOnly: true, readTime: done.writeTime });
    if (!after.exists || !isDeepStrictEqual(after.data(), want)) throw new Stop('A lesson task was not the same after its link was cleared. Nothing was deleted in this run.', ref.path);
    return true;
  }
}

// The one place a record is deleted: it must be a standalone task, or under one.
async function remove(ref, task) {
  if (!standalone(task) || (ref.path !== task.path && !ref.path.startsWith(task.path + '/'))) throw new Stop('A record that is not part of a standalone task was about to be deleted.', ref.path);
  await ref.delete();
}
// The records under one, deepest first; deleted on the way when `act` is set.
async function under(ref, task, act) {
  let n = 0;
  for (const col of await ref.listCollections()) {
    for (const child of await col.listDocuments()) {
      n += await under(child, task, act);
      if ((await child.get()).exists) n++;
      if (act) await remove(child, task);
    }
  }
  return n;
}

try {
  // 1. Read. Nothing is changed here.
  doing = 'listing standalone tasks';
  const tasks = [];
  const rest = [];
  for await (const d of every('libTasks', 'title', 'uses')) (standalone(d.ref) ? tasks : rest).push(d);
  // A record under a standalone task goes with that task, whatever its collection is called.
  const found = new Set(tasks.map((d) => d.ref.path));
  const goesWithATask = (ref) => found.has(ref.path.split('/').slice(0, 4).join('/'));
  const others = rest.filter((d) => !goesWithATask(d.ref));
  tally.tasks = tasks.length;
  tally.teachers = new Set(tasks.map((d) => d.ref.parent.parent.id)).size;
  tally.otherLibTasks = others.length;

  doing = 'looking for linked lesson tasks';
  const links = [];
  for await (const d of every('tasks', 'lib', 'data.lib')) {
    const at = lessonTask(d.ref);
    if (!at) {
      if (d.get('lib') != null && !goesWithATask(d.ref)) tally.otherLinks++;
      continue;
    }
    const lib = d.get(at.field);
    if (lib == null) continue;
    links.push({ ref: d.ref, to: `${lib.uid ?? '?'}/${lib.id ?? '?'}` });
    linksIn[at.place]++;
  }
  tally.links = links.length;
  const where = Object.entries(PLACES).map(([k, name]) => `${linksIn[k]} in ${name}`).join(', ');
  const leftAlone = `Left alone: ${tally.otherLibTasks} record(s) in other collections called libTasks, ${tally.otherLinks} lib field(s) in other collections called tasks.`;

  if (CHECK) {
    if (!SUMMARY_ONLY) {
      for (const d of tasks) console.log(`task  ${d.ref.path}`);
      for (const l of links) console.log(`link  ${l.ref.path}`);
    }
    console.log(`Standalone tasks left: ${tally.tasks}.`);
    console.log(`Lesson tasks still linked to a standalone task: ${tally.links} (${where}).`);
    console.log(leftAlone);
    if (tally.tasks || tally.links) {
      console.log('Something is left. Nothing was changed. Run the delete again, then check again.');
      process.exitCode = 1;
    } else console.log('Nothing is left: no standalone tasks, and no lesson task is linked to one.');
  } else {
    // 2. Clear every link, proving each task is otherwise the same, before anything is deleted.
    doing = 'clearing a link';
    for (const l of links) {
      if (!SUMMARY_ONLY) console.log(`link  ${l.ref.path}  to ${l.to}`);
      if (CONFIRM && (await clearLink(l.ref))) tally.cleared++;
    }

    // 3. Delete each standalone task: what is under it first, then the task, then look again.
    doing = CONFIRM ? 'deleting a standalone task' : 'counting what is under a standalone task';
    for (const d of tasks) {
      const n = await under(d.ref, d.ref, CONFIRM);
      tally.under += n;
      if (!SUMMARY_ONLY) console.log(`task  ${d.ref.parent.parent.id}/${d.id}  “${d.get('title') ?? ''}”  used in ${Array.isArray(d.get('uses')) ? d.get('uses').length : 0} lesson(s), ${n} record(s) under it`);
      if (!CONFIRM) continue;
      await remove(d.ref, d.ref);
      if ((await d.ref.get()).exists || (await d.ref.listCollections()).length) throw new Stop('A standalone task was still there after it was deleted.', d.ref.path);
      tally.deleted++;
    }
    if (!SUMMARY_ONLY) for (const d of others) console.log(`left alone  ${d.ref.path}`);

    if (CONFIRM) console.log(`Deleted ${tally.deleted} standalone task(s) from ${tally.teachers} teacher(s), with ${tally.under} record(s) under them. Cleared ${tally.cleared} link(s) of ${tally.links} found: ${where}.`);
    else console.log(`Would delete ${tally.tasks} standalone task(s) from ${tally.teachers} teacher(s), with ${tally.under} record(s) under them. Would clear ${tally.links} link(s): ${where}.`);
    console.log(leftAlone);
    if (CONFIRM) console.log(`Compared ${tally.cleared} lesson task(s) before and after: only the link changed.`);
    else console.log('Nothing was changed. Run again with --confirm to delete. This can’t be undone.');
  }
} catch (e) {
  process.exitCode = 1;
  if (e instanceof Stop) console.error(`Stopped: ${e.message}${SUMMARY_ONLY ? '' : `  ${e.where}`}`);
  else if (SUMMARY_ONLY) console.error(`Stopped while ${doing}: error ${e?.code ?? e?.name ?? 'unknown'}.`);
  else console.error(`Stopped while ${doing}:`, e);
  if (CONFIRM) console.error(`Before it stopped: ${tally.cleared} link(s) cleared, ${tally.deleted} standalone task(s) deleted. It is safe to run this again.`);
  else console.error('Nothing was changed.');
} finally {
  await deleteApp(app);
}
