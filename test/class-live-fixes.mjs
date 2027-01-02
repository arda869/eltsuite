// Classes and live lessons, on screen: journeys of test/smoke.mjs.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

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

// A block chosen with a click has the keyboard: Delete takes it away, as its menu says, and never asks about the whole task.
async function deleteChosen(s, BASE) {
  const { p: T, demo: d } = s, ADD = JSON.parse(await readFile(new URL('./fixtures/add-contents.json', import.meta.url), 'utf8'));
  const cards = [['luggage', 'bags you take'], ['fare', 'money you pay'], ['delay', 'when it is late']].map(([word, meaning], order) => ({ id: `c${order}`, order, f: { word, meaning } }));
  const deck = { setId: 'x', title: 'Travel', copiedAt: 1, cards, cfg: { fields: [{ id: 'word', name: 'Front', type: 'text' }, { id: 'meaning', name: 'Back', type: 'text' }], front: ['word'], back: ['meaning'], look: { style: 'classic', font: 'serif', size: 'm', pic: 'top', align: 'center' } } };
  const kinds = ['flashdeck', 'mini-bridge', 'survey', 'pq-fix', 'match', 'upload'], line = (text) => ({ type: 'paragraph', content: [{ type: 'text', text }] });
  const tasks = kinds.map((k) => { const n = structuredClone(ADD[k].content[0]); if (k === 'flashdeck') n.attrs.deck = deck; return { type: 'doc', content: [line('Before'), n, line('After')] }; });
  await T.evaluate(({ d, kinds, tasks }) => {
    const fs = JSON.parse(localStorage.mockfs), R = `classes/${d.classId}/items/${d.itemId}/tasks/`;
    for (const k of Object.keys(fs)) if (k.startsWith(R)) delete fs[k];
    kinds.forEach((k, order) => { fs[`${R}t${order}`] = { kind: 'task', title: `Kind ${k}`, instructions: '', order, hidden: false, locked: false, content: tasks[order] }; });
    localStorage.mockfs = JSON.stringify(fs);
  }, { d, kinds, tasks });
  await T.setViewportSize({ width: 1440, height: 900 }); await T.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}`);
  const edit = T.getByRole('button', { name: 'Edit task' });
  for (const k of kinds) {
    await T.locator('.task-pick', { hasText: `Kind ${k}` }).first().click(); await until(T, `${k} is not open`, async () => (await T.locator('.lesson-task-surface .ProseMirror > .react-renderer').first().getAttribute('class')).includes(`node-${tasks[kinds.indexOf(k)].content[1].type}`));
    const parts = T.locator('.lesson-task-surface .ProseMirror').first().locator('> *'), block = T.locator('.lesson-task-surface .ProseMirror > .react-renderer').first();
    // A lesson that has begun opens a task to look at; “Edit task” opens it to change.
    await until(T, `${k}: the block is not there to choose`, async () => { if (await edit.isVisible()) await edit.click(); return block.locator('.ar-rest').first().isVisible(); }, 30000);
    const was = await parts.count();
    await block.click({ position: { x: 60, y: 20 } }); await T.keyboard.press('Delete');
    await until(T, `${k}: Delete did not remove the block`, async () => await parts.count() === was - 1, 5000);
    assert.equal(await T.getByRole('dialog').count(), 0, `${k}: Delete asked about something else`);
  }
  calm(s);
}

// Printing says what it prints. The lesson plan lists the worksheets that Print makes, the key has no Name box, the words under
// Teacher's notes are true, and larger text makes the cards larger with every card whole on its page.
async function printing(s, BASE) {
  const { p: T, demo: d } = s, R = `classes/${d.classId}/items/${d.itemId}/tasks/`;
  // Practice has a Version B.
  await T.evaluate((R) => { const fs = JSON.parse(localStorage.mockfs), id = Object.keys(fs).find((k) => k.startsWith(R) && !k.slice(R.length).includes('/') && fs[k].title === 'Practice'), base = id.slice(R.length); fs[`${id}b`] = { ...structuredClone(fs[id]), family: base, variant: 'Version B', order: fs[id].order + 0.5 }; Object.assign(fs[id], { family: base, variant: 'Version A', variants: [`${base}b`] }); localStorage.mockfs = JSON.stringify(fs); }, R);
  await T.setViewportSize({ width: 1440, height: 900 }); await T.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}`); await T.locator('.task-pick').first().waitFor({ timeout: 30000 });
  const open = async (name) => { await T.getByRole('menuitem', { name: 'File', exact: true }).first().click(); for (const r of [name]) await T.locator('[role=menuitem]').filter({ hasText: r }).last().click(); };
  // The pages on show: new ones are laid out behind them at full size, and only made to fit the window as they come in their place.
  const sheet = async (what, f) => { let got; await until(T, what, async () => { for (const fr of T.frames().slice(1)) if (await fr.evaluate(() => window.__laidOut === true && !window.frameElement?.classList.contains('getting-ready')).catch(() => false)) { got = await fr.evaluate(f); if (got) return true; } return false; }, 30000); return got; };
  await open('Print…');
  const win = T.getByRole('dialog', { name: 'Worksheet' }), key = win.getByRole('checkbox', { name: /^Answer key/ }), notes = win.getByRole('checkbox', { name: /^Teacher’s notes/ });
  await key.check(); await notes.uncheck(); await win.getByText('With the answers, and how to play each activity.').waitFor();
  const boxes = await sheet('the answer key is not shown', () => { const k = document.querySelector('.key-page .band'); return k && { key: !!k.querySelector('.namebox:not(.empty)'), page: !!document.querySelector('.page:not(.key-page) .namebox:not(.empty)') }; });
  assert.deepEqual(boxes, { key: false, page: true });
  const printed = await sheet('no worksheets', () => [...new Set([...document.querySelectorAll('.ws-sheet .wsh-no')].map((e) => e.firstChild.textContent))]);
  const cards = () => { const page = document.querySelector('.cut-page'); if (!page) return null; const all = [...document.querySelectorAll('.cut-page .cut-card')]; return { size: document.querySelector('.cut-card .cut-body').getBoundingClientRect().height, title: [...document.querySelectorAll('.cut-title')].map((t) => { const r = document.createRange(); r.selectNodeContents(t); return r.getBoundingClientRect().height; })[0], whole: all.every((c) => c.scrollHeight <= c.clientHeight + 1 && c.scrollWidth <= c.clientWidth + 1 && c.getBoundingClientRect().bottom <= c.closest('.page').querySelector('.foot').getBoundingClientRect().top + 1) }; };
  const small = await sheet('no cards', cards); await win.getByRole('button', { name: 'Extra large' }).or(win.getByRole('radio', { name: 'Extra large' })).first().click();
  let large; await until(T, 'the cards’ words did not grow with Extra large', async () => { large = await sheet('no cards', cards); return large.title > small.title * 1.3; }, 30000); assert.ok(small.whole && large.whole, 'a card is cut or runs off its page');
  await key.uncheck(); await win.getByText('Your notes, and how to play each activity.').waitFor(); assert.equal(await win.getByText('With the answers').count(), 0);
  await key.check(); await T.keyboard.press('Escape');
  await open('Print the lesson plan…');
  const planned = await sheet('the lesson plan is not shown', () => { const m = document.body.innerText.match(/Worksheet \d+[^\n]*/g); return m && [...new Set(m)]; });
  assert.deepEqual([...new Set(planned.map((x) => /^Worksheet \d+/.exec(x)[0]))], printed, `the plan lists ${planned.join('; ')}`);
  calm(s);
}

