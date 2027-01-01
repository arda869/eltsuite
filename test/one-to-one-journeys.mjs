// What a teacher of one learner found: a portfolio that closed on a reload, a call that failed with nothing to press, and
// words for a whole class where there is one person.
import { world } from './next-lesson-journeys.mjs';
import { seedPeople } from './people-seed.mjs';
import { here, learner, lesson, teach } from './rooms-journeys.mjs';
import { PDFDocument, StandardFonts } from 'pdf-lib';

const onePage = async () => { const f = await PDFDocument.create(), font = await f.embedFont(StandardFonts.Helvetica); f.addPage([595, 842]).drawText('Could you say that again, please?', { x: 60, y: 760, size: 18, font }); return f.save(); };
const need = (ok, what) => { if (!ok) throw new Error(what); };
const shot = async (p, name) => { if (process.env.PICTURES) { await p.mouse.move(4, 700); await p.waitForTimeout(400); await p.screenshot({ path: process.env.PICTURES + name + '.png' }); } };
const put = (p, change, arg) => p.evaluate(([body, arg]) => { const f = JSON.parse(localStorage.mockfs); new Function('f', 'arg', body)(f, arg); localStorage.mockfs = JSON.stringify(f); }, [change, arg]);

export const oneToOneJourneys = ({ session, BASE }) => ({
  'One learner: a reload keeps the learner’s portfolio open, and the browser’s Back goes to Activity': async (b) => {
    const s = await session(b), { p, demo: d } = s;
    await p.goto(`${BASE}/class/${d.classId}?tab=learners`); await p.locator('.lr-row button.title').filter({ hasText: 'Mia' }).first().click();
    const tab = p.getByRole('tab', { name: 'Portfolio' }); await tab.click(); need(/tab=portfolio/.test(p.url()) && /learner=/.test(p.url()), 'The address doesn’t say whose portfolio it is: ' + p.url());
    await p.reload(); await p.locator('.ld-tabs').waitFor({ timeout: 30000 }); need(await tab.getAttribute('aria-selected') === 'true', 'The reload left the portfolio');
    need(await p.getByText('Mia', { exact: false }).first().isVisible(), 'Another learner is open'); await shot(p, 'portfolio-after-reload');
    await p.goBack(); await p.getByRole('tab', { name: 'Activity' }).and(p.locator('[aria-selected=true]')).waitFor();
    return s;
  },
  'One learner: a call that can’t start says what to do, and Try again starts it': async (b) => {
    const s = await session(b), { p } = s, d = await seedPeople(p, BASE);
    await put(p, "f['callRooms/r-1'] = { name: 'r-1', url: 'mock:/r-1', state: 'used', at: Date.now() };");
    await p.goto(`${BASE}/people?c=${d.miaChat}`); await p.getByRole('button', { name: 'Audio call' }).first().click();
    const box = p.getByRole('dialog').or(p.getByRole('alertdialog')).filter({ hasText: 'We couldn’t start the call.' }).filter({ hasText: 'Check your connection, then try again.' }); await box.waitFor(); await shot(p, 'call-not-started');
    await put(p, "f['callRooms/r-1'].state = 'free';"); await box.getByRole('button', { name: 'Try again' }).click();
    await p.waitForFunction(() => JSON.parse(localStorage.mockfs)['callRooms/r-1'].state === 'used', null, { timeout: 20000 });
    return s;
  },
  'One learner: Make on Home has Class first, and it opens the window for a class': async (b) => {
    const s = await session(b), { p } = s;
    await p.goto(BASE); await p.locator('.hm-make').click(); const rows = p.getByRole('menuitem'); await rows.first().waitFor(); need((await rows.first().innerText()).trim() === 'Class', 'The first row is ' + await rows.first().innerText());
    await shot(p, 'make-a-class'); await rows.first().click(); await p.getByRole('dialog', { name: /class/i }).waitFor();
    return s;
  },
  'One learner: a new lesson is made from the calendar card, for that time, and opens': async (b) => {
    const s = await session(b), { p } = s, d = await world(s, "fs['sessions/w'].repeat = { freq: 'week', every: 1, days: [3], end: 'count', count: 12 };");
    await p.goto(`${BASE}/timetable?day=2027-03-24`); await p.locator('.ttb-ev').first().click(); await p.locator('.ttb-card').getByRole('button', { name: 'Choose a lesson' }).click();
    const row = p.getByRole('menuitem', { name: 'Make a new lesson…' }); await row.waitFor(); await shot(p, 'calendar-choose-lesson'); await row.click();
    const w = p.getByRole('dialog').filter({ hasText: '24 Mar' }); await w.getByLabel('Name', { exact: true }).fill('Small talk'); await shot(p, 'calendar-new-lesson');
    need(!await w.getByText('Date (optional)').count(), 'It asks for a date the calendar already has'); await w.getByRole('button', { name: 'Add lesson' }).click();
    await p.waitForURL('**/lesson/**'); const id = p.url().split('/').pop().split('?')[0];
    await p.waitForFunction(([k]) => !!JSON.parse(localStorage.mockfs)[k]?.schedule?.at, [`${d.C}/items/${id}`]);
    const at = await p.evaluate((k) => JSON.parse(localStorage.mockfs)[k].schedule.at, `${d.C}/items/${id}`); need(new Date(at).toDateString() === 'Wed Mar 24 2027', 'The lesson is on ' + new Date(at));
    return s;
  },
  'One learner: a PDF from the teacher’s device is shared in the live lesson’s chat, and the learner is shown it in the lesson': async (b) => {
    const s = await session(b), { p } = s, d = await lesson(s, BASE); await teach(p, s.at); await here(p, d, { Mia: {} });
    const tab = p.locator('.rm-tablist [data-tab="chat"]'); await tab.waitFor();
    const l = await learner(s, BASE, 'Mia', false); await l.goto(`${BASE}/learn/${d.itemId}?task=meet-a`); await l.getByRole('button', { name: /^Class chat/ }).waitFor(); await l.waitForTimeout(600);
    await p.bringToFront(); await tab.click(); const pane = p.locator('.lc-chat'); await pane.locator('.chat-plus').click();
    const [choose] = await Promise.all([p.waitForEvent('filechooser'), p.getByRole('menuitem', { name: 'File from this device…' }).click()]);
    await choose.setFiles({ name: 'Meeting phrases.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await onePage()) });
    const w = p.getByRole('dialog', { name: 'Share a file' }), share = w.getByRole('button', { name: 'Share', exact: true }); await w.getByText('Meeting phrases').waitFor(); await p.waitForFunction(() => [...document.querySelectorAll('[role=dialog] button')].some((x) => x.textContent === 'Share' && !x.disabled)); await shot(p, 'share-from-device');
    need(!await l.locator('.lc-file').count(), 'It was shared before the teacher pressed Share'); await share.click(); await pane.getByText('Meeting phrases').first().waitFor();
    const note = l.locator('.lc-file'); await note.filter({ hasText: 'shared a file' }).filter({ hasText: 'Meeting phrases' }).waitFor(); await l.bringToFront(); await shot(l, 'learner-file-shared');
    const open = note.getByRole('link', { name: 'Open' }), to = await open.getAttribute('href'); need(await open.getAttribute('target') === '_blank', 'Open leaves the lesson');
    const [tab2] = await Promise.all([s.ctx.waitForEvent('page'), open.click()]); await tab2.close(); await note.waitFor({ state: 'detached' });
    // The stand-in's sign-in stays in its own tab, so the file is opened in this one.
    await l.bringToFront(); await l.goto(BASE + to); /* Nobody has opened it yet: its pages are there all the same. */ await l.locator('.pdf-page[data-drawn="1"]').first().waitFor({ timeout: 60000 }); await shot(l, 'learner-opens-the-file');
    return s;
  },
  'One learner: when the teacher changes a word in the learner’s text, the learner sees what changed for a moment': async (b) => {
    const s = await session(b), { p } = s, d = await lesson(s, BASE);
    await p.evaluate((k) => { const f = JSON.parse(localStorage.mockfs); f[k].content.content.push({ type: 'writing', attrs: { id: 'w', points: 10, rubric: 'none', criteria: [], prompt: 'Write about yesterday.' } }); localStorage.mockfs = JSON.stringify(f); }, `${d.C}/items/${d.itemId}/tasks/look`);
    await teach(p, s.at.replace('meet-a', 'look')); await here(p, d, { Mia: {} });
    const l = await learner(s, BASE, 'Mia', false); await l.goto(`${BASE}/learn/${d.itemId}?task=look`);
    const text = (q) => q.locator(':is([data-qid="w"], .frame-body) :is([contenteditable=true], textarea)').first(), mine = text(l); await mine.click(); await l.keyboard.type('Yesterday I eated lunch with my sister. It was very good.'); await l.waitForTimeout(800);
    await p.bringToFront(); await p.locator('.copy-row', { hasText: 'Mia' }).locator('button').first().click(); const hers = text(p); await hers.click(); await p.waitForTimeout(600);
    // Letter by letter, as a teacher types: “eated” is taken out and “ate” written.
    await p.keyboard.press('Control+Home'); for (let i = 0; i < 17; i++) await p.keyboard.press('ArrowRight'); for (let i = 0; i < 5; i++) await p.keyboard.press('Backspace'); await p.keyboard.type('ate', { delay: 120 });
    const note = l.locator('.cp-taught'); await note.filter({ hasText: 'changed “eated” to “ate”.' }).waitFor({ timeout: 15000 }); await l.bringToFront(); await shot(l, 'learner-sees-the-change');
    await note.waitFor({ state: 'detached', timeout: 15000 });
    // What the learner writes brings no note.
    await mine.click(); await l.keyboard.press('Control+End'); await l.keyboard.type(' We had soup.'); await l.waitForTimeout(1500); need(!await note.count(), 'The learner’s own words bring a note');
    return s;
  },
});
