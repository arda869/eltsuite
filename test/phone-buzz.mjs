// What a phone says to the finger: its short vibrations (src/lib/buzz.ts), written down by a stand-in, and the look of what
// is held. Real touches. Journeys of test/smoke.mjs.
import assert from 'node:assert/strict';
import { device } from './phone-teacher.mjs';
import { learner } from './phone-learner.mjs';
import { lesson } from './minigame-play.mjs';

const until = async (p, what, f, ms = Number(process.env.PHONE_WAIT) || 20000) => { for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(120)) if (await f().catch(() => false)) return; assert.fail(what); };
/** From here on, what this phone would have felt is written down, on every page it opens. */
const recorder = (ctx) => ctx.addInitScript(() => { window.felt = []; navigator.vibrate = (p) => (window.felt.push({ p: [].concat(p).join(), at: performance.now() }), true); });
const KINDS = { 10: 'tick', 16: 'pick', '12,60,20': 'done', 36: 'no' };
/** What was felt since the last time this was asked. */
const felt = (f) => f.evaluate(() => window.felt.splice(0)).then((l) => { for (let i = 1; i < l.length; i++) assert.ok(l[i].at - l[i - 1].at >= 79, 'two closer than 80 ms'); return l.map((x) => KINDS[x.p] ?? x.p); });
const middle = async (l) => { await l.scrollIntoViewIfNeeded(); const r = await l.boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
/** One finger through these places; `rest` ms first, and `at(i)` once it is at each of them. */
async function finger(f, places, { rest = 0, at } = {}) {
  // Each touch says when it was, so a busy computer doesn't turn a quick swipe into a finger that rested.
  let clock = Date.now() / 1000; const c = await f.context().newCDPSession(f), send = (type, touchPoints, later = 0) => c.send('Input.dispatchTouchEvent', { type, touchPoints, timestamp: (clock += later / 1000) });
  let [x, y] = places[0]; await send('touchStart', [{ x, y, id: 0 }]); if (rest) await f.waitForTimeout(rest); await at?.(0);
  for (const [i, to] of places.slice(1).entries()) {
    const [a, b] = [x, y];
    for (let k = 1; k <= 8; k++) { x = a + ((to[0] - a) * k) / 8; y = b + ((to[1] - b) * k) / 8; await send('touchMove', [{ x, y, id: 0 }], k === 1 ? 20 + (i ? 150 : rest) : 20); await f.waitForTimeout(20); }
    await f.waitForTimeout(150); await at?.(i + 1);
  }
  await send('touchEnd', [], 150); await c.detach(); await f.waitForTimeout(450);
}

async function holdsAndSwipes(s, BASE) {
  await s.p.evaluate(() => {
    const now = Date.now(), text = 'Is the lesson at six?', said = { by: 'mia', name: 'Mia Chan', role: 'learner', at: now - 6e4, text }, fs = JSON.parse(localStorage.mockfs);
    fs['chats/touch'] = { kind: 'dm', title: '', members: ['teacher1', 'mia'], names: { teacher1: 'Arda', mia: 'Mia Chan' }, roles: { teacher1: 'teacher', mia: 'learner' }, createdBy: 'teacher1', classId: null, at: now - 9e6, lastAt: said.at, last: { id: 'm1', ...said }, seen: { teacher1: now - 8e6 }, read: {}, got: {}, hidden: {} };
    fs['chats/touch/msgs/m1'] = { ...said, content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] }, blocks: 0, mentions: [], key: {} };
    localStorage.mockfs = JSON.stringify(fs);
  });
  const f = await device(s, 390, 844); await recorder(f.context());
  await f.goto(`${BASE}/people`); const chat = f.locator('.pp-row:has(.pp-new)').first(); await chat.waitFor();
  const name = await chat.locator('b').first().innerText(), row = f.locator('.pp-row').filter({ hasText: name }).first();
  await f.locator('.pp-row b').first().waitFor(); await f.evaluate(() => { window.felt.length = 0; });
  // A tap, and a page that scrolls, say nothing. (The first press of all also lets the page vibrate.)
  await f.getByRole('searchbox').or(f.locator('input')).first().tap(); await f.waitForTimeout(300); assert.deepEqual(await felt(f), [], 'an ordinary tap');
  // Over the point where letting go does it, back over it, and over it again: one tick each time. Let go on this side of it, the buttons wait.
  const [x, y] = await middle(row), from = x + 135, sure = async () => !!(await f.locator('.row-swipe[data-all]').count());
  const seen = []; await finger(f, [[from, y], [from - 130, y], [from - 270, y], [from - 130, y], [from - 270, y], [from - 130, y]], { at: async () => seen.push(await sure()) });
  assert.deepEqual(seen, [false, false, true, false, true, false], 'the row shows when letting go does it'); assert.deepEqual(await felt(f), ['tick', 'tick', 'tick', 'tick']);
  assert.ok(await row.locator('.pp-new').count(), 'let go before the point, it does nothing');
  await f.locator('.row-swipe').getByRole('button', { name: 'Read' }).waitFor(); await f.touchscreen.tap(195, 780); await f.locator('.row-swipe').waitFor({ state: 'hidden' }); await felt(f);
  await f.evaluate(() => { window.W = []; const seen = (k, e) => W.push([k, Math.round(performance.now()), Math.round(e.timeStamp), e.clientX | 0, e.clientY | 0, String(e.target?.className).slice(0, 20), k === 'pointerdown' ? [e.target.outerHTML.slice(0, 160), 'primary ' + e.isPrimary, 'prevented ' + e.defaultPrevented, 'scale ' + window.visualViewport.scale, 'chosen ' + document.querySelectorAll('.chosen').length, 'words ' + String(getSelection()).slice(0, 30), 'tray ' + document.querySelector('.row-swipe')?.hidden, (() => { const r = [...document.querySelectorAll('.pp-row')]; return r.map((n) => { const b = n.getBoundingClientRect(); return [b.x, b.y, b.width, b.height].map(Math.round).join() + ' ' + getComputedStyle(n).pointerEvents + ' dis ' + n.disabled + ' tr ' + getComputedStyle(n).translate + ' an ' + n.getAnimations().map((q) => q.playState + q.currentTime).join() + ' vis ' + getComputedStyle(n).visibility; }).join(' ; ') + ' EFP ' + document.elementFromPoint(e.clientX, e.clientY).outerHTML.slice(0, 80); })(), (() => { const o = []; for (let el = e.target; el && o.length < 9; el = el.parentElement) { const c = getComputedStyle(el); o.push(el.tagName + '.' + el.className + ' ' + c.touchAction + ' ' + c.overflowX + ' ' + el.scrollWidth + '/' + el.clientWidth + ' ' + [...el.attributes].filter((q) => q.name.startsWith('data-')).map((q) => q.name + '=' + q.value).join(',')); } return o; })()] : ''].flat().join('|')); for (const k of ['pointerdown','pointermove','pointerup','pointercancel','click','scroll','touchcancel']) window.addEventListener(k, (e) => seen(k, e), true); new MutationObserver((l) => { for (const m of l) W.push('MUT ' + Math.round(performance.now()) + ' ' + m.type + ' ' + (m.attributeName ?? '') + ' ' + String(m.target.className).slice(0, 30) + ' +' + m.addedNodes.length + ' -' + m.removedNodes.length); if (W.length > 90) W.length = 90; }).observe(document.querySelector('.row-swipe').parentElement, { subtree: true, childList: true, attributes: true }); });
  await finger(f, [[from, y], [from - 270, y]]); await until(f, 'the chat isn’t read', async () => !(await row.locator('.pp-new').count()), 6000).catch(async (e) => { console.log('BUZZ', JSON.stringify(await f.evaluate(() => W)), JSON.stringify(await row.boundingBox()), x, y, await f.locator('.row-swipe').getAttribute('hidden'), await row.getAttribute('style'), await f.evaluate(() => JSON.stringify(window.felt))); throw e; }); assert.deepEqual(await felt(f), ['tick']);
  // A message held: pressed at once, then its sheet, with one tick. Lifting the finger adds nothing.
  await row.tap(); const said = f.locator('.bub[data-hold]:has(.bub-doc, .bub-box)').last(); await said.waitFor(); await f.waitForTimeout(600); await felt(f);
  const box = said.locator('.bub-box').first(), [mx, my] = await middle((await box.count()) ? box : said);
  const c = await f.context().newCDPSession(f);
  await f.evaluate(() => { window.pressedIn = -1; addEventListener('touchstart', () => { const t = performance.now(), look = () => { if (document.querySelector('.bub[data-held]')) window.pressedIn = performance.now() - t; else if (performance.now() - t < 400) setTimeout(look, 4); }; look(); }, { capture: true, once: true }); });
  await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: mx, y: my, id: 0 }] }); await f.locator('.bub-sheet').waitFor();
  assert.deepEqual(await felt(f), ['tick'], 'a held message'); const quick = await f.evaluate(() => window.pressedIn); assert.ok(quick >= 0 && quick < 300, `pressed after ${quick} ms`);
  await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await f.waitForTimeout(400);
  assert.ok(await f.locator('.bub-sheet').count(), 'the sheet stays'); assert.equal(await f.locator('[data-held]').count(), 0); assert.deepEqual(await felt(f), []);
  // The setting: there on a phone, and off is off.
  await f.goto(`${BASE}/settings#set-appearance-and-this-device`); const sw = f.getByRole('switch', { name: 'Vibration' }); await sw.waitFor(); assert.equal(await sw.getAttribute('aria-checked'), 'true');
  await sw.tap(); assert.equal(await sw.getAttribute('aria-checked'), 'false'); await f.waitForTimeout(200); await felt(f);
  await f.goto(`${BASE}/people`); await row.waitFor(); await f.locator('input').first().tap(); await finger(f, [[from, y], [from - 270, y], [from - 130, y]]); assert.deepEqual(await felt(f), [], 'off is off');
  // A computer has no such setting.
  await s.p.goto(`${BASE}/settings#set-appearance-and-this-device`); await s.p.getByText('Light or dark').waitFor(); assert.equal(await s.p.getByRole('switch', { name: 'Vibration' }).count(), 0);
  await f.context().close();
}

