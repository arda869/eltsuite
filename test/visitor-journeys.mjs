// A class's video opened to anyone with the link, from the calendar to the video: the teacher invites by email, a visitor
// waits, is let in and is taken out, and the link stops. The server's own code runs in the page (test/mock/functions.ts);
// emails are kept in a list.
import assert from 'node:assert/strict';
import { call, here, lesson, need, teach } from './rooms-journeys.mjs';

const mails = (p) => p.evaluate(() => JSON.parse(localStorage.mockMail || '[]'));
const records = (p, start) => p.evaluate((start) => Object.entries(JSON.parse(localStorage.mockfs)).filter(([k]) => k.startsWith(start)).map(([k, v]) => ({ id: k.split('/').pop(), ...v })), start);
const soon = (mins) => { const t = new Date(Date.now() + mins * 60000); return [`${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`, `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`]; };
async function openNew(p, BASE) {
  await p.goto(BASE + '/timetable');
  await p.getByRole('button', { name: 'New', exact: true }).click();
  const d = p.getByRole('dialog').last();
  await d.getByRole('radio', { name: 'A class' }).click();
  return d;
}
async function visitor(s, url) {
  await s.p.evaluate(() => localStorage.removeItem('mockuid'));
  const [v] = await Promise.all([s.ctx.waitForEvent('page'), s.p.evaluate(() => void window.open('about:blank'))]);
  await v.evaluate(() => sessionStorage.clear());
  await v.setViewportSize({ width: 1440, height: 900 });
  await v.goto(url);
  return v;
}

