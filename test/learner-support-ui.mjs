// Support for one learner: their teacher turns on what helps, and it is on every page of theirs and on nobody else's.
// Journeys of test/smoke.mjs. SUPPORT_SHOTS=<folder> keeps pictures.
import assert from 'node:assert/strict';

const SHOTS = process.env.SUPPORT_SHOTS;
const pic = async (p, name) => { if (SHOTS) { await p.waitForTimeout(900); await p.screenshot({ path: `${SHOTS}/${name}.png` }); } };
const until = async (p, what, f, ms = 20000) => { let last; for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(100)) { last = await f().catch((e) => String(e)); if (last === true) return; } assert.fail(`${what}: ${JSON.stringify(last)}`); };
const db = (p) => p.evaluate(() => JSON.parse(localStorage.mockfs));

/** A lesson with a recording whose script is hidden, one with it in an exam, and a minigame. */
const seed = (p) => p.evaluate(async () => {
  const fs = JSON.parse(localStorage.mockfs), c = JSON.parse(localStorage.mockdemo).classId;
  const n = 8000 * 40, b = new Uint8Array(44 + n), v = new DataView(b.buffer), str = (at, s) => [...s].forEach((ch, i) => (b[at + i] = ch.charCodeAt(0)));
  str(0, 'RIFF'); v.setUint32(4, 36 + n, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); str(36, 'data'); v.setUint32(40, n, true); b.fill(128, 44);
  let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768));
  fs[`classes/${c}/media/walk`] = { kind: 'link', url: 'data:audio/wav;base64,' + btoa(s), duration: 40, size: 0, title: 'The Sunday walk', public: true };
  fs[`classes/${c}/mediaScripts/walk`] = { script: [{ t: 0, e: 12, who: 'Nina', text: 'We always walk along the river on Sundays.' }, { t: 12, e: 25, who: 'Tom', text: 'Yes, and we stop at the old bridge for coffee.' }, { t: 25, e: 38, who: 'Nina', text: 'Last week it rained, so we took the bus home.' }], aiGenerated: false };
  const P = (...content) => ({ type: 'paragraph', content }), T = (text) => ({ type: 'text', text }), gap = (id) => ({ type: 'gap', attrs: { id } });
  const sound = { type: 'media', attrs: { media: 'walk', title: 'The Sunday walk', scriptMode: 'none' } }, base = { hidden: false, locked: false, topicId: null, schedule: null, taskCount: 1, createdAt: Date.now() };
  const listening = { kind: 'task', title: 'The Sunday walk', instructions: 'Listen and complete the sentences.', order: 0, hidden: false, locked: false, content: { type: 'doc', content: [sound, P(T('They walk along the '), gap('q1'), T('.')), P(T('They stop for '), gap('q2'), T('.')), P(T('They went home by '), gap('q3'), T('.'))] } };
  const { newMini } = await import('/src/minigames/model.ts'), mini = { ...newMini('bridge'), look: 'young', settings: { ...newMini('bridge').settings, time: 60 }, items: [['river', 'Water that runs to the sea.'], ['bridge', 'It takes you over a river.'], ['coffee', 'A hot drink made from beans.'], ['library', 'You can borrow books here.'], ['breakfast', 'The first meal of the day.']].map(([w, c]) => ({ w, c })) };
  const lesson = (id, more, tasks) => { fs[`classes/${c}/items/${id}`] = { type: 'lesson', ...base, ...more, taskCount: tasks.length }; tasks.forEach((t, i) => { fs[`classes/${c}/items/${id}/tasks/${id}-${i + 1}`] = { ...t, order: i }; }); };
  lesson('listen', { title: 'A walk by the river', order: 90 }, [listening, { ...listening, title: 'Words to remember', instructions: 'Play the game.', content: { type: 'doc', content: [{ type: 'miniGame', attrs: { id: 'g1', mini } }] } }]);
  lesson('exam', { title: 'Listening test', order: 91, type: 'exam', exam: { minutes: 20 } }, [listening]);
  localStorage.mockfs = JSON.stringify(fs);
  const of = (name) => Object.entries(fs).find(([k, x]) => k.startsWith(`classes/${c}/learners/`) && x.displayName.startsWith(name));
  return { c, mia: of('Mia')[0].split('/').pop(), name: of('Mia')[1].displayName, leo: Object.entries(fs).find(([k, x]) => k.startsWith(`classes/${c}/learners/`) && !x.displayName.startsWith('Mia'))[1].displayName };
});
/** The same browser's storage in a window of its own, as somebody. */
async function open(s, BASE, as, phone = false) {
  const ctx = await s.p.context().browser().newContext({ ...(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 860 } }), deviceScaleFactor: SHOTS ? (phone ? 3 : 2) : 1, storageState: await s.ctx.storageState() });
  await ctx.addInitScript(() => { window.__miniQuality = 0; window.__miniIntro = false; });
  const p = await ctx.newPage(); p.on('pageerror', (e) => s.errors.push('Crash: ' + e.message));
  await p.goto(`${BASE}/dev.html?as=${encodeURIComponent(as)}`); await p.waitForFunction(() => window.__mockDone && sessionStorage.getItem('mockuid'));
  return p;
}
const reads = (p) => p.evaluate(() => { const h = document.documentElement; return [h.classList.contains('rd-clear'), getComputedStyle(h).getPropertyValue('--rd-size').trim()]; });

