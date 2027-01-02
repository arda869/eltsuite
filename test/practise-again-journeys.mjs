// “What to practise again” in one lesson's results: from what learners answered to a practice task in a lesson.
const NAMES = ['Mia Chan', 'Leo Wong', 'Sara Lee', 'Ken Ho', 'Ana Silva', 'Tom Baker', 'Elif Demir', 'Pablo Ruiz', 'Yuki Tanaka', 'Nora Weiss', 'Omar Haddad', 'Lucía Pérez'];
// question before, after, the right answer, and what each learner wrote ('' is the right answer)
const ROWS = [
  ['Yesterday we ', ' to the market by bus.', 'went', ['goed', 'goed', 'go', '', 'goed', '', 'go', 'goed', '', 'were', '', '']],
  ['She didn’t ', ' her passport at the airport.', 'have', ['had', 'had', 'had', 'had', '', 'had', '', 'had', 'has', '', '', 'had']],
  ['What time did they ', ' home?', 'get', ['got', '', 'got', 'got', '', '', 'got', '', '', 'getted', '', '']],
  ['I ', ' a postcard to my cousin.', 'sent', ['sended', '', '', 'send', '', 'sended', '', '', '', '', '', '']],
  ['The hotel ', ' very comfortable.', 'was', ['were', '', '', '', '', '', '', '', '', '', '', '']],
  ['We ', ' fresh fish by the sea.', 'ate', ['', 'eated', '', '', 'eated', '', '', 'eat', '', '', '', '']],
];
/** A lesson taught to twelve learners, another lesson with no answers, and AI switched on. */
export const seedPractise = (p, demo) => p.evaluate(({ demo: { classId, itemId }, NAMES, ROWS }) => {
  const fs = JSON.parse(localStorage.getItem('mockfs')), root = `classes/${classId}`;
  for (const k of Object.keys(fs)) if (k.startsWith(`${root}/learners/`) || k.startsWith(`${root}/answers/`) || k.startsWith(`${root}/items/`) || k.startsWith(`${root}/feedbackChecks/`)) delete fs[k];
  fs['aiPilot/teacher1'] = { enabled: true };
  fs[root] = { ...fs[root], name: 'B1 Evening', level: 'B1' };
  const para = (...content) => ({ type: 'paragraph', content }), text = (t) => ({ type: 'text', text: t });
  fs[`${root}/items/${itemId}`] = { type: 'lesson', title: 'A trip to remember', topicId: null, order: 0, hidden: false, locked: false, taskCount: 1 };
  fs[`${root}/items/later`] = { type: 'lesson', title: 'Plans for the summer', topicId: null, order: 1, hidden: false, locked: false, taskCount: 1 };
  const task = (id, item, title, instructions, content, key) => { fs[`${root}/items/${item}/tasks/${id}`] = { kind: 'task', title, instructions, content: { type: 'doc', content }, order: 0, hidden: false, locked: false }; fs[`${root}/items/${item}/tasks/${id}/private/key`] = key; };
  task('trip', itemId, 'A weekend by the sea', 'Complete the sentences with the correct form of the verb.', ROWS.map(([a, b], i) => para(text(a), { type: 'gap', attrs: { id: 'g' + i } }, text(b))), Object.fromEntries(ROWS.map((r, i) => ['g' + i, { kind: 'gap', answers: [r[2]] }])));
  task('plans', 'later', 'Your plans', 'Complete the sentence.', [para(text('Next summer I '), { type: 'gap', attrs: { id: 'n1' } }, text(' my friends in Porto.'))], { n1: { kind: 'gap', answers: ['am visiting'] } });
  NAMES.forEach((displayName, n) => {
    const uid = 'pa-u' + n, id = 'pa-l' + n;
    fs[`${root}/learners/${id}`] = { displayName, authUid: uid, teacherUid: 'teacher1' };
    // The last one hasn't checked their answers yet.
    const right = ROWS.filter((r) => !r[3][n]).length;
    fs[`${root}/answers/trip_${uid}`] = { itemId, taskId: 'trip', learnerId: id, learnerUid: uid, checked: n < 11, responses: Object.fromEntries(ROWS.map((r, i) => ['g' + i, r[3][n] || r[2]])), ...(n < 11 ? { score: right, total: ROWS.length, submittedAt: Date.now() - 3600_000 } : {}) };
  });
  const talk = (n, mistakes) => { fs[`${root}/feedbackChecks/talk_${n}`] = { kind: 'talk', taskKey: 'talk_a1', title: 'Tell me about a trip', uid: 'pa-u' + n, name: NAMES[n], itemId, at: 1, givenAt: 2, state: 'given', draft: {}, mistakes: mistakes.map(([quote, fix]) => ({ label: 'Articles', quote, fix, line: quote })) }; };
  talk(1, [['we stayed in small hotel', 'we stayed in a small hotel']]); talk(4, [['I like the nature', 'I like nature']]); talk(6, [['it was good idea', 'it was a good idea']]); talk(8, []);
  localStorage.setItem('mockfs', JSON.stringify(fs));
}, { demo, NAMES, ROWS });
/** The lesson's results, from its own row in the class. */
export const openResults = async (p, BASE, classId, title) => {
  await p.goto(`${BASE}/class/${classId}`);
  await p.getByRole('tab', { name: 'Reports' }).or(p.getByRole('link', { name: 'Reports' })).or(p.getByRole('button', { name: 'Reports' })).first().click();
  await p.locator('.rp-results').getByRole('button', { name: new RegExp(title) }).first().click();
};

