// What a teacher and his learners found in Messages: a shared lesson that opened as the teacher's editor, a report nobody
// was told about, a blocked person's words in the list, and a learner who had left.
import { seedPeople } from './people-seed.mjs';
import { learner } from './rooms-journeys.mjs';

const need = (ok, what) => { if (!ok) throw new Error(what); };
const shot = async (p, name) => { if (process.env.PICTURES) { await p.bringToFront(); await p.mouse.move(4, 700); await p.waitForTimeout(500); await p.screenshot({ path: process.env.PICTURES + name + '.png' }); } };
const put = (p, change, arg) => p.evaluate(([body, arg]) => { const f = JSON.parse(localStorage.mockfs); new Function('f', 'arg', body)(f, arg); localStorage.mockfs = JSON.stringify(f); }, [change, arg]);
const kept = (p, path) => p.evaluate((path) => JSON.stringify(Object.entries(JSON.parse(localStorage.mockfs)).filter(([k]) => k.startsWith(path)).sort(([a], [b]) => a.localeCompare(b))), path);

/** Two lessons in Arda's files: one taught with printouts, with two versions of its first task, and one with devices. */
const lessons = (p) => put(p, `
  const t = (text) => ({ type: 'text', text }), para = (...c) => ({ type: 'paragraph', content: c });
  const gap = (id, a) => ({ type: 'gap', attrs: { id, answers: [a], example: false } });
  const file = (id, title, mode) => { f['sharedDocs/' + id] = { kind: 'lesson', title, mode, ltype: 'lesson', docKey: id, owner: 'teacher1', ownerName: 'Teacher', members: {}, memberIds: [], path: '', createdAt: Date.now(), updatedAt: Date.now() }; };
  const task = (id, key, order, title, content, more) => { f['sharedDocs/' + id + '/tasks/' + key] = { order, kind: 'task', title, instructions: 'Complete the sentences.', content: { type: 'doc', content }, ...more }; f['sharedDocs/' + id + '/taskNotes/' + key] = { text: 'Teachers only: pair a strong learner with a weaker one.' }; };
  file('meet-file', 'When can we meet?', 'printouts');
  task('meet-file', 'week', 0, 'Your week', [para(t('I am free on '), gap('g1', 'Thursday'), t(' evening.'))], { family: 'week', variant: 'A', variants: ['week-b'] });
  task('meet-file', 'week-b', 1, 'Your week', [para(t('Learner B is busy on '), gap('g2', 'Monday'), t('.'))], { family: 'week', variant: 'B' });
  task('meet-file', 'plan', 2, 'Make a plan', [para(t('Let’s '), gap('g3', 'meet'), t(' at six.'))]);
  file('ever-file', 'Have you ever?', 'devices');
  task('ever-file', 'ever', 0, 'Say what you have done', [para(t('I have '), gap('g4', 'been'), t(' to Rome.'))]);
`);

