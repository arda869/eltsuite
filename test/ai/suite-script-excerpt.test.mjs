import test from 'node:test';
import assert from 'node:assert/strict';
import { problemLines, problemFocus, suiteScriptExcerpt, validateExcerptResult, spliceExcerpt, excerptChanges, EXCERPT_MAX_LINES } from '../../functions/ai/suite-script-excerpt.js';

const lines = Array.from({ length: 40 }, (_, index) => index === 0 ? 'SuiteScript v1' : `Line ${index + 1} of the lesson.`);
lines[19] = '@task(title: "Past simple", showScore: yes)';
const source = lines.join('\n');

test('only the lines with problems, with two lines either side, are taken', () => {
  assert.deepEqual(problemLines(['Line 20: Unexpected token', 'This view needs @task(…).', 'Line 3: Unclosed command', 'Line 20: Again']), [3, 20]);
  const segments = suiteScriptExcerpt(source, ['Line 20: Unexpected token']);
  assert.deepEqual(segments.map(({ id, from, to }) => ({ id, from, to })), [{ id: 's1', from: 18, to: 22 }]);
  assert.equal(segments[0].text, lines.slice(17, 22).join('\n'));
  assert.ok(!segments[0].text.includes('Line 2 of'), 'The rest of the script stays out');
});

test('the header is never sent, close problems share one part and an open command takes its following lines', () => {
  const near = suiteScriptExcerpt(source, ['Line 1: Header', 'Line 4: One', 'Line 6: Two']);
  assert.deepEqual(near.map(({ from, to }) => [from, to]), [[2, 8]]);
  assert.ok(!near[0].text.startsWith('SuiteScript v1'));
  const open = ['SuiteScript v1', '@task(title: "A")', '@gap(answers: [', '"went",', '"go"', ']', ')', 'Text one.', 'Text two.', 'Text three.', 'Text four.'].join('\n');
  assert.deepEqual(suiteScriptExcerpt(open, ['Line 3: Unclosed command']).map(({ from, to }) => [from, to]), [[2, 7]]);
  const block = ['SuiteScript v1', '@question(', '  type: "Board game",', '  data: {', ...Array.from({ length: 12 }, (_, index) => `    "key${index}": ${index === 9 ? 'no' : 'true'},`), '  }', ')', 'After the command.', 'Far away.'].join('\n');
  assert.deepEqual(suiteScriptExcerpt(block, ['Line 2: Unexpected token']).map(({ from, to }) => [from, to]), [[2, 18]], 'A problem reported where a long command opens takes the whole command');
  const long = ['SuiteScript v1', '@question(', '  type: "Board game",', '  data: {', ...Array.from({ length: 70 }, (_, index) => `    "key${index}": ${index === 40 ? 'no' : 'true'},`), '  }', ')'].join('\n');
  assert.deepEqual(problemFocus(long, ['Line 2: Unexpected token \'o\', ..."key40": no,\n    "key41"... is not valid JSON']), [2, 45]);
  assert.deepEqual(suiteScriptExcerpt(long, ['Line 2: Unexpected token \'o\', ..."key40": no,\n    "key41"... is not valid JSON']).map(({ from, to }) => [from, to]), [[2, 4], [43, 47]], 'A long command sends where it opens and the line the reader quoted, not all of it');
});

test('a script with problems everywhere is capped, so a whole lesson never goes', () => {
  const many = suiteScriptExcerpt(source, lines.map((_, index) => `Line ${index + 1}: Problem`));
  assert.ok(many.reduce((sum, segment) => sum + segment.to - segment.from + 1, 0) <= EXCERPT_MAX_LINES);
  assert.deepEqual(suiteScriptExcerpt(source, ['No line here']), []);
});

test('the fixed lines go back in place and nothing else changes', () => {
  const segments = suiteScriptExcerpt(source, ['Line 20: Unexpected token']);
  const replacements = validateExcerptResult({ segments: [{ id: 's1', text: segments[0].text.replace('yes', 'true') }], summary: 'Changed yes to true.' }, segments);
  const fixed = spliceExcerpt(source, segments, replacements);
  assert.equal(fixed, source.replace('showScore: yes', 'showScore: true'));
  assert.deepEqual(excerptChanges(segments, replacements).map(change => [change.from, change.before.length, change.after.length]), [[18, 5, 5]]);
  assert.throws(() => spliceExcerpt(source.replace('Line 19', 'Edited 19'), segments, replacements), /changed while/);
});

test('an answer that drops a part, adds a header, rewrites a file reference or grows too much is refused', () => {
  const withFile = 'SuiteScript v1\n@image("ELTSUITE-0001-0002-0003-0018")\n@bold("Keep"';
  const segments = suiteScriptExcerpt(withFile, ['Line 3: Missing closing parenthesis']);
  assert.throws(() => validateExcerptResult({ segments: [], summary: 'x' }, segments), /complete/);
  assert.throws(() => validateExcerptResult({ segments: [{ id: 's2', text: 'x' }], summary: 'x' }, segments), /complete/);
  assert.throws(() => validateExcerptResult({ segments: [{ id: 's1', text: 'SuiteScript v1\n' + segments[0].text + ')' }], summary: 'x' }, segments), /header/);
  assert.throws(() => validateExcerptResult({ segments: [{ id: 's1', text: segments[0].text.replace('0018', '0019') + ')' }], summary: 'x' }, segments), /file reference/);
  assert.throws(() => validateExcerptResult({ segments: [{ id: 's1', text: segments[0].text + '\n'.repeat(3) + 'a\nb\nc\nd\ne\nf\ng' }], summary: 'x' }, segments), /more than/);
  assert.equal(validateExcerptResult({ segments: [{ id: 's1', text: segments[0].text + ')' }], summary: 'Closed the command.' }, segments)[0].text.endsWith('")'), true);
});
