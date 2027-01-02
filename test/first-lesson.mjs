// From a new class to its first lesson: the ready lessons, the short menu, Get started's five steps and “Ready to teach”
// on Home. Journeys of test/smoke.mjs. FIRST_LESSON_PICS=folder also saves the screens.
import assert from 'node:assert/strict';

const edit = (p, how, arg) => p.evaluate(([how, arg]) => { const fs = JSON.parse(localStorage.mockfs); new Function('fs', 'arg', how)(fs, arg); localStorage.mockfs = JSON.stringify(fs); }, [how, arg]);
const read = (p) => p.evaluate(() => JSON.parse(localStorage.mockfs));
const pic = async (p, name, opt = {}) => { if (process.env.FIRST_LESSON_PICS) { await p.waitForTimeout(700); await p.screenshot({ path: `${process.env.FIRST_LESSON_PICS}/${name}.png`, ...opt }); } };
/** One class of the teacher's own, with nothing in it, and nothing else. */
const ONE = `for (const k in fs) if (/^(classes|personalDocs|sharedDocs|classCodes)\\//.test(k)) delete fs[k];
  fs['classes/new'] = { teacherId: 'teacher1', name: 'Monday class', level: 'B1', ages: 'adults', status: 'active', themeColor: 'flame', learnerCount: 0, classCode: 'NEW-101', ...arg };
  fs['classCodes/NEW-101'] = { classId: 'new', className: 'Monday class', teacherId: 'teacher1', roster: [] }; delete fs['users/teacher1'].start;`;
const titles = (p) => p.locator('.cw-ready-list h3').allInnerTexts();
const drawn = async (p) => {
  // A picture is drawn once it is on the screen: on a phone, that is one at a time.
  await p.locator('.cw-ready-list h3').first().waitFor(); for (const x of await p.locator('.cw-ready-list li').all()) { await x.scrollIntoViewIfNeeded(); await p.waitForTimeout(150); }
  await p.waitForFunction(() => { const all = [...document.querySelectorAll('.cw-ready-list li')]; return all.length && all.every((x) => x.querySelector('.hb-pic img, .mk-sheet > div')); }, null, { timeout: 90000 });
  await p.locator('.cw-first').evaluate((e) => e.scrollIntoView({ block: 'center' })); await p.locator('.cw-step h2').first().evaluate((e) => e.scrollIntoView({ block: 'center' }));
};

