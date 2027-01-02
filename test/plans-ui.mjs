// A teacher's plan and use: the super admin's panel for one teacher, and the teacher's own Plan and usage. Run through smoke.mjs.
import { videoUseSeed } from './video-use-seed.mjs';
import { learner, lesson, teach } from './rooms-journeys.mjs';
const snap = async (p, n, more = {}) => { if (process.env.SMOKE_SHOTS) { await p.waitForTimeout(500); await p.screenshot({ path: `${process.env.SMOKE_SHOTS}/${n}.png`, ...more }); } };
const need = (ok, words) => { if (!ok) throw Error(words); };
const GB = 1024 ** 3, BOSS = { 'superAdmins/teacher@example.com': { name: 'Arda', by: 'x', byName: 'The owner', at: 1 } };
const put = (p, more) => p.evaluate((more) => localStorage.setItem('mockfs', JSON.stringify({ ...JSON.parse(localStorage.getItem('mockfs')), ...more })), more);
const at = (p, path) => p.evaluate((path) => JSON.parse(localStorage.mockfs)[path] ?? {}, path);
const until = async (p, path, test, words) => { for (let i = 0; i < 60; i++) { if (test(await at(p, path))) return; await p.waitForTimeout(100); } throw Error(`${words}: ${JSON.stringify(await at(p, path))}`); };

