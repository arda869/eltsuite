// What a teacher of one learner found: a portfolio that closed on a reload, a call that failed with nothing to press, and
// words for a whole class where there is one person.
import { world } from './next-lesson-journeys.mjs';

import { seedPeople } from './people-seed.mjs';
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
  'One learner: a changed class is told to them by name': async (b) => {
    const s = await session(b), { p } = s, d = await world(s, "fs['sessions/w'].repeat = { freq: 'week', every: 1, days: [3], end: 'count', count: 12 };");
    await put(p, `const C = arg, mia = Object.keys(f).find((k) => k.startsWith(C + '/learners/') && f[k].displayName.startsWith('Mia')); for (const k of Object.keys(f)) if (k.startsWith(C + '/learners/') && k !== mia) delete f[k]; f[C].learnerCount = 1;`, d.C);
    await p.goto(`${BASE}/timetable?day=2027-03-24`); await p.locator('.ttb-ev').first().click(); await p.locator('.ttb-card').getByRole('button', { name: 'Edit', exact: true }).click();
    await p.locator('.ttb-scope').getByRole('radio', { name: /^Only this one/ }).click(); await p.locator('.ttb-scope').getByRole('button', { name: 'Change', exact: true }).click();
    await p.locator('.ttb-dialog input[type=time]').fill('19:00'); await p.locator('.ttb-dialog').getByRole('button', { name: 'Save', exact: true }).click();
    await p.locator('.ttb-toast').getByRole('button', { name: 'Tell the class' }).click(); const words = p.locator('.tell-class').getByLabel('Message', { exact: true }); await words.waitFor();
    for (let i = 0; i < 50 && !(await words.inputValue()).startsWith('Hello Mia.\n'); i++) await p.waitForTimeout(100);
    need((await words.inputValue()).startsWith('Hello Mia.\n'), 'It says: ' + await words.inputValue()); await shot(p, 'hello-mia');
    return s;
  },
});