async function computer(s, BASE, axe) {
  const { p } = s, d = await seed(p), at = `classes/${d.c}/support/${d.mia}`;
  await p.goto(`${BASE}/class/${d.c}?learner=${d.mia}`); await p.locator('.ld-head').waitFor(); await pic(p, '1-learner-page');
  await p.getByRole('button', { name: 'Support', exact: true }).click();
  const w = p.getByRole('dialog', { name: 'Support for Mia' }); await w.getByText('Set what helps. You don’t need to say why.').waitFor();
  assert.equal(await w.locator('input, textarea, [contenteditable=true]').count(), 0, 'there is nowhere to write a reason');
  for (const name of ['Clearer font', 'Script with sound and video', 'Simple look for minigames']) { await w.getByRole('switch', { name }).click(); await until(p, name, async () => (await w.getByRole('switch', { name }).getAttribute('aria-checked')) === 'true'); }
  await w.getByRole('radio', { name: 'Large', exact: true }).click(); await w.getByRole('radio', { name: 'Extra large' }).click();
  await w.getByRole('radio', { name: '50%' }).click();
  await until(p, 'all of it is kept', async () => JSON.stringify(Object.entries((await db(p))[at] ?? {}).sort()) === JSON.stringify([['extra', 50], ['font', 'clear'], ['script', true], ['simple', true], ['size', 'XL']]) || (await db(p))[at]);
  await axe(p, 'Support for a learner'); await pic(p, '2-support-computer'); await p.keyboard.press('Escape'); await w.waitFor({ state: 'detached' });
  // Nothing on the page behind says that it is on.
  assert.doesNotMatch(await p.locator('.ld').innerText(), /Clearer font|Extra large|Simple look/);

  // Mia: her pages, the hidden script, the simple look, and what is on in plain words.
  const m = await open(s, BASE, 'Mia'), script = m.getByRole('button', { name: 'Show the script' });
  await until(m, 'larger, clearer words', async () => (await reads(m)).join() === 'true,1.32' || reads(m));
  await m.goto(`${BASE}/learn/listen`); await script.first().click(); await m.getByText('We always walk along the river on Sundays.').waitFor(); await pic(m, '4-listening-hidden-with-script');
  await m.goto(`${BASE}/learn/listen?task=listen-2`); await m.locator('[data-game=bridge]').first().waitFor(); assert.equal(await m.locator('[data-game=bridge]').first().getAttribute('data-look'), 'simple'); await pic(m, '5-minigame-simple');
  // A game of one minute lasts a minute and a half for her, on her own.
  await m.getByRole('button', { name: 'Play', exact: true }).click(); const secs = async (q) => { const t = await q.locator('.pp-clock').getAttribute('aria-label'); const [a, b] = t.split(/[: ]/); return [t, a * 60 + Number(b)]; };
  await until(m, 'one and a half minutes', async () => { const [t, n] = await secs(m); return (n > 60 && n <= 90) || t; });
  await m.goto(`${BASE}/settings#set-text-size-and-reading`); const note = m.locator('.lsup-mine'); await note.getByText('Your teacher turned these on for you').waitFor(); await note.scrollIntoViewIfNeeded();
  assert.deepEqual(await note.locator('li').allInnerTexts(), ['Clearer font', 'Extra large text', 'The script, with sound and video', 'Minigames with a simple look', '50% more time in tests and in games you play alone']); await axe(m, 'What a teacher turned on, in Settings'); await pic(m, '3-learner-settings');
  // Not in a test, unless it is allowed there.
  const start = async () => { await m.goto(`${BASE}/learn/exam`); await m.getByRole('button', { name: 'Start the exam' }).click(); await m.getByRole('button', { name: /^Play/ }).first().waitFor(); };
  await m.goto(`${BASE}/learn/exam`); await m.getByRole('button', { name: 'Start the exam' }).waitFor(); assert.match(await m.locator('body').innerText(), /20 minutes, and 10 more for you/); await pic(m, '8-test-extra-time');
  await start(); assert.deepEqual(Object.entries(await db(m)).find(([k]) => k.includes('/examRuns/i_exam_'))[1].extra, { percent: 50 }); await m.waitForTimeout(1500); assert.equal(await script.count(), 0, 'a listening test gave the script');
  await m.evaluate(async (c) => { const { doc, updateDoc } = await import('/test/mock/firestore.ts'); await updateDoc(doc({}, `classes/${c}/items/exam`), { exam: { minutes: 20, scripts: true } }); }, d.c);
  await m.goto(`${BASE}/learn/exam`); await script.first().waitFor();
  // Her own choice comes first, and stays.
  await m.goto(`${BASE}/settings#set-text-size-and-reading`); await m.getByRole('switch', { name: 'Clearer font' }).click(); await m.getByRole('radio', { name: 'Medium' }).click();
  await until(m, 'her own choice', async () => (await reads(m)).join() === 'false,1' || reads(m)); await m.reload(); await m.locator('.lsup-mine').waitFor(); assert.equal((await reads(m)).join(), 'false,1'); await m.context().close();

  // A classmate: none of it.
  const l = await open(s, BASE, d.leo.split(' ')[0]); await l.goto(`${BASE}/learn/listen`); await l.getByRole('button', { name: /^Play/ }).first().waitFor(); await l.waitForTimeout(1500);
  assert.equal(await l.getByRole('button', { name: 'Show the script' }).count(), 0); assert.equal((await reads(l)).join(), 'false,1'); await pic(l, '6-classmate-listening');
  await l.goto(`${BASE}/learn/listen?task=listen-2`); await l.locator('[data-game=bridge]').first().waitFor(); assert.equal(await l.locator('[data-game=bridge]').first().getAttribute('data-look'), 'young'); await pic(l, '7-classmate-minigame');
  await l.goto(`${BASE}/settings#set-text-size-and-reading`); await l.getByRole('switch', { name: 'Clearer font' }).waitFor(); assert.equal(await l.locator('.lsup-mine').count(), 0); await l.context().close();

  // All of it off again: nothing is kept.
  await p.getByRole('button', { name: 'Support', exact: true }).click(); await w.getByRole('radio', { name: 'Normal' }).click();
  for (const name of ['Clearer font', 'Script with sound and video', 'Simple look for minigames']) { await w.getByRole('switch', { name }).click(); await until(p, name, async () => (await w.getByRole('switch', { name }).getAttribute('aria-checked')) === 'false'); }
  await w.getByRole('radio', { name: 'None' }).click();
  await until(p, 'nothing is kept', async () => (await db(p))[at] === undefined || (await db(p))[at]);
}

