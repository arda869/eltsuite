// The weekly allowance of AI: what a job uses before it starts, the note near the end, the message at the end, Settings,
// a phone, dark, a learner, and Super Admin. AI_WEEK_SHOTS=folder keeps pictures.
//   node test/smoke.mjs --a11y --only="The week of AI"
const START = 1150000;
const must = (ok, why) => { if (!ok) throw Error(why); };
// For the pictures only: twice the size.
const sharp = (b) => process.env.AI_WEEK_SHOTS ? { newContext: (o) => b.newContext({ deviceScaleFactor: 2, ...o }) } : b;
export const aiWeekJourneys = (session, openComposer) => ({
  'The week of AI: a button says its share, the end is said before anything starts, and a learner sees no figures': async (b, BASE, axe) => {
    const s = await session(sharp(b)), p = s.p, dir = process.env.AI_WEEK_SHOTS;
    const pic = async (page, name) => { if (dir) { await page.waitForTimeout(400); await page.screenshot({ path: `${dir}/${name}.png` }); } };
    // Off until a super admin turns it on: today's words and today's limits.
    const set = (page, week, on = true) => page.evaluate(([w, start, isOn]) => {
      const fs = JSON.parse(localStorage.getItem('mockfs') || '{}');
      fs['aiWeeklySettings/control'] = { on: isOn, plans: { free: start, teacher: start, school: start }, version: 1 };
      fs['publicSettings/aiWeek'] = { on: isOn }; const day = Math.floor(Date.now() / 864e5);
      fs['aiWeekUse/teacher1'] = { week: new Date((day - ((day + 3) % 7)) * 864e5).toISOString().slice(0, 10), percent: Math.floor((w.used / start) * 100 + 1e-6) };
      localStorage.setItem('mockfs', JSON.stringify(fs)); localStorage.setItem('mockWeek', JSON.stringify(w));
    }, [week, START, on]);
    const lesson = `${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`;
    const listening = async (page) => { await page.goto(`${BASE}/media/recording/new`); await openComposer(page, 'Make a listening'); return page.getByRole('dialog', { name: 'Make a listening', exact: true }); };
    let d = await listening(p); await d.locator('.ai-credit[title="Uses 1 AI credit"]').first().waitFor();
    must(!(await d.locator('.aw-line').count()), 'The week shows while it is off');
    await p.goto(`${BASE}/settings#set-group-plan`); await p.locator('.set-sec[data-group=plan]').waitFor(); must(!(await p.locator('.set-sec[data-group=plan] .wk-when').count()), 'Settings has the week while it is off');

    // A third used.
    await set(p, { used: 0.38 * START });
    d = await listening(p);
    const line = d.locator('.aw-line'), write = d.getByRole('button', { name: 'Write the script', exact: true });
    await line.getByText('Uses about 2% of this week’s AI.', { exact: false }).waitFor();
    must(!(await d.locator('.ai-credit').count()) && (await d.innerText()).split('2%').length === 2, 'The figure stands on the button too');
    await line.getByRole('link', { name: 'Your AI this week: 38% used. Opens in a new tab', exact: true }).waitFor();
    must(!/credit|\$/i.test(await d.innerText()), 'Credits or money show with the week on');
    await d.getByRole('textbox').first().fill('Two friends plan a trip to Bath'); must(await write.isEnabled(), 'There is room, but the button is off');
    await axe(p, 'An AI window with the week of AI'); await pic(p, '1-window-38');
    await p.goto(`${BASE}/settings#set-group-plan`);
    const use = p.locator('.set-sec[data-group=plan] .wk:has(.wk-when)'); await use.getByText('38% used', { exact: true }).waitFor(); await use.getByText('This week. Starts again on Monday.', { exact: true }).waitFor();
    must((await use.innerText()).replace(/\s+/g, ' ').trim() === 'AI 38% used This week. Starts again on Monday.', 'Settings says more than the bar: ' + await use.innerText());
    await axe(p, 'Settings, the week of AI'); await pic(p, '2-settings');

    // Near the end: a gentle note, and only what fits can start.
    await set(p, { used: 0.84 * START });
    d = await listening(p); await d.locator('.aw-line').getByText('Most of this week’s AI is used. Starts again on Monday.', { exact: false }).waitFor(); await pic(p, '3-window-84');
    // What can't fit is said before anything starts: some of the week left but not enough, more than a whole week, none left.
    const words = await p.evaluate(async () => { const w = await import('/src/ai/week.tsx'), jobs = { taskMake: [12.6, 0], videoScene: [0, 10.44] }, at = (usedPercent) => ({ on: true, usedPercent, jobs });
      return { left: w.stopWords(at(92), ['taskMake']), never: w.stopWords(at(0), [['videoScene', 10]]), five: w.stopFor(at(0), [['videoScene', 5]]), over: w.stopFor(at(100), ['taskMake']), days: ['UTC', 'Europe/Istanbul', 'America/Los_Angeles'].map((z) => w.startsDay(z, Date.parse('2026-12-30T12:00:00Z'))).join(), fits: w.thatFit(at(0), [[['videoScene', 5]], [['videoScene', 5]]]), none: w.stopFor(null, ['taskMake']) }; });
    must(words.left === 'This needs about 13%, and there’s 8% of this week’s AI left. Starts again on Monday.', words.left);
    must(/^This needs more than a whole week’s AI/.test(words.never), words.never); must(words.five === '' && words.over === 'over' && words.fits === 1 && words.none === '' && words.days === 'Monday,Monday,Sunday', JSON.stringify(words));

    // A video scene of ten seconds is more than a whole week: its button is off from the first, and says so.
    await set(p, { used: 0 }); await p.goto(`${BASE}/test/speech/fixture.html?as=teacher&mode=scenes`);
    await p.getByText('This needs more than a whole week’s AI', { exact: false }).waitFor(); must(await p.getByRole('button', { name: 'Make a 10-second scene', exact: true }).isDisabled(), 'A scene that can’t fit can be started');
    must(await p.getByRole('button', { name: 'Make a 5-second scene', exact: true }).isEnabled(), 'A scene that fits can’t be started'); await pic(p, '3b-video-scenes');

    // The end.
    await set(p, { used: START });
    d = await listening(p); await d.getByRole('textbox').first().fill('Two friends plan a trip to Bath');
    await d.locator('.aw-line.is-stop', { hasText: 'You’ve used all of this week’s AI. Starts again on Monday. All your work is safe, and everything that doesn’t use AI still works.' }).waitFor();
    must(await d.getByRole('button', { name: 'Write the script', exact: true }).isDisabled(), 'The button works with nothing left');
    await axe(p, 'An AI window with the week used up'); await pic(p, '4-window-100');
    // The limit all teachers share: nobody's fault, and it says when it is back, though most of their own week is left.
    await set(p, { used: 0.2 * START, monthOut: true });
    d = await listening(p); await d.getByRole('textbox').first().fill('Two friends plan a trip to Bath');
    await d.locator('.aw-line.is-stop').getByText(/^The AI that all teachers share has been used up for this month\. It starts again on \d+ \w+\. All your work is safe, and everything that doesn’t use AI still works\.$/).waitFor();
    must(await d.getByRole('button', { name: 'Write the script', exact: true }).isDisabled(), 'The button works with nothing left for the month');
    await axe(p, 'An AI window with the month used up'); await pic(p, '4b-window-month');
    await p.goto(`${BASE}/settings#set-group-plan`); await p.locator('.set-sec[data-group=plan]').getByText('The AI that all teachers share has been used up for this month.', { exact: false }).waitFor(); await axe(p, 'Settings, the month used up'); await pic(p, '4c-settings-month');
    await set(p, { used: START });
    // Everything else goes on: the lesson opens and is written in.
    await p.goto(lesson); const box = p.locator('.ProseMirror').first(); await box.waitFor(); await box.click(); await p.keyboard.type('Still writing. '); await p.locator('.save-state.saved').waitFor({ state: 'attached' });

    // A phone, dark.
    const phone = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
    const kept = await p.evaluate(() => [{ ...localStorage }, { ...sessionStorage }]);
    await phone.addInitScript(([l, x]) => { for (const k in l) localStorage.setItem(k, l[k]); for (const k in x) sessionStorage.setItem(k, x[k]); localStorage.setItem('ll.theme', 'dark'); }, kept);
    const q = await phone.newPage(); await q.goto(`${BASE}/settings#set-group-plan`); await q.locator('.set-sec[data-group=plan] .wk:has(.wk-when)').getByText('100% used', { exact: true }).waitFor();
    must(await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'The phone page scrolls sideways');
    await axe(q, 'Settings, the week of AI, on a phone in dark'); await pic(q, '5-phone-dark-settings');
    // On a phone Media Editor starts with Record; the window is opened as its own card opens it.
    await q.goto(`${BASE}/media?all`); await q.locator('main').first().waitFor();
    await q.evaluate(async () => (await import('/src/media/make/maker.ts')).openMaker('listening', { into: 'files', classId: 'user:teacher1' }));
    d = q.getByRole('dialog', { name: 'Make a listening', exact: true }); await d.locator('.aw-line.is-stop').waitFor();
    must(await d.evaluate((e) => { const [r, g, b] = getComputedStyle(e).backgroundColor.match(/[\d.]+/g).map(Number); return r + g + b < 200; }), 'The window isn’t dark');
    await axe(q, 'An AI window used up, on a phone in dark'); await pic(q, '6-phone-dark-window'); await phone.close();

    // A learner: simple words, no figures, and their page still works.
    await p.evaluate(() => localStorage.setItem('mockTeachersAiUsed', '1'));
    await p.goto(`${BASE}/test/speech/fixture.html?as=Mia&mode=learner&focus=choice&fakeRtc`);
    await p.getByRole('radio', { name: 'Giving reasons', exact: true }).check(); await p.getByRole('button', { name: 'Start speaking', exact: true }).click();
    await p.getByText('Your teacher’s AI help has run out for this week. Your work is safe. Your teacher can tell you what to do next.').waitFor();
    must(!/%|\$|credit/i.test(await p.locator('#root').innerText()), 'A learner sees a figure'); must(!(await p.locator('.aw-line, .wk').count()), 'A learner sees the teacher’s week');
    await axe(p, 'A learner whose teacher’s week is used up'); await pic(p, '7-learner');
    await p.evaluate(() => localStorage.removeItem('mockTeachersAiUsed'));
    return s;
  },
  'The week of AI: a super admin looks back, sets the amounts and turns it on; one teacher gets an amount of their own': async (b, BASE, axe) => {
    const s = await session(sharp(b), { owner: true }), p = s.p, dir = process.env.AI_WEEK_SHOTS;
    const pic = async (box, name) => { if (dir) { await p.waitForTimeout(400); await box.screenshot({ path: `${dir}/${name}.png` }); } };
    const saved = () => p.evaluate(() => JSON.parse(localStorage.mockfs)['aiWeeklySettings/control']);
    await p.evaluate(() => { const fs = JSON.parse(localStorage.getItem('mockfs') || '{}'); fs['users/week-teacher'] = { role: 'teacher', displayName: 'Week teacher', email: 'week@example.test' }; fs['accounts/week-teacher'] = { plan: 'teacher' }; localStorage.setItem('mockfs', JSON.stringify(fs)); });
    await p.goto(`${BASE}/admin?tab=ai`);
    const panel = p.locator('.hq-panel', { has: p.getByRole('heading', { name: 'Weekly allowance of AI', exact: true }) });
    const teacher = panel.getByRole('textbox', { name: 'Teacher plan, dollars a week', exact: true }); await teacher.waitFor(); must(await teacher.inputValue() === '1.15', 'It doesn’t start at $1.15');
    await panel.getByText('1% is about 1.15¢.', { exact: false }).first().waitFor();
    await panel.getByRole('button', { name: 'Look at the last four weeks', exact: true }).click();
    await panel.getByRole('cell', { name: '$1.48', exact: true }).waitFor(); must(await panel.locator('tbody tr').count() === 4, 'Not four weeks'); must(!(await saved()), 'Looking back changed something'); await pic(panel, '8-super-admin-off');
    // An amount that isn't one can't be saved.
    const save = panel.getByRole('button', { name: 'Save the amounts', exact: true });
    await teacher.fill('lots'); must(await save.isDisabled(), 'Words can be saved as money');
    await teacher.fill('2'); await save.click(); await panel.getByText('Saved.', { exact: false }).waitFor(); must((await saved()).plans.teacher === 2000000 && (await saved()).on === false, 'The amount wasn’t saved');
    await axe(p, 'Super Admin, weekly allowance');
    // Turning it on asks first.
    const sw = panel.getByRole('switch'); await sw.click(); await p.getByRole('dialog').getByRole('button', { name: 'Cancel', exact: true }).click(); must((await saved()).on === false, 'It turned on without a yes');
    const cap = panel.getByRole('textbox', { name: 'Limit for all teachers together, dollars a month', exact: true });
    must(!(await cap.count()), 'The limit can be changed while the week is off'); await panel.getByText('$20 a month', { exact: true }).waitFor(); await panel.getByText('Schwa’s questions have their own limit of $20 a month.', { exact: true }).waitFor();
    const says = async (words, name) => { const box = p.getByRole('dialog'); await box.waitFor(); const said = (await box.innerText()).replace(/\s+/g, ' '); must(said.includes(words), said); if (name) await pic(p, name); };
    await sw.click(); await says('Turn on the weekly allowance? Each teacher gets $1.15 to $2 a week, by plan. The daily limits stop, and teachers see it straight away. The limit for all teachers together goes from $20 to $100 a month.', '8b-super-admin-turn-on');
    await p.getByRole('dialog').getByRole('button', { name: 'Turn it on', exact: true }).click(); await panel.getByText('Teachers use their week.', { exact: false }).waitFor();
    must((await saved()).on === true && (await saved()).monthCapMicroUsd === 100000000, 'It didn’t turn on with its limit'); must(await cap.inputValue() === '100.00', await cap.inputValue());
    // The limit for all teachers together can be changed, and says when it is nearly gone, here and on the Overview.
    await cap.fill('lots'); must(await save.isDisabled(), 'Words can be saved as the limit'); must(!(await panel.locator('.week-near').count()), 'It warns too early'); await panel.getByText('What stays as it was', { exact: true }).click(); await panel.getByText('covers everything that takes from a teacher’s week', { exact: false }).waitFor();
    await cap.fill('50'); await save.click(); await panel.getByText('Saved.', { exact: false }).waitFor(); must((await saved()).monthCapMicroUsd === 50000000 && (await saved()).plans.teacher === 2000000, 'The limit wasn’t saved');
    await p.evaluate(() => localStorage.setItem('mockMonthUsed', '40000000')); await p.goto(`${BASE}/admin?tab=overview`);
    await p.getByText('80% of this month’s AI limit is used', { exact: true }).waitFor(); await p.getByRole('button', { name: 'See the limit', exact: true }).click();
    await panel.locator('.week-near').getByText('80% of this month’s limit is used.', { exact: true }).waitFor(); await axe(p, 'Super Admin, the month’s limit nearly used'); await panel.locator('.week-near').evaluate((e) => e.scrollIntoView({ block: 'center' })); await pic(p, '8c-super-admin-limit');
    // All of it used: it says so, and where to raise it.
    await p.evaluate(() => localStorage.setItem('mockMonthUsed', '49900000')); await p.goto(`${BASE}/admin?tab=overview`);
    await p.getByText('100% of this month’s AI limit is used', { exact: true }).waitFor(); await p.getByText('Making things with AI has stopped for every teacher until 1 ', { exact: false }).waitFor(); await p.getByRole('button', { name: 'Raise the limit', exact: true }).click();
    await panel.locator('.week-near').getByText('This month’s limit is used up.', { exact: true }).waitFor(); await axe(p, 'Super Admin, the month’s limit used up'); await panel.locator('.week-near').evaluate((e) => e.scrollIntoView({ block: 'center' })); await pic(p, '8d-super-admin-limit-used');
    // The day our list of AI prices is good until: nothing at 22 days, then in plain words, and when it has passed.
    await p.evaluate(() => { localStorage.removeItem('mockMonthUsed'); localStorage.setItem('mockPriceDays', '21.9'); }); await p.goto(`${BASE}/admin?tab=overview`); await p.getByText('Newest teachers', { exact: true }).first().waitFor(); await p.waitForTimeout(500);
    must(!(await p.getByText('most AI', { exact: false }).count()), 'The prices are mentioned too early');
    await p.evaluate(() => localStorage.setItem('mockPriceDays', '20.9')); await p.reload(); await p.getByText('21 days until most AI stops', { exact: true }).waitFor(); await p.getByText('making tasks, lessons and pictures with AI stops for everyone unless', { exact: false }).waitFor(); await axe(p, 'Super Admin, AI prices to check'); await pic(p, '8e-super-admin-prices');
    await p.evaluate(() => localStorage.setItem('mockPriceDays', '-1')); await p.reload(); await p.getByText('Most AI has stopped until its prices are checked', { exact: true }).waitFor(); await p.getByRole('button', { name: 'See AI', exact: true }).click();
    await p.evaluate(() => localStorage.removeItem('mockPriceDays')); await p.reload(); await cap.waitFor();
    // An AI model that its company closes: the job is named a month before, then the job moves by itself and the old choice can go.
    const closing = (day) => p.evaluate((now) => { localStorage.setItem('mockAiNow', String(now)); localStorage.setItem('mockAiRouting', JSON.stringify({ version: 3, credentials: {}, routes: { speaking_transcription: 'gpt-4o-transcribe' }, checkedModels: { 'gpt-4o-transcribe': true, 'gpt-transcribe': true } })); }, Date.parse(day + 'T12:00:00Z'));
    await closing('2027-02-01'); await p.goto(`${BASE}/admin?tab=overview`);
    await p.getByText('GPT 4o Transcribe closes on 26 February. You chose it for “Learner conversation transcripts”.', { exact: false }).waitFor(); await axe(p, 'Super Admin, an AI model that closes'); await pic(p, '8f-super-admin-model-closes');
    await p.getByRole('button', { name: 'See AI models', exact: true }).click();
    const job = p.locator('.routing-action-row', { has: p.locator('#routing-model-speaking_transcription') }); await job.getByText('GPT 4o Transcribe closes on 26 February. We stop using it on 19 February.', { exact: true }).waitFor(); await job.evaluate((e) => e.scrollIntoView({ block: 'center' })); await pic(job, '8g-ai-models-closes');
    await closing('2027-02-20'); await p.reload(); await job.getByText('We use GPT Transcribe instead.', { exact: false }).waitFor(); await axe(p, 'AI models, a saved model set aside'); await job.evaluate((e) => e.scrollIntoView({ block: 'center' })); await pic(job, '8h-ai-models-set-aside');
    await job.getByRole('button', { name: 'keep GPT Transcribe', exact: true }).click(); await p.getByText('Learner conversation transcripts now uses GPT Transcribe.', { exact: true }).waitFor(); must(!(await job.getByText('We use GPT Transcribe instead.', { exact: false }).count()), 'The old choice is still there');
    must((await p.evaluate(() => JSON.parse(localStorage.getItem('mockAiRouting')).routes.speaking_transcription)) === undefined, 'The old choice was kept');
    await p.evaluate(() => { localStorage.removeItem('mockAiNow'); localStorage.removeItem('mockAiRouting'); }); await p.goto(`${BASE}/admin?tab=ai`); await cap.waitFor();
    // Off puts back the limit that stood before; on again is 100.
    await sw.click(); await says('The limit for all teachers together goes from $50 back to $20 a month.'); await p.getByRole('dialog').getByRole('button', { name: 'Turn it off', exact: true }).click(); await panel.getByText('$20 a month', { exact: true }).waitFor();
    must((await saved()).on === false && (await saved()).monthCapMicroUsd === undefined, 'Turning it off left the limit');
    await sw.click(); await p.getByRole('dialog').getByRole('button', { name: 'Turn it on', exact: true }).click(); await cap.waitFor(); must((await saved()).monthCapMicroUsd === 100000000, 'On again isn’t 100');
    // One teacher: this week, an amount of their own, and a feature off. No daily counts.
    await p.getByRole('button', { name: 'AI allowances for a teacher', exact: true }).click(); await p.getByRole('option').filter({ hasText: 'Week teacher' }).click();
    const own = p.locator('.week-own'); await own.getByText('$0.46 of $2.00, 23%', { exact: false }).waitFor(); must(!(await p.getByText('Default (', { exact: false }).count()), 'The daily limits are still offered');
    await own.locator('summary').click(); await own.locator('li', { hasText: 'Lesson plans' }).getByText('$0.30', { exact: true }).waitFor();
    await own.getByRole('checkbox', { name: 'An amount of their own', exact: true }).check(); must((await own.getByRole('checkbox', { name: 'An amount of their own', exact: true }).boundingBox()).width <= 24, 'The tick box is stretched'); await own.getByRole('textbox', { name: 'This teacher’s amount, dollars a week', exact: true }).fill('4.50');
    const songs = p.getByRole('switch', { name: 'Songs for this teacher', exact: true }); await songs.click(); must(await songs.getAttribute('aria-checked') === 'false', 'Songs didn’t turn off');
    await p.getByRole('button', { name: 'Save AI allowances', exact: true }).click(); await p.getByText('These allowances apply from the next request.', { exact: true }).waitFor();
    const one = await p.evaluate(() => JSON.parse(localStorage.mockfs)['aiAllowances/week-teacher']); must(one.weeklyMicroUsd === 4500000 && one.limits.song === 0, JSON.stringify(one));
    await own.getByText('$0.46 of $4.50, 10%', { exact: false }).waitFor(); await axe(p, 'Super Admin, one teacher’s week'); await own.evaluate((e) => e.scrollIntoView({ block: 'center' })); await pic(p, '9-super-admin-teacher');
    return s;
  },
});
