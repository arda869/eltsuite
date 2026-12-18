// Test only. test/remove-standalone-tasks.mjs loads this into scripts/remove-standalone-tasks.mjs
// (NODE_OPTIONS=--import) to make something go wrong at a chosen moment: the run is killed, a write
// changes more than it should, a reply is lost, or a teacher saves or deletes the task at the same
// moment. The script itself has no test switches. It does nothing outside the Firestore emulator.
import { createRequire } from 'node:module';

const fault = process.env.CLEANUP_TEST_FAULT;
if (fault) {
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('Faults are for the Firestore emulator only.');
  const { DocumentReference } = createRequire(new URL('../functions/package.json', import.meta.url))('@google-cloud/firestore');
  const { update, set, delete: remove } = DocumentReference.prototype;
  const lessonTask = (path) => /^(classes\/[^/]+\/items\/[^/]+|sharedDocs\/[^/]+|shares\/[^/]+)\/tasks\/[^/]+$/.test(path);
  const standalone = (path) => /^users\/[^/]+\/libTasks\/[^/]+$/.test(path);
  const underStandalone = (path) => /^users\/[^/]+\/libTasks\/[^/]+\/.+$/.test(path);
  const kill = () => {
    process.kill(process.pid, 'SIGKILL');
    return new Promise(() => {});
  };
  const onLink = ['kill-after-first-link', 'tamper', 'saved-before', 'gone-before', 'saved-after', 'lost-reply'].includes(fault);
  const onDelete = ['kill-under-task', 'kill-after-first-task'].includes(fault);
  if (!onLink && !onDelete) throw Error('Unknown fault: ' + fault);
  let fired = false;

  // Each fault happens once, at the first link the script clears or the first record it deletes.
  DocumentReference.prototype.update = async function (...args) {
    if (!onLink || fired || !lessonTask(this.path)) return update.apply(this, args);
    fired = true;
    if (fault === 'kill-after-first-link') {
      await update.apply(this, args);
      return kill();
    }
    // The write changes another field too: the script must notice and stop.
    if (fault === 'tamper') return update.call(this, { ...args[0], title: 'Changed by a fault' }, ...args.slice(1));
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

  DocumentReference.prototype.delete = async function (...args) {
    const result = await remove.apply(this, args);
    if (!onDelete || fired) return result;
    if ((fault === 'kill-under-task' && underStandalone(this.path)) || (fault === 'kill-after-first-task' && standalone(this.path))) {
      fired = true;
      return kill();
    }
    return result;
  };
}
