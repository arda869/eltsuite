// A typing mistake put right on a phone (src/lib/fixWords.ts): which lines are plain, what marks the words keep, and that
// a corrected choice keeps the learners' answers and the right answer (src/lib/keptPlaces.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const bundle = await build({ stdin: { contents: ['fixWords', 'questions', 'keptPlaces', 'taskMerge'].map((m) => `export * from './src/lib/${m}.ts'`).join('\n'), resolveDir: process.cwd(), loader: 'ts' }, bundle: true, platform: 'neutral', format: 'esm', write: false, logLevel: 'silent' });
const m = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const t = (text, ...marks) => ({ type: 'text', text, ...(marks.length ? { marks: marks.map((x) => (typeof x === 'string' ? { type: x } : x)) } : {}) });
const p = (...content) => ({ type: 'paragraph', content }), gap = { type: 'gap', attrs: { id: 'g', answers: ['went'] } }, br = { type: 'hardBreak' };
const task = (content, more = {}) => ({ title: 'Talk about it', instructions: 'Work in pairs.', instrDoc: null, content: { type: 'doc', content }, ...more });
const choice = (options, correct, more = {}) => ({ type: 'choice', attrs: { id: 'q1', options, correct, multi: Array.isArray(correct), display: 'letters', ...more } });
const texts = (w) => m.linesOf(w).map((l) => l.text);

test('plain lines can be corrected; what holds answers, tables, activities or pictures can’t', () => {
  const row = { type: 'table', content: [{ type: 'tableRow', content: [{ type: 'tableCell', content: [p(t('in a table'))] }] }] };
  const w = task([
    { type: 'heading', attrs: { level: 1 }, content: [t('A heading')] },
    { type: 'textBox', attrs: { title: 'Goals' }, content: [{ type: 'bulletList', content: [{ type: 'listItem', content: [p(t('ask '), t('questoins', 'bold'))] }] }] },
    p(t('She '), gap, t(' home.')), p(), p(t('  ')), p(t('Look '), { type: 'picture', attrs: { src: 'x' } }), row,
    { type: 'communicativeActivity', attrs: { id: 'a' }, content: [p(t('a card'))] }, { type: 'dialogue', content: [{ type: 'dialogueLine', content: [t('Hello')] }] }, { type: 'miniGame', attrs: {}, content: [p(t('a word'))] },
    p(t('She '), choice(['go', 'goes'], 1, { display: 'dropdown' }), t(' home.')),
    p(t('What is it?'), br, choice(['A cat', 'A dog'], 0)), p(choice(['True', 'False'], 0, { display: 'truefalse' })),
    { type: 'mcq', attrs: { id: 'q2', prompt: 'Where?', options: ['Here', '', 'There'], correct: 0 } },
  ]);
  assert.deepEqual(texts(w), ['Talk about it', 'Work in pairs.', 'A heading', 'ask questoins', 'What is it?', 'A cat', 'A dog', 'Where?', 'Here', 'There']);
  assert.equal(m.correct(w, 'c:2', 'He went home.'), null);
  // Each part says where it is, and nothing else in it changes.
  const strip = (n) => { const { fix, ...attrs } = n.attrs ?? {}; return { ...n, ...(n.attrs && Object.keys(attrs).length ? { attrs } : { attrs: undefined }), ...(n.content ? { content: n.content.map(strip) } : {}) }; };
  const plain = (x) => JSON.parse(JSON.stringify(x));
  assert.deepEqual(plain(strip(m.withPlaces(w.content, 'c'))), plain(strip(w.content)));
});

