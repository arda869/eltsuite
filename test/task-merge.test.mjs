// Two teachers change one task at the same time (src/lib/taskMerge.ts): what each changed goes together, and the same
// part changed by both is never settled in silence.
import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';

const load = (f) => import('data:text/javascript;base64,' + Buffer.from(ts.transpileModule(readFileSync(new URL(f, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText).toString('base64'));
const { mergeTask, clashSaid, printOf, wordsIn } = await load('../src/lib/taskMerge.ts');
const t = (text) => ({ type: 'text', text }), p = (...c) => ({ type: 'paragraph', ...(c.length ? { content: c.map((x) => (typeof x === 'string' ? t(x) : x)) } : {}) });
const gap = (id, ...answers) => ({ type: 'gap', attrs: { id, answers } });
const task = (content, more = {}) => ({ title: 'Past simple', instructions: 'Fill the gaps.', instrDoc: null, content: { type: 'doc', content }, ...more });
const both = (was, mine, theirs) => { const m = mergeTask(was, mine, theirs); return { words: m.mine.content.content.map(wordsIn), other: m.theirs.content.content.map(wordsIn), clash: m.clash, ...m }; };
const a = p('She ', gap('g1', 'went'), ' home.'), b = p('He ', gap('g2', 'saw'), ' it.'), c = p('They ', gap('g3', 'ate'), ' lunch.');
const was = task([a, b, c]);

test('changes to different questions, the title and the instruction all stay', () => {
  const m = both(was, task([p('She ', gap('g1', 'went', 'walked'), ' home.'), b, c], { title: 'Past simple 2' }), task([a, b, p('They ', gap('g3', 'ate'), ' dinner.')], { instructions: 'Write one word.' }));
  assert.deepEqual([m.clash.length, m.words, m.mine.title, m.mine.instructions], [0, ['She went / walked home.', 'He saw it.', 'They ate dinner.'], 'Past simple 2', 'Write one word.']);
  assert.equal(printOf(m.mine), printOf(m.theirs));
});
test('questions next to each other, added, taken out and moved', () => {
  let m = both(was, task([p('Anna ', gap('g1', 'went'), ' home.'), b, c]), task([a, p('Ben ', gap('g2', 'saw'), ' it.'), c]));
  assert.deepEqual([m.clash.length, m.words], [0, ['Anna went home.', 'Ben saw it.', 'They ate lunch.']]);
  m = both(was, task([a, b, c, p('Mine')]), task([p('Theirs'), a, b, c, p('Theirs too')]));
  assert.deepEqual([m.clash.length, m.words], [0, ['Theirs', 'She went home.', 'He saw it.', 'They ate lunch.', 'Mine', 'Theirs too']]);
  m = both(was, task([a, c]), task([a, b, p('They ', gap('g3', 'had'), ' lunch.')]));
  assert.deepEqual([m.clash.length, m.words], [0, ['She went home.', 'They had lunch.']]);
  m = both(was, task([c, a, b]), task([a, b, c, p('New')]));
  assert.equal(m.clash.length, 0);
  assert.deepEqual([...m.words].sort(), ['He saw it.', 'New', 'She went home.', 'They ate lunch.'], 'each question once');
});
test('the same question changed by both: both ways are given back', () => {
  const m = both(was, task([p('She ', gap('g1', 'walked'), ' home.'), b, p('They ', gap('g3', 'had'), ' lunch.')]), task([p('She ', gap('g1', 'ran'), ' home.'), p('He ', gap('g2', 'heard'), ' it.'), c]));
  assert.equal(m.clash.length, 1);
  assert.deepEqual(m.words, ['She walked home.', 'He heard it.', 'They had lunch.']);
  assert.deepEqual(m.other, ['She ran home.', 'He heard it.', 'They had lunch.'], 'what only one of them changed stays either way');
  assert.deepEqual(clashSaid(m.clash[0]), { mine: '“She walked home.”', theirs: '“She ran home.”' });
});
test('taking out what the other is changing is asked about too', () => {
  const m = both(was, task([a, c]), task([a, p('He ', gap('g2', 'heard'), ' it.'), c]));
  assert.deepEqual([m.clash.length, m.words.length, m.other.length], [1, 2, 3]);
  assert.deepEqual(clashSaid(m.clash[0]), { mine: 'taken out', theirs: '“He heard it.”' });
});
test('two gaps in one sentence, and two items of one list, are different parts', () => {
  const s = (x, y) => p('She ', gap('g1', x), ' and ', gap('g2', y), '.');
  let m = both(task([s('went', 'saw')]), task([s('walked', 'saw')]), task([s('went', 'heard')]));
  assert.deepEqual([m.clash.length, m.words], [0, ['She walked and heard.']]);
  const list = (...items) => ({ type: 'bulletList', content: items.map((x) => ({ type: 'listItem', content: [p(x)] })) });
  m = both(task([list('one', 'two', 'three')]), task([list('one!', 'two', 'three')]), task([list('one', 'two', 'three', 'four')]));
  assert.deepEqual([m.clash.length, m.mine.content.content[0].content.map(wordsIn)], [0, ['one!', 'two', 'three', 'four']]);
});
test('a table keeps its shape: a row added by one and a column by the other are asked about', () => {
  const table = (rows) => ({ type: 'table', content: rows.map((r) => ({ type: 'tableRow', content: r.map((x) => ({ type: 'tableCell', content: [p(x)] })) })) });
  const m = both(task([table([['a', 'b'], ['c', 'd']])]), task([table([['a', 'b'], ['c', 'd'], ['e', 'f']])]), task([table([['a', 'b', 'x'], ['c', 'd', 'y']])]));
  assert.equal(m.clash.length, 1);
  assert.equal(both(task([table([['a', 'b'], ['c', 'd']])]), task([table([['A', 'b'], ['c', 'd']])]), task([table([['a', 'b'], ['c', 'D']])])).clash.length, 0);
});
test('the same change by both, or settings only one of them says, is no change', () => {
  const said = task([a, { ...b, attrs: { align: null } }, c]);
  assert.equal(both(was, said, task([a, p('He ', gap('g2', 'heard'), ' it.'), c])).clash.length, 0);
  const same = task([p('She ', gap('g1', 'ran'), ' home.'), b, c]);
  assert.equal(both(was, same, structuredClone(same)).clash.length, 0);
});
test('two titles, or two instructions, are asked about', () => {
  const m = mergeTask(was, { ...was, title: 'Mine' }, { ...was, title: 'Theirs', instructions: 'New.' });
  assert.deepEqual([m.clash, m.mine.title, m.theirs.title, m.mine.instructions], [[{ mine: 'Mine', theirs: 'Theirs' }], 'Mine', 'Theirs', 'New.']);
});
