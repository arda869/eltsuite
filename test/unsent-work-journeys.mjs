// What a learner made and didn't send, and what the teacher gave back: recordings stay on the device until they are sent,
// the end of a lesson says what isn't sent, and both of them land on the work itself. Spread into test/smoke.mjs.
import assert from 'node:assert/strict';
import { lesson, patch, row } from './player-journeys.mjs';

const shot = async (p, name) => { if (process.env.PICTURES) { await p.mouse.move(2, 2); await p.waitForTimeout(700); await p.screenshot({ path: `${process.env.PICTURES}${name}.png` }); } };
const until = async (p, what, f, ms = 20000) => { let last; for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(200)) { try { if (await f()) return; } catch (e) { last = e; } } assert.fail(what + (last ? ': ' + last.message : '')); };
/** Somebody talking into the microphone, as long as it is open: bursts like words, with quiet between them. */
const talking = (ctx) => ctx.addInitScript(() => {
  if (!navigator.mediaDevices) return;
  navigator.mediaDevices.getUserMedia = async () => {
    const c = new AudioContext(), n = c.sampleRate * 4, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0), to = c.createMediaStreamDestination(), s = c.createBufferSource();
    for (let i = 0; i < n; i++) { const t = i / c.sampleRate, x = t % 0.5; d[i] = (Math.random() - 0.5) * 0.002 + (x < 0.3 ? Math.sin(2 * Math.PI * 150 * t) * 0.3 * Math.sin((Math.PI * x) / 0.3) * (1 + 0.4 * Math.sin(2 * Math.PI * 700 * t)) : 0); }
    s.buffer = b; s.loop = true; s.connect(to); s.start(); await c.resume(); return to.stream;
  };
});
const text = (t) => ({ type: 'text', text: t }), para = (...content) => ({ type: 'paragraph', content });
const SAY = { type: 'pronunciation', attrs: { id: 'say1', title: 'Holiday words', level: 'B1', text: 'They live near the station, but they leave early.', pairs: [], sounds: [], questions: [], talk: '', feedback: { kind: 'general', areas: [], guide: null } } };
/** One lesson in the demo class with these tasks. */
const seed = (p, demo, id, title, tasks) => p.evaluate(({ demo, id, title, tasks }) => {
  const fs = JSON.parse(localStorage.mockfs), root = `classes/${demo.classId}/items/${id}`;
  fs[root] = { type: 'lesson', title, order: 800, hidden: false, locked: false, mode: 'online', taskCount: tasks.length, createdAt: Date.now() };
  tasks.forEach((t, n) => { fs[`${root}/tasks/${id}${n}`] = { kind: 'task', title: t.title, instructions: t.asks ?? 'Record the sentence.', order: n, hidden: false, locked: false, content: { type: 'doc', content: t.content } }; fs[`${root}/tasks/${id}${n}/private/key`] = t.key ?? {}; });
  localStorage.mockfs = JSON.stringify(fs);
}, { demo, id, title, tasks });
const get = (p, path) => p.evaluate((k) => JSON.parse(localStorage.mockfs)[k] ?? null, path);
const record = async (p, secs = 2.5) => { await mic(p).click(); await p.getByRole('button', { name: 'Stop', exact: true }).waitFor(); await p.waitForTimeout(secs * 1000); await p.getByRole('button', { name: 'Stop', exact: true }).click(); await p.locator('.sy-rec > button[aria-label="Record"]').waitFor(); };
const mic = (p) => p.locator('.sy-rec > button');
const tries = (p) => p.getByRole('list', { name: 'Your recordings' }).getByRole('listitem');
const many = (p, n) => until(p, `${n} recordings`, async () => (await tries(p).count()) === n);
const as = async (ctx, BASE, uid, from) => { const t = await ctx.newPage(); t.setDefaultTimeout(60000); await t.setViewportSize({ width: 1300, height: 850 }); await t.goto(`${BASE}/trust`); await t.evaluate((u) => sessionStorage.setItem('mockuid', u), uid); if (from) await t.goto(BASE + from); return t; };

