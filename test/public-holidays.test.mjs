// Public holidays: what scripts/public-holidays.mjs makes of the package's days, the files it made, and adding them to the
// calendar as days without lessons (src/lib/publicHolidays.ts, src/lib/holidays.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { m, S } from './sessions-store.mjs';
import { daysOf as daysOfHoliday, packed, tidy } from '../scripts/public-holidays.mjs';

const out = await build({ stdin: { contents: "export * from './src/lib/publicHolidays';", resolveDir: new URL('..', import.meta.url).pathname, loader: 'ts' }, bundle: true, write: false, format: 'cjs', platform: 'node', external: ['react'],
  plugins: [{ name: 'fakes', setup(b) { b.onResolve({ filter: /^firebase\/firestore$|\/firebase$|\/ask$/ }, (a) => ({ path: a.path, namespace: 'fake' })); b.onLoad({ filter: /.*/, namespace: 'fake' }, () => ({ contents: 'export const db = {}, doc = () => {}, onSnapshot = () => {}, updateDoc = () => {}, tell = () => {};' })); } }] });
const lib = { exports: {} }; new Function('module', 'exports', 'require', out.outputFiles[0].text)(lib, lib.exports, createRequire(import.meta.url));
const { between, daysOf, guessCountry, namesByDay, yearLater } = lib.exports;
const folder = new URL('../public/holidays/', import.meta.url), file = (name) => JSON.parse(readFileSync(new URL(`${name}.json`, folder), 'utf8'));
const index = file('index'), of = (c, region, year = '2027') => daysOf(file(c), region).filter((d) => d.from.startsWith(year)).map((d) => `${d.from}${d.to === d.from ? '' : ` to ${d.to}`} ${d.name}`);
const has = (list, ...lines) => lines.forEach((l) => assert.ok(list.includes(l), `${l} isn’t in\n${list.join('\n')}`));

// ------------------------------------------------ the script
const event = (date, start, end, more) => ({ date, start: new Date(start), end: new Date(end), ...more });
test('a holiday has the days of its own country, east and west of Greenwich', () => {
  assert.deepEqual(daysOfHoliday(event('2027-08-30 00:00:00', '2027-08-29T21:00:00Z', '2027-08-30T21:00:00Z'), 'Europe/Istanbul'), { from: '2027-08-30', to: '2027-08-30' });
  assert.deepEqual(daysOfHoliday(event('2027-07-05 00:00:00', '2027-07-05T10:00:00Z', '2027-07-06T10:00:00Z'), 'Pacific/Honolulu'), { from: '2027-07-05', to: '2027-07-05' });
  assert.deepEqual(daysOfHoliday(event('2027-01-02 00:00:00', '2027-01-01T21:00:00Z', '2027-01-06T21:00:00Z'), 'Europe/Moscow'), { from: '2027-01-02', to: '2027-01-06' }, 'several days: the end is the moment after the last');
  assert.deepEqual(daysOfHoliday(event('2027-03-28 00:00:00', '2027-03-27T23:00:00Z', '2027-03-28T22:00:00Z'), 'Europe/Berlin'), { from: '2027-03-28', to: '2027-03-28' }, 'the day when the clocks change has 23 hours');
});
test('a feast that starts at sunset has the day after as its first, and half days are left out', () => {
  assert.deepEqual(daysOfHoliday(event('2027-03-09 00:00:00 -0600', '2027-03-08T15:00:00Z', '2027-03-11T21:00:00Z'), 'Europe/Istanbul'), { from: '2027-03-09', to: '2027-03-11' });
  assert.deepEqual(daysOfHoliday(event('2027-06-06 00:00:00 -0600', '2027-06-05T14:00:00Z', '2027-06-06T14:00:00Z'), 'Asia/Dubai'), { from: '2027-06-06', to: '2027-06-06' });
  assert.equal(daysOfHoliday(event('2027-10-28 13:00:00', '2027-10-28T10:00:00Z', '2027-10-28T21:00:00Z'), 'Europe/Istanbul'), null);
});
test('two on one day are one line, days in a row are one holiday, and no day is there twice', () => {
  const d = (name, from, to = from, moon = false) => ({ name, from, to, moon }), lines = (l) => tidy(l).map((h) => `${h.name} ${h.from} ${h.to}`);
  assert.deepEqual(lines([d('Ascension Day', '2028-05-25'), d('Africa Day', '2028-05-25')]), ['Ascension Day and Africa Day 2028-05-25 2028-05-25']);
  assert.deepEqual(lines([d('Madrid Day (substitute day)', '2027-05-03'), d('Madrid Day', '2027-05-03')]), ['Madrid Day 2027-05-03 2027-05-03']);
  assert.deepEqual(lines([d('Nowruz', '2027-03-21'), d('Nowruz', '2027-03-22'), d('Nowruz', '2027-03-23'), d('Nowruz', '2028-03-21')]), ['Nowruz 2027-03-21 2027-03-23', 'Nowruz 2028-03-21 2028-03-21']);
  assert.equal(tidy([d('Islamic New Year', '2027-06-06', '2027-06-06', true), d('Flag Day', '2027-06-06')])[0].moon, false, 'the day is off whatever the moon does');
});
test('a region’s own days are marked in the country’s file, and read back', () => {
  const d = (name, from, moon = false) => ({ name, from, to: from, moon }), rows = packed({ '-': [d('New Year', '2027-01-01')], A: [d('New Year', '2027-01-01'), d('A Day', '2027-02-01')] });
  assert.deepEqual(rows, [{ n: 'New Year', d: ['2027-01-01'] }, { n: 'A Day', r: ['A'], d: ['2027-02-01'] }]);
  assert.equal(daysOf(rows).length, 1); assert.equal(daysOf(rows, 'A').length, 2);
});