export async function teacherPanel(s, BASE, axe, found) {
  const { p } = s, now = Date.now(), fs = videoUseSeed({ ...BOSS }, now);
  Object.assign(fs, {
    'accounts/video-t0': { plan: 'teacher', usedBytes: 3 * GB, note: 'An older note' }, 'accounts/video-t1': { plan: 'school', usedBytes: 12 * GB }, 'accounts/video-t2': { org: 'hill' },
    'orgs/hill': { name: 'Hill School', plan: 'school', limitGb: 50, perTeacherGb: 5, adminEmails: [], teachers: { 'video-t2': { name: 'Priya Raman', email: 'priya@example.com' } }, policy: { recordLessons: true } },
  });
  await put(p, fs);
  const panel = p.locator('.hq-drawer'), open = async (id, name) => { await p.goto(`${BASE}/admin?tab=teachers&t=${id}`); await panel.getByRole('heading', { name }).waitFor(); };
  const choose = async (word) => { await panel.locator('.field', { has: p.getByText('Plan', { exact: true }) }).locator('button, [role=combobox]').first().click(); await p.getByRole('option', { name: word }).click(); };
  await open('video-t0', 'Maya Lindqvist');
  await panel.getByText('What the plan gives').click();
  await panel.getByText(/^3(\.0)? GB of 10 GB$/).first().waitFor();
  need(!/of 5 hours/.test(await panel.innerText()), 'A plan with no video shows an amount of video.');
  await choose(/^Teacher with video/);
  await until(p, 'accounts/video-t0', (a) => a.plan === 'video', 'The plan wasn’t saved');
  await panel.getByText(/of 5 hours/).waitFor();
  // A plan with AI turns AI on for them, and with the plan taken back AI and space go back.
  const assistant = panel.getByRole('switch', { name: 'AI access for maya@example.com' }); await panel.getByText('On with their plan. They agree to AI themselves the first time.').waitFor(); need(await assistant.getAttribute('aria-checked') === 'true', 'A plan with AI left AI off.');
  need(!/Not from the plan/.test(await panel.innerText()), 'The plan’s own amounts are called set by hand.');
  await snap(p, 'plan-video');
  await choose(/^Free/); const over = p.getByRole('alertdialog').or(p.getByRole('dialog')).filter({ hasText: 'Put Maya Lindqvist on the Free plan?' }).last(); await over.getByText(/It gives 1 GB of space and they use 3.*Their files all stay, but they can’t save anything new/).waitFor(); await snap(p, 'plan-free-asks'); await over.getByRole('button', { name: 'Change the plan' }).click(); await until(p, 'accounts/video-t0', (a) => a.plan === 'free' && a.limitGb == null, 'The Free plan kept another plan’s space');
  await panel.getByText('Their plan doesn’t have it.').waitFor(); need(await assistant.getAttribute('aria-checked') === 'false', 'AI stayed on without the plan.');
  await choose(/^Teacher with video/); await until(p, 'accounts/video-t0', (a) => a.plan === 'video', 'The plan wasn’t given again');
  // AI turned off by hand stays off, and the page says so; the plan's own setting comes back with one press.
  await assistant.click(); await panel.getByText(/Not from the plan: AI off\. This stays when the plan changes\./).waitFor(); await panel.getByRole('button', { name: 'Use the plan’s setting' }).click(); await panel.getByText('On with their plan. They agree to AI themselves the first time.').waitFor();
  // More space than the plan, and back.
  const gb = panel.getByLabel('Space for Maya Lindqvist in GB'); await gb.fill('25'); await gb.press('Enter'); await gb.blur();
  await until(p, 'accounts/video-t0', (a) => a.limitGb === 25, 'The space wasn’t saved'); await panel.getByText(/Not from the plan: 25 GB of space\./).waitFor(); await choose(/^Teacher with AI/); await until(p, 'accounts/video-t0', (a) => a.plan === 'ai' && a.limitGb === 25, 'An amount set by hand went with the plan'); await snap(p, 'plan-by-hand'); await choose(/^Teacher with video/); await until(p, 'accounts/video-t0', (a) => a.plan === 'video', 'The plan wasn’t saved again');
  await panel.getByRole('button', { name: 'Use the plan’s amount' }).click();
  await until(p, 'accounts/video-t0', (a) => a.limitGb == null || a.limitGb === 10, 'The plan’s amount didn’t come back');
  // Their week of AI in dollars, and an amount of their own.
  const ai = panel.locator('.week-own'); await ai.getByText('This week:').waitFor(); await ai.getByRole('checkbox', { name: 'An amount of their own' }).check();
  const dollars = ai.getByRole('textbox', { name: 'This teacher’s amount, dollars a week' }); await dollars.fill('lots'); need(await panel.getByRole('button', { name: 'Save the amount' }).isDisabled(), 'Words can be saved as money.');
  await dollars.fill('2.50'); await panel.getByRole('button', { name: 'Save the amount' }).click(); await until(p, 'aiAllowances/video-t0', (a) => a.weeklyMicroUsd === 2500000, 'Their own amount of AI wasn’t saved'); await panel.getByText('Saved. It applies from the next thing they make.').waitFor();
  await panel.locator('summary', { hasText: 'Apps' }).click();
  await panel.getByText('A switch here overrides the setting for everyone.').waitFor();
  for (const app of ['Collab', 'PDF', 'Media Editor', 'Resource Hub', 'Minigames']) await panel.getByRole('switch', { name: `${app} for Maya Lindqvist` }).waitFor();
  await axe(p, 'Super Admin: a teacher', found);
  // The older note shows. An edited one goes only where super admins can read it, and the older one is left alone.
  const note = panel.getByLabel('Note on Maya Lindqvist'); await p.waitForFunction((el) => el.value === 'An older note' && !el.disabled, await note.elementHandle());
  await note.fill('Met in Leeds'); await note.blur();
  await until(p, 'teacherNotes/video-t0', (a) => a.note === 'Met in Leeds', 'The note wasn’t saved');
  need((await at(p, 'accounts/video-t0')).note === 'An older note', 'The older note was changed.');
  // An emptied note stays empty: the older one doesn’t come back.
  await note.fill(''); await note.blur(); await until(p, 'teacherNotes/video-t0', (a) => a.note === '', 'The note wasn’t emptied');
  await open('video-t0', 'Maya Lindqvist'); await p.waitForFunction((el) => !el.disabled, await note.elementHandle()); need(await note.inputValue() === '', 'The older note came back.');
  // Pausing, and deleting asks first.
  await panel.getByRole('button', { name: 'Pause the account' }).click(); await p.getByRole('button', { name: 'Pause', exact: true }).click();
  await until(p, 'accounts/video-t0', (a) => a.suspended === true, 'The account wasn’t paused');
  await panel.getByRole('button', { name: 'Turn the account back on' }).click();
  await until(p, 'accounts/video-t0', (a) => !a.suspended, 'The account wasn’t turned back on');
  await panel.getByRole('button', { name: 'Sign in as Maya' }).waitFor();
  await panel.getByRole('button', { name: 'More for Maya Lindqvist' }).click(); await p.getByRole('menuitem', { name: 'Delete the account…' }).click();
  await p.getByRole('dialog').filter({ hasText: 'maya@example.com' }).last().waitFor();
  // An older School plan is kept, and its 50 GB stay with a teacher who leaves it.
  await open('video-t1', 'Oliver Brandt');
  await panel.getByText('School, from before').first().waitFor();
  await choose(/^Teacher(?! with)/);
  await until(p, 'accounts/video-t1', (a) => a.plan === 'teacher' && a.limitGb === 50, 'Changing the plan took space away');
  // In an organisation: no plan here, and its decisions are only shown.
  await open('video-t2', 'Priya Raman');
  await panel.getByText('Plan and space come from Hill School.').waitFor(); await panel.getByRole('button', { name: 'Open their role' }).waitFor();
  await panel.getByText('Decided by Hill School').click(); await panel.getByRole('button', { name: 'Open Rules for Hill School' }).waitFor();
  need(!await panel.locator('.hq-dl [role=switch]').count(), 'The organisation’s decisions can be changed in the panel.');
  // On a phone each row says the plan, or the organisation.
  await p.setViewportSize({ width: 390, height: 844 }); await p.goto(`${BASE}/admin?tab=teachers`); const rows = p.locator('.hq-rows > li'); await rows.first().waitFor();
  const line = (name) => rows.filter({ hasText: name }).locator('.hq-rows-t > span').first().innerText();
  need(/ plan( |$)/.test(await line('Maya Lindqvist')) && /^Hill School/.test(await line('Priya Raman')), `The list doesn’t say whose plan it is: ${await line('Maya Lindqvist')} / ${await line('Priya Raman')}`);
  return s;
}

