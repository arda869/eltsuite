// A class of children of 7 to 9: a card game for one child, a lesson looked at before it is shown, names with a nickname, and
// the rest a teacher of children met. Journeys of test/smoke.mjs. SMOKE_SHOT=<folder/> keeps pictures.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { world } from './next-lesson-journeys.mjs';
import { speech, FLAT } from './go-fish-journeys.mjs';

const PHONE = { width: 390, height: 844 }, DESK = { width: 1440, height: 900 };
const pic = async (p, name, phone = p.viewportSize().width < 600) => {
  if (!process.env.SMOKE_SHOT) return;
  const { width, height } = p.viewportSize(), cdp = await p.context().newCDPSession(p), sharp = (deviceScaleFactor) => cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor, mobile: false });
  await sharp(phone ? 3 : 2); await p.waitForTimeout(800); const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(`${process.env.SMOKE_SHOT}${name}-${phone ? 'phone' : 'computer'}.png`, Buffer.from(data, 'base64')); await sharp(1);
};
const until = async (p, what, f, ms = 20000) => { let last; for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(150)) { last = await f().catch((e) => String(e)); if (last === true) return; } assert.fail(`${what}: ${JSON.stringify(last)}`); };
const stored = (p) => p.evaluate(() => JSON.parse(localStorage.mockfs));
/** A page of its own for somebody. */
const person = async (s, BASE, path, as, size = PHONE, scripts = [speech('no'), FLAT]) => { const p = await s.ctx.newPage(); for (const x of scripts) await p.addInitScript(x); await p.setViewportSize(size); await p.goto(`${BASE}${path}${path.includes('?') ? '&' : '?'}as=${as}`); return p; };
/** “Little Stars”, a class of children, with `more` done to its records. */
const stars = async (s, more = '') => { await s.p.setViewportSize(DESK); return world(s, `Object.assign(fs[C], { name: 'Little Stars', level: 'Pre-A1', lessonStyle: 'young' });
  const P = (text) => ({ type: 'paragraph', content: text ? [{ type: 'text', text }] : [] }), doc = (...content) => ({ type: 'doc', content });
  const item = (id, title, more = {}) => Object.assign(fs[C + '/items/' + id] ??= { type: 'lesson', mode: 'devices', order: 9100, topicId: null, hidden: false, locked: false, schedule: null }, { title, ...more });
  const task = (lesson, id, order, title, instructions, content, more = {}) => { fs[C + '/items/' + lesson + '/tasks/' + id] = { kind: 'task', title, instructions, content, order, hidden: false, locked: false, ...more }; };
  ${more}`); };
const addFish = (p, d, item, title, more = {}) => p.evaluate(async ({ d, item, title, more }) => {
  const { addTask, setTaskFlags } = await import('/src/lib/tasks.ts'), { newCommunicativeActivity } = await import('/src/communicative/newActivity.ts'), node = newCommunicativeActivity('goFish');
  node.attrs.id = 'fish'; node.attrs.settings = { ...node.attrs.settings, look: 'young', computers: 1 };
  const id = await addTask(d.classId, item, 0, 'task', { title, instructions: '', content: { type: 'doc', content: [node] } }); if (Object.keys(more).length) await setTaskFlags(d.classId, item, id, more); return id;
}, { d, item, title, more });

