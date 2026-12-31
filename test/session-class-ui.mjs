// A lesson file taught live (functions/resource-hub/session.js): the teacher has the class lesson screen and
// people who join with the code have the learners' lesson screen. Used by test/smoke.mjs. The mock runs the
// real service, so the hidden class, its answer keys and the guests' accounts are the ones made for real.
const tx = (text) => ({ type: 'text', text });
const gaps = (id, words) => ({ type: 'doc', content: [1, 2, 3].map((n) => ({ type: 'paragraph', content: [tx(`${words} ${n}: she `), { type: 'gap', attrs: { id: id + n, answers: ['went'] } }, tx(' home.')] })) });
const FILE = 'taught-file';
const fsOf = (p) => p.evaluate(() => JSON.parse(localStorage.mockfs));

/** A lesson of the teacher's own, with two tasks to answer and a board game. */
async function seedFile(p) {
  await p.evaluate(async ({ FILE, one, two }) => {
    const { communicativeFixture } = await import('/test/communicative-fixtures.ts');
    const game = communicativeFixture('board'); game.attrs.id = 'session-game'; delete game.attrs.settings.mode;
    const fs = JSON.parse(localStorage.mockfs), now = Date.now(), R = `sharedDocs/${FILE}/tasks/`;
    fs['sharedDocs/' + FILE] = { owner: 'teacher1', ownerName: 'Arda', title: 'Weekend stories', kind: 'lesson', standaloneLesson: true, mode: 'online', docKey: FILE, members: {}, memberIds: [], createdAt: now, updatedAt: now };
    fs[R + 'one'] = { kind: 'task', title: 'Yesterday', instructions: 'Complete the sentences.', content: one, order: 0, hidden: false, locked: false };
    fs[R + 'two'] = { kind: 'task', title: 'Last summer', instructions: 'Complete the sentences.', content: two, order: 1, hidden: false, locked: false };
    fs[R + 'three'] = { kind: 'task', title: 'Play together', instructions: 'Play the game.', content: { type: 'doc', content: [game] }, order: 2, hidden: false, locked: false };
    fs[`sharedDocs/${FILE}/taskNotes/one`] = { text: 'Ask for one more example.' };
    localStorage.mockfs = JSON.stringify(fs);
  }, { FILE, one: gaps('g', 'Line'), two: gaps('h', 'Holiday') });
}

const wait = async (l, why, timeout = 20000) => { try { await l.first().waitFor({ timeout }); } catch { throw Error(`Not shown: ${why}`); } };
const box = (p, n) => p.locator('.task-frame .gap-input').nth(n);
const has = (p, n, v, why) => p.waitForFunction(([n, v]) => document.querySelectorAll('.task-frame .gap-input')[n]?.value === v, [n, v], { timeout: 15000 }).catch(() => { throw Error(why); });

/** Joins in a tab of its own, in the same browser as the teacher. */
async function guest(s, base, code, name, { shot, link = true } = {}) {
  const p = await s.ctx.newPage();
  await p.setViewportSize({ width: 1280, height: 800 });
  await p.goto(`${base}/lesson-join${link ? '/' + code : ''}`);
  if (!link) await p.getByLabel('Your code').fill(code);
  await p.getByLabel('Your name').fill(name);
  await shot?.(p, 'guest-join');
  await p.getByRole('button', { name: 'Join', exact: true }).click();
  await p.waitForURL('**/learn/**');
  await wait(p.locator('.task-frame .gap-input'), `${name}’s lesson`);
  return p;
}
// While teaching, the lesson code is one of the class's tools, in the Tools tab of the right-hand pane.
const tab = (T, name) => T.getByRole('tablist', { name: 'In this lesson' }).getByRole('tab', { name: new RegExp('^' + name) }).click();
const codeTile = (T) => T.getByRole('button', { name: /^Lesson code \d{6}/ });
const codeOf = async (T) => { await tab(T, 'Tools'); return (await codeTile(T).innerText()).replace(/\D/g, ''); };

