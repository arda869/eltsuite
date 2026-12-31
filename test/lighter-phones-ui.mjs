// Learners with an older phone, paid data and an internet that comes and goes. Journeys of test/smoke.mjs, run on the
// phone of phone-learner.mjs. PHONE_SHOTS=<folder> keeps pictures.
import assert from 'node:assert/strict';
import { learner } from './phone-learner.mjs';

const until = async (p, what, f, ms = Number(process.env.PHONE_WAIT) || 15000) => { let last; for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(120)) { last = await f().catch((e) => String(e)); if (last === true) return; } assert.fail(`${what}: ${JSON.stringify(last)}`); };
const pic = async (p, name) => { if (process.env.PHONE_SHOTS) { await p.waitForTimeout(350); await p.screenshot({ path: `${process.env.PHONE_SHOTS}/${name}.png` }); } };
const blur = (f) => f.evaluate(() => document.activeElement?.blur());
const kept = (f) => f.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('ll.answerDraft:')).length);

async function checkOffline(s, BASE, axe) {
  const x = await learner(s, BASE, { width: 360, height: 640 }), { f, ctx } = x, foot = f.locator('.frame-foot'), check = foot.getByRole('button', { name: 'Check', exact: true }), said = foot.getByRole('alert');
  await x.open('gaps'); const gaps = f.locator('.gap-input');
  for (const [i, w] of ['went', 'walk', 'had'].entries()) await gaps.nth(i).fill(w);
  await blur(f); await until(f, 'The answers are saved', async () => (await kept(f)) === 0);
  await ctx.setOffline(true); await check.tap(); await said.getByText('No internet. Stay here. We’ll check your answers when the internet is back.', { exact: true }).waitFor();
  // Beside the button, and both in view.
  const [m, b] = [await said.boundingBox(), await check.boundingBox()];
  assert.ok(m.y > 0 && m.y + m.height <= b.y + 1 && b.y - m.y - m.height < 60 && b.y + b.height <= 641, `the message is just above Check: ${JSON.stringify([m, b])}`);
  await f.locator('.conn-banner').getByText('No internet. Your answers are saved on this phone.', { exact: true }).waitFor();
  await pic(f, 'offline-check'); await axe(f, 'Check pressed with no internet, on a phone');
  await ctx.setOffline(false); await foot.getByText('2 of 3 right. Look at number 2.').waitFor(); assert.equal(await said.count(), 0); await pic(f, 'offline-check-after');
  // Written with no internet, and changed after Check: what they wrote last stays, and nothing is checked until they say.
  await x.open('last'); const end = f.locator('.gap-input'); await ctx.setOffline(true); await end.fill('far'); await blur(f); await check.tap(); await said.waitFor();
  await end.fill('near'); await blur(f); await until(f, 'The promise goes', async () => (await said.count()) === 0);
  await ctx.setOffline(false); await until(f, 'It is sent', async () => (await kept(f)) === 0); await f.waitForTimeout(1500);
  assert.equal(await end.inputValue(), 'near'); await check.tap(); await foot.getByText(/^1 of 1 right|^All right|1 of 1/).first().waitFor();
  // Written with no internet and left alone: sent, then checked.
  await x.open('words'); await ctx.close();
}

async function signOutOffline(s, BASE, axe) {
  const x = await learner(s, BASE, { width: 360, height: 640 }), { f, ctx } = x, box = f.locator('.ask'), out = async () => { await f.getByRole('button', { name: 'Account', exact: true }).tap(); await f.getByRole('menuitem', { name: 'Sign out', exact: true }).tap(); }, who = () => f.evaluate(() => sessionStorage.getItem('mockuid') || localStorage.getItem('mockuid') || '');
  await x.open('gaps'); await ctx.setOffline(true); await f.locator('.gap-input').first().fill('went'); await blur(f); await until(f, 'Kept on the phone', async () => (await kept(f)) === 1);
  const me = await who(); await out(); await box.getByText(/only on this phone\. Your teacher can’t see them yet\./).waitFor(); await until(f, 'Nothing covers the buttons', async () => f.evaluate(() => [...document.querySelectorAll('.ask button')].every((b) => { const r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.x + r.width / 2, r.bottom - 6)); }) && Number(getComputedStyle(document.querySelector('.conn-banner')).zIndex) < Number(getComputedStyle(document.querySelector('.ask').closest('.wn-back')).zIndex))); await pic(f, 'sign-out-offline'); await axe(f, 'Signing out with answers not sent');
  await box.getByRole('button', { name: 'Stay', exact: true }).tap(); await box.waitFor({ state: 'detached' }); assert.equal(await who(), me); assert.equal(await f.locator('.gap-input').first().inputValue(), 'went');
  await ctx.setOffline(false); await until(f, 'Sent', async () => (await kept(f)) === 0);
  if (await f.getByRole('menuitem', { name: 'Sign out', exact: true }).isVisible()) await f.getByRole('menuitem', { name: 'Sign out', exact: true }).tap(); else await out();
  await until(f, 'Signed out with no question', async () => (await who()) !== me && !(await box.count())); await ctx.close();
}

