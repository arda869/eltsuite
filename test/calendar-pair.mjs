// Find a time together (4.21): the pair logic, what learners' copies keep, scoring and print.
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

const bundle = await build({ stdin: { contents: "export * from './src/lib/calendarPair.ts'; export * from './src/lib/calendar.ts'; export { splitKey, mergeKey, scoreQuestion, isAnswered, questionIds } from './src/lib/questions.ts';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node' });
const m = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const { calAttrs, pairIssues, pairSlots, pairShared, pairStep, pairView, newPairState, pairSlotLabel, pairSignature, PAIR_STALE, splitKey, mergeKey, scoreQuestion, isAnswered, questionIds } = m;

// The sample week: Monday to Friday, 2 pm to 6 pm, one hour; Wednesday at 4 pm is the only shared hour.
const A = ['0@14:00', '0@17:00', '1@15:00', '2@16:00', '3@14:00', '3@17:00', '4@15:00'];
const B = ['0@15:00', '1@14:00', '1@17:00', '2@14:00', '2@16:00', '3@15:00', '4@16:00'];
const attrs = (free = { A, B }, extra = {}) => calAttrs({ id: 'cal1', title: 'Find a time together', view: 'week', days: 5, from: 14, to: 18, step: 60, mode: 'slots', pair: { free }, ...extra });
const free = { A, B };

test('the sample has one shared hour, and the teacher is told about none or two', () => {
  assert.equal(pairSlots(attrs()).length, 20);
  assert.deepEqual(pairShared(free), ['2@16:00']);
  assert.deepEqual(pairIssues(attrs()), []);
  assert.deepEqual(pairIssues(attrs({ A: A.filter(x => x !== '2@16:00'), B })), ['There is no time when both learners are free. Change one of the weeks.']);
  assert.deepEqual(pairIssues(attrs({ A: [...A, '1@14:00'], B })), ['There are two possible times. Leave one time free for both learners.']);
  assert.match(pairIssues(attrs({ A: [...A, '6@14:00'], B }))[0], /outside the calendar/);
  assert.match(pairIssues(attrs({ A: [...A, '0@14:00'], B }))[0], /twice/);
  assert.match(pairIssues(attrs(free, { view: 'month' }))[0], /day or week view/);
  // Half hours: the same grid in 30-minute steps has 40 slots; an hour slot id is still valid at :00.
  assert.equal(pairSlots(attrs(free, { step: 30 })).length, 40);
  assert.deepEqual(pairIssues(attrs({ A: ['0@14:30'], B: ['0@14:30'] }, { step: 30 })), []);
});

test('the time label gives the day and the start and end of the slot', () => {
  assert.equal(pairSlotLabel(attrs(), '2@16:00'), 'Wednesday, 4 pm to 5 pm');
  assert.equal(pairSlotLabel(attrs(free, { step: 30 }), '2@16:00'), 'Wednesday, 4 pm to 4.30 pm');
});

test('a suggestion, a counter-suggestion, two confirmations and a finished pair', () => {
  let s = newPairState();
  assert.throws(() => pairStep(s, free, 'A', { action: 'offer', revision: 0, slot: '0@15:00' }), /Choose a time when you’re free\./);
  s = pairStep(s, free, 'A', { action: 'offer', revision: 0, slot: '0@14:00' });
  assert.deepEqual([s.revision, s.offer, s.confirmed, s.done], [1, { by: 'A', slot: '0@14:00' }, [], false]);
  // B is busy then: they can't confirm, and say so without showing their week.
  assert.throws(() => pairStep(s, free, 'B', { action: 'confirm', revision: 1, slot: '0@14:00' }), /You’re busy then/);
  s = pairStep(s, free, 'B', { action: 'offer', revision: 1, slot: '2@16:00' });
  // A stale action, made against the first suggestion, is refused.
  assert.throws(() => pairStep(s, free, 'A', { action: 'confirm', revision: 1, slot: '0@14:00' }), new RegExp(PAIR_STALE));
  s = pairStep(s, free, 'A', { action: 'confirm', revision: 2, slot: '2@16:00' });
  assert.deepEqual(s.confirmed, ['A']);
  // A repeated click never counts twice.
  assert.deepEqual(pairStep(s, free, 'A', { action: 'confirm', revision: 2, slot: '2@16:00' }), s);
  // A new suggestion clears earlier confirmations.
  const replaced = pairStep(s, free, 'A', { action: 'offer', revision: 2, slot: '3@14:00' });
  assert.deepEqual(replaced.confirmed, []);
  s = pairStep(s, free, 'B', { action: 'confirm', revision: 2, slot: '2@16:00' });
  assert.deepEqual([s.done, s.agreed], [true, '2@16:00']);
  // A finished pair can't be changed by a late suggestion.
  assert.throws(() => pairStep(s, free, 'A', { action: 'offer', revision: 2, slot: '0@14:00' }), /already agreed/);
  assert.throws(() => pairStep(s, free, 'C', { action: 'offer', revision: 2, slot: '0@14:00' }), /isn’t available/);
});

test('each learner’s view holds only their own week', () => {
  const s = pairStep(newPairState(), free, 'A', { action: 'offer', revision: 0, slot: '2@16:00' });
  const a = pairView(attrs(), free, s, 'A', 'Ben'), b = pairView(attrs(), free, s, 'B', 'Ana');
  assert.deepEqual(a.free, A); assert.deepEqual(b.free, B);
  for (const slot of B.filter(x => !A.includes(x))) assert.ok(!JSON.stringify(a).includes(slot));
  for (const slot of A.filter(x => !B.includes(x))) assert.ok(!JSON.stringify(b).includes(slot));
  assert.equal(JSON.stringify(b).includes('agreed":"2@16:00'), false);
  assert.notEqual(pairSignature(attrs(), free), pairSignature(attrs(free, { step: 30 }), free));
});

test('saving keeps both weeks out of the learners’ copy and the answer key, and opening brings them back', () => {
  const content = { type: 'doc', content: [{ type: 'calendar', attrs: attrs() }] };
  const { content: pub, key, activities } = splitKey(content);
  const text = JSON.stringify(pub) + JSON.stringify(key);
  for (const slot of [...A, ...B]) assert.ok(!text.includes(slot), `${slot} must not be in the learners’ copy or the key`);
  assert.deepEqual(pub.content[0].attrs.pair, {});
  assert.equal(key.cal1.pair, true);
  assert.deepEqual(activities['cal-cal1'].attrs.free, free);
  const teacherKey = { ...key, 'cal-cal1': { kind: 'activity', node: activities['cal-cal1'] } };
  assert.deepEqual(mergeKey(pub, teacherKey).content[0].attrs.pair, { free });
  // An ordinary slots calendar is unchanged.
  const plain = splitKey({ type: 'doc', content: [{ type: 'calendar', attrs: calAttrs({ id: 'c2', mode: 'slots', slots: [{ id: 's', day: 0, time: '09:00', text: '', blank: true, answers: ['Gym'] }] }) }] });
  assert.equal(plain.key.c2.pair, undefined); assert.equal(plain.content.content[0].attrs.pair, undefined); assert.deepEqual(plain.activities, {});
});

test('scoring: one point once both have confirmed, recorded by the server', () => {
  const key = { kind: 'calendar', slots: {}, expect: [], review: false, pair: true };
  assert.deepEqual(scoreQuestion(key, undefined), { got: 0, max: 1 });
  assert.deepEqual(scoreQuestion(key, { cal: { s: {}, e: [], a: '2@16:00' } }), { got: 1, max: 1 });
  assert.equal(isAnswered({ cal: { s: {}, e: [], a: '2@16:00' } }), true);
  assert.equal(isAnswered({ cal: { s: {}, e: [] } }), false);
  const { content: pub } = splitKey({ type: 'doc', content: [{ type: 'calendar', attrs: attrs() }] });
  assert.deepEqual(questionIds(pub, {}).map(q => q.id), ['cal1']);
});