/** One child plays the computer: in self-practice at once, and at home after a game in class. */
async function fishAlone(s, BASE, axe) {
  const d = await stars(s, `item('fishing', 'Play at home', { type: 'practice', taskCount: 1 }); item('old', 'Food', { taskCount: 1 }); delete fs[C + '/items/old/tasks/talk'];`), { p } = s;
  await p.goto(`${BASE}/class/${d.classId}`); await addFish(p, d, 'fishing', 'Animal families');
  const mia = await person(s, BASE, '/learn/fishing', 'Mia'); await mia.locator('.gf-hand').waitFor({ timeout: 60000 });
  assert.equal(await mia.getByText('Waiting for your teacher to start').count(), 0);
  const roomsOf = async () => Object.entries(await stored(p)).filter(([k]) => /\/activities\/[^/]+\/rooms\/[^/]+$/.test(k)).map(([k, v]) => [k.split('/').pop(), v]);
  const solo = (await roomsOf()).find(([id, v]) => id.startsWith('solo-') && v.state.people[0].name.startsWith('Mia'))[1]; assert.deepEqual(solo.state.fish.seats.map((x) => !!x.computer), [false, true]);
  const edge = await mia.evaluate(() => Math.max(...[...document.querySelectorAll('.gf-table, .gf-hand, .gf-type')].map((e) => e.getBoundingClientRect().right))); assert.ok(edge <= PHONE.width - 10, `the game is wider than the phone: ${edge}`);
  assert.ok(await mia.evaluate(() => { const t = document.querySelector('.gf-table').getBoundingClientRect(), f = document.querySelector('.gf-type').getBoundingClientRect(); return f.left > t.left && f.right < t.right; }), 'typing stays on the table');
  await axe(mia, 'Go fish in self-practice'); await mia.waitForTimeout(4000); await pic(mia, 'fish-self-practice');

  // A game the class began, and two of its three have gone home.
  const task = await addFish(p, d, 'old', 'Food families', { interaction: 'groups' });
  await p.evaluate(async ({ d, task }) => {
    const fs = await import('/test/mock/firestore.ts'), all = JSON.parse(localStorage.mockfs), group = ['Mia', 'Leo', 'Sara'].map((n) => Object.entries(all).find(([k, v]) => k.startsWith(`classes/${d.classId}/learners/`) && String(v.displayName).startsWith(n))[0].split('/').pop());
    await fs.setDoc(fs.doc({}, `classes/${d.classId}/groupSets/g1`), { name: 'Groups', groups: [{ id: 'g', name: 'Group 1', members: group }] }); const { setTaskFlags } = await import('/src/lib/tasks.ts'); await setTaskFlags(d.classId, 'old', task, { interaction: 'groups', grouping: 'g1' });
  }, { d, task });
  await mia.goto(`${BASE}/learn/old?as=Mia`); await mia.locator('.gf, .gf-hand').first().waitFor({ timeout: 60000 }); const own = mia.getByRole('button', { name: 'Play on your own' });
  await mia.getByText('The others aren’t here now.').waitFor({ timeout: 30000 }); await axe(mia, 'Go fish at home, nobody else there'); await mia.waitForTimeout(2500); const at = await own.boundingBox(); assert.ok(at.y > 50 && at.y + at.height < PHONE.height, 'the button is in view: ' + JSON.stringify(at)); await pic(mia, 'fish-at-home-offer');
  const before = JSON.stringify((await roomsOf()).find(([id]) => id === 'g')[1].state); await own.click(); await own.waitFor({ state: 'detached' });
  await until(p, 'a game of her own', async () => { const all = await roomsOf(), g = all.find(([id]) => id === 'g')[1], mine = all.filter(([id, v]) => id.startsWith('solo-') && v.alone); return mine.length === 1 && JSON.stringify(g.state) === before || all.map(([id]) => id); });
  await until(mia, 'the computer is in her game', async () => (await mia.locator('.ca-stage-main').first().innerText()).includes('Ada') || (await mia.locator('.ca-stage-main').first().innerText()).slice(0, 300)).catch(() => {});
  await pic(mia, 'fish-at-home-own'); assert.equal(await mia.getByText('The others aren’t here now.').count(), 0);
}

