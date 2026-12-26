// When work is late: the whole minute counts, and a due date moved later takes “late” off. One rule for the server
// (functions/learning/late.js) and every screen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { isLate, stillLate } from '../functions/learning/late.js';
import { checkedFields } from '../functions/learning/assessment.js';

process.env.TZ = 'Europe/London';
const stub = { name: 'stub', setup(b) { b.onLoad({ filter: /[\\/]src[\\/]lib[\\/]firebase\.ts$/ }, () => ({ contents: 'export const db={},app={},rtdb={},auth={},storage={};' })); } };
const out = await build({ stdin: { contents: "export { itemResult } from './src/lib/reports.ts'; export { dueText } from './src/lib/lessonOpen.ts'; export { dateOnRow, allTaught } from './src/lib/classList.ts';", resolveDir: process.cwd() }, bundle: true, write: false, format: 'esm', platform: 'node', plugins: [stub], logLevel: 'error', banner: { js: "import { createRequire } from 'module'; const require = createRequire('" + import.meta.url + "');" } });
const { itemResult, dueText, dateOnRow } = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));

const due = new Date('2027-06-04T23:59').getTime(), midnight = due + 60_000;

test('the whole minute counts', () => {
  for (const [at, late] of [[due - 1, false], [due, false], [due + 1000, false], [midnight - 1, false], [midnight, true], [midnight + 1, true]]) {
    assert.equal(isLate(at, due), late, String(at - due));
    assert.equal(checkedFields(null, { toMark: [] }, at, due).late, late, 'the server');
  }
  assert.equal(isLate(due, null), false); assert.equal(isLate(due, undefined), false);
  assert.equal(isLate(midnight - 1, due + 30_000), false, 'a date saved with seconds has the same minute');
});
test('screens say “was due” from the same moment', () => {
  const row = (now) => dateOnRow({ type: 'practice', due }, now);
  assert.equal(dueText(due, midnight - 1), 'Due today 23:59'); assert.match(dueText(due, midnight), /^Was due/);
  assert.equal(row(midnight - 1), 'By today'); assert.match(row(midnight), /^Was due/);
});
test('a due date moved later, or taken away, takes “late” off; moved earlier it never puts it on', () => {
  const work = (late, at) => ({ learnerId: 'M', learnerUid: 'm', itemId: 'i', taskId: 't', responses: { g: 'a' }, checked: true, score: 1, total: 2, submittedAt: at, late });
  const says = (d, w) => { const r = itemResult({ id: 'i', type: 'practice', taskCount: 1, due: d }, [w]); return [r.late, r.pct, r.submittedAt]; };
  const late = work(true, midnight + 5), early = work(false, due - 5);
  assert.deepEqual(says(due, late), [true, 50, midnight + 5]);
  assert.deepEqual(says(due + 864e5, late), [false, 50, midnight + 5], 'moved later');
  assert.deepEqual(says(due + 60_000, late), [false, 50, midnight + 5], 'moved to the minute it came in');
  assert.deepEqual(says(null, late), [false, 50, midnight + 5], 'taken away');
  assert.deepEqual(says(due - 864e5, early), [false, 50, due - 5], 'moved earlier');
  assert.deepEqual(says(due, work(true, midnight - 1)), [false, 50, midnight - 1], 'marked late in the last minute before this rule');
  assert.equal(stillLate({ late: true }, due), true, 'nothing says when it came in');
});
test('an exam handed in on time stays on time when its date is moved earlier before the results are shared', () => {
  assert.equal(checkedFields(null, { toMark: [] }, due, due - 864e5, false).late, false);
  assert.equal(checkedFields(null, { toMark: [] }, due, due - 864e5, true).late, true);
  assert.equal(checkedFields(null, { toMark: [] }, midnight, due + 864e5, true).late, false, 'late then, and in time for the new date');
  assert.equal(checkedFields(null, { toMark: [] }, midnight, due).late, true, 'handed in before this was kept');
});
