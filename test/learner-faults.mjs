// Faults a learner met on an old phone, and a new PIN for a learner who chose their own: journeys of test/smoke.mjs.
import assert from 'node:assert/strict';
import { speakingMic } from './voice-mic.mjs';
import { learner, lesson, teach } from './rooms-journeys.mjs';

const until = async (p, what, f, ms = 20000) => { for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(200)) if (await f().catch(() => false)) return; assert.fail(what); };
const pic = async (p, name) => { if (process.env.SMOKE_SHOTS) { await p.waitForTimeout(500); await p.screenshot({ path: `${process.env.SMOKE_SHOTS}/${name}.png` }); } };
const read = (p, path) => p.evaluate((k) => JSON.parse(localStorage.mockfs)[k], path);
const change = (p, path, d) => p.evaluate(async ([path, d]) => { const { doc, updateDoc } = await import('/test/mock/firestore.ts'); await updateDoc(doc({}, path), d); }, [path, d]);
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }, DESK = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };
/** A device of its own, with everything as it is now in the class. `as`: who is signed in there; '' for nobody. */
const device = async (s, BASE, kind, as) => {
  const ctx = await s.ctx.browser().newContext({ storageState: await s.ctx.storageState(), ...kind }), p = await ctx.newPage(); p.setDefaultTimeout(30000);
  if (as) { await p.goto(`${BASE}/dev.html?as=${as}`); await p.waitForFunction(() => window.__mockDone && !!sessionStorage.getItem('mockuid')); await p.evaluate(() => sessionStorage.setItem(`ll.pictureLater:${sessionStorage.mockuid}`, '1')); }
  return p;
};
const calm = async (p) => { await p.getByRole('button', { name: 'Later', exact: true }).tap({ timeout: 2500 }).catch(() => {}); };

// A learner who chose their own PIN forgets it: the teacher gives a new one, never sees the old one, and the learner is told.
async function newPin(s, BASE, axe) {
  const { p, demo: d } = s, C = `classes/${d.classId}`;
  const { learnerId, uid, code } = await p.evaluate(({ C }) => {
    const fs = JSON.parse(localStorage.mockfs), users = JSON.parse(localStorage.mockauth), [path, mia] = Object.entries(fs).find(([k, v]) => /^users\/[^/]+$/.test(k) && v.role === 'learner' && v.displayName === 'Mia Chan'), uid = path.slice(6);
    fs[C].name = 'B1 Evening'; fs[`${C}/secrets/${mia.learnerId}`] = { own: true, kind: 'pin', at: Date.now() }; users[uid].password = `${fs[C].classCode}#4826`;
    for (const v of Object.values(fs)) if (v.title === 'Pack test') v.title = 'Around the world';
    localStorage.mockfs = JSON.stringify(fs); localStorage.mockauth = JSON.stringify(users); return { learnerId: mia.learnerId, uid, code: fs[C].classCode };
  }, { C });
  const T = await device(s, BASE, DESK, 'teacher'); await T.goto(`${BASE}/class/${d.classId}?tab=learners`);
  const row = T.locator('.lr-row', { hasText: 'Mia Chan' }); await row.getByText('Chose their own PIN').waitFor(); await row.getByRole('button', { name: 'More for Mia Chan' }).click();
  const give = T.getByRole('menuitem', { name: /^Give a new PIN/ }); await give.waitFor(); assert.ok(await give.isEnabled(), 'a new PIN can’t be given'); await pic(T, 'pin-1-teacher-menu');
  await give.click(); const sure = T.getByText('The PIN that Mia chose will stop working. We’ll tell Mia that you gave them a new PIN, and they can choose their own again.'); await sure.waitFor(); await axe(T, 'A new PIN for a learner who chose their own'); await pic(T, 'pin-2-confirm');
  assert.equal((await read(T, `${C}/secrets/${learnerId}`)).own, true, 'it changed before the teacher said so'); await T.getByRole('button', { name: 'Give a new PIN', exact: true }).click();
  await row.locator('.lr-pin b').waitFor(); const pin = (await row.locator('.lr-pin b').innerText()).trim(); assert.match(pin, /^\d{4}$/); await pic(T, 'pin-3-new-pin');
  assert.deepEqual(await read(T, `${C}/secrets/${learnerId}`), { pin }); assert.ok((await read(T, `users/${uid}`)).newPin, 'the learner isn’t told'); assert.doesNotMatch(await T.locator('body').innerText(), /4826/);
  // A phone with the class as it is now: the old PIN is refused, and the new one opens the class.
  const ctx = await s.ctx.browser().newContext({ storageState: await T.context().storageState(), ...PHONE }), f = await ctx.newPage(); f.setDefaultTimeout(30000); await T.context().close();
  await f.goto(`${BASE}/join?code=${code}`); await f.getByLabel('Your name').fill('Mia Chan'); await f.getByLabel('PIN digit 1').fill('4826'); await f.getByRole('button', { name: 'Join', exact: true }).tap();
  await f.getByRole('alert').getByText('That didn’t work.').waitFor(); await f.reload(); await f.getByLabel('Your name').fill('Mia Chan'); await f.getByLabel('PIN digit 1').fill(pin); await pic(f, 'pin-4-sign-in'); await f.getByRole('button', { name: 'Join', exact: true }).tap();
  const line = f.locator('.new-pin'); await line.getByText('Your teacher gave you a new PIN.').waitFor(); await calm(f); await axe(f, 'A learner with a new PIN from the teacher'); await pic(f, 'pin-5-learner-told');
  assert.ok(await f.evaluate(() => document.documentElement.scrollWidth) <= 391, 'the line is too wide for a phone');
  await line.getByRole('button', { name: 'Choose my own PIN' }).tap(); const w = f.getByRole('dialog', { name: 'Change how I sign in' }); await w.getByText('If you forget it, your teacher can give you a new PIN.', { exact: false }).waitFor();
  await w.getByLabel('Your current PIN or password').fill(pin); await w.getByLabel('New PIN (4 numbers)').fill('7391'); await w.getByLabel('Type it again').fill('7391'); await pic(f, 'pin-6-own-again'); await w.getByRole('button', { name: 'Save', exact: true }).tap();
  await w.getByText('Done. Next time, sign in with your new PIN.').waitFor(); await w.getByRole('button', { name: 'Done', exact: true }).tap(); await line.waitFor({ state: 'detached' });
  assert.equal((await read(f, `${C}/secrets/${learnerId}`)).own, true); assert.ok(!(await read(f, `users/${uid}`)).newPin); await ctx.close();
}

