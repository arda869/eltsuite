// What goes wrong in a lesson, and what the screen says then: no connection, a page that doesn't start, a lesson that is
// gone, a learner who can't get in, a link for somebody else. Journeys of test/smoke.mjs.
import assert from 'node:assert/strict';

const edit = (p, how, arg) => p.evaluate(([how, arg]) => { const fs = JSON.parse(localStorage.mockfs); new Function('fs', 'arg', how)(fs, arg); localStorage.mockfs = JSON.stringify(fs); }, [how, arg]);
const asLearner = async (ctx, BASE, name) => {
  const p = await ctx.newPage(); await p.goto(`${BASE}/dev.html?as=${name}`);
  await p.waitForFunction(() => window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid'))); return p;
};
const teach = async (s, BASE) => { const { p, demo: d } = s; await p.setViewportSize({ width: 1440, height: 900 }); await p.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?teach=1`); await p.getByRole('button', { name: 'End the lesson' }).first().waitFor({ timeout: 60000 }); };
const calm = (s) => { if (s.errors.length) throw Error(s.errors.join('; ')); };

async function offlineLive(s, BASE) {
  const { p: T, ctx, demo: d } = s;
  await teach(s, BASE);
  const M = await asLearner(ctx, BASE, 'Mia'); await M.goto(`${BASE}/learn/${d.itemId}`); await M.locator('.task-frame').first().waitFor({ timeout: 60000 });
  await T.locator('.live-chip', { hasText: 'Live' }).waitFor(); await M.locator('.live-line', { hasText: 'Live' }).waitFor();
  await ctx.setOffline(true);
  try {
    await T.locator('.conn-banner', { hasText: 'You’re offline, so your class can’t see what you change now. Check your connection. The lesson goes on when you’re back online.' }).waitFor();
    await M.locator('.conn-banner', { hasText: 'No internet. You can’t see what your teacher does now. Check your internet. Your answers are saved on this device.' }).waitFor();
    assert.match(await T.locator('.live-chip').innerText(), /^No connection/); assert.equal(await T.locator('.live-chip .live-dot').count(), 0);
    assert.equal((await M.locator('.live-line').innerText()).trim(), 'No internet');
  } finally { await ctx.setOffline(false); }
  await T.locator('.conn-banner').waitFor({ state: 'detached' }); await M.locator('.conn-banner').waitFor({ state: 'detached' });
  await T.locator('.live-chip', { hasText: 'Live' }).waitFor(); await M.locator('.live-line', { hasText: 'Live' }).waitFor();
  // Where no work is kept, nothing says it is.
  await M.goto(`${BASE}/contact`); await M.locator('h1').first().waitFor();
  await ctx.setOffline(true);
  try { await M.locator('.conn-banner', { hasText: 'You’re offline. Check your connection.' }).waitFor(); } finally { await ctx.setOffline(false); }
  s.errors.length = 0; // what couldn't be fetched is what this is about
}

async function neverStarted(s, BASE) {
  const ctx = await s.p.context().browser().newContext({ viewport: { width: 390, height: 844 } });
  try {
    for (const app of [false, true]) {
      const p = await ctx.newPage(); await p.clock.install();
      if (app) await p.addInitScript(() => { window.Capacitor = { isNativePlatform: () => true }; });
      await p.route(/\/src\/main\.tsx|fonts\.g/, (r) => r.abort());
      await p.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
      const boot = p.locator('#root > .boot');
      await p.clock.runFor(9000); assert.equal((await boot.innerText()).trim(), '', 'a slow start says nothing yet');
      await p.clock.runFor(1500); const words = await boot.innerText();
      assert.match(words, /ELT Suite hasn’t opened yet\. Check your internet connection/); assert.match(words, /arda@eltsuite\.com/);
      assert.equal(/browser|reload/.test(words), !app); assert.equal(/App Store/.test(words), app);
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await p.close();
    }
    // One that started never shows it.
    const p = await ctx.newPage(); await p.goto(`${BASE}/contact`); await p.locator('h1').first().waitFor({ timeout: 60000 }); await p.waitForTimeout(10500); assert.equal(await p.locator('.boot').count(), 0);
  } finally { await ctx.close(); }
  calm(s);
}

async function liveStays(s, BASE) {
  const { p: T, ctx, demo: d } = s, path = `classes/${d.classId}/items/${d.itemId}`;
  await teach(s, BASE);
  const L = await ctx.newPage(); await L.setViewportSize({ width: 1300, height: 900 }); await L.goto(`${BASE}/dev.html?as=teacher`); await L.waitForFunction(() => window.__mockDone); await L.goto(`${BASE}/class/${d.classId}`);
  const remove = async () => { const row = L.locator('#item-' + d.itemId); await row.waitFor({ timeout: 60000 }); await row.getByRole('button', { name: /^More/ }).first().click(); await L.getByRole('menuitem', { name: 'Delete', exact: true }).click(); };
  await remove();
  const told = L.getByRole('dialog').or(L.getByRole('alertdialog')).filter({ hasText: 'is being taught now' }); await told.waitFor();
  assert.match(await told.innerText(), /press End the lesson/); assert.equal(await told.getByRole('button', { name: 'Delete lesson' }).count(), 0);
  await told.getByRole('button', { name: 'Got it' }).click();
  assert.ok(await T.evaluate((k) => !!JSON.parse(localStorage.mockfs)[k], path));
  // Gone all the same (another way, an older page): the teacher's page says so, and never Live.
  await edit(T, "for (const k of Object.keys(fs)) if (k.startsWith(arg)) delete fs[k];", path);
  await T.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}`);
  await T.getByRole('heading', { name: 'We couldn’t find this lesson' }).waitFor({ timeout: 60000 });
  assert.equal(await T.locator('.live-chip').count() + await T.getByRole('button', { name: 'End the lesson' }).count(), 0);
  await T.getByRole('link', { name: 'Back to the class', exact: true }).last().click(); await T.waitForURL(`${BASE}/class/${d.classId}`);
  // Once the lesson is over, the question is the usual one.
  await edit(T, "fs[arg.path] = { type: 'lesson', title: 'Second', order: 0, hidden: false, locked: false, topicId: null }; fs[arg.live] = { ...fs[arg.live], teaching: false };", { path, live: `classes/${d.classId}/live/state` });
  await L.reload(); await remove(); await L.getByRole('button', { name: 'Delete lesson' }).waitFor();
  calm(s);
}

