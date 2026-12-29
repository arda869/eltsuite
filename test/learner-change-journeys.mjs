// A learner's name changes, and they move to another class, as a teacher does it and as the learner signs in after.
export const learnerChangeJourneys = ({ session, BASE }) => {
  const want = (ok, say) => { if (!ok) throw Error(say); };
  const seed = (s, extra = '') => s.p.evaluate(async ({ classId, itemId, extra }) => {
    const { createClass } = await import('/src/lib/classes.ts');
    const made = await createClass('teacher1', { name: 'B1 Evening', level: 'B1', ages: 'adults', themeColor: 'sage' });
    const id = typeof made === 'string' ? made : made.id;
    const fs = JSON.parse(localStorage.mockfs), [lid, leo] = Object.entries(fs).filter(([k]) => k.startsWith(`classes/${classId}/learners/`)).map(([k, v]) => [k.split('/')[3], v]).find(([, v]) => v.displayName === 'Leo Wong');
    fs['chats/leo'] = { kind: 'dm', classId, members: ['teacher1', lid], names: { teacher1: 'Arda', [lid]: 'Leo Wong' }, roles: { teacher1: 'teacher', [lid]: 'learner' }, createdBy: 'teacher1', at: 1, lastAt: 2, last: { by: lid, name: 'Leo Wong', text: 'Thank you' } };
    const task = Object.keys(fs).find((k) => k.startsWith(`classes/${classId}/items/${itemId}/tasks/`) && k.split('/').length === 6).split('/')[5];
    fs[`classes/${classId}/answers/${task}_${leo.authUid}`] = { learnerUid: leo.authUid, learnerId: lid, itemId, taskId: task, responses: { q1: 'x' }, results: { q1: true }, checked: true, score: 3, total: 4, updatedAt: { __ts: Date.now() - 6e5 } };
    if (extra === 'exam') { fs[`classes/${classId}/items/${itemId}`] = { ...fs[`classes/${classId}/items/${itemId}`], type: 'exam', exam: {}, title: 'Unit 3 test' }; fs[`classes/${classId}/examRuns/i_${itemId}_${leo.authUid}`] = { uid: leo.authUid, scope: 'i_' + itemId, startMs: Date.now() - 6e4, submittedMs: null }; }
    localStorage.mockfs = JSON.stringify(fs);
    return { to: id, code: fs[`classes/${id}`].classCode, was: fs[`classes/${classId}`].classCode, lid, uid: leo.authUid };
  }, { ...s.demo, extra });
  const store = (s) => s.p.evaluate(() => JSON.parse(localStorage.mockfs));
  const list = async (s) => { await s.p.goto(`${BASE}/class/${s.demo.classId}?tab=learners`); await s.p.locator('.lr-row').first().waitFor(); };
  const row = (s, name) => s.p.locator('.lr-row').filter({ hasText: name });
  const menu = async (s, name, item) => { await s.p.getByRole('button', { name: `More for ${name}` }).click(); await s.p.getByRole('menuitem', { name: item }).click(); };
  const signIn = async (s, code, name, pin) => {
    await s.p.evaluate(() => { sessionStorage.removeItem('mockuid'); localStorage.removeItem('mockuid'); });
    await s.p.goto(`${BASE}/join?code=${code}`);
    await s.p.getByLabel('Your name').fill(name); await s.p.getByLabel('PIN digit 1').click(); await s.p.keyboard.type(pin); await s.p.keyboard.press('Enter');
  };

  return {
    'Learners: a new name shows everywhere and signs them in, and two can’t have the same one': async (b) => {
      const s = await session(b), p = s.p, d = await seed(s), pin = s.demo.pins.find((x) => x.name === 'Leo Wong').pin;
      await list(s);
      // Right-click has the same menu.
      await row(s, 'Leo Wong').click({ button: 'right' }); await p.getByRole('menuitem', { name: 'Change the name…' }).click();
      const win = p.getByRole('dialog', { name: 'Change Leo Wong’s name' }), box = win.getByLabel('Name', { exact: true });
      await win.getByText('Their PIN and their work stay the same.', { exact: false }).waitFor();
      want(await box.evaluate((e) => document.activeElement === e), 'The name does not have the cursor.');
      await box.fill('mia chan'); await p.keyboard.press('Enter');
      await win.getByRole('alert').filter({ hasText: 'already a learner called mia chan' }).waitFor();
      await box.fill('Leon Wang'); await p.evaluate(() => sessionStorage.setItem('mockLearnerOffline', '1')); await p.keyboard.press('Enter');
      await win.getByRole('alert').filter({ hasText: 'We couldn’t change the name' }).waitFor(); want(await box.inputValue() === 'Leon Wang', 'What was typed is gone.');
      await p.evaluate(() => sessionStorage.removeItem('mockLearnerOffline')); await win.getByRole('button', { name: 'Save' }).click();
      await win.waitFor({ state: 'detached' }); await row(s, 'Leon Wang').waitFor(); want(!await row(s, 'Leo Wong').count(), 'The old name is still in the list.');
      const fs = await store(s); want(fs['chats/leo'].names[d.lid] === 'Leon Wang' && fs['users/' + d.uid].displayName === 'Leon Wang', 'The chat or their own record has the old name.');
      await p.goto(`${BASE}/class/${s.demo.classId}?tab=reports`); await p.getByRole('button', { name: 'Leon Wang', exact: true }).first().waitFor();
      await signIn(s, d.was, 'leon wang', pin); await p.getByText('Demo class').first().waitFor();
      s.errors.splice(0, s.errors.length, ...s.errors.filter((e) => !/internal/.test(e)));
      return s;
    },
    'Learners: moved to another class with a new PIN, their work stays, and only the new class signs them in': async (b) => {
      const s = await session(b), p = s.p, d = await seed(s), old = s.demo.pins.find((x) => x.name === 'Leo Wong').pin;
      await list(s); await menu(s, 'Leo Wong', 'Move to another class…');
      const win = p.getByRole('dialog', { name: 'Move Leo Wong to another class' });
      for (const words of ['Their work so far stays in Demo class', 'They can’t sign in to Demo class any more. They get a new class code and a new PIN']) await win.getByText(words, { exact: false }).waitFor();
      await win.getByRole('button', { name: 'Move Leo' }).click();
      const done = p.getByRole('dialog', { name: 'Leo Wong is in B1 Evening' }); await done.waitFor();
      await done.getByText(d.code, { exact: true }).waitFor();
      const pin = await done.locator('.lr-pins b').innerText(); want(/^\d{4}$/.test(pin), 'No new PIN: ' + pin);
      await done.getByRole('button', { name: 'Done' }).click();
      // Their work is still in the old class, by name, on a page that says where they went.
      const left = p.getByRole('region', { name: 'Moved to another class' }); await left.getByText('Moved to B1 Evening', { exact: false }).waitFor();
      await left.getByRole('button', { name: 'Leo Wong' }).click(); await p.getByText('Moved to B1 Evening. This is their work in Demo class.').waitFor();
      want(!await p.getByRole('button', { name: 'As Leo' }).count(), 'A moved learner’s page offers to sign in as them.');
      await p.goto(`${BASE}/class/${s.demo.classId}?tab=reports`); await p.locator('tr').filter({ hasText: 'Leo Wong' }).filter({ hasText: 'moved' }).first().waitFor();
      const fs = await store(s); want(Object.keys(fs).some((k) => k.startsWith(`classes/${s.demo.classId}/answers/`) && k.endsWith(d.uid)), 'Their answers are gone.');
      await p.goto(`${BASE}/class/${d.to}?tab=learners`); await row(s, 'Leo Wong').waitFor();
      await signIn(s, d.was, 'Leo Wong', old); await p.getByText('We couldn’t', { exact: false }).or(p.getByText('doesn’t', { exact: false })).or(p.getByRole('alert')).first().waitFor(); want(new URL(p.url()).pathname === '/join', 'The old class code still signs them in.');
      await signIn(s, d.code, 'Leo Wong', pin); await p.getByText('B1 Evening').first().waitFor();
      s.errors.splice(0, s.errors.length, ...s.errors.filter((e) => !/find that class code/.test(e)));
      return s;
    },
    'Learners: nobody moves in the middle of an exam or into a class with their name, and a lost connection says so': async (b) => {
      const s = await session(b), p = s.p, d = await seed(s, 'exam');
      const win = p.getByRole('dialog', { name: 'Move Leo Wong to another class' }), here = async () => { const fs = await store(s); want(fs[`classes/${s.demo.classId}/learners/${d.lid}`] && !fs[`classes/${d.to}/learners/${d.lid}`], 'They moved.'); };
      const change = (fn, arg) => p.evaluate(fn, arg);
      await list(s); await menu(s, 'Leo Wong', 'Move to another class…'); await win.getByRole('button', { name: 'Move Leo' }).click();
      await win.getByRole('alert').filter({ hasText: 'Leo has started “Unit 3 test” and hasn’t handed it in' }).waitFor(); await here();
      await change(({ classId, itemId, to }) => { const fs = JSON.parse(localStorage.mockfs); fs[`classes/${classId}/items/${itemId}`].locked = true; const code = fs['classes/' + to].classCode; fs['classCodes/' + code].roster = [{ id: 'other', name: 'leo wong' }]; localStorage.mockfs = JSON.stringify(fs); }, { ...s.demo, to: d.to });
      await win.getByRole('button', { name: 'Move Leo' }).click(); await win.getByRole('alert').filter({ hasText: 'already a learner called Leo Wong in B1 Evening' }).waitFor(); await here();
      await change(({ to }) => { const fs = JSON.parse(localStorage.mockfs); fs['classCodes/' + fs['classes/' + to].classCode].roster = []; localStorage.mockfs = JSON.stringify(fs); sessionStorage.setItem('mockLearnerOffline', '1'); }, d);
      await win.getByRole('button', { name: 'Move Leo' }).click(); await win.getByRole('alert').filter({ hasText: 'We couldn’t move Leo' }).waitFor(); await here();
      await change(() => sessionStorage.removeItem('mockLearnerOffline')); await win.getByRole('button', { name: 'Move Leo' }).click();
      await p.getByRole('dialog', { name: 'Leo Wong is in B1 Evening' }).waitFor();
      s.errors.splice(0, s.errors.length, ...s.errors.filter((e) => !/handed it in|already a learner|internal/.test(e)));
      return s;
    },
  };
};
