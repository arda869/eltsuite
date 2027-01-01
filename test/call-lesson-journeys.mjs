// Teaching in a call (src/callLesson, functions/resource-hub/call-lesson.js): the organiser chooses something from My Files
// or the library and everybody in the call has it beside the call, which goes on throughout. The server's own code runs in the page
// (test/mock/functions.ts) and the calls are the stand-in the real engine drives.
import { learner, lesson, need, read } from './rooms-journeys.mjs';

const ROOM = 'mock:/call-one';
/** A lesson and other files of the teacher's, a game in the organisation's library, and two colleagues. */
async function seed(s, { kind = 'dm' } = {}) {
  const { p } = s;
  await p.setViewportSize({ width: 1440, height: 900 });
  s.d = await p.evaluate(({ kind, ROOM }) => {
    const d = JSON.parse(localStorage.mockdemo), fs = JSON.parse(localStorage.mockfs), users = JSON.parse(localStorage.mockauth), now = Date.now(), C = 'classes/' + d.classId;
    const text = (t) => ({ type: 'text', text: t }), gap = (id, a, b, answer) => ({ type: 'paragraph', content: [text(a), { type: 'gap', attrs: { id, answers: [answer] } }, text(b)] });
    const file = (id, title, more) => (fs['sharedDocs/' + id] = { owner: 'teacher1', ownerName: 'Arda', title, docKey: id, members: {}, memberIds: [], createdAt: { __ts: now }, updatedAt: { __ts: now }, ...more });
    const game = { game: 'balloon', title: '', items: [['bread', 'You make toast with it'], ['milk', 'A white drink'], ['apple', 'A red or green fruit'], ['cheese', 'It is made from milk']].map(([w, c]) => ({ w, c })), settings: {} };
    file('weekend', 'Weekend stories', { kind: 'lesson', standaloneLesson: true, mode: 'online', path: '' });
    fs['sharedDocs/weekend/tasks/one'] = { kind: 'task', title: 'Last weekend', instructions: 'Complete the sentences.', order: 0, hidden: false, locked: false, content: { type: 'doc', content: [gap('g1', 'On Saturday she ', ' to the market.', 'went'), gap('g2', 'She ', ' some bread.', 'bought'), gap('g3', 'In the evening she ', ' a film.', 'watched')] } };
    fs['sharedDocs/weekend/tasks/two'] = { kind: 'task', title: 'Talk about it', instructions: 'Ask and answer.', order: 1, hidden: false, locked: false, content: { type: 'doc', content: [{ type: 'paragraph', content: [text('What did you do last weekend?')] }] } };
    fs['sharedDocs/weekend/taskNotes/one'] = { text: 'TEACHER NOTE: ask for one more example.' };
    file('future', 'Plans for the summer', { kind: 'lesson', standaloneLesson: true, mode: 'online', path: 'B1 course' });
    fs['sharedDocs/future/tasks/one'] = { kind: 'task', title: 'Plans', instructions: 'Complete the sentence.', order: 0, hidden: false, locked: false, content: { type: 'doc', content: [gap('p1', 'We are ', ' to travel.', 'going')] } };
    file('sheet', 'Reading worksheet', { kind: 'lesson', standaloneLesson: true, mode: 'printouts' });
    file('feelings', 'How was the lesson?', { kind: 'survey' });
    file('pricechart', 'Café prices', { kind: 'chart', tool: {} });
    file('foodgame', 'Food words', { kind: 'minigame', owner: 'boss', ownerName: 'Deniz', folder: 'lib', mini: game, members: { teacher1: { role: 'view', name: 'Arda', kind: 'teacher' }, ben: { role: 'view', name: 'Ben Kaya', kind: 'teacher' } }, memberIds: ['teacher1', 'ben'] });
    file('travel', 'Travel words', { kind: 'flash', n: 3 });
    [['passport', 'You show it at the airport'], ['ticket', 'You buy it before you travel'], ['suitcase', 'You put your clothes in it']].forEach(([front, back], order) => (fs['sharedDocs/travel/cards/k' + order] = { order, f: { word: front, meaning: back } }));
    fs['sharedFolders/lib'] = { owner: 'boss', ownerName: 'City School', name: 'Warmers', org: 'school', drive: 'main', access: { all: 'view', people: {} }, members: { teacher1: { role: 'view', name: 'Arda', kind: 'teacher' }, ben: { role: 'view', name: 'Ben Kaya', kind: 'teacher' } }, memberIds: ['teacher1', 'ben'] };
    fs['orgs/school'] = { name: 'City School', admins: [], teachers: { teacher1: { name: 'Arda', email: 'teacher@example.com' }, ben: { name: 'Ben Kaya', email: 'ben@example.com' } } };
    for (const [id, name] of [['ben', 'Ben Kaya'], ['ece', 'Ece Aydin']]) { users[id] = { uid: id, email: `${id}@example.com`, displayName: name, password: 'x' }; fs['users/' + id] = { role: 'teacher', displayName: name }; }
    for (const id of ['teacher1', 'ben']) fs['accounts/' + id] = { ...fs['accounts/' + id], org: 'school' };
    const mia = Object.entries(fs).find(([k, v]) => k.startsWith(C + '/learners/') && v.displayName.startsWith('Mia'))[0].split('/').pop();
    fs[C].learnerCount ??= 5;
    const names = { teacher1: 'Arda', [mia]: 'Mia Chan', ben: 'Ben Kaya', ece: 'Ece Aydin' }, members = kind === 'dm' ? ['teacher1', mia] : Object.keys(names);
    fs['chats/one'] = { kind, ...(kind === 'group' ? { title: 'Conversation club' } : {}), members, names, roles: { teacher1: 'teacher', [mia]: 'learner', ben: 'teacher', ece: 'teacher' }, classId: null, createdBy: 'teacher1', at: now, lastAt: now, call: { url: ROOM, room: 'x', kind: 'video', by: 'teacher1', byName: 'Arda', at: now, ended: null, declined: [], code: 'clubcode42' } };
    fs['callLinks/clubcode42'] = { url: ROOM, title: 'Conversation club', kind: 'video', by: 'teacher1', byName: 'Arda', at: now, chatId: 'one' };
    localStorage.mockfs = JSON.stringify(fs); localStorage.mockauth = JSON.stringify(users); localStorage.setItem('ll.callNoise', '0');
    return { ...d, mia };
  }, { kind, ROOM });
  return s.d;
}
/** Somebody else's tab, in the same browser: see `learner` in rooms-journeys. */
async function tab(s, BASE, uid, { phone } = {}) {
  const [q] = await Promise.all([s.ctx.waitForEvent('page'), s.p.evaluate(() => void window.open('about:blank'))]);
  await q.evaluate((uid) => { sessionStorage.clear(); if (uid) sessionStorage.setItem('mockuid', uid); }, uid);
  await q.setViewportSize(phone ? { width: 390, height: 844 } : { width: 1440, height: 900 });
  if (phone) { const c = await s.ctx.newCDPSession(q); await c.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await c.send('Emulation.setTouchEmulationEnabled', { enabled: true }); }
  await q.goto(BASE + '/');
  return q;
}
const join = async (q, title = 'Conversation club', more = {}) => { await q.locator('.shell').first().waitFor({ timeout: 60000 }); await q.waitForTimeout(500); await q.waitForFunction(() => !!window.__openCall); await q.evaluate(([c]) => window.__openCall(c), [{ url: ROOM, title, kind: 'video', chatId: 'one', code: 'clubcode42', ...more }]); await ks(q).waitFor(); await q.locator('.ks-tile').first().waitFor(); };
const ks = (q) => q.locator('.ks');
const frame = (q) => q.frameLocator('iframe[name="call-lesson"]');
const inRoom = (q) => q.evaluate((r) => Object.values(JSON.parse(localStorage.mockcalls)[r] ?? {}).map((x) => x.name).sort().join(), ROOM);
/** Each person joined once and never left: the call was never cut. */
const unbroken = async (q, who) => { const x = await q.evaluate(() => ({ made: window.__callStats?.made, joins: window.__callStats?.joins.length, leaves: window.__callStats?.leaves.length })); need(x.joins === 1 && x.leaves === 0, `${who}’s call was cut: ${JSON.stringify(x)}`); };
const teachLive = (q) => ks(q).getByRole('button', { name: /^Teach live/ });
const picker = (q) => q.getByRole('dialog', { name: 'Teach live in this call' });
async function choose(q, place, name, folder) {
  const w = picker(q);
  await w.waitFor();
  if (place) await w.getByRole('tab', { name: place }).click();
  if (folder) await w.getByRole('button', { name: folder }).click();
  await w.getByRole('radio', { name }).click();
  await w.getByRole('button', { name: 'Teach live', exact: true }).click();
  await w.waitFor({ state: 'detached', timeout: 30000 });
  await q.waitForURL('**/class/*/lesson/**');
  await q.locator('.live-panel').waitFor({ timeout: 30000 });
}
const menu = async (q, row) => { await ks(q).getByRole('button', { name: 'Teaching live' }).click(); await ks(q).getByRole('menuitem', { name: row }).click(); };
const gaps = (q) => frame(q).locator('.task-frame .gap-input');
const shot = async (q, name) => { const at = process.env.CALL_SHOTS; if (!at) return; await q.waitForTimeout(900); await q.screenshot({ path: `${at}/${name}.png` }); };