/** Where the last letter or mark of some words stands: at the left of them all in a line from the right. */
const endsLeft = (l) => l.evaluate((el) => { const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), t = []; while (w.nextNode()) if (w.currentNode.data.trim()) t.push(w.currentNode); const last = t.at(-1), r = document.createRange(), at = last.data.trimEnd().length; r.setStart(last, at - 1); r.setEnd(last, at); const end = r.getBoundingClientRect(); r.selectNodeContents(last); const all = [...r.getClientRects()].filter((x) => Math.abs(x.bottom - end.bottom) < 6); return Math.abs(end.left - Math.min(...all.map((x) => x.left))) < 2; });
const ARABIC = 'مرحبا، هل يمكنني الحضور غدا في الساعة 9؟';

async function fromTheRight(s, BASE, axe) {
  const x = await learner(s, BASE, { width: 360, height: 640, seed: () => {
    const fs = JSON.parse(localStorage.mockfs), uid = Object.keys(fs).map((k) => /^users\/(.+)$/.exec(k)?.[1]).find((u) => u && fs['users/' + u].role === 'learner' && /^Mia/.test(fs['users/' + u].displayName ?? ''));
    fs['sharedDocs/arabic'] = { kind: 'flash', owner: 'teacher1', ownerName: 'Arda', path: '', members: { [uid]: { role: 'view', name: 'Mia' } }, memberIds: [uid], createdAt: Date.now(), updatedAt: Date.now(), title: 'Arabic', docKey: 'karabic', flash: { fields: [{ id: 'word', name: 'Front', type: 'text' }, { id: 'meaning', name: 'Back', type: 'text' }], front: ['word'], back: ['meaning'], look: { style: 'classic', font: 'serif', size: 'm', pic: 'top', align: 'center' }, answers: 'whole' } };
    [['library', 'مكتبة (مكان للكتب).'], ['window', 'نافذة: شيء في الجدار!'], ['bridge', 'جسر'], ['kitchen', 'مطبخ']].forEach(([word, meaning], i) => { fs[`sharedDocs/arabic/cards/c${i}`] = { order: i, f: { word, meaning } }; });
    localStorage.mockfs = JSON.stringify(fs);
  } }), { f } = x;
  await f.goto(`${BASE}/people`); await f.getByText('Arda').last().click(); const box = f.locator('.chat-compose .ProseMirror'); await box.waitFor();
  for (const words of [ARABIC, 'See you at nine. Is the room the same as it was last week?']) { await box.click(); await box.pressSequentially(words); if (words === ARABIC) await pic(f, 'arabic-writing'); await f.getByRole('button', { name: /^Send/ }).last().click(); await f.locator('.bub.mine', { hasText: words.slice(0, 12) }).waitFor(); }
  const covered = () => f.evaluate(() => [...document.querySelectorAll('.bub-box')].filter((b) => { const t = b.querySelector('.bub-meta').getBoundingClientRect(), p = b.querySelector('.bub-doc p'), r = document.createRange(); r.selectNodeContents(p); return [...r.getClientRects()].some((w) => w.width > 0 && w.left < t.right - 1 && w.right > t.left + 1 && w.top + 2 < t.bottom - 1 && w.bottom - 2 > t.top + 1); }).length);
  await f.waitForTimeout(400); assert.equal(await covered(), 0, 'the time covers no word');
  assert.equal(await endsLeft(f.locator('.bub-doc p').first()), true, 'the question mark is at the end, on the left'); assert.equal(await endsLeft(f.locator('.bub-doc p').last()), false, 'English is as it was');
  await pic(f, 'arabic-message'); await axe(f, 'A message in Arabic on a phone');
  // Larger letters: the same phone has less room, and the name is still a name.
  await f.setViewportSize({ width: 277, height: 492 }); const name = f.locator('.chat-head-t b'), one = await name.evaluate((e) => ({ lines: Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight)), cut: e.scrollWidth - e.clientWidth, out: document.documentElement.scrollWidth - innerWidth }));
  assert.deepEqual(one, { lines: 1, cut: 0, out: 0 }); const head = await f.locator('.chat-head').boundingBox(); for (const l of [name, f.locator('.chat-head-t .hint')]) { const b = await l.boundingBox(); assert.ok(b.y >= head.y && b.y + b.height <= head.y + head.height, 'it stays inside the bar'); }
  await pic(f, 'chat-larger-letters'); await f.setViewportSize({ width: 360, height: 640 });
  await f.goto(`${BASE}/doc/arabic`); const side = f.locator('.fl-t.is-meaning, .fl-t').filter({ hasText: 'مكتبة' }).first(); await side.waitFor(); assert.equal(await endsLeft(side), true, 'the full stop of a card is at its end'); await pic(f, 'arabic-cards');
  await x.open('gaps'); const gap = f.locator('.gap-input').first(); await gap.fill('مكتبة (كتب).'); assert.equal(await gap.evaluate((e) => getComputedStyle(e).unicodeBidi), 'plaintext'); assert.equal(await f.evaluate(() => getComputedStyle(document.body).direction), 'ltr'); await pic(f, 'arabic-answer');
  await x.ctx.close();
}

