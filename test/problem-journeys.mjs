// Report a problem: a teacher tells us what happened, from the account menu, from Schwa and from a page that broke, and a
// super admin answers. Journeys of test/smoke.mjs; the server's side is test/problem-reports.mjs.
import assert from 'node:assert/strict';

const rows = (p, start) => p.evaluate((start) => Object.entries(JSON.parse(localStorage.mockfs)).filter(([k]) => k.startsWith(start)).map(([k, v]) => ({ id: k.split('/').pop(), ...v })), start);
const pic = async (p, name) => { if (process.env.PICS) { await p.waitForTimeout(700); await p.screenshot({ path: `${process.env.PICS}/${name}.png` }); } };

async function report(s, BASE) {
  const { p, ctx, demo: d } = s; await p.setViewportSize({ width: 1300, height: 900 });
  await p.addInitScript(() => { window.__tellFaults = true; });
  await p.goto(`${BASE}/class/${d.classId}`); await p.locator('.cw-tabs').waitFor({ timeout: 60000 });
  // Something broke here a moment ago.
  await p.evaluate(() => window.dispatchEvent(new ErrorEvent('error', { error: Object.assign(new TypeError('x is not a function'), { stack: 'TypeError: x\n at x (https://eltsuite.com/assets/ClassPage-Ab12Cd34.js:12:3456)' }) })));
  for (let k = 0; k < 40 && !(await rows(p, 'appErrors/')).length; k++) await p.waitForTimeout(100);
  await p.getByRole('button', { name: 'Account', exact: false }).last().click(); await pic(p, 'b1-account-menu'); await p.getByRole('menuitem', { name: 'Report a problem' }).click();
  const w = p.getByRole('dialog', { name: 'Report a problem' }); await w.getByRole('heading', { name: 'What we send with your report' }).waitFor();
  const said = await w.innerText(), [error] = await rows(p, 'appErrors/');
  assert.match(said, /Don’t write learners’ names, their work or their messages\./); assert.match(said, /Page\s+Classes/); assert.ok(said.includes(error.id.slice(0, 8)), 'the error’s reference is shown');
  assert.ok(!said.includes(d.classId) && !/Demo class/.test(said), 'never the class’s name or address');
  assert.ok(await w.getByRole('button', { name: 'Send report' }).isDisabled());
  await w.getByLabel('What happened?').fill('I pressed Learners and the list stayed empty.'); await pic(p, 'b2-window');
  await w.getByRole('button', { name: 'Send report' }).click(); const done = p.getByRole('dialog', { name: 'Your report is sent' }); await done.waitFor(); await pic(p, 'b3-sent'); await done.getByRole('button', { name: 'Close' }).last().click();
  const [r] = await rows(p, 'problemReports/'); assert.deepEqual([r.place, r.error, r.state], ['class', error.id, 'open']);
  // From Schwa.
  await p.locator('.sw-btn').click(); await pic(p, 'b4-schwa'); await p.getByRole('button', { name: 'Report a problem' }).click(); await w.waitFor(); await p.keyboard.press('Escape'); await w.waitFor({ state: 'detached' });
  // From a lesson that isn't there.
  await p.goto(`${BASE}/class/${d.classId}/lesson/nothing`); await p.getByRole('button', { name: 'Report a problem' }).click({ timeout: 60000 }); await w.waitFor(); await pic(p, 'b5-error-screen'); await p.keyboard.press('Escape');
  // A phone. What was typed isn't lost by a slip.
  await p.setViewportSize({ width: 390, height: 844 }); await p.goto(`${BASE}/class/${d.classId}`); await p.locator('.cw-tabs').waitFor({ timeout: 60000 });
  await p.getByRole('button', { name: 'Account', exact: false }).last().click(); await p.getByRole('menuitem', { name: 'Report a problem' }).click(); await w.getByLabel('What happened?').fill('The sound stopped.'); await pic(p, 'b6-phone');
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await w.getByRole('button', { name: 'Cancel' }).click(); await p.getByRole('button', { name: 'Keep writing' }).click(); assert.equal(await w.getByLabel('What happened?').inputValue(), 'The sound stopped.');
  // Learners tell their teacher: nothing here for them.
  const M = await ctx.newPage(); await M.goto(`${BASE}/dev.html?as=Mia`); await M.waitForFunction(() => window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')));
  await M.evaluate(() => { const fs = JSON.parse(localStorage.mockfs); fs['users/' + sessionStorage.mockuid].avatar = 'fox'; localStorage.mockfs = JSON.stringify(fs); }); await M.goto(`${BASE}/`); await M.getByRole('button', { name: 'Account', exact: false }).last().click({ timeout: 60000 }); await M.getByRole('menuitem', { name: 'Sign out' }).waitFor(); assert.equal(await M.getByRole('menuitem', { name: 'Report a problem' }).count(), 0); await M.close();
  if (s.errors.length) throw Error(s.errors.join('; '));
}

async function answer(s, BASE) {
  const { p } = s; await p.setViewportSize({ width: 1300, height: 900 }); const id = 'c'.repeat(32), now = Date.now();
  await p.evaluate(({ id, now }) => { const fs = JSON.parse(localStorage.mockfs);
    fs['superAdmins/teacher@example.com'] = { name: 'Super', by: 'x', byName: 'The owner', at: 1 };
    fs['appErrors/' + id] = { kind: 'code', name: 'TypeError', words: 'x is not a function', lines: ['ClassPage.js:12:3456'], build: now, places: ['class'], who: ['teacher'], browsers: ['Chrome 142 on Windows'], count: 2, people: 1, first: now - 9e6, last: now - 6e5, state: 'fixed', back: false, fixedAt: 0, fixedBuild: 0, mailedCount: 0, problems: ['p1'] };
    const r = { browser: 'Chrome 142 on Windows', screen: '1440 × 900', build: now - 864e5, state: 'open' };
    fs['problemReports/p1'] = { ...r, text: 'I pressed Learners and the list stayed empty. I tried twice.', place: 'class', error: id, at: now - 6e5, uid: 'x', name: 'Ann Lee', email: 'ann@school.example' };
    fs['problemReports/p2'] = { ...r, text: 'The sound stops after a few seconds on my iPad.', place: 'media', error: '', browser: 'Safari 19 on iPad', screen: '820 × 1180', at: now - 9e7, uid: 'y', name: 'Ben Okoro', email: 'ben@school.example' };
    localStorage.mockfs = JSON.stringify(fs); }, { id, now });
  await p.goto(`${BASE}/admin`); await p.getByText('problems to answer').waitFor({ timeout: 60000 }); await p.goto(`${BASE}/admin?tab=problems`);
  const row = p.locator('.hq-set', { hasText: 'Ann Lee · Classes' }); await row.waitFor(); await pic(p, 'b7-problems');
  const mail = decodeURIComponent(await row.getByRole('link', { name: 'Answer by email' }).getAttribute('href')); assert.match(mail, /^mailto:ann@school\.example\?/); assert.match(mail, /I tried twice/);
  // To the error and back.
  await row.getByRole('button', { name: 'Something stopped working: Classes' }).click(); const fault = p.locator('.hq-set', { hasText: 'A teacher told us about this error.' }); await fault.getByText('ClassPage.js:12:3456').waitFor(); await pic(p, 'b8-error');
  await fault.getByRole('button', { name: 'See the report' }).click(); await row.waitFor();
  await row.getByRole('button', { name: 'Mark as answered' }).click(); await row.waitFor({ state: 'detached' }); assert.equal((await rows(p, 'problemReports/p1'))[0].state, 'answered');
  await p.getByRole('button', { name: /^Answered/ }).or(p.getByRole('tab', { name: /^Answered/ })).or(p.getByRole('radio', { name: /^Answered/ })).first().click(); await row.getByRole('button', { name: 'Move to “Open”' }).click(); await row.waitFor({ state: 'detached' });
  await p.setViewportSize({ width: 390, height: 844 }); await p.goto(`${BASE}/admin?tab=problems`); await row.waitFor(); await pic(p, 'b9-problems-phone'); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  if (s.errors.length) throw Error(s.errors.join('; '));
}

export const problemJourneys = {
  'Report a problem: from the account menu, Schwa and an error screen, and it shows exactly what goes': report,
  'Super Admin: a reported problem leads to its error and back, and is answered': answer,
};
