// A teacher joins someone else's class as a learner, opens it in their own tab, answers, and comes back.
import assert from 'node:assert/strict';

/** Two classes taught by other people, with Arda (the teacher who is signed in) among their learners. */
export const seedLearning = (p) => p.evaluate(async () => {
  const { importLesson } = await import('/src/lib/textformat.ts'), { createLessonFromImport } = await import('/src/lib/transfer.ts');
  const DAY = 864e5, at = (days, h) => { const d = new Date(Date.now() + days * DAY); d.setHours(h, 0, 0, 0); return d.getTime(); };
  const put = (more, users = {}) => { localStorage.mockfs = JSON.stringify({ ...JSON.parse(localStorage.mockfs), ...more }); localStorage.mockauth = JSON.stringify({ ...JSON.parse(localStorage.mockauth), ...users }); };
  const made = {};
  for (const c of [
    { id: 'turkish', name: 'Turkish for beginners', level: 'A1', themeColor: 'teal', classCode: 'KTR-482', teacherId: 'elif', teacherName: 'Elif Demir', pin: '7214', lesson: 'At the market', other: 'Numbers and prices' },
    { id: 'stories', name: 'Teaching with stories', level: '', themeColor: 'plum', classCode: 'TWS-365', teacherId: 'daniel', teacherName: 'Daniel Reed', pin: '5531', lesson: 'Why stories work', other: 'A story in ten minutes' },
  ]) {
    const { pin, lesson, other, ...cls } = c, docs = { [`users/${c.teacherId}`]: { role: 'teacher', displayName: c.teacherName }, [`classes/${c.id}`]: { ...cls, status: 'active', learnerCount: 3, cover: null, createdAt: { __ts: Date.now() - 9 * DAY } } }, users = {}, roster = [];
    for (const [n, name] of ['Arda', 'Lea Martin', 'Tomas Novak'].entries()) {
      const id = `${c.id}l${n}`, uid = `${c.id}u${n}`;
      roster.push({ id, name });
      Object.assign(docs, { [`classes/${c.id}/learners/${id}`]: { displayName: name, authUid: uid }, [`classes/${c.id}/secrets/${id}`]: { pin }, [`classes/${c.id}/members/${uid}`]: { learnerId: id, displayName: name }, [`users/${uid}`]: { role: 'learner', classId: c.id, learnerId: id, displayName: name, avatar: ['fish', 'cat', 'bear'][n] } });
      users[uid] = { uid, email: `l_${id}@learners.lesson-lit.firebaseapp.com`, displayName: name, password: `${c.classCode}#${n ? '0000' : pin}` };
    }
    docs[`classCodes/${c.classCode}`] = { classId: c.id, className: c.name, teacherId: c.teacherId, roster };
    docs[`classes/${c.id}/topics/u1`] = { name: 'Unit 1 · Out and about', order: 1, hidden: false, locked: false };
    put(docs, users);
    const l = importLesson(`# ${lesson}\n\n## Task 1: Prices\nTomatoes are {{cheap}} today. The {{bread}} is fresh.\n`), id = await createLessonFromImport(c.id, 'u1', lesson, l.tasks);
    const m = importLesson(`# ${other}\n\n## Task 1: Numbers\nTen and ten is {{twenty}}.\n`), id2 = await createLessonFromImport(c.id, null, other, m.tasks);
    const fs = JSON.parse(localStorage.mockfs);
    for (const i of [id, id2]) Object.assign(fs[`classes/${c.id}/items/${i}`], { hidden: false, locked: false });
    if (c.id === 'turkish') fs['sessions/tr1'] = { owner: 'elif', ownerName: 'Elif Demir', kind: 'class', classId: c.id, title: c.name, itemId: id, start: at(1, 18), mins: 60, online: false, place: 'Room 4', notes: 'Elif’s own note', weeks: 1 };
    else for (const i of [id, id2]) fs[`classes/${c.id}/items/${i}`].due = at(3, 23);
    localStorage.mockfs = JSON.stringify(fs);
    made[c.id] = { lesson: id, other: id2, uid: `${c.id}u0`, learner: `${c.id}l0` };
  }
  return made;
});
const PIN = { turkish: ['KTR482', '7214'], stories: ['TWS365', '5531'] };
const win = (p) => p.locator('.wn.jw');
/** The window, its picture, its heading and its button: where they are. */
const measure = (p) => p.evaluate(() => Object.fromEntries([['window', '.wn.jw'], ['picture', '.jw-art'], ['heading', '.jw .win-titles'], ['button', '.jw-go'], ['close', '.jw .win-x']].map(([k, sel]) => { const r = document.querySelector(sel).getBoundingClientRect(); return [k, [r.x, r.y, r.width, r.height].map(Math.round).join(' ')]; })));
const still = (p) => p.evaluate(() => Promise.allSettled(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished)));
export const openJoin = async (p) => { await p.getByRole('button', { name: 'Join a class', exact: true }).click(); await win(p).waitFor(); await still(p); };
export const typeCode = async (p, code) => { await win(p).getByLabel('Class code').fill(code); };
export const typePin = async (p, pin) => { await win(p).getByLabel('PIN digit 1').click(); await p.keyboard.type(pin); await p.keyboard.press('Enter'); };
export const join = async (p, id) => { await openJoin(p); await typeCode(p, PIN[id][0]); await typePin(p, PIN[id][1]); await win(p).getByRole('heading', { name: 'You’re in' }).waitFor(); };
const bar = (p) => p.locator('.learning-bar');
const card = (p, name) => p.locator('.ch-card').filter({ hasText: name });
const whose = (p) => p.evaluate(() => sessionStorage.getItem('mockuid'));

