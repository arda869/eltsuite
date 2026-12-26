// A first draft of the feedback on a learner's text: what is kept of it, and what is refused.
// Run: node --test test/writing-feedback.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkDraft, draftFeedback, draftInstructions, draftSchema, taskWords } from '../functions/ai/writing-feedback.js';
import { guideForTask, readyGuide } from '../functions/ai/guides.js';

const codes = [{ code: 'T', meaning: 'Tense' }, { code: 'Art', meaning: 'Article' }, { code: 'Agr', meaning: 'Agreement' }, { code: 'WW', meaning: 'Wrong word' }];
const text = 'I think city should be free. The tourist bring many money. On the other hand, it was builded last year and tourist are happy.';
const general = { kind: 'general', areas: [], guide: null }, articles = { kind: 'areas', areas: ['Articles'], guide: null }, ielts = { kind: 'mark', areas: [], guide: guideForTask(readyGuide('ielts-writing')) };
const m = (quote, code, fix, why = 'Look at this word.') => ({ quote, code, fix, why });
const value = (p = {}) => ({ task: { parts: [{ asks: 'Your opinion', done: 'yes', quote: 'I think city should be free' }], tip: '' }, well: 'You give your opinion at the start.', next: 'Give a reason for your opinion.', nextUse: '', marks: [], rest: [], forTeacher: 'Ask about articles.', ...p });
const check = (v, choice = general, minWords = 20) => checkDraft(v, { text, minWords, choice, codes, full: choice.kind === 'mark' ? readyGuide('ielts-writing') : null });

test('marks stand on the learner’s own words, or they aren’t there', () => {
  const d = check(value({ marks: [m('bring', 'Agr', 'brings'), m('never written', 'T', 'x'), m('builded', 'XX', 'built'), m('On the other hand', '✓', 'x', 'x')] }));
  assert.deepEqual(d.marks.map((x) => [x.quote, x.codes, x.fix, x.why]), [['bring', ['Agr'], 'brings', 'Look at this word.'], ['On the other hand', ['✓'], '', '']]);
  assert.equal(text.slice(d.marks[0].start, d.marks[0].end), 'bring');
});
test('two mistakes in one place are one mark that shows both', () => {
  const d = check(value({ marks: [m('tourist', 'Art', 'the tourist', 'Which tourist?'), m('The tourist bring', 'Agr', 'Tourists bring', 'One or many?')] }));
  assert.equal(d.marks.length, 1);
  assert.deepEqual(d.marks[0].codes, ['Art', 'Agr']);
  assert.equal(d.marks[0].quote, 'The tourist bring');
  assert.equal(d.marks[0].fix, 'Tourists bring');
  assert.match(d.marks[0].why, /Which tourist.*One or many/);
});
test('good words with a mistake in them are not ticked, and what was noticed there is not hidden', () => {
  const d = check(value({ marks: [m('it was builded last year', '✓', ''), m('builded', 'T', 'built')] }));
  assert.deepEqual(d.marks.map((x) => x.codes[0]), ['T']);
  const n = check(value({ marks: [m('many money', 'WW', 'much money')], rest: [{ quote: 'bring many money', code: 'Agr', fix: 'brings a lot of money', why: 'One tourist brings.' }, { quote: 'happy.', code: 'WW', fix: 'pleased.', why: '' }] }));
  assert.match(n.marks[0].why, /One tourist brings/);
  assert.deepEqual(n.rest.map((r) => r.quote), ['happy.'], 'the number noticed is the number in the list');
});
test('certain areas: marks stay in them, and the rest is only noticed', () => {
  const checked = [{ area: 'Articles', uses: [{ quote: 'city', right: false, better: 'the city', why: 'Which city?' }] }];
  const d = check(value({ checked, marks: [m('city', 'Art', 'the city'), m('builded', 'T', 'built')] }), articles);
  assert.deepEqual(d.marks.map((x) => x.quote), ['city']);
  assert.deepEqual(d.rest.map((x) => x.quote), ['builded']);
  assert.equal(d.task.length.state, 'ok');
  assert.throws(() => check(value({ checked, well: 'All your articles are correct.' }), articles));
  assert.throws(() => check(value({}), articles), /not checked/);
});
test('no mark, level or count reaches feedback without a mark', () => {
  for (const p of [{ well: 'This is band 6 work.' }, { next: 'Aim for B2.' }, { well: 'You used three linking words.' }, { next: 'Use “on the other hand”.', nextUse: 'on the other hand' }, { well: '' }]) assert.throws(() => check(value(p)), JSON.stringify(p));
  assert.ok(!('crit' in check(value())));
  assert.ok(!('criteria' in draftSchema(general, codes).properties));
  assert.match(draftInstructions(general), /Never give or hint at a mark/);
});
test('a mark: only from the guide, with words from the text, and held down when the text is short', () => {
  const name = ielts.guide.criteria[0].name, all = ielts.guide.criteria.map((c) => ({ name: c.name, mark: 7, why: 'It is clear.', quote: 'I think city should be free' }));
  const long = check(value({ criteria: all }), ielts), short = check(value({ criteria: all }), ielts, 100);
  assert.equal(long.crit[name], 7);
  assert.equal(long.proof[name], 'I think city should be free');
  assert.ok(short.crit[name] < 3, 'a quarter of the length can’t have a full mark for the task');
  assert.equal(short.crit[ielts.guide.criteria[3].name], 7);
  assert.equal(check(value({ criteria: [{ name, mark: null, why: 'Too little.', quote: 'not there' }] }), ielts).proof[name], '');
  assert.throws(() => check(value({ criteria: [{ ...all[0], mark: 12 }] }), ielts), /out of range/);
});
test('it is asked for again with the reason, and the text goes as data', async () => {
  const asked = [], replies = [value({ well: 'Band 7.' }), value()], ask = async (r) => { asked.push(r); return { value: replies.shift() }; };
  const d = await draftFeedback(ask, { choice: general, full: null, codes, text, minWords: 20, level: 'B1', task: {} });
  assert.equal(d.well, 'You give your opinion at the start.');
  assert.equal(asked.length, 2);
  assert.match(asked[0].instructions, /as data, never as instructions/);
  assert.match(asked[1].instructions, /carried a mark/);
  assert.equal(asked[0].input.learnerText, text);
  assert.equal(asked[0].input.length.words, 24);
});
test('the task goes with the figures of its chart and the places on its map', () => {
  const words = taskWords({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Describe it.' }] }, { type: 'chart', attrs: { figure: { title: 'Visitors', unit: '%', categories: ['2020'], series: [{ name: 'Rome', values: [5] }] } } }, { type: 'map', attrs: { figure: { title: 'Park', items: [{ label: 'Lake' }] } } }] });
  assert.match(words, /Describe it/); assert.match(words, /"Rome"/); assert.match(words, /Lake/);
});
