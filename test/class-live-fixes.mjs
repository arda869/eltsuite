// Classes and live lessons, on screen: journeys of test/smoke.mjs.
import assert from 'node:assert/strict';

const until = async (p, what, f, ms = 20000) => { for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(200)) if (await f().catch(() => false)) return; assert.fail(what); };
const store = (p, start) => p.evaluate((k) => Object.fromEntries(Object.entries(JSON.parse(localStorage.mockfs)).filter(([x]) => x.startsWith(k))), start);
const asLearner = async (ctx, BASE, name) => {
  const p = await ctx.newPage(); await p.goto(`${BASE}/dev.html?as=${name}`);
  await p.waitForFunction(() => window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid'))); return p;
};
const calm = (s) => { if (s.errors.length) throw Error(s.errors.join('; ')); };

// A co-teacher adds a learner to a class they were invited to. (What they may write: test/org-access.mjs.)
async function coTeacherAdds(s, BASE) {
  const { p: T } = s;
  await T.goto(`${BASE}/dev.html?seed&colleagues&as=teacher`); await T.waitForFunction(() => !!localStorage.getItem('mockcolleagues'), null, { timeout: 30000 });
  await T.goto(`${BASE}/class/c-b2evening?tab=learners`);
  await T.getByRole('button', { name: 'Add learners' }).first().click();
  const box = T.getByRole('dialog', { name: 'Add learners' }); await box.getByRole('textbox').first().fill('Hana Sato');
  await box.getByRole('button', { name: 'Add 1 learner' }).click();
  await until(T, 'the learner is not in the class', async () => Object.values(await store(T, 'classes/c-b2evening/learners/')).some((l) => l.displayName === 'Hana Sato'));
  assert.equal(await box.getByRole('alert').count(), 0);
  calm(s);
}

// Another class's link says where the learner is, and leads to its join page with the code kept.
async function otherClass(s, BASE) {
  const { ctx, demo: d } = s, own = (await store(s.p, `classes/${d.classId}`))[`classes/${d.classId}`];
  const M = await asLearner(ctx, BASE, 'Mia');
  await M.goto(`${BASE}/join?code=${own.classCode}`); await M.waitForURL(`${BASE}/`);
  await M.goto(`${BASE}/join?code=SAT-682`);
  await M.getByRole('heading', { name: `You’re in “${own.name}”` }).waitFor();
  if (process.env.SMOKE_SHOT) await M.screenshot({ path: process.env.SMOKE_SHOT });
  await M.getByRole('link', { name: `Stay in “${own.name}”` }).click(); await M.waitForURL(`${BASE}/`);
  await M.goto(`${BASE}/join?code=SAT-682`);
  await M.getByRole('button', { name: 'Sign out and join SAT-682' }).click();
  await M.getByRole('heading', { name: 'Hello. Who are you?' }).waitFor(); await M.locator('.jn-chip', { hasText: 'SAT-682' }).waitFor();
  await M.close(); calm(s);
}

// What a live lesson puts on learners' screens goes with it, and their own things wait until it is over.
async function lessonLeavesNothing(s, BASE) {
  const { p: T, ctx, demo: d } = s, C = `classes/${d.classId}`;
  await T.setViewportSize({ width: 1440, height: 900 });
  const teach = async () => { await T.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?teach=1`); await T.getByRole('button', { name: 'End the lesson' }).first().waitFor({ timeout: 30000 }); };
  const tools = async (name) => { await T.locator('.live-panel').getByRole('tab', { name: 'Tools', exact: true }).click(); await T.locator('.live-panel').getByRole('button', { name, exact: true }).click(); };
  const end = async () => { await T.getByRole('button', { name: 'End the lesson' }).first().click(); await T.getByRole('dialog').getByRole('button', { name: 'End the lesson' }).click(); await until(T, 'the lesson did not end', async () => (await store(T, `${C}/live/state`))[`${C}/live/state`].teaching === false); };
  await teach();
  const M = await asLearner(ctx, BASE, 'Mia'), K = await asLearner(ctx, BASE, 'Ken').catch(() => null) ?? await asLearner(ctx, BASE, 'Leo');
  // Home, while the lesson is on: Join is there, and nobody is asked to choose a picture.
  await M.evaluate(() => { const fs = JSON.parse(localStorage.mockfs), u = `users/${sessionStorage.getItem('mockuid')}`; delete fs[u].avatar; localStorage.mockfs = JSON.stringify(fs); });
  const picture = M.getByRole('dialog', { name: 'Choose a profile picture' });
  await M.goto(`${BASE}/`); await M.getByRole('link', { name: /^Join/ }).first().waitFor(); await M.waitForTimeout(1500); assert.equal(await picture.count(), 0, 'the picture window is over a live lesson');
  for (const p of [M, K]) { await p.goto(`${BASE}/learn/${d.itemId}`); await p.locator('.task-frame').first().waitFor(); }
  await tools('Tell your class');
  const tell = T.getByRole('dialog', { name: 'Tell your class' }); await tell.getByRole('textbox', { name: 'Announcement' }).fill('You have two minutes left.'); await tell.getByRole('button', { name: /^Send to/ }).click();
  const news = M.locator('.news', { hasText: 'You have two minutes left.' }); await news.waitFor();

  // The poll: a tap moves nothing.
  await tools('Poll'); await T.getByRole('button', { name: 'Start the poll' }).click();
  const poll = M.getByRole('dialog', { name: 'Poll from your teacher' }); await poll.waitFor(); await M.waitForTimeout(500);
  const places = () => poll.evaluate((el) => [...el.querySelectorAll('button')].map((b) => Math.round(b.getBoundingClientRect().top)));
  const before = await places(); await poll.getByRole('radio').nth(2).click(); await poll.getByRole('radio', { checked: true }).waitFor(); const now = await places(); assert.ok(now.every((y, i) => Math.abs(y - before[i]) < 4), `the poll moved under the tap: ${before}, then ${now}`); // a face grows a little under the pointer
  await poll.getByRole('button', { name: 'Send', exact: true }).click(); await poll.getByText('Thank you.').waitFor();
  await T.getByRole('button', { name: 'Stop the poll' }).click(); await poll.getByText('The poll is closed.').waitFor();

  await end();
  await news.waitFor({ state: 'detached' }); await poll.waitFor({ state: 'detached' });
  await M.goto(`${BASE}/`); await picture.waitFor(); await M.getByRole('button', { name: 'Later' }).click();
  assert.equal(await news.count(), 0, 'the message is on Home after the lesson');
  await M.getByRole('button', { name: /^Announcements/ }).click(); await M.locator('.board-list', { hasText: 'You have two minutes left.' }).waitFor();
  await teach(); await M.goto(`${BASE}/learn/${d.itemId}`); await M.locator('.task-frame').first().waitFor(); await M.waitForTimeout(1000);
  assert.equal(await news.count(), 0, 'the message is in the next lesson'); assert.equal(await poll.count(), 0);
  // A reminder of it afterwards is a new message, and stays until it is read.
  await end(); await T.evaluate(async (c) => { const { doc, collection, getDocs } = await import('/test/mock/firestore.ts'), { remind } = await import('/src/lib/announce.ts'); void doc; const a = (await getDocs(collection({}, 'classes', c, 'announcements'))).docs.find((x) => x.data().inLesson); await remind(c, a.id); }, d.classId);
  await news.waitFor();
  for (const p of [M, K]) await p.close(); calm(s);
}

// Groups made in a live lesson hold the learners who are here.
async function groupsOfThoseHere(s, BASE) {
  const { p: T, ctx, demo: d } = s, C = `classes/${d.classId}`;
  const people = Object.fromEntries(Object.entries(await store(T, `${C}/learners/`)).map(([k, l]) => [k.split('/').pop(), l.displayName.split(' ')[0]]));
  await T.evaluate((C) => { const fs = JSON.parse(localStorage.mockfs); for (const k of Object.keys(fs)) if (k.startsWith(`${C}/groupSets/`)) delete fs[k]; localStorage.mockfs = JSON.stringify(fs); }, C);
  await T.setViewportSize({ width: 1440, height: 900 });
  await T.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?teach=1`); await T.getByRole('button', { name: 'End the lesson' }).first().waitFor({ timeout: 30000 });
  const M = await asLearner(ctx, BASE, 'Mia'), L = await asLearner(ctx, BASE, 'Leo');
  for (const p of [M, L]) { await p.goto(`${BASE}/learn/${d.itemId}`); await p.locator('.task-frame').first().waitFor(); }
  const tab = (n) => T.locator('.live-panel').getByRole('tab', { name: n, exact: true });
  await tab('People').click(); for (const n of ['Mia', 'Leo']) await T.locator('.session-people .person', { hasText: n }).waitFor();
  const sets = async () => Object.values(await store(T, `${C}/groupSets/`)), names = (set) => set.groups.flatMap((g) => g.members.map((m) => people[m])).sort();
  await tab('Tools').click(); await T.locator('.live-panel').getByRole('button', { name: 'Groups', exact: true }).click();
  const win = T.getByRole('dialog', { name: 'Groups' }), all = win.getByRole('checkbox', { name: 'Include learners who aren’t here' });
  const make = async (n) => { await win.getByRole('button', { name: 'Make the groups' }).click(); await until(T, 'the groups are not made', async () => (await sets()).length === n); return names((await sets()).at(-1)); };
  assert.equal(await all.isChecked(), false);
  if (process.env.SMOKE_SHOT) await T.screenshot({ path: process.env.SMOKE_SHOT });
  assert.deepEqual(await make(1), ['Leo', 'Mia']);
  // Someone who comes later is beside the groups, to be put in one.
  await win.locator('.gd-loose', { hasText: 'Ana' }).waitFor();
  await win.getByRole('button', { name: 'Make groups', exact: true }).click(); await all.check();
  assert.deepEqual(await make(2), Object.values(people).sort());
  for (const p of [M, L]) await p.close(); calm(s);
}

export const classLiveJourneys = {
  'Classes: a co-teacher adds a learner to a class shared with them': coTeacherAdds,
  'Join: another class’s link says which class you are in, and how to change': otherClass,
  'Teach live: messages and the poll go when the lesson ends, the poll holds still, and a picture is asked for afterwards': lessonLeavesNothing,
  'Teach live: groups are made from the learners who are here': groupsOfThoseHere,
};