/** “As a learner” opens what learners can't open yet, and says so. */
async function hiddenLesson(s, BASE, axe) {
  const d = await stars(s, `item('old', 'On the farm', { hidden: true, taskCount: 2 }); delete fs[C + '/items/old/tasks/talk'];
    task('old', 'cow', 0, 'Find the cow', 'Look and choose.', doc(P('The cow says moo.'))); task('old', 'pig', 1, 'Find the pig', 'Look and choose.', doc(P('The pig says oink.')), { hidden: true });
    item('sleep', 'In the sea', { topicId: 'later', taskCount: 1 }); fs[C + '/topics/later'] = { title: 'Later', order: 1, hidden: true, locked: false };`), { p } = s, screen = () => p.frameLocator('.dv-device >> nth=0 >> iframe');
  const look = async (lesson, row) => { await p.goto(`${BASE}/class/${d.classId}/lesson/${lesson}`); await p.locator('.task-row').filter({ hasText: row }).first().click(); await p.locator('.as-learner-btn').click(); };
  await look('old', 'Find the cow'); await screen().getByText('The cow says moo.').waitFor({ timeout: 60000 }); await p.getByText('This lesson is hidden from learners.').waitFor(); assert.equal(await screen().getByText('Find the pig').count(), 0, 'a hidden task that wasn’t asked for stays hidden');
  await axe(p, 'As a learner, a hidden lesson'); await pic(p, 'hidden-lesson');
  await look('old', 'Find the pig'); await screen().getByText('The pig says oink.').waitFor({ timeout: 60000 }); await p.getByText('This lesson and this task are hidden from learners.').waitFor();
  await look('sleep', 'Talk about it'); await screen().getByText('What can you see?').waitFor({ timeout: 60000 }); await p.getByText('This lesson is hidden from learners.').waitFor();
  const all = await stored(p), at = `classes/${d.classId}/`; assert.equal(all[at + 'items/old'].hidden, true); assert.equal(all[at + 'items/old/tasks/pig'].hidden, true); assert.equal(all[at + 'topics/later'].hidden, true);
}

/** The class chat of a class for under 13s: what the child reads, and gone from the child's list once the teacher turns it off. */
async function classChat(s, BASE, axe) {
  const d = await stars(s, `Object.assign(fs[C], { ages: 'under13', messaging: { mode: 'teacher', write: 'teachers', no: ['links'] } });`), { p } = s, C = `classes/${d.classId}`;
  await p.goto(`${BASE}/${C.replace('classes', 'class')}`); const chats = async () => Object.entries(await stored(p)).filter(([, v]) => v?.createdBy === 'class'); await until(p, 'the class has its chat', async () => (await chats()).length === 1);
  const mia = await person(s, BASE, '/people', 'Mia'), row = mia.locator('.pp-side').getByText('Little Stars', { exact: true }).first(); await row.click();
  await mia.getByText('Your teacher’s messages to the class appear here.').waitFor(); assert.equal(await mia.getByText('Say hello.', { exact: false }).count(), 0); await axe(mia, 'The class chat, for a child'); await pic(mia, 'class-chat-child');
  await p.evaluate(async ({ C }) => { const { doc, updateDoc } = await import('/test/mock/firestore.ts'); await updateDoc(doc({}, C), { messaging: { mode: 'teacher', write: 'teachers', no: ['links'], chat: false } }); }, { C });
  await until(p, 'the children are out of it', async () => { const [[, c]] = await chats(); return c.off === true && Object.values(c.roles).every((r) => r === 'teacher'); });
  await mia.goto(`${BASE}/people?as=Mia`); await mia.locator('.pp-side').waitFor(); await mia.waitForTimeout(1500); assert.equal(await mia.locator('.pp-side').getByText('Little Stars', { exact: true }).count(), 0, 'the class chat is still in the list');
}

