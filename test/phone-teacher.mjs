// A teacher on a phone: marking a learner's writing, teaching, and what a phone says about writing lessons. Journeys of test/smoke.mjs.
import assert from 'node:assert/strict';

const until = async (p, what, f, ms = 20000) => { for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(200)) if (await f().catch(() => false)) return; assert.fail(what); };
const store = (p, path) => p.evaluate((k) => Object.entries(JSON.parse(localStorage.mockfs)).filter(([x]) => x.startsWith(k)).map(([, v]) => v), path);
const pic = (p, name) => (process.env.SMOKE_SHOT ? p.screenshot({ path: `${process.env.SMOKE_SHOT}-${name}.png` }) : null);
/** The same teacher, on a device they touch. Its own store starts as a copy of the first one's. */
export async function device(s, width, height) {
  const kept = await s.p.evaluate(() => [{ ...localStorage }, { ...sessionStorage }]);
  const ctx = await s.ctx.browser().newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
  await ctx.addInitScript(([l, x]) => { if (sessionStorage.copied) return; sessionStorage.copied = '1'; for (const k in l) localStorage.setItem(k, l[k]); for (const k in x) sessionStorage.setItem(k, x[k]); }, kept);
  const p = await ctx.newPage(); p.on('pageerror', (e) => s.errors.push(`Crash at ${width}: ${e.message}`));
  return p;
}
// A lesson starts on a computer or a tablet (the owner's rule), and carries on here: the same device made large for the start.
export async function teachOnPhone(p, url) {
  const small = p.viewportSize();
  await p.setViewportSize({ width: 1180, height: 820 }); await p.goto(url + (url.includes('?') ? '&' : '?') + 'teach=1'); await p.locator('.lesson-layout.teaching').waitFor();
  await p.setViewportSize(small); await p.goto(url); await p.getByRole('group', { name: 'Teaching', exact: true }).waitFor();
}
const words = 'Last summer I have gone to Japan with my cousin. It surprised me because the trains was very quiet.';

// Something at the foot of the screen, all of it in sight, on top of everything, with room for a finger.
async function inReach(p, box, buttons, what) {
  await box.waitFor(); await p.waitForTimeout(450);
  const bad = await box.evaluate((el, [q, kb]) => {
    const r = el.getBoundingClientRect(), out = [];
    if (r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight - kb + 1) out.push(`it stands at ${[r.left, r.top, r.right, r.bottom].map(Math.round)}`);
    const all = [...el.querySelectorAll(q)]; if (all.length < 8) out.push(`${all.length} codes`);
    for (const b of all) { const x = b.getBoundingClientRect(), top = document.elementFromPoint(x.left + x.width / 2, x.top + x.height / 2); if (x.width < 44 || Math.max(x.height, parseFloat(getComputedStyle(b, '::before').height) || 0) < 43.5 || x.left < 0 || x.right > innerWidth || !b.contains(top)) out.push(`${b.textContent} ${Math.round(x.width)}×${Math.round(x.height)}${b.contains(top) ? '' : ' is covered'}`); }
    return out;
  }, [buttons, await p.evaluate(() => parseFloat(document.documentElement.style.getPropertyValue('--kb')) || 0)]);
  assert.deepEqual(bad, [], what);
}
// Double tap a word: what a phone chooses.
const choose = (p, word) => p.locator('.am-text').first().evaluate((el, word) => {
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) { const i = n.data.indexOf(word); if (i < 0) continue; n.parentElement.scrollIntoView({ block: 'center' }); const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + word.length); getSelection().removeAllRanges(); getSelection().addRange(r); return; }
}, word);