// Group lessons this week, in rooms of their own at the same time, so there are enough hours early on a Monday too.
const use = (hours, learners = 3) => { const now = Date.now(), d = new Date(now), monday = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); const start = Math.max(monday, now - 36e5), long = (now - start) / 36e5, out = {}; for (let n = 0, left = hours; left > 1e-9; n++, left -= long) { const span = [{ in: start, out: start + Math.min(left, long) * 36e5 }]; out[`callLogs/mine${n}`] = { kind: 'class', title: 'B1', room: 'mine' + n, startedAt: start, endedAt: span[0].out, savedAt: now, readers: ['teacher1'], people: { teacher1: { name: 'x', role: 'teacher', spans: span }, ...Object.fromEntries(Array.from({ length: learners }, (_, i) => ['l' + i, { name: 'x', role: 'learner', spans: span }])) } }; } return out; };

export async function planAndUsage(s, BASE, axe, found) {
  const { p } = s;
  const menu = async () => { await p.goto(BASE + '/'); await p.getByRole('button', { name: 'Account', exact: true }).click(); await p.getByRole('menuitem', { name: 'Settings', exact: true }).waitFor(); };
  await put(p, { 'accounts/teacher1': { plan: 'free' } });
  await menu(); need(!await p.locator('.menu-week').count(), 'A plan with no week’s amounts has something new in the menu.');
  await put(p, { 'accounts/teacher1': { plan: 'video' }, ...use(2) });
  await menu();
  const bars = p.locator('.menu-week'); await bars.getByText('This week. Starts again on').waitFor(); need(/Group video\s+40% used\s+3 of 5 hours left this week/.test(await bars.innerText()), 'The menu’s figure is wrong: ' + await bars.innerText());
  await axe(p, 'Account menu: the week', found);
  await bars.click();
  const part = p.locator('.set-sec[data-group=plan]'); await part.getByText('Teacher with video').waitFor(); await part.getByText('of 10 GB used').waitFor(); await part.getByText('40% used').waitFor();
  const words = await part.innerText(); need(/One-to-one lessons are unlimited\. Group lessons: 5 hours every week\./.test(words) && !/learner hour|\$|£/.test(words), 'Plan and usage says something it shouldn’t: ' + words);
  need(!await part.getByText('Recently deleted').isVisible(), 'What uses space is open before anyone asks.');
  await axe(p, 'Settings: Plan and usage', found);
  // The weekly allowance of AI is on: its bar comes first, as a percentage alone.
  await put(p, { ...use(2), 'publicSettings/aiWeek': { on: true }, 'aiWeekUse/teacher1': { week: new Date((Math.floor(Date.now() / 864e5) - ((Math.floor(Date.now() / 864e5) + 3) % 7)) * 864e5).toISOString().slice(0, 10), percent: 29 } });
  await p.reload(); await part.getByText('29% used').waitFor(); await part.getByText('40% used').waitFor(); const both = (await part.locator('.wk:has(.wk-when)').innerText()).replace(/\s+/g, ' '); need(/^AI 29% used Group video 40% used 3 of 5 hours left this week This week\. Starts again on \w+day\.$/.test(both), 'The week’s bars are wrong: ' + both);
  await put(p, { 'publicSettings/aiWeek': { on: false } });
  await p.goto(BASE + '/settings#set-what-uses-space'); await p.reload(); await part.getByText('Recently deleted').waitFor();
  for (const [hours, line] of [[4.5, /Most of this week’s group video is used\./], [5.2, /This week’s group video is used\./]]) { await put(p, use(hours)); await p.reload(); await part.getByText(line).waitFor(); need(!/stop|can’t|paused/i.test(await part.innerText()), 'It says something is stopped.'); }
  // In an organisation: its own words, no plan to choose, no bar.
  await put(p, { 'accounts/teacher1': { org: 'hill' }, 'orgs/hill': { name: 'Hill School', plan: 'school', limitGb: 50, perTeacherGb: 5, adminEmails: [], teachers: { teacher1: { name: 'Arda', email: 'teacher@example.com' } } } });
  await p.reload(); await part.getByText('Your organisation decides these amounts.').waitFor(); need(!await part.getByRole('link', { name: 'Compare the plans' }).count() && !await part.locator('.wk-when').count(), 'An organisation’s teacher is shown plans to choose.');
  return s;
}

