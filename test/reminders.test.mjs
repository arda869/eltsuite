// Reminding the learners who haven't started: who was reminded today, and what they read.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const out = await build({ entryPoints: ['src/lib/reminders.ts'], bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'error' });
const { aboutItem, lastSays, remindedOf, reminderText, remindSays } = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
const at = (...x) => new Date(2027, 0, ...x).getTime(), now = at(12, 15, 0), people = [{ id: 'mia' }, { id: 'tom' }], a = aboutItem('x');
const who = (...sent) => { const r = remindedOf(sent, a, people, now); return [r.last, [...r.today], r.ready.map((p) => p.id)]; };

test('someone reminded today is left out, and everyone else can still be reminded', () => {
  assert.deepEqual(who(), [0, [], ['mia', 'tom']]);
  assert.deepEqual(who({ deck: a, to: ['mia'], sendAt: at(12, 9, 0) }), [at(12, 9, 0), ['mia'], ['tom']]);
  assert.deepEqual(who({ deck: a, to: ['mia', 'tom'], sendAt: at(11, 23, 59) }), [at(11, 23, 59), [], ['mia', 'tom']]);
  assert.deepEqual(who({ deck: a, to: 'all', sendAt: at(13, 7, 0) }), [at(13, 7, 0), ['mia', 'tom'], []], 'one on its way counts');
});
test('other announcements, and one that was taken back, are not reminders', () => {
  assert.deepEqual(who({ to: 'all', sendAt: now }, { deck: 'i_other', to: 'all', sendAt: now }, { deck: a, to: [], sendAt: now }), [0, [], ['mia', 'tom']]);
});
test('the words', () => {
  assert.equal(lastSays(at(12, 9, 5), now), 'Last reminder: today, 09:05'); assert.equal(lastSays(at(13, 7, 0), now), 'Reminder goes tomorrow, 07:00');
  assert.equal(remindSays(1), 'Remind the one who hasn’t started'); assert.equal(remindSays(4), 'Remind the 4 who haven’t started');
  assert.equal(reminderText('Food', at(15, 23, 59), now), '“Food” is waiting for you. It is due on Friday 15 January. Open it from your class page.');
  assert.match(reminderText('Food', at(11, 9, 0), now), /It was due on Monday 11 January\./); assert.equal(reminderText('Food', null, now), '“Food” is waiting for you. Open it from your class page.');
});
