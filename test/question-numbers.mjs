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
const words = { mini: { items: [{ w: 'cat' }] } }; // a game with no words yet asks nothing
// What has no number in the task has a word, so it never takes another question's number.
assert.deepEqual(short(task(text(q('gap', 'i')), q('upload', 'j'), text(q('gap', 'k')), q('miniGame', 'l', words), q('miniGame', 'm', words))), ['1', 'Files', '2', 'Game 1', 'Game 2']);
assert.deepEqual(short(task(q('writing', 'n'))), ['1']);
// In words, the gaps of one line are its first and second answer: the line shows only its own number.
const two = task({ type: 'orderedList', content: [line(q('gap', 'o'), q('gap', 'p')), line(q('gap', 'r'))] });
assert.deepEqual(Object.values(N.questionNames(two)).map((n) => n.long), ['Question 1, first answer', 'Question 1, second answer', 'Question 2']);
console.log('question names: ok');

// Nothing is numbered twice: what each question shows as its number, on screen and on paper.
await build({ entryPoints: ['src/lib/questionNumbers.ts'], bundle: true, outfile: 'node_modules/.cache/question-rule-test.mjs', format: 'esm', platform: 'node', logLevel: 'silent' });
const R = await import(new URL('../node_modules/.cache/question-rule-test.mjs', import.meta.url));
const { S } = await import('./lesson-slides-kit.mjs');
const w = (t) => ({ type: 'text', text: t }), g = (id, attrs = {}) => q('gap', id, { answers: [id], ...attrs });
const shows = (d) => { const n = R.numberQuestions(d); return Object.keys(n.numbers).map((id) => R.questionLabel(n, id)); };
const paper = (d) => {
  const t = S.flattenWithSections([{ id: 't', kind: 'task', title: '', content: d }])[0].task, nums = [];
  const read = (bs) => bs.forEach((b) => { (b.runs ?? []).forEach((r) => r.num !== undefined && nums.push(r.num)); if (b.blocks) read(b.blocks); });
  read(t.blocks);
  return { nums, key: t.answers.map((x) => [x.label ?? String(x.n), x.text].filter(Boolean).join(' ')) };
};
const ol = (...items) => ({ type: 'orderedList', content: items }), cell = (...c) => ({ type: 'tableCell', content: [text(...c)] }), row = (...c) => ({ type: 'tableRow', content: c });
const same = (d, screen, nums, key) => { assert.deepEqual(shows(d), screen); const p = paper(d); assert.deepEqual(p.nums, nums); if (key) assert.deepEqual(p.key, key); };

