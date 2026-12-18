// The clock and "Set the time" (4.16): hands, words, scoring, the private key, the server core,
// import and the printed face.
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
import { newImportElement } from '../functions/ai/import-types.js';
import { nativeImportedElements } from '../functions/ai/import-elements.js';
import { checkImportElements } from '../functions/ai/import-validation.js';
import * as serverCore from '../functions/learning/question-core.js';

const bundle = await build({ stdin: { contents: "export * from './src/lib/clock.ts'; export * from './src/lib/clockPaper.ts'; export { splitKey, mergeKey, isQuestion, questionIds, scoreQuestion } from './src/lib/questions.ts';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node' });
const m = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const t = (s) => m.parseTime(s);

test('the hour hand moves with the minutes', () => {
  assert.deepEqual(m.handAngles(t('3:00')), { hour: 90, minute: 0 });
  assert.deepEqual(m.handAngles(t('3:30')), { hour: 105, minute: 180 });
  assert.deepEqual(m.handAngles(t('3:45')), { hour: 112.5, minute: 270 });
  assert.deepEqual(m.handAngles(t('12:00')), { hour: 0, minute: 0 });
  // Moving only the minute hand still carries the hour hand round.
  const later = m.moveMinuteHand(t('3:00'), 180, 5);
  assert.equal(m.formatTime(later), '3:30');
  assert.equal(m.handAngles(later).hour, 105);
});

test('learners move the hands: the minute hand passes 12 and the hour follows, as on a real clock', () => {
  assert.equal(m.formatTime(m.moveMinuteHand(t('3:55'), 3, 5)), '4:00', 'forwards past 12');
  assert.equal(m.formatTime(m.moveMinuteHand(t('4:05'), 330, 5)), '3:55', 'backwards past 12');
  assert.equal(m.formatTime(m.moveMinuteHand(t('11:50'), 2, 5)), '12:00');
  assert.equal(m.formatTime(m.moveMinuteHand(t('3:10'), 43, 1)), '3:07', 'single minutes');
  assert.equal(m.formatTime(m.moveMinuteHand(t('3:10'), 43, 5)), '3:05', 'fives');
  assert.equal(m.formatTime(m.moveHourHand(t('3:30'), 225)), '7:30', 'the hour hand keeps the minutes');
  assert.equal(m.formatTime(m.moveHourHand(t('3:30'), 15)), '12:30');
  assert.equal(m.formatTime(m.stepTime(t('12:55'), 5)), '1:00', 'keyboard steps');
  assert.equal(m.formatTime(m.stepTime(t('12:00'), -60)), '11:00');
  assert.equal(m.angleOf(0, -1), 0); assert.equal(m.angleOf(1, 0), 90); assert.equal(m.angleOf(0, 1), 180);
});

test('times read the British way', () => {
  const words = Object.fromEntries(['3:00', '3:05', '3:15', '3:30', '3:40', '3:45', '9:07', '11:59', '12:00', '12:01', '4:20'].map((s) => [s, m.timeWords(t(s))]));
  assert.deepEqual(words, {
    '3:00': 'three o’clock', '3:05': 'five past three', '3:15': 'quarter past three', '3:30': 'half past three',
    '3:40': 'twenty to four', '3:45': 'quarter to four', '9:07': 'seven minutes past nine', '11:59': 'one minute to twelve',
    '12:00': 'twelve o’clock', '12:01': 'one minute past twelve', '4:20': 'twenty past four',
  });
  assert.equal(m.parseTime('25:00'), null); assert.equal(m.parseTime('3:75'), null); assert.equal(m.parseTime('half three'), null);
  assert.equal(m.normaliseTime('15:30'), '3:30'); assert.equal(m.normaliseTime('00:10'), '12:10');
});

const clock = (attrs) => ({ type: 'clock', attrs: { ...m.newClockAttrs('set'), id: 'ck1', prompt: 'Show half past three.', answer: '3:30', ...attrs } });
const doc = (...content) => ({ type: 'doc', content });

test('learners submit a time; the answer key marks it on a 12-hour face; no key means no mark', () => {
  const key = { kind: 'clock', answer: '3:30' };
  assert.deepEqual(m.scoreQuestion(key, '3:30'), { got: 1, max: 1 });
  assert.deepEqual(m.scoreQuestion(key, '15:30'), { got: 1, max: 1 });
  assert.deepEqual(m.scoreQuestion(key, '3:35'), { got: 0, max: 1 });
  assert.deepEqual(m.scoreQuestion(key, undefined), { got: 0, max: 1 });
  assert.deepEqual(m.scoreQuestion({ kind: 'clock', answer: '' }, '3:30'), { got: 0, max: 0 });
  assert.equal(m.clockKeyText(key), '3:30 (half past three)');
  // The deployed server core scores the same way.
  assert.deepEqual(serverCore.scoreQuestion(key, '3:30'), { got: 1, max: 1 });
  assert.deepEqual(serverCore.scoreQuestion(key, '4:30'), { got: 0, max: 1 });
});

test('the teacher’s answer stays in the key, never in what learners receive; a clock to read is not a question', () => {
  const content = doc(clock(), { type: 'clock', attrs: { ...m.newClockAttrs('show'), id: 'ck2', time: '7:30' } });
  const { content: pub, key } = m.splitKey(content);
  assert.deepEqual(key, { ck1: { kind: 'clock', answer: '3:30' } });
  assert.equal(pub.content[0].attrs.answer, '');
  assert.ok(!JSON.stringify(pub).includes('3:30'), 'the answer is not on a learner’s device');
  assert.equal(pub.content[1].attrs.time, '7:30', 'a clock to read keeps its time');
  assert.deepEqual(m.questionIds(pub).map((q) => q.id), ['ck1']);
  assert.deepEqual(serverCore.questionIds(pub).map((q) => q.id), ['ck1']);
  const editor = structuredClone(content); Object.assign(editor.content[0].attrs, { feedback: '', hint: '' });
  assert.deepEqual(m.mergeKey(pub, key), editor, 'the editor gets the answer back');
  // Older clocks without a key, and a question marked "no correct answer", are not marked.
  const open = m.splitKey(doc(clock({ answer: '' }))).key.ck1;
  assert.deepEqual(m.scoreQuestion(open, '3:30'), { got: 0, max: 0 });
  assert.deepEqual(m.scoreQuestion(m.splitKey(doc(clock({ noCorrectAnswer: true }))).key.ck1, '9:00'), { got: 0, max: 0 });
});

test('import makes a Set the time question with a private answer, or a clock to read', () => {
  const set = { ...newImportElement('clock', 'Look and do.'), data: { mode: 'set', time: '', prompt: 'Show quarter to four.', answer: '15:45' } };
  const show = { ...newImportElement('clock', ''), data: { mode: 'show', time: '7:07', prompt: 'What time does Sam get up?', answer: '' } };
  assert.deepEqual(checkImportElements([set, show], false), []);
  const { content, key } = nativeImportedElements([set, show], 'im');
  const nodes = content.filter((n) => n.type === 'clock');
  assert.deepEqual(nodes.map((n) => [n.attrs.mode, n.attrs.time, n.attrs.answer, n.attrs.step]), [['set', '12:00', '', 5], ['show', '7:07', '', 1]]);
  assert.deepEqual(Object.values(key), [{ kind: 'clock', answer: '3:45' }], 'the answer goes straight to the private key');
  assert.ok(!JSON.stringify(content).includes('3:45'));
  assert.equal(m.mergeKey(doc(...content), key).content.find((n) => n.type === 'clock').attrs.answer, '3:45');
  assert.throws(() => checkImportElements([{ ...set, data: { ...set.data, answer: '3h45' } }], false), /Clock times look like 7:30/);
});

test('paper: a calm ink face; Set the time leaves the hands for learners to draw', () => {
  const setHtml = m.clockPaperHtml(clock().attrs, 3);
  assert.match(setHtml, /<b class="qn">3<\/b> Show half past three\./);
  assert.match(setHtml, /Draw the hands\./);
  assert.ok(!/class="ck-p-[hm]"/.test(setHtml), 'no hands to copy');
  assert.equal((setHtml.match(/<line /g) ?? []).length, 60, 'sixty ticks');
  assert.equal((setHtml.match(/<text /g) ?? []).length, 12, 'twelve numbers');
  const showHtml = m.clockPaperHtml({ ...m.newClockAttrs('show'), time: '7:30', numbers: false });
  assert.match(showHtml, /class="ck-p-h"/); assert.match(showHtml, /class="ck-p-m"/);
  assert.equal((showHtml.match(/<text /g) ?? []).length, 0);
  assert.match(m.CLOCK_PAPER_CSS, /width: 38mm/);
  assert.ok(!/\d+px/.test(m.CLOCK_PAPER_CSS), 'measured in mm and pt, not screen px');
  assert.ok(!/#(?!262420|a9a49d|66615b|fff\b)[0-9a-f]{3,6}/i.test(m.CLOCK_PAPER_CSS), 'ink and hairline greys only');
});