/** Work in the class: a practice to write in and others with one question, as the teacher would have made them. */
const practices = (p, d, list) => p.evaluate(({ d, list }) => {
  const fs = JSON.parse(localStorage.mockfs), base = fs[`classes/${d.classId}/items/${d.itemId}`], C = `classes/${d.classId}`; fs[C].name = 'B1 Evening'; for (const v of Object.values(fs)) if (v.title === 'Pack test') v.title = 'Around the world';
  for (const [n, { id, ...x }] of list.entries()) {
    fs[`${C}/items/${id}`] = { ...base, type: 'practice', title: id, order: 50 + n, hidden: false, locked: false, taskCount: 1, schedule: null, due: null, ...x };
    fs[`${C}/items/${id}/tasks/t-${id}`] = { kind: 'task', title: 'Write a postcard', instructions: 'Write to a friend about a trip.', order: 0, hidden: false, locked: false, content: { type: 'doc', content: [{ type: 'writing', attrs: { id: 'w1', minWords: 0 } }] } };
    fs[`${C}/items/${id}/tasks/t-${id}/private/key`] = { w1: { kind: 'writing', model: '' } };
  }
  localStorage.mockfs = JSON.stringify(fs);
}, { d, list });
const uidOf = (p, name) => p.evaluate((n) => Object.entries(JSON.parse(localStorage.mockfs)).find(([k, v]) => /^users\/[^/]+$/.test(k) && v.role === 'learner' && v.displayName === n)[0].slice(6), name);
// A page that slides in over the one before is there once it stands still (html[data-slide], src/lib/pageSlide.ts): on its way, nothing is on top but the slide.
const inFoot = (f) => f.locator('html:not([data-slide])').waitFor().then(() => f.evaluate(() => { const b = document.querySelector('.foot-send'), r = b?.getBoundingClientRect(); return !!r && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth && b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); }));

// The teacher asks for corrections: To do has them until they are sent, one button sends them, and nothing says finished before.
async function corrections(s, BASE, axe) {
  const { p, demo: d } = s, id = 'postcard', answer = `classes/${d.classId}/answers/t-${id}_`; await practices(p, d, [{ id, title: 'Postcards from a trip' }]);
  const f = await device(s, BASE, PHONE, 'Mia'), uid = await uidOf(f, 'Mia Chan'), send = f.getByRole('button', { name: 'Send my corrections', exact: true });
  await f.goto(`${BASE}/learn/${id}`); await f.getByPlaceholder('Write your answer here').fill('Dear Sam, yesterday we go to the beach. The food was great.'); await f.getByRole('button', { name: 'Hand in', exact: true }).tap();
  await until(f, 'the writing isn’t handed in', async () => (await read(f, answer + uid))?.checked);
  await f.evaluate(async ({ c, t, uid }) => { const { setCorrection } = await import('/src/lib/tasks.ts'); await setCorrection(c, t, uid, 'w1', { status: 'open', before: 'Dear Sam, yesterday we go to the beach. The food was great.', at: Date.now() }); }, { c: d.classId, t: `t-${id}`, uid });
  // On Home, and still there once it has been opened.
  await f.goto(`${BASE}/`); await calm(f); const row = f.locator('.todo-item.is-back'); await row.getByText('Correct your writing').waitFor(); assert.match(await row.innerText(), /Postcards from a trip[\s\S]*Not sent yet/); await axe(f, 'Home with writing to correct');
  await row.scrollIntoViewIfNeeded(); await pic(f, 'fault-2-home-to-do'); await row.getByRole('link', { name: 'Correct your writing' }).tap(); await send.waitFor();
  assert.ok(await inFoot(f), 'Send my corrections is off the screen'); assert.equal(await send.count(), 1); await f.getByText('Your corrections are not sent yet.').waitFor();
  for (const name of ['Finish', 'Do it again', 'Hand in']) assert.equal(await f.getByRole('button', { name, exact: true }).count(), 0, `“${name}” competes with sending`);
  await f.goto(`${BASE}/`); await row.waitFor(); await row.getByRole('link', { name: 'Correct your writing' }).tap(); await send.waitFor();
  const box = f.getByRole('textbox', { name: /answer|writing/i }).or(f.getByPlaceholder('Write your answer here')).first(); await box.fill('Dear Sam, yesterday we went to the beach. The food was great.'); await f.waitForTimeout(600); assert.ok(await inFoot(f)); await axe(f, 'Writing to correct'); await pic(f, 'fault-1-send-my-corrections');
  // Leaving without sending says so; staying keeps the page, leaving keeps the row on Home.
  const back = f.locator('.pho-back, .topbar a[href]').first(); await back.tap(); const sure = f.getByText('Your corrections are not sent yet. What you wrote is saved, and you can send it later.', { exact: false }); await sure.waitFor(); await pic(f, 'fault-1-leaving-without-sending');
  await f.getByRole('button', { name: 'Stay here', exact: true }).tap(); await send.waitFor(); await back.tap(); await sure.waitFor(); await f.getByRole('button', { name: 'Leave', exact: true }).tap(); await send.waitFor({ state: 'detached' });
  await f.goto(`${BASE}/learn/${id}?end`); await f.waitForTimeout(1500); assert.doesNotMatch(await f.locator('body').innerText(), /Well done/, 'the end says finished');
  await f.goto(`${BASE}/`); await row.getByRole('link', { name: 'Correct your writing' }).tap(); await send.tap(); await until(f, 'the corrections aren’t sent', async () => (await read(f, answer + uid)).corrections.w1.status === 'resubmitted'); await send.waitFor({ state: 'detached' });
  await f.goto(`${BASE}/`); await f.getByText('Hello, Mia').waitFor(); await f.waitForTimeout(1500); assert.equal(await row.count(), 0, 'To do still has what was sent'); await f.context().close();
}