// Discussion: the empty board says what a learner can do, with room around the words, and a discussion's card is whole.
async function discussionCards(s, BASE) {
  const { ctx, demo: d } = s, C = `classes/${d.classId}`;
  await s.p.evaluate((C) => { const fs = JSON.parse(localStorage.mockfs); for (const k of Object.keys(fs)) if (k.startsWith(`${C}/threads/`)) delete fs[k]; localStorage.mockfs = JSON.stringify(fs); }, C);
  const M = await asLearner(ctx, BASE, 'Mia'); await M.goto(`${BASE}/discuss`);
  const empty = M.locator('.disc .af-empty'); await empty.waitFor(); await M.getByRole('button', { name: 'Start a discussion' }).waitFor();
  assert.equal((await empty.innerText()).replace(/\s+/g, ' ').trim(), 'No discussions yet Start a discussion, or wait for your teacher to start one.');
  assert.equal(await empty.evaluate((e) => getComputedStyle(e).paddingTop), '32px');
  await M.getByRole('button', { name: 'Start a discussion' }).click(); const win = M.getByRole('dialog', { name: 'Start a discussion' });
  await win.getByRole('textbox').first().fill('Trips'); await win.getByRole('textbox').nth(1).fill('Where did you go?'); await win.getByRole('button', { name: 'Post' }).click();
  const card = M.locator('.thread-body'); if (!await card.isVisible().catch(() => false)) await M.getByText('Trips').first().click();
  await card.waitFor(); if (process.env.SMOKE_SHOT) await M.screenshot({ path: process.env.SMOKE_SHOT });
  const corners = () => card.evaluate((b) => { const posts = [...b.querySelectorAll(':scope > .post')], q = (e) => getComputedStyle(e); return [q(posts[0]).borderTopLeftRadius, q(posts.at(-1)).borderBottomLeftRadius, q(posts.at(-1)).borderBottomRightRadius]; });
  assert.deepEqual(await corners(), ['15px', '15px', '15px']);
  await M.getByPlaceholder('Reply…').fill('To Korea.'); await M.getByRole('button', { name: 'Reply', exact: true }).click(); await card.locator('.post').nth(1).waitFor();
  assert.deepEqual(await corners(), ['15px', '15px', '15px']);
  await M.close(); calm(s);
}