export const callLessonJourneys = ({ session, axe, BASE, out }) => ({
  'Teach in a call: a lesson from My Files, a game from the library, then the plain call again': async (b) => {
    const s = await session(b), { p } = s, d = await seed(s);
    await p.goto(BASE + '/'); await join(p, 'Mia Chan');
    const l = await learner(s, BASE, 'Mia', false); await l.goto(BASE + '/'); await join(l, 'Arda');
    await ks(p).getByText(/2 people/).waitFor();
    need(!(await teachLive(l).count()), 'A learner has the button that starts teaching');
    await ks(p).getByRole('button', { name: 'Whole screen' }).click(); await teachLive(p).waitFor(); await shot(p, '1-call-with-teach-live'); await axe(p, 'Teach in a call: the button', out);
    await teachLive(p).click(); const w = picker(p); await w.getByRole('radio', { name: /Weekend stories/ }).waitFor();
    // What can't be taught live says why, and can't be chosen. A folder opens, and search finds what is in it.
    for (const [name, why] of [[/Reading worksheet/, 'Made for printing'], [/How was the lesson/, 'Share a survey with its own link']]) { const r = w.getByRole('radio', { name }); need(await r.isDisabled() && (await r.innerText()).includes(why), `${name} doesn’t say why it can’t be taught`); }
    await w.getByRole('button', { name: 'B1 course' }).click(); await w.getByRole('radio', { name: /Plans for the summer/ }).waitFor(); await w.getByRole('button', { name: 'My Files', exact: true }).first().click();
    await w.getByRole('searchbox').fill('summer'); await w.getByRole('radio', { name: /Plans for the summer/ }).waitFor(); await w.getByRole('searchbox').fill('');
    await p.evaluate(() => { document.documentElement.dataset.theme = 'dark'; }); await shot(p, '2-choosing-dark'); await axe(p, 'Teach in a call: choosing (dark)', out); await p.evaluate(() => { document.documentElement.dataset.theme = 'light'; });
    await w.getByRole('radio', { name: /Weekend stories/ }).click(); await shot(p, '2-choosing'); await axe(p, 'Teach in a call: choosing', out);
    await choose(p, null, /Weekend stories/);
    // The learner has the lesson beside the call, and can answer. The teacher sees it.
    await gaps(l).first().waitFor({ timeout: 30000 }); await gaps(l).first().fill('went'); await ks(p).getByText('Mia Chan').first().waitFor();
    await p.locator('.copy-row', { hasText: 'Mia' }).waitFor({ timeout: 20000 });
    await shot(p, '3-lesson-on-teacher'); await shot(l, '4-lesson-on-learner'); await axe(l, 'Teach in a call: the lesson beside the call', out);
    need(!(await frame(l).locator('body').innerText()).includes('TEACHER NOTE'), 'A learner can see the teacher’s notes');
    need(await l.evaluate(() => sessionStorage.mockuid) !== 'teacher1' && (await l.evaluate(() => JSON.parse(localStorage.mockfs)['users/' + sessionStorage.mockuid].learnerId)) === d.mia, 'The learner is signed in as somebody else');
    // Made small and large again, it is the same page with the same answer.
    await ks(l).getByRole('button', { name: 'Shrink to the corner' }).click(); await ks(l).getByRole('button', { name: /^Open the call/ }).click(); need(await gaps(l).first().inputValue() === 'went', 'Making the call small opened the lesson again');
    // Something else: flashcards of the teacher's, then a game from the organisation's library.
    await menu(p, 'Teach something else…'); await choose(p, 'My Files', /Travel words/); await frame(l).locator('.task-frame').getByText('Practise the words.').waitFor({ timeout: 30000 }); await l.waitForTimeout(1500); await shot(l, '5-flashcards-learner'); await shot(p, '5-flashcards-teacher');
    await menu(p, 'Teach something else…'); await choose(p, /City School|library/i, /Food words/, 'Warmers');
    await frame(l).locator('.task-frame').getByText(/Play the game/).waitFor({ timeout: 30000 }); await shot(l, '5-minigame-learner'); await shot(p, '5-minigame-teacher');
    need(await l.locator('iframe').count() === 1, 'Two things are on at once');
    await menu(p, 'Stop teaching'); await p.getByRole('dialog').getByRole('button', { name: 'Stop teaching' }).click();
    await l.locator('iframe').waitFor({ state: 'detached', timeout: 20000 }); await ks(l).getByText('Your teacher has finished. You’re back in the call.').waitFor(); await teachLive(p).waitFor();
    await unbroken(p, 'The teacher'); await unbroken(l, 'Mia'); need((await inRoom(p)).split(',').length === 2, 'Somebody left the room');
    const fs = await read(p), on = fs['callLessons/chat-one']; need(on.on === null && !fs['sharedDocs/weekend'].memberIds.length, 'Something is still on, or the file was shared');
    return s;
  },

  'Teach in a call: a colleague is a learner until the organiser makes them a teacher, and again after': async (b) => {
    const s = await session(b), { p } = s; await seed(s, { kind: 'group' });
    await p.goto(BASE + '/'); await join(p);
    const ben = await tab(s, BASE, 'ben'); await join(ben);
    need(!(await teachLive(ben).count()), 'A colleague can start teaching');
    await ben.evaluate(async () => (await import('/src/lib/callEngine.ts')).raiseHand(true)); await ks(ben).getByRole('button', { name: 'Lower your hand' }).waitFor();
    await teachLive(p).click(); await choose(p, 'My Files', /Weekend stories/);
    await gaps(ben).first().waitFor({ timeout: 30000 }); await gaps(ben).first().fill('went'); await p.locator('.copy-row', { hasText: 'Ben' }).waitFor({ timeout: 20000 });
    // His hand was up as it started: it is up in the lesson now, and the call has no second one.
    const up = frame(ben).getByRole('button', { name: /Hand up/ }); await up.waitFor(); await ben.waitForTimeout(500); need(await up.getAttribute('aria-pressed') === 'true', 'His hand went down when the lesson came on'); need(!(await ks(ben).getByRole('button', { name: /your hand$/ }).count()) && !(await ks(ben).getByLabel('Hand raised').count()), 'There are two hands');
    need(!/\/class\//.test(ben.url()), 'The colleague has the teacher’s screen');
    const refused = await ben.evaluate(async () => { const { setCallTeacher } = await import('/src/lib/callLesson.ts'); return setCallTeacher({ url: '', title: '', kind: 'video', chatId: 'one' }, 'ben', true).then(() => '', (e) => e.message); }); need(/Only the call’s organiser/.test(refused), 'A colleague made themselves a teacher: ' + refused);
    // The organiser makes him a teacher, from the list of people.
    await ks(p).getByRole('button', { name: 'Whole screen' }).click(); await ks(p).getByRole('button', { name: 'People', exact: true }).click(); const list = ks(p).getByLabel('People in the call'), row = list.locator('li', { hasText: 'Ben Kaya' });
    await list.locator('li', { hasText: '(you)' }).getByText('Organiser').waitFor(); await row.getByText('Learner', { exact: true }).waitFor(); await shot(p, '7-people-make-a-teacher'); await axe(p, 'Teach in a call: who teaches', out);
    await row.getByRole('button', { name: 'Make a teacher: Ben Kaya' }).click(); await row.getByText('Teacher', { exact: true }).waitFor();
    await ben.getByText('You’re a teacher in this call now. You can choose what to teach.').waitFor(); await ben.waitForURL('**/class/*/lesson/**'); await ben.locator('.live-panel').waitFor({ timeout: 30000 }); need(!(await ben.locator('iframe').count()), 'He still has the learner’s page');
    need(!(await ks(ben).getByRole('button', { name: /Make a/ }).count()), 'A made teacher can choose who teaches');
    // He puts something else on, and the organiser goes there too.
    const first = p.url(); await menu(ben, 'Teach something else…'); await choose(ben, /City School|library/i, /Food words/, 'Warmers');
    await p.waitForFunction((u) => location.href.split('?')[0] !== u.split('?')[0] && /\/class\//.test(location.href), first); await p.locator('.live-panel').waitFor({ timeout: 30000 });
    // Somebody who joins late is a learner and sees what is on.
    const ece = await tab(s, BASE, 'ece'); await join(ece); await frame(ece).locator('.task-frame').getByText(/Play the game/).waitFor({ timeout: 30000 }); need(!(await teachLive(ece).count()), 'Somebody who came late can teach');
    // A learner again: what he put on ends, after a question.
    await ks(p).getByRole('button', { name: 'People', exact: true }).click(); await row.getByRole('button', { name: 'Make a learner: Ben Kaya' }).click(); const q = p.getByRole('dialog', { name: /Make Ben a learner/ }).or(p.getByRole('alertdialog')).or(p.getByRole('dialog').last()); await q.getByText(/stops for everyone/).waitFor(); await p.getByRole('button', { name: 'Make a learner', exact: true }).last().click();
    await ben.getByText('You’re a learner in this call now.').waitFor(); await ben.waitForFunction(() => !/\/class\//.test(location.pathname)); await ece.locator('iframe').waitFor({ state: 'detached', timeout: 20000 });
    await teachLive(p).waitFor(); need(!(await teachLive(ben).count()), 'He can still teach');
    await ks(ece).getByRole('button', { name: 'Raise your hand' }).waitFor(); // the call's own is back
    for (const [x, n] of [[p, 'Arda'], [ben, 'Ben'], [ece, 'Ece']]) await unbroken(x, n);
    return s;
  },

  'Teach in a call: a visitor with the link takes part on a phone, and a phone can’t start': async (b) => {
    const s = await session(b), { p } = s; await seed(s, { kind: 'group' });
    await p.goto(BASE + '/'); await join(p); await teachLive(p).click(); await choose(p, 'My Files', /Weekend stories/);
    await p.evaluate(() => localStorage.removeItem('mockuid'));
    const v = await tab(s, BASE, '', { phone: true }); await v.goto(`${BASE}/call/clubcode42`); await v.getByLabel('Your name').fill('Sam Carter'); await v.getByRole('button', { name: 'Join', exact: true }).click();
    await gaps(v).first().waitFor({ timeout: 30000 }); await gaps(v).first().fill('went'); await p.locator('.copy-row', { hasText: 'Sam' }).waitFor({ timeout: 20000 }); await axe(v, 'Teach in a call: a visitor on a phone', out);
    need(!(await teachLive(v).count()) && !(await v.evaluate(() => sessionStorage.mockuid)), 'The visitor is signed in, or can teach');
    // On a phone’s own browser nothing is wider than the screen, in the call or in the lesson inside it, and the call reaches both edges.
    const kept = await p.evaluate(() => ({ ...localStorage })), own = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await own.addInitScript((l) => { if (sessionStorage.copied) return; sessionStorage.copied = '1'; for (const k in l) localStorage.setItem(k, l[k]); localStorage.removeItem('mockuid'); }, kept);
    const q = await own.newPage(); await q.goto(`${BASE}/call/clubcode42`); await q.getByLabel('Your name').fill('Ana Silva'); await q.getByRole('button', { name: 'Join', exact: true }).click(); await gaps(q).first().waitFor({ timeout: 30000 }); await gaps(q).first().fill('went');
    for (const width of [360, 430, 390]) {
      await q.setViewportSize({ width, height: 844 }); await q.waitForTimeout(400);
      const over = (sel) => { const w = document.documentElement.clientWidth, past = [...document.querySelectorAll(sel)].filter((x) => { const r = x.getBoundingClientRect(); return r.width && (r.right > w + 0.5 || r.left < -0.5); }); return [innerWidth, w, document.documentElement.scrollWidth, past.slice(0, 3).map((x) => x.className).join(' | ')]; };
      const outer = await q.evaluate(over, '.ks, .ks-head, .ks-lesson, .ks-ctrl, .ks-b'), inner = await q.frame({ name: 'call-lesson' }).evaluate(over, '.task-frame, .task-frame *:not(.sr-only), header, button'), whole = await ks(q).boundingBox();
      for (const [where, [inn, w, sw, past]] of [['call', outer], ['lesson', inner]]) need(inn === width && w === width && sw <= width && !past, `At ${width}, the ${where} is wider than the phone: ${[inn, w, sw, past]}`);
      need(whole.x === 0 && whole.width === width, `At ${width}, the call doesn’t fill the phone: ${JSON.stringify(whole)}`);
    }
    await shot(q, '6-learner-phone'); await own.close();
    need(!(await v.locator('.ks').getByText('Guest', { exact: true }).count()), 'The visitor is called a guest, and a learner in the list'); const box = await v.locator('.ks-lesson').boundingBox(); need(box.height > 400 && box.width > 360, 'The lesson is too small on a phone: ' + JSON.stringify(box));
    await ks(p).getByRole('button', { name: 'Whole screen' }).click(); await ks(p).getByRole('button', { name: 'People', exact: true }).click(); await ks(p).getByText('Only people signed in with a teacher account can be made a teacher.').waitFor(); need(!(await ks(p).getByRole('button', { name: /^Make a teacher: Sam/ }).count()), 'A visitor can be made a teacher');
    // Nothing starts on a phone: it says what it takes.
    const ben = await tab(s, BASE, 'ben', { phone: true }); await join(ben);
    await ks(p).locator('.ks-people li', { hasText: 'Ben Kaya' }).getByRole('button', { name: 'Make a teacher: Ben Kaya' }).click(); await ben.waitForURL('**/class/*/lesson/**');
    await ben.getByRole('button', { name: /^Open the call/ }).click(); await ks(ben).getByRole('button', { name: /^More/ }).click(); await shot(ben, '9-phone-more'); await ben.getByText('Teach something else').click(); await ben.getByText('You need a computer or a tablet to teach live.').waitFor(); need(!(await picker(ben).count()), 'The choosing window opened on a phone');
    await unbroken(p, 'Arda');
    // The organiser leaves. A teacher they made carries on. With nobody left to teach, the call is a plain call, and the lesson is back when a teacher is.
    await v.evaluate(() => localStorage.setItem('ll.callAway', '3000')); await ks(p).getByRole('button', { name: 'Leave the call' }).click(); await v.waitForTimeout(6000); need(await v.locator('iframe').count(), 'The lesson stopped though a teacher is still in the call');
    await ben.keyboard.press('Escape'); await ben.goto('about:blank'); await v.evaluate((r) => { const m = JSON.parse(localStorage.mockcalls); for (const k of Object.keys(m[r])) if (m[r][k].name === 'Ben Kaya') delete m[r][k]; localStorage.mockcalls = JSON.stringify(m); window.dispatchEvent(new StorageEvent('storage', { key: 'mockcalls', newValue: localStorage.mockcalls })); }, ROOM);
    await v.getByText('Nobody is teaching now, so you’re back in the call.').waitFor({ timeout: 20000 }); need(!(await v.locator('iframe').count()), 'The lesson is still there with nobody to teach it');
    await p.goto(BASE + '/'); await join(p); await gaps(v).first().waitFor({ timeout: 30000 }); await v.waitForTimeout(500); need(await gaps(v).first().inputValue() === 'went', 'The visitor’s answer was lost');
    return s;
  },

  'Teach in a call: in a class’s own room the answers are the class’s, and the call goes on after the lesson': async (b) => {
    const s = await session(b), { p } = s, d = await lesson(s, BASE); await seed(s);
    const room = { url: 'mock:/class', title: 'A1 Evening', kind: 'video', sub: 'Class video room', classId: d.classId };
    const go = async (q) => { await q.locator('.shell').first().waitFor({ timeout: 60000 }); await q.waitForTimeout(500); await q.waitForFunction(() => !!window.__openCall); await q.evaluate((c) => window.__openCall(c), room); await ks(q).waitFor(); };
    await p.goto(BASE + '/'); await go(p);
    const l = await learner(s, BASE, 'Mia', false); await l.goto(BASE + '/'); await go(l); need(!(await teachLive(l).count()), 'A learner can start');
    await teachLive(p).click(); await picker(p).getByRole('radio', { name: /Making plans/ }).waitFor(); await shot(p, '8-class-call-choosing');
    await choose(p, 'My Files', /Weekend stories/); need(p.url().includes(d.classId), 'It was taught outside the class');
    await l.waitForURL('**/learn/**', { timeout: 20000 }); await l.locator('.task-frame .gap-input').first().waitFor({ timeout: 30000 }); await l.locator('.task-frame .gap-input').first().fill('went');
    await p.locator('.rm-host .rm-pane').waitFor(); await l.waitForFunction((C) => Object.entries(JSON.parse(localStorage.mockfs)).some(([k, v]) => k.startsWith(C + '/answers/') && JSON.stringify(v).includes('went')), 'classes/' + d.classId, { timeout: 20000 });
    // Another thing, from the bar of the call in the lesson.
    await p.locator('.rm-pane').getByRole('button', { name: 'Teaching live' }).click(); await p.getByRole('menuitem', { name: 'Teach something else…' }).click(); const was = l.url(); await choose(p, 'My Files', /Plans for the summer/, 'B1 course');
    await l.waitForFunction((u) => location.href !== u && location.pathname.startsWith('/learn/'), was, { timeout: 20000 }); await l.locator('.task-frame').getByText('Complete the sentence.').waitFor({ timeout: 30000 });
    await p.locator('.rm-pane').getByRole('button', { name: 'Teaching live' }).click(); await p.getByRole('menuitem', { name: 'Stop teaching' }).click(); await p.getByRole('button', { name: 'End the lesson', exact: true }).last().click();
    await p.waitForTimeout(1500); need((await p.evaluate(() => Object.keys(JSON.parse(localStorage.mockcalls)['mock:/class'] ?? {}).length)) >= 2, 'The call ended with the lesson');
    await unbroken(p, 'The teacher'); await unbroken(l, 'Mia');
    return s;
  },
});