// Home: everything not done, dated first; what is finished is not to do, also when it was late. Back from a self-practice is its list.
async function selfPractice(s, BASE, axe) {
  const { p, demo: d } = s, DAY = 864e5, now = Date.now(); await practices(p, d, [{ id: 'nodate', title: 'Words for the kitchen' }, { id: 'later', title: 'Past simple', due: now + 5 * DAY }, { id: 'soon', title: 'Booking a room', due: now + 2 * DAY }, { id: 'late', title: 'A letter home', due: now - 2 * DAY }]);
  const f = await device(s, BASE, PHONE, 'Mia'), uid = await uidOf(f, 'Mia Chan'), titles = () => f.locator('.todo-item .title').allInnerTexts(), mine = ['A letter home', 'Booking a room', 'Past simple', 'Words for the kitchen'];
  const all = async () => { await f.goto(`${BASE}/`); await calm(f); await f.locator('.todo-item').first().waitFor(); await f.waitForTimeout(1200); const more = f.getByRole('button', { name: /^Show all \d/ }); if (await more.count()) await more.tap(); return [await f.locator('.ll-next, .next-up, main').first().innerText(), (await titles()).filter((t) => mine.includes(t))]; };
  let [page, list] = await all(); assert.deepEqual(list.slice(-3), ['Booking a room', 'Past simple', 'Words for the kitchen'], 'To do: ' + list); assert.match(page, /A letter home/);
  await axe(f, 'Home with everything to do');
  await change(f, `classes/${d.classId}`, { name: 'B1 Evening' });
  await f.evaluate(async ({ c, uid }) => { const { doc, setDoc } = await import('/test/mock/firestore.ts'); await setDoc(doc({}, `classes/${c}/answers/t-late_${uid}`), { itemId: 'late', taskId: 't-late', uid, learnerUid: uid, learnerId: JSON.parse(localStorage.mockfs)[`users/${uid}`].learnerId, responses: { w1: 'Dear Mum' }, checked: true, score: 0, max: 0, updatedAt: Date.now() }); }, { c: d.classId, uid });
  [page, list] = await all(); assert.ok(!list.includes('A letter home'), 'finished late work is still to do'); assert.match(list.join() + page, /Booking a room/);
  // The Self-practice list has the day, and Back from one of them is that list.
  await f.goto(`${BASE}/?show=lessons&part=self`); const row = f.locator('.lh-row, li, a', { hasText: 'Booking a room' }).last(); await row.waitFor(); await f.locator('.lh-due').first().waitFor(); await axe(f, 'The Self-practice list');
  await f.getByRole('link', { name: /Booking a room/ }).first().tap(); await f.waitForURL(/\/learn\/soon/); await f.getByPlaceholder('Write your answer here').waitFor(); await f.locator('.pho-back, .topbar a[href]').first().tap(); await f.waitForURL(/part=self/); await f.getByText('Past simple').first().waitFor(); await f.context().close();
}

const WORDS = [['coast', 'the land next to the sea'], ['ticket', 'a paper that lets you travel'], ['luggage', 'the bags you take on a trip'], ['journey', 'going from one place to another']];
/** The set in the class as a teacher gives it, answered with the meaning ('back') or the word ('front'). */
const give = (p, d, id, title, ask) => p.evaluate(({ d, id, title, ask, WORDS }) => {
  const fs = JSON.parse(localStorage.mockfs); fs[`classes/${d.classId}`].name = 'B1 Evening'; for (const v of Object.values(fs)) if (v.title === 'Pack test') v.title = 'Around the world';
  fs[`classes/${d.classId}/items/${id}`] = { topicId: null, type: 'flashcards', title, order: 60, hidden: false, locked: false, createdAt: Date.now(), deckUse: { ways: ['flashcards', 'learn', 'write'], who: 'individual', ask, done: { k: 'known' } },
    deck: { setId: `deck-${id}`, title, cfg: { fields: [{ id: 'word', name: 'Front', type: 'text' }, { id: 'meaning', name: 'Back', type: 'text' }], front: ['word'], back: ['meaning'], look: { style: 'classic', font: 'serif', size: 'm', pic: 'top', align: 'center' }, answers: 'whole' }, cards: WORDS.map(([word, meaning], i) => ({ id: `c${i}`, order: i, f: { word, meaning } })), copiedAt: Date.now() } };
  localStorage.mockfs = JSON.stringify(fs);
}, { d, id, title, ask, WORDS });