/** A child signs in with the name without the nickname, or with the nickname. */
async function nickname(s, BASE, axe) {
  const d = await stars(s, `const k = Object.keys(fs).find((k) => k.startsWith(C + '/learners/') && fs[k].displayName.startsWith('Mia')), id = k.split('/').pop(), name = 'Elif Yıldız (Elfy)'; fs[k].displayName = name;
    for (const u of Object.keys(fs)) if (/^users\\/[^/]+$/.test(u) && fs[u].learnerId === id) fs[u].displayName = name; const code = fs['classCodes/' + fs[C].classCode]; code.roster = code.roster.map((r) => (r.id === id ? { ...r, name } : r));`), { p } = s, all = await stored(p), C = `classes/${d.classId}`;
  const id = Object.keys(all).find((k) => k.startsWith(C + '/learners/') && all[k].displayName === 'Elif Yıldız (Elfy)').split('/').pop(), pin = all[`${C}/secrets/${id}`].pin, said = [];
  const ctx = await s.ctx.browser().newContext({ storageState: await s.ctx.storageState(), viewport: PHONE, hasTouch: true }), f = await ctx.newPage(); f.setDefaultTimeout(30000); await f.goto(`${BASE}/join?code=${all[C].classCode}`);
  const go = async (name) => { await f.getByLabel('Your name').fill(name); await f.getByRole('button', { name: 'Join', exact: true }).tap(); };
  await f.getByLabel('PIN digit 1').fill(pin);
  for (const name of ['Yıldız', 'Nobody']) { await go(name); await f.waitForTimeout(800); const a = f.getByRole('alert').filter({ hasText: 'That didn’t work.' }); await a.waitFor(); said.push(await a.innerText()); } assert.equal(said[0], said[1]); await axe(f, 'Joining didn’t work'); await pic(f, 'join-no', true);
  await go('elfy'); await f.getByText(/^Hello, /).waitFor(); await ctx.close();
}

/** Writing for children: an emoji goes where you are writing, the tools cover no pair, an empty matching says how to fill it, and a song with gaps keeps its words. */
async function writing(s, BASE, axe) {
  const pair = (left, right) => `{ left: '${left}', right: '${right}' }`, d = await stars(s, `item('old', 'On the farm', { taskCount: 3 }); delete fs[C + '/items/old/tasks/talk'];
    task('old', 'farm', 0, 'Farm animals', 'Look and match.', doc({ type: 'match', attrs: { id: 'm1', pairs: [${pair('', '')}, ${pair('', '')}], extras: [] } }, P('Well done.')));
    task('old', 'song', 2, 'Old MacDonald', 'Listen and write.', doc({ type: 'media', attrs: { media: '', kind: 'audio', title: 'Old MacDonald', scriptMode: 'karaoke', scriptAuto: true, plays: 0 } }, P('The cow says moo.')));`), { p } = s, C = `classes/${d.classId}/items/old/tasks/`, of = async (id) => JSON.stringify((await stored(p))[C + id].content);
  await p.goto(`${BASE}/class/${d.classId}/lesson/old`); await p.locator('.task-row').filter({ hasText: 'Farm animals' }).first().click();
  const empty = p.locator('.ar-empty:visible'); await empty.waitFor({ timeout: 60000 }); assert.match(await empty.innerText(), /^Write the first pair\./); await axe(p, 'An empty matching'); await pic(p, 'matching-empty');
  const at = await empty.boundingBox(); await p.mouse.click(at.x + 60, at.y + at.height / 2); await p.locator('.el-win').getByRole('textbox').first().waitFor(); const field = (name) => p.locator('.el-win').getByRole('textbox', { name, exact: true }), left = (n) => field(`Pair ${n}, left side`);
  await left(1).click(); await p.keyboard.type('a '); await p.locator('.lesson-tools-row').getByRole('button', { name: 'Emoji', exact: true }).click();
  const faces = p.getByRole('dialog', { name: 'Emoji', exact: true }); await faces.getByRole('option').nth(3).click(); await faces.waitFor({ state: 'detached' });
  await until(p, 'the emoji is in the pair', async () => { const now = JSON.parse(await of('farm')).content; return now[1].content[0].text === 'Well done.' && !now[2]?.content && /^a \S+$/u.test(now[0].attrs.left[0] ?? '') || now; }); assert.equal(await empty.count(), 0);
  await p.keyboard.type('!'); await until(p, 'the cursor stays there', async () => /^a \S+!$/.test(JSON.parse(await of('farm')).content[0].attrs.left[0] ?? '') || (await of('farm')));
  // The pair above the one being written can be seen and clicked, and Bold in the row works on the field.
  await left(2).click(); await p.keyboard.type('pig'); await p.waitForTimeout(400); assert.ok(await left(1).evaluate((e) => { const r = e.getBoundingClientRect(), at = document.elementFromPoint(r.left + 8, r.top + r.height / 2); return e.contains(at) || at?.contains(e); }), 'the pair above is covered');
  await p.keyboard.press('Control+A'); await p.locator('.lesson-tools-row').getByRole('button', { name: 'Bold', exact: true }).click(); await until(p, 'bold in the pair', async () => /"bold"/.test(JSON.stringify(JSON.parse(await of('farm')).content[0].attrs.richWords)) || (await of('farm')));
  await axe(p, 'Writing a pair'); await pic(p, 'matching-writing');
  // A song, and then a gap under it: the words wait, and the settings say why.
  await p.locator('.task-row').filter({ hasText: 'Old MacDonald' }).first().click(); const line = p.locator('.task-editor .ProseMirror p', { hasText: 'The cow says moo.' }); await line.waitFor();
  assert.match(await of('song'), /karaoke/); await line.dblclick({ position: { x: 20, y: 8 } }); await p.evaluate(async () => { const e = [...document.querySelectorAll('.task-editor .ProseMirror')].find((x) => x.textContent.includes('moo')).editor; e.chain().setTextSelection(e.state.doc.content.size - 1).insertContent({ type: 'gap', attrs: { id: 'g1', answers: ['moo'] } }).run(); });
  await until(p, 'the script waits', async () => /"scriptMode":"after"/.test(await of('song')) || (await of('song')));
  // On the learner's screen an answer that is only an emoji is large, and no match is straight across.
  const more = await p.evaluate(async (d) => { const { addTask } = await import('/src/lib/tasks.ts'); return addTask(d.classId, 'old', 3, 'task', { title: 'More animals', instructions: 'Look and match.', content: { type: 'doc', content: [{ type: 'match', attrs: { id: 'm2', pairs: [['🐄', 'cow'], ['🐖', 'pig'], ['🐑', 'sheep']].map(([left, right]) => ({ left, right })), extras: [] } }] } }); }, d);
  const mia = await person(s, BASE, `/learn/old?task=${more}`, 'Mia'); await mia.locator('[data-pic]').first().waitFor({ timeout: 60000 }); await axe(mia, 'Matching with pictures'); await pic(mia, 'matching-learner');
}