// ------------------------------------------------ the files
test('the files are small, and each has six years of days that a day without lessons can have', () => {
  const names = readdirSync(folder).filter((f) => f.endsWith('.json') && f !== 'index.json');
  assert.deepEqual(names.map((f) => f.slice(0, -5)).sort(), Object.keys(index.countries).sort()); assert.ok(names.length > 200);
  assert.ok(names.reduce((n, f) => n + statSync(new URL(f, folder)).size, 0) < 450 * 1024, 'the files have grown'); assert.equal(index.to - index.from, 5);
  for (const c of Object.keys(index.countries)) for (const region of ['', ...Object.keys(index.countries[c].r ?? {})]) {
    const days = daysOf(file(c), region), seen = new Set(); assert.ok(days.length, c);
    for (const d of days) {
      assert.match(d.from, /^20\d\d-\d\d-\d\d$/); assert.ok(d.to >= d.from && d.from >= `${index.from}-01-01` && d.from <= `${index.to}-12-31`, `${c} ${d.name}`);
      assert.ok(d.name.length <= 80 && !/['`]/.test(d.name), `${c} ${d.name}`); const key = `${d.from} ${d.to}`; assert.ok(!seen.has(key), `${c} ${region}: ${key} twice`); seen.add(key);
    }
    for (let y = index.from; y <= index.to; y++) assert.ok(days.some((d) => d.from.startsWith(y)), `${c} has nothing in ${y}`);
  }
});
test('Turkey, the parts of the United Kingdom, Hong Kong and the Emirates have the days their governments say', () => {
  assert.deepEqual(of('TR'), ['2027-01-01 New Year’s Day', '2027-03-09 to 2027-03-11 End of Ramadan (Eid al-Fitr)', '2027-04-23 National Sovereignty and Children’s Day', '2027-05-01 Labour and Solidarity Day', '2027-05-16 to 2027-05-19 Feast of the Sacrifice (Eid al-Adha)', '2027-05-19 Commemoration of Atatürk, Youth and Sports Day', '2027-07-15 Democracy and National Unity Day', '2027-08-30 Victory Day', '2027-10-29 Republic Day']);
  has(of('GB', 'ENG'), '2027-03-29 Easter Monday', '2027-08-30 Summer bank holiday', '2027-12-27 Christmas Day (substitute day)', '2027-12-28 Boxing Day (substitute day)');
  const scotland = of('GB', 'SCT'); has(scotland, '2027-01-04 January 2nd (substitute day)', '2027-08-02 Summer bank holiday', '2027-11-30 St Andrew’s Day'); assert.ok(!scotland.some((l) => /Easter Monday/.test(l)));
  has(of('HK'), '2027-02-06 Lunar New Year’s Day', '2027-02-09 The fourth day of Lunar New Year', '2027-10-08 Chung Yeung Festival');
  has(of('AE'), '2027-12-02 to 2027-12-03 National Day'); assert.ok(!of('AE').some((l) => /Ramadan$|Laylat/.test(l)));
  assert.deepEqual(daysOf(file('TR')).filter((d) => d.moves && d.from.startsWith('2027')).map((d) => d.from), ['2027-03-09', '2027-05-16']);
});

// ------------------------------------------------ the teacher's list
test('the country is guessed by the time zone, and by the language when the zone doesn’t say', () => {
  const all = index.countries;
  assert.equal(guessCountry(all, 'Europe/Istanbul', ['en-GB', 'en-US']), 'TR'); assert.equal(guessCountry(all, 'Europe/London', ['en-US']), 'GB'); assert.equal(guessCountry(all, 'Asia/Kolkata', []), 'IN'); assert.equal(guessCountry(all, 'Asia/Calcutta', []), 'IN');
  assert.equal(guessCountry(all, 'Asia/Hong_Kong', ['zh']), 'HK'); assert.equal(guessCountry(all, 'America/New_York', ['en-GB']), 'US');
  assert.equal(guessCountry(all, 'UTC', ['en', 'fr-FR']), 'FR'); assert.equal(guessCountry(all, 'UTC', ['en']), ''); assert.equal(guessCountry(all, 'Asia/Qatar', ['ar']), '', 'a country without a file isn’t taken for another');
});
test('twelve months, with what has begun already, and a name for every day', () => {
  assert.equal(yearLater('2027-03-10'), '2028-03-10'); assert.equal(yearLater('2028-02-29'), '2029-02-28');
  const list = between(daysOf(file('TR')), '2027-03-10', '2028-03-10'); assert.equal(list[0].from, '2027-03-09'); assert.equal(list.at(-1).from, '2028-02-26'); assert.equal(list.length, 10);
  const names = namesByDay(daysOf(file('TR'))); assert.equal(names.get('2027-03-11'), 'End of Ramadan (Eid al-Fitr)'); assert.equal(names.get('2027-03-12'), undefined);
  assert.equal(names.get('2027-05-19'), 'Feast of the Sacrifice (Eid al-Adha), Commemoration of Atatürk, Youth and Sports Day');
});

const at = (s) => +new Date(s);
const ses = (o) => ({ owner: 'u', ownerName: 'U', kind: 'class', title: 'B1', classId: 'c', itemId: null, mins: 60, tz: 'Europe/London', weeks: 1, skip: [], online: true, live: null, repeat: { freq: 'week', every: 1, days: [3], end: 'count', count: 6 }, ...o });
const saved = () => Object.entries(S).filter(([k]) => k.startsWith('sessions/')).map(([k, v]) => ({ ...structuredClone(v), id: k.slice(9) }));
const store = (sessions, lessons = {}) => { for (const k of Object.keys(S)) delete S[k]; for (const [id, s] of Object.entries(sessions)) S[`sessions/${id}`] = structuredClone(s); for (const [id, when] of Object.entries(lessons)) S[`classes/c/items/${id}`] = { type: 'lesson', title: id, order: 0, schedule: when ? { at: at(when) } : null }; return structuredClone(S); };
const on = async (when, run) => { const then = Date.now; Date.now = () => at(when); try { return await run(); } finally { Date.now = then; } };
const day = (name, from, to = from) => ({ name, from, to, classes: 'all' });

test('several are added in one write: each cancels its own, a lesson on two counts once, and one Undo puts it all back', () => on('2027-05-01T09:00', async () => {
  // Wednesdays from 5 May, a meeting, and one lesson on its own on a Monday.
  const before = store({ w: ses({ start: at('2027-05-05T18:00') }), m: ses({ kind: 'meeting', classId: null, start: at('2027-05-19T12:00'), repeat: null }), one: ses({ start: at('2027-05-17T10:00'), repeat: null, itemId: 'solo' }) }, { kept: '2027-05-19T18:00', solo: '2027-05-17T10:00' });
  const list = [day('Feast', '2027-05-16', '2027-05-19'), day('Atatürk', '2027-05-19'), day('Other', '2027-05-26')];
  const each = m.coveredByEach(list, saved()); assert.deepEqual(each.map((x) => m.countOf(x.times)), [2, 0, 1]);
  const { undo, times } = await m.addHolidays('u', list, saved()); assert.equal(m.countOf(times), 3);
  const held = Object.entries(S).filter(([k]) => k.startsWith('users/u/holidays/')); assert.deepEqual(held.map(([, h]) => [h.name, h.from, h.to, h.classes]), [['Feast', '2027-05-16', '2027-05-19', 'all'], ['Atatürk', '2027-05-19', '2027-05-19', 'all'], ['Other', '2027-05-26', '2027-05-26', 'all']]);
  const w = saved().find((s) => s.id === 'w'); assert.deepEqual(w.skip, [2, 3]); assert.deepEqual(w.off.map((o) => [o.name, o.weeks]), [['Feast', [2]], ['Other', [3]]]); assert.deepEqual(w.off[0].items, { 2: { id: 'kept' } });
  assert.equal(S['classes/c/items/kept'].schedule, null); assert.equal(S['classes/c/items/solo'].schedule, null); assert.deepEqual(S['sessions/m'], before['sessions/m'], 'a meeting stays');
  // Taken out again, each on its own: a lesson that the other one covers stays cancelled.
  const holiday = (name) => { const [k, h] = Object.entries(S).find(([k, h]) => k.startsWith('users/u/holidays/') && h.name === name); return { ...h, id: k.split('/').pop() }; };
  const both = held.map(([k, h]) => ({ ...h, id: k.split('/').pop() })), back = await m.removeHoliday('u', holiday('Feast'), saved(), both);
  assert.equal(saved().find((s) => s.id === 'w').off.find((o) => o.weeks.includes(2)).name, 'Atatürk'); await back.undo();
  await undo(); assert.deepEqual(S, before);
}));
test('nothing is saved when the write fails', () => on('2027-05-01T09:00', async () => {
  const before = store({ w: ses({ start: at('2027-05-05T18:00') }) }); globalThis.__refuse = () => true;
  await assert.rejects(m.addHolidays('u', [day('Feast', '2027-05-19')], saved())); globalThis.__refuse = undefined; assert.deepEqual(S, before);
}));