// The week's group video is used and the switch is on: the server refuses the next group lesson's call, and every
// page says so. The call's own code runs on the stand-in databases.
export async function groupVideoUsed(s, BASE, axe, found) {
  const { p } = s, d = await lesson(s, BASE), said = /This week’s group video is used\.\s*Starts again on \w+day\. You can teach this lesson without video\. One-to-one lessons still have video\./;
  const own = { url: 'mock:/class', room: 'class', at: 1, own: `own:class-${d.classId}` };
  await put(p, { ...use(5.2), 'accounts/teacher1': { plan: 'video' }, 'admin/calls': { classes: [d.classId], weekLimit: true }, [d.C]: { ...(await at(p, d.C)), video: own } });
  await p.evaluate(() => localStorage.setItem('mocksfu', 'http://127.0.0.1:9')); // our own tool is there; nothing gets as far as calling it
  await teach(p, s.at); await p.getByRole('button', { name: 'Start video', exact: true }).click();
  const box = p.getByRole('dialog').filter({ hasText: said }).or(p.getByRole('alertdialog').filter({ hasText: said })); await box.waitFor(); await axe(p, 'Group video is used', found);
  await box.getByRole('button').last().click(); await box.waitFor({ state: 'detached' });
  need((await at(p, d.C)).video.weekUntil > Date.now(), 'The class doesn’t know when video starts again.');
  // The lesson goes on, with no call window, and the bar says when video starts again.
  const again = p.getByRole('button', { name: /^Video starts again on \w+day$/ }); await again.waitFor(); await p.locator('.live-panel').waitFor(); need(!await p.locator('.rm-host .rm-pane').count(), 'A call window is open with no call in it.');
  await again.click(); await box.waitFor(); await box.getByRole('button').last().click();
  // A learner sees a calm line, with no amounts, while the lesson is on.
  const l = await learner(s, BASE, 'Mia'); await l.goto(BASE + '/'); await l.getByText('No video in this lesson').waitFor(); need(!/this week|used|hours/i.test(await l.locator('.live-card').first().innerText()), 'A learner is told about amounts.'); await axe(l, 'A learner’s home without video', found); await l.close();
  // The class's page, and the same class with one learner: video as always.
  await p.goto(`${BASE}/class/${d.classId}`); await p.getByRole('button', { name: /^(More|Class actions|More actions)/ }).first().click(); const row = p.getByRole('menuitem', { name: /Start the video room/ }); await row.waitFor(); need(/This week’s group video is used/.test(await row.innerText()) && await row.isDisabled(), 'The class’s menu doesn’t say why.');
  await put(p, { [d.C]: { ...(await at(p, d.C)), learnerCount: 1, video: own } });
  await p.evaluate(() => localStorage.removeItem('mocksfu')); // Daily's stand-in carries it
  await p.goto(s.at); await p.locator('.live-panel').waitFor(); await p.getByRole('button', { name: 'Start video', exact: true }).click(); await p.locator('.rm-host .rm-pane').waitFor(); // the lesson is still on
  need(!(await at(p, d.C)).video.weekUntil, 'A one-to-one lesson was stopped.');
  return s;
}