async function marking(s, BASE) {
  const { p: T, ctx, demo: d } = s, at = `classes/${d.classId}/items/${d.itemId}/tasks`;
  const write = (id, attrs) => ({ kind: 'task', title: 'Your experiences', instructions: 'Write.', order: 0, hidden: false, locked: false, content: { type: 'doc', content: [{ type: 'writing', attrs: { id, minWords: 0, points: 10, rubric: 'none', criteria: [], ...attrs } }] } });
  await T.evaluate(({ at, tasks }) => { const fs = JSON.parse(localStorage.mockfs); for (const k in fs) if (k.startsWith(at + '/')) delete fs[k]; for (const [id, t] of Object.entries(tasks)) { fs[`${at}/${id}`] = t; fs[`${at}/${id}/private/key`] = {}; } localStorage.mockfs = JSON.stringify(fs); }, { at, tasks: { old: write('w', {}), fresh: { ...write('x', { getsBack: { kind: 'general', areas: [], guide: null } }), order: 1 } } });
  const M = await ctx.newPage(); await M.goto(`${BASE}/dev.html?as=Mia`);
  await M.waitForFunction(() => window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')));
  for (const id of ['old', 'fresh']) { await M.goto(`${BASE}/learn/${d.itemId}?task=${id}`); await M.locator('.writing-q textarea').fill(words); await M.getByRole('button', { name: 'Hand in', exact: true }).click(); await until(M, `${id} was not handed in`, async () => (await store(M, `classes/${d.classId}/answers/`)).some((a) => a.taskId === id && a.checked)); }
  await M.close();

  for (const [width, height] of [[390, 844], [360, 740]]) {
    const f = await device(s, width, height), foot = f.locator('.cx-foot'), notes = () => store(f, `classes/${d.classId}/annotations/`);
    const code = async (word, name, what) => {
      await choose(f, word); await f.locator('.cx-add').tap(); await inReach(f, foot, '.cx-codes button', `${what} at ${width} px`);
      // With the keyboard open it stands on the keyboard.
      await f.evaluate(() => { document.documentElement.style.setProperty('--kb', '300px'); document.documentElement.style.setProperty('--vv-h', `${innerHeight - 300}px`); });
      await inReach(f, foot, '.cx-codes button', `${what} at ${width} px, over the keyboard`); await pic(f, `${what.replace(/ /g, '-')}-${width}`);
      await f.evaluate(() => { document.documentElement.style.setProperty('--kb', '0px'); document.documentElement.style.setProperty('--vv-h', `${innerHeight}px`); });
      await foot.getByRole('button', { name, exact: true }).tap(); await foot.waitFor({ state: 'detached' }); await f.locator('.am-coded').filter({ hasText: word }).first().waitFor();
    };
    // To mark
    await f.goto(`${BASE}/class/${d.classId}?tab=reports`); await f.getByRole('tab', { name: /^To mark/ }).tap({ timeout: 30000 });
    await f.locator('.rp-marks button').first().tap(); await f.locator('.mark-box .am-text').first().waitFor();
    if (await f.getByRole('link', { name: 'Read this text' }).count()) { await f.getByRole('dialog').getByRole('button', { name: /^(Next|Skip)$/ }).tap(); await f.getByText('Select words to add a code or a comment.').waitFor(); }
    await code('have', 'Tense', 'To mark'); await f.getByRole('dialog').getByRole('button', { name: /^(Next|Done)$/ }).tap(); await until(f, 'the code is not kept', async () => (await notes()).some((a) => a.code === 'T' && a.quote === 'have'));
    // Teach live
    await teachOnPhone(f, `${BASE}/class/${d.classId}/lesson/${d.itemId}?task=old`);
    await f.getByRole('button', { name: 'Your class', exact: true }).tap();
    await f.locator('.lgrid .lg-name.clickable').filter({ hasText: 'Mia' }).tap(); await f.locator('.wn .am-text').first().waitFor();
    await code('was', 'Agreement (he goes, they go)', 'Teach live');
    // AI Language Feedback: choosing a code, and opening one to change it
    await f.goto(`${BASE}/language-feedback/texts/${d.classId}/${d.itemId}/fresh/x`); await f.locator('.chq-row').first().tap(); await f.locator('.wfr .am-text').waitFor();
    await code('have', 'Tense', 'Writing feedback');
    await f.locator('.am-pick').first().tap(); await inReach(f, f.locator('.wfr-mark'), '.wfr-codes button', `A code opened at ${width} px`); await pic(f, `code-${width}`);
    await f.locator('.wfr-mark').getByRole('button', { name: 'Done', exact: true }).tap();
    await f.context().close();
  }
}

async function lessons(s, BASE) {
  const f = await device(s, 390, 844), type = f.getByRole('menuitem', { name: 'Online lesson', exact: true }), start = f.getByRole('button', { name: 'Write a task', exact: true });
  // Every way to make a lesson makes one, and it opens ready to be started.
  const opens = async (what) => { await f.waitForURL(/\/doc\/|\/lesson\//, { timeout: 20000 }).catch(() => assert.fail(`${what} made no lesson`)); await start.waitFor({ timeout: 30000 }); };
  await f.goto(`${BASE}/`); await f.getByRole('button', { name: 'Make', exact: true }).tap(); await type.tap(); await opens('Home, Make'); await pic(f, 'empty-lesson');
  await start.tap(); await f.locator('.wbar').waitFor(); await f.waitForFunction(() => !!document.activeElement?.matches('.task-title')); await f.keyboard.type('Food we like'); await f.getByRole('button', { name: 'Done', exact: true }).tap(); await f.locator('.task-frame').getByText('Food we like').first().waitFor();
  await f.goto(`${BASE}/my-files?show=files`); await f.getByRole('button', { name: 'New', exact: true }).tap(); await type.tap(); await opens('My Files, New');
  await f.goto(`${BASE}/lessons`); const make = f.getByRole('button', { name: 'Make', exact: true }), ways = f.locator('.mks'); // + Make opens the ways to start: blank, then the templates, then all of them.
  await make.tap(); await ways.locator('.mks-first').tap(); await type.tap(); await opens('Lessons, blank');
  await f.goto(`${BASE}/class/${s.demo.classId}`); await f.getByRole('button', { name: /^(\+ )?Add$/ }).first().tap(); await type.tap(); const add = f.getByRole('dialog'); await add.getByRole('textbox').first().fill('A lesson from my phone'); await pic(f, 'add-lesson'); await add.getByRole('button', { name: /^(Add|Make)/ }).last().tap(); await opens('A class, Add');
  // Cards stand on their own in a class, as on a computer.
  await f.goto(`${BASE}/class/${s.demo.classId}`); await f.getByRole('button', { name: /^(\+ )?Add$/ }).first().tap(); await f.getByRole('menuitem', { name: 'Flashcards' }).tap(); await f.getByRole('dialog', { name: 'Flashcards', exact: true }).waitFor(); await pic(f, 'flashcards');
  await f.context().close();
  // A tablet writes lessons as before.
  const t = await device(s, 820, 1180);
  await t.goto(`${BASE}/`); await t.locator('.hm-make').tap(); await t.getByRole('menuitem', { name: 'Online lesson', exact: true }).tap();
  await t.waitForURL(/\/doc\//); await t.locator('.frame-body .ProseMirror, .task-frame .ProseMirror').first().waitFor(); await t.context().close();
}

async function teaching(s, BASE) {
  const { demo: d } = s;
  for (const [width, height] of [[390, 844], [360, 640], [820, 1180]]) {
    const f = await device(s, width, height);
    await f.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}`); await f.locator('.frame-body').first().waitFor();
    const more = f.getByRole('button', { name: 'Other ways to use this lesson' }), arrows = f.locator('.frame-foot .nav-arrow').or(f.getByRole('group', { name: 'Teaching', exact: true }).getByRole('button', { name: /^(Previous|Next)$/ }));
    const seen = async (what) => { await f.waitForTimeout(400); const out = await arrows.evaluateAll((l) => l.map((b) => b.getBoundingClientRect()).filter((r) => r.top < 0 || r.bottom > innerHeight || r.right > innerWidth).map((r) => Math.round(r.bottom))); assert.ok(await arrows.count() >= 2, 'no arrows'); assert.deepEqual(out, [], `${what} at ${width}×${height}: an arrow is off the screen`); };
    if (width < 640) await seen('Looking through a lesson');
    if (width < 640) await teachOnPhone(f, `${BASE}/class/${d.classId}/lesson/${d.itemId}`); else { await more.tap(); await f.getByRole('menu').getByText('Teaching', { exact: true }).tap(); }
    await f.locator('.lesson-layout.teaching').waitFor();
    // Every task, long or short: the arrows stay, and the end of the task can be reached.
    for (let i = 0; i < 6; i++) {
      await seen(`Teaching, task ${i + 1}`);
      const end = await f.locator('.frame-body').evaluate((e) => { e.scrollTop = 1e6; return Math.round(e.scrollHeight - e.clientHeight - e.scrollTop); }); assert.ok(end <= 1, 'the end of the task is out of reach');
      const next = arrows.last(); if (i === 0) await pic(f, `teaching-${width}x${height}`); if (await next.isDisabled()) break; await next.tap();
    }
    // Coming back to the lesson, by its link or after a reload, is coming back to teaching. As a learner is over it, and Back is teaching again.
    if (width < 640) for (const back of ['?teach=1', '']) {
      await f.goto(`${BASE}/`); await f.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}${back}`);
      await f.getByRole('group', { name: 'Teaching', exact: true }).waitFor({ timeout: 15000 }).catch(() => assert.fail('Back to the lesson on a phone isn’t teaching'));
    }
    if (width < 640) {
      await f.getByRole('group', { name: 'Teaching', exact: true }).getByRole('button', { name: 'Tools', exact: true }).tap(); await f.getByRole('dialog', { name: 'Tools', exact: true }).getByRole('button', { name: /^More/ }).tap(); await f.getByRole('dialog', { name: 'More', exact: true }).getByRole('button', { name: /^As a learner/ }).tap(); await f.locator('.dv-one iframe').waitFor();
      await f.waitForTimeout(800); await f.getByRole('button', { name: 'Close As a learner', exact: true }).tap(); await f.locator('.dv-phone').waitFor({ state: 'detached' }); assert.equal(await f.getByRole('group', { name: 'Teaching', exact: true }).count(), 1, 'Back from As a learner isn’t teaching');
    }
    await f.context().close();
  }
}

async function headings(s, BASE) {
  const { p, demo: d } = s, root = `classes/${d.classId}/items/${d.itemId}/tasks/`, look = (id) => ({ type: 'reflect', attrs: { id, about: 'self', title: '', items: [{ id: id + 'a', type: 'stars', prompt: 'How did it go?' }] } });
  await p.evaluate(({ root, content }) => { const fs = JSON.parse(localStorage.mockfs); for (const k in fs) if (k.startsWith(root)) delete fs[k]; fs[root + 'look'] = { kind: 'task', title: 'Look back', instructions: '', order: 0, hidden: false, locked: false, content: { type: 'doc', content } }; localStorage.mockfs = JSON.stringify(fs); }, { root, content: [look('r1'), look('r2'), { type: 'upload', attrs: { id: 'u', kinds: ['any'], maxMB: 5, maxFiles: 2, note: '' } }] });
  await p.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}`); await p.getByRole('button', { name: 'Other ways to use this lesson' }).or(p.getByRole('button', { name: 'Teach live', exact: true })).first().waitFor();
  const more = p.getByRole('button', { name: 'Other ways to use this lesson' }); if (await more.count()) { await more.click(); await p.getByRole('menu').getByText('Teaching', { exact: true }).click(); } else await p.getByRole('button', { name: 'Teach live', exact: true }).click();
  await p.getByRole('tab', { name: 'Task', exact: true }).click(); await p.locator('.lgrid').waitFor();
  const read = () => p.locator('.lgrid').evaluate((g) => { const names = [...g.querySelectorAll('.lg-n')].map((n) => { const r = document.createRange(); r.selectNodeContents(n); const t = r.getBoundingClientRect(), b = n.closest('.lg-q').getBoundingClientRect(); return { say: n.textContent, l: t.left, r: t.right, in: t.left >= b.left - 1 && t.right <= b.right + 1 }; }); return { says: names.map((n) => n.say), bad: names.filter((n, i) => !n.in || (i && n.l < names[i - 1].r + 2)).map((n) => n.say), pane: Math.round(g.closest('.live-panel').getBoundingClientRect().width) }; });
  // As it opens, then as narrow as it goes.
  for (const narrow of [false, true]) {
    if (narrow) { const edge = await p.locator('.pane-resizer').last().boundingBox(); await p.mouse.move(edge.x + edge.width / 2, edge.y + 200); await p.mouse.down(); await p.mouse.move(edge.x + 400, edge.y + 200, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(300); }
    const got = await read(); await pic(p, narrow ? 'headings-narrow' : 'headings'); assert.deepEqual(got.says, ['Reflect 1', 'Reflect 2', 'Files']); assert.deepEqual(got.bad, [], `headings clipped or over each other in a pane ${got.pane} px wide`);
  }
}

export const phoneTeacherJourneys = {
  'A teacher marks writing on a phone: the codes open over the keyboard, inside the screen, in To mark, Teach live and AI Language Feedback': marking,
  'A phone makes a lesson everywhere a lesson can be made, and it opens ready to be written; so does a tablet': lessons,
  'Teaching from a phone: Previous and Next stay on the screen in every task': teaching,
  'Teach live: the names of a task’s questions can be read in the narrowest Task pane': headings,
};

/** Days whose calendar ranges are the hard ones: inside a month, over two months, with the longest names, over two years. */
export const CALENDAR_DAYS = ['2027-02-01', '2026-09-28', '2026-09-30', '2026-11-28', '2026-12-29', '2027-08-30'];
/** The calendar opened as if today were each of those days: `look(day)` at each. The clock is the real one again afterwards. */
export async function onCalendarDays(f, look, days = CALENDAR_DAYS) {
  const now = Date.now();
  for (const day of days) { await f.clock.setFixedTime(new Date(`${day}T10:00:00`)); await f.reload(); await f.locator('.ttb-title').waitFor(); await f.waitForTimeout(150); await look(day); }
  await f.clock.setSystemTime(now); await f.reload(); await f.locator('.ttb-title').waitFor();
}
/** The line over the calendar: the month’s name, its lines, and whether anything is over the edge, on something else or on a line of its own. */
export const calendarDates = (f) => f.locator('.ttb-top').evaluate((top) => { const r = document.createRange(), month = top.querySelector('.ttb-top-month'); r.selectNodeContents(month.firstChild); const l = [...top.querySelectorAll(':scope > button')].map((b) => b.getBoundingClientRect()).sort((a, b) => a.left - b.left); return { say: month.textContent, lines: new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size, out: l.some((b, i) => b.left < 0 || b.right > innerWidth + .5 || (i && b.left < l[i - 1].right - .5)) || Math.max(...l.map((b) => b.top)) - Math.min(...l.map((b) => b.top)) > 1 }; });
