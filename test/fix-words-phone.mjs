// A teacher on a phone corrects a typing mistake (src/components/FixWords.tsx): hold the words, correct them, done.
// Journeys of test/smoke.mjs. FIX_SHOTS=<folder> keeps pictures.
import assert from 'node:assert/strict';
import { teachOnPhone } from './phone-teacher.mjs';

const until = async (p, what, f, ms = 20000) => { let last; for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(150)) { last = await f().catch((e) => String(e)); if (last === true) return; } assert.fail(`${what}: ${JSON.stringify(last)}`); };
const pic = async (p, name) => { if (process.env.FIX_SHOTS) { await p.waitForTimeout(350); await p.screenshot({ path: `${process.env.FIX_SHOTS}/${name}.png` }); } };
const t = (text, ...marks) => ({ type: 'text', text, ...(marks.length ? { marks: marks.map((type) => ({ type })) } : {}) }), para = (...content) => ({ type: 'paragraph', content });
const li = (...content) => ({ type: 'listItem', content: [para(...content)] });
const CONTENT = [
  { type: 'textBox', attrs: { style: 'info', tone: 'sky', label: 'In this lesson you will', symbol: '→' }, content: [{ type: 'bulletList', content: [li(t('talk about experiences')), li(t('use the present perfect with '), t('ever', 'bold'), t(' and never')), li(t('ask '), t('follow-up', 'bold'), t(' questoins'))] }] },
  { type: 'heading', attrs: { level: 1 }, content: [t('Before you raed')] },
  para(t('She '), { type: 'gap', attrs: { id: 'g1', answers: ['has'] } }, t(' been to Japan.')),
  { type: 'mcq', attrs: { id: 'q1', prompt: 'Wich word is right?', options: ['in', 'teh', 'on'], correct: 1, multi: false } },
  para(t('Have you met him?'), { type: 'choice', attrs: { id: 'q2', options: ['Yes, I have', 'Yes, I did'], correct: 0, multi: false, display: 'radio' } }),
  { type: 'table', content: [{ type: 'tableRow', content: [{ type: 'tableCell', content: [para(t('go'))] }, { type: 'tableCell', content: [para(t('gone'))] }] }] },
  para(t('The last line of the task.')),
];
/** A phone with the teacher in it, and one task to look at. */
async function phone(s, BASE, { width = 390, height = 844, style = 'adult', dark = false } = {}) {
  const { p, demo: d } = s;
  const at = `classes/${d.classId}/items/${d.itemId}/tasks`;
  await p.evaluate(({ at, d, content, style }) => {
    const fs = JSON.parse(localStorage.mockfs); for (const k in fs) if (k.startsWith(at + '/')) delete fs[k];
    const key = { g1: { kind: 'gap', answers: ['has'] }, q1: { kind: 'mcq', correct: 1 }, q2: { kind: 'mcq', correct: 0 } };
    fs[at + '/one'] = { kind: 'task', title: 'Talk about it', instructions: 'Work in pairs. Ask and anser.', order: 0, hidden: false, locked: false, content: { type: 'doc', content } }; fs[at + '/one/private/key'] = key;
    fs[at + '/two'] = { kind: 'task', title: 'The next task', instructions: '', order: 1, hidden: false, locked: false, content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Two' }] }] } };
    fs[`classes/${d.classId}`].lessonStyle = style;
    localStorage.mockfs = JSON.stringify(fs);
  }, { at, d, style, content: CONTENT.map((n) => JSON.parse(JSON.stringify(n), (k, v) => (v && v.correct !== undefined && v.options ? { ...v, correct: -1 } : v?.answers ? { ...v, answers: [] } : v))) });
  const kept = await p.evaluate(() => [{ ...localStorage }, { ...sessionStorage }]);
  const ctx = await s.ctx.browser().newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, reducedMotion: 'reduce', colorScheme: dark ? 'dark' : 'light', deviceScaleFactor: process.env.FIX_SHOTS ? 2 : 1 });
  await ctx.addInitScript(([l, dark]) => { if (!localStorage.copied) { for (const k in l) localStorage.setItem(k, l[k]); localStorage.copied = '1'; } if (dark) { localStorage.setItem('theme', 'dark'); document.addEventListener('DOMContentLoaded', () => (document.documentElement.dataset.theme = 'dark')); } }, [kept[0], dark]);
  const open = async (uid, address, who) => { const q = await ctx.newPage(); q.on('pageerror', (e) => s.errors.push(`${who}: ${e.message}`)); q.setDefaultTimeout(30000); await q.goto(`${BASE}/test/mock/store.ts`); await q.evaluate(([x, uid]) => { for (const k in x) sessionStorage.setItem(k, x[k]); if (uid) sessionStorage.setItem('mockuid', uid); }, [kept[1], uid]); await q.goto(address); return q; };
  const url = `${BASE}/class/${d.classId}/lesson/${d.itemId}?task=one`, f = await open('', url, `Phone ${width}`);
  await f.locator('.frame-body').getByText('talk about experiences').waitFor();
  await f.locator('.wait-cover').waitFor({ state: 'detached' }); // nobody presses words through “One moment…”
  const store = () => f.evaluate(() => JSON.parse(localStorage.mockfs));
  return { f, ctx, open, url, at, store, sheet: f.getByRole('dialog', { name: 'Correct these words' }), task: async () => (await store())[at + '/one'], key: async () => (await store())[at + '/one/private/key'], undo: f.locator('.undo-toast') };
}
const words = (n) => (n.text ?? (n.content ?? []).map(words).join(''));
// On the first word: a line's own box goes on to the edge of the task.
const tapOn = async (f, text) => { const line = f.locator('.frame-inner').getByText(text).first(), h = (await line.boundingBox()).height; await line.tap({ position: { x: 12, y: Math.min(12, h / 2) } }); };
// One session for each page, kept open: closing one ends setOffline too.
const sessions = new WeakMap(), cdp = async (f) => { if (!sessions.has(f)) sessions.set(f, await f.context().newCDPSession(f)); return sessions.get(f); };
/** A finger that rests there. */
const holdAt = async (f, x, y) => { const c = await cdp(f); await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 0 }] }); await f.waitForTimeout(750); await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await f.waitForTimeout(150); };
const holdOn = async (f, text) => { const line = f.locator('.frame-inner').getByText(text).first(); await line.evaluate((e) => { const r = e.getBoundingClientRect(); if (r.top < 100 || r.bottom > innerHeight - 100) e.scrollIntoView({ block: 'center' }); }); await f.waitForTimeout(100); const b = await line.boundingBox(); await holdAt(f, b.x + 12, b.y + Math.min(12, b.height / 2)); };
const correct = async (x, line, now) => { await holdOn(x.f, line); await x.sheet.waitFor(); await x.sheet.getByRole('textbox').fill(now); await x.sheet.getByRole('button', { name: 'Save', exact: true }).tap(); await x.sheet.waitFor({ state: 'detached' }); };
const silent = async (f) => { const said = await f.evaluate(() => document.body.innerText); assert.ok(!/\bSav(ing|ed)\b/.test(said), 'it says Saving or Saved'); };