export const practiseJourneys = ({ session, axe, BASE, out }) => ({
  'What to practise again: what most learners got wrong becomes a practice task, in this lesson or another one': async (b) => {
    const s = await session(b), p = s.p, { classId, itemId } = s.demo, want = (ok, say) => { if (!ok) throw Error(say); };
    await seedPractise(p, s.demo);
    await openResults(p, BASE, classId, 'A trip to remember');
    const list = p.getByRole('region', { name: 'What to practise again' }), rows = list.locator('ol > li');
    await rows.first().waitFor();
    const words = await rows.allInnerTexts();
    want(/Yesterday we ____ to the market/.test(words[0]) && /7 of 11 learners/.test(words[0]) && /went/.test(words[0]) && /goed \(4\)\s+Accept this answer\s+go \(2\)\s+Accept this answer\s+were \(1\)\s+Accept this answer/.test(words[0]), 'The first is: ' + words[0]);
    want(/She didn’t ____/.test(words[1]) && /had \(6\)\s+Accept this answer\s+has \(1\)\s+Accept this answer/.test(words[1]), 'The second is: ' + words[1]);
    want(!words.some((w) => /The hotel/.test(w)), 'One learner’s mistake is in the class’s list');
    const talk = words.find((w) => /Articles/.test(w)); want(/3 of 4/.test(talk ?? '') && /From the feedback you sent/.test(talk), 'Feedback sent: ' + talk);
    want(!words.some((w) => /Mia|Leo|Ana/.test(w)), 'The list names a learner');
    await axe(p, 'What to practise again', out);
    // The top few are ticked. Take one out and add another, with the keyboard.
    const ticks = list.getByRole('checkbox'), make = list.getByRole('button', { name: /^Make a practice task/ });
    want(await ticks.nth(0).isChecked() && !(await ticks.last().isChecked()), 'The top ones are not ticked');
    for (const t of await ticks.all()) if (await t.isChecked()) await t.uncheck();
    want(await make.isDisabled(), 'Practice can be made from nothing');
    await ticks.nth(0).focus(); await p.keyboard.press('Space'); await ticks.nth(1).check();
    await make.click();
    const win = p.getByRole('dialog', { name: 'Make a practice task with AI' });
    await win.getByText('A weekend away').waitFor();
    const sent = await p.evaluate(() => JSON.parse(localStorage.getItem('mockPractice')));
    want(sent.mode === 'practice' && sent.points.length === 2 && sent.points[0].answer === 'went' && !/Mia|Leo|email/.test(JSON.stringify(sent.points)), 'Sent: ' + JSON.stringify(sent.points));
    const tasks = (item) => p.evaluate((at) => Object.keys(JSON.parse(localStorage.getItem('mockfs'))).filter((k) => k.startsWith(at) && !k.slice(at.length).includes('/')).map((k) => k.slice(at.length)), `classes/${classId}/items/${item}/tasks/`);
    want((await tasks(itemId)).length === 1, 'The draft is in the lesson before it was added');
    await axe(p, 'The practice draft', out);
    // Closed and asked for again with the same choice, the same draft opens: nothing is made or paid for twice.
    await win.getByRole('button', { name: 'Close' }).first().click(); await win.waitFor({ state: 'detached' });
    await p.evaluate(() => localStorage.removeItem('mockPractice'));
    await make.click(); await win.getByText('A weekend away').waitFor();
    want(!(await p.evaluate(() => localStorage.getItem('mockPractice'))), 'The same choice made a second draft');
    await win.getByRole('button', { name: 'Add to this lesson', exact: true }).click(); await win.waitFor({ state: 'detached' });
    want((await tasks(itemId)).length === 2, 'The practice is not in the lesson');
    // Another lesson of the class.
    await make.click(); await win.getByText('A weekend away').waitFor();
    await win.getByRole('button', { name: 'Add to another lesson…' }).click();
    const add = p.getByRole('dialog', { name: 'Add to a lesson' });
    await add.getByRole('radio', { name: /Plans for the summer/ }).click();
    want(!(await add.getByRole('radio', { name: /A trip to remember/ }).count()), 'The lesson the practice came from is offered as another lesson');
    await axe(p, 'Practice for another lesson', out);
    await add.getByRole('button', { name: 'Add to lesson', exact: true }).click(); await win.waitFor({ state: 'detached' });
    want((await tasks('later')).length === 2 && (await tasks(itemId)).length === 2, 'The practice is not in the other lesson only');
    await p.getByText('Added to “Plans for the summer”.').waitFor(); await p.getByRole('button', { name: 'Open the lesson' }).click();
    await p.waitForURL(/\/lesson\/later/); await p.getByText('A weekend away').first().waitFor();
    // Nobody has done the other lesson: it says how the list fills.
    await openResults(p, BASE, classId, 'A trip to remember'); await rows.first().waitFor();
    await p.evaluate((at) => { const fs = JSON.parse(localStorage.getItem('mockfs')); for (const k of Object.keys(fs)) if (k.startsWith(at + '/answers/') || k.startsWith(at + '/feedbackChecks/')) delete fs[k]; localStorage.setItem('mockfs', JSON.stringify(fs)); }, 'classes/' + classId);
    await openResults(p, BASE, classId, 'A trip to remember');
    await list.getByText(/Nothing here yet\. When learners check their answers/).waitFor();
    want(!(await make.count()), 'The empty list has a button to make practice');
    if (s.errors.length) throw Error(s.errors.join('; '));
    return s;
  },
  'What to practise again: after a test it is a new lesson, and a test somebody has started changes only after a question': async (b) => {
    const s = await session(b), p = s.p, { classId, itemId } = s.demo, root = `classes/${classId}`, want = (ok, say) => { if (!ok) throw Error(say); };
    await seedPractise(p, s.demo);
    await p.evaluate(({ root, itemId }) => {
      const fs = JSON.parse(localStorage.getItem('mockfs')), at = Date.now() - 3600_000; Object.assign(fs[`${root}/items/${itemId}`], { type: 'exam', exam: { minutes: null, test: true }, examReleased: true, title: 'Unit 4 test' });
      for (const [k, a] of Object.entries(fs)) if (k.startsWith(`${root}/answers/trip_`)) {
        fs[`${root}/examRuns/i_${itemId}_${a.learnerUid}`] = { scope: 'i_' + itemId, uid: a.learnerUid, learnerId: a.learnerId, name: 'x', startMs: at - 60000, submittedMs: a.checked ? at : null };
        if (a.checked) fs[`${root}/answers/__exam_${itemId}_${a.learnerUid}`] = { learnerUid: a.learnerUid, learnerId: a.learnerId, itemId, taskId: '__exam__', responses: {}, checked: false, examSubmittedMs: at };
      }
      localStorage.setItem('mockfs', JSON.stringify(fs));
    }, { root, itemId });
    const tasks = (item) => p.evaluate((at) => Object.keys(JSON.parse(localStorage.getItem('mockfs'))).filter((k) => k.startsWith(at) && !k.slice(at.length).includes('/')).length, `${root}/items/${item}/tasks/`), shot = (n) => process.env.PICTURES && p.screenshot({ path: `${process.env.PICTURES}${n}.png` });
    await openResults(p, BASE, classId, 'Unit 4 test');
    const make = p.getByRole('region', { name: 'What to practise again' }).getByRole('button', { name: /^Make a practice task/ }), win = p.getByRole('dialog', { name: 'Make a practice task with AI' });
    await make.click(); await win.getByText('A weekend away').waitFor(); await win.getByText('The test stays as it is. A new lesson is hidden until you show it.').waitFor();
    want(!(await win.getByRole('button', { name: 'Add to this lesson' }).count()) && !(await win.getByLabel('Where to put the new task').count()), 'The practice is offered a place in the test'); await axe(p, 'Practice after a test', out); await shot('practice-after-a-test');
    await win.getByRole('button', { name: 'Make a new lesson with it' }).click(); await win.waitFor({ state: 'detached' });
    await p.getByText('“A weekend away” is a new lesson now. Learners can’t see it until you show it.').waitFor(); want((await tasks(itemId)) === 1, 'The test has changed');
    await p.getByRole('button', { name: 'Open the lesson' }).click(); await p.waitForURL(/\/lesson\/tool_/); await p.getByText('A weekend away').first().waitFor();
    // In the test itself, a new task is a question first.
    await p.goto(`${BASE}/class/${classId}/lesson/${itemId}`); const add = async () => { await p.locator('.task-insert--labelled summary').click(); await p.getByRole('dialog', { name: 'Add a task' }).getByRole('button', { name: /^New task/ }).click(); }, ask = p.locator('.ask');
    await add(); await ask.getByText('Learners have started “Unit 4 test”.').waitFor(); await ask.getByText('If you add a task, it isn’t the same test for everyone: learners who have handed it in don’t get the new task. Add it anyway?').waitFor(); await shot('add-to-a-started-test');
    await ask.getByRole('button', { name: 'Cancel' }).click(); await p.waitForTimeout(1500); want((await tasks(itemId)) === 1, 'A task was added without a yes');
    await add(); await ask.getByRole('button', { name: 'Add it to the test' }).click(); for (let i = 0; i < 40 && (await tasks(itemId)) !== 2; i++) await p.waitForTimeout(250); want((await tasks(itemId)) === 2, 'The task was not added after a yes');
    if (s.errors.length) throw Error(s.errors.join('; ')); return s;
  },
});
