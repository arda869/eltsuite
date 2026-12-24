// Question numbers: numbered lists carry on through a task (no two questions share a number), and a
// coursebook's own numbers before gaps are left out.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
await build({ entryPoints: ['src/lib/olNumbers.ts'], bundle: true, outfile: 'node_modules/.cache/ol-numbers-test.mjs', format: 'esm', platform: 'node', external: ['@tiptap/react'], logLevel: 'silent' });
const O = await import(new URL('../node_modules/.cache/ol-numbers-test.mjs', import.meta.url));
const li = () => ({ type: 'listItem', content: [{ type: 'paragraph' }] });
const doc = { type: 'doc', content: [
  { type: 'orderedList', content: [li(), li(), li()] },
  { type: 'paragraph' },
  { type: 'orderedList', content: [li(), li()] },
  { type: 'orderedList', attrs: { start: 10 }, content: [li()] },
  { type: 'orderedList', content: [li()] },
] };
const s = O.olStarts(doc);
assert.deepEqual(doc.content.filter((n) => n.type === 'orderedList').map((n) => s.get(n)), [1, 4, 10, 11]);
const gap = { type: 'gap', attrs: { id: 'g' } };
const para = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Excuse me, ¹ ' }, gap, { type: 'text', text: ' I in room 2?' }] }, { type: 'paragraph', content: [{ type: 'text', text: 'I ' }, { type: 'text', text: '2', marks: [{ type: 'superscript' }] }, gap] }] };
const out = O.dropSourceNumbers(para);
assert.equal(out.content[0].content[0].text, 'Excuse me, ');
assert.deepEqual(out.content[1].content.map((n) => n.text ?? n.type), ['I ', 'gap']);
console.log('question numbers: ok');

// Beside the task (the answers pane, one learner's answers) a question has the number the task shows.
await build({ entryPoints: ['src/lib/questionNames.ts'], bundle: true, outfile: 'node_modules/.cache/question-names-test.mjs', format: 'esm', platform: 'node', logLevel: 'silent' });
const N = await import(new URL('../node_modules/.cache/question-names-test.mjs', import.meta.url));
const q = (type, id, attrs = {}) => ({ type, attrs: { id, ...attrs } }), text = (...content) => ({ type: 'paragraph', content }), line = (...content) => ({ type: 'listItem', content: [text(...content)] });
const task = (...content) => ({ type: 'doc', content }), short = (d) => Object.values(N.questionNames(d)).map((n) => n.short);
const mixed = task(q('mcq', 'a', { options: [] }), q('match', 'b', { left: ['x', 'y', 'z'], right: [] }), q('order', 'c'));
assert.deepEqual(short(mixed), ['1', '2–4', '5']);
assert.equal(N.questionNames(mixed).b.long, 'Questions 2–4');
assert.deepEqual(N.answeredOf(mixed, { a: 0, b: [1, -1, 0] }), { answered: 3, of: 5 });
assert.deepEqual(N.answeredOf(mixed, { a: 0, b: [1, 2, 0], c: 'I went' }), { answered: 5, of: 5 });
assert.deepEqual(N.answeredOf(null, null), { answered: 0, of: 0 });
// The line's own number, also after a line with no question, and a, b for two in one line.
assert.deepEqual(short(task({ type: 'orderedList', content: [line(q('gap', 'e', { example: true })), line(q('gap', 'f')), line(q('gap', 'g'), q('gap', 'h'))] })), ['2', '3a', '3b']);
// What has no number in the task has a word, so it never takes another question's number.
assert.deepEqual(short(task(text(q('gap', 'i')), q('upload', 'j'), text(q('gap', 'k')), q('miniGame', 'l'), q('miniGame', 'm'))), ['1', 'Files', '2', 'Game 1', 'Game 2']);
assert.deepEqual(short(task(q('writing', 'n'))), ['1']);
console.log('question names: ok');