async function corrects(s, BASE) {
  const x = await phone(s, BASE), { f, sheet } = x, line = 'ask follow-up questions';
  await pic(f, '1-before');
  // A tap is the task's own, wherever it is: on plain words nothing opens, and on an option it chooses it, by its words too.
  await f.getByText('questoins').tap(); await f.locator('.mcq-q .opt').nth(2).getByText('on', { exact: true }).tap(); assert.ok(await f.locator('.mcq-q input').nth(2).isChecked(), 'a tap on the words of an option doesn’t choose it'); assert.equal(await sheet.count(), 0, 'a tap opens the words');
  // Hold, correct, done. A list line keeps its bold words.
  await holdOn(f, 'questoins'); await sheet.waitFor(); await sheet.getByRole('heading', { name: 'Correct these words' }).waitFor();
  assert.equal(await sheet.getByRole('textbox').inputValue(), 'ask follow-up questoins');
  assert.ok(await sheet.getByRole('textbox').evaluate((e) => e === document.activeElement), 'the keyboard is not open');
  await sheet.getByRole('textbox').fill(line);
  for (const b of await sheet.getByRole('button').all()) { const r = await b.boundingBox(); assert.ok(r.height >= 44 && r.width >= 44, 'a button is under 44 px'); }
  await f.evaluate(() => { document.documentElement.style.setProperty('--kb', '290px'); document.documentElement.style.setProperty('--vv-h', `${innerHeight - 290}px`); }); await pic(f, '2-writing');
  await f.evaluate(() => { document.documentElement.style.setProperty('--kb', '0px'); document.documentElement.style.setProperty('--vv-h', `${innerHeight}px`); });
  await sheet.getByRole('button', { name: 'Save', exact: true }).tap(); await sheet.waitFor({ state: 'detached' });
  await x.undo.getByText('Your words are corrected.').waitFor(); await silent(f); await pic(f, '3-done-with-undo');
  await until(f, 'it is not saved', async () => words((await x.task()).content).includes(line));
  assert.deepEqual((await x.task()).content.content[0].content[0].content[2].content[0].content, [t('ask '), t('follow-up', 'bold'), t(' questions')]);
  await silent(f);
  // Undo, then again. An earlier version is there, as from the editor.
  await x.undo.getByRole('button', { name: 'Undo' }).tap(); await f.getByText('questoins').waitFor();
  await until(f, 'Undo is not saved', async () => words((await x.task()).content).includes('ask follow-up questoins'));
  assert.ok(Object.keys(await x.store()).some((k) => k.startsWith(x.at + '/one/versions/')), 'no earlier version');
  // The title, the instruction, a heading, a question and its choices.
  await correct(x, 'Talk about it', 'Talk about them'); await correct(x, 'Work in pairs. Ask and anser.', 'Work in pairs. Ask and answer.'); await correct(x, 'Before you raed', 'Before you read');
  await correct(x, 'Wich word is right?', 'Which word is right?'); await correct(x, 'teh', 'the'); await correct(x, 'Have you met him?', 'Have you met her?'); await correct(x, 'Yes, I did', 'Yes, I do');
  await until(f, 'not all of it is saved', async () => { const k = await x.task(), c = k.content.content; return (k.title === 'Talk about them' && k.instructions === 'Work in pairs. Ask and answer.' && words(c[1]) === 'Before you read' && c[3].attrs.prompt === 'Which word is right?' && c[3].attrs.options.join() === 'in,the,on' && words(c[4]) === 'Have you met her?' && c[4].content[1].attrs.options[1] === 'Yes, I do') || k; });
  const key = await x.key(); assert.equal(key.q1.correct, 1); assert.equal(key.q2.correct, 0); assert.deepEqual(key.g1.answers, ['has']);
  assert.ok(!JSON.stringify(await x.task()).includes('"fix"'), 'where the lines are went into the task');
  // The letter still tries the answer, as for a learner.
  await f.locator('.mcq-q .opt .letter').first().tap(); assert.ok(await f.locator('.mcq-q input').first().isChecked()); assert.equal(await sheet.count(), 0);
  // What a phone leaves alone says so, and opens nothing.
  for (const [text, why, name] of [['been to Japan.', 'This line has answers in it. Use a computer to make this change.', '4-on-a-computer'], ['gone', 'This line is in a table. Use a computer to make this change.']]) {
    await holdOn(f, text); await x.undo.getByText(why).waitFor(); assert.equal(await sheet.count(), 0); if (name) await pic(f, name); await x.undo.getByRole('button', { name: 'Got it' }).tap(); await x.undo.waitFor({ state: 'detached' });
  }
  // The other way in: “Correct words” in the task's •••, then one tap. Cancel and Back leave it, and a tap is the task's again.
  const choose = async () => { await f.locator('.task-more button').tap(); await f.getByRole('menuitem', { name: 'Correct words' }).tap(); await f.getByText('Tap the words to correct').waitFor(); }, asks = f.locator('.fix-pick');
  await choose(); await pic(f, '5-correct-words'); await asks.getByRole('button', { name: 'Cancel' }).tap(); await asks.waitFor({ state: 'detached' }); await choose(); await f.goBack(); await asks.waitFor({ state: 'detached' }); assert.ok(f.url().includes('/lesson/'));
  await choose(); const was = await f.locator('.mcq-q input').first().isChecked(); await f.locator('.mcq-q .opt').nth(1).getByText('the', { exact: true }).tap(); await sheet.waitFor(); assert.equal(await sheet.getByRole('textbox').inputValue(), 'the'); assert.equal(await f.locator('.mcq-q input').first().isChecked(), was, 'the tap also chooses the option'); await asks.waitFor({ state: 'detached' }); await sheet.getByRole('button', { name: 'Cancel', exact: true }).tap(); await sheet.waitFor({ state: 'detached' });
  // The lesson's ••• says it, beside Teach live.
  await f.locator('.suite-topbar').getByRole('button', { name: /^More/ }).tap(); await f.getByText('On a phone you can correct words: hold them. To change tasks, use a tablet or a computer.').waitFor(); await f.waitForTimeout(400); await pic(f, '5-more'); await f.goBack(); await f.getByRole('dialog', { name: 'More' }).waitFor({ state: 'detached' });
  // Cancel, and a tap beside it: only words nobody has changed go away.
  await holdOn(f, 'talk about experiences'); await f.touchscreen.tap(200, 300); await sheet.waitFor({ state: 'detached' });
  await holdOn(f, 'talk about experiences'); await sheet.getByRole('textbox').fill('typed'); await f.touchscreen.tap(200, 300); assert.equal(await sheet.getByRole('textbox').inputValue(), 'typed');
  await sheet.getByRole('textbox').fill('  '); assert.ok(await sheet.getByRole('button', { name: 'Save', exact: true }).isDisabled());
  await sheet.getByRole('button', { name: 'Cancel', exact: true }).tap(); await f.getByText('talk about experiences', { exact: true }).waitFor(); await sheet.waitFor({ state: 'detached' });
  // With the keyboard only.
  const spot = f.getByRole('button', { name: 'Correct “talk about experiences”' }); await spot.focus(); await f.keyboard.press('Shift+Tab'); await f.keyboard.press('Tab');
  assert.ok(await spot.evaluate((e) => getComputedStyle(e).outlineStyle !== 'none' && e.offsetWidth > 100), 'nothing shows which line it is');
  await f.keyboard.press('Enter'); await sheet.waitFor(); await f.keyboard.press('Tab'); assert.equal(await f.evaluate(() => document.activeElement.textContent), 'Cancel'); await f.keyboard.press('Shift+Tab');
  await f.keyboard.press('End'); await f.keyboard.type(' you had'); await f.keyboard.press('Enter'); await sheet.waitFor({ state: 'detached' });
  await until(f, 'Enter is not saved', async () => words((await x.task()).content).includes('talk about experiences you had'));
  await until(f, 'the keyboard lost its place', () => f.evaluate(() => document.activeElement?.getAttribute('aria-label') === 'Correct “talk about experiences you had”'));
  // A bigger screen has the editor, and nothing of this.
  await f.setViewportSize({ width: 1280, height: 800 }); await f.locator('.ProseMirror').first().waitFor(); assert.equal(await f.locator('.fix-spot').count(), 0);
  await x.ctx.close();
}