test('the title, the instruction and a line change alone, and keep their marks', () => {
  const link = { type: 'link', attrs: { href: 'https://example.org' } }, w = task([p(t('ask '), t('folow-up', 'bold'), t(' questoins')), p(t('one')), p(t('Two'), br, t('lnies'))], { instrDoc: { type: 'doc', content: [p(t('Work in '), t('piars', 'italic'), t('.')), p(t('Then swap.'))] }, instructions: 'Work in piars. Then swap.' });
  assert.deepEqual(m.correct(w, 't', ' Talk  about\nit '), { title: 'Talk  about it' });
  assert.deepEqual(m.correct(w, 'c:0', 'ask follow-up questions').content.content[0], p(t('ask '), t('follow-up', 'bold'), t(' questions')));
  assert.equal(m.correct(w, 'c:0', 'x').content.content[1], w.content.content[1]);
  assert.deepEqual(m.correct(w, 'c:2', 'Two\nlines').content.content[2], p(t('Two'), br, t('lines')));
  assert.deepEqual(m.correct(w, 'n:0', 'Work in pairs.'), { instrDoc: { type: 'doc', content: [p(t('Work in '), t('pairs', 'italic'), t('.')), p(t('Then swap.'))] }, instructions: 'Work in pairs. Then swap.' });
  assert.equal(m.correct(w, 'c:0', '   '), null);
  // Another word takes the marks of the one it replaces.
  assert.deepEqual(m.reword([t('She '), t('runs', link), t(' home')], 'She was home'), [t('She '), t('was', link), t(' home')]);
  assert.deepEqual(m.reword([t(' '), t('teh', 'bold'), t(' ')], 'the'), [t(' '), t('the', 'bold'), t(' ')]);
  // A choice with marks: its plain words and its marked ones say the same.
  const rich = task([choice(['a cta', 'a dog'], 0, { richWords: { 'options.0': { type: 'doc', content: [p(t('a '), t('cta', 'bold'))] } } })]);
  const a = m.correct(rich, 'c:0|options.0', 'a cat').content.content[0].attrs;
  assert.equal(a.options[0], 'a cat'); assert.deepEqual(a.richWords['options.0'].content[0].content, [t('a '), t('cat', 'bold')]);
});

test('a line is found where it went, and not when somebody has changed it', () => {
  const was = task([p(t('one')), p(t('two'))]), moved = task([p(t('new')), p(t('one')), p(t('two'))]), changed = task([p(t('one')), p(t('twoo'))]);
  assert.equal(m.findLine(was, 'c:1', 'two'), 'c:1'); assert.equal(m.findLine(moved, 'c:1', 'two'), 'c:2'); assert.equal(m.findLine(changed, 'c:1', 'two'), null);
  assert.equal(m.findLine(task([p(t('two')), p(t('x')), p(t('two'))]), 'c:1', 'two'), null);
});

/** Saved as the editor saves it, over what is there now. */
const kept = (options, correct, more) => {
  let w = task([p(t('Pick.'), choice(options, correct, more))]), at = m.splitKey(w.content);
  const says = (r) => { const said = m.shownAnswers(at.content, { q1: r }).q1, o = m.shownContent(at.content).content[0].content[1].attrs.options; return m.isAnswered(said) ? [said].flat().map((i) => o[i]) : null; };
  return { fix(i, text) { w = { ...w, ...m.correct(w, `c:0.1|options.${i}`, text) }; at = JSON.parse(JSON.stringify(m.splitKey(w.content, false, at.content, true))); }, editor(o) { w = task([p(t('Pick.'), choice(o, correct, more))]); at = m.splitKey(w.content, false, at.content); }, says, score: (r) => m.scoreQuestion(at.key.q1, r).got, at: () => at };
};
test('a corrected choice keeps every learner’s answer and the right answer, whatever the mistake was', () => {
  for (const [wrong, right] of [['teh', 'the'], ['form', 'from'], ['hve', 'have'], ['wos', 'was'], ['a', 'the'], ['questoins', 'questions']]) {
    const q = kept(['in', wrong, 'on'], 1);
    q.fix(1, right);
    assert.deepEqual([0, 1, 2].map(q.says), [['in'], [right], ['on']], wrong); assert.equal(q.score(1), 1); assert.equal(q.score(0), 0);
    q.fix(1, wrong); assert.deepEqual(q.says(1), [wrong]); assert.equal(q.score(1), 1); // Undo
  }
  // Two choices put right before anything is saved, and more than one right answer.
  const two = kept(['teh', 'form', 'on'], [0, 1]);
  two.fix(0, 'the'); two.fix(1, 'from');
  assert.deepEqual(two.says([0, 1]), ['the', 'from']); assert.equal(two.score([0, 1]), two.score([0, 1]) && m.scoreQuestion(two.at().key.q1, [0, 1]).max);
  // After one was taken out on a computer, the places stay as they were.
  const out = kept(['in', 'teh', 'on'], 1);
  out.editor(['teh', 'on']); out.fix(0, 'the');
  assert.deepEqual([0, 1, 2].map(out.says), [null, ['the'], ['on']]);
});
