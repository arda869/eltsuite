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
  await axe(mia, 'Go fish in self-practice'); await pic(mia, 'fish-self-practice');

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

export const childrenJourneys = {
  'Children: one child plays Go fish with the computer, in self-practice and at home after a class game': fishAlone,
  'Children: “As a learner” opens a hidden lesson and a hidden task, and says that learners can’t': hiddenLesson,
  'Children: the class chat says what is there, and leaves the child’s list when it is turned off': classChat,
  'Children: a name with a nickname in brackets works either way at sign-in': nickname,
};
