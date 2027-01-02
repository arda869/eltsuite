// ELT Suite for someone who listens to the page, uses only the keyboard, or needs larger or clearer words. The running
// app, with the stand-ins in test/mock.
//   1 Check answers: the result is said once, and Next leads to the new task's title. An exam says nothing of the result
//   2 An open chat says each new message once, with who wrote it, “is typing” once, and never your own
//   3 The reading settings reach Home, the task list, a task's instruction and flashcards, and fit a phone at the largest
//   4 The arrow keys work in the account menu, in choices in a sentence and in the text sizes
//   5 The tab names the task and the lesson, “Skip to the task” skips, and a gap is named with the words around it
//   6 Line focus follows the keyboard too, and fades nothing on a phone
//   7 Flashcard Practise: the keyboard is on each new question, one full stop, and the feedback covers no answer
// Run: node test/easier-by-ear.mjs               (starts Vite on EAR_PORT, 5341 by default)
//      node test/easier-by-ear.mjs --only=chat   (cases whose name includes the words)
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chromium, devices } from 'playwright';
import { seedPeople } from './people-seed.mjs';

const PORT = Number(process.env.EAR_PORT ?? 5341), BASE = `http://127.0.0.1:${PORT}`;
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).toLowerCase() ?? '';
const until = async (p, what, f, ms = 20000) => { let last; for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(150)) { last = await f().catch((e) => e.message); if (last === true) return; } assert.fail(`${what}: ${JSON.stringify(last)}`); };

// Everything a screen reader is told: words put in a live region, and the name of what gets the focus from the page.
const listen = () => {
  window.__said = [];
  const live = '[role=status], [role=alert], [role=log], [aria-live=polite], [aria-live=assertive]';
  const start = () => new MutationObserver((all) => {
    const regions = new Set();
    for (const m of all) {
      const at = m.target.nodeType === 1 ? m.target : m.target.parentElement, r = at?.closest(live);
      if (r) regions.add(r);
      m.addedNodes.forEach((n) => { if (n.nodeType === 1) { if (n.matches(live)) regions.add(n); n.querySelectorAll(live).forEach((x) => regions.add(x)); } });
    }
    regions.forEach((r) => { const t = r.isConnected && r.textContent.trim(); if (t && !r.closest('[aria-hidden=true]')) window.__said.push(t); });
  }).observe(document, { subtree: true, childList: true, characterData: true });
  start();
  document.addEventListener('focusin', (e) => { if (e.target.matches('[data-result]')) window.__said.push(e.target.getAttribute('aria-label')); });
};
const said = (p, re) => p.evaluate((s) => window.__said.filter((t) => new RegExp(s).test(t)), re.source);
const hush = (p) => p.evaluate(() => { window.__said.length = 0; });
const focused = (p) => p.evaluate(() => { const e = document.activeElement; return `${e.tagName}|${(e.getAttribute('aria-label') ?? e.textContent ?? '').trim().slice(0, 80)}`; });