async function helpJoin(s, BASE) {
  const { p: T, ctx, demo: d } = s, pin = d.pins?.find?.((x) => /Ana/.test(x.name))?.pin ?? await T.evaluate((c) => { const fs = JSON.parse(localStorage.mockfs); const id = Object.keys(fs).find((k) => k.startsWith(`classes/${c}/learners/`) && fs[k].displayName === 'Ana Silva').split('/').at(-1); return fs[`classes/${c}/secrets/${id}`].pin; }, d.classId);
  await teach(s, BASE);
  const M = await asLearner(ctx, BASE, 'Mia'); await M.goto(`${BASE}/learn/${d.itemId}`); await M.locator('.task-frame').first().waitFor({ timeout: 60000 });
  const pane = T.locator('.live-panel'); await pane.getByRole('tab', { name: /^People/ }).click();
  await pane.locator('.person:not(.away)', { hasText: 'Mia' }).waitFor(); assert.equal(await pane.getByRole('button', { name: 'Help them join: Mia Chan' }).count(), 0, 'Mia is here');
  await pane.getByRole('button', { name: 'Help them join: Ana Silva' }).click();
  const how = pane.getByRole('group', { name: 'How Ana Silva joins' }); await how.getByRole('button', { name: 'Show Ana’s PIN' }).waitFor();
  assert.ok(!(await how.innerText()).includes(pin), 'the PIN shows before it is asked for'); assert.match(await how.innerText(), /Name to choose\s+Ana Silva/);
  await how.getByRole('button', { name: 'Show Ana’s PIN' }).click(); await how.getByText(pin, { exact: true }).waitFor();
  assert.equal(await M.getByText(/Help them join/).count() + await M.getByText(pin, { exact: true }).count(), 0, 'a learner sees it');
  if (process.env.SMOKE_SHOT) await T.screenshot({ path: process.env.SMOKE_SHOT });
  // A colleague who only looks has no PINs to give (firestore.rules), so there is no button either.
  await edit(T, "const c = fs[arg]; fs[arg] = { ...c, teacherId: 'someone-else', teacherIds: ['teacher1'], coTeachers: { teacher1: { role: 'viewer', email: '', name: 'Arda' } } };", `classes/${d.classId}`);
  await T.reload(); await T.locator('.task-frame').first().waitFor({ timeout: 60000 }); await T.waitForTimeout(1000); assert.equal(await T.getByRole('button', { name: /^Help them join/ }).count(), 0);
  calm(s);
}