// What a flashcard asks for is what it wants, both ways round; cards to review today are on Home and on the set's page.
async function cards(s, BASE, axe) {
  const { p, demo: d } = s; await give(p, d, 'travel', 'On the road', 'back'); await give(p, d, 'trip', 'Words for a trip', 'front');
  const f = await device(s, BASE, PHONE, 'Mia'), uid = await uidOf(f, 'Mia Chan'), word = new Map(WORDS), meaning = new Map(WORDS.map(([a, b]) => [b, a]));
  for (const id of ['travel', 'trip']) {
    await f.goto(`${BASE}/learn/${id}`); await f.locator('.st-mode:has(strong:text-is("Write"))').tap(); await f.locator('.fl-q').waitFor(); const shown = (await f.locator('.fl-hint-m').innerText()).trim(), head = await f.locator('.fl-q-k').innerText();
    assert.equal(head, word.has(shown) ? 'Write the meaning' : 'Write the word', `“${shown}” is shown with “${head}”`); if (word.has(shown)) await pic(f, 'fault-3-write-the-meaning'); await axe(f, 'Write');
    await f.getByLabel('Your answer').fill(word.get(shown) ?? meaning.get(shown)); await f.getByRole('button', { name: 'Check', exact: true }).tap(); await f.locator('.fl-said', { hasText: 'Right' }).waitFor();
    // Learn: choosing says the same of what it wants.
    await f.goto(`${BASE}/learn/${id}`); await f.locator('.st-mode:has(strong:text-is("Learn"))').tap(); await f.locator('.fl-q').waitFor(); const q = (await f.locator('.fl-ask, .fl-hint-m').first().innerText()).trim(); assert.match(await f.locator('.fl-q-k').innerText(), word.has(q) ? /the meaning$/ : /the word$/);
  }
  // Four cards learnt some days ago are back today.
  await give(f, d, 'bags', 'Ready to go', 'back');
  await f.evaluate(async ({ c, uid }) => { const { doc, setDoc } = await import('/test/mock/firestore.ts'), { applyAttempt } = await import('/src/flash/evidence.ts'), at = Date.now() - 9 * 864e5, cards = {};
    for (const card of ['c0', 'c1', 'c2', 'c3']) cards[card] = applyAttempt(undefined, { id: 'a' + card, card, mode: 'write', kind: 'written', dir: 'back', help: 'none', out: 'right' }, at);
    await setDoc(doc({}, `classes/${c}/deckProgress/i_bags_${uid}`), { uid, learnerId: JSON.parse(localStorage.mockfs)[`users/${uid}`].learnerId, deckKey: 'i_bags', name: '', cards: JSON.parse(JSON.stringify(cards)), updatedAt: at, firstAt: at, lastAt: at, modes: { write: at } }); }, { c: d.classId, uid });
  await f.goto(`${BASE}/`); await calm(f); const due = f.getByText('4 to review today', { exact: true }); await due.waitFor(); await due.scrollIntoViewIfNeeded(); const rows = await f.locator('.lh-sets a').evaluateAll((l) => l.map((a) => [a, ...a.children].map((e) => { const r = e.getBoundingClientRect(); return [r.height, r.y + r.height / 2]; }))); assert.ok(rows.length === 3 && rows.every((r) => Math.abs(rows[0][0][0] - r[0][0]) < 1) && Math.abs(rows[0][0][0] - rows[1][0][0]) < 1, 'the sets have rows of two heights: ' + JSON.stringify(rows)); for (const [, a, b] of rows) assert.ok(Math.abs(a[1] - b[1]) < 1.5, 'the name and the words beside it aren’t on one line'); await f.evaluate(() => scrollBy(0, 140)); await axe(f, 'Home with cards to review'); await pic(f, 'fault-11-home-review-today');
  await f.goto(`${BASE}/learn/bags`); await f.getByText('4 cards to review today.', { exact: true }).waitFor(); assert.equal(await f.getByText(/^To finish|again on another day/i).count(), 1, 'two sentences about finishing'); await axe(f, 'A set to review'); await pic(f, 'fault-11-set-page'); await f.context().close();
}

