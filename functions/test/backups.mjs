// The daily backups job, against a stand-in for Google.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, unlinkSync } from 'node:fs';
// The job runs from the functions folder, where its packages are (.github/workflows/backups.yml).
const at = new URL('../backups-test.mjs', import.meta.url);
writeFileSync(at, readFileSync(new URL('../../scripts/backups.mjs', import.meta.url), 'utf8').replace("'../functions/errors/keep.js'", "'./errors/keep.js'"));
const { asker, firestoreBackups, realtimeBackups, KEEP } = await import(at).finally(() => unlinkSync(at));
const now = Date.parse('2027-01-10T06:00:00Z'), day = (n) => new Date(now - n * 86400e3).toISOString();
const google = ({ schedules = [], backups = [], buckets = [], objects = [] }) => {
  const asked = [];
  return { asked, ask: async (url, body) => {
    asked.push([body ? 'POST' : 'GET', url]);
    if (url.endsWith('/backupSchedules')) { if (body) { schedules.push({ ...body, createTime: day(0) }); return body; } return { backupSchedules: schedules }; }
    if (url.includes('/locations/')) return { backups };
    if (url.includes('/o?')) return { items: objects };
    if (url.includes('/storage/v1/b?')) return { items: buckets.map((name) => ({ name })) };
    return { locationId: 'nam5' };
  } };
};
const daily = (created) => ({ dailyRecurrence: {}, retention: `${KEEP * 86400}s`, createTime: created });
test('Firestore: turned on once, kept fourteen days, and left alone after that', async () => {
  const g = google({ schedules: [{ weeklyRecurrence: { day: 'SUNDAY' } }] }), first = await firestoreBackups(g.ask, now);
  assert.deepEqual([first.made, first.days, first.ok, first.where], [true, 14, true, 'nam5']);
  const again = await firestoreBackups(g.ask, now); assert.equal(again.made, false);
  assert.equal(g.asked.filter(([m]) => m === 'POST').length, 1);
});
test('Firestore: a copy that is late is noticed', async () => {
  const look = (backups) => firestoreBackups(google({ schedules: [daily(day(30))], backups }).ask, now);
  assert.equal((await look([{ state: 'READY', snapshotTime: day(1) }, { state: 'READY', snapshotTime: day(9) }])).ok, true);
  assert.equal((await look([{ state: 'READY', snapshotTime: day(3) }, { state: 'CREATING', snapshotTime: day(0) }])).ok, false);
  assert.equal((await look([])).ok, false);
});
test('Realtime Database: off, on, and late', async () => {
  assert.deepEqual(await realtimeBackups(google({ buckets: ['pictures'] }).ask, now), { on: false, copies: 0, newest: 0, ok: false });
  const look = (n) => realtimeBackups(google({ buckets: ['x-backups'], objects: [{ name: 'a_data.json.gz', timeCreated: day(n) }, { name: 'a_rules.json', timeCreated: day(0) }] }).ask, now);
  assert.equal((await look(1)).ok, true); assert.equal((await look(3)).ok, false);
});
test('what Google refuses is said', async () => {
  await assert.rejects(asker('t', async () => ({ ok: false, status: 403, json: async () => ({ error: { message: 'no' } }) }))('https://x.example'), (e) => e.status === 403 && e.message === 'no');
});
test('the job never deletes, restores or writes data', () => {
  assert.ok(!/DELETE|:restore|:import|PATCH|\.delete\(/.test(readFileSync(new URL('../../scripts/backups.mjs', import.meta.url), 'utf8')));
});