export const firstLessonJourneys = {
  'A class with no lesson yet: three ready lessons at its level, one press puts a copy in, and the menu is short': async (s, BASE) => {
    const { p } = s, home = `${BASE}/class/new`;
    await p.evaluate(async () => (await import('/test/hub-pages-seed.ts')).seedPreparedHub());
    await edit(p, ONE, {});
    await p.goto(home); await p.getByRole('heading', { name: 'Choose your first lesson' }).waitFor(); await drawn(p);
    const three = await titles(p); assert.equal(three.length, 3); assert.equal(three[0], 'First lesson');
    assert.equal(await p.locator('.cw-ready-list .hb-level').count(), 3, 'each says its level');
    for (const t of await p.locator('.cw-ready-list small').allInnerTexts()) assert.match(t, /[AB][12].*\d+ min/s);
    assert.equal(new URL(await p.getByRole('link', { name: 'More ready lessons' }).getAttribute('href'), BASE).searchParams.get('classId'), 'new');
    await pic(p, 'class-computer');

    // The usual few first, and the rest under More.
    const names = async () => (await p.getByRole('menuitem').allInnerTexts()).map((t) => t.split('\n')[0].trim());
    await p.getByRole('button', { name: 'Empty lesson', exact: true }).click();
    assert.deepEqual(await names(), ['Online lesson', 'Face-to-face, with devices', 'Face-to-face, with printouts', 'Self-practice', 'More…']);
    await pic(p, 'menu-computer');
    await p.getByRole('menuitem', { name: 'More…' }).click(); await p.getByRole('menuitem', { name: 'Flashcards' }).waitFor();
    const more = await names(); for (const x of ['Survey', 'Collab document', 'Folder', 'Topic', 'Note', 'From the Resource Hub']) assert.ok(more.includes(x), x);
    await p.keyboard.press('Escape');

    // A phone: one under the other, nothing wider than the screen.
    await p.setViewportSize({ width: 390, height: 844 }); await p.goto(home); await drawn(p);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth) <= 390);
    await pic(p, 'class-phone'); await p.locator('.cw-ready-more').scrollIntoViewIfNeeded(); await pic(p, 'class-phone-end');
    await p.getByRole('button', { name: 'Empty lesson', exact: true }).click(); await p.getByText('More…').first().waitFor(); await pic(p, 'menu-phone'); await p.keyboard.press('Escape');
    await p.setViewportSize({ width: 1300, height: 900 });

    // A copy that can't be made says so and leaves nothing behind; then one press puts it in the class and opens it.
    await p.goto(home); await drawn(p);
    await p.evaluate(() => sessionStorage.setItem('mockfs-faults', JSON.stringify([{ op: 'batch', path: 'classes/new', count: 9, code: 'unavailable' }])));
    await p.locator('.cw-ready-list li').nth(1).getByRole('button').click();
    await p.locator('.cw-ready').getByRole('alert').waitFor({ timeout: 30000 });
    await p.evaluate(() => sessionStorage.removeItem('mockfs-faults')); s.errors.length = 0; // the failure we made
    assert.equal(Object.keys(await read(p)).filter((k) => /^classes\/new\/items\/[^/]+$/.test(k)).length, 0);
    await p.goto(home); await drawn(p);
    await p.locator('.cw-ready-list li').nth(1).getByRole('button').click();
    await p.waitForURL(/\/class\/new\/lesson\//, { timeout: 60000 }); await p.locator('.task-frame .task-title').first().waitFor();
    const items = Object.entries(await read(p)).filter(([k]) => /^classes\/new\/items\/[^/]+$/.test(k)); assert.equal(items.length, 1);
    assert.equal(items[0][1].title, three[1]); assert.equal(items[0][1].hidden, true, "a ready lesson waits for its teacher"); assert.ok(items[0][1].taskCount > 0);

    // The class has a lesson: no offer, and the whole menu.
    await p.goto(home); await p.locator('.cw-row').first().waitFor(); assert.equal(await p.locator('.cw-ready').count(), 0);
    await p.getByRole('button', { name: 'Add', exact: true }).click(); assert.equal((await names()).length, 18); assert.ok(!(await names()).includes('More…'));
  },

  'Ready lessons suit the class: children, another level, no Resource Hub, teacher training': async (s, BASE) => {
    const { p } = s, open = async (more) => { await edit(p, ONE, more); await p.goto(`${BASE}/class/new`); await p.getByRole('region', { name: 'First steps' }).waitFor(); await p.waitForFunction(() => !document.querySelector('.cw-ready-list .is-coming')); };
    await p.evaluate(async () => (await import('/test/hub-pages-seed.ts')).seedPreparedHub());
    // Nobody has checked the published activities for children, so only our two that suit any age are offered.
    await open({ ages: 'under13' }); assert.deepEqual((await titles(p)).sort(), ['Grammar lesson', 'Vocabulary lesson']); await drawn(p); await pic(p, 'children-computer');
    await edit(p, "const k = Object.keys(fs).find((x) => /^resourceHubPublished\\/[^/]+$/.test(x)); fs[k].suits = { learners: ['young'] }; fs[k].level = 'B1'; fs[k].title = 'Checked for children';");
    await open({ ages: 'under13' }); assert.ok((await titles(p)).includes('Checked for children'));
    // Nothing suits: it doesn't say that something does.
    await open({ level: 'C2', ages: 'under13' }); await p.getByRole('heading', { name: 'Make your first lesson' }).waitFor(); await p.getByRole('button', { name: 'Make a lesson', exact: true }).waitFor(); assert.equal(await p.locator('.cw-ready-list').count(), 0);
    await open({ kind: 'training' }); await p.getByRole('heading', { name: 'Make your first lesson' }).waitFor();
    // No connection to the Hub: our own are still there.
    await p.evaluate(() => sessionStorage.setItem('mockfs-faults', JSON.stringify([{ op: 'query', path: 'resourceHub', count: 9, code: 'unavailable' }])));
    await open({}); assert.deepEqual(await titles(p), ['First lesson', 'Vocabulary lesson', 'Speaking lesson']);
    await p.evaluate(() => sessionStorage.removeItem('mockfs-faults'));
  },

  'Get started is five steps to a learner’s answer, and gone for good once finished': async (s, BASE) => {
    const { p } = s, line = p.locator('.gs-line'), done = async () => Object.keys((await read(p))['users/teacher1'].start?.done ?? {}).sort();
    await p.evaluate(async () => (await import('/test/hub-pages-seed.ts')).seedPreparedHub());
    await edit(p, ONE, {}); await p.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('ll.start.')) localStorage.removeItem(k); });
    // Home: the next step, and three activities until a lesson has been taught.
    await p.goto(BASE + '/'); await line.getByText('1 of 5 steps done. Next: add a learner.').waitFor(); await p.getByRole('heading', { name: 'Ready to teach' }).waitFor();
    await line.getByRole('button', { name: 'All steps' }).click();
    assert.deepEqual(await p.locator('.gs-step b').allInnerTexts(), ['Make a class', 'Add a learner', 'Choose a ready lesson', 'Send the learners’ link', 'See an answer']);
    for (const x of await p.locator('.hm-hub li').all()) await x.scrollIntoViewIfNeeded();
    await p.waitForFunction(() => document.querySelectorAll('.hm-hub img').length === 3, null, { timeout: 90000 });
    await p.locator('.gs').scrollIntoViewIfNeeded(); await pic(p, 'home-computer');
    await p.setViewportSize({ width: 390, height: 844 }); await p.locator('.gs').scrollIntoViewIfNeeded(); await pic(p, 'home-phone'); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth) <= 390); await p.setViewportSize({ width: 1300, height: 900 });
    // The link: the step opens it, and copying it ticks the step.
    await p.getByRole('button', { name: /Send the learners’ link/ }).click();
    const invite = p.getByRole('dialog', { name: 'Invite learners' }); await invite.getByRole('button', { name: 'Copy the link' }).click();
    await p.waitForFunction(() => JSON.parse(localStorage.mockfs)['users/teacher1'].start?.done?.link); assert.deepEqual(await done(), ['class', 'link']);
    // A learner, a lesson and an answer.
    await edit(p, "fs['classes/new'].learnerCount = 1; fs['classes/new/learners/l1'] = { displayName: 'Ana' }; fs['classes/new/items/one'] = { type: 'lesson', title: 'Food', order: 0, hidden: false, locked: false, taskCount: 1 }; fs['classes/new/answers/l1_one_t'] = { learnerId: 'l1', itemId: 'one', taskId: 't', values: { a: 'x' } };");
    await p.goto(BASE + '/'); await line.getByText('4 of 5 steps done. Next: see an answer.').waitFor();
    await line.getByRole('button', { name: 'Show me' }).click(); await p.waitForURL(/\/class\/new$/);
    await p.waitForFunction(() => JSON.parse(localStorage.mockfs)['users/teacher1'].start?.done?.answer); assert.equal((await done()).length, 5);
    await p.goto(BASE + '/'); await p.getByRole('heading', { name: 'Ready to teach' }).waitFor(); assert.equal(await p.locator('.gs, .gs-line').count(), 0, 'a finished list is still there');
    // Not even once the class is gone. And who had done the older list doesn't get this one.
    await edit(p, "delete fs['classes/new/items/one'];"); await p.goto(BASE + '/'); await p.locator('.hm-cards').first().waitFor(); await p.waitForTimeout(800); assert.equal(await p.locator('.gs, .gs-line').count(), 0);
    await edit(p, "fs['users/teacher1'].start = { done: { files: 1, record: 1, activity: 1, hub: 1, search: 1 } };"); await p.goto(BASE + '/'); await p.locator('.hm-cards').first().waitFor(); await p.waitForTimeout(800); assert.equal(await p.locator('.gs, .gs-line').count(), 0);
    // Taught: “Ready to teach” goes.
    await edit(p, "fs['classes/new/items/one'] = { type: 'lesson', title: 'Food', order: 0, taskCount: 1, schedule: { at: Date.now() - 86400000 } };"); await p.goto(BASE + '/'); await p.locator('.hm-cards').first().waitFor(); await p.waitForTimeout(1500); assert.equal(await p.locator('.hm-hub').count(), 0);
  },

  'The first empty task says that AI isn’t on and who can turn it on, and not when it is on': async (s, BASE) => {
    const { p } = s; await edit(p, ONE, {}); await edit(p, "delete fs['aiPilot/teacher1']; fs['classes/new/items/one'] = { type: 'lesson', mode: 'online', title: 'Food', order: 0, taskCount: 0 };");
    await p.goto(`${BASE}/class/new/lesson/one`); const say = p.locator('.lesson-start__ai'); await say.getByText('AI isn’t on for your account yet', { exact: false }).waitFor({ timeout: 30000 });
    await pic(p, 'ai-computer'); await p.setViewportSize({ width: 390, height: 844 }); await p.goto(`${BASE}/class/new/lesson/one`); await say.scrollIntoViewIfNeeded(); await pic(p, 'ai-phone'); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth) <= 390);
    await say.getByRole('link').click(); const w = p.getByRole('dialog', { name: 'Ask us to turn on AI' }); await w.waitFor(); await w.getByRole('button', { name: 'Close' }).first().click();
    await p.setViewportSize({ width: 1300, height: 900 }); await edit(p, "fs['aiPilot/teacher1'] = { enabled: true };"); await p.goto(`${BASE}/class/new/lesson/one`);
    await p.locator('.lesson-start__card.is-ai').waitFor({ timeout: 30000 }); assert.equal(await say.count(), 0);
    // A plan with AI turns it on by itself, and the plan taken back turns it off.
    await edit(p, "delete fs['aiPilot/teacher1']; fs['accounts/teacher1'] = { ...fs['accounts/teacher1'], plan: 'ai' };"); await p.goto(`${BASE}/class/new/lesson/one`);
    await p.locator('.lesson-start__card.is-ai').waitFor({ timeout: 30000 }); assert.equal(await say.count(), 0); await pic(p, 'ai-plan');
    await edit(p, "fs['accounts/teacher1'].plan = 'free';"); await p.goto(`${BASE}/class/new/lesson/one`); await say.waitFor({ timeout: 30000 }); assert.equal(await p.locator('.lesson-start__card.is-ai').count(), 0);
    // A super admin is led to where they turn it on, not to us.
    await edit(p, "fs['superAdmins/teacher@example.com'] = { name: 'Arda', by: 'x', byName: 'The owner', at: 1 };"); await p.goto(`${BASE}/class/new/lesson/one`); await say.getByRole('link', { name: 'Turn it on in Super Admin' }).click(); await p.waitForURL(/tab=teachers&t=teacher1/); await p.locator('.hq-drawer').waitFor();
  },
};