export const learningClassJourneys = ({ session, BASE, axe, FOUND }) => {
  const fresh = async (b, phone) => {
    const s = await session(b), made = await seedLearning(s.p);
    if (phone) {
      const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, storageState: await s.ctx.storageState() }), p = await ctx.newPage();
      p.on('pageerror', (e) => s.errors.push('Crash: ' + e.message));
      await p.goto(`${BASE}/dev.html?as=teacher`); await p.waitForFunction(() => window.__mockDone);
      await s.ctx.close(); Object.assign(s, { ctx, p });
    }
    await s.p.goto(`${BASE}/classes`); await s.p.locator('.ch-card').first().waitFor();
    return { s, p: s.p, made };
  };
  const whole = (phone) => async (b) => {
    const { s, p, made } = await fresh(b, phone);
    assert.equal(await p.getByRole('heading', { name: 'Teaching', exact: true }).count(), 0, 'headings only once there is a class to learn in');
    await openJoin(p); await axe(p, `Join a class, the code${phone ? ', phone' : ''}`, FOUND);
    await typeCode(p, 'KTR482'); await win(p).getByRole('heading', { name: 'Who’s joining?' }).waitFor();
    assert.equal(await win(p).getByLabel('Your name in this class').inputValue(), 'Arda');
    assert.equal(await win(p).getByText('Turkish').count(), 0, 'no class name before the PIN');
    await axe(p, `Join a class, the PIN${phone ? ', phone' : ''}`, FOUND);
    // The wrong PIN, then the right one.
    await typePin(p, '0001'); await win(p).getByRole('alert').filter({ hasText: 'We couldn’t sign you in.' }).waitFor(); assert.equal(await win(p).getByText('Turkish').count(), 0);
    await typePin(p, '7214'); await win(p).getByText('Elif Demir teaches this class.').waitFor(); await axe(p, `Join a class, in${phone ? ', phone' : ''}`, FOUND);
    await win(p).getByRole('button', { name: 'Close' }).click();
    await card(p, 'Turkish for beginners').getByText('You’re a learner').waitFor(); await card(p, 'Turkish for beginners').getByText('Elif Demir teaches you').waitFor(); await card(p, 'Turkish for beginners').getByText('Tomorrow, 18:00').waitFor();
    for (const h of ['Teaching', 'Learning']) await p.getByRole('heading', { name: h, exact: true }).waitFor();
    assert.equal(await card(p, 'Turkish for beginners').getByRole('link').count(), 1, 'nothing a teacher does');
    // Kept: the PIN isn't, anywhere.
    await p.reload(); await card(p, 'Turkish for beginners').waitFor();
    assert.ok(!(await p.evaluate(() => JSON.stringify([JSON.parse(localStorage.mockfs)['users/teacher1/learning/turkish'], { ...sessionStorage }]))).includes('7214'));
    await axe(p, `Classes with Learning${phone ? ', phone' : ''}`, FOUND);

    // In the class, as its learner.
    await p.evaluate(() => sessionStorage.setItem('draft:mine', 'a teacher’s draft'));
    await card(p, 'Turkish for beginners').getByRole('link').click();
    await bar(p).waitFor(); await p.getByText('Hello, Arda').waitFor(); assert.equal(await whose(p), made.turkish.uid);
    await bar(p).getByText(phone ? 'You’re a learner here.' : 'Elif Demir teaches this class.').waitFor();
    assert.equal(await p.evaluate(() => sessionStorage.getItem('draft:mine')), null, 'nothing of the teacher’s is in the class');
    await axe(p, `A class as a learner${phone ? ', phone' : ''}`, FOUND);
    await p.reload(); await p.getByText('Hello, Arda').waitFor(); await bar(p).waitFor();
    for (const to of ['/people', '/discuss']) { await p.goto(BASE + to); await bar(p).waitFor(); }
    await p.goto(`${BASE}/learn/${made.turkish.lesson}`); await bar(p).waitFor();
    const gap = p.locator('.task-body .gap-input').first(); await gap.waitFor(); await gap.fill('cheap'); await gap.blur();
    await p.goto(`${BASE}/notebook`); await bar(p).waitFor();
    // The browser's Back from the notebook, then the strip back to their own classes.
    await p.goBack(); await bar(p).waitFor(); await p.locator('.task-body .gap-input').first().waitFor();
    await bar(p).getByRole('button', { name: 'Back to my classes' }).click();
    await p.waitForURL('**/classes'); await card(p, 'Demo class').waitFor(); assert.equal(await whose(p), 'teacher1'); assert.equal(await bar(p).count(), 0);
    assert.equal(await p.evaluate(() => sessionStorage.getItem('draft:mine')), 'a teacher’s draft', 'the teacher’s own things are back');
    assert.equal(await p.evaluate(() => localStorage.getItem('mockLeak') ?? ''), '');
    // The class's teacher has the answer, from an ordinary learner.
    const answer = await p.evaluate((u) => Object.entries(JSON.parse(localStorage.mockfs)).find(([k, v]) => k.startsWith('classes/turkish/answers/') && v.learnerUid === u)?.[1], made.turkish.uid);
    assert.ok(answer && JSON.stringify(answer.responses).includes('cheap'), 'the answer is with the class');
    assert.ok(!JSON.stringify(Object.entries(await p.evaluate(() => JSON.parse(localStorage.mockfs))).filter(([k]) => k.startsWith('classes/turkish'))).includes('teacher1'), 'the class never says whose account it is');
    // Back again goes into the class again, as its learner. Forward comes out.
    await p.goBack(); await bar(p).waitFor(); assert.equal(await whose(p), made.turkish.uid); await p.goto(`${BASE}/classes`); await card(p, 'Demo class').waitFor(); assert.equal(await whose(p), 'teacher1');

    // Off the page: asked first, and only the link goes.
    if (phone) await card(p, 'Turkish for beginners').getByRole('button', { name: 'More for Turkish for beginners' }).tap(); else await card(p, 'Turkish for beginners').click({ button: 'right' });
    await p.getByRole('menuitem', { name: 'Take off my page' }).click();
    const sure = p.getByRole('dialog').or(p.getByRole('alertdialog')).filter({ hasText: 'Take Turkish for beginners off your page?' }); await sure.getByText('Your work stays with Elif Demir.', { exact: false }).waitFor(); await sure.getByRole('button', { name: 'Take off my page' }).click();
    await card(p, 'Turkish for beginners').waitFor({ state: 'detached' }); await p.getByRole('heading', { name: 'Learning', exact: true }).waitFor({ state: 'detached' });
    const left = await p.evaluate(() => JSON.parse(localStorage.mockfs)); assert.ok(left['classes/turkish/learners/turkishl0'] && Object.keys(left).some((k) => k.startsWith('classes/turkish/answers/')) && !left['users/teacher1/learning/turkish']);
    return s;
  };
  return {
    'A teacher joins a class as a learner: the code, the PIN, an answer, back to their classes, and off the page': whole(false),
    'A teacher joins a class as a learner, on a phone': whole(true),

    'Join a class: the window, its picture and its button never move, at any step or with any error, on a computer and a phone': async (b) => {
      for (const phone of [false, true]) {
        const { s, p } = await fresh(b, phone); await openJoin(p);
        // The longest names there can be.
        await p.evaluate(() => { const fs = JSON.parse(localStorage.mockfs); fs['classes/turkish'].name = 'Turkish for complete beginners who would like to speak on their first day in the city'; fs['classes/turkish'].teacherName = 'Elif Gülsüm Demir-Karahasanoğlu, with her colleagues from the evening school'; localStorage.mockfs = JSON.stringify(fs); });
        const first = await measure(p), same = async (when) => { await still(p); assert.deepEqual(await measure(p), first, `${phone ? 'phone' : 'computer'}: ${when}`); assert.equal(await p.evaluate(() => { const e = document.querySelector('.jw-step'), b = document.querySelector('.wn.jw > .wn-body'), a = document.querySelector('.jw-error'); return [e, b, a].every((x) => x.scrollHeight <= x.clientHeight + 1); }), true, `${phone ? 'phone' : 'computer'}: everything fits, ${when}`); };
        await win(p).getByRole('button', { name: 'Next' }).click(); await same('no code');
        await typeCode(p, 'KT'); await win(p).getByRole('button', { name: 'Next' }).click(); await same('half a code');
        await typeCode(p, '123456'); await win(p).getByRole('alert').filter({ hasText: 'That’s the code of a lesson or a quiz.' }).waitFor(); await same('a lesson’s code');
        const own = await p.evaluate((id) => JSON.parse(localStorage.mockfs)[`classes/${id}`].classCode, s.demo.classId);
        await typeCode(p, own.replace('-', '')); await win(p).getByRole('alert').filter({ hasText: 'You teach this class.' }).waitFor(); await same('a class they teach');
        await typeCode(p, 'KTR482'); await win(p).getByLabel('PIN digit 1').waitFor(); await same('the name and PIN');
        await win(p).getByRole('button', { name: 'Join', exact: true }).click(); await win(p).getByText('Type the 4 numbers of your PIN.').waitFor(); await same('no PIN');
        await typePin(p, '0001'); await win(p).getByText('We couldn’t sign you in.', { exact: false }).waitFor(); await same('a wrong PIN');
        if (phone) {
          // The keyboard takes half the screen: the PIN and the button are both in what is left.
          await p.evaluate(() => { Object.defineProperty(visualViewport, 'height', { value: 480, configurable: true }); visualViewport.dispatchEvent(new Event('resize')); }); await p.waitForTimeout(400);
          const at = await p.evaluate(() => ['.jn-pin', '.jw-go'].map((x) => { const r = document.querySelector(x).getBoundingClientRect(); return r.top >= 0 && r.bottom <= 480; })); assert.deepEqual(at, [true, true], 'the PIN and Join above the keyboard');
          await p.evaluate(() => { delete visualViewport.height; visualViewport.dispatchEvent(new Event('resize')); }); await p.waitForTimeout(400); await p.evaluate(() => document.querySelector('.wn.jw').scrollTo(0, 0));
        }
        await win(p).getByRole('button', { name: 'I use a password' }).click(); await same('a password'); await win(p).getByRole('button', { name: 'Join', exact: true }).click(); await win(p).getByText('Type your password.', { exact: false }).waitFor(); await same('no password');
        await win(p).getByRole('button', { name: 'Use my PIN' }).click(); await win(p).getByLabel('Your name in this class').fill(''); await win(p).getByRole('button', { name: 'Join', exact: true }).click(); await win(p).getByText('Type your name.').waitFor(); await same('no name');
        await win(p).getByLabel('Your name in this class').fill('Arda');
        await p.evaluate(() => sessionStorage.setItem('mockfs-lag', '700')); await typePin(p, '7214'); await win(p).getByRole('button', { name: 'Joining…' }).waitFor(); await same('joining'); await p.evaluate(() => sessionStorage.removeItem('mockfs-lag'));
        await win(p).getByRole('heading', { name: 'You’re in' }).waitFor({ timeout: 60000 }); await same('in');
        // Every other thing that can be said under the boxes has room too, also on the narrowest phone.
        await p.setViewportSize({ width: phone ? 320 : 1300, height: 900 });
        const long = await p.evaluate(async () => { const m = await import('/src/pages/JoinParts.tsx'), e = document.querySelector('.jw-error'), out = []; for (const code of ['auth/invalid-credential', 'auth/too-many-requests', 'functions/resource-exhausted', 'auth/network-request-failed', 'functions/not-found', 'other']) for (const pass of [true, false]) { e.textContent = m.joinProblem(code, pass); if (e.scrollHeight > e.clientHeight) out.push(e.textContent); } return out; });
        assert.deepEqual(long, []);
        if (!phone) await s.ctx.close(); else return s;
      }
    },

    'Two classes to learn in, each in a tab of its own, beside the teacher’s': async (b) => {
      const { s, p, made } = await fresh(b);
      await join(p, 'turkish'); await win(p).getByRole('button', { name: 'Close' }).click(); await join(p, 'stories'); await win(p).getByRole('button', { name: 'Close' }).click();
      await card(p, 'Teaching with stories').getByText('2 lessons to do').waitFor();
      const tab = async (name) => { const [t] = await Promise.all([s.ctx.waitForEvent('page'), card(p, name).getByRole('link').click({ modifiers: ['ControlOrMeta'] })]); await t.evaluate(() => sessionStorage.getItem('mockuid')); return t; };
      // A new tab here has no sign-in of its own until the stand-in gives it one: the teacher's is kept for the whole browser on the real site.
      await p.evaluate(() => localStorage.setItem('mockuid', 'teacher1'));
      const one = await tab('Turkish for beginners'), two = await tab('Teaching with stories');
      await one.getByText('Hello, Arda').waitFor(); await two.getByText('Hello, Arda').waitFor();
      assert.deepEqual([await whose(one), await whose(two), await whose(p)], [made.turkish.uid, made.stories.uid, 'teacher1']);
      await one.reload(); await one.getByText('Turkish for beginners').first().waitFor(); await two.reload(); await two.getByText('Teaching with stories').first().waitFor(); assert.deepEqual([await whose(one), await whose(two)], [made.turkish.uid, made.stories.uid]);
      await bar(one).getByRole('button', { name: 'Back to my classes' }).click(); await one.waitForURL('**/classes'); assert.equal(await whose(two), made.stories.uid);
      await p.reload(); await card(p, 'Demo class').waitFor(); assert.equal(await whose(p), 'teacher1');
      // Their menu in the class leads back; it never signs anyone out, and the PIN isn't changed from here.
      await two.getByRole('button', { name: 'Account' }).click(); assert.equal(await two.getByRole('menuitem', { name: /Sign out|Change my PIN|App and notifications/ }).count(), 0); await two.getByRole('menuitem', { name: 'Back to my classes' }).click(); await two.waitForURL('**/classes');

      // The calendar shows the lesson, marked; a click opens the class as its learner.
      await p.goto(`${BASE}/timetable`); await p.getByRole('radio', { name: 'Schedule' }).click(); const ev = p.locator('.ttb-srow').filter({ hasText: 'At the market' }); await ev.getByText('Learning', { exact: false }).waitFor();
      assert.equal(await p.getByText('Elif’s own note').count(), 0); await ev.click({ button: 'right' }); assert.deepEqual(await p.getByRole('menuitem').allInnerTexts(), ['Open the class']); await p.keyboard.press('Escape');
      await ev.click(); await bar(p).waitFor(); await p.getByText('Hello, Arda').waitFor(); await bar(p).getByRole('button').click(); await p.waitForURL('**/classes');
      // Home shows a class with work due soon, on the same card, and nothing while neither has anything soon.
      const home = p.locator('.hm-learning'), due = (id, days) => p.evaluate(([id, days]) => { const fs = JSON.parse(localStorage.mockfs); for (const k of Object.keys(fs)) if (k.startsWith(`classes/${id}/items/`) && fs[k].due) fs[k].due = Date.now() + days * 864e5; localStorage.mockfs = JSON.stringify(fs); }, [id, days]);
      await p.goto(`${BASE}/`); await p.locator('.hm-cards').first().waitFor(); await p.waitForTimeout(3000); assert.equal(await home.count(), 0, 'nothing due soon: nothing on Home');
      await due('stories', 1); await p.reload(); await home.locator('.ch-card').waitFor(); assert.equal(await home.locator('.ch-card').count(), 1); await home.getByText('You’re a learner').waitFor(); await home.getByText('2 lessons to do').waitFor(); await axe(p, 'Home with a Learning class', FOUND);
      await home.getByRole('link', { name: 'Teaching with stories' }).click(); await bar(p).waitFor(); assert.equal(await whose(p), made.stories.uid); await bar(p).getByRole('button').click(); await p.waitForURL('**/classes');
      // Search finds it under Classes, marked.
      await card(p, 'Teaching with stories').waitFor(); await p.keyboard.press('Control+k'); await p.getByRole('combobox').last().fill('Turkish'); const hit = p.getByRole('option').filter({ hasText: 'Turkish for beginners' }).filter({ hasText: 'Learning' }); await hit.first().waitFor(); await hit.first().click(); await bar(p).waitFor();
      return s;
    },

    'A new PIN, a class they were taken out of, a join link, and a server that can’t make a pass': async (b) => {
      const { s, p } = await fresh(b);
      // The link their teacher sent, while signed in here.
      await p.goto(`${BASE}/join?code=KTR-482`); await win(p).getByRole('heading', { name: 'Who’s joining?' }).waitFor(); await typePin(p, '7214'); await win(p).getByRole('button', { name: 'Open the class' }).click(); await bar(p).waitFor();
      await bar(p).getByRole('button').click(); await p.waitForURL('**/classes');
      await p.goto(`${BASE}/classes?join=KTR-482`); await win(p).waitFor(); await win(p).getByRole('button', { name: 'Close' }).click(); assert.ok(!p.url().includes('join='));
      // Their teacher gives them a new PIN.
      const newPin = (pin) => p.evaluate((pin) => { const a = JSON.parse(localStorage.mockauth); a.turkishu0.password = `KTR-482#${pin}`; localStorage.mockauth = JSON.stringify(a); }, pin);
      await newPin('8080'); await p.reload(); await card(p, 'Turkish for beginners').getByText('Your PIN has changed').waitFor(); await card(p, 'Turkish for beginners').getByRole('link').click();
      await p.getByText('Ask Elif Demir for your new PIN', { exact: false }).waitFor(); await axe(p, 'A class with a new PIN', FOUND); const pin = async (v) => { await p.getByLabel('PIN digit 1').click(); await p.keyboard.type(v); await p.keyboard.press('Enter'); };
      await pin('7214'); await p.getByRole('alert').filter({ hasText: 'That PIN isn’t right.' }).waitFor(); await pin('8080'); await bar(p).waitFor(); await p.getByText('Hello, Arda').waitFor();
      await bar(p).getByRole('button').click(); await p.waitForURL('**/classes');
      // The server can't make a pass: the PIN opens the class.
      await p.evaluate(() => localStorage.setItem('mockNoPass', '1')); await p.reload(); await card(p, 'Turkish for beginners').getByRole('link').click(); await p.getByText('Type your PIN to open the class.').waitFor(); await pin('8080'); await p.getByText('Hello, Arda').waitFor(); assert.ok(!(await p.evaluate(() => JSON.stringify({ ...sessionStorage }))).includes('8080'), 'the PIN isn’t kept in the tab'); await p.evaluate(() => localStorage.removeItem('mockNoPass'));
      await bar(p).getByRole('button').click(); await p.waitForURL('**/classes');
      // Nothing answers, then it does.
      await p.evaluate(() => sessionStorage.setItem('mockLearningDown', '1')); await card(p, 'Turkish for beginners').getByRole('link').click(); await p.getByRole('heading', { name: 'We couldn’t open your class' }).waitFor(); await p.evaluate(() => sessionStorage.removeItem('mockLearningDown')); await p.getByRole('button', { name: 'Try again' }).click(); await bar(p).waitFor(); await p.getByText('Hello, Arda').waitFor();
      // Taken out of the class while it is open.
      await p.evaluate(() => { const fs = JSON.parse(localStorage.mockfs); delete fs['classes/turkish/learners/turkishl0']; delete fs['users/turkishu0']; localStorage.mockfs = JSON.stringify(fs); });
      await p.goto(`${BASE}/learning/turkish`); await p.getByRole('heading', { name: 'You’re not in Turkish for beginners any more' }).waitFor(); await p.getByRole('link', { name: 'Back to my classes' }).click(); await card(p, 'Turkish for beginners').getByText('You’re not in this class any more').waitFor();
      // What the server says when it can't sign a pass is written in its log: asked for above.
      s.errors.splice(0, s.errors.length, ...s.errors.filter((e) => !/A pass for a learner could not be made/.test(e)));
      return s;
    },
  };
};
