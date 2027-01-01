// “Who was there?” for a lesson that wasn't taught live: from its card in the calendar and from Attendance, on a computer and on
// a phone. Journeys of test/smoke.mjs; the numbers are in test/register.test.mjs, who may read it in test/register-rules.mjs.
// SMOKE_SHOT=<folder/> keeps pictures.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { world } from './next-lesson-journeys.mjs';

const under = (p, col) => p.evaluate((col) => Object.entries(JSON.parse(localStorage.mockfs)).filter(([k]) => k.includes(`/${col}/`)).map(([k, v]) => ({ id: k.split('/').pop(), ...v })), col);
const until = async (p, what, f, ms = 15000) => { let last; for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(100)) { last = await f().catch((e) => String(e)); if (last === true) return; } assert.fail(`${what}: ${JSON.stringify(last)}`); };
/** B1 Evening had a lesson on paper on Wednesday 10 March; it is the day after. Its learners have been there since February, but one, who came today. */
const yesterday = async (s) => {
  const d = await world(s, `
    for (const k of Object.keys(fs)) if (k.startsWith(C + '/') && k.split('/')[2] === 'attendance') delete fs[k];
    Object.assign(fs['sessions/w'], { online: false, place: 'Room 4' });
    Object.assign(fs[C + '/items/old'], { mode: 'printouts' });
    Object.entries(fs).filter(([k]) => k.startsWith(C + '/learners/')).forEach(([, v]) => { v.createdAt = { __ts: +new Date('2027-02-01T09:00:00') }; });`);
  await s.ctx.clock.setSystemTime(new Date('2027-03-11T09:00:00'));
  const people = (await under(s.p, 'learners')).filter((l) => l.authUid && !l.id.startsWith('preview'));
  return { ...d, people };
};
/** As sharp as a real screen, and the page keeps its size while the picture is taken: a window on a phone stays open. */
const pic = async (p, name) => {
  if (!process.env.SMOKE_SHOT) return;
  const { width, height } = p.viewportSize(), cdp = await p.context().newCDPSession(p), sharp = (deviceScaleFactor) => cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor, mobile: false });
  await sharp(width < 500 ? 3 : 2); await p.waitForTimeout(600); const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(`${process.env.SMOKE_SHOT}${name}.png`, Buffer.from(data, 'base64')); await sharp(1);
};
const nameOf = async (chip) => (await chip.innerText()).trim().split('\n').pop();
const win = (p) => p.getByRole('dialog', { name: 'Who was there?' });

async function calendar(s, BASE, axe, phone) {
  const { p } = s, d = await yesterday(s), at = phone ? 'phone' : 'computer', w = win(p), card = p.locator('.ttb-card'), n = d.people.length, names = w.locator('.an-people button');
  await p.setViewportSize(phone ? { width: 390, height: 844 } : { width: 1440, height: 900 });
  const open = async () => { await p.goto(`${BASE}/timetable?day=2027-03-10`); await p.locator('.ttb-ev, .ttb-srow').first().click(); await card.waitFor(); };
  await open(); const line = card.locator('li', { hasText: 'Who was there?' }); await line.waitFor(); await line.getByRole('button', { name: 'Tick who was there' }).click(); await w.waitFor();
  assert.equal(await names.count(), n); assert.equal(await w.locator('.an-people [aria-pressed=true]').count(), n, 'everybody starts ticked');
  await w.getByRole('button', { name: 'Everyone was there', exact: true }).waitFor(); await w.getByText('Only the class’s teachers see this line.').waitFor();
  const size = () => w.evaluate((e) => [e.offsetWidth, e.offsetHeight]), was = await size();
  // Looking, and closing it again, records nothing.
  await w.getByRole('button', { name: 'Cancel', exact: true }).click(); await w.waitFor({ state: 'detached' }); assert.deepEqual([await under(p, 'attendance'), await under(p, 'registers')], [[], []]);
  await line.getByRole('button', { name: 'Tick who was there' }).click(); const away = await nameOf(names.first());
  await names.first().click(); assert.equal(await names.first().getAttribute('aria-pressed'), 'false'); await w.getByRole('button', { name: 'Save', exact: true }).waitFor(); await w.getByText(`${n - 1} of ${n} learners were there.`).waitFor();
  await w.getByLabel(/What we did/).fill('Unit 4, pages 32 and 33'); assert.deepEqual(await size(), was, 'the window keeps its size');
  assert.ok(await w.evaluate((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + 1 && r.left >= 0 && r.right <= innerWidth + 1; }), 'the window is on the screen');
  await axe(p, `Who was there, ${at}`); await pic(p, `who-was-there-${at}`);
  await w.getByRole('button', { name: 'Save', exact: true }).click(); await w.waitFor({ state: 'detached' });
  await card.getByText(`${n - 1} of ${n} learners were there`, { exact: true }).waitFor(); await card.getByText('Unit 4, pages 32 and 33').waitFor();
  let came = await under(p, 'attendance'); assert.ok(d.people.some((l) => l.displayName === away), away); assert.equal(came.length, n - 1); assert.ok(!came.some((a) => a.name === away)); assert.ok(came.every((a) => a.itemId === 'old' && a.minutes === 0 && a.corrected > 0 && a.day === '2027-03-10' && !('did' in a)));
  assert.deepEqual((await under(p, 'registers')).map((r) => [r.did, r.key]), [['Unit 4, pages 32 and 33', 'old']]);
  await pic(p, `calendar-after-${at}`);
  // Undo takes all of it back; changed and cleared later.
  await p.getByRole('button', { name: 'Undo', exact: true }).click(); await until(p, 'Undo left something', async () => !(await under(p, 'attendance')).length && !(await under(p, 'registers')).length);
  await open(); await line.waitFor();
  await line.getByRole('button', { name: 'Tick who was there' }).click(); await w.getByRole('button', { name: 'Everyone was there', exact: true }).click(); await card.getByText(`All ${n} learners were there`, { exact: true }).waitFor();
  await card.getByRole('button', { name: 'Change who was there' }).click(); await names.first().click(); await w.getByRole('button', { name: 'Save', exact: true }).click(); await card.getByText(`${n - 1} of ${n} learners were there`, { exact: true }).waitFor();
  came = await under(p, 'attendance'); assert.equal(came.length, n - 1);
  await card.getByRole('button', { name: 'Change who was there' }).click(); await w.getByRole('button', { name: 'Clear the attendance' }).click(); await line.waitFor(); await until(p, 'not cleared', async () => !(await under(p, 'attendance')).length);
  await p.getByRole('button', { name: 'Undo', exact: true }).click(); await until(p, 'not put back', async () => (await under(p, 'attendance')).length === n - 1 && (await under(p, 'registers')).length === 1); await open(); await card.getByText(`${n - 1} of ${n} learners were there`, { exact: true }).waitFor();
  // Nothing of it on one still to come, or one taught live.
  await p.goto(`${BASE}/timetable?day=2027-03-17`); await p.locator('.ttb-ev, .ttb-srow').first().click(); await card.waitFor(); await p.waitForTimeout(500); assert.equal(await card.getByText('Who was there?').count(), 0, 'a lesson to come');
  await p.evaluate((C) => { const fs = JSON.parse(localStorage.mockfs); for (const k of Object.keys(fs)) { if (k.startsWith(C + '/registers/')) delete fs[k]; if (k.startsWith(C + '/attendance/')) { fs[k].minutes = 40; delete fs[k].corrected; } } localStorage.mockfs = JSON.stringify(fs); }, d.C);
  await open(); await p.waitForTimeout(600); assert.equal(await card.getByRole('button', { name: /who was there/ }).count(), 0, 'taught live');
}