// A lesson that was all speaking has no answers, but somebody has taken part. Being on the class list isn’t taking part.
async function speakingIsWork(s, BASE) {
  const { p, demo: d } = s; await p.setViewportSize({ width: 1440, height: 900 });
  const names = await p.evaluate(async ({ classId: C, itemId }) => {
    const { doc, setDoc } = await import('/test/mock/firestore.ts'), { initialActivity, transition } = await import('/src/communicative/state.ts');
    const fs = JSON.parse(localStorage.mockfs); for (const k of Object.keys(fs)) if (k.startsWith(`classes/${C}/answers/`) || k.startsWith(`classes/${C}/surveyResponses/`) || k.startsWith(`classes/${C}/items/${itemId}/tasks/`)) delete fs[k];
    localStorage.mockfs = JSON.stringify(fs);
    const who = Object.entries(fs).filter(([k, v]) => k.startsWith(`classes/${C}/learners/`) && v.authUid).map(([k, v]) => ({ id: v.authUid, learnerId: k.split('/').pop(), name: v.displayName }));
    const card = (n) => ({ id: 'w' + n, title: 'Have you ever been to place ' + n + '?' }), config = { id: 'ask', kind: 'survey', instruction: 'Ask.', settings: {}, items: [1, 2].map((n) => ({ ...card(n), options: ['Yes', 'No'] })) };
    let state = transition(config, initialActivity(config, who), { type: 'start' }, { id: 'teacher1', teacher: true }, 1);
    for (const x of config.items) state = transition(config, state, { type: 'answer', itemId: x.id, value: 'Yes' }, { id: who[0].id, teacher: false }, 2);
    const put = (path, data) => setDoc(doc({}, ...path.split('/')), data);
    await put(`classes/${C}/items/${itemId}/tasks/talk`, { kind: 'task', title: 'Talk', instructions: '', order: 0, hidden: false, locked: false, content: { type: 'doc', content: [{ type: 'communicativeActivity', attrs: { id: 'ask', kind: 'survey', sealed: true }, content: [] }] } });
    await setDoc(doc({}, 'classes', C, 'items', itemId), { taskCount: 1, work: { of: itemId, n: 1, units: [] } }, { merge: true });
    await put(`classes/${C}/activities/talk_ask/rooms/class`, { name: 'Whole class', config, state });
    await put(`classes/${C}/activities/talk_ask`, { itemId, taskId: 'talk', activityId: 'ask', roomIds: ['class'], updatedAt: 1 });
    return who.map((x) => x.name);
  }, d);
  await p.goto(`${BASE}/class/${d.classId}?tab=reports`);
  await until(p, 'Reports says nobody has started', async () => (await p.locator('.rp').first().innerText()).includes(`1 of ${names.length} learners has finished a whole lesson.`));
  const text = await p.locator('.rp').first().innerText(); assert.ok(!text.includes('Nobody has started yet'));
  assert.equal(await p.getByRole('button', { name: new RegExp(names[0] + '’s answers') }).count(), 0, 'there are no answers to open');
  calm(s);
}