/** Puts the two words into their gaps with a finger: `swap` puts each in the wrong one. */
async function putWords(x, swap) {
  const { f } = x, slots = f.locator('.drop-slot');
  for (const [word, gap] of [['harbour', swap ? 1 : 0], ['flask', swap ? 0 : 1]]) {
    const w = f.locator('.bank-word').filter({ hasText: word }).first();
    await finger(f, [await middle(w), await middle(slots.nth(gap))]); await until(f, `${word} isn’t in its gap`, async () => (await slots.nth(gap).innerText()).trim() === word);
  }
}
async function answers(s, BASE) {
  for (const [swap, last] of [[false, 'done'], [true, 'no']]) {
    const x = await learner(s, BASE, { reduce: swap }), { f } = x; await recorder(x.ctx); // less motion doesn't turn it off
    await x.open('words'); await f.locator('.task-frame .task-title').tap(); await felt(f);
    await putWords(x, swap); assert.deepEqual(await felt(f), ['pick', 'tick', 'tick', 'pick', 'tick', 'tick'], 'picked up, over the gap, put down');
    const w = f.locator('.bank-word').filter({ hasText: 'cliff' }).first(), from = await middle(w); await finger(f, [from, [from[0], from[1] + 14]]); assert.deepEqual(await felt(f), ['pick'], 'let go on no place, it goes back');
    await f.locator('.foot-acts .btn.primary').tap(); await f.locator('.frame-foot .score', { hasText: swap ? '0 of 2 right' : 'Both right' }).waitFor(); await f.waitForTimeout(500); assert.deepEqual(await felt(f), [last]);
    // Opened again, a task that was checked says nothing.
    await x.open('words'); await f.locator('.task-frame .task-title').tap(); await f.waitForTimeout(400); assert.deepEqual(await felt(f), []);
    await x.ctx.close();
  }
}
async function exam(s, BASE) {
  const all = [];
  for (const swap of [false, true]) {
    const x = await learner(s, BASE, { exam: true }), { f } = x; await recorder(x.ctx);
    await f.goto(`${BASE}/learn/${x.it}`); await f.getByRole('button', { name: 'Start the exam' }).tap(); await f.locator('.task-frame .task-title').waitFor();
    const part = f.getByRole('button', { name: 'Next part' }); for (let i = 0; i < 2; i++) { await part.tap(); await f.waitForTimeout(300); } await until(f, 'the words', async () => (await x.title()) === 'Words to put in');
    await felt(f); await putWords(x, swap); const put = await felt(f); for (let i = 0; i < 3; i++) { await part.tap(); await f.waitForTimeout(300); } await felt(f);
    await f.getByRole('button', { name: 'Hand in the exam' }).tap(); await f.getByRole('alertdialog').or(f.getByRole('dialog')).getByRole('button', { name: /hand in|^ok|yes|continue/i }).first().tap();
    await until(f, 'handed in', async () => await f.evaluate(() => Object.entries(JSON.parse(localStorage.mockfs)).some(([k, v]) => k.includes('/examRuns/i_phone-exam') && v.submittedMs))); await f.waitForTimeout(700);
    const sent = await felt(f);
    // The results come while the learner is here, and a part is opened: still nothing.
    await f.evaluate(async ([c, it]) => { const { doc, updateDoc, getFirestore } = await import('/test/mock/firestore.ts'); await updateDoc(doc(getFirestore(), 'classes', c, 'items', it), { examReleased: true }); }, [s.demo.classId, x.it]);
    await f.waitForTimeout(1500); await f.goto(`${BASE}/learn/${x.it}?task=words`); await f.locator('.task-frame .task-title').tap(); await f.waitForTimeout(1500);
    all.push({ put, sent, shown: await felt(f) }); await x.ctx.close();
  }
  assert.deepEqual(all[0], all[1], 'right and wrong answers feel the same in an exam'); assert.deepEqual(all[0].sent, ['done']); assert.deepEqual(all[0].shown, []);
  assert.ok(!JSON.stringify(all).includes('"no"'));
}
async function games(s, BASE) {
  // Its sound is off: that is the game's, and the phone still answers.
  await lesson(s.p, s.demo, BASE, [{ id: 'mb', title: 'Spell it', game: 'bridge', way: 'own', words: [['cat', 'It says miaow.'], ['dog', 'It says woof.']], settings: { sound: false } }], { teach: false });
  const x = await learner(s, BASE), { f } = x; await recorder(x.ctx); await x.ctx.addInitScript(() => { window.__miniPlain = true; });
  await f.goto(`${BASE}/learn/${s.demo.itemId}?task=mb`); await f.locator('.mini-go').tap(); const key = (c) => f.locator('.mini-choices button:not(:disabled)').getByText(c, { exact: true }).first();
  await key('c').waitFor(); await f.waitForTimeout(300); await felt(f);
  await key('a').tap(); await f.waitForTimeout(1300); assert.deepEqual(await felt(f), ['no']);
  for (const c of 'cat') await key(c).tap(); await until(f, 'the second word', async () => /woof/.test(await f.locator('.mini-plate span').innerText())); await f.waitForTimeout(300); assert.deepEqual(await felt(f), ['tick'], 'a word, not each letter');
  for (const c of 'dog') await key(c).tap(); await f.locator('.mini-stars').waitFor(); await f.waitForTimeout(500); assert.deepEqual(await felt(f), ['tick', 'done'], 'the last word, and the game won');
  await x.ctx.close();
}