/** The words opened after a finger rested there. If not, what the page heard of the finger is said: this failed once in five on a busy computer. */
const hears = (f) => f.evaluate(() => { window.heard = []; for (const k of ['touchstart', 'touchmove', 'touchend', 'touchcancel', 'contextmenu', 'scroll', 'click']) window.addEventListener(k, (e) => { const p = e.changedTouches?.[0] ?? e; window.heard.push([k, Math.round(e.timeStamp), Math.round(performance.now()), Math.round(p.clientX ?? 0), Math.round(p.clientY ?? 0), String(e.target?.className ?? e.target?.nodeName).slice(0, 40), e.isTrusted, e.defaultPrevented]); }, { capture: true, passive: true }); });
const opened = async (f, sheet, step) => { try { await sheet.waitFor({ timeout: 15000 }); } catch { const heard = await f.evaluate(() => ({ heard: window.heard?.slice(-30), toast: document.querySelector('.undo-toast')?.textContent, scroll: [...document.querySelectorAll('.frame-body')].map((e) => e.scrollTop), spots: document.querySelectorAll('.fix-spot').length })); assert.fail(`${step}: the words didn’t open: ${JSON.stringify(heard)}`); } };

async function fits(s, BASE) {
  for (const [width, height, style, dark] of [[320, 568, 'adult'], [430, 932, 'young'], [390, 844, 'exam'], [390, 844, 'adult', true], [568, 320, 'adult']]) {
    const x = await phone(s, BASE, { width, height, style, dark }), { f, sheet } = x, what = `${width}×${height} ${style}${dark ? ' dark' : ''}`;
    await f.locator(`.task-frame[data-lesson-style=${style}]`).waitFor();
    // Room for a finger: 20 px above the middle of a line that stands alone still opens it.
    await hears(f); const h = f.locator('.frame-body h3').first(); await h.scrollIntoViewIfNeeded(); const b = await h.boundingBox();
    await holdAt(f, b.x + 20, b.y + b.height / 2 - 20); await opened(f, sheet, `${what}, above a line`); assert.equal(await sheet.getByRole('textbox').inputValue(), 'Before you raed', what); await sheet.getByRole('button', { name: 'Cancel', exact: true }).tap(); await sheet.waitFor({ state: 'detached' });
    // The phone is busy while the finger rests, and hears it down and up together: it rested long enough all the same.
    if (style === 'exam') { const c = await cdp(f), at = [{ x: b.x + 20, y: b.y + b.height / 2, id: 0 }]; await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at }); const busy = f.evaluate(() => { const till = performance.now() + 1200; while (performance.now() < till); }); await f.waitForTimeout(800); await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await busy; await opened(f, sheet, `${what}, a busy phone`); await sheet.getByRole('button', { name: 'Cancel', exact: true }).tap(); await sheet.waitFor({ state: 'detached' }); }
    // The foot has the learner's own word, and nothing in it is cut.
    const foot = f.locator('.frame-foot'); await foot.getByRole('button', { name: 'Check', exact: true }).waitFor();
    assert.deepEqual(await foot.evaluate((e) => [...e.querySelectorAll('button')].filter((b) => { const t = document.createRange(); t.selectNodeContents(b); const w = t.getBoundingClientRect(), r = b.getBoundingClientRect(); return w.left < r.left || w.right > r.right || r.right > innerWidth; }).map((b) => b.textContent || b.ariaLabel)), [], `${what}: cut at the foot`);
    // The last line, with the keyboard open: the field, both buttons and the line itself are above it.
    const last = f.getByText('The last line of the task.'); await last.scrollIntoViewIfNeeded(); await holdOn(f, 'The last line of the task.'); await opened(f, sheet, `${what}, the last line`);
    const kb = Math.round(height * (height > width ? .42 : .5));
    await f.evaluate((kb) => { document.documentElement.style.setProperty('--kb', `${kb}px`); document.documentElement.style.setProperty('--vv-h', `${innerHeight - kb}px`); document.documentElement.toggleAttribute('data-keyboard', true); dispatchEvent(new Event('resize')); }, kb); await f.waitForTimeout(500);
    const seen = await f.evaluate((kb) => { const r = (q) => document.querySelector(q).getBoundingClientRect(), box = r('.fix-sheet'), on = r('.fix-spot.on'); return { left: box.left, right: innerWidth - box.right, bottom: innerHeight - kb - box.bottom, top: box.top, over: [...document.querySelectorAll('.fix-sheet :is(textarea, button)')].filter((e) => { const b = e.getBoundingClientRect(); return b.left < 0 || b.right > innerWidth || b.bottom > innerHeight - kb || b.top < 0 || !e.contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)); }).length, line: Math.min(box.top, r('.frame-body').bottom) - on.bottom, lineTop: on.top - r('.frame-body').top, wide: document.documentElement.scrollWidth - innerWidth }; }, kb);
    await pic(f, `over-the-keyboard-${width}x${height}-${style}${dark ? '-dark' : ''}`);
    assert.ok(seen.left >= 0 && seen.right >= 0 && Math.abs(seen.bottom) < 2 && seen.top >= 0 && !seen.over && seen.wide <= 0, `${what}: ${JSON.stringify(seen)}`); // On its side there is no room for the task above the keyboard: the field has the line.
    if (height > width) assert.ok(seen.line >= 0 && seen.lineTop >= 0, `${what}: the line is covered: ${JSON.stringify(seen)}`);
    await x.ctx.close();
  }
  // Turned on its side with words half written: they are still there, and go in.
  const x = await phone(s, BASE), { f, sheet } = x;
  await holdOn(f, 'Before you raed'); await sheet.getByRole('textbox').fill('Before you read'); await f.setViewportSize({ width: 844, height: 390 }); await f.waitForTimeout(400);
  assert.equal(await sheet.getByRole('textbox').inputValue(), 'Before you read'); await pic(f, 'on-its-side'); await sheet.getByRole('button', { name: 'Save', exact: true }).tap();
  await until(f, 'the words are lost', async () => words((await x.task()).content.content[1]) === 'Before you read');
  // On its side it is still a phone: the task shows the new words, and Undo changes them back there too.
  await f.locator('.task-frame .task-body', { hasText: 'Before you read' }).first().waitFor({ state: 'attached' }); await x.undo.getByRole('button', { name: 'Undo' }).tap(); await f.locator('.task-frame .task-body', { hasText: 'Before you raed' }).first().waitFor({ state: 'attached' });
  await until(f, 'Undo is lost', async () => words((await x.task()).content.content[1]) === 'Before you raed');
  await x.ctx.close();
}