// A numbered list: the line's number is enough, however many gaps are in it.
same(task(ol(line(w('We '), g('a'), w(' here since '), g('b')), line(w('She '), g('c')))), ['', '', ''], [], ['1 a, b', '2 c']);
// Numbers the teacher typed count too, with a two-line exchange under one of them.
same(task(text(w('1  A Where '), g('a'), w(' you '), g('d'), w('?')), text(w('B At home. I '), g('b')), text(w('2  A He '), g('c'))), ['', '', '', ''], [], ['1 a, d, b', '2 c']);
same(task(text(w('3) He '), g('a'), w(' tea.')), { type: 'paragraph' }, text(w('Mia '), g('b'))), ['', '4'], [4], ['3 a', '4 b']);
same(task(text(w('1 I '), g('a'), { type: 'hardBreak' }, w('2 You '), g('b'))), ['', ''], []);
// A number that only starts the sentence is not a line number.
same(task(text(w('10 people '), g('a'), w(' and '), g('b'))), ['1', '2'], [1, 2]);
// A table: with a number in front of each row, nothing in the cells; without, small numbers.
same(task({ type: 'table', content: [row(cell(w('1')), cell(g('a')), cell(g('b'))), row(cell(w('2')), cell(g('c')), cell(w('went')))] }), ['', '', ''], []);
assert.deepEqual(shows(task({ type: 'table', content: [row(cell(w('go')), cell(g('a'))), row(cell(w('see')), cell(g('b')))] })), ['1', '2']);
// Running text and dialogue lines: a small number before each gap.
same(task(text(w('Dear Mia, I '), g('a'), w(' and '), g('b')), text(w('Love, '), g('c'))), ['1', '2', '3'], [1, 2, 3], ['1 a', '2 b', '3 c']);
// After numbered lines the numbers go on from the last line.
same(task(ol(line(g('a'), g('b')), line(g('c'))), text(g('d'))), ['', '', '', '3'], [3], ['1 a, b', '2 c', '3 d']);
// An example in a numbered line has no 0; in running text it keeps it.
assert.deepEqual(paper(task(ol(line(w('I '), g('x', { example: true })), line(g('a'))))).nums, []);
assert.deepEqual(paper(task(text(w('I '), g('x', { example: true }), w(' and '), g('a')))).nums, [0, 1]);
// A part with one question has its letter only.
const part = (instr, ...content) => ({ type: 'subTask', attrs: { id: instr, instr }, content });
same(task(part('A', text(g('a'))), part('B', text(g('b'), w(' '), g('c')))), ['', '2', '3'], [2, 3]);
// Matching keeps a number for each row, in a numbered line too.
assert.deepEqual(shows(task(q('match', 'm', { pairs: [{}, {}, {}] }), text(g('a')))), ['1', '4']);
// A numbered list with questions goes on from the question before it; a list without any keeps its own numbers.
const starts = (d) => { const n = R.numberQuestions(d), out = []; const find = (x) => { if (x.type === 'orderedList') out.push(n.starts.get(x)); x.content?.forEach(find); }; find(d); return out; };
const listsOnPaper = (d) => { const out = []; const read = (bs) => bs.forEach((b) => { if (b.kind === 'list' && b.ordered) out.push(b.start ?? 1); if (b.blocks) read(b.blocks); }); read(S.flattenWithSections([{ id: 't', kind: 'task', title: '', content: d }])[0].task.blocks); return out; };
const lists = (d, want) => { assert.deepEqual(starts(d), want); const on = listsOnPaper(d); if (on.length) assert.deepEqual(on, want); };
const goesOn = task(text(g('a')), text(g('b')), ol(line(g('c')), line(g('d'))), text(g('e')));
lists(goesOn, [3]);
same(goesOn, ['1', '2', '', '', '5'], [1, 2, 5], ['1 a', '2 b', '3 c', '4 d', '5 e']);
lists(task(text(g('a')), ol(line(w('Read.')), line(w('Write.')))), [1]);
lists(task(text(g('a')), ol(line(g('b'))), text(g('c')), ol(line(g('d')))), [2, 4]);
lists(task(text(g('a')), ol(line(g('b'))), { type: 'orderedList', attrs: { start: 10 }, content: [line(g('c'))] }, ol(line(g('d')))), [2, 10, 11]);
lists(task(text(g('a')), { type: 'orderedList', attrs: { listType: 'a' }, content: [line(g('b'))] }), [1]);
lists(task(ol(line(g('a')), line(g('b'))), ol(line(g('c')))), [1, 3]);
lists(task(text(g('a')), text(g('b')), part('B', ol(line(g('c')), line(g('d'))))), [1]);
// Matching set as an example: numbers of its own from 0, whatever was before it. The options have the letters they have on screen.
const pairs = [{ left: 'big', right: 'zoo' }, { left: 'small', right: 'ant' }, { left: 'old', right: 'moss' }];
const blocks = (d) => S.flattenWithSections([{ id: 't', kind: 'task', title: '', content: d }])[0].task;
const example = JSON.stringify(blocks(task(text(g('a')), text(g('b')), q('match', 'm', { pairs, example: true }))).blocks);
assert.match(example, /0 [a-c]/); assert.doesNotMatch(example, /3 [a-c]/);
const learner = { type: 'match', attrs: { id: 'm', left: ['big', 'small', 'old'], right: ['zoo', 'ant', 'moss'] } };
assert.deepEqual(blocks(task(learner)).blocks.find((b) => b.kind === 'match').right, learner.attrs.right, 'the learners’ own order, never sorted');
// How many words a transformation takes is on paper too.
const change = (d) => JSON.stringify(blocks(task({ type: 'pq', attrs: { id: 'k', kind: 'transform', data: { first: 'It is my first visit.', keyWord: 'never', before: 'I', after: 'here.', answers: ['have never been'], ...d } } })).blocks);
assert.match(change({ min: 2, max: 5 }), /2–5 words, using the word in capitals/);
assert.doesNotMatch(change({ min: null, max: null }), /using the word/);
// A word box with no words yet doesn't print; one with words does, and any other box is as before.
const boxed = (label, ...content) => blocks(task({ type: 'textBox', attrs: { style: 'box', label }, content: [{ type: 'paragraph', content }] })).blocks.filter((b) => b.kind === 'callout').length;
assert.deepEqual([boxed('Word box'), boxed('Word box', w(' ')), boxed('Word box', w('journey')), boxed('Glossary', w('remote'))], [0, 0, 1, 1]);
console.log('one number a question: ok');

// A place to write under its question: the number is in front of the question, on screen and on paper.
{
  const asks = task(text(w('Ann is '), g('ok')), text(w('Why did they talk until three?')), q('writing', 'wr', { points: 5 }));
  const leads = R.questionLeads(asks);
  assert.equal(leads.byParagraph.get(asks.content[1]), 'wr'); assert.ok(leads.following.has('wr'));
  const lines = S.flattenWithSections([{ id: 't', kind: 'task', title: '', content: asks }])[0].task.blocks.filter((b) => b.kind === 'p');
  assert.deepEqual(lines[1].runs.slice(0, 2).map((r) => r.num ?? r.t), [2, 'Why did they talk until three?']);
  // The teacher's own number stays the only one in front, and an empty line has nothing to number.
  assert.ok(!R.questionLeads(task(text(w('4. Why?')), q('writing', 'x'))).following.has('x'));
  assert.ok(!R.questionLeads(task(text(), q('writing', 'y'))).following.has('y'));
  assert.equal(paper(task(text(w('Why?')), q('writing', 'only', { points: 5 }))).nums.length, 0, 'the only question of a task has no number');
  console.log('writing numbers: ok');
}