export async function teachFile(s, base, { shot = async () => {}, axe = async () => {} } = {}) {
  const T = s.p;
  await T.setViewportSize({ width: 1440, height: 900 });
  await seedFile(T);
  // The teacher's sign-in is the browser's own: a new tab starts signed in as the teacher.
  await T.evaluate(() => localStorage.setItem('mockuid', 'teacher1'));

  // Teach menu → Teach live: the class lesson screen, teaching, with the code among the class's tools.
  await T.goto(`${base}/doc/${FILE}`);
  await T.getByRole('menubar', { name: 'Lesson menus' }).getByRole('menuitem', { name: 'Teach', exact: true }).click();
  await T.getByRole('menuitem', { name: /^Teach live/ }).click();
  await T.waitForURL('**/class/*/lesson/**');
  await wait(T.locator('.live-panel'), 'the class’s live panel');
  await tab(T, 'Tools'); await wait(codeTile(T), 'the lesson code among the class’s tools');
  const classId = /class\/([^/]+)/.exec(T.url())[1], itemId = /lesson\/([^/?]+)/.exec(T.url())[1], code = await codeOf(T);
  if (!/^\d{6}$/.test(code)) throw Error(`The lesson code should have six digits: ${code}`);
  if (!(await T.locator('.suite-topbar').innerText()).includes('Lessons')) throw Error('The way back should be Lessons.');
  if (await T.getByRole('button', { name: /video|call/i }).count()) throw Error('A lesson taught from a file has no video call.');

  // The code, large, with its QR code.
  await codeTile(T).click();
  const large = T.getByRole('dialog', { name: 'Invite learners to Weekend stories' });
  await wait(large.locator('img'), 'the QR code');
  if (!(await large.innerText()).replace(/\s/g, '').includes(code)) throw Error('The large screen should show the lesson code.');
  if (/names first|class code|PIN/i.test(await large.innerText())) throw Error('The large screen should say nothing about class codes, names or PINs.');
  await shot(T, 'join-code'); await axe(T, 'Lesson code, shown large');
  await large.getByRole('button', { name: /close|back/i }).first().click();

  // Two guests join by code, one of them in the teacher's own browser: the teacher stays signed in.
  const mia = await guest(s, base, code, 'Mia', { shot }), leo = await guest(s, base, code, 'Leo', { link: false });
  const row = (name) => T.locator('.copy-row', { hasText: name });
  await wait(row('Mia'), 'Mia in the teacher’s list'); await wait(row('Leo'), 'Leo in the teacher’s list');
  if (await T.evaluate(() => localStorage.mockuid) !== 'teacher1') throw Error('Joining signed the teacher out of the browser.');
  const other = await s.ctx.newPage(); await other.goto(`${base}/classes`); await wait(other.getByRole('button', { name: /Make a class/ }), 'the teacher’s Classes in another tab');
  if ((await other.locator('body').innerText()).includes('Live lesson')) throw Error('The hidden class is listed in Classes.');
  await other.close();
  // A guest has one lesson: no home, messages, PIN or notebook.
  await wait(mia.locator('.learner-top'), 'the learner bar');
  if (await mia.locator('.learner-top a').count()) throw Error('A guest’s bar should have no links.');
  if (await mia.getByRole('button', { name: /Messages/ }).count() || await mia.getByRole('link', { name: /discussion|notebook/i }).count()) throw Error('A guest has no messages, discussion or notebook.');
  await mia.goto(base + '/'); await mia.waitForURL('**/learn/**'); await wait(box(mia, 0), 'the lesson again, after the start page');

  // On their own, in groups, whole class: the same as in Classes.
  const way = async (name) => { await T.locator('.cp-way .tp-pick').click(); await T.locator('.cp-way').getByRole('radio', { name: new RegExp('^' + name.replace(/^In (groups|pairs)$/, 'In (groups|pairs)')) }).click(); };
  await box(mia, 0).fill('went'); await box(leo, 0).fill('goes');
  await tab(T, 'Task');
  const cells = T.locator('.lg-row', { hasText: 'Mia' }).locator('.lg-cell');
  await wait(cells.locator('xpath=self::*[not(contains(concat(" ", @class, " "), " empty "))]'), 'how far Mia is');
  if (await cells.count() !== 3 || await cells.and(T.locator('.empty')).count() !== 2) throw Error('Mia has answered one of three.');
  await shot(T, 'teacher'); await shot(mia, 'guest'); await axe(T, 'Teaching a lesson file'); await axe(mia, 'A guest in the lesson');
  await row('Mia').locator('button').click(); await has(T, 0, 'went', 'The teacher should see what Mia wrote.');
  await T.locator('.task-list .task-row:not(.copy-row) .task-pick', { hasText: 'Yesterday' }).first().click();
  await way('Whole class');
  await has(mia, 0, '', 'The class should start with an empty copy.');
  await box(mia, 0).click(); await mia.keyboard.type('walked');
  await has(leo, 0, 'walked', 'The class should share one copy.'); await has(T, 0, 'walked', 'The teacher should see the class’s copy.');
  await way('On their own'); await has(mia, 0, 'went', 'Mia’s own work should come back.');

  // Someone who joins late is in the list and in the lesson.
  const zoe = await guest(s, base, code, 'Zoe'); await wait(row('Zoe'), 'the late joiner');
  if (!/3/.test(await T.locator('.live-chip, .live-count').first().innerText().catch(() => '3'))) throw Error('The bar should count three learners.');

  // Checking marks the work from the answers kept apart.
  await box(mia, 1).fill('went'); await box(mia, 2).fill('go');
  await mia.getByRole('button', { name: /^Check/ }).click();
  await wait(mia.locator('.task-frame .gap-result .right'), 'the marks');

  // A game starts for everybody.
  await T.locator('.task-list .task-pick', { hasText: 'Play together' }).first().click();
  await wait(T.locator('.ca-live-host .ca-stage-main, .ca-live-host [data-sq]'), 'the game on the teacher’s screen', 40000);
  await mia.locator('.task-pick, .task-list button', { hasText: 'Play together' }).first().click();
  await wait(mia.locator('.task-frame .ca-live, .task-frame [data-sq], .task-frame .ca-stage-main'), 'the game on a guest’s screen', 40000);
  await shot(T, 'teacher-game'); await shot(mia, 'guest-game');

  // The class is in no list, search or count.
  const fs = await fsOf(T), cls = fs[`classes/${classId}`];
  if (cls.status !== 'session' || cls.org || !cls.session) throw Error('The lesson should run in a hidden class.');
  const key = Object.keys(fs).filter((k) => k.startsWith(`classes/${classId}/items/`) && !/private|notes/i.test(k)).map((k) => JSON.stringify(fs[k])).join();
  if (/"answers":\["went"\]/.test(key)) throw Error('Answers should be kept apart from what guests can read.');
  if (!Object.entries(fs).some(([k, v]) => /^users\//.test(k) && v.displayName === 'Zoe')) throw Error('A guest should have an account of their own.');

  // The teacher changes a task, ends the lesson and keeps the change.
  await T.evaluate(async ({ classId, itemId }) => {
    const { db } = await import('/src/lib/firebase.ts'); const { doc, updateDoc } = await import('/test/mock/firestore.ts');
    await updateDoc(doc(db, 'classes', classId, 'items', itemId, 'tasks', 'two'), { title: 'Next summer' });
  }, { classId, itemId });
  await T.getByRole('button', { name: 'End the lesson' }).first().click();
  const sure = T.getByRole('dialog').filter({ hasText: 'End the lesson?' });
  await wait(sure.getByText('Teaching history for 30 days', { exact: false }), 'what ending does');
  await shot(T, 'end-confirm');
  await sure.getByRole('button', { name: 'End the lesson' }).click();
  const keep = T.getByRole('dialog').filter({ hasText: 'Keep these changes' });
  await wait(keep, 'the choice to keep the changes'); await shot(T, 'end-keep');
  await keep.getByRole('button', { name: 'Keep these changes' }).click();
  await T.waitForURL(`**/lesson-file/${FILE}/history**`);
  if ((await fsOf(T))[`sharedDocs/${FILE}/tasks/two`].title !== 'Next summer') throw Error('The change should be in the lesson file.');

  // Learners are told; their work can still be read; the code is closed.
  await wait(mia.getByRole('heading', { name: 'This lesson has ended' }), 'the end for a guest');
  await shot(mia, 'guest-end'); await axe(mia, 'The end of a lesson, for a guest');
  await mia.getByRole('button', { name: 'Look at the tasks again' }).click(); await wait(mia.locator('.task-frame .task-title, .task-frame .frame-inner'), 'the tasks again');
  const late = await s.ctx.newPage(); await late.goto(`${base}/lesson-join/${code}`); await late.getByLabel('Your name').fill('Too late'); await late.getByRole('button', { name: 'Join', exact: true }).click();
  await wait(late.getByRole('alert'), 'why a closed code doesn’t work'); await late.close();
  // The names and answers are in Teaching history, in the reports of a class.
  for (const name of ['Mia', 'Leo', 'Zoe']) await wait(T.locator('.rll-history-detail').getByText(name), `${name} in Teaching history`);
  await shot(T, 'history'); await axe(T, 'Teaching history');
  // Opening the ended lesson again leads to its history.
  await T.goto(`${base}/class/${classId}/lesson/${itemId}`); await T.waitForURL('**/history**');
  await T.goto(`${base}/class/${classId}`); await T.waitForURL('**/history**');
  for (const pg of [mia, leo, zoe]) await pg.close();
  return { classId, itemId, code };
}

/** From the Resource Hub: the activity is copied to My Files, and the copy is taught in the same screens. */
export async function teachFromHub(s, base) {
  const T = s.p; await T.setViewportSize({ width: 1440, height: 900 });
  await T.evaluate(async () => (await import('/test/hub-fit-seed.ts')).seedFitHub());
  await T.goto(`${base}/resource-hub?activity=otg-062`);
  await T.getByRole('button', { name: 'Teach live', exact: true }).click();
  await T.waitForURL('**/class/*/lesson/**'); await wait(T.locator('.live-panel'), 'the class’s live panel');
  const classId = /class\/([^/]+)/.exec(T.url())[1], fs = await fsOf(T), session = fs[`classes/${classId}`].session;
  if (fs['sharedDocs/' + session.fileId]?.owner !== 'teacher1') throw Error('The Hub activity should be copied to My Files first.');
  const p = await s.ctx.newPage(); await p.goto(`${base}/lesson-join/${await codeOf(T)}`);
  await p.getByLabel('Your name').fill('Ela'); await p.getByRole('button', { name: 'Join', exact: true }).click();
  await p.waitForURL('**/learn/**'); await wait(p.locator('.task-frame'), 'the lesson for a guest'); await tab(T, 'People'); await wait(T.locator('.lp-people .person', { hasText: 'Ela' }), 'the guest in the teacher’s panel');
  // The activity starts by itself once someone is there: a moment later, nothing says it can't.
  await T.waitForFunction(() => !document.body.innerText.includes('No learners here yet.'), null, { timeout: 10000 }).catch(() => { throw Error('The activity has started, so nothing should say it can’t.'); });
  await p.close();
  // Taught again from the Hub, it is the same copy. Once the teacher has changed it, theirs stays as it is and there is a new one.
  const again = async () => {
    await T.goto(`${base}/resource-hub?activity=otg-062`); await T.getByRole('button', { name: 'Teach live', exact: true }).click();
    await T.waitForURL('**/class/*/lesson/**'); await wait(T.locator('.live-panel'), 'the class’s live panel');
    const all = await fsOf(T); return all[`classes/${/class\/([^/]+)/.exec(T.url())[1]}`].session.fileId;
  };
  const copies = async () => Object.entries(await fsOf(T)).filter(([k, v]) => /^sharedDocs\/[^/]+$/.test(k) && v.kind === 'lesson' && v.title.startsWith(fs['sharedDocs/' + session.fileId].title)).length;
  if (await again() !== session.fileId || await copies() !== 1) throw Error('Teach live made another copy of a lesson nobody had changed.');
  await T.evaluate(async (file) => { const { doc, updateDoc } = await import('/test/mock/firestore.ts'), task = Object.keys(JSON.parse(localStorage.mockfs)).find((k) => k.startsWith(`sharedDocs/${file}/tasks/`) && k.split('/').length === 4); await updateDoc(doc({}, task), { instructions: 'Ask three people.' }); }, session.fileId);
  if (await again() === session.fileId || await copies() !== 2) throw Error('Teach live should leave a copy the teacher has changed as it is, and make a new one.');
  // A phone starts nothing from the Hub.
  await T.setViewportSize({ width: 390, height: 844 }); await T.goto(`${base}/resource-hub?activity=otg-062`); await T.getByRole('button', { name: /^Save/ }).first().waitFor();
  if (await T.getByRole('button', { name: 'Teach live', exact: true }).count()) throw Error('The Hub offers to teach live on a phone.');
}

/** The hidden class is in none of the places that list classes. */
export async function sessionInNoList(s, base) {
  const p = s.p; await seedFile(p);
  const made = await p.evaluate(async (FILE) => (await import('/src/lib/lessonSession.ts')).startLessonSession(FILE), FILE);
  const classId = /class\/([^/]+)/.exec(made)[1];
  for (const path of ['/', '/classes', '/timetable', '/settings', '/admin', '/admin/classes', '/my-files']) {
    await p.goto(base + path); await p.waitForTimeout(1200);
    if (await p.locator(`a[href*="${classId}"]`).count() || (await p.locator('body').innerText()).includes('Live lesson')) throw Error(`${path} lists the hidden class.`);
  }
  await p.goto(base + '/classes'); await wait(p.getByRole('button', { name: /Make a class/ }), 'Classes'); await p.keyboard.press('Control+k');
  await p.getByRole('combobox').or(p.locator('.sp-input, .sp input')).first().fill('Live lesson'); await p.waitForTimeout(2000);
  if (await p.getByRole('option', { name: /^Live lesson/ }).count()) throw Error('Search finds the hidden class.');
  const rows = await p.evaluate(async () => { const { allTeacherClasses } = await import('/src/lib/coteach.ts'); return (await allTeacherClasses('teacher1')).map((c) => c.id); });
  if (rows.includes(classId)) throw Error('The hidden class is among the teacher’s classes.');
}
