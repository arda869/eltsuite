// Calendar: “Tell the class” after a session was moved, removed or changed. Journeys of test/smoke.mjs.
import assert from 'node:assert/strict';
import { world } from './next-lesson-journeys.mjs';

const at = (s) => +new Date(s);
const all = (p, re) => p.evaluate((re) => Object.entries(JSON.parse(localStorage.mockfs)).filter(([k]) => new RegExp(re).test(k)).map(([k, v]) => ({ path: k, ...v })), re);
const CLOCK = 'This is your teacher’s time.';
const SHOTS = process.env.TELL_SHOTS;

export const tellClassJourneys = {
  'Calendar: after a move or a change the teacher can tell the class, in its chat, once, and again after Undo': async (s, BASE) => {
    const { p } = s, d = await world(s, "fs['sessions/w'].repeat = { freq: 'week', every: 1, days: [3], end: 'count', count: 12 };");
    const box = p.locator('.ttb-ev'), card = p.locator('.ttb-card'), ask = p.locator('.ttb-scope'), form = p.locator('.ttb-dialog'), toast = p.locator('.ttb-toast'), win = p.locator('.tell-class');
    const tell = toast.getByRole('button', { name: 'Tell the class' }), words = win.getByLabel('Message', { exact: true }), undo = toast.getByRole('button', { name: 'Undo', exact: true });
    const sent = async () => (await all(p, '^chats/[^/]+/msgs/[^/]+$')).filter((m) => m.text?.startsWith('Hello everyone.')).sort((a, b) => a.at - b.at);
    const open = async (day) => { await p.goto(`${BASE}/timetable?day=${day}`); await box.first().click(); await card.waitFor(); };
    const change = async (which, how) => { await card.getByRole('button', { name: 'Edit', exact: true }).click(); await ask.getByRole('radio', { name: which }).click(); await ask.getByRole('button', { name: 'Change', exact: true }).click(); await how(); await form.getByRole('button', { name: 'Save', exact: true }).click(); await form.waitFor({ state: 'detached' }); };

    // Longer: learners need the new end. Undone before anything was sent: nothing to tell.
    await open('2027-03-24');
    await change(/^Only this one/, () => form.getByRole('combobox', { name: /How long|Length/ }).or(form.getByRole('button', { name: /How long|Length/ })).first().click().then(() => p.getByRole('option', { name: /90|1 h 30|1½/ }).first().click()));
    await tell.click(); assert.equal(await words.inputValue(), `Hello everyone.\nOur class on Wednesday 24 March now finishes at 19:30, not 19:00.\n${CLOCK}`); await win.getByRole('button', { name: 'Cancel' }).click(); await win.waitFor({ state: 'detached' });
    await undo.click(); await toast.waitFor({ state: 'detached' });

    // Changed twice: one message, with the latest time. Nothing goes until Send.
    await open('2027-03-24'); await change(/^This one and the ones after/, () => form.locator('input[type=time]').fill('19:00'));
    await tell.waitFor(); await p.waitForTimeout(600);
    await box.first().click(); await card.waitFor(); await card.getByRole('button', { name: 'Edit', exact: true }).click(); await ask.getByRole('radio', { name: /^Every time/ }).click(); await ask.getByRole('button', { name: 'Change', exact: true }).click();
    await form.locator('input[type=time]').fill('19:30'); await form.getByRole('button', { name: 'Save', exact: true }).click(); await form.waitFor({ state: 'detached' });
    await tell.click(); await win.getByText(/^Goes to the class chat of B1 Evening, to \d+ learners?\.$/).waitFor();
    assert.match(await words.inputValue(), /^Hello everyone\.\nFrom Wednesday 24 March, our Wednesday classes start at 19:30, not 18:00\.\nThis is (.+ time|your teacher’s time)\.$/);
    await win.getByRole('button', { name: 'Cancel' }).click(); await win.waitFor({ state: 'detached' }); assert.equal((await sent()).length, 0, 'nothing is sent by itself');
    // The note goes; the card of a session that changed still offers it, also after the page is opened again. Others don't.
    await open('2027-03-10'); assert.equal(await card.getByRole('button', { name: 'Tell the class' }).count(), 0); await open('2027-03-31');
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/5-card-computer-light.png` });
    await card.getByRole('button', { name: 'Tell the class' }).click(); await words.fill((await words.inputValue()) + '\nSee you there.'); await win.getByText(/^Goes to/).waitFor(); await win.getByRole('button', { name: 'Send', exact: true }).click(); await win.waitFor({ state: 'detached' });
    let [one, ...more] = await sent(); assert.equal(more.length, 0); assert.match(one.text, /See you there\.$/);
    const chat = (await all(p, '^' + one.path.split('/').slice(0, 2).join('/') + '$'))[0]; assert.deepEqual([chat.classId, chat.createdBy], [d.classId, 'class']);

    // Undone after it was sent: it says so, and the next message puts it right.
    await open('2027-03-31'); assert.equal(await card.getByRole('button', { name: 'Tell the class' }).count(), 0, 'they know already'); await p.keyboard.press('Escape');
    await p.waitForTimeout(600); await box.first().click(); await card.getByRole('button', { name: 'Remove from the calendar (Delete)' }).click(); await ask.getByRole('button', { name: 'Remove', exact: true }).click(); await tell.click(); assert.match(await words.inputValue(), /\nThere is no class on Wednesday 31 March at 19:30\./); await win.getByText(/^Goes to/).waitFor(); await win.getByRole('button', { name: 'Send', exact: true }).click(); await win.waitFor({ state: 'detached' });
    assert.equal(await tell.count(), 0); await undo.click();
    await toast.getByText('Undone. Your message to the class is wrong now.').waitFor(); await toast.getByRole('button', { name: 'Tell them again' }).click();
    assert.match(await words.inputValue(), /Please don’t use the times in my last message\.\nThere is a class on Wednesday 31 March at 19:30\. It is online\./);
    await win.getByText(/^Goes to/).waitFor(); await win.getByRole('button', { name: 'Send', exact: true }).click(); await win.waitFor({ state: 'detached' }); assert.equal((await sent()).length, 3);
    await p.goto(`${BASE}/people?c=${chat.path.split('/')[1]}`); await p.getByText('See you there.').first().waitFor();
    await p.getByText(/our Wednesday classes start at 19:30/).first().waitFor();
  },
  'Calendar: a removed session is told as an announcement when the organisation has class chats off, and never for a past one or nobody': async (s, BASE) => {
    const { p } = s, d = await world(s, "Object.assign(fs['sessions/w'], { start: +new Date('2027-03-03T18:00'), online: false, place: 'Room 4' }); fs[C].org = 'o1'; fs['orgs/o1'] = { name: 'School', teachers: { teacher1: { role: 'teacher', name: 'Teacher' } }, policy: { messages: { chats: false } } }; fs['orgs/o1/shown/messages'] = { messages: { chats: false } }; fs['classes/none'] = { ...fs[C], name: 'New group', classCode: 'NEW-222', learnerCount: 0 }; fs['sessions/n'] = { ...fs['sessions/w'], title: 'New group', classId: 'none', repeat: null, start: +new Date('2027-03-18T18:00') };");
    const card = p.locator('.ttb-card'), toast = p.locator('.ttb-toast'), tell = toast.getByRole('button', { name: 'Tell the class' }), win = p.locator('.tell-class');
    const remove = async (day) => { await p.goto(`${BASE}/timetable?day=${day}`); await p.locator('.ttb-ev').first().click(); await card.waitFor(); await card.getByRole('button', { name: /^Remove/ }).click(); if (day !== '2027-03-18') await p.locator('.ttb-scope').getByRole('button', { name: 'Remove', exact: true }).click(); await toast.getByText(/^Removed/).waitFor(); };
    await remove('2027-03-18'); assert.equal(await tell.count(), 0, 'nobody to tell');
    await remove('2027-03-03'); assert.equal(await tell.count(), 0, 'it is over');
    await p.setViewportSize({ width: 390, height: 844 }); await remove('2027-03-17');
    await tell.waitFor(); const wide = await toast.evaluate((e) => [e.scrollWidth <= e.clientWidth + 1, [...e.querySelectorAll('button')].every((b) => b.getBoundingClientRect().right <= innerWidth)]); assert.deepEqual(wide, [true, true], 'the note fits on a phone');
    await p.waitForTimeout(400);
    await tell.click(); await win.getByText(/can’t use its class chat now, so this goes as an announcement/).waitFor();
    assert.equal(await win.getByLabel('Message', { exact: true }).inputValue(), 'Hello everyone.\nThere is no class on Wednesday 17 March at 18:00.');
    await win.getByRole('button', { name: 'Send', exact: true }).click(); await win.waitFor({ state: 'detached' });
    const [a, ...more] = await all(p, `^${d.C}/announcements/[^/]+$`).then((l) => l.filter((x) => x.text.startsWith('Hello everyone.'))); assert.equal(more.length, 0); assert.equal(a.to, 'all');
    assert.equal((await all(p, '^chats/[^/]+/msgs/')).filter((m) => m.text?.startsWith('Hello everyone.')).length, 0);
    await toast.getByRole('button', { name: 'Undo', exact: true }).click(); await toast.getByText(/wrong now/).waitFor(); await toast.getByRole('button', { name: 'Tell them again' }).click();
    assert.match(await win.getByLabel('Message', { exact: true }).inputValue(), /There is a class on Wednesday 17 March at 18:00\. The place is Room 4\.$/);
  },
  'Calendar: a class of one is told by name, in the learner’s own chat with the teacher': async (s, BASE) => {
    const { p } = s, d = await world(s, "for (const k of Object.keys(fs)) if (k.startsWith(C + '/learners/')) delete fs[k]; fs[C].learnerCount = 1; fs[C + '/learners/mia1'] = { displayName: 'Mia Novak', joinedAt: 1 };");
    const toast = p.locator('.ttb-toast'), win = p.locator('.tell-class'), card = p.locator('.ttb-card');
    await p.goto(`${BASE}/timetable?day=2027-03-17`); await p.locator('.ttb-ev').first().click(); await card.getByRole('button', { name: /^Remove/ }).click();
    await p.locator('.ttb-scope').getByRole('button', { name: 'Remove', exact: true }).click(); await toast.getByRole('button', { name: 'Tell the class' }).click();
    await win.getByText('Goes to your chat with Mia Novak.', { exact: true }).waitFor(); assert.match(await win.getByLabel('Message', { exact: true }).inputValue(), /^Hello Mia\.\nThere is no class on Wednesday 17 March at 18:00\./);
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/class-of-one.png` });
    await win.getByRole('button', { name: 'Send', exact: true }).click(); await win.waitFor({ state: 'detached' });
    const [one, ...more] = (await all(p, '^chats/[^/]+/msgs/[^/]+$')).filter((m) => m.text?.startsWith('Hello ')); assert.equal(more.length, 0);
    const [chat] = await all(p, '^' + one.path.split('/').slice(0, 2).join('/') + '$'); assert.deepEqual([...chat.members].sort(), ['mia1', 'teacher1']); assert.notEqual(chat.createdBy, 'class', 'not the class chat');
    assert.equal((await all(p, `^${d.C}/announcements/`)).filter((a) => a.text?.startsWith('Hello ')).length, 0);
  },
};