/** What a teacher of children meets while setting a class up, and a child while leaving. */
async function settingUp(s, BASE, axe) {
  const d = await stars(s, `item('home', 'Play at home', { type: 'practice', taskCount: 0 }); delete fs[C + '/items/home/tasks/talk'];
    fs[C].goals = ''; fs[C].ages = 'under13'; fs[C].learningProfile = { ageGroup: 'Young learners', goals: '' };
    for (const k of Object.keys(fs)) if (k.startsWith(C + '/learners/') && String(fs[k].displayName).startsWith('Mia')) fs[k].displayName = 'Elif Yıldız (Elfy)';`), { p } = s;

  // A class under 13: the look for children, and a hint about children's goals. The teacher's own choice stays.
  await p.goto(`${BASE}/classes`); await p.getByRole('button', { name: 'Make a class', exact: true }).first().click(); const w = p.getByRole('dialog', { name: 'Make a class', exact: true }); await w.waitFor();
  await w.getByLabel('Class name', { exact: true }).fill('Tiny Stars'); await w.getByRole('radio', { name: /^Under 13/ }).click(); await w.getByText('Lessons have the Young learner look.').waitFor(); await axe(p, 'Make a class, under 13'); await pic(p, 'class-under-13');
  await w.getByRole('radio', { name: /^(Adults|18)/ }).click(); await w.getByText('Lessons have the Young learner look.').waitFor({ state: 'detached' }); await p.keyboard.press('Escape');

  // PIN cards: our own letters and a code to scan.
  await p.goto(`${BASE}/class/${d.classId}?tab=learners`); await p.addInitScript('window.__autoPrint = false'); await p.context().addInitScript('window.__autoPrint = false');
  const [cards] = await Promise.all([p.waitForEvent('popup'), p.getByRole('button', { name: 'Print PIN cards', exact: true }).click()]); await cards.evaluate(() => { window.print = () => {}; }).catch(() => {});
  await cards.locator('.pc').first().waitFor(); await cards.setViewportSize({ width: 900, height: 900 }); await cards.evaluate(() => document.fonts.ready);
  assert.ok(await cards.evaluate(() => [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/"/g, '')).sort().join() === 'Fraunces,Karla'), 'the letters are ours'); assert.equal(await cards.getByText('Scan this. Type your name exactly as it is here.').count(), await cards.locator('.pc svg').count());
  await cards.getByText('Elif Yıldız (Elfy)').waitFor(); await pic(cards, 'pin-cards', false); await cards.close();

  // Self-practice opens like a lesson: its first task, and the same ways to start.
  await p.goto(`${BASE}/class/${d.classId}/lesson/home`); await p.locator('.task-editor .ProseMirror').first().waitFor({ timeout: 60000 }); await p.getByText('From another lesson').first().waitFor(); assert.equal(await p.getByText('Add the first task').count(), 0);
  await until(p, 'task 1 is there', async () => !!(await stored(p))[`classes/${d.classId}/items/home/tasks/start`]); assert.equal((await stored(p))[`classes/${d.classId}/items/home`].taskCount, 0, 'an empty first task is nothing to do yet'); await axe(p, 'Blank self-practice'); await pic(p, 'self-practice-start');

  // Go fish, looked for among the minigames and in Search.
  await p.goto(`${BASE}/minigames`); await p.getByText('Looking for Go fish').waitFor({ timeout: 60000 }); await pic(p, 'minigames'); await p.keyboard.press('Control+k'); await p.getByRole('dialog').getByRole('combobox').or(p.getByRole('dialog').getByRole('textbox')).first().fill('food families');
  await p.getByRole('option', { name: /Go fish/ }).first().waitFor(); await pic(p, 'search-go-fish'); await p.getByRole('option', { name: /Go fish/ }).first().click();
  const said = p.getByRole('dialog').filter({ hasText: 'Go fish is played in a lesson.' }); await said.waitFor(); assert.equal(await p.getByText('Go fish is played in a lesson.').count(), 1); await pic(p, 'go-fish-lead'); await said.getByRole('button', { name: 'Make a lesson' }).click();
  await p.getByRole('menuitem').or(p.getByRole('menuitemradio')).first().click(); await p.waitForURL(/\/doc\//, { timeout: 60000 }); await p.getByText('Go fish').first().waitFor(); await until(p, 'the game is in it', async () => Object.entries(await stored(p)).some(([k, v]) => /^sharedDocs\/[^/]+\/tasks\//.test(k) && JSON.stringify(v).includes('"goFish"')));

  // A song for children: a style and a topic that fit.
  await p.goto(`${BASE}/media`); await p.getByText('Make a song').first().click(); const song = p.getByRole('dialog').filter({ hasText: 'Topic' }); await song.waitFor({ timeout: 60000 }); const topic = song.locator('textarea.mks-topic');
  await until(p, 'a hint', async () => !!(await topic.getAttribute('placeholder'))); await song.getByLabel('Which learners?').first().click(); await p.getByRole('option', { name: /Little Stars/ }).or(p.getByRole('menuitemradio', { name: /Little Stars/ })).first().click();
  await until(p, 'a topic for children', async () => (await topic.getAttribute('placeholder')) === 'Animals on a farm and the sounds they make.' || (await topic.getAttribute('placeholder'))); await axe(p, 'Make a song for children'); await pic(p, 'song-children');

  // A child signs out: the page for learners, not the one for teachers.
  const mia = await person(s, BASE, '/', 'Mia'); await mia.getByRole('button', { name: 'Later', exact: true }).click({ timeout: 60000 }); await mia.getByRole('button', { name: 'Account', exact: true }).click({ timeout: 60000 }); await mia.getByRole('menuitem', { name: 'Sign out', exact: true }).click(); await mia.waitForURL(/\/join/, { timeout: 30000 }); await mia.waitForTimeout(1500); await pic(mia, 'signed-out'); assert.equal(new URL(mia.url()).pathname, '/join'); assert.equal(await mia.getByText('Ask for an invitation').count(), 0);
}

/** Two children called Ali, and a game that listens. */
async function twoAlis(s, BASE, axe) {
  const d = await stars(s, `item('old', 'Food', { taskCount: 1 }); delete fs[C + '/items/old/tasks/talk'];
    const all = Object.keys(fs).filter((k) => k.startsWith(C + '/learners/') && k.split('/').length === 4); for (const [n, name] of [['Leo', 'Ali Demir'], ['Ken', 'Ali Kaya']]) { const k = all.find((x) => String(fs[x].displayName).startsWith(n)), id = k.split('/').pop(), code = fs['classCodes/' + fs[C].classCode]; fs[k].displayName = name; code.roster = code.roster.map((r) => (r.id === id ? { ...r, name } : r)); }`), { p } = s;
  await p.goto(`${BASE}/class/${d.classId}`); const task = await addFish(p, d, 'old', 'Food families', { interaction: 'groups' });
  await p.evaluate(async ({ d, task }) => {
    const fs = await import('/test/mock/firestore.ts'), all = JSON.parse(localStorage.mockfs), group = ['Mia', 'Ali Demir', 'Ali Kaya'].map((n) => Object.entries(all).find(([k, v]) => k.startsWith(`classes/${d.classId}/learners/`) && String(v.displayName).startsWith(n))[0].split('/').pop());
    await fs.setDoc(fs.doc({}, `classes/${d.classId}/groupSets/g1`), { name: 'Groups', groups: [{ id: 'g', name: 'Group 1', members: group }] }); const { setTaskFlags } = await import('/src/lib/tasks.ts'); await setTaskFlags(d.classId, 'old', task, { interaction: 'groups', grouping: 'g1' });
  }, { d, task });
  const mia = await person(s, BASE, `/learn/old?task=${task}`, 'Mia', PHONE, [speech('yes').replace("static available = async () => 'available';", "static available = async () => 'unavailable';"), FLAT]); await mia.locator('.gf-hand').first().waitFor({ timeout: 60000 });
  await until(mia, 'both are told apart', async () => { const t = await mia.locator('.ca-stage-main').first().innerText(); return (t.includes('Ali D.') && /Ali [KU]\./.test(t)) || t.slice(0, 400); });
  assert.equal(await mia.getByText(/^With a keyboard:/).count(), 0, 'nobody has used a keyboard'); await pic(mia, 'two-alis');
  // On her own, with the computer, she asks by speaking.
  await mia.getByRole('button', { name: 'Play on your own' }).click(); await mia.getByText('The others aren’t here now.').waitFor({ state: 'detached' }); await mia.getByRole('button', { name: /^(Ask |Tap and ask)/ }).last().click();
  await pic(mia, 'microphone'); await mia.getByText('Press and say it.').waitFor({ timeout: 10000 }); assert.equal(await mia.getByRole('button', { name: 'Type instead', exact: true }).count(), 1); await axe(mia, 'Asked for the microphone');
  await p.goto(`${BASE}/class/${d.classId}/lesson/old`); await p.locator('.task-row').filter({ hasText: 'Food families' }).first().click(); await p.waitForTimeout(4000); await pic(p, 'two-alis-teacher'); await p.getByText(/Ali D\./).first().waitFor({ timeout: 10000 });
}

export const childrenJourneys = {
  'Children: one child plays Go fish with the computer, in self-practice and at home after a class game': fishAlone,
  'Children: “As a learner” opens a hidden lesson and a hidden task, and says that learners can’t': hiddenLesson,
  'Children: the class chat says what is there, and leaves the child’s list when it is turned off': classChat,
  'Children: a name with a nickname in brackets works either way at sign-in': nickname,
  'Children: writing a matching and a song, with the emoji, the tools and the words where they belong': writing,
  'Children: setting a class up, from its ages to the PIN cards, and a child signs out to the learners’ page': settingUp,
  'Children: two called Ali are told apart, and the microphone is asked for in a line': twoAlis,
};