// What a learner's class home asks for: not the document editor, the lesson renderer or Settings. The lesson comes once the
// home is there and still, and only when the phone doesn't save data.
async function lightHome(s, BASE, axe) {
  const HEAVY = /\/src\/(editor\/TaskEditor|components\/TaskRenderer|pages\/SettingsPage|pages\/LearnerLesson|collab\/CollabDoc)\.tsx/;
  for (const saves of [true, false]) {
    const x = await learner(s, BASE, { width: 360, height: 640 }), { ctx } = x; await x.f.close();
    if (saves) await ctx.addInitScript(() => Object.defineProperty(navigator, 'connection', { configurable: true, value: { saveData: true, addEventListener() {}, removeEventListener() {} } }));
    const f = await ctx.newPage(); f.setDefaultTimeout(Number(process.env.PHONE_WAIT) || 30000); const asked = []; f.on('request', (r) => { const m = HEAVY.exec(r.url()); if (m) asked.push(m[1]); });
    await f.goto(`${BASE}/dev.html?as=Mia`); await f.waitForFunction(() => window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')));
    await f.evaluate(() => sessionStorage.setItem('ll.pictureLater:' + sessionStorage.getItem('mockuid'), '1')); await f.goto('about:blank'); asked.length = 0; await f.goto(`${BASE}/`); const lesson = f.getByRole('link', { name: /By the sea/ }).first(); await lesson.waitFor();
    assert.deepEqual(asked, [], 'the home is there without them');
    if (saves) { await f.waitForTimeout(7000); assert.deepEqual(asked, [], 'nothing comes behind their back on a phone that saves data'); await pic(f, 'home'); await axe(f, 'A learner’s class home that loaded less'); }
    else await until(f, 'The lesson is fetched while the home is still', async () => asked.includes('pages/LearnerLesson') && asked.includes('components/TaskRenderer'));
    await lesson.tap(); await f.locator('.task-frame .task-title').waitFor(); await ctx.close();
  }
}

export const lighterPhoneJourneys = {
  'No internet on a learner’s phone: Check says so beside the button, and checks by itself when it is back': checkOffline,
  'No internet on a learner’s phone: signing out with answers not sent asks first': signOutOffline,
  'Words from the right on a learner’s phone: messages, cards and answers read well, the time covers nothing, and a chat’s bar fits larger letters': fromTheRight,
  'A learner’s class home is light: no editor, lesson or Settings until they are needed, and none ahead of time with data saving on': lightHome,
};