// The teacher: a new self-practice starts hidden, a new set is made and added by one button, and the browser's Back goes to the page before.
async function teacherSide(s, BASE, axe) {
  const { p, demo: d } = s, items = () => p.evaluate((c) => Object.entries(JSON.parse(localStorage.mockfs)).filter(([k]) => k.startsWith(`classes/${c}/items/`) && k.split('/').length === 4).map(([k, v]) => ({ ...v, id: k.split('/')[3] })), d.classId);
  const open = async (what) => { await p.goto(`${BASE}/class/${d.classId}`); await p.getByRole('button', { name: 'Add', exact: true }).click(); await p.getByRole('menuitem', { name: what, exact: true }).click(); };
  await open('Self-practice'); await p.getByText('The self-practice stays hidden from learners until you show it', { exact: false }).waitFor(); await p.locator('.add-to-class input').first().fill('Words for the kitchen'); await p.getByRole('button', { name: 'Add self-practice', exact: true }).click();
  await until(p, 'the self-practice isn’t made', async () => (await items()).some((i) => i.title === 'Words for the kitchen')); assert.equal((await items()).find((i) => i.title === 'Words for the kitchen').hidden, true, 'an empty self-practice is shown to learners');
  await open('Flashcards'); const w = p.locator('.add-to-class'); await w.getByRole('radio', { name: 'Make a new set', exact: true }).click(); assert.equal(await w.getByLabel('Name of the set').count(), 0, 'the name is asked for twice');
  await w.locator('input').first().fill('Around the house'); await w.getByLabel(/^Cards/).fill('kettle - it boils water\noven - you bake in it'); await axe(p, 'A new flashcard set for a class'); await p.getByRole('button', { name: 'Make and add the set', exact: true }).click();
  await until(p, 'the set isn’t added', async () => (await items()).some((i) => i.title === 'Around the house' && i.deck?.cards.length === 2)); assert.equal((await items()).filter((i) => i.title === 'Around the house').length, 1);
  assert.equal(await p.evaluate(() => Object.values(JSON.parse(localStorage.mockfs)).filter((v) => v.kind === 'flash' && v.title === 'Around the house').length), 1, 'the set isn’t in My Files once');
  // From a lesson to the class, Reports and a learner: Back goes the same way, a page at a time.
  await p.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}`); await p.locator('.suite-topbar').getByRole('link', { name: /Demo class|B1 Evening/ }).first().click(); await p.waitForURL((u) => u.pathname === `/class/${d.classId}`);
  const on = (name) => p.locator('.class-tabs, main, body').first().getByRole('button', { name }).first(); await on(/^Reports/).click(); await p.waitForURL(/tab=reports/); await on(/^Learners/).click(); await p.waitForURL(/tab=learners/); await p.locator('.lr-row', { hasText: 'Mia Chan' }).waitFor();
  await p.goBack(); await p.waitForURL(/tab=reports/); await p.getByRole('tab', { name: /^To mark/ }).waitFor(); await p.goBack(); await p.waitForURL((u) => u.pathname === `/class/${d.classId}` && !/tab=(reports|learners)/.test(u.search)); await p.getByRole('button', { name: 'Add', exact: true }).waitFor();
  await p.goForward(); await p.waitForURL(/tab=reports/); await p.getByRole('tab', { name: /^To mark/ }).waitFor();
  // Pressed quickly, one after the other, each step still counts: the page doesn't go its own way.
  for (let i = 0; i < 6; i++) {
    await p.goBack(); await p.waitForURL((u) => !/tab=/.test(u.search)); await p.waitForTimeout(i * 12); await p.goForward(); await p.waitForURL(/tab=reports/); await p.waitForTimeout(150);
    assert.match(p.url(), /tab=reports/, 'Forward was undone by the page'); await p.getByRole('tab', { name: /^To mark/ }).waitFor({ timeout: 8000 });
  }
}

// Signing in: a first name alone isn't enough; the answer says the full name is needed, never whether it is in the class, and the PIN stays typed.
async function fullName(s, BASE, axe) {
  const { p, demo: d } = s, { code, pin } = await p.evaluate((c) => { const fs = JSON.parse(localStorage.mockfs), mia = Object.values(fs).find((v) => v.role === 'learner' && v.displayName === 'Mia Chan'); return { code: fs[`classes/${c}`].classCode, pin: fs[`classes/${c}/secrets/${mia.learnerId}`].pin }; }, d.classId);
  const ctx = await s.ctx.browser().newContext({ storageState: await s.ctx.storageState(), ...PHONE }), f = await ctx.newPage(); f.setDefaultTimeout(30000); const said = [];
  await f.goto(`${BASE}/join?code=${code}`); await f.getByText('Type your name as your teacher writes it.', { exact: false }).waitFor(); await f.getByLabel('PIN digit 1').fill(pin);
  for (const name of ['Mia', 'Nobody']) { await f.getByLabel('Your name').fill(name); await f.getByRole('button', { name: 'Join', exact: true }).tap(); await f.waitForTimeout(800); const a = f.getByRole('alert').filter({ hasText: 'That didn’t work.' }); await a.waitFor(); said.push(await a.innerText()); assert.equal((await Promise.all([1, 2, 3, 4].map((n) => f.getByLabel(`PIN digit ${n}`).inputValue()))).join(''), pin, 'the PIN is gone'); }
  assert.equal(said[0], said[1], 'the answer tells whether a name is in the class'); assert.match(said[0], /Type your name the same as on your card/); await axe(f, 'Signing in with a first name');
  await f.getByLabel('Your name').fill('Mia Chan'); await f.getByRole('button', { name: 'Join', exact: true }).tap(); await f.getByText('Hello, Mia').waitFor(); await ctx.close();
}

// A teacher's phone. The second tap of a double tap on Send never starts a recording; a photo waiting in the box has a way out.
async function phoneChat(s, BASE, axe) {
  const { demo: d } = s, T = await device(s, BASE, PHONE, 'teacher'); await T.addInitScript(speakingMic);
  const id = await T.evaluate(async (c) => { const { openChat } = await import('/src/lib/chat.ts'), { doc, updateDoc } = await import('/test/mock/firestore.ts'); await updateDoc(doc({}, `classes/${c}`), { messaging: { chat: true, learnerChats: true } });
    const fs = JSON.parse(localStorage.mockfs), [path, mia] = Object.entries(fs).find(([k, v]) => /^users\/[^/]+$/.test(k) && v.role === 'learner' && v.displayName === 'Mia Chan'); return openChat({ key: 'teacher1', name: 'Arda', role: 'teacher' }, [{ key: path.slice(6), name: 'Mia Chan', role: 'learner', learnerId: mia.learnerId, classId: c }]); }, d.classId);
  await T.goto(`${BASE}/people?c=${id}`); const box = T.locator('.chat-editor .ProseMirror'), send = T.getByRole('button', { name: 'Send', exact: true }), mic = T.getByRole('button', { name: 'Record a voice note' });
  await box.tap(); await T.keyboard.type('See you on Thursday'); await send.waitFor(); const at = await send.boundingBox(), x = at.x + at.width / 2, y = at.y + at.height / 2;
  await T.touchscreen.tap(x, y); await T.touchscreen.tap(x, y); await T.locator('.bub.mine', { hasText: 'See you on Thursday' }).waitFor(); await T.waitForTimeout(900);
  assert.equal(await T.evaluate(() => window.__micOpen), 0, 'the second tap on Send started a recording'); assert.equal(await T.locator('.vn-bar').count(), 0);
  // A moment later the microphone is itself again.
  await mic.tap(); await T.locator('.vn-bar').waitFor(); await T.getByRole('button', { name: 'Delete this voice note' }).tap(); await T.locator('.vn-bar').waitFor({ state: 'detached' }); const undo = T.getByRole('button', { name: 'Undo' }); if (await undo.count()) await T.waitForTimeout(300);
  const files = () => T.evaluate(() => Object.entries(JSON.parse(localStorage.mockfs)).filter(([k, v]) => /\/archive\/[^/]+$/.test(k) && v.home?.classId?.startsWith('chat:')).map(([, v]) => ({ gone: !!v.deletedAt })));
  const photo = async () => { await T.locator('.pp-main input[type=file]:not([capture])').first().setInputFiles('test/fixtures/import-shapes.jpg'); await out.waitFor(); }, out = T.getByRole('button', { name: 'Remove the photo', exact: true });
  await box.tap(); await photo(); await until(T, 'the photo isn’t in My Files', async () => (await files()).length === 1); await axe(T, 'A photo waiting in the message box');
  const r = await out.boundingBox(); assert.ok(r.width >= 44 && r.height >= 44, `the way out is ${r.width} by ${r.height}`); await pic(T, 'item-b-photo-waiting'); await out.tap(); await out.waitFor({ state: 'detached' }); assert.equal(await T.locator('.chat-editor img').count(), 0);
  await until(T, 'the photo that was taken out is still in My Files', async () => (await files())[0].gone);
  // One that is sent stays there.
  await photo(); await until(T, 'the second photo isn’t in My Files', async () => (await files()).filter((f) => !f.gone).length === 1); await T.waitForTimeout(1000); await send.tap(); await T.locator('.bub.mine img').waitFor(); await T.waitForTimeout(1500); assert.equal((await files()).filter((f) => !f.gone).length, 1, 'a photo that was sent has gone from My Files');
  await T.context().close();
}

// What waits to be marked is at the top of Home on a phone and opens the writing itself, where the codes say what they mean. A lesson's ••• has its own name.
async function phoneMark(s, BASE, axe) {
  const { p, demo: d } = s; await practices(p, d, [{ id: 'postcard', title: 'Postcards from a trip' }]); const uid = await uidOf(p, 'Mia Chan'), text = 'Yesterday we go to the beach.';
  await p.evaluate(async ({ c, uid, text }) => { const { doc, setDoc } = await import('/test/mock/firestore.ts'); await setDoc(doc({}, `classes/${c}/answers/t-postcard_${uid}`), { itemId: 'postcard', taskId: 't-postcard', uid, learnerUid: uid, learnerId: JSON.parse(localStorage.mockfs)[`users/${uid}`].learnerId, responses: { w1: text }, checked: true, toMark: ['w1'], waiting: true, updatedAt: Date.now() }); }, { c: d.classId, uid, text });
  const T = await device(s, BASE, PHONE, 'teacher'); await T.goto(`${BASE}/`); const line = T.getByRole('link', { name: /^1 answer to mark in B1 Evening/ }); await line.waitFor();
  assert.ok(await T.evaluate(() => document.querySelector('.cw-needs').getBoundingClientRect().bottom < document.querySelector('.hm-cols').getBoundingClientRect().top), 'it isn’t above the rest'); await axe(T, 'Home on a phone with writing to mark'); await pic(T, 'item-home-to-mark');
  await line.tap(); const words = T.locator('.am-text, .am').filter({ hasText: text }).first(); await words.waitFor(); await T.waitForURL((u) => !u.searchParams.has('mark'));
  await T.evaluate((t) => { const w = document.createTreeWalker([...document.querySelectorAll('.am')].find((e) => e.textContent.includes(t)), NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const i = n.data.indexOf('go '); if (i >= 0) { const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + 2); const s = getSelection(); s.removeAllRanges(); s.addRange(r); return; } } }, text);
  const comment = T.locator('.cx-codes'); if (!(await comment.count())) await T.getByRole('button', { name: /comment|mark the words|codes/i }).first().tap().catch(() => {}); await comment.waitFor();
  await T.getByRole('button', { name: 'What do the codes mean?' }).tap(); await T.locator('.code-key-list').getByText('tense', { exact: false }).first().waitFor(); await axe(T, 'What the codes mean, on a phone'); await pic(T, 'item-codes-on-a-phone');
  const id = await T.evaluate(async () => { const { newSharedDoc } = await import('/src/lib/sharedDocs.ts'); return newSharedDoc({ uid: 'teacher1', name: 'Arda' }, 'lesson', 'Snakes and ladders', '', { standaloneLesson: true }); });
  await T.goto(`${BASE}/doc/${id}`); await T.locator('.lf-lesson-menu').or(T.locator('.suite-topbar').getByRole('button', { name: 'More', exact: true })).first().tap(); await T.getByRole('heading', { name: 'Snakes and ladders' }).waitFor(); await T.getByText('Change type…').waitFor(); await T.context().close();
}

// New is on what was just added, whatever is in it, until it is opened.
async function newUntilOpened(s, BASE, axe) {
  const { p, demo: d } = s; await give(p, d, 'travel', 'On the road', 'back');
  await p.evaluate(async ({ c }) => { const { doc, setDoc, updateDoc, Timestamp } = await import('/test/mock/firestore.ts'), now = Timestamp.fromMillis(Date.now()); await updateDoc(doc({}, `classes/${c}/items/travel`), { createdAt: now });
    await setDoc(doc({}, `classes/${c}/items/reading`), { topicId: null, type: 'lesson', title: 'Talking about food', order: 70, hidden: false, locked: false, taskCount: 1, work: { of: 'reading', n: 1, units: [] }, createdAt: now }); await setDoc(doc({}, `classes/${c}/items/reading/tasks/r1`), { kind: 'task', title: 'Read', instructions: 'Read about food.', order: 0, hidden: false, locked: false, content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Bread is eaten everywhere.' }] }] } }); }, { c: d.classId });
  const f = await device(s, BASE, PHONE, 'Mia'), row = (t) => f.locator('li.item', { hasText: t }).first(), list = (part) => f.goto(`${BASE}/?show=lessons${part}`);
  for (const [t, id, part] of [['Talking about food', 'reading', ''], ['On the road', 'travel', '&part=self']]) {
    await list(part); await row(t).getByText('New', { exact: true }).waitFor(); await axe(f, `${t} is new`); await f.goto(`${BASE}/learn/${id}`); await f.getByText(t).first().waitFor(); await f.waitForTimeout(800); await list(part); await row(t).waitFor(); await f.waitForTimeout(1200); assert.equal(await row(t).getByText('New', { exact: true }).count(), 0, `${t} is still New after it was opened`);
  }
  await f.context().close();
}

const CHAT = (id, uid, mia, x) => [`chats/${id}`, { kind: 'dm', name: '', members: ['teacher1', mia], accounts: [uid], names: { teacher1: 'Arda', [mia]: 'Mia Chan' }, roles: { teacher1: 'teacher', [mia]: 'learner' }, createdBy: 'teacher1', createdAt: 1, seen: {}, ...x }];
// In a live lesson on a computer: room to write in the class chat, and a quiet sign for what waits in Messages, but not in an exam.
async function besideLive(s, BASE, axe) {
  const { p } = s, d = await lesson(s, BASE); await teach(p, s.at); const l = await learner(s, BASE, 'Mia', false); l.setDefaultTimeout(30000); const uid = await l.evaluate(() => sessionStorage.mockuid), mia = d.ids.Mia;
  await l.goto(`${BASE}/learn/${d.itemId}?task=meet-a`); const open = l.getByRole('button', { name: /^Class chat/ }); await open.waitFor();
  assert.equal(await l.getByRole('link', { name: /^Messages/ }).count(), 0, 'Messages is there with nothing in it'); await l.evaluate(() => import('/src/editor/PicturePanels.tsx')); // a task made of pictures brings its own look
  await open.click(); const pane = l.locator('.dock-chat'), box = pane.locator('.ProseMirror').first(); await box.waitFor(); await l.waitForTimeout(600);
  const wide = (await box.boundingBox()).width, whole = (await pane.boundingBox()).width; assert.ok(wide > 180 && wide > whole * 0.5, `the writing box is ${wide} wide in a chat of ${whole}`);
  await box.click(); await l.keyboard.type('Can I write the day only?'); await pane.locator('.chat-send').click(); await pane.locator('.bub.mine', { hasText: 'Can I write the day only?' }).waitFor(); await axe(l, 'The class chat beside a live lesson'); await pic(l, '06-fault-3-class-chat');
  const note = (id, at) => l.evaluate(async ([path, data]) => { const { doc, setDoc } = await import('/test/mock/firestore.ts'); await setDoc(doc({}, path), data); }, CHAT(id, uid, mia, { lastAt: at, last: { by: 'teacher1', name: 'Arda', text: 'Your PDF is ready' } }));
  await note('dm-1', Date.now()); const sign = l.getByRole('link', { name: 'Messages, 1 new' }); await sign.waitFor(); await axe(l, 'A message waits during a live lesson'); await pic(l, '06-fault-4-message-waits');
  await l.setViewportSize({ width: 390, height: 844 }); await l.reload(); await sign.waitFor(); assert.ok(await l.evaluate(() => document.documentElement.scrollWidth) <= 391, 'the bar is too wide for a phone'); await pic(l, '06-fault-4-on-a-phone');
  await change(l, 'chats/dm-1', { [`seen.${mia}`]: Date.now() + 1000 }); await sign.waitFor({ state: 'detached' });
  // The notebook says who can see the page, while it is shown.
  await p.bringToFront(); await p.locator('.live-panel').getByRole('tab', { name: 'Tools', exact: true }).click(); await p.locator('.live-panel').getByRole('button', { name: /^Notebook/ }).click();
  await p.locator('.cnb-sheet').waitFor({ timeout: 60000 }); await p.getByText('Your learners can see this page.').waitFor(); await axe(p, 'The notebook in a live lesson says who can see it'); await pic(p, '06-idea-3-who-can-see');
  await change(p, `classCodes/${(await read(p, d.C)).classCode}`, { roster: [{ id: mia, name: 'Mia Chan' }] }); await p.getByText('Mia can see this page.').waitFor(); await pic(p, '06-idea-3-one-learner');
  // An exam is quiet: nothing new is said until it is over.
  await p.evaluate(({ C, id }) => { const fs = JSON.parse(localStorage.mockfs); fs[`${C}/items/test`] = { ...fs[`${C}/items/${id}`], title: 'Unit test', type: 'exam', order: 90, exam: { minutes: 20 } }; for (const k of Object.keys(fs)) if (k.startsWith(`${C}/items/${id}/tasks/`)) fs[k.replace(id, 'test')] = fs[k]; localStorage.mockfs = JSON.stringify(fs); }, { C: d.C, id: d.itemId });
  await note('dm-1', Date.now() + 5000); await l.setViewportSize({ width: 1440, height: 900 }); await l.goto(`${BASE}/learn/test`); await sign.waitFor(); await l.getByRole('button', { name: 'Start the exam' }).click(); await sign.waitFor({ state: 'detached' }); await l.getByRole('link', { name: /^Messages/ }).waitFor();
}

// What is there for a learner says the same as the teacher's page, and nothing empty is offered.
async function sameCount(s, BASE, axe) {
  const { p, demo: d } = s, C = `classes/${d.classId}`; await practices(p, d, [{ id: 'empty', title: 'Nothing here yet' }, { id: 'trip', title: 'A weekend away' }]);
  await p.evaluate((C) => {
    const fs = JSON.parse(localStorage.mockfs); for (const k of Object.keys(fs)) if (k.startsWith(`${C}/items/empty/`)) delete fs[k]; delete fs[`${C}/items/empty`].taskCount; delete fs[`${C}/items/empty`].work;
    const first = fs[`${C}/items/trip/tasks/t-trip`]; for (let n = 2; n <= 5; n++) { fs[`${C}/items/trip/tasks/t${n}`] = { ...first, title: `Postcard ${n}`, order: n }; fs[`${C}/items/trip/tasks/t${n}/private/key`] = fs[`${C}/items/trip/tasks/t-trip/private/key`]; }
    fs[`${C}/items/trip/tasks/read`] = { ...first, title: 'Read about Lisbon', instructions: 'Read the text.', order: -1, content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Lisbon is by the sea.' }] }] } };
    fs[`${C}/items/trip`].taskCount = 6; delete fs[`${C}/items/trip`].work; localStorage.mockfs = JSON.stringify(fs);
  }, C);
  const f = await device(s, BASE, DESK, 'Mia'), uid = await uidOf(f, 'Mia Chan'); await f.goto(`${BASE}/`); await f.getByText('A weekend away').first().waitFor(); await f.waitForTimeout(1500); assert.equal(await f.getByText('Nothing here yet').count(), 0, 'a self-practice with no tasks is offered');
  await f.goto(`${BASE}/learn/trip`); await f.getByText('0 of 5 done').first().waitFor(); await axe(f, 'The tasks with answers'); await pic(f, '06-fault-12-learner');
  await f.locator('.task-row', { hasText: 'Write a postcard' }).first().click(); await f.getByPlaceholder('Write your answer here').fill('Dear Sam, we are in Lisbon and the sea is blue.'); await f.getByRole('button', { name: 'Check my answers', exact: true }).or(f.getByRole('button', { name: 'Hand in', exact: true })).first().click();
  await until(f, 'the writing isn’t handed in', async () => (await read(f, `${C}/answers/t-trip_${uid}`))?.checked); await f.getByText('1 of 5 done').first().waitFor();
  // The picture, and everything in the menu behind it, is in one line.
  await f.goto(`${BASE}/`); await f.locator('.learner-top .right button').last().click(); const at = (sel) => f.locator(sel).first().evaluate((e) => Math.round(e.getBoundingClientRect().x)); await f.locator('.theme-choice').waitFor(); await f.waitForTimeout(400);
  const look = await at('.theme-choice .hint svg'), rest = await f.locator('.menu .menu-link svg').evaluateAll((l) => l.map((e) => Math.round(e.getBoundingClientRect().x))); assert.ok(rest.length && rest.every((x) => Math.abs(x - look) <= 1), `Appearance at ${look}, the others at ${rest}`); await pic(f, '06-fault-15-menu');
  const ctx = await s.ctx.browser().newContext({ storageState: await f.context().storageState(), ...DESK }), T = await ctx.newPage(); T.setDefaultTimeout(30000); await f.context().close();
  await T.goto(`${BASE}/dev.html?as=teacher`); await T.waitForFunction(() => window.__mockDone && sessionStorage.mockuid === 'teacher1'); await T.goto(`${BASE}/class/${d.classId}?tab=learners`); await T.getByText('Mia Chan').first().click();
  await T.locator('.ld-item', { hasText: 'A weekend away' }).getByText('1 of 5 tasks with answers').waitFor(); await T.locator('.ld-item', { hasText: 'Present perfect: experiences' }).getByText('0 of 5 tasks with answers').waitFor(); await pic(T, '06-fault-12-teacher'); await until(T, 'the lesson doesn’t keep it', async () => (await read(T, `${C}/items/trip`)).work?.units?.length === 5); await ctx.close();
}

// Signing out leaves the front page whole, whatever was open before.
async function outAgain(s, BASE, axe) {
  const { p } = s; await p.goto(`${BASE}/classes`); await p.evaluate(() => import('/src/media/HearPart.tsx')); await p.getByRole('button', { name: 'Account', exact: true }).click(); await p.getByRole('menuitem', { name: 'Sign out', exact: true }).click();
  const front = p.locator('.pub-design-home'); await front.waitFor({ timeout: 30000 }).catch(async () => { await p.evaluate(() => { history.pushState({}, '', '/'); dispatchEvent(new PopStateEvent('popstate')); }); await front.waitFor(); });
  await p.waitForTimeout(600); assert.equal(await front.evaluate((e) => getComputedStyle(e).display), 'block', 'the front page isn’t laid out as it is after a reload'); const h = await front.evaluate((e) => e.offsetWidth / innerWidth); assert.ok(h > 0.95, `the front page is ${h} of the window`); await axe(p, 'The front page after signing out'); await pic(p, '06-fault-1-after-signing-out');
}

// A PDF a learner may write in: nothing about an answer key. The teacher still has the switch.
async function noKeySwitch(s, BASE, axe) {
  const { p } = s, { PDFDocument } = await import('pdf-lib'), made = await PDFDocument.create(); made.addPage([595, 842]).drawText('The Tram Ride', { x: 60, y: 760, size: 24 });
  const uid = await uidOf(p, 'Mia Chan'), id = await p.evaluate(async ({ b64, uid }) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), { openPdf, pageSizes, saveFilePdf } = await import('/src/pdf/pdfData.ts'), { newSharedDoc } = await import('/src/lib/sharedDocs.ts'), { doc, updateDoc } = await import('/test/mock/firestore.ts');
    const id = await newSharedDoc({ uid: 'teacher1', name: 'Arda' }, 'pdf', 'The tram ride'); await saveFilePdf(id, bytes, await pageSizes(await openPdf(bytes))); await updateDoc(doc({}, `sharedDocs/${id}`), { members: { [uid]: { role: 'edit', name: 'Mia Chan', kind: 'learner' } }, memberIds: ['teacher1', uid] }); return id;
  }, { b64: Buffer.from(await made.save()).toString('base64'), uid });
  for (const [who, n] of [['Mia', 0], ['teacher', 1]]) {
    const f = await device(s, BASE, DESK, who); await f.goto(`${BASE}/doc/${id}`); await f.locator('.pdf-pagewrap').first().waitFor({ timeout: 60000 }); await f.waitForTimeout(1500);
    await f.getByRole('radio', { name: 'Text box', exact: true }).click(); const b = await f.locator('.pdf-pagewrap').first().boundingBox(); await f.mouse.click(b.x + b.width * 0.3, b.y + b.height * 0.3); await f.keyboard.type('Nice'); await f.getByRole('heading', { name: 'The box' }).waitFor(); await f.waitForTimeout(400);
    assert.equal(await f.getByText('Part of the answer key').count(), n, `${who} sees ${n ? 'no' : 'a'} switch for the answer key`); if (!n) assert.equal(await f.locator('.pdf-keybtn:visible').count(), 0); await axe(f, `A box on a PDF, ${who}`); await pic(f, `06-fault-11-${who.toLowerCase()}`); await f.context().close();
  }
}

export const learnerFaultJourneys = {
  'Learner faults: corrections stay under To do until one button sends them': corrections,
  'Learner faults: everything not done is on Home, and Back from a self-practice is its list': selfPractice,
  'Learner faults: a flashcard asks for what it wants, and cards to review today are on Home': cards,
  'Learner faults: self-practice starts hidden, a set is made and added at once, and the browser’s Back': teacherSide,
  'Learner faults: signing in asks for the full name and keeps the PIN': fullName,
  'Learner faults: a teacher’s phone: two taps on Send send once, and a photo can be taken out': phoneChat,
  'Learner faults: a teacher’s phone: what waits to be marked is first on Home, and the codes say what they mean': phoneMark,
  'Learner faults: what was just added says New until it is opened': newUntilOpened,
  'Learner faults: a teacher gives a new PIN to a learner who chose their own, and the learner is told': newPin,
  'Learner faults: in a live lesson the class chat has room, a message shows, and the notebook says who can see it': besideLive,
  'Learner faults: learner and teacher count the same tasks, and an empty self-practice isn’t offered': sameCount,
  'Learner faults: the front page is whole after signing out': outAgain,
  'Learner faults: a learner’s PDF says nothing about an answer key': noKeySwitch,
};