export const visitorJourneys = ({ session, axe, BASE, out }) => ({
  'Visitors: a link and invitations from the calendar, waiting, let in, taken out, and the link stopped': async (b) => {
    const s = await session(b), { p } = s, d = await lesson(s, BASE);
    const w = await openNew(p, BASE);
    await w.getByRole('radio', { name: 'In person', exact: true }).click();
    need(!(await w.getByText('Who can join the video').count()), 'A lesson in person offers no video');
    await w.getByRole('radio', { name: 'Online', exact: true }).click();
    need(await w.getByRole('radio', { name: 'Your class', exact: true }).isChecked(), '“Your class” is the default');
    const [time, day] = soon(10);
    await w.getByLabel('Day').fill(day); await w.getByLabel('Starts').fill(time);
    await w.getByRole('radio', { name: 'Anyone with the link' }).click();
    await w.getByRole('button', { name: 'Copy the link' }).waitFor();
    const mail = w.getByLabel('A guest’s email'); await mail.fill('sam@example.org'); await mail.press('Enter');
    const notes = w.getByRole('textbox', { name: 'Notes' }); await notes.click(); await p.keyboard.type('Bring a pen');
    need(!(await w.getByLabel('Show visitors these notes').isChecked()), 'Notes are not shown to visitors unless the teacher ticks the box');
    await axe(p, 'Calendar: who can join, and invitations', out);
    await w.getByRole('button', { name: 'Add', exact: true }).click(); await w.waitFor({ state: 'detached' });
    await p.waitForFunction(() => JSON.parse(localStorage.mockMail || '[]').length === 1);
    const [email] = await mails(p), [inv] = await records(p, 'sessionInvites/');
    need(email.to.address === 'sam@example.org' && email.html.includes('/call/' + inv.code) && !email.html.includes('Bring a pen'), 'One email, with the link and without the notes');
    const saved = JSON.stringify((await records(p, 'sessions/')).filter((x) => x.classId === d.classId));
    need(!saved.includes('sam@example.org') && !saved.includes(inv.code), 'Learners can read the session, so the address and the link are not on it');

    const at = `${BASE}/call/${inv.code}`, v = await visitor(s, at);
    await v.getByRole('heading', { name: 'A1 Evening' }).waitFor(); await v.getByText(/^Starts in \d+ minutes?$/).waitFor();
    need(!(await v.getByText('Bring a pen').count()), 'Notes stay with the teacher');
    const box = () => v.evaluate(() => ['.kp-preview', '.jp-sound', '.jp-right h1', '.jp-now'].map((q) => { const r = document.querySelector(q).getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round); }).concat([[Math.round(document.querySelector('.jp-act, .jp-box').getBoundingClientRect().height)]]).join(' | '));
    const same = async (what) => { const now = await box(); need(now === size, `The page moved: ${what}\n${size}\n${now}`); };
    await v.getByText('Your microphone works').waitFor(); await v.waitForTimeout(300);
    const size = await box();
    await axe(v, 'A class’s link: before the lesson', out);
    await v.getByLabel('Your name').fill('Sam Carter'); await v.getByRole('button', { name: 'Join when the lesson starts' }).click();
    await v.getByText('You’re ready').waitFor(); await same('ready');

    await here(p, d, { Mia: {} });
    await teach(p, s.at);
    // The session is close enough that the lesson opens its video by itself.
    const start = p.getByRole('button', { name: 'Start video', exact: true }), pane = p.locator('.rm-host .rm-pane');
    await start.or(pane).first().waitFor(); if (await start.isVisible()) await call(p); await pane.waitFor();
    await p.getByText('Waiting to join · 1').waitFor({ timeout: 40000 });
    await v.getByText('Arda knows you’re here').waitFor({ timeout: 20000 }); await v.getByText(/^On now · \d+ (person is|people are) here$/).waitFor(); await same('waiting');
    need(!JSON.stringify(await v.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name))).includes('mock:/class'), 'The visitor has no room yet');
    await axe(v, 'A class’s link: waiting', out); await axe(p, 'Teacher: a visitor waiting', out);
    await p.getByRole('button', { name: 'Not now, Sam Carter' }).click();
    await v.getByText('Arda can’t let you in now').waitFor(); await same('not now');
    await v.getByRole('button', { name: 'Ask again' }).click();
    await p.getByRole('button', { name: 'Let in Sam Carter' }).click();
    await v.locator('.ks').waitFor();
    await p.getByText('Visitors · 1').waitFor();
    const seen = await v.locator('.ks').innerText();
    need(/Mia/.test(seen) && !/Mia Chan|Making plans|When can we meet/.test(seen), 'A visitor sees first names and no lesson');
    await v.waitForTimeout(6500); need(await v.locator('.ks').count(), 'Somebody let in stays in');
    await p.getByRole('button', { name: 'Remove Sam Carter' }).click(); await p.getByRole('button', { name: 'Remove', exact: true }).click();
    await v.getByText('Arda has ended your visit').waitFor(); await same('taken out');

    // Somebody in the room who was not let in is taken out by the teacher's own page.
    await p.evaluate(() => { const m = JSON.parse(localStorage.mockcalls); m['mock:/class'].x = { name: 'Unknown', userData: { role: 'guest', key: 'visit:nobody' }, audio: true, video: true, at: Date.now() }; localStorage.mockcalls = JSON.stringify(m); window.dispatchEvent(new StorageEvent('storage', { key: 'mockcalls', newValue: localStorage.mockcalls })); });
    await p.waitForFunction(() => !JSON.parse(localStorage.mockcalls)['mock:/class']?.x, null, { timeout: 15000 });

    // Deleted: the link stops and says what to do.
    await p.evaluate(async (id) => { const { doc, deleteDoc } = await import('/test/mock/firestore.ts'); await deleteDoc(doc({}, 'sessions/' + id)); }, inv.id);
    await v.getByRole('heading', { name: 'This link has stopped working' }).waitFor({ timeout: 20000 });
    await axe(v, 'A class’s link that has stopped', out);
    return s;
  },
  'Visitors: a meeting’s link says the day and the time on the guest’s own clock, and when to come back': async (b) => {
    const s = await session(b), { p } = s, start = new Date(); start.setUTCDate(start.getUTCDate() + 9); start.setUTCHours(15, 0, 0, 0);
    // The teacher's calendar makes the link with the meeting's times on it.
    const code = await p.evaluate(async (start) => { const { addSession } = await import('/src/lib/sessions.ts'), { guestLink } = await import('/src/lib/calls.ts'), m = { owner: 'teacher1', ownerName: 'Arda Nur', kind: 'meeting', classId: null, itemId: null, title: 'Parents’ evening', start, mins: 45, weeks: 1, repeat: null, tz: 'Europe/London', online: true, attendees: [], live: null }; const id = await addSession(m); return guestLink({ ...m, id }, 'Arda Nur'); }, +start);
    const kept = await p.evaluate(() => ({ ...localStorage })); delete kept.mockuid;
    const ctx = await b.newContext({ timezoneId: 'Asia/Tokyo', viewport: { width: 1280, height: 800 }, permissions: ['camera', 'microphone'] }); await ctx.addInitScript((l) => { if (sessionStorage.copied) return; sessionStorage.copied = '1'; for (const k in l) localStorage.setItem(k, l[k]); }, kept);
    const g = await ctx.newPage(), day = (t) => new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Tokyo' }).format(t).replace(',', '');
    await g.goto(`${BASE}/call/${code}`); await g.getByRole('heading', { name: 'Parents’ evening' }).waitFor(); await g.getByText(`${day(+start)}, 00:00 to 00:45 your time · with Arda`).waitFor(); const inTokyo = (t) => Date.parse(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tokyo' }).format(t)), away = Math.round((inTokyo(+start) - inTokyo(Date.now())) / 864e5); // the guest’s own days
    assert.ok(away === 9 || away === 10); await g.getByText(`Starts in ${away} days`).waitFor();
    await g.getByLabel('Your name').fill('Sam Carter'); await g.getByRole('button', { name: 'Join when the meeting starts' }).click(); await g.getByText('Come back then. You’ll join when Arda starts the meeting.').waitFor(); await axe(g, 'A meeting’s link: days before', out); if (process.env.SMOKE_SHOTS) await g.screenshot({ path: `${process.env.SMOKE_SHOTS}/guest-days-before.png` });
    // Soon: then it is worth staying. Over: it says so.
    const at = (t) => g.evaluate(({ code, t }) => { const fs = JSON.parse(localStorage.mockfs); fs[`callLinks/${code}`].when[0].start = t; localStorage.mockfs = JSON.stringify(fs); }, { code, t });
    await at(Date.now() + 10 * 60000); await g.reload(); await g.getByText(/^Starts in (9|10) minutes$/).waitFor(); await g.getByRole('button', { name: 'Join when the meeting starts' }).click(); await g.getByText('Stay on this page. You’ll join when Arda starts the meeting.').waitFor();
    await at(Date.now() - 4 * 3600e3); await g.reload(); await g.getByText('This meeting is over').waitFor(); await ctx.close();
    return s;
  },
  'Visitors: formatted notes in the calendar, and older plain notes as they were': async (b) => {
    const s = await session(b), { p } = s, d = await lesson(s, BASE);
    await p.evaluate(async ({ classId }) => {
      const { doc, setDoc, getDoc } = await import('/test/mock/firestore.ts'), c = await getDoc(doc({}, 'classes', classId));
      await setDoc(doc({}, 'sessions', 'older'), { owner: c.data().teacherId, ownerName: 'Arda', kind: 'class', classId, title: 'A1 Evening', start: Date.now() + 36e5, mins: 60, weeks: 1, online: false, place: 'Room 4', notes: 'Bring dice\nand cards', live: null, at: 1 });
    }, d);
    await p.goto(BASE + '/timetable'); await p.getByRole('radio', { name: 'Schedule', exact: true }).click();
    const row = p.locator('.ttb-srow').first(), card = p.locator('.ttb-card');
    await row.click(); await card.getByText('Bring dice').waitFor(); await card.getByText('and cards').waitFor();
    await card.getByRole('button', { name: 'Edit', exact: true }).click();
    const w = p.getByRole('dialog').last(), notes = w.getByRole('textbox', { name: 'Notes' });
    need((await notes.innerText()).replace(/\n+/g, '\n').trim() === 'Bring dice\nand cards', 'Older notes open as they were');
    await notes.click(); await p.keyboard.press('Control+a'); await w.getByRole('button', { name: 'Bold' }).click();
    await w.getByRole('button', { name: 'Save', exact: true }).click(); await w.waitFor({ state: 'detached' });
    await p.waitForFunction(() => { const x = JSON.parse(localStorage.mockfs)['sessions/older']; return JSON.stringify(x.notesDoc || '').includes('bold') && x.notes === 'Bring dice\nand cards'; });
    await p.getByText('Changed “').first().waitFor(); await p.waitForTimeout(800); await row.click(); // a click straight after saving is left out
    await card.locator('strong', { hasText: 'Bring dice' }).waitFor();
    need(!(await mails(p)).length, 'Nobody is invited, so nothing is sent');
    return s;
  },
});