const text = (t) => ({ type: 'text', text: t }), para = (...content) => ({ type: 'paragraph', content });
const gap = (id, before, after) => para(...(before ? [text(before)] : []), { type: 'gap', attrs: { id, answers: ['went'] } }, ...(after ? [text(after)] : []));
const TASKS = [
  { title: 'Going places', content: [gap('q1', 'It was a good year. I ', ' to Tokyo twice with my sister.'), gap('q2', 'She ', ' home.')], key: { q1: { kind: 'gap', answers: ['went'] }, q2: { kind: 'gap', answers: ['went'] } } },
  { title: 'Small words', content: [para(text('He walks '), { type: 'choice', attrs: { id: 'q3', options: ['to', 'at', 'in'], display: 'dropdown' } }, text(' school.'))], key: { q3: { kind: 'mcq', correct: 0 } } },
  { title: 'Look back', content: [para(text('Read this first.')), para(text('Then read this.')), gap('q4', 'They ', ' early.')], key: { q4: { kind: 'gap', answers: ['went'] } } },
];
async function start(b, { as = 'Mia', device, me = {}, exam } = {}) {
  const ctx = await b.newContext(device ?? { viewport: { width: 1280, height: 800 } }), T = await ctx.newPage(), errors = [];
  await T.goto(`${BASE}/dev.html?seed&as=teacher`); await T.waitForFunction(() => window.__mockDone && localStorage.mockdemo, null, { timeout: 120000 });
  const d = await T.evaluate(async ({ TASKS, me, exam }) => {
    const d = JSON.parse(localStorage.mockdemo), { doc, setDoc, serverTimestamp } = await import('/test/mock/firestore.ts');
    const fs = JSON.parse(localStorage.mockfs), at = `classes/${d.classId}/items/ear`;
    fs[at] = { ...fs[`classes/${d.classId}/items/${d.itemId}`], title: 'My year', type: 'lesson', order: 95, hidden: false, locked: false, topicId: null, schedule: null, taskCount: TASKS.length, ...(exam ? { type: 'exam', exam: { minutes: 30 } } : {}) };
    TASKS.forEach((t, i) => { fs[`${at}/tasks/ear-${i + 1}`] = { kind: 'task', title: t.title, instructions: 'Complete the sentences.', order: i, hidden: false, locked: false, content: { type: 'doc', content: t.content } }; fs[`${at}/tasks/ear-${i + 1}/private/key`] = t.key; });
    const mia = Object.keys(fs).find((k) => /^users\/[^/]+$/.test(k) && String(fs[k].displayName).startsWith('Mia'));
    fs[mia] = { ...fs[mia], avatar: 'fox', ...me };
    localStorage.mockfs = JSON.stringify(fs);
    const flash = { fields: [{ id: 'word', name: 'Front', type: 'text' }, { id: 'meaning', name: 'Back', type: 'text' }], front: ['word'], back: ['meaning'], look: { style: 'classic', font: 'serif', size: 'm', pic: 'top', align: 'center' }, answers: 'whole' };
    await setDoc(doc({}, 'sharedDocs/ear'), { kind: 'flash', owner: 'teacher1', ownerName: 'Arda', title: 'Everyday words', path: '', docKey: 'kear', members: {}, memberIds: [], createdAt: serverTimestamp(), updatedAt: serverTimestamp(), flash });
    for (const [i, [word, meaning]] of [['neighbourhood', 'The streets and houses near your home.'], ['library', 'You can borrow books here.'], ['breakfast', 'The first meal of the day.'], ['bridge', 'It takes you over a river.']].entries()) await setDoc(doc({}, `sharedDocs/ear/cards/c${i}`), { order: i, f: { word, meaning } });
    const { takeDeck } = await import('/src/flash/deck.ts'), { addItem } = await import('/src/lib/classes.ts');
    return { ...d, cards: await addItem(d.classId, null, 'Everyday words', 0, 'flashcards', null, { deck: await takeDeck('ear'), deckUse: { ways: ['learn', 'write', 'test', 'match', 'cards'], who: 'individual', ask: 'back' } }) };
  }, { TASKS, me, exam });
  const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message)); await p.addInitScript(listen);
  await p.goto(`${BASE}/dev.html?as=${as}`); await p.waitForFunction(() => window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')));
  const go = async (path) => { await p.goto(BASE + path); };
  return { ctx, p, d, go, errors, end: async () => { assert.deepEqual(errors, []); await ctx.close(); } };
}
const box = (p, n) => p.getByRole('textbox', { name: new RegExp(`^Question ${n}\\b`) });
const EASIEST = { textSize: 'XL', reading: { font: 'clear', contrast: true, letter: 2, line: 2 } };
const PHONE = (() => { const { defaultBrowserType: _, ...d } = devices['iPhone 13']; void _; return { ...d, viewport: { width: 390, height: 844 } }; })();

