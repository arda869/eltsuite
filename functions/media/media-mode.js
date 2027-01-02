// When learners see a recording's script in one task. Nothing to load: the stand-in for the server in the tests uses it too.
const priority = { none: 0, after: 1, button: 2, karaoke: 2 };

/** A test, or an exam, and what its teacher set for it. null: the task is in neither. */
export const testOf = (item, task) => (item?.type === 'exam' ? item.exam ?? {} : task?.exam ?? null);

/** When one learner may see a script, in a task of a class. In a test they don't, whatever the recording's own setting
 *  says, until they have handed it in and its results are out. “Allow scripts as support” (`exam.scripts`) opens it there
 *  for those whose teacher keeps the script on for them, and for nobody else.
 *  `run`: their work on the test. `helps`: “Script with sound and video” is on in their support. */
export function modeFor(mode, { item, task, run, helps }) {
  const exam = testOf(item, task), released = item?.type === 'exam' ? item.examReleased : task?.examReleased;
  const test = !!exam && !(released && run?.submittedMs && !run.held);
  if (test && !(helps && exam.scripts === true)) return 'none';
  return helps && (test || mode === 'none' || mode === 'after') ? 'button' : mode;
}

// A recording can occur more than once in a task. The strictest placement wins so
// one permissive copy cannot expose a Hidden or After listening copy in that task.
export function savedMediaMode(content, mediaId) {
  const modes = [];
  const visit = node => {
    if (['media', 'inlineMedia'].includes(node?.type) && node.attrs?.media === mediaId) {
      const mode = node.attrs?.scriptMode || (node.type === 'inlineMedia' ? 'none' : 'karaoke');
      modes.push(Object.hasOwn(priority, mode) ? mode : 'none');
    }
    if (Array.isArray(node?.content)) node.content.forEach(visit);
  };
  visit(content);
  return modes.sort((a, b) => priority[a] - priority[b])[0] || null;
}