async function keeps(s, BASE) {
  // Here the finger rests until the words are open, however slow the computer is: lifted too soon it would be a tap.
  const holdOn = async (q, text) => {
    const at = q.locator('.frame-inner').getByText(text).first(), c = await cdp(q); await at.evaluate((e) => { const r = e.getBoundingClientRect(); if (r.top < 100 || r.bottom > innerHeight - 100) e.scrollIntoView({ block: 'center' }); }); await q.waitForTimeout(100);
    const b = await at.boundingBox(); await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: b.x + 12, y: b.y + Math.min(12, b.height / 2), id: 0 }] });
    await q.getByRole('dialog', { name: 'Correct these words' }).waitFor(); await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await q.waitForTimeout(150);
  };
  const correct = async (z, line, now) => { await holdOn(z.f, line); await z.sheet.getByRole('textbox').fill(now); await z.sheet.getByRole('button', { name: 'Save', exact: true }).tap(); await z.sheet.waitFor({ state: 'detached' }); };
  const { demo: d } = s, x = await phone(s, BASE), { f, sheet } = x;
  await f.evaluate((d) => {
    const fs = JSON.parse(localStorage.mockfs), all = JSON.parse(localStorage.mockauth);
    all.teacher2 = { uid: 'teacher2', email: 'beth@example.com', displayName: 'Beth', password: 'x' }; all.teacher3 = { uid: 'teacher3', email: 'vi@example.com', displayName: 'Vi', password: 'x' };
    fs['users/teacher2'] = { role: 'teacher', displayName: 'Beth', email: 'beth@example.com' }; fs['users/teacher3'] = { role: 'teacher', displayName: 'Vi', email: 'vi@example.com' };
    Object.assign(fs[`classes/${d.classId}`], { coTeachers: { teacher2: { role: 'co', email: 'beth@example.com', name: 'Beth' }, teacher3: { role: 'viewer', email: 'vi@example.com', name: 'Vi' } }, teacherIds: ['teacher2', 'teacher3'] });
    localStorage.mockauth = JSON.stringify(all); localStorage.mockfs = JSON.stringify(fs);
  }, d);
  // A learner has answered. The words of the right answer are corrected: their answer and the right one stay.
  const mia = Object.entries(await x.store()).find(([k, v]) => k.startsWith(`classes/${d.classId}/learners/`) && String(v.displayName).startsWith('Mia'))[1].authUid;
  const L = await x.open(mia, `${BASE}/learn/${d.itemId}?task=one`, 'Mia'); await L.locator('.mcq-q .opt').nth(1).tap(); assert.equal(await L.locator('.fix-spot').count(), 0, 'a learner can correct');
  await tapOn(L, 'talk about experiences').catch(() => L.getByText('talk about experiences').tap()); await holdAt(L, 60, 300); await L.keyboard.press('Escape'); assert.equal(await L.locator('.fix-sheet').count(), 0);
  const answer = async () => Object.entries(await x.store()).find(([k]) => k.startsWith(`classes/${d.classId}/answers/one_`))?.[1].responses?.q1;
  await until(L, 'her answer is not kept', async () => (await answer()) === 1);
  await f.reload(); await f.getByText('talk about experiences').waitFor(); await f.locator('.fix-spot').first().waitFor();
  await correct(x, 'teh', 'the'); await until(f, 'not saved', async () => (await x.task()).content.content[3].attrs.options[1] === 'the');
  await L.locator('.mcq-q .opt', { hasText: /the$/ }).waitFor(); assert.ok(await L.locator('.mcq-q input').nth(1).isChecked()); assert.equal(await answer(), 1); assert.equal((await x.key()).q1.correct, 1); assert.equal((await x.task()).content.content[3].attrs.kept, undefined);
  await L.close();
  // Somebody who only looks can't.
  const V = await x.open('teacher3', x.url, 'Vi'); await V.getByText('talk about experiences').waitFor(); await V.waitForTimeout(800); assert.equal(await V.locator('.fix-spot').count(), 0, 'a viewer can correct'); await V.close();
  // A colleague changes another line while this one is open: both are there.
  const B = await x.open('teacher2', x.url, 'Beth'); await B.getByText('talk about experiences').waitFor(); await B.locator('.fix-spot').first().waitFor(); const y = { ...x, f: B, sheet: B.getByRole('dialog', { name: 'Correct these words' }) };
  await holdOn(f, 'Before you raed'); await sheet.waitFor(); await correct(y, 'Wich word is right?', 'Which word is right?');
  await f.getByText('Which word is right?').waitFor(); await sheet.getByRole('textbox').fill('Before you read'); await sheet.getByRole('button', { name: 'Save', exact: true }).tap();
  await until(f, 'one of the two is lost', async () => { const c = (await x.task()).content.content; return words(c[1]) === 'Before you read' && c[3].attrs.prompt === 'Which word is right?'; });
  // The same line: it says so, nothing is replaced, and the words typed stay to be read.
  await B.getByText('Before you read', { exact: true }).waitFor(); await holdOn(f, 'talk about experiences'); await sheet.getByRole('textbox').fill('talk about my experiences'); await correct(y, 'talk about experiences', 'talk about good experiences');
  await sheet.getByText('Someone else has just changed this line.').waitFor(); await pic(f, 'changed-by-someone-else'); assert.ok(await sheet.evaluate((e) => [...e.querySelectorAll('textarea, p, button')].every((n) => { const b = n.getBoundingClientRect(); return e.contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)); })), 'something lies over the words'); assert.equal(await sheet.getByRole('button', { name: 'Save', exact: true }).count(), 0); assert.equal(await sheet.getByRole('textbox').inputValue(), 'talk about my experiences');
  await sheet.getByRole('button', { name: 'Close', exact: true }).tap(); assert.ok(words((await x.task()).content).includes('talk about good experiences'));
  // At the same moment: both have pressed Save before either has the other's words. The first save is held at the database until the
  // second is in, whatever the speed of the computer. Then the held one asks, the store has the other's until the teacher has chosen, and the words not chosen are kept.
  const hold = (z, op, path) => z.f.evaluate(([op, path]) => sessionStorage.setItem('mockfs-faults', JSON.stringify([{ op, path, count: 1, hold: true }])), [op, path]);
  const held = (z) => until(z.f, 'nothing is held at the database', () => z.f.evaluate(() => !!sessionStorage.getItem('mockfs-held'))), letGo = (z) => z.f.evaluate(() => sessionStorage.removeItem('mockfs-held'));
  const type = async (z, line, now) => { await z.f.getByText(line, { exact: true }).waitFor(); await holdOn(z.f, line); await z.sheet.waitFor(); await z.sheet.getByRole('textbox').fill(now); };
  // With a finger, as a teacher does: a click without one, in the 400 ms after a finger that held was lifted, is taken for that finger's own (longPress.ts) and nothing is saved.
  const press = async (z) => { await z.sheet.getByRole('button', { name: 'Save', exact: true }).tap(); await z.sheet.waitFor({ state: 'detached' }); };
  const line = async () => words((await x.task()).content.content[0].content[0].content[0]), versions = async () => Object.entries(await x.store()).filter(([k]) => k.startsWith(`${x.at}/one/`) && k !== `${x.at}/one/private/key`).map(([, v]) => JSON.stringify(v)).join();
  let now = 'talk about good experiences';
  for (const [late, first, pick] of [[x, y, 'Keep theirs'], [y, x, 'Use mine']]) {
    const [mine, theirs] = [`words held back ${pick.length}`, `words in first ${pick.length}`], ask = late.f.getByRole('button', { name: pick, exact: true });
    await type(late, now, mine); await type(first, now, theirs);
    await hold(late, 'batch', `${x.at}/one`); await press(late); await held(late); await press(first);
    await until(f, 'the first is not in', async () => (await line()) === theirs); await letGo(late);
    await ask.waitFor().catch(() => assert.fail(`both saved the same line, and nobody was asked (${pick}). There now: ${now}`)); await late.f.getByText(`Theirs: “${theirs}”`).waitFor(); await late.f.getByText(`Yours: “${mine}”`).waitFor();
    assert.equal(await line(), theirs, 'it was changed before anybody chose'); assert.equal(await first.f.getByRole('button', { name: pick, exact: true }).count(), 0, 'the one who was in first is asked');
    await until(late.f, 'a notice says that the words are corrected, over the question', async () => (await late.f.getByText('Your words are corrected.').count()) === 0, 4000);
    await ask.tap(); now = pick === 'Use mine' ? mine : theirs; const other = pick === 'Use mine' ? theirs : mine;
    await until(f, `“${pick}” is not what is there`, async () => (await line()) === now); await until(f, 'the words not chosen are lost', async () => (await versions()).includes(other));
    for (const z of [late, first]) await z.f.getByText(now, { exact: true }).waitFor();
  }
  // Save pressed in the very moment a colleague's words come in, before the page has drawn them: the window stays, says so, and keeps what was typed.
  await type(y, now, 'typed by the second'); await hold(y, 'get', `${x.at}/one`); await type(x, now, 'from the first'); await press(x); await held(y);
  await B.evaluate(() => {
    // React draws through a message to itself. The first one after the words are read is that drawing: Save is pressed just before it.
    const post = MessagePort.prototype.postMessage;
    MessagePort.prototype.postMessage = function (...a) { MessagePort.prototype.postMessage = post; document.addEventListener('submit', () => { window.__pressedIn = document.querySelector('.fix-gone') ? 'late' : 'time'; }, { capture: true, once: true }); document.querySelector('.fix-sheet button[type=submit]').click(); return post.apply(this, a); };
    sessionStorage.removeItem('mockfs-held');
  });
  await until(B, 'Save was not pressed before the words were drawn', () => B.evaluate(() => window.__pressedIn === 'time'));
  await B.getByText('Someone else has just changed this line.').waitFor().catch(() => assert.fail('the words typed are lost, and nobody was told')); assert.equal(await y.sheet.getByRole('textbox').inputValue(), 'typed by the second'); assert.equal(await line(), 'from the first');
  await y.sheet.getByRole('button', { name: 'Close', exact: true }).tap(); await B.close();
  // No connection: the words stay, it says so, and they go in by themselves.
  await x.undo.waitFor({ state: 'detached', timeout: 15000 }).catch(() => {});
  await holdOn(f, 'Work in pairs. Ask and anser.'); await sheet.waitFor(); await sheet.getByRole('textbox').fill('Work in pairs. Ask and answer.'); await x.ctx.setOffline(true); // after the finger is lifted: that lets go of the browser's own controls, and the connection with them
  await until(f, 'still online', () => f.evaluate(() => !navigator.onLine)); await sheet.getByRole('button', { name: 'Save', exact: true }).tap(); await sheet.waitFor({ state: 'detached' }); await x.undo.getByText('Learners see them when you’re back online.').waitFor(); await silent(f); await pic(f, 'offline');
  assert.equal((await x.task()).instructions, 'Work in pairs. Ask and anser.'); await x.ctx.setOffline(false); await until(f, 'they never went in', async () => (await x.task()).instructions === 'Work in pairs. Ask and answer.');
  // Not in a class that is archived.
  for (const [status, n] of [['archived', 0], ['active', 14]]) {
    await f.evaluate(([d, status]) => { const fs = JSON.parse(localStorage.mockfs); fs[`classes/${d.classId}`].status = status; localStorage.mockfs = JSON.stringify(fs); }, [d, status]);
    await f.goto(x.url); await f.locator('.frame-body').getByText('Which word is right?').waitFor(); await f.waitForTimeout(800); assert.equal(await f.locator('.fix-spot').count(), n, `in a class that is ${status}`);
  }
  // Nor while it is taught.
  await teachOnPhone(f, f.url()); await f.locator('.lesson-layout.teaching').waitFor(); assert.equal(await f.locator('.fix-spot').count(), 0, 'while teaching live');
  await x.ctx.close();
}