const CASES = {
  'Check answers says the result once, and Next goes to the new task’s title': async (b) => {
    const { p, go, end } = await start(b); await go('/learn/ear');
    await box(p, 1).fill('went'); await box(p, 2).fill('goes'); await hush(p);
    await p.getByRole('button', { name: 'Check answers' }).focus(); await p.keyboard.press('Enter');
    await until(p, 'the result was not said', async () => (await said(p, /1 of 2 right/)).length > 0);
    await p.waitForTimeout(1200);
    assert.deepEqual(await said(p, /right/), ['1 of 2 right. Look at number 2.']);
    assert.equal(await focused(p), 'SPAN|1 of 2 right. Look at number 2.', 'the keyboard was left nowhere');
    await p.keyboard.press('Tab'); assert.notEqual((await focused(p)).split('|')[0], 'BODY');
    await p.getByRole('button', { name: 'Next task' }).first().focus(); await p.keyboard.press('Enter');
    await until(p, 'Next did not go to the title', async () => (await focused(p)) === 'H1|Small words' || focused(p));
    // Somebody writing elsewhere on the page keeps their place. A task that was checked before says nothing when it opens.
    await hush(p); await p.getByRole('button', { name: 'Previous task' }).first().click();
    await until(p, 'Previous did not go to the title', async () => (await focused(p)) === 'H1|Going places' || focused(p));
    await p.waitForTimeout(800); assert.deepEqual(await said(p, /right/), []);
    await end();
  },
  'An exam never says whether an answer is right before it is given back': async (b) => {
    const { p, go, end } = await start(b, { exam: true }); await go('/learn/ear');
    await p.getByRole('button', { name: 'Start the exam' }).click(); await box(p, 1).fill('went'); await hush(p);
    for (let i = 0; i < 2; i++) await p.getByRole('button', { name: 'Next part' }).first().click();
    await p.getByRole('button', { name: 'Hand in the exam' }).click();
    await p.getByRole('dialog').or(p.getByRole('alertdialog')).last().getByRole('button', { name: /hand in/i }).click();
    await p.getByText(/handed in/i).first().waitFor(); await p.waitForTimeout(1500);
    assert.deepEqual(await said(p, /\bright\b|\bof \d+ right|Look at number/i), []); assert.equal(await p.locator('[data-result]').count(), 0);
    await end();
  },
  'An open chat says each new message once, with its sender': async (b) => {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } }), p = await ctx.newPage(); await p.addInitScript(listen);
    const d = await seedPeople(p, BASE); await p.goto(`${BASE}/people?c=${d.lenaChat}`); await p.locator('.bub', { hasText: 'Can you look at the second task' }).waitFor(); await p.waitForTimeout(1000);
    assert.deepEqual(await said(p, /second task/), [], 'what was there already was read out');
    const says = (words, who) => p.evaluate(async ({ id, words, who }) => {
      const { sendMsg } = await import('/src/lib/chat.ts'), { doc, getDoc } = await import('/test/mock/firestore.ts');
      await sendMsg({ id, ...(await getDoc(doc({}, 'chats', id))).data() }, { key: who[0], name: who[1], role: 'teacher' }, { text: words, content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: words }] }] }, blocks: 0, mentions: [] });
    }, { id: d.lenaChat, words, who });
    const types = (at) => p.evaluate(async ({ id, at }) => { const { ref, set } = await import('/test/mock/database.ts'), { rtdb } = await import('/src/lib/firebase.ts'); await set(ref(rtdb, `typing/${id}/t-lena`), at ? Date.now() : null); }, { id: d.lenaChat, at });
    await hush(p);
    for (const on of [true, false, true, false]) { await types(on); await p.waitForTimeout(400); }
    await p.waitForTimeout(500); assert.deepEqual(await said(p, /typing/), ['Lena is typing…']);
    await says('Shall we meet at three?', ['t-lena', 'Lena Park']); await p.locator('.bub', { hasText: 'Shall we meet' }).waitFor(); await p.waitForTimeout(500);
    assert.deepEqual(await said(p, /meet at three/), ['Lena Park: Shall we meet at three?']);
    await says('Shall we meet at three?', ['t-lena', 'Lena Park']); await p.waitForTimeout(900); assert.equal((await said(p, /meet at three/)).length, 2, 'the same words again are a new message');
    await p.locator('.chat-box .ProseMirror').click(); await p.keyboard.type('Three is good.'); await p.keyboard.press('Enter');
    await p.locator('.bub.mine', { hasText: 'Three is good.' }).waitFor(); await p.waitForTimeout(700); assert.deepEqual(await said(p, /Three is good/), [], 'your own message was read back');
    // The words themselves, for several at once.
    const words = await p.evaluate(async () => { const { newWords, cameSince } = await import('/src/messages/spoken.ts'), m = (id, by, at, more = {}) => ({ id, by, at, name: by, text: 'Hello', ...more }); return [
      newWords([m('1', 'Ana', 1), m('2', 'Ben', 2)], 'me'), newWords([1, 2, 3, 4].map((n) => m(`${n}`, 'Ana', n)), 'me'), newWords([m('1', 'Ana', 1, { deleted: true }), m('2', 'Bad', 2), m('3', 'me', 3)], 'me', { Bad: true }),
      cameSince([m('old', 'Ana', 1), m('new', 'Ana', 9)], new Map([['a', 5]])).map((x) => x.id).join()]; });
    assert.deepEqual(words, ['Ana: Hello. Ben: Hello.', '4 new messages. The last is from Ana: Hello.', '', 'new']);
    await ctx.close();
  },
  'The reading settings reach Home, the task list, the instruction and flashcards': async (b) => {
    const look = (p, sel) => p.locator(sel).first().evaluate((e) => { const c = getComputedStyle(e); let z = 1; for (let x = e; x; x = x.parentElement) z *= Number(getComputedStyle(x).zoom) || 1; return { font: /^.?Atkinson/.test(c.fontFamily), zoom: Math.round(z * 100) / 100, spaced: parseFloat(c.letterSpacing) > 0, color: c.color }; });
    const fits = async (p, where) => { await p.waitForFunction(() => document.getAnimations().every((x) => x.playState !== 'running' || x.effect?.getTiming().iterations === Infinity)); const w = await p.evaluate(() => { const W = document.documentElement.clientWidth; return { page: document.documentElement.scrollWidth - W, out: [...document.querySelectorAll('.lh *, .task-frame *, .task-list *, .deck-page *, .fl-full *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && !e.closest('svg, [aria-hidden=true], .sr-only') && (r.right > W + 1 || r.left < -1); }).map((e) => e.className).slice(0, 5) }; }); assert.deepEqual(w, { page: 0, out: [] }, `${where} is wider than the screen`); };
    const easy = { font: true, zoom: 1.32, spaced: true };
    for (const device of [undefined, PHONE]) {
      const { p, d, go, end } = await start(b, { me: EASIEST, device }), where = device ? 'on a phone' : 'on a computer';
      const is = async (sel) => { await p.locator(sel).first().waitFor({ timeout: 30000 }); const { color: _, ...l } = await look(p, sel); void _; assert.deepEqual(l, easy, `${sel} ${where}`); if (device) await fits(p, sel); };
      await go('/'); await is('.lh .page-title'); await is('.lh-card h2'); await is('.lh-carry-title');
      await go('/learn/ear'); await box(p, 1).waitFor(); await is('.frame-head h1'); await is('.frame-head .task-instr');
      assert.equal((await look(p, '.frame-head .task-instr')).color, 'rgb(0, 0, 0)', 'the instruction in high contrast');
      if (device) await p.locator('.mobile-task-toggle').tap(); await is('.task-list .task-pick span:nth-child(2)'); 
      await go(`/learn/${d.cards}`); await is('.deck-page h3');
      await p.locator('main').getByRole('button', { name: 'Practise' }).click(); await is('.fl-full .fl-ask'); await is('.fl-full .st-opt');
      await p.locator('.st-opt').first().click(); await p.getByRole('button', { name: 'Continue' }).waitFor(); if (device) await fits(p, 'an answered card');
      await end();
    }
    // With none of them chosen nothing is different.
    const { p, go, end } = await start(b); await go('/'); await p.locator('.lh .page-title').waitFor();
    const { color: _, ...plain } = await look(p, '.lh .page-title'); void _; assert.deepEqual(plain, { font: false, zoom: 1, spaced: false }); await end();
  },
  'The arrow keys work in the account menu, in a sentence and in the text sizes': async (b) => {
    const { p, go, end } = await start(b); await go('/learn/ear?task=ear-2');
    const opts = p.locator('.slash-opt'), on = () => opts.evaluateAll((all) => all.map((e) => `${e.getAttribute('aria-checked')}${e.tabIndex}`).join(' '));
    await opts.first().waitFor(); assert.equal(await on(), 'false0 false-1 false-1', 'one stop for Tab');
    await opts.first().focus(); await p.keyboard.press('ArrowRight'); await until(p, 'ArrowRight', async () => (await on()) === 'false-1 true0 false-1' || on());
    assert.equal(await focused(p), 'BUTTON|at'); await p.keyboard.press('ArrowLeft'); await p.keyboard.press('ArrowLeft');
    await until(p, 'round to the last', async () => (await on()) === 'false-1 false-1 true0' || on()); assert.equal(await focused(p), 'BUTTON|in');
    const me = p.getByRole('button', { name: 'Account' }); await me.focus(); await p.keyboard.press('Enter');
    await until(p, 'the first row', async () => /Search/.test(await focused(p)) || focused(p));
    await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowDown'); assert.doesNotMatch(await focused(p), /Search|^BODY/);
    await p.keyboard.press('End'); assert.match(await focused(p), /Sign out/); await p.keyboard.press('ArrowDown'); assert.match(await focused(p), /Search/); await p.keyboard.press('ArrowUp'); assert.match(await focused(p), /Sign out/);
    const read = p.getByRole('menuitem', { name: 'Text size and reading' }); await read.focus(); await p.keyboard.press('Enter'); await p.keyboard.press('ArrowDown'); assert.equal(await focused(p), 'BUTTON|Medium');
    await p.keyboard.press('ArrowRight'); await until(p, 'the text size', async () => (await p.getByRole('menuitemradio', { name: 'Large', exact: true }).getAttribute('aria-checked')) === 'true');
    await p.keyboard.press('Escape'); await until(p, 'back to the picture', async () => (await focused(p)) === 'BUTTON|Account' || focused(p));
    await end();
  },
  'The tab, the way to the task and the gaps say what they are': async (b) => {
    const { p, go, end } = await start(b); await go('/learn/ear'); await box(p, 1).waitFor();
    await until(p, 'the tab', async () => (await p.title()) === 'Going places · My year · ELT Suite' || p.title());
    assert.equal(await box(p, 1).getAttribute('aria-label'), 'Question 1: I … to Tokyo twice with'); assert.equal(await box(p, 2).getAttribute('aria-label'), 'Question 2: She … home.');
    await p.keyboard.press('Tab'); const skip = p.getByRole('link', { name: 'Skip to the task' }); assert.match(await focused(p), /Skip to the task/);
    await until(p, 'the link is shown', async () => (await skip.boundingBox()).y >= 0); await p.keyboard.press('Enter'); assert.equal(await focused(p), 'H1|Going places');
    for (let i = 0; i < 3 && !/^INPUT/.test(await focused(p)); i++) await p.keyboard.press('Tab'); assert.match(await focused(p), /^INPUT\|Question 1/); assert.ok((await skip.boundingBox()).y < 0, 'it stays on the page');
    const more = await p.evaluate(async () => { const { gapWords } = await import('/src/lib/gapWords.ts'), t = (text) => ({ type: 'text', text }), g = (id) => ({ type: 'gap', attrs: { id } }), P = (...content) => ({ type: 'paragraph', content }); return gapWords({ type: 'doc', content: [P(t('We '), g('a'), t(' to Rome and '), g('b'), t(' pizza. It was late.')), P(g('c')), P(t('One.'), { type: 'hardBreak' }, t('Two '), g('d'))] }); });
    assert.deepEqual(more, { a: 'We … to Rome and', b: 'to Rome and … pizza.', d: 'Two …' });
    await end();
  },
  'Feedback for a classmate has no empty name in it': async (b) => {
    const { p, d, go, end } = await start(b);
    await p.evaluate(({ c }) => { const fs = JSON.parse(localStorage.mockfs); fs[`classes/${c}/items/ear/tasks/ear-1`].content = { type: 'doc', content: [{ type: 'reflect', attrs: { id: 'r1', mode: 'peer', items: [{ id: 'i1', type: 'text', prompt: 'One thing {name} did really well' }] } }] }; localStorage.mockfs = JSON.stringify(fs); }, { c: d.classId });
    await go('/learn/ear'); const area = p.locator('textarea.rf-text').first(); await area.waitFor(); assert.equal(await area.getAttribute('aria-label'), 'One thing your classmate did really well'); await end();
  },
  'Practise keeps the keyboard at each new question, and its feedback covers no answer': async (b) => {
    for (const device of [undefined, PHONE]) {
      const { p, d, go, end } = await start(b, { me: EASIEST, device }); await go(`/learn/${d.cards}`);
      await p.locator('main').getByRole('button', { name: 'Practise' }).click(); await p.locator('.st-opt').first().waitFor();
      for (let i = 0; i < 4 && await p.locator('.st-opt').count(); i++) {
        await until(p, 'the keyboard is on the question', () => p.evaluate(() => { const a = document.activeElement; return (a.matches('.fl-card') && !!a.getAttribute('aria-label')) || a.outerHTML.slice(0, 200); }));
        await p.keyboard.press('Tab'); assert.ok(await p.evaluate(() => !!document.activeElement.closest('.fl-card')), 'Tab goes on from the question');
        await p.locator('.st-opt').nth(i % 2).click(); const on = p.getByRole('button', { name: 'Continue' }); await on.waitFor(); await p.waitForTimeout(500);
        assert.match(await focused(p), /Continue/); const foot = await p.locator('.fl-foot').innerText(); assert.doesNotMatch(foot, /\.\./);
        // Every answer can be scrolled to where the bar isn't.
        const hid = await p.locator('.st-opt').evaluateAll((all) => all.filter((o) => { o.scrollIntoView({ block: 'center' }); const r = o.getBoundingClientRect(), f = document.querySelector('.fl-foot').getBoundingClientRect(); return r.bottom > f.top + 1 && r.top < f.bottom - 1; }).map((o) => o.textContent)); assert.deepEqual(hid, []);
        await on.click(); await p.waitForTimeout(700);
      }
      await end();
    }
  },
  'Line focus follows the keyboard, and fades nothing on a phone': async (b) => {
    const dim = (p) => p.locator('.task-frame .task-body > *').evaluateAll((all) => all.map((e) => Number(getComputedStyle(e).opacity) < 0.9));
    { const { p, go, end } = await start(b, { me: { reading: { focus: true } } }); await go('/learn/ear?task=ear-3'); await box(p, 1).waitFor(); await p.mouse.move(2, 2);
      assert.deepEqual(await dim(p), [false, false, false]); await box(p, 1).focus(); await until(p, 'the others fade', async () => (await dim(p)).join() === 'true,true,false' || dim(p));
      await p.locator('.task-frame .task-body > *').first().hover(); await until(p, 'both stay clear', async () => (await dim(p)).join() === 'false,true,false' || dim(p)); await end(); }
    { const { p, go, end } = await start(b, { me: { reading: { focus: true } }, device: PHONE }); await go('/learn/ear?task=ear-3'); await box(p, 1).waitFor();
      await box(p, 1).tap(); await p.waitForTimeout(700); assert.deepEqual(await dim(p), [false, false, false]); assert.notEqual(await p.locator('.task-frame .task-body > *').nth(2).evaluate((e) => getComputedStyle(e).boxShadow), 'none'); await end(); }
  },
};

const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
let failed = 0;
try {
  for (let i = 0; ; i++) { if (await fetch(`${BASE}/dev.html`).then((r) => r.ok, () => false)) break; if (i > 120) throw Error('Vite did not start'); await new Promise((r) => setTimeout(r, 500)); }
  const names = Object.keys(CASES).filter((n) => n.toLowerCase().includes(only)); if (!names.length) throw Error('No case has those words in its name');
  for (const n of names) { const b = await chromium.launch(); try { await CASES[n](b); console.log('ok  ', n); } catch (e) { failed++; console.log('FAIL', n, '\n', e.message.slice(0, 900)); } finally { await b.close(); } }
} finally { server.kill(); }
process.exit(failed ? 1 : 0);