// The version above a task’s title is as wide as its words, with the teacher’s tools beside it.
async function versionPill(s, BASE) {
  const { p, demo: d } = s; await p.setViewportSize({ width: 1440, height: 900 });
  await p.evaluate(({ classId, itemId }) => {
    const fs = JSON.parse(localStorage.mockfs), root = `classes/${classId}/items/${itemId}/tasks/`; for (const k of Object.keys(fs)) if (k.startsWith(root)) delete fs[k];
    const task = (id, order, words, more) => { fs[root + id] = { kind: 'task', title: 'Find the differences', instructions: '', order, hidden: false, locked: false, content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: words }] }] }, ...more }; };
    task('ab', 0, 'There is a cat.', { family: 'ab', variant: 'Learner A', variants: ['ab-b'] }); task('ab-b', 1, 'There is a dog.', { family: 'ab', variant: 'Learner B' });
    localStorage.mockfs = JSON.stringify(fs);
  }, d);
  await p.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?teach=1`); await p.getByRole('button', { name: 'End the lesson' }).first().waitFor({ timeout: 30000 });
  const pill = p.locator('.frame-head .ver-badge').first(); await pill.waitFor(); await p.locator('.frame-head > .task-tools').first().waitFor();
  if (process.env.SMOKE_SHOT) await p.screenshot({ path: process.env.SMOKE_SHOT });
  const { all, words } = await pill.evaluate((e) => ({ all: e.getBoundingClientRect().width, words: e.querySelector('.vname').getBoundingClientRect().width }));
  assert.ok(all < words + 40, `the version is ${Math.round(all)} px wide for ${Math.round(words)} px of words`);
  calm(s);
}

// Offline, a page or Search that was never opened can't be fetched: it says so, and nothing is blank.
async function offlineOpen(s, BASE) {
  const { p, ctx, demo: d } = s; await p.setViewportSize({ width: 1440, height: 900 });
  await p.goto(`${BASE}/class/${d.classId}`); const lesson = p.locator(`a[href*="${d.itemId}"]`).first(); await lesson.waitFor(); await p.waitForTimeout(1500);
  await ctx.setOffline(true);
  try {
    await p.keyboard.press('Control+k'); await p.getByText('we couldn’t open Search', { exact: false }).waitFor(); assert.ok(await lesson.isVisible(), 'the page stays when Search can’t open');
    await lesson.click(); await p.getByRole('alert').filter({ hasText: 'You’re offline, so we couldn’t open this page' }).waitFor();
    await p.getByRole('button', { name: 'Go back', exact: true }).click(); await lesson.waitFor();
    await lesson.click(); await p.getByRole('alert').filter({ hasText: 'You’re offline, so we couldn’t open this page' }).waitFor();
  } finally { await ctx.setOffline(false); }
  await p.locator('.task-list .task-row').first().waitFor({ timeout: 30000 });
  s.errors.length = 0; // the files that couldn't be fetched are what this is about
}

export const classLiveJourneys = {
  'Offline: a lesson or Search that was never opened says so, and opens once you are back': offlineOpen,
  'Reports: a lesson that was all speaking has been started by those who took part': speakingIsWork,
  'Teach live: the version above a task is as wide as its words': versionPill,
  'Discussion: the empty board and the card are whole': discussionCards,
  'Printing: the words, the cards, the answer key and the lesson plan’s worksheets are true': printing,
  'Lesson editor: Delete removes the block that is chosen': deleteChosen,
  'Classes: a co-teacher adds a learner to a class shared with them': coTeacherAdds,
  'Join: another class’s link says which class you are in, and how to change': otherClass,
  'Teach live: messages and the poll go when the lesson ends, the poll holds still, and a picture is asked for afterwards': lessonLeavesNothing,
  'Teach live: groups are made from the learners who are here': groupsOfThoseHere,
};
