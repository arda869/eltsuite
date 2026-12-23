// The footer is honest about whose work a printed page is when tasks came from our own Resource Hub, and the
// worksheets we prepare keep their endings off the learners' page and real people's names out of them.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';

const { outputFiles } = await build({ entryPoints: ['src/lib/credit.ts'], bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'silent' });
const { creditWords } = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'));
const me = { name: 'Ada', org: 'City College' };

test('a teacher’s own page says it is theirs', () => {
  assert.match(creditWords(me).note, /is the work of Ada\. .*doesn’t review or endorse/);
});
test('our own material never says we don’t review it', () => {
  const { by, note } = creditWords(me, 'all');
  assert.equal(by, 'Prepared by Ada · City College · Made with ELT Suite');
  assert.equal(note, 'This material comes from the ELT Suite Resource Hub. Ada may have changed it.');
  assert.match(creditWords(me, 'some').note, /^Some of this material comes from the ELT Suite Resource Hub\. The rest is the work of Ada/);
  assert.match(creditWords({ name: '' }, 'all').note, /The teacher may have changed it/);
});
test('worksheet 001 keeps each ending in a reveal box, without the names of the people it happened to', () => {
  const file = readFileSync('resource-hub/prepared/uncontrolled-practice-001-what-would-you-do.json', 'utf8');
  const boxes = JSON.parse(file).lesson.tasks.flatMap((t) => t.content.content.filter((n) => n.type === 'reveal'));
  assert.equal(boxes.length, 2);
  for (const b of boxes) assert.notEqual(b.attrs.paper, 'page');
  assert.match(JSON.stringify(boxes), /The real traveller.*The real buyer/);
});