async function files(s, BASE) {
  // A lesson file: its owner, somebody who may edit it, and somebody who may only look.
  const x = await phone(s, BASE), { f, sheet } = x;
  const id = await f.evaluate(async () => {
    const { newSharedDoc } = await import('/src/lib/sharedDocs.ts'), { addTask } = await import('/src/lib/tasks.ts'), { doc, updateDoc } = await import('/test/mock/firestore.ts');
    const id = await newSharedDoc({ uid: 'teacher1', name: 'Test teacher' }, 'lesson', 'A file', '', { mode: 'online' }), tick = await import('/src/lib/tasks.ts');
    await addTask((tick.FILE_LESSON ?? 'file:') + id, id, 0, 'task', { title: 'In a file', instructions: '', content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'A mistkae here' }] }] } });
    const all = JSON.parse(localStorage.mockauth); for (const [u, n] of [['teacher2', 'Beth'], ['teacher3', 'Vi']]) { all[u] = { uid: u, email: `${n}@example.com`, displayName: n, password: 'x' }; const fs = JSON.parse(localStorage.mockfs); fs['users/' + u] = { role: 'teacher', displayName: n, email: `${n}@example.com` }; localStorage.mockfs = JSON.stringify(fs); } localStorage.mockauth = JSON.stringify(all);
    const at = (uid, name, role) => ({ uid, key: uid, name, role });
    await updateDoc(doc({}, 'sharedDocs', id), { members: { teacher2: at('teacher2', 'Beth', 'edit'), teacher3: at('teacher3', 'Vi', 'view') }, memberIds: ['teacher1', 'teacher2', 'teacher3'] });
    return id;
  });
  const url = `${BASE}/doc/${id}`, saved = async () => JSON.stringify(Object.entries(await x.store()).filter(([k]) => k.startsWith(`sharedDocs/${id}/tasks/`)));
  await f.goto(url); await correct(x, 'A mistkae here', 'A mistake here'); await until(f, 'a file is not saved', async () => (await saved()).includes('A mistake here')); await pic(f, 'a-lesson-file');
  const B = await x.open('teacher2', url, 'Beth'); await correct({ ...x, f: B, sheet: B.getByRole('dialog', { name: 'Correct these words' }) }, 'A mistake here', 'No mistakes here'); await until(B, 'an editor of the file can’t', async () => (await saved()).includes('No mistakes here')); await B.close();
  const V = await x.open('teacher3', url, 'Vi'); await V.locator('.frame-body').getByText('No mistakes here').waitFor(); await V.waitForTimeout(800); assert.equal(await V.locator('.fix-spot').count(), 0, 'somebody who only looks can correct');
  await x.ctx.close();
}

export const fixWordsJourneys = {
  'A teacher corrects a typing mistake on a phone: hold the words, or Correct words in the •••, then Undo; what isn’t plain waits for a computer': corrects,
  'Correcting words on a phone: over the keyboard at every size, both ways up, in every lesson style and in dark': fits,
  'Correcting words on a phone keeps learners’ answers and a colleague’s changes, and waits for a connection': keeps,
  'Correcting words on a phone in a lesson file: its owner and its editors, not somebody who only looks': files,
};