export const chatAgainJourneys = ({ session, BASE }) => ({
  'Chat: a learner opens a shared lesson as in class, with no editor, no answers and nothing saved; a teacher who can only look can’t edit': async (b) => {
    const s = await session(b), { p } = s, d = await seedPeople(p, BASE); await lessons(p);
    await p.goto(`${BASE}/people?c=${d.miaChat}`); await p.locator('.chat-plus').first().click(); await p.getByRole('menuitem', { name: 'File from My Files…' }).click();
    const w = p.getByRole('dialog', { name: 'Share a file' }); for (const n of ['When can we meet?', 'Have you ever?']) await w.getByRole('button', { name: new RegExp(n.replace('?', '\\?')) }).click();
    await w.getByRole('button', { name: 'Share 2 files' }).click(); await w.waitFor({ state: 'detached' });
    const before = await kept(p, 'sharedDocs/');
    const l = await learner(s, BASE, 'Mia', false); await l.bringToFront(); await l.goto(`${BASE}/messages?c=${d.miaChat}`);
    const card = l.locator('.msg-file').filter({ hasText: 'When can we meet?' }); await card.waitFor(); need((await card.innerText()).includes('Arda'), 'The card says ' + await card.innerText());
    need(!await l.getByText('with you: When can we meet?.').count(), 'The message ends with ?.'); await shot(l, 'chat-lesson-card');
    for (const [name, last] of [['When can we meet?', 2], ['Have you ever?', 1]]) {
      await l.goto(`${BASE}/messages?c=${d.miaChat}`); await l.locator('.msg-file').filter({ hasText: name }).click(); await l.waitForURL('**/doc/**');
      await l.locator('.task-frame .frame-body').waitFor(); await l.getByText('Your answers aren’t saved.').waitFor();
      need(await l.locator('.task-pick').count() === last, name + ' lists ' + await l.locator('.task-pick').count() + ' tasks: Learner B’s should not be there');
      for (const sel of ['.as-learner-btn', '[contenteditable=true].ProseMirror', '.sh-add', '.row-actions button', '.lf-lesson-menu', '.document-menubar', '.ti-line']) need(!await l.locator(sel).count(), `${name}: a learner has ${sel}`);
      for (const words of ['Add a task', 'Edit task', 'Print…', 'Teacher’s notes', 'Teachers only', 'view-only access', 'Learner B is busy']) need(!await l.getByText(words).count(), `${name}: a learner reads “${words}”`);
      const bar = await l.locator('.topbar, .suite-topbar').first().boundingBox(), card = await l.locator('.task-frame').boundingBox(); need(card.y >= bar.y + bar.height + 8 && card.y + card.height <= 900 && bar.y === 0, `${name}: the task is at ${card.y}, under the bar or past the screen`);
      await shot(l, 'learner-' + name.split(' ')[0].toLowerCase());
    }
    // She answers, checks, and nothing of Arda's has changed.
    await l.locator('.task-frame input').first().fill('went'); await l.getByRole('button', { name: 'Check answers' }).click(); await l.getByRole('button', { name: 'Try again' }).waitFor(); await shot(l, 'learner-checked');
    await l.setViewportSize({ width: 390, height: 844 }); await l.reload(); await l.getByText('Your answers aren’t saved.').waitFor(); need(await l.evaluate(() => document.documentElement.scrollWidth <= 390), 'The phone page is too wide'); await shot(l, 'learner-phone');
    const same = JSON.parse(await kept(p, 'sharedDocs/')), was = JSON.parse(before); need(JSON.stringify(same) === JSON.stringify(was), 'Her page changed the teacher’s files');
    await l.close();
    // A colleague who can only look: the lesson as learners see it, and no way into the editor.
    await put(p, "for (const k of ['meet-file', 'ever-file']) { f['sharedDocs/' + k].owner = 't-lena'; f['sharedDocs/' + k].ownerName = 'Lena Park'; f['sharedDocs/' + k].members = { teacher1: { name: 'Arda', role: 'view' } }; f['sharedDocs/' + k].memberIds = ['teacher1']; }");
    for (const k of ['meet-file', 'ever-file']) {
      const was = await kept(p, 'sharedDocs/' + k + '/tasks'); await p.goto(`${BASE}/doc/${k}`); await p.getByText('To change it, make a copy.').waitFor({ timeout: 30000 }); await p.locator('.task-frame .frame-body').waitFor(); await p.waitForTimeout(800);
      for (const sel of ['.as-learner-btn', '[contenteditable=true].ProseMirror', '.sh-add', '.row-actions button', '.sec-del']) need(!await p.locator(sel).count(), `${k}: a teacher who can only look has ${sel}`);
      need(await kept(p, 'sharedDocs/' + k + '/tasks') === was, k + ': looking changed it'); await shot(p, 'viewer-' + k);
    }
    return s;
  },
  'Chat: a report about a learner comes first on Home, and is counted on Messages with its own line in the short list': async (b) => {
    const s = await session(b), { p } = s; await seedPeople(p, BASE);
    await put(p, "f['reports/r1'] = { status: 'open', teachers: ['teacher1'], kind: 'message', reason: 'unkind', at: Date.now() - 6e4, about: { key: 'x', name: 'Leo' }, by: { key: 'y', name: 'Mia' }, copy: [], log: [] };");
    await p.goto(BASE); const first = p.locator('.hm-needs li').first(); await first.waitFor(); await p.getByText('About a learner in your class').first().waitFor();
    need((await first.innerText()).includes('A report to read'), 'First in “Waiting for you”: ' + await first.innerText());
    const badge = p.locator('.suite-topbar .pml .icon-badge'); need(await badge.innerText() === '3', 'Messages counts ' + await badge.innerText() + ', not two chats and a report'); await shot(p, 'home-report');
    await p.locator('.suite-topbar .msgs-btn').click(); const line = p.locator('.dock-list .rn-one'); await line.getByText('There is a report about a learner in your class.').waitFor(); await shot(p, 'short-list-report');
    await line.getByRole('link', { name: 'Read the report' }).click(); await p.waitForURL('**/people?reports*'); await p.getByRole('dialog', { name: 'Reports from your classes' }).waitFor();
    await p.goto(`${BASE}/people`); await p.locator('.pp-home header p').getByText('There is a report for you to read', { exact: false }).waitFor(); await shot(p, 'people-report');
    return s;
  },
  'Chat: the words of somebody who was blocked are not in the lists or on Home, and count as nothing new': async (b) => {
    const s = await session(b), { p } = s; await seedPeople(p, BASE);
    await p.goto(BASE); const badge = p.locator('.suite-topbar .pml .icon-badge'); await badge.filter({ hasText: '2' }).waitFor();
    await put(p, "f['blocks/teacher1/people/t-lena'] = { name: 'Lena Park', at: Date.now() };"); await p.reload(); await p.locator('.hm-needs, .hm-rows').first().waitFor();
    await badge.filter({ hasText: /^1$/ }).waitFor({ timeout: 8000 }).catch(async () => { throw new Error('Messages counts ' + await badge.innerText()); });
    need(!await p.getByText('Can you look at the second task').count(), 'Her words are on Home');
    await p.locator('.suite-topbar .msgs-btn').click(); const small = p.locator('.dock-list .pp-row', { hasText: 'Lena Park' }); await small.waitFor(); need((await small.innerText()).includes('A message from someone you blocked'), 'The short list: ' + await small.innerText());
    await p.goto(`${BASE}/people`); const row = p.locator('.pp-list .pp-row', { hasText: 'Lena Park' }); await row.waitFor(); need((await row.innerText()).includes('A message from someone you blocked'), 'People: ' + await row.innerText());
    need(!await p.getByText('Can you look at the second task').count(), 'Her words are in People'); await shot(p, 'blocked-in-list');
    return s;
  },
  'Chat: a learner who is removed hears it at once, and their chat can only be read; the group says that they left': async (b) => {
    const s = await session(b), { p } = s, d = await seedPeople(p, BASE);
    await put(p, `const now = Date.now(); f['chats/g-trip'] = { kind: 'group', title: 'The trip', members: ['teacher1', arg, 't-lena'], names: { teacher1: 'Arda', [arg]: 'Mia Chan', 't-lena': 'Lena Park' }, roles: { teacher1: 'teacher', [arg]: 'learner', 't-lena': 'teacher' }, classId: f['chats/g-class'].classId, createdBy: 'teacher1', at: now, lastAt: now, last: { id: 'a', text: 'Bring a coat.', by: 'teacher1', name: 'Arda' }, seen: { teacher1: now } }; f['chats/g-trip/msgs/a'] = { by: 'teacher1', name: 'Arda', role: 'teacher', at: now, text: 'Bring a coat.', content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Bring a coat.' }] }] }, key: {}, blocks: 0 };`, d.mia);
    const l = await learner(s, BASE, 'Mia', false); await l.goto(`${BASE}/messages?c=${d.miaChat}`); await l.locator('.chat-editor').waitFor();
    await p.bringToFront(); await p.goto(`${BASE}/class/${d.classId}?tab=learners`); await p.getByRole('button', { name: /^More for Mia/ }).first().click(); await p.getByRole('menuitem', { name: /Remove from the class/ }).click();
    const ask = p.getByRole('dialog').filter({ hasText: 'Remove Mia' }); await ask.waitFor(); need((await ask.innerText()).includes('every group') && /What they wrote in [^.]*the chats stays, with their name\./.test(await ask.innerText()), 'The question: ' + await ask.innerText()); await shot(p, 'remove-question');
    await ask.getByRole('button', { name: 'Remove learner' }).click(); await p.locator('.lr-row', { hasText: 'Mia' }).waitFor({ state: 'detached' });
    await p.waitForFunction((k) => JSON.parse(localStorage.mockfs)[k].shut?.why === 'removed', 'chats/' + d.miaChat, { timeout: 15000 }); // our server, a moment later
    await l.bringToFront(); await l.getByRole('heading', { name: 'You’re no longer in this class' }).waitFor({ timeout: 15000 }); need(!await l.locator('.chat-editor').count(), 'There is still a box to write in'); await shot(l, 'removed-learner');
    await l.reload(); await l.getByRole('heading', { name: 'You’re no longer in this class' }).waitFor(); await l.getByRole('button', { name: 'Go to the sign-in page' }).click(); await l.waitForURL('**/signin*'); await l.getByRole('heading', { name: 'You’re no longer in this class' }).waitFor({ state: 'detached' }); await l.close();
    await p.bringToFront(); await p.goto(`${BASE}/people?c=${d.miaChat}`); await p.locator('.chat-shut').getByText('has left Demo class. You can read this chat, but nobody can write in it.', { exact: false }).waitFor({ timeout: 15000 });
    need(!await p.locator('.pp-main .chat-editor').count(), 'The teacher can still write'); need(!await p.getByText('Learner in Demo class').count() && !await p.getByText('hasn’t signed in yet').count(), 'It still says that Mia is in the class'); await shot(p, 'mia-has-left');
    await p.goto(`${BASE}/people?c=g-trip`); await p.locator('.chat-event', { hasText: 'left the class' }).waitFor(); need(!await p.locator('.pp-thing', { hasText: 'Mia' }).count(), 'Mia is still in the group'); await shot(p, 'group-mia-left');
    return s;
  },
  'Chat: a sentence typed with no box chosen makes no files, and N then D still makes a document': async (b) => {
    const s = await session(b), { p } = s, d = await seedPeople(p, BASE), files = () => p.evaluate(() => Object.keys(JSON.parse(localStorage.mockfs)).filter((k) => /^sharedDocs\/[^/]+$/.test(k)).length);
    for (const at of [`/people?c=${d.miaChat}`, '/people', '/my-files']) {
      await p.goto(BASE + at); await p.locator('.suite-topbar .msgs-btn, .suite-topbar [aria-current]').first().waitFor(); await p.waitForTimeout(700); await p.evaluate(() => document.activeElement?.blur?.());
      const was = await files(), url = p.url(); await p.keyboard.type('Mia, here is the phone number. No need to call. Good luck', { delay: 90 }); await p.waitForTimeout(700);
      need(await files() === was && p.url() === url, `${at}: ${await files() - was} files were made, at ${p.url()}`); need(!await p.locator('.ctx-letters').count() && !await p.getByRole('dialog').count(), at + ': something is open');
    }
    // After a word, a letter is a shortcut again once the typing has paused (800 ms, lib/shortcuts.ts).
    await p.waitForTimeout(900); const was = await files(); await p.keyboard.press('n'); await p.getByRole('menu', { name: 'New…' }).waitFor(); await p.keyboard.press('d'); await p.waitForURL('**/doc/**'); need(await files() === was + 1, 'N then D made no document');
    return s;
  },
  'Chat question: the first answer counts, a later right one says so, and the number beside a wrong choice is plain': async (b) => {
    const s = await session(b), { p } = s, d = await seedPeople(p, BASE);
    await put(p, `const now = Date.now(); f['chats/' + arg + '/msgs/q1'] = { by: 'teacher1', name: 'Arda', role: 'teacher', at: now, text: 'Which is right?', blocks: 1, mentions: [], key: { ch: { kind: 'mcq', correct: 1 } }, content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Which is right?' }] }, { type: 'mcq', attrs: { id: 'ch', options: ['I have gone there last year', 'I went there last year'], display: 'radio' } }] } }; f['chats/' + arg].last = { id: 'q1', text: 'Which is right?', by: 'teacher1', name: 'Arda' }; f['chats/' + arg].lastAt = now;
      const mia = arg.replace('dm_', '').replace('teacher1', '').replace(/^_|_$/g, ''); f['chats/g-trip'] = { kind: 'group', title: 'The trip', members: ['teacher1', mia, 't-lena'], names: { teacher1: 'Arda', [mia]: 'Mia Chan', 't-lena': 'Lena Park' }, roles: { teacher1: 'teacher', [mia]: 'learner', 't-lena': 'teacher' }, classId: f['chats/' + arg].classId, createdBy: 'teacher1', at: now, lastAt: now, last: { id: 'q2', text: 'Which is right?', by: 'teacher1', name: 'Arda' }, seen: { teacher1: now } }; f['chats/g-trip/msgs/q2'] = { ...f['chats/' + arg + '/msgs/q1'], shareAnswers: true };`, d.miaChat);
    const l = await learner(s, BASE, 'Mia', false); await l.goto(`${BASE}/messages?c=${d.miaChat}`); const q = l.locator('[data-mid="q1"]'); await q.getByText('I have gone there last year').click(); await q.getByRole('button', { name: 'Check' }).click();
    await q.getByText('Not right.').waitFor(); await q.getByRole('button', { name: 'Try again' }).click(); await q.getByText('I went there last year').click(); await q.getByRole('button', { name: 'Check' }).click(); await q.getByText('Right. Well done.').waitFor();
    await l.reload(); await q.getByText('Right. Well done.').waitFor();
    // In a group where everybody sees the answers, the number beside her wrong choice is only a number.
    await l.goto(`${BASE}/messages?c=g-trip`); const q2 = l.locator('[data-mid="q2"]'); await q2.getByText('I have gone there last year').click(); await q2.getByRole('button', { name: 'Check' }).click();
    const n = q2.locator('.opt.wrong .opt-n'); await n.waitFor(); const look = await n.evaluate((el) => ({ line: getComputedStyle(el).textDecorationLine, colour: getComputedStyle(el).color, words: getComputedStyle(el.previousElementSibling).color, cross: getComputedStyle(el.previousElementSibling, '::after').content }));
    need(look.line === 'none' && look.colour !== look.words && /2717|✗/.test(look.cross), 'The number beside the wrong choice: ' + JSON.stringify(look)); await shot(l, 'question-number'); await l.close();
    await p.bringToFront(); await p.goto(`${BASE}/people?c=${d.miaChat}`); const sum = p.locator('[data-mid="q1"] .aq-sum'); await sum.filter({ hasText: 'answered' }).waitFor(); need((await sum.innerText()).endsWith('right at the second try'), 'The teacher reads “' + await sum.innerText() + '”');
    await shot(p, 'question-second-try');
    return s;
  },
  'Chat: one that was only opened is not in the other person’s list until something is written': async (b) => {
    const s = await session(b), { p } = s, d = await seedPeople(p, BASE), leo = await p.evaluate((mia) => Object.entries(JSON.parse(localStorage.mockfs)).filter(([k, v]) => /^classes\/[^/]+\/learners\/[^/]+$/.test(k) && v.displayName && !k.endsWith(mia)).map(([k, v]) => ({ id: k.split('/')[3], name: v.displayName }))[0], d.mia), first = leo.name.split(' ')[0];
    await p.goto(`${BASE}/people`); await p.getByRole('searchbox').first().fill(leo.name); await p.locator('.pp-list .pp-row', { hasText: leo.name }).last().click(); await p.locator('.chat-start').getByText('Use @ to tag people and + to add pictures, files and questions.').waitFor(); await shot(p, 'empty-chat');
    const l = await learner(s, BASE, first, false); await l.goto(`${BASE}/messages`); await l.locator('.pp-list .pp-row').first().waitFor(); await l.waitForTimeout(800);
    const row = l.locator('.pp-list .pp-row', { hasText: 'No messages yet' }).filter({ hasNotText: 'Demo class' }); need(!await row.count(), 'The list has an empty chat: ' + (await row.count() && await row.first().innerText()));
    await p.bringToFront(); await p.locator('.pp-main .chat-editor .ProseMirror').click(); await p.keyboard.type('See you on Thursday'); await p.keyboard.press('Enter'); await p.locator('.bub.mine', { hasText: 'See you on Thursday' }).waitFor();
    await l.bringToFront(); await l.locator('.pp-list .pp-row', { hasText: 'See you on Thursday' }).waitFor();
    // A learner's + has one thing in it, so it opens at once.
    await l.locator('.pp-plus').click(); await l.getByRole('dialog', { name: 'New chat' }).waitFor(); need(!await l.getByRole('menu').count(), 'A menu with one row opened');
    return s;
  },
  'Chat: a group says who was added, removed and left, which is not news, and has its own letters': async (b) => {
    const s = await session(b), { p } = s, d = await seedPeople(p, BASE); await p.goto(`${BASE}/people`);
    await p.getByRole('button', { name: 'New', exact: true }).click(); await p.getByRole('menuitem', { name: 'New group', exact: true }).click(); const make = p.getByRole('dialog', { name: 'New group' });
    await make.getByText('Tomás Rivera').first().click(); await make.getByText('Mia Chan').first().click(); await make.getByLabel('Group name').fill('Speaking club'); await make.getByRole('button', { name: 'Make the group' }).click(); await p.waitForURL(/[?&]c=/); const id = new URL(p.url()).searchParams.get('c');
    need((await p.locator('.pp-side-pane .pp-group-face, .pp-pane .pp-group-face, .pp-group-face').first().innerText()).trim() !== 'B1', 'The group has the class’s level');
    await p.getByRole('button', { name: 'Add people' }).first().click(); const add = p.getByRole('dialog').last(); await add.getByText('Lena Park').first().click(); await add.getByRole('button', { name: /^Add/ }).last().click();
    const note = (words) => p.locator('.chat-event', { hasText: words }); await note('You added Lena Park').waitFor();
    await p.getByRole('button', { name: 'More for Lena Park' }).click(); await p.getByRole('menuitem', { name: 'Remove from the group…' }).click(); await p.getByRole('dialog').filter({ hasText: 'Remove Lena' }).getByRole('button', { name: 'Remove', exact: true }).click(); await note('You removed Lena Park').waitFor();
    const l = await learner(s, BASE, 'Mia', false); await l.goto(`${BASE}/messages?c=${id}`); await l.locator('.chat-event').nth(1).waitFor(); need(!await l.locator('.pp-row', { hasText: 'Speaking club' }).locator('.pp-new, .pp-n').count(), 'The lines are news'); await shot(l, 'group-learner');
    await l.locator('.chat-head').getByRole('button', { name: 'More', exact: true }).click(); await l.getByRole('menuitem', { name: 'Leave the group…' }).click(); await l.getByRole('dialog').getByRole('button', { name: 'Leave the group' }).click(); await l.close();
    await p.bringToFront(); await note('Mia').filter({ hasText: 'left the group' }).waitFor(); need((await p.locator('.chat-event').count()) === 3, 'There are ' + await p.locator('.chat-event').count() + ' lines'); await shot(p, 'group-lines');
    return s;
  },
  'Chat: in a report the box stays where it is when a reason is chosen, and a learner who can’t write can’t call': async (b) => {
    const s = await session(b), { p } = s, d = await seedPeople(p, BASE);
    for (const phone of [false, true]) {
      const l = await learner(s, BASE, 'Mia', phone); await l.goto(`${BASE}/messages?c=g-team`).catch(() => {}); await l.goto(`${BASE}/messages?c=${d.miaChat}`); await l.locator('.chat-editor').waitFor(); await l.getByRole('button', { name: 'Audio call' }).first().waitFor();
      await l.locator('.chat-head').getByRole('button', { name: 'More', exact: true }).click(); await l.getByRole('menuitem', { name: /^Report / }).click(); const w = l.getByRole('dialog', { name: /^Report/ }), at = async () => Math.round((await w.locator('.rpw-note').evaluate((e) => e.offsetTop)));
      const was = await at(); await w.locator('.rpw-tile').nth(3).click(); const help = w.locator('.rpw-help'); await help.waitFor(); await l.waitForTimeout(300); need(Math.abs(await at() - was) < 2, `The box moved ${await at() - was} px`);
      const seen = await help.evaluate((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); }); need(seen, 'The advice is not in sight'); await l.waitForTimeout(500);
      const room = await w.locator('.rpw-note textarea').evaluate((e) => { const r = e.getBoundingClientRect(); return [r.top + 6, r.bottom - 6].every((y) => e === document.elementFromPoint(r.left + r.width / 2, y)); }); need(room, 'The box is behind the advice'); await shot(l, 'report-' + (phone ? 'phone' : 'desktop'));
      await l.close();
    }
    await put(p, "f['writingStops/' + arg] = { until: Date.now() + 864e5 };", d.mia);
    const l = await learner(s, BASE, 'Mia', false); await l.goto(`${BASE}/messages?c=${d.miaChat}`); await l.locator('.chat-shut').getByText('You can’t write to people until').waitFor(); need(!await l.getByRole('button', { name: /^(Audio|Video) call$/ }).count(), 'The phone and the camera are still there'); await shot(l, 'stopped-learner');
    return s;
  },
});
