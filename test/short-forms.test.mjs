// Short and long forms in gaps (src/lib/shortForms.ts), with the marking the server and every page use.
import test from 'node:test';
import assert from 'node:assert/strict';
import { keyForWork, keyWithSame, scoreQuestion } from '../functions/learning/question-core.js';

const task = (line, attrs = {}) => { const [b, a] = line.split('___'); return { type: 'doc', content: [{ type: 'paragraph', content: [b && { type: 'text', text: b }, { type: 'gap', attrs: { id: 'g', ...attrs } }, a && { type: 'text', text: a }].filter(Boolean) }] }; };
const right = (line, answer, typed, key = {}) => scoreQuestion(keyWithSame(task(line), { g: { kind: 'gap', answers: [answer], ...key } }).g, typed).got === 1;
const same = (line, a, b) => { assert.ok(right(line, a, b), `${line}: ${a} = ${b}`); assert.ok(right(line, b, a), `${line}: ${b} = ${a}`); };
const not = (line, a, b) => assert.ok(!right(line, a, b), `${line}: “${b}” counts as “${a}”`);

test('a short form and its long form are both right, whichever the key has', () => {
  same('They ___ just finished.', 'have', '’ve'); same('___ just finished.', 'They have', 'They’ve'); same('I ___ like it.', 'don’t', 'do not');
  same('We ___ go.', 'can’t', 'cannot'); same('We ___ go.', 'can not', 'cannot'); same('He ___ come.', 'won’t', 'will not'); same('___ call you tomorrow.', 'I’ll', 'I will'); same('___ a teacher.', 'I’m', 'I am');
  same('___ go!', 'Let’s', 'Let us'); same('___ working now.', 'They aren’t', 'They’re not'); same('___ working now.', 'They aren’t', 'They are not'); same('___ like some tea.', 'I’d', 'I would'); same('You ___ go now.', '’d better', 'had better');
  assert.ok(right('___ like it.', 'Don’t', 'Do not', { cs: true })); assert.ok(!right('___ like it.', 'Don’t', 'do not', { cs: true }), 'capitals still count where they must');
});
test('’s is “is” or “has” only where it can be', () => {
  same('___ been to Rome.', 'She has', 'She’s'); same('She ___ been to Rome.', 'has', '’s'); not('She ___ been to Rome.', '’s', 'is'); not('___ been to Rome.', 'She’s', 'She is');
  same('___ reading.', 'He is', 'He’s'); not('___ reading.', 'He’s', 'He has'); same('___ a doctor.', 'She is', 'She’s'); not('She ___ a car.', 'has', '’s'); same('He ___ very tired.', 'is', '’s'); same('He ___ already finished.', 'has', '’s');
  assert.ok(right('The film ___ finished.', 'has', '’s')); assert.ok(right('___ hungry.', 'Tom is', 'Tom’s'));
  not('This is ___ book.', 'Tom’s', 'Tom is'); not('Whose is it? It’s ___.', 'Tom’s', 'Tom is'); not('___ bag is this?', 'Whose', 'Who’s');
});
test('a form that can’t stand there is not right', () => {
  not('Yes, I ___.', 'am', '’m'); not('Yes, she ___, and he too.', 'is', '’s'); not('I ___ to go.', 'have', '’ve'); not('She ___ been there before.', 'had', '’s'); not('If I ___ you', 'were', '’re'); not('They ___ here.', 'are', 'have'); not('I ___ it.', 'do not like', 'does not like');
  assert.ok(right('She ___ ', 'hasn’t', 'has not'));
});
test('a task that tests exactly this, and work checked before, keep the old marking', () => {
  assert.ok(!right('They ___ just finished.', 'have', '’ve', { exact: true }));
  const key = keyWithSame(task('They ___ just finished.'), { g: { kind: 'gap', answers: ['have'] } });
  assert.equal(scoreQuestion(keyForWork(key, { checked: true }).g, '’ve').got, 0); assert.equal(scoreQuestion(keyForWork(key, { checked: true, bothForms: true }).g, '’ve').got, 1); assert.equal(scoreQuestion(keyForWork(key, { checked: false }).g, '’ve').got, 1);
  // Two gaps in one line: what follows the first isn't known, and what is sure still counts.
  const two = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'She ' }, { type: 'gap', attrs: { id: 'a' } }, { type: 'text', text: ' ' }, { type: 'gap', attrs: { id: 'b' } }] }] };
  const k = keyWithSame(two, { a: { kind: 'gap', answers: ['has'] }, b: { kind: 'gap', answers: ['gone'] } }); assert.equal(scoreQuestion(k.a, '’s').got, 1); assert.equal(scoreQuestion(k.a, 'is').got, 0);
});