export const unsentWorkJourneys = ({ session, axe, BASE, out }) => ({
  'Pronunciation: recordings that aren’t sent are still there after a reload, for that learner only, and go once one is sent': async (b) => {
    const s = await session(b, { as: 'Mia' }), { p, demo } = s; await talking(s.ctx); p.setDefaultTimeout(60000); await p.setViewportSize({ width: 1100, height: 850 });
    await seed(p, demo, 'sayit', 'Six holiday words', [{ title: 'Say it', content: [SAY] }]); const at = `${BASE}/learn/sayit?task=sayit0`, me = await p.evaluate(() => sessionStorage.getItem('mockuid'));
    await p.goto(at); await record(p); await record(p); await many(p, 2); assert.equal(await p.getByText(/haven’t sent/).count(), 0, 'nothing is said about the ones just made');
    await p.reload(); await p.getByText('You have recordings you haven’t sent.').waitFor(); await many(p, 2); await shot(p, 'kept-recordings'); await axe(p, 'Recordings that aren’t sent', out);
    // They are sound, and a new one comes after them.
    assert.ok((await tries(p).allInnerTexts()).every((t) => /[2-9](\.\d)? seconds/.test(t.replace(/\s+/g, ' '))), (await tries(p).allInnerTexts()).join('|'));
    await p.getByRole('button', { name: 'Play: try 2' }).click(); await p.getByRole('button', { name: 'Stop: try 2' }).waitFor();
    // Home, and the page closed while still talking: what was said so far is there too.
    await p.goto(`${BASE}/`); await p.getByRole('heading', { name: /Mia/ }).first().waitFor(); await p.goto(at); await many(p, 2);
    await mic(p).click(); await p.getByText(/Recording 0:04/).waitFor(); await p.reload(); await many(p, 3);
    await mic(p).click(); await p.getByText(/Recording 0:01/).waitFor(); await p.waitForTimeout(600); await p.locator('.topbar').getByRole('link', { name: 'Home' }).first().click(); await p.getByText(/What’s next/i).first().waitFor(); await p.goto(at); await many(p, 4);
    // Deleted after a question.
    await p.getByRole('button', { name: 'Delete try 1' }).click(); await p.locator('.ask').getByRole('button', { name: 'Delete', exact: true }).click(); await many(p, 3); await p.reload(); await many(p, 3);
    // Somebody else on this device sees none of it.
    const other = await p.evaluate(({ c, me }) => Object.entries(JSON.parse(localStorage.mockfs)).find(([k, v]) => k.startsWith(`classes/${c}/learners/`) && k.split('/').length === 4 && v.authUid && v.authUid !== me)[1].authUid, { c: demo.classId, me });
    const o = await as(s.ctx, BASE, other, '/learn/sayit?task=sayit0'); await mic(o).waitFor(); await o.waitForTimeout(1500); assert.equal(await tries(o).count(), 0); await o.close();
    // One is sent: it is the only one, and the rest are gone.
    // A microphone that isn't allowed: how to allow it.
    await p.bringToFront(); await p.evaluate(() => { navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('Permission denied', 'NotAllowedError'); }; }); await mic(p).click(); await p.getByText('The microphone is blocked. Allow it in the address bar, then try again.').waitFor();
    await p.getByRole('button', { name: 'Send try 2' }).click(); await until(p, 'it is sent', async () => (await get(p, `classes/${demo.classId}/answers/sayit0_${me}`))?.responses?.say1?.files?.length === 1);
    await p.waitForTimeout(800); await p.goto(at); await p.locator('.sy-steps').waitFor(); await p.waitForTimeout(1200); assert.equal(await tries(p).count(), 0); assert.equal(await p.getByText(/haven’t sent/).count(), 0);
    return s;
  },
  'Finish: a recording that isn’t sent is said, with the way to send it, and nothing says everything is saved': async (b) => {
    const s = await session(b, { as: 'Mia' }), { p, demo } = s; await talking(s.ctx); p.setDefaultTimeout(60000); await p.setViewportSize({ width: 1100, height: 850 });
    await seed(p, demo, 'sayit', 'Six holiday words', [{ title: 'Say it', content: [SAY] }]); const me = await p.evaluate(() => sessionStorage.getItem('mockuid')), files = async () => (await get(p, `classes/${demo.classId}/answers/sayit0_${me}`))?.responses?.say1?.files?.length ?? 0;
    await p.goto(`${BASE}/learn/sayit?task=sayit0`); await record(p); await p.getByRole('button', { name: 'Send try 1' }).click(); await until(p, 'the first is sent', async () => (await files()) === 1);
    await p.getByRole('button', { name: /^(Listen and record again|Record again)$/ }).first().click(); const more = p.getByRole('button', { name: 'Record again', exact: true }); if (await more.count()) await more.last().click(); await record(p); await many(p, 1);
    await p.locator('.foot-finish').click(); await p.getByRole('heading', { name: 'You have a recording to send, Mia' }).waitFor(); await p.getByText('Recording not sent yet').waitFor(); await p.getByText('You made a recording and didn’t send it. It is still on this device.').waitFor(); await shot(p, 'finish-not-sent'); await axe(p, 'The end, with a recording to send', out);
    await p.locator('.le-next').click(); await many(p, 1); await p.getByText('You have a recording you haven’t sent.').waitFor(); await p.getByRole('button', { name: 'Send try 1' }).click(); await until(p, 'the second is sent', async () => (await files()) === 2);
    await p.waitForTimeout(800); await p.locator('.foot-finish').click(); await p.getByRole('heading', { name: 'Well done, Mia' }).waitFor(); assert.equal(await p.getByText('not sent yet').count(), 0);
    // Beside other questions, Hand in asks first. Writing that is only saved isn't called handed in.
    await seed(p, demo, 'mixed', 'A trip', [{ title: 'Say and write', content: [SAY, { type: 'writing', attrs: { id: 'w1', points: 5, rubric: 'none', criteria: [], prompt: 'Write about a trip.' } }], key: { w1: { kind: 'writing' } } }]);
    await p.goto(`${BASE}/learn/mixed?task=mixed0`); await record(p); await many(p, 1); await p.locator('.writing-box textarea, .writing textarea, textarea').first().fill('We went to Lisbon by train and it was lovely.'); await p.waitForTimeout(1200);
    await p.getByRole('button', { name: 'Hand in', exact: true }).click(); await p.getByRole('button', { name: 'Hand in anyway' }).click(); const box = p.locator('.ask'); await box.getByText('You have a recording you didn’t send.').waitFor(); await shot(p, 'hand-in-without'); await box.getByRole('button', { name: 'Go back' }).click(); await box.waitFor({ state: 'detached' });
    assert.ok(!(await get(p, `classes/${demo.classId}/answers/mixed0_${me}`)).checked, 'it was handed in'); await p.goto(`${BASE}/learn/mixed?end=1`); await p.getByText('Recording not sent yet').waitFor();
    return s;
  },
  '“I didn’t catch that”: while the teacher plays it, where learners have players of their own, and in a task with no questions': async (b) => {
    const s = await session(b, { as: 'Mia' }), { p, demo } = s, c = `classes/${demo.classId}`; p.setDefaultTimeout(60000); await p.setViewportSize({ width: 1000, height: 800 });
    const made = await lesson(p, demo, { caught: true, seconds: 30 }), teacherId = (await get(p, c)).teacherId, me = await p.evaluate(() => sessionStorage.getItem('mockuid')), press = (x) => row(x, 'At the harbour').getByRole('button', { name: 'I didn’t catch that' }), marks = async () => Object.keys((await get(p, `${c}/caught/one_${made.one}_${me}`))?.m ?? {}).length;
    // The class as it is unless somebody changes it: each learner plays recordings on their own device.
    assert.ok(!(await get(p, c)).liveAudio); await patch(p, `${c}/live/state`, { teaching: true, itemId: 'heard', taskId: 'one', teacherName: 'Arda', teacherUid: teacherId, startedAt: { __ts: Date.now() - 60000 }, updatedAt: Date.now() });
    await p.goto(`${BASE}/learn/heard?task=one`); await row(p, 'At the harbour').waitFor(); assert.equal(await press(p).count(), 0);
    const t = await as(s.ctx, BASE, teacherId, `/class/${demo.classId}/lesson/heard?task=one`), desk = row(t, 'At the harbour'); await desk.waitFor(); await t.waitForTimeout(1500); await desk.locator('.mp-play').click();
    await p.bringToFront(); await press(p).waitFor(); await shot(p, 'catch-learner'); await p.setViewportSize({ width: 390, height: 844 }); await press(p).waitFor(); await shot(p, 'catch-phone'); await p.setViewportSize({ width: 1000, height: 800 }); await press(p).click(); await until(p, 'it is marked', async () => (await marks()) === 1);
    await t.bringToFront(); await t.getByRole('group', { name: 'What learners didn’t catch' }).getByText(/^1 of/).waitFor(); await shot(t, 'catch-teacher');
    // Their own player is still theirs: when they press play it can go back, so it needs no button.
    await p.bringToFront(); await row(p, 'At the harbour').locator('.mp-play').click(); await press(p).waitFor({ state: 'detached' }); await row(p, 'At the harbour').getByRole('button', { name: 'Say that again' }).waitFor(); await t.close();
    // Only a recording in the task, played once: the button is there while it plays, and what was marked can be heard again after.
    const alone = { content: { type: 'doc', content: [{ type: 'media', attrs: { media: made.one, kind: 'audio', title: 'At the harbour', scriptMode: 'none', plays: 1, caught: true } }] } }; await patch(p, `${c}/live/state`, { teaching: false }); await patch(p, `${c}/items/heard/tasks/three`, { ...(await get(p, `${c}/items/heard/tasks/three`)), ...alone });
    await p.goto(`${BASE}/learn/heard?task=three`); await row(p, 'At the harbour').locator('.mp-play').click(); await press(p).waitFor(); await p.waitForTimeout(1500); await press(p).click(); await until(p, 'it is marked there too', async () => !!(await get(p, `${c}/caught/three_${made.one}_${me}`))); await shot(p, 'catch-no-questions');
    await p.getByText('You marked 1 moment').waitFor({ timeout: 45000 });
    return s;
  },
  'AI conversation: when the voice can’t start, the learner reads what happened, and it isn’t their microphone': async (b) => {
    const s = await session(b), { p } = s; await talking(s.ctx); p.setDefaultTimeout(60000);
    await p.goto(`${BASE}/test/speech/fixture.html?as=Mia&mode=learner&focus=choice`); await p.getByRole('radio', { name: 'Giving reasons', exact: true }).check(); await p.getByRole('button', { name: 'Start speaking', exact: true }).click();
    await p.getByText('We couldn’t start the conversation. It isn’t your microphone. Try again in a minute.').first().waitFor(); await p.waitForTimeout(800); await shot(p, 'voice-not-started');
    for (const wrong of [/Failed to|RTCPeer|SessionDescription/, /We didn’t hear you/]) assert.equal(await p.getByText(wrong).count(), 0, String(wrong));
    await p.reload(); await p.getByRole('button', { name: /^(Start speaking|Practise again)$/ }).waitFor(); await p.waitForTimeout(1200); assert.equal(await p.getByText('We didn’t hear you').count(), 0, 'after a reload');
    // A microphone that isn't allowed says where to allow it, here as in a pronunciation practice.
    await p.evaluate(() => { navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('Permission denied', 'NotAllowedError'); }; });
    await p.getByRole('radio', { name: 'Giving reasons', exact: true }).check(); await p.getByRole('button', { name: /^(Start speaking|Practise again)$/ }).click(); await p.getByText(/Allow it in the address bar/).first().waitFor();
    return s;
  },
  'Shortcuts: words written with the cursor nowhere make no document, and N still works after them': async (b) => {
    const s = await session(b), { p } = s, menu = p.getByRole('menu', { name: 'New…', exact: true }), files = () => p.evaluate(() => Object.keys(JSON.parse(localStorage.mockfs)).filter((k) => /^sharedDocs\/[^/]+$/.test(k)).length); p.setDefaultTimeout(60000);
    await p.goto(`${BASE}/classes`); await p.getByRole('button', { name: 'Make a class', exact: true }).first().waitFor(); await p.waitForTimeout(600); const was = await files(), at = p.url();
    await p.keyboard.type('Hold the sound, and stand up', { delay: 90 }); await p.waitForTimeout(400); assert.equal(await menu.count(), 0); assert.equal(p.url(), at); assert.equal(await files(), was, 'a document was made');
    // Straight after a click beside the box they were in.
    await p.evaluate(() => { const i = document.createElement('input'); i.id = 'box'; i.style.cssText = 'position:fixed;left:20px;bottom:20px;z-index:9'; document.body.append(i); }); await p.locator('#box').click(); await p.keyboard.type('This was clear'); await p.waitForTimeout(1000); await p.mouse.click(700, 790); await p.evaluate(() => document.activeElement?.blur?.());
    await p.waitForTimeout(900); await p.keyboard.type('nd', { delay: 120 }); await p.waitForTimeout(400); assert.equal(await menu.count(), 0); assert.equal(await files(), was);
    await p.locator('#box').evaluate((x) => x.remove()); await p.waitForTimeout(1000); await p.keyboard.press('n'); await menu.waitFor(); await p.keyboard.press('Escape');
    // Where feedback is written there is no such list at all.
    await p.goto(`${BASE}/language-feedback/recordings/x/y/z/q`); await p.waitForTimeout(1500); await p.keyboard.press('n'); await p.waitForTimeout(400); assert.equal(await menu.count(), 0);
    return s;
  },
  'A sound file handed in: Home opens the work to mark, and the learner’s Home says it was looked at': async (b) => {
    const s = await session(b, { as: 'Mia' }), { p, demo } = s, c = `classes/${demo.classId}`, teacherId = (await get(p, c)).teacherId; p.setDefaultTimeout(60000); await p.setViewportSize({ width: 1200, height: 850 });
    await seed(p, demo, 'hand', 'Two friends', [{ title: 'Your recording', asks: 'Record yourself and send the file.', content: [{ type: 'upload', attrs: { id: 'u1', note: 'Your recording', kinds: ['sound'], maxFiles: 1, maxMB: 5, points: 5 } }] }]);
    await p.goto(`${BASE}/learn/hand?task=hand0`); await p.locator('.up input[type=file]').first().setInputFiles({ name: 'dialogue.wav', mimeType: 'audio/wav', buffer: Buffer.alloc(4000) }); await p.getByText('dialogue.wav').first().waitFor(); await p.getByRole('button', { name: 'Hand in', exact: true }).click();
    await p.getByText('Your teacher has your recording').waitFor(); await shot(p, 'has-your-recording');
    // The learner has gone to another tab, with the task still open in this one: what comes back while nobody looks isn't read.
    await p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
    const t = await as(s.ctx, BASE, teacherId, '/'), line = t.getByRole('link', { name: /handed in dialogue\.wav/ }); await line.waitFor(); await shot(t, 'home-line'); await line.click();
    const box = t.getByRole('dialog').filter({ hasText: 'Mia' }); await box.waitFor(); await box.getByText('dialogue.wav').first().waitFor(); await shot(t, 'home-opens-work'); await axe(t, 'Work opened from Home', out);
    await box.locator('input').first().fill('4'); await box.locator('textarea').first().fill('Clear and friendly.'); await box.getByRole('button', { name: 'Done', exact: true }).click(); await box.waitFor({ state: 'detached' });
    await p.waitForTimeout(2500); await p.bringToFront(); await p.goto(`${BASE}/`); const later = p.getByRole('button', { name: 'Later', exact: true }); await later.waitFor({ timeout: 8000 }).then(() => later.click(), () => {}); const card = p.getByRole('link', { name: /has looked at your work/ }); await card.waitFor(); await p.getByText('Feedback to read').first().waitFor(); await shot(p, 'home-looked-at'); await card.click(); await p.getByText('Clear and friendly.').waitFor(); await p.getByText(/has looked at your recording/).waitFor();
    return s;
  },
});
