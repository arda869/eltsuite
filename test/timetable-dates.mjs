import assert from 'node:assert/strict';
import { build } from 'esbuild';
const out = await build({ entryPoints: [new URL('../src/pages/timetable/dates.ts', import.meta.url).pathname], bundle: true, write: false, format: 'esm' });
const { span, step, spanTitle, niceStart, usualMinutes } = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
for (const zone of ['Asia/Hong_Kong', 'America/New_York', 'Europe/London']) {
  process.env.TZ = zone;
  for (const date of ['2026-10-30T12:00:00', '2026-12-31T12:00:00', '2026-03-07T12:00:00', '2026-10-24T12:00:00']) {
    const anchor = +new Date(date);
    const range = span('three-days', anchor);
    assert.equal(range.days.length, 3);
    assert.equal(range.from, range.days[0]);
    for (let i = 0; i < 3; i++) {
      const expected = new Date(anchor);
      expected.setHours(0, 0, 0, 0);
      expected.setDate(expected.getDate() + i);
      assert.equal(range.days[i], +expected, `${zone}: consecutive local dates`);
      assert.equal(new Date(range.days[i]).getHours(), 0);
    }
    assert.equal(span('three-days', step('three-days', anchor, 1)).from, range.to);
    assert.equal(step('three-days', step('three-days', anchor, 1), -1), anchor);
    assert.ok(spanTitle('three-days', anchor, true).length);
  }
}
// A new session is offered a time a class could start: never midnight, in every time zone.
for (const zone of ['Asia/Hong_Kong', 'America/New_York', 'Europe/London']) {
  process.env.TZ = zone;
  const at = (s) => +new Date(s), says = (day, now, starts = []) => { const d = new Date(niceStart(at(day), (x) => usualMinutes(starts, x), at(now))); return `${d.toLocaleDateString('en-CA')} ${d.toTimeString().slice(0, 5)}`; };
  const today = '2026-12-16T00:00'; // a Wednesday
  assert.equal(says(today, '2026-12-16T10:20'), '2026-12-16 11:00', `${zone}: the next whole hour`);
  assert.equal(says(today, '2026-12-16T05:20'), '2026-12-16 08:00', 'not before the day starts');
  assert.equal(says(today, '2026-12-16T19:59'), '2026-12-16 20:00');
  for (const late of ['20:05', '22:30', '23:10']) assert.equal(says(today, `2026-12-16T${late}`), '2026-12-17 09:00', `${zone}: tomorrow when today has none left`);
  assert.equal(says('2026-10-24T00:00', '2026-10-24T23:10'), '2026-10-25 09:00', 'the night the clocks change');
  assert.equal(says('2026-12-20T00:00', '2026-12-16T23:10'), '2026-12-20 09:00', 'another day');
  // The class meets on Tuesdays at 18:30 and Saturdays at 10; it met once at 14.
  const starts = ['2026-12-01T18:30', '2026-12-08T18:30', '2026-12-05T10:00', '2026-12-03T14:00'].map(at);
  assert.equal(says(today, '2026-12-16T10:20', starts), '2026-12-16 18:30', 'its usual time, today');
  assert.equal(says(today, '2026-12-16T23:10', starts), '2026-12-17 14:00', 'tomorrow, as on that weekday');
  assert.equal(says('2026-12-19T00:00', '2026-12-16T23:10', starts), '2026-12-19 10:00', 'as on Saturdays');
  assert.equal(says('2026-12-08T00:00', '2026-12-08T10:20', starts), '2026-12-08 11:00', 'it already has its usual time today');
}
console.log('Three-day calendar date boundaries passed in 3 time zones, including DST and year changes.');
