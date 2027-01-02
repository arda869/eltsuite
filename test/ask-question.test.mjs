// The question window of Messages and what it counts, without drawing anything.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
const out = await build({ stdin: { contents: "export * from './src/messages/ask/ask.ts'; export * from './src/messages/ask/tally.ts'; export { movedOption } from './src/editor/richWords.ts';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', external: ['react'], outfile: 'x.mjs', logLevel: 'error' });
const { writeFileSync, rmSync } = await import('node:fs'), file = new URL(`./.ask-${process.pid}.mjs`, import.meta.url);
writeFileSync(file, out.outputFiles[0].text);
const a = await import(file.href).finally(() => rmSync(file));

const text = (t) => ({ type: 'paragraph', content: [{ type: 'text', text: t }] }), doc = (...content) => ({ type: 'doc', content });
const choice = (attrs) => ({ type: 'paragraph', content: [{ type: 'choice', attrs: { id: 'q', options: ['a', 'b', 'c'], correct: 1, multi: false, display: 'radio', ...attrs } }] });

test('a question is sent only when it can be answered', () => {
  assert.equal(a.missingIn(doc(text('Which?'), choice())), '');
  assert.match(a.missingIn(doc(choice({ options: ['a', '', ''] }))), /two options/);
  assert.match(a.missingIn(doc(choice({ correct: -1 }))), /Mark the right answer/);
  assert.match(a.missingIn(doc(choice({ correct: 2, options: ['a', 'b', ''] }))), /Mark the right answer/, 'an empty option is no answer');
  assert.equal(a.missingIn(doc(choice({ correct: -1, noCorrectAnswer: true }))), '');
  assert.match(a.missingIn(doc(text('She goes.')), 'gap'), /Add a gap/);
  assert.match(a.missingIn(doc({ type: 'paragraph', content: [{ type: 'gap', attrs: { id: 'g', answers: [] } }] }), 'gap'), /each gap/);
});
test('the words above a question go with it to another kind, and a sentence with a gap in it does not', () => {
  assert.deepEqual(a.stemOf(doc(text('Which?'), choice())), [text('Which?')]);
  assert.deepEqual(a.stemOf(doc({ type: 'paragraph', content: [{ type: 'text', text: 'She ' }, { type: 'gap', attrs: { id: 'g' } }] })), []);
});
test('a draft is kept only when something was written, in any kind', () => {
  const blank = doc({ type: 'paragraph' }, choice({ id: 'x' })), kinds = (d) => ({ id: '1', kind: 'gap', kinds: { radio: { doc: d, blank: a.plain(blank) }, gap: { doc: doc(), blank: a.plain(doc()) } } });
  assert.equal(a.wrote(kinds(doc({ type: 'paragraph' }, choice({ id: 'another id' })))), false);
  assert.equal(a.wrote(kinds(doc(text('Which?'), choice()))), true);
});
test('a moved option takes its right answer and its feedback', () => {
  const m = a.movedOption({ options: ['a', 'b', 'c'], correct: 0, optFeedback: ['no'], richWords: { 'options.0': { type: 'doc' } } }, 0, 2);
  assert.deepEqual(m, { options: ['b', 'c', 'a'], correct: 2, optFeedback: ['', '', 'no'], richWords: { 'options.2': { type: 'doc' } } });
  assert.deepEqual(a.movedOption({ options: ['a', 'b', 'c'], correct: [0, 2] }, 2, 0).correct, [0, 1]);
});
test('answers are counted for each option, and who is asked are the learners', () => {
  const t = a.tallyOf(doc(choice()), [{ responses: { q: 1 } }, { responses: { q: 1 } }, { responses: { q: 0 } }, { responses: { q: '' } }]);
  assert.deepEqual(t.q, { n: [1, 2, 0], of: 3 });
  assert.deepEqual(a.tallyOf(doc(choice({ multi: true })), [{ responses: { q: [0, 2] } }]).q.n, [1, 0, 1]);
  const c = { members: ['t', 't2', 'l1', 'l2'], roles: { t: 'teacher', t2: 'teacher', l1: 'learner', l2: 'learner' } };
  assert.deepEqual(a.askedIn(c, 't', []), ['l1', 'l2']);
  assert.deepEqual(a.askedIn(c, 't', [{ by: 't2' }]), ['l1', 'l2', 't2']);
  assert.equal(a.sumUp(5, [{ score: 1, total: 1 }, { score: 0, total: 1 }]), '2 of 5 answered · 1 right');
  assert.equal(a.sumUp(5, [{ score: 2, total: 3 }]), '1 of 5 answered · 2 of 3 right');
  assert.equal(a.sumUp(5, []), 'Nobody has answered yet');
  // The answers are shown after the first try: that one counts, and a later right one says so.
  const first = { by: 'm', name: 'M', at: 1, responses: { q: 0 }, score: 0, total: 1 }, right = { ...first, responses: { q: 1 }, score: 1 };
  const second = a.answerAfter(first, right), third = a.answerAfter(a.answerAfter(first, first), right);
  assert.equal(a.sumUp(1, [second]), '1 of 1 answered · 0 right'); assert.deepEqual(second.responses, { q: 0 });
  assert.deepEqual([a.resultOf(first), a.resultOf(second), a.resultOf(third), a.resultOf(right)], ['Not right', 'Right at the second try', 'Right after 3 tries', 'Right']);
  assert.equal(a.answerAfter(second, first), second, 'a right one is not undone'); assert.deepEqual(a.answerAfter(null, first), first);
  const text = { ...first, total: 0 }; assert.equal(a.answerAfter(text, { ...text, at: 9 }).at, 9, 'writing handed in again is the new one');
});