async function forTeachers(s, BASE) {
  const M = await asLearner(s.ctx, BASE, 'Mia');
  await M.goto(`${BASE}/s/any-link`); await M.getByRole('heading', { name: 'You can’t open this' }).waitFor({ timeout: 60000 }); await M.getByText('This link may be for teachers, or your teacher has stopped sharing it. Ask your teacher to share it with you.').waitFor();
  assert.equal(await M.getByRole('button', { name: 'Sign in' }).count(), 0);
  await M.getByRole('link', { name: 'Go to my class' }).click(); await M.waitForURL(`${BASE}/`);
  const out = await s.p.context().browser().newContext();
  try {
    const p = await out.newPage(); await p.goto(`${BASE}/s/any-link`); await p.getByText('This link is for teachers.').waitFor({ timeout: 60000 }); await p.getByRole('button', { name: 'Sign in', exact: true }).waitFor();
    await p.getByRole('link', { name: 'join your class' }).click(); await p.waitForURL(/\/join$/);
  } finally { await out.close(); }
  calm(s);
}

async function joinFirst(s, BASE) {
  const { ctx } = s, M = await asLearner(ctx, BASE, 'Mia');
  await M.evaluate(() => { const fs = JSON.parse(localStorage.mockfs), u = `users/${sessionStorage.getItem('mockuid')}`; delete fs[u].avatar; localStorage.mockfs = JSON.stringify(fs); });
  await M.goto(`${BASE}/`); const picture = M.getByRole('dialog', { name: 'Choose a profile picture' }); await picture.waitFor({ timeout: 60000 });
  await teach(s, BASE);
  await picture.waitFor({ state: 'detached' }); await M.getByRole('link', { name: /^Join/ }).first().click({ timeout: 8000 }); await M.waitForURL(/\/learn\//);
  calm(s);
}

async function demoTicksNothing(s, BASE) {
  const { p } = s;
  await edit(p, "for (const k in fs) if (k.startsWith('classes/')) delete fs[k]; const u = fs['users/teacher1']; if (u) delete u.start;");
  await p.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('ll.start.')) localStorage.removeItem(k); });
  await p.goto(`${BASE}/`); await p.getByRole('button', { name: 'Try a demo class' }).click(); await p.waitForURL(/\/class\/[^/]+$/, { timeout: 60000 });
  await p.goto(`${BASE}/`); const line = p.locator('.gs-line'); await line.waitFor({ timeout: 60000 }); assert.match(await line.innerText(), /Next: make a class/);
  await p.getByRole('button', { name: 'All steps' }).click(); for (const step of ['Make a class', 'Add a learner', 'Choose a ready lesson']) assert.equal(await p.locator('.gs-step.done', { hasText: step }).count(), 0, step);
  // A class of their own does.
  await p.evaluate(async () => { const { createClass } = await import('/src/lib/classes.ts'); await createClass('teacher1', { name: 'B1 Evening', level: 'B1', ages: 'adults', themeColor: 'flame' }); });
  await p.goto(`${BASE}/`); await line.filter({ hasText: 'Next: add a learner. The demo class doesn’t count.' }).waitFor({ timeout: 60000 }); // its six learners are on the same page
  calm(s);
}

export const supportJourneys = {
  'Teach live offline: the teacher and the learner read what is true, and it goes with the connection': offlineLive,
  'A page that never starts says what to do after ten seconds, on the web and in the app': neverStarted,
  'A lesson being taught can’t be deleted, and one that is gone never says Live': liveStays,
  'Teach live: Help them join has the learner’s name and PIN, for who edits the class only': helpJoin,
  'A learner with a teachers’ link is told it is for teachers': forTeachers,
  'The picture window gives way to a live lesson': joinFirst,
  'The demo class ticks nothing in Get started': demoTicksNothing,
};
