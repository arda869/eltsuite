// Test only. test/remove-standalone-tasks.mjs loads this into scripts/remove-standalone-tasks.mjs
// (NODE_OPTIONS=--import) to make something go wrong at a chosen moment: the run is killed, a write
// changes more than it should, a reply is lost, a call fails with an error full of names, or a
// teacher saves or deletes the task at the same moment. The script itself has no test switches.
// It does nothing outside the Firestore emulator.
import { createRequire } from 'node:module';

const fault = process.env.CLEANUP_TEST_FAULT;
// Not a fault: says how much memory the run needed, for the test with a few thousand tasks.
if (fault === 'meter') process.on('exit', () => console.error(`most memory used: ${Math.round(process.resourceUsage().maxRSS / 1024)} MB`));
else if (fault) {
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('Faults are for the Firestore emulator only.');
  const { DocumentReference, Query, FieldValue, Timestamp, GeoPoint } = createRequire(new URL('../functions/package.json', import.meta.url))('@google-cloud/firestore');
  const { update, set, delete: remove, get } = DocumentReference.prototype;
  const lessonTask = (path) => /^(classes\/[^/]+\/items\/[^/]+|sharedDocs\/[^/]+|shares\/[^/]+)\/tasks\/[^/]+$/.test(path);
  const standalone = (path) => /^users\/[^/]+\/libTasks\/[^/]+$/.test(path);
  const underStandalone = (path) => /^users\/[^/]+\/libTasks\/[^/]+\/.+$/.test(path);
  const kill = () => {
    process.kill(process.pid, 'SIGKILL');
    return new Promise(() => {});
  };
  // An error as a service might word it: the message names a teacher, a record, a title and an email.
  const NAMES = 'Missing or insufficient permissions for projects/demo/databases/(default)/documents/users/teacherAda7/libTasks/libAlpha01 “Zebra crossing gap fill” ada7@example.test Ada Quillfeather';
  const named = (more) => Object.assign(Error(NAMES), more);

  // A write that changes more than the link. Each is one way a task could come out different: a value
  // deep in a map, a list, a time, a reference, bytes, a place, a number, a field added or taken away.
  const TAMPER = {
    tamper: () => ({ title: 'Changed by a fault' }),
    'tamper-deep-map': () => ({ 'extras.deep.a.b.c': [1, { x: [2, 4] }, 'four'] }),
    'tamper-map-key': () => ({ 'audience.sets.green': [] }),
    'tamper-list-order': () => ({ variants: ['versionC', 'versionB'] }),
    'tamper-list-length': () => ({ variants: ['versionB'] }),
    'tamper-time': (s) => ({ 'extras.when': new Timestamp(s.get('extras.when').seconds, s.get('extras.when').nanoseconds + 1000) }),
    'tamper-reference': (s) => ({ 'extras.from': s.ref.firestore.doc('classes/classLime') }),
    'tamper-bytes': () => ({ 'extras.bytes': Buffer.from([0, 1, 2, 254]) }),
    'tamper-place': () => ({ 'extras.where': new GeoPoint(51.5, -0.1200001) }),
    'tamper-number': () => ({ 'extras.big': 9007199254740990 }),
    'tamper-minus-zero': () => ({ order: -0 }),
    'tamper-added': () => ({ addedByAFault: null }),
    'tamper-removed': () => ({ hidden: FieldValue.delete() }),
    'tamper-null-to-missing': () => ({ 'extras.nil': FieldValue.delete() }),
    'tamper-empty-map-to-list': () => ({ 'extras.empty': [] }),
    'tamper-false-to-null': () => ({ locked: null }),
    'tamper-text-to-number': () => ({ 'print.lines': '4' }),
    // One colour, deep in the task's content.
    'tamper-content': (s) => {
      const content = s.get('content');
      content.content[0].content[0].marks[1].attrs.color = '#a8473b';
      return { content };
    },
    // In a shared copy: the answers beside the task, and a field of the task itself.
    'tamper-share-key': () => ({ 'key.g1.answers': ['gone'] }),
    'tamper-share-data': () => ({ 'data.title': 'Changed by a fault' }),
  };

  const at = process.env.CLEANUP_TEST_FAULT_AT;
  const here = (path) => !at || at === path;
  const onLink = fault in TAMPER || ['kill-after-first-link', 'saved-before', 'gone-before', 'saved-after', 'lost-reply', 'error-link', 'reshaped-before'].includes(fault);
  const onDelete = ['kill-under-task', 'kill-after-first-task', 'kill-before-first-delete', 'error-second-task'].includes(fault);
  const onRead = ['error-list', 'error-list-names-in-code', 'error-uncaught', 'error-unhandled'].includes(fault);
  if (!onLink && !onDelete && !onRead) throw Error('Unknown fault: ' + fault);
  let fired = false;
  let tasksDeleted = 0;

  // Each fault happens once: at the first link the script clears (or the one named in
  // CLEANUP_TEST_FAULT_AT), the first record it deletes, or its first query.
  DocumentReference.prototype.update = async function (...args) {
    if (!onLink || fired || !lessonTask(this.path) || !here(this.path)) return update.apply(this, args);
    fired = true;
    if (fault === 'kill-after-first-link') {
      await update.apply(this, args);
      return kill();
    }
    if (fault === 'error-link') throw named({ code: 14 });
    // The write changes another field too: the script must notice and stop.
    if (fault in TAMPER) return update.call(this, { ...args[0], ...TAMPER[fault](await get.call(this)) }, ...args.slice(1));
    // A teacher saves the task between the script's read and its write.
    if (fault === 'saved-before') await set.call(this, { savedMeanwhile: 'before' }, { merge: true });
    // A teacher deletes the task between the script's read and its write.
    if (fault === 'gone-before') await remove.call(this);
    const result = await update.apply(this, args);
    // The write gets through but its reply is lost, so the retry finds the task already changed.
    if (fault === 'lost-reply') throw Object.assign(Error('9 FAILED_PRECONDITION: the reply was lost and the retry was refused'), { code: 9 });
    // A teacher saves the task just after the script's write, before it reads the task again.
    if (fault === 'saved-after') await set.call(this, { savedMeanwhile: 'after' }, { merge: true });
    return result;
  };

  // Someone puts something else in lib after the script has listed the task and before it reads it.
  DocumentReference.prototype.get = async function (...args) {
    if (fault === 'reshaped-before' && !fired && lessonTask(this.path) && here(this.path)) {
      fired = true;
      await update.call(this, { lib: 'not a link now' });
    }
    return get.apply(this, args);
  };

  DocumentReference.prototype.delete = async function (...args) {
    if (onDelete && !fired && fault === 'kill-before-first-delete') {
      fired = true;
      return kill();
    }
    // The second standalone task cannot be deleted: the first is gone, the rest are still there.
    if (onDelete && !fired && fault === 'error-second-task' && standalone(this.path) && tasksDeleted === 1) {
      fired = true;
      throw named({ code: 4 });
    }
    const result = await remove.apply(this, args);
    if (standalone(this.path)) tasksDeleted++;
    if (!onDelete || fired) return result;
    if ((fault === 'kill-under-task' && underStandalone(this.path)) || (fault === 'kill-after-first-task' && standalone(this.path))) {
      fired = true;
      return kill();
    }
    return result;
  };

  const query = Query.prototype.get;
  Query.prototype.get = async function (...args) {
    if (!onRead || fired) return query.apply(this, args);
    fired = true;
    if (fault === 'error-list') throw named({ code: 7 });
    // Even the error's code and kind are someone's data.
    if (fault === 'error-list-names-in-code') throw named({ code: 'users/teacherAda7/libTasks/libAlpha01', name: 'Quillfeather' });
    // Nothing in the script is waiting for these two.
    if (fault === 'error-uncaught') setTimeout(() => { throw named({ code: 13 }); }, 0);
    if (fault === 'error-unhandled') Promise.reject(named({ code: 13 }));
    await new Promise((r) => setTimeout(r, 50));
    return query.apply(this, args);
  };
}