async function pins(s, BASE) {
  const code = await s.p.evaluate((id) => JSON.parse(localStorage.mockfs)[`classes/${id}`].classCode, s.demo.classId);
  const ctx = await s.ctx.browser().newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }); await recorder(ctx);
  const f = await ctx.newPage(); await f.goto(`${BASE}/join`);
  const box = f.getByLabel('Your code'); await box.tap(); await box.fill('12'); await f.getByRole('button', { name: 'Next', exact: true }).tap(); await f.locator('#jn-error').waitFor(); assert.deepEqual(await felt(f), ['no'], 'half a code');
  await box.fill(code); await f.getByLabel('Your name').fill('Nobody Here'); await f.getByLabel('PIN digit 1').tap(); for (const n of [1, 2, 3, 4]) await f.getByLabel(`PIN digit ${n}`).fill(String(n)); assert.deepEqual(await felt(f), [], 'typing');
  await f.locator('.jn-go').tap(); await f.locator('.jn-error[role=alert]').waitFor(); assert.deepEqual(await felt(f), ['no'], 'a wrong PIN');
  await ctx.close();
}

export const phoneBuzzJourneys = {
  'Vibration on a phone: a wrong code or PIN, and not typing': pins,
  'Vibration on a phone: a swipe over its point and back, a held message, and the setting': holdsAndSwipes,
  'Vibration on a phone: a word picked up and put down, and Check': answers,
  'Vibration on a phone: an exam gives nothing away': exam,
  'Vibration on a phone: a minigame with its sound off': games,
};