async function phone(s, BASE, axe) {
  const d = await seed(s.p), t = await open(s, BASE, 'teacher', true);
  await t.goto(`${BASE}/class/${d.c}?learner=${d.mia}`); await t.getByRole('button', { name: /^More/ }).first().tap();
  await t.getByRole('button', { name: /^Support/ }).tap(); const w = t.getByRole('dialog', { name: 'Support for Mia' });
  await w.getByRole('switch', { name: /^Clearer font/ }).tap(); await w.getByRole('radio', { name: 'Large', exact: true }).tap(); await w.getByRole('switch', { name: /^Script/ }).tap();
  await until(t, 'it is kept', async () => { const x = (await db(t))[`classes/${d.c}/support/${d.mia}`]; return (x?.font === 'clear' && x.size === 'L' && x.script === true) || x; });
  assert.equal(await t.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true); await axe(t, 'Support for a learner on a phone'); await pic(t, '2-support-phone');
  s.p.context(); await s.p.evaluate((fs) => { localStorage.mockfs = fs; }, await t.evaluate(() => localStorage.mockfs)); await t.context().close();
  const m = await open(s, BASE, 'Mia', true); await m.goto(`${BASE}/learn/listen`); await m.getByRole('button', { name: 'Show the script' }).first().tap(); await m.getByText('We always walk along the river on Sundays.').waitFor();
  assert.equal(await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true); await pic(m, '4-listening-phone'); await m.context().close();
}

export const learnerSupport = { 'Support for a learner is theirs alone, on every page': computer, 'Support for a learner on a phone': phone };
