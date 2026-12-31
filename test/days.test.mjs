// Today, tomorrow, a deadline and a course's last day, for people in seven places, also when their clocks change:
// everyone is shown the same moment, with its time, on their own clock. Each place runs in a process of its own.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { build } from 'esbuild';

const out = await build({ stdin: { contents: "export * from './src/lib/days.ts'; export { dueText } from './src/lib/lessonOpen.ts'; export { cityOf } from './src/lib/tz.ts';", resolveDir: new URL('..', import.meta.url).pathname }, bundle: true, write: false, format: 'cjs', platform: 'node' });
const code = out.outputFiles[0].text;
const there = (TZ, body) => { const r = spawnSync(process.execPath, ['-e', `${code}\nconst at = (s) => new Date(s).getTime(); console.log(JSON.stringify((() => { ${body} })()));`], { env: { ...process.env, TZ }, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout); };

test('a deadline at 23:59 in London is the same moment everywhere, and says its time', () => {
  const due = Date.parse('2027-06-04T22:59:00Z'), days = Date.parse('2027-06-01T12:00:00Z'), hour = due - 3600e3;
  const says = { 'Europe/London': ['Due Fri 4 Jun, 23:59', 'Due today 23:59'], 'America/New_York': ['Due Fri 4 Jun, 18:59', 'Due today 18:59'], 'Europe/Istanbul': ['Due Sat 5 Jun, 01:59', 'Due today 01:59'],
    'Asia/Hong_Kong': ['Due Sat 5 Jun, 06:59', 'Due today 06:59'], 'Asia/Kathmandu': ['Due Sat 5 Jun, 04:44', 'Due today 04:44'], 'Pacific/Auckland': ['Due Sat 5 Jun, 10:59', 'Due today 10:59'], 'Pacific/Honolulu': ['Due Fri 4 Jun, 12:59', 'Due today 12:59'] };
  for (const [zone, want] of Object.entries(says)) assert.deepEqual(there(zone, `return [dueText(${due}, ${days}), dueText(${due}, ${hour})]`), want, zone);
  // Someone's today is already tomorrow for the teacher.
  assert.deepEqual(there('Europe/London', `return dueText(${due}, ${due - 24 * 3600e3})`), 'Due tomorrow 23:59');
});

test('the days beside a clock change are still yesterday and tomorrow', () => {
  for (const [zone, day] of [['Europe/London', '2027-10-31'], ['America/New_York', '2027-11-07'], ['Pacific/Auckland', '2027-04-04'], ['Europe/London', '2027-03-28'], ['America/New_York', '2027-03-14'], ['Pacific/Auckland', '2027-09-26']])
    for (const hour of ['00:30', '23:30']) assert.deepEqual(there(zone, `const now = at('${day}T${hour}'), noon = (n) => { const d = new Date('${day}T12:00'); d.setDate(d.getDate() + n); return d.getTime(); };
      return [-2, -1, 0, 1, 2].map((n) => [dayDiff(now, noon(n)), nearDay(noon(n), now)])`), [[-2, ''], [-1, 'Yesterday'], [0, 'Today'], [1, ''], [2, '']], `${zone} ${day} ${hour}`);
});

test('two nights ago is two days ago, however few the hours', () => {
  for (const [now, then, want] of [['2027-06-10T23:30', '2027-06-09T00:30', 'yesterday'], ['2027-06-10T08:00', '2027-06-08T22:00', '2 days ago'], ['2027-10-31T23:30', '2027-10-30T23:30', 'yesterday']])
    assert.equal(there('Europe/London', `return daysAgo(at('${then}'), at('${now}'))`), want, then);
});

test('a day is the one on this clock, not the one in Greenwich', () => {
  for (const zone of ['Europe/London', 'America/New_York', 'Asia/Hong_Kong', 'Asia/Kathmandu', 'Pacific/Auckland', 'Pacific/Honolulu'])
    assert.deepEqual(there(zone, `return ['2027-06-01T00:10', '2027-06-01T23:50', '2027-12-31T23:59', '2028-01-01T00:00'].map((x) => localDay(at(x)))`), ['2027-06-01', '2027-06-01', '2027-12-31', '2028-01-01'], zone);
});

test('a place has the name people there use, though the browser may give its old one', () => {
  assert.deepEqual(there('UTC', "return ['Asia/Calcutta', 'Asia/Katmandu', 'Asia/Saigon', 'Asia/Hong_Kong', 'UTC'].map(cityOf)"), ['Kolkata', 'Kathmandu', 'Ho Chi Minh City', 'Hong Kong', 'UTC']);
});

test('a lesson is Today or Tomorrow everywhere, on the clock of the person reading, and a day by name after that', () => {
  assert.deepEqual(there('Europe/London', `const now = at('2027-03-27T23:30'); return ['2027-03-26T18:00', '2027-03-27T23:45', '2027-03-28T09:00', '2027-03-29T09:00', '2028-03-29T09:00'].map((d) => dayAndTime(at(d), now))`),
    ['Yesterday, 18:00', 'Today, 23:45', 'Tomorrow, 09:00', 'Mon 29 March, 09:00', 'Wed 29 March 2028, 09:00']);
});

test('how long ago somebody was last here: one is one, and more is more', () => {
  const said = there('Europe/London', `const now = at('2026-12-31T12:00:00Z'), H = 36e5; return [0, 5 / 60, 1, 23.9, 24, 47, 48, 24 * 9].map((h) => agoShort(now - h * H, now));`);
  assert.deepEqual(said, ['1 min ago', '5 min ago', '1 h ago', '23 h ago', '1 day ago', '1 day ago', '2 days ago', '9 days ago']);
});
