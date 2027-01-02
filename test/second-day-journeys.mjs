// What a teacher found in a day of live lessons: a Teach live that only opened the editor, learners left behind when the
// lesson changed, groups that stayed as they were, a half-done task closed by one press, and buttons that moved.
const need = (ok, what) => { if (!ok) throw new Error(what); };

export const secondDayJourneys = ({ session, BASE }) => {
  const learner = async (s, name = 'Mia') => {
    const m = await s.ctx.newPage();
    await m.goto(`${BASE}/dev.html?as=${name}`);
    await m.waitForFunction(() => !!window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')));
    return m;
  };
  const fs = (p, change, arg) => p.evaluate(([body, arg]) => { const f = JSON.parse(localStorage.mockfs); const out = new Function('f', 'arg', body)(f, arg); localStorage.mockfs = JSON.stringify(f); return out; }, [change, arg]);
  const live = (p, c) => p.evaluate((c) => JSON.parse(localStorage.mockfs)[`classes/${c}/live/state`], c);
  const sync = (p) => p.locator('.tb-sync');
  const end = async (p) => { await p.getByRole('button', { name: 'End the lesson', exact: true }).first().click(); await p.getByRole('dialog').getByRole('button', { name: 'End the lesson' }).click({ timeout: 2500 }).catch(() => {}); await sync(p).waitFor({ state: 'detached' }); };
  const shot = (p, name) => (process.env.PICTURES ? p.screenshot({ path: process.env.PICTURES + name + '.png' }) : null);
  const on = (m, t) => m.locator('.task-title').filter({ hasText: t }).waitFor({ timeout: 60000 });
  /** A second lesson in the class, with the same tasks. */
  const second = (p, d, title) => fs(p, `const from = 'classes/' + arg.c + '/items/' + arg.i, to = from + 'two';
    for (const [k, v] of Object.entries(f)) if (k === from || k.startsWith(from + '/')) f[to + k.slice(from.length)] = JSON.parse(JSON.stringify(v));
    f[to] = { ...f[to], title: arg.title, order: (f[to].order ?? 0) + 1 }; return arg.i + 'two';`, { c: d.classId, i: d.itemId, title });

  return {
    'Second day: Teach live on Home starts the lesson, and a lesson just taught is no longer the next one': async (b) => {
      const s = await session(b), { p, demo: d } = s, two = await second(p, d, 'Past plans');
      // The class’s times come in after the lesson, as on a slow connection.
      await p.goto(BASE); const card = p.locator('.hm-said'); await card.getByText('Present perfect: experiences').waitFor({ timeout: 60000 }); await p.locator('.hm-cardin em').getByText('Present perfect: experiences').waitFor();
      await p.evaluate(() => sessionStorage.setItem('mockfs-faults', JSON.stringify([{ op: 'listen', path: 'sessions', count: 3, delay: 4000 }])));
      await card.getByRole('button', { name: 'Teach live' }).click(); await sync(p).waitFor({ timeout: 20000 });
      need((await live(p, d.classId)).itemId === d.itemId, 'Another lesson started'); await shot(p, 'b-home-teach-live');
      // Taught for some minutes, and ended.
      await fs(p, `const l = f['classes/' + arg + '/live/state']; l.startedAt = { __ts: Date.now() - 20 * 60000 };`, d.classId); await end(p);
      await p.goto(BASE); await p.locator('.hm-said').getByText('Past plans').waitFor({ timeout: 30000 });
      const last = p.locator('.cw-last').getByRole('link', { name: 'Present perfect: experiences' });
      await p.goto(`${BASE}/class/${d.classId}`); await p.locator('.ch-next').getByText('Past plans').waitFor({ timeout: 30000 }); await last.waitFor();
      await shot(p, 'b-after-the-lesson');
      // Its recap is one press away, and the learner's own leads back to the tasks.
      await p.locator('.cw-last').getByRole('button', { name: 'Lesson recap…' }).click(); const recap = p.getByRole('dialog', { name: 'Lesson recap' }); await recap.getByRole('button', { name: 'Share with everyone' }).click(); await recap.getByText(/^Shared with \d+ learners?\.$|^Everyone can read theirs\.$/).first().waitFor({ timeout: 20000 }); await recap.getByRole('button', { name: 'Close' }).first().click();
      const m = await learner(s); await m.goto(`${BASE}/recap/${d.itemId}`); await m.locator('.recap-did').getByRole('link', { name: 'Notice the rule' }).click(); await on(m, 'Notice the rule'); await m.close();
      // A new lesson is offered the class's next time that has none.
      await p.getByRole('button', { name: 'Add', exact: true }).click(); await p.getByRole('menuitem', { name: /^Online/ }).first().click(); const box = p.getByRole('dialog'); await box.getByRole('button', { name: 'Cancel' }).waitFor(); await shot(p, 'b-add-a-lesson'); await box.getByRole('button', { name: 'Cancel' }).click();
      // Another one started by mistake, and ended at once, takes nothing away.
      await p.goto(`${BASE}/class/${d.classId}/lesson/${two}?teach=1`); await sync(p).waitFor({ timeout: 20000 }); await end(p);
      await p.goto(`${BASE}/class/${d.classId}`); await last.waitFor({ timeout: 30000 }); await p.locator('.ch-next').getByText('Past plans').waitFor();
      return s;
    },
    'Second day: the class goes along when the teacher starts another lesson, and comes back to one that starts again': async (b) => {
      const s = await session(b), { p, demo: d } = s, two = await second(p, d, 'Past plans');
      await p.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?teach=1`); await sync(p).waitFor({ timeout: 30000 });
      await p.locator('.task-list').getByText('Your experiences').first().click();
      const m = await learner(s); await m.goto(`${BASE}/learn/${d.itemId}`); await on(m, 'Your experiences');
      await m.locator('textarea').first().click(); await m.keyboard.type('I have been to');
      await p.goto(`${BASE}/class/${d.classId}/lesson/${two}?teach=1`); await sync(p).waitFor({ timeout: 30000 });
      await m.getByText('Your teacher has started another lesson: “Past plans”.').first().waitFor({ timeout: 20000 }); await shot(m, 'b-another-lesson');
      await m.waitForURL((u) => u.pathname.endsWith(two)); await m.locator('.sync-banner').waitFor(); need(!(await m.getByText('The lesson is over').count()), 'She reads that the lesson is over');
      need(await fs(p, `return Object.entries(f).some(([k, a]) => k.startsWith('classes/' + arg.c + '/answers/') && a.itemId === arg.i && /I have been to/.test(JSON.stringify(a.responses)))`, { c: d.classId, i: d.itemId }), 'What she was writing is gone');
      // Follow me off: the next lesson has it off too, and she still goes along.
      await sync(p).click(); await sync(p).getByText('Follow me: off').waitFor();
      await p.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?teach=1`); await sync(p).getByText('Follow me: off').waitFor({ timeout: 30000 }); await m.waitForURL((u) => u.pathname.endsWith(d.itemId), { timeout: 20000 });
      // Ended and started again: the page that says so gives way, after a reload too.
      const over = m.getByRole('heading', { name: 'The lesson is over, Mia' });
      await end(p); await over.waitFor({ timeout: 30000 }); await m.reload(); await over.waitFor({ timeout: 30000 });
      await p.getByRole('button', { name: 'Teach live', exact: true }).first().click(); await sync(p).waitFor(); await m.locator('.task-frame .task-title').waitFor({ timeout: 20000 }); need(!(await m.locator('.le').count()), 'She stays on the end of the lesson');
      await m.close(); return s;
    },
    'Second day: Use in this lesson changes the groups of the task on screen, and a learner reads where their own words are': async (b) => {
      const s = await session(b), { p, demo: d } = s;
      const ids = await fs(p, `return Object.entries(f).filter(([k]) => k.startsWith('classes/' + arg + '/members/')).map(([k, v]) => ({ id: v.learnerId, name: v.displayName ?? v.name }))`, d.classId);
      const id = (n) => ids.find((x) => x.name?.startsWith(n))?.id; need(id('Mia') && id('Ken') && id('Sara') && id('Leo'), 'No learners: ' + JSON.stringify(ids));
      await fs(p, `const C = 'classes/' + arg.c + '/groupSets/'; for (const k of Object.keys(f)) if (k.startsWith(C)) delete f[k];
        f[C + 'one'] = { name: 'First pairs', order: 1, createdAt: { __ts: 1 }, groups: [{ id: 'a1', name: 'Pair 1', members: [arg.m, arg.k] }, { id: 'a2', name: 'Pair 2', members: [arg.s, arg.l] }] };
        f[C + 'two'] = { name: 'New pairs', order: 2, createdAt: { __ts: 2 }, groups: [{ id: 'b1', name: 'Pair 1', members: [arg.m, arg.s] }, { id: 'b2', name: 'Pair 2', members: [arg.k, arg.l] }] };`, { c: d.classId, m: id('Mia'), k: id('Ken'), s: id('Sara'), l: id('Leo') });
      await p.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?teach=1`); await sync(p).waitFor({ timeout: 30000 });
      await p.locator('.task-list').getByText('Your experiences').first().click();
      const way = async (name) => { await p.locator('.cp-way .tp-pick').click(); await p.locator('.cp-way').getByRole('radio', { name }).click(); await p.keyboard.press('Escape'); };
      await way(/^On their own/);
      const m = await learner(s), k = await learner(s, 'Ken'), sara = await learner(s, 'Sara');
      for (const x of [m, k, sara]) { await x.goto(`${BASE}/learn/${d.itemId}`); await on(x, 'Your experiences'); }
      const text = m.locator('textarea').first(), reads = (x, words) => x.waitForFunction((w) => document.querySelector('textarea')?.value === w, words, { timeout: 60000 });
      await text.fill('I have climbed a mountain.');
      const row = p.locator('.lg-row').filter({ hasText: 'Mia' }).first(); await row.locator('.lg-tomark').getByText('Writing', { exact: true }).waitFor({ timeout: 20000 });
      await m.evaluate(() => { window.ownKept = []; new MutationObserver(() => { const x = document.querySelector('.own-kept')?.innerText; if (x && window.ownKept.at(-1) !== x) window.ownKept.push(x); }).observe(document.body, { subtree: true, childList: true, characterData: true }); });
      await p.waitForTimeout(1500); await way(/^Pairs or groups/);
      await m.getByText(/^You’re working with .+ now\. What you wrote before is saved\. You’ll see it here again after the lesson\.$/).waitFor({ timeout: 60000 }); await reads(m, ''); await shot(m, 'b-own-words-kept');
      // The screens of a group change one after another. Nobody is named until they are all there, so one name alone is never read.
      await m.locator('.own-kept').filter({ hasText: 'Ken' }).waitFor({ timeout: 60000 }).catch(() => {}); const say = await m.locator('.own-kept').innerText(); need(/Ken/.test(say), 'It doesn’t say who with: ' + say);
      const said = await m.evaluate(() => window.ownKept); need(said.every((x) => /your group/.test(x) || x === said.at(-1)), 'It names them one after another: ' + said.join(' / '));
      await text.fill('We have both been to Rome.'); await reads(k, 'We have both been to Rome.');
      // Other pairs, for the task that is on the screen now.
      await p.getByRole('tab', { name: 'Tools' }).click(); await p.getByRole('button', { name: 'Groups', exact: true }).click(); const box = p.getByRole('dialog', { name: 'Groups' });
      await box.locator('.gd-set').filter({ hasText: 'First pairs' }).getByText('in use').waitFor(); await box.locator('.gd-set').filter({ hasText: 'New pairs' }).click(); await box.getByRole('button', { name: 'Use in this lesson' }).click(); await box.getByRole('button', { name: 'In use', exact: true }).waitFor(); await shot(p, 'b-groups-in-use');
      await p.keyboard.press('Escape'); await reads(m, ''); await text.fill('We have never been to Japan.'); await reads(sara, 'We have never been to Japan.');
      // After the lesson her own first words are there.
      await end(p); await m.goto(`${BASE}/learn/${d.itemId}`); await m.locator('.task-list').getByText('Your experiences').first().click(); await on(m, 'Your experiences'); await reads(m, 'I have climbed a mountain.');
      for (const x of [m, k, sara]) await x.close(); return s;
    },
    'Second day: Check answers asks first when questions are empty, and going back is the easy way': async (b) => {
      const s = await session(b), { demo: d } = s, m = await learner(s);
      await m.goto(`${BASE}/learn/${d.itemId}`); await m.locator('.task-list').getByText('Notice the rule').first().click(); await on(m, 'Notice the rule');
      await m.locator('.gap-input').first().fill('have been'); const check = m.getByRole('button', { name: 'Check answers' }); await check.click();
      const foot = m.locator('.frame-foot'); await foot.getByText(/3 not answered\. Check now\?/).waitFor(); await shot(m, 'b-empty-questions');
      need(!(await m.locator('.gap-result').count()), 'It was checked without asking');
      const back = foot.getByRole('button', { name: 'Go back' }); need(/primary/.test(await back.getAttribute('class')), 'Going back isn’t the main button'); await back.click();
      await m.waitForFunction(() => !!document.activeElement?.closest('[data-missing]'), null, { timeout: 5000 });
      await check.click(); await foot.getByRole('button', { name: 'Check now' }).click(); await m.locator('.gap-result').first().waitFor();
      await m.close(); return s;
    },
    'Second day: the buttons of a live lesson never move from task to task, and notes stay in sight while you write them': async (b) => {
      const s = await session(b), { p, demo: d } = s;
      await p.setViewportSize({ width: 1366, height: 768 }); await p.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?teach=1`); await sync(p).waitFor({ timeout: 30000 });
      const next = p.locator('.task-frame .nav-arrow').last(), at = []; await next.waitFor(); await p.waitForTimeout(1500);
      for (let i = 0; i < 5; i++) { const r = await next.boundingBox(); at.push(`${Math.round(r.x)}, ${Math.round(r.y)}`); await next.click(); await p.waitForTimeout(1200); }
      need(new Set(at).size === 1, 'The next button moves: ' + at.join(' · '));
      await p.locator('.task-list').getByText('Notice the rule').first().click(); await p.waitForTimeout(800); if (!(await p.locator('.pn').count())) await p.locator('.pn-closed').click();
      await p.locator('.pn-read').getByText(/finished time/).click(); await p.locator('.pn .ProseMirror').waitFor(); await shot(p, 'b-notes-while-teaching');
      need(await p.locator('.pn').evaluate((pane) => { const r = pane.getBoundingClientRect(), t = pane.querySelector('.ProseMirror p').getBoundingClientRect(), tools = pane.querySelector('.notes-tools').getBoundingClientRect(); return t.top >= tools.bottom - 1 && t.top + 16 <= r.bottom; }), 'The note can’t be seen while it is written');
      await p.locator('.pn').getByRole('button', { name: 'Done' }).click(); await p.locator('.pn-read').waitFor();
      // No two lines stand together in the menus.
      await p.getByRole('tab', { name: 'Tools' }).click(); need(!(await p.locator('.menu-sep').evaluateAll((els) => els.filter((e) => e.offsetHeight && e.nextElementSibling?.matches('.menu-sep') && e.nextElementSibling.offsetHeight).length)), 'Two lines stand together in Tools');
      return s;
    },
  };
};