async function reports(s, BASE, axe, phone) {
  const { p } = s, d = await yesterday(s), at = phone ? 'phone' : 'computer', w = win(p), n = d.people.length, names = w.locator('.an-people button'), past = p.locator('.wwt-past');
  await p.setViewportSize(phone ? { width: 390, height: 844 } : { width: 1440, height: 900 });
  const open = async () => { await p.goto(`${BASE}/class/${d.classId}?tab=reports`); await p.getByRole('tab', { name: 'Attendance', exact: true }).or(p.getByRole('button', { name: 'Attendance', exact: true })).first().click(); };
  await open(); await past.waitFor(); await past.getByRole('button', { name: /^Tick who was there: .*Yesterday/ }).click(); await w.waitFor();
  const away = await nameOf(names.last()); await names.last().click(); await w.getByLabel(/What we did/).fill('Unit 4, pages 32 and 33'); await w.getByRole('button', { name: 'Save', exact: true }).click();
  await past.waitFor({ state: 'detached' });
  if (phone) { const row = p.locator('.pc-list').getByText(/Old photographs/).first(); await row.waitFor(); await pic(p, `attendance-after-${at}`); await axe(p, 'Attendance, phone'); return; }
  const table = p.locator('.rp-table').first(), head = table.getByRole('button', { name: /Old photographs/ }); await head.getByText('Yesterday').waitFor();
  assert.equal(await table.locator('tbody tr', { hasText: away }).locator('.rp-absent').count(), 1); assert.equal(await table.locator('.rp-absent').count(), 1, 'one learner was away');
  await axe(p, 'Attendance, computer'); await pic(p, `attendance-after-${at}`);
  // The name of the lesson opens it again, as it was.
  await head.click(); await w.waitFor(); assert.equal(await names.last().getAttribute('aria-pressed'), 'false'); assert.equal(await w.getByLabel(/What we did/).inputValue(), 'Unit 4, pages 32 and 33'); await w.getByRole('button', { name: 'Cancel', exact: true }).click();
  // A learner doesn't see the line anywhere on the pages of their class.
  const l = await s.ctx.newPage(); await l.goto(`${BASE}/dev.html?as=Mia`); await l.waitForFunction(() => window.__mockDone && sessionStorage.getItem('mockuid') !== 'teacher1');
  await l.goto(`${BASE}/`); await l.waitForTimeout(1500); assert.ok(!(await l.locator('body').innerText()).includes('pages 32 and 33')); await l.close();
}

export const whoWasThereJourneys = {
  'Who was there, on a computer: ticked from the calendar, changed, cleared and taken back': (s, BASE, axe) => calendar(s, BASE, axe, false),
  'Who was there, on a phone: ticked from the calendar, changed, cleared and taken back': (s, BASE, axe) => calendar(s, BASE, axe, true),
  'Who was there, in Attendance on a computer: a lesson without a record is ticked, and counts like any other': (s, BASE, axe) => reports(s, BASE, axe, false),
  'Who was there, in Attendance on a phone: a lesson without a record is ticked, and counts like any other': (s, BASE, axe) => reports(s, BASE, axe, true),
};
