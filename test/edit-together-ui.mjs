// Two teachers change one task while learners answer it: each sees that the other is at it, what they change goes
// together, and the same part changed by both waits for a choice. A right answer put right marks saved scores again.
// Firebase is simulated (test/mock); no AI calls. EDIT_SHOTS=<folder> keeps a picture of the notice.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';

const port = process.env.EDIT_UI_PORT || '5251', base = `http://127.0.0.1:${port}`;
const up = () => fetch(base + '/dev.html').then((r) => r.ok, () => false);
const ready = async (p) => { const seeded = () => p.waitForFunction(() => !!window.__mockDone, null, { timeout: 180000 }); await seeded(); await p.waitForLoadState('networkidle', { timeout: 60000 }).catch(() => {}); await seeded(); };
const server = (await up()) ? null : spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', port, '--host', '127.0.0.1'], { stdio: 'ignore', detached: true });
const step = (what) => console.log('  ' + what);
let browser;
try {
  for (let i = 0; i < 120 && !(await up()); i++) await new Promise((r) => setTimeout(r, 500));
  browser = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH || undefined, args: ['--renderer-process-limit=1', '--disable-renderer-backgrounding', '--disable-background-timer-throttling'] });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 }, deviceScaleFactor: process.env.EDIT_SHOTS ? 2 : 1 });
  const ada = await ctx.newPage(), wrong = [];
  const watch = (p, who) => { p.setDefaultTimeout(60000); p.on('pageerror', (e) => { wrong.push(`${who}: ${e.message}`); console.log(`  ${who}: ${e.message}`); }); return p; };
  watch(ada, 'Ada');
  await ada.goto(base + '/dev.html?seed'); await ready(ada);
  await ada.waitForFunction(() => !!localStorage.getItem('mockdemo'));
  const text = (t) => ({ type: 'text', text: t }), line = (id, answer, said = 'She') => ({ type: 'paragraph', content: [text(said + ' '), { type: 'gap', attrs: { id, answers: [answer] } }, text(' there.')] });
  const d = await ada.evaluate(async (content) => {
    const { classId } = JSON.parse(localStorage.getItem('mockdemo'));
    const { importLesson } = await import('/src/lib/textformat.ts'), { createLessonFromImport } = await import('/src/lib/transfer.ts'), f = await import('/test/mock/firestore.ts'), { saveTask } = await import('/src/lib/tasks.ts'), { addLearners } = await import('/src/lib/learners.ts'), { getClass } = await import('/src/lib/classes.ts');
    const itemId = await createLessonFromImport(classId, null, 'Two at once', importLesson('# Two at once\n\n## Task 1: Gaps\nI {{am}} here.\n').tasks);
    await f.updateDoc(f.doc({}, 'classes', classId, 'items', itemId), { hidden: false, order: 90 });
    await f.setDoc(f.doc({}, 'users', 'teacher2'), { role: 'teacher', displayName: 'Beth', email: 'beth@example.com' });
    await f.updateDoc(f.doc({}, 'classes', classId), { coTeachers: { teacher2: { role: 'co', email: 'beth@example.com', name: 'Beth' } }, teacherIds: ['teacher2'] });
    await addLearners(await getClass(classId), ['Leo Test']);
    const all = JSON.parse(localStorage.mockauth); all.teacher2 = { uid: 'teacher2', email: 'beth@example.com', displayName: 'Beth', password: 'x' }; all.teacher1.displayName = 'Ada'; localStorage.mockauth = JSON.stringify(all);
    const pre = `classes/${classId}/items/${itemId}/tasks/`, store = JSON.parse(localStorage.mockfs), taskId = Object.keys(store).find((k) => k.startsWith(pre) && !k.slice(pre.length).includes('/')).slice(pre.length);
    await saveTask(classId, itemId, taskId, { content, title: 'Yesterday' });
    const who = Object.fromEntries(Object.entries(store).filter(([k]) => new RegExp(`^classes/${classId}/learners/[^/]+$`).test(k)).map(([k, v]) => [v.displayName, { uid: v.authUid, learnerId: k.split('/').pop() }]));
    return { classId, itemId, taskId, who };
  }, { type: 'doc', content: [line('g1', 'wentt'), line('g2', 'was', 'He'), line('g3', 'sat', 'They')] });
  const at = `classes/${d.classId}/items/${d.itemId}/tasks/${d.taskId}`, url = `${base}/class/${d.classId}/lesson/${d.itemId}?task=${d.taskId}`;
  const store = () => ada.evaluate(() => JSON.parse(localStorage.mockfs));
  const saved = async () => { const f = await store(); return f[at].content.content.map((n) => (n.content ?? []).map((c) => c.text ?? `[${(f[at + '/private/key'][c.attrs.id]?.answers ?? []).join('/')}]`).join('')).join(' | '); };
  const until = async (what, test, ms = 15000) => { const end = Date.now() + ms; let last; do { last = await test(); if (last === true) return; await new Promise((r) => setTimeout(r, 150)); } while (Date.now() < end); assert.fail(`${what}: ${JSON.stringify(last)}`); };
  const savedHas = (what, ...parts) => until(what, async () => { const s = await saved(); return parts.every((x) => s.includes(x)) || s; });
  const as = async (uid, address, who) => { const p = watch(await ctx.newPage(), who); await p.goto(`${base}/test/mock/store.ts`); await p.evaluate((u) => sessionStorage.setItem('mockuid', u), uid); await p.goto(address); return p; };
  const box = '.ProseMirror[aria-label=Task]', opened = async (p) => { await p.locator(box).first().waitFor(); await p.waitForTimeout(1200); };
  const shows = (p) => p.locator(box).first().evaluate((e) => { const out = []; e.editor.state.doc.descendants((n) => { if (n.isText) out.push(n.text); else if (n.type.name === 'gap') out.push(`[${n.attrs.answers.join('/')}]`); }); return out.join(''); });
  /** Words at the start of the sentence with this gap, or the gap's right answers, through the real editor. */
  const words = (p, id, w) => p.locator(box).first().evaluate((e, [id, w]) => { let pos; e.editor.state.doc.descendants((n, at, parent) => { if (n.type.name === 'paragraph' && n.content.content.some((c) => c.attrs.id === id)) pos = at + 1; }); e.editor.commands.insertContentAt(pos, w); }, [id, w]);
  const answers = (p, id, list) => p.locator(box).first().evaluate((e, [id, list]) => { let pos; e.editor.state.doc.descendants((n, at) => { if (n.attrs.id === id) pos = at; }); const { state, view } = e.editor; view.dispatch(state.tr.setNodeMarkup(pos, undefined, { ...state.doc.nodeAt(pos).attrs, answers: list })); }, [id, list]);

  await ada.goto(url); await opened(ada);
  const learn = async (name) => { const p = await as(d.who[name].uid, `${base}/learn/${d.itemId}`, name); await p.locator('.task-body [data-qid="g1"] input').waitFor(); return p; };
  const first = Object.keys(d.who).find((n) => n.startsWith('Mia')), mia = await learn(first), leo = await learn('Leo Test');
  const field = (p, id) => p.locator(`.task-body [data-qid="${id}"] input`).first();
  await field(mia, 'g1').fill('went'); await field(mia, 'g2').fill('was'); await field(mia, 'g3').fill('stood');
  await mia.getByRole('button', { name: /^Check/ }).click();
  await mia.locator('.frame-foot').getByText(/1\s*(\/|of)\s*3/).first().waitFor();
  await field(leo, 'g2').click(); await leo.keyboard.type('trav');

  step('a right answer put right: the saved score follows, once, and the teacher hears it');
  const answerOf = async (who) => (await store())[`classes/${d.classId}/answers/${d.taskId}_${d.who[who].uid}`], before = await answerOf(first);
  assert.equal(before.score, 1);
  await answers(ada, 'g1', ['went']);
  await ada.locator('.wn-toast', { hasText: '1 learner’s score changed.' }).waitFor();
  const after = await answerOf(first);
  assert.deepEqual(after, { ...before, score: 2 });
  await mia.locator('.frame-foot').getByText(/2\s*(\/|of)\s*3/).first().waitFor();
  await ada.locator('.wn-toast').waitFor({ state: 'detached' });

  step('the second teacher sees who is editing, and both keep what they change');
  const beth = await as('teacher2', url, 'Beth'); await opened(beth);
  await words(ada, 'g1', 'ANNA ');
  await beth.locator('.editing-now', { hasText: 'Ada is editing this task' }).waitFor();
  await until('Beth sees Ada’s words without saving anything', async () => (await shows(beth)).includes('ANNA') || shows(beth));
  assert.equal(await beth.locator('.save-state').innerText(), '');
  await Promise.all([words(ada, 'g2', 'OLD '), words(beth, 'g3', 'BETH ')]);
  await beth.locator('.wn-toast', { hasText: 'Ada is editing this task too.' }).waitFor();
  if (process.env.EDIT_SHOTS) await beth.screenshot({ path: process.env.EDIT_SHOTS + '/second-teacher.png' });
  await savedHas('both are saved', 'ANNA ', 'OLD ', 'BETH ');
  for (const [p, who] of [[ada, 'Ada'], [beth, 'Beth']]) await until(`${who} sees both`, async () => { const s = await shows(p); return (s.includes('OLD ') && s.includes('BETH ')) || s; });
  await ada.locator('.editing-now', { hasText: 'Beth is editing this task' }).waitFor();
  assert.equal(await ada.locator('.save-state').innerText(), '');

  step('a learner half-way through a word goes on writing');
  await leo.keyboard.type('X');
  assert.equal(await field(leo, 'g2').inputValue(), 'travX');
  await until('Leo sees both', async () => { const s = await leo.locator('.task-body').first().innerText(); return (s.includes('OLD') && s.includes('BETH')) || s; });

  step('the same question changed by both: nothing is replaced until one is chosen, and the other is kept');
  await Promise.all([answers(ada, 'g2', ['ran']), answers(beth, 'g2', ['drove'])]);
  const asked = async () => { const end = Date.now() + 20000; while (Date.now() < end) { for (const [p, other] of [[ada, beth], [beth, ada]]) if (await p.getByRole('button', { name: 'Use mine' }).count()) return { p, other }; await new Promise((r) => setTimeout(r, 100)); } throw new Error('nobody was asked'); };
  let q = await asked();
  const [mine, theirs] = q.p === ada ? ['ran', 'drove'] : ['drove', 'ran'], said = await q.p.getByRole('alertdialog').or(q.p.getByRole('dialog')).last().innerText();
  assert.match(said, new RegExp(`(Ada|Beth) changed the same part of this task\\.\\s+Which version should stay\\?[\\s\\S]*Theirs: “OLD He ${theirs} there\\.”[\\s\\S]*Yours: “OLD He ${mine} there\\.”[\\s\\S]*Version history`));
  if (process.env.EDIT_SHOTS) await q.p.screenshot({ path: process.env.EDIT_SHOTS + '/which-stays.png' });
  assert.ok((await saved()).includes(`[${theirs}]`), 'theirs is still there while it is asked');
  await q.p.getByRole('button', { name: 'Use mine' }).click();
  await savedHas('mine is saved now', `[${mine}]`, 'ANNA ', 'BETH ');
  await until('the other teacher has it too', async () => (await shows(q.other)).includes(`[${mine}]`) || shows(q.other));
  const versions = async () => Object.entries(await store()).filter(([k]) => k.startsWith(at + '/versions/')).map(([, v]) => v);
  assert.ok((await versions()).some((v) => /not chosen/.test(v.by) && JSON.stringify(v.content).includes(theirs)), 'the one not chosen is in Version history');
  // Closed without choosing: nothing goes in, and it is asked again. Then theirs stays, with what only I changed.
  await Promise.all([answers(ada, 'g3', ['slept']), answers(beth, 'g3', ['stood'])]);
  q = await asked();
  const [m2, t2] = q.p === ada ? ['slept', 'stood'] : ['stood', 'slept'];
  await q.p.keyboard.press('Escape');
  await q.p.locator('.save-state', { hasText: 'Not saved' }).waitFor();
  await words(q.p, 'g1', 'ONLY ');
  await q.p.waitForTimeout(1500);
  assert.equal(await q.p.getByRole('button', { name: 'Use mine' }).count(), 0, 'not asked again while they write');
  assert.ok((await saved()).includes(`[${t2}]`));
  await q.p.getByRole('button', { name: 'Try again' }).click();
  await q.p.getByRole('button', { name: 'Keep theirs' }).click();
  await savedHas('theirs stays, and my other change goes in', `[${t2}]`, 'ONLY ');
  assert.ok((await versions()).some((v) => /not chosen/.test(v.by) && JSON.stringify(v.content).includes(m2)));
  await until('my screen shows it', async () => (await shows(q.p)).includes(`[${t2}]`) || shows(q.p));
  await until('Mia’s saved score is the one on her screen', async () => { const n = (await answerOf(first)).score; return (await mia.locator('.frame-foot').first().innerText()).replace(/\s/g, '').match(/(\d)(\/|of)3/)?.[1] === String(n) || n; });
  await beth.close();

  step('the same teacher in two tabs');
  const tab = await as('teacher1', url, 'Ada’s second tab'); await opened(tab);
  await words(ada, 'g2', 'ONE ');
  await tab.locator('.editing-now', { hasText: 'You’re editing this task in another tab or on another device' }).waitFor();
  await Promise.all([words(ada, 'g2', 'TWO '), words(tab, 'g3', 'TAB ')]);
  await savedHas('both tabs’ words', 'ONE ', 'TWO ', 'TAB ');
  await tab.close();
  await until('the notice goes', async () => (await ada.locator('.editing-now').innerText()) === '' || (await ada.locator('.editing-now').innerText()));

  step('a page opened before this release saves the whole task as it had it');
  await ada.evaluate(async ([at]) => { const f = await import('/test/mock/firestore.ts'), t = JSON.parse(localStorage.mockfs)[at], content = structuredClone(t.content); content.content[2].content[0].text = 'Older page '; await f.updateDoc(f.doc({}, at), { content, updatedAt: f.serverTimestamp() }); }, [at]);
  await words(ada, 'g1', 'LAST ');
  await savedHas('its change and this page’s', 'Older page ', 'LAST ');
  // The last one out: the task as it is now opens the same.
  const now = await shows(ada); await ada.reload(); await opened(ada);
  assert.equal(await shows(ada), now);

  step('a lesson in My Files, shared to edit');
  const file = 'sharedDocs/together', part = (id, answer) => ({ type: 'paragraph', content: [text('We '), { type: 'gap', attrs: { id, answers: [answer] } }] });
  await ada.evaluate(async ([file, content]) => {
    const f = await import('/test/mock/firestore.ts');
    await f.setDoc(f.doc({}, file), { owner: 'teacher1', ownerName: 'Ada', title: 'Plans', kind: 'lesson', standaloneLesson: true, docKey: 'together', members: { teacher2: { role: 'edit', name: 'Beth', email: 'beth@example.com' } }, memberIds: ['teacher2'], createdAt: Date.now(), updatedAt: Date.now() });
    await f.setDoc(f.doc({}, file + '/tasks/t1'), { order: 0, kind: 'task', title: 'Plans', instructions: '', content });
  }, [file, { type: 'doc', content: [part('f1', 'eat'), part('f2', 'sleep')] }]);
  await ada.goto(`${base}/doc/together`); await opened(ada);
  const both = await as('teacher2', `${base}/doc/together`, 'Beth in the file'); await opened(both);
  await Promise.all([words(ada, 'f1', 'FIRST '), words(both, 'f2', 'SECOND ')]);
  await until('the file has both', async () => { const c = JSON.stringify((await store())[file + '/tasks/t1'].content); return (c.includes('FIRST') && c.includes('SECOND')) || c; });
  await until('and so does each screen', async () => { const all = [await shows(ada), await shows(both)]; return all.every((s) => s.includes('FIRST') && s.includes('SECOND')) || all; });
  await both.locator('.editing-now', { hasText: 'Ada is editing this task' }).waitFor();
  assert.deepEqual(wrong, []);
  console.log('edit-together: all good');
} finally {
  await browser?.close();
  if (server) { try { process.kill(-server.pid); } catch { /* it has gone */ } }
}
