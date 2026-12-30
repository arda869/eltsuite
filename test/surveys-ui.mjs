// The Surveys app (src/surveys): making a survey, sending it, and answering it. Journeys of test/smoke.mjs; the server's own
// code runs behind them (functions/surveys, through test/mock/functions.ts).
import assert from 'node:assert/strict';
import { surveyResultJourneys } from './surveys-results-ui.mjs';

const pic = (p, name) => (process.env.SMOKE_SHOT ? p.screenshot({ path: `${process.env.SMOKE_SHOT}-${name}.png` }) : null);
const wide = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const cards = (p) => p.locator('.svc-card');
const kept = (p, id) => p.evaluate((id) => { const all = JSON.parse(localStorage.getItem('mockfs')); return { file: all[`sharedDocs/${id}`]?.survey, state: all[`surveys/${id}`], all: Object.entries(all).filter(([k]) => k.startsWith(`surveys/${id}`)) }; }, id);
const idOf = (p) => new URL(p.url()).pathname.split('/')[2];
const start = async (p, BASE, name = /^Blank survey/) => { await p.goto(`${BASE}/surveys`); await p.getByRole('button', { name }).first().click(); await p.waitForURL(/\/doc\//); await cards(p).first().waitFor(); return idOf(p); };
/** Waits until the file holds what is on the page. */
const until = async (p, id, ok, what) => { for (let i = 0; i < 60; i++) { if (ok(await kept(p, id))) return; await p.waitForTimeout(100); } throw Error(`Not kept: ${what}`); };
const addKind = async (p, name) => { await p.getByRole('button', { name: 'Add a question', exact: true }).last().click(); await p.getByRole('menuitem', { name, exact: true }).click(); };
/** Another tab of the same browser: a learner of the class, or somebody with no account. */
async function person(s, BASE, who, path, size = { width: 390, height: 844 }) {
  const p = await s.ctx.newPage(); await p.setViewportSize(size);
  await p.goto(`${BASE}/dev.html?as=${who}`);
  if (who !== 'signedout') await p.waitForFunction(() => window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')), null, { timeout: 30000 });
  else { await p.waitForFunction(() => window.__mockDone, null, { timeout: 30000 }); await p.evaluate(() => sessionStorage.removeItem('mockuid')); }
  await p.goto(BASE + path);
  return p;
}
const next = (p) => p.locator('.svy-nav .svy-go').click();

async function making({ p, errors }, BASE, axe) {
  const id = await start(p, BASE);
  // Written in place, with Enter for the next choice, and a pasted list as many.
  await cards(p).first().getByLabel('Question 1', { exact: true }).fill('How do you travel to school?');
  const choice = (n) => cards(p).first().getByLabel(`Choice ${n}`, { exact: true });
  await choice(1).fill('By bus'); await choice(1).press('Enter'); await choice(2).waitFor(); await p.waitForTimeout(60); await p.keyboard.type('On foot');
  assert.equal(await choice(2).inputValue(), 'On foot');
  await choice(3).evaluate((el) => { const d = new DataTransfer(); d.setData('text', '1. By car\n2. By bike\n\n- By train'); el.focus(); el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); });
  await until(p, id, (x) => x.file?.sections[0].questions[0].options.join() === 'By bus,On foot,By car,By bike,By train', 'the pasted choices');
  // The arrow keys on a handle move a choice.
  await cards(p).first().getByRole('button', { name: 'Move choice 5', exact: true }).press('ArrowUp');
  await until(p, id, (x) => x.file.sections[0].questions[0].options.join() === 'By bus,On foot,By car,By train,By bike', 'the moved choice');
  // A second question that depends on the first, in plain words.
  await addKind(p, 'Long answer'); await cards(p).nth(1).getByLabel('Question 2', { exact: true }).fill('What do you listen to on the bus?');
  const pane = p.getByRole('complementary', { name: 'Survey settings' });
  await pane.getByRole('button', { name: 'Show it only sometimes' }).click();
  await cards(p).nth(1).getByText('Shows when question 1 is “By bus”', { exact: true }).waitFor();
  // Moved before what it depends on, it says so; Undo of a delete brings a question back with its rule.
  await cards(p).nth(1).getByRole('button', { name: 'Move up', exact: true }).click(); await p.getByText('This question depends on one that comes later. Move it down, or change its rule.').waitFor();
  await cards(p).first().getByRole('button', { name: 'Move down', exact: true }).click(); await p.getByText('This question depends on one that comes later. Move it down, or change its rule.').waitFor({ state: 'detached' });
  await cards(p).nth(1).getByRole('button', { name: 'Delete question' }).click(); assert.equal(await cards(p).count(), 1);
  await p.getByRole('button', { name: 'Undo' }).click(); await cards(p).nth(1).getByText('Shows when question 1 is “By bus”', { exact: true }).waitFor();
  // A click only selects: the words stay as they were.
  await until(p, id, (x) => x.file.sections[0].questions.length === 2 && x.file.sections[0].questions[1].showIf, 'the question brought back'); await p.waitForTimeout(700);
  const before = JSON.stringify((await kept(p, id)).file); await cards(p).first().click({ position: { x: 300, y: 8 } }); await p.waitForTimeout(900); assert.equal(JSON.stringify((await kept(p, id)).file), before);
  await axe(p, 'Making a survey'); await pic(p, 'making');
  // Every kind can be added, and shows what people will press.
  for (const k of ['Several choices', 'Yes or no', 'Rating scale', '0 to 10', 'Faces', 'Thumbs', 'Statements', 'Ranking', 'Picture choice', 'Short answer', 'Number', 'Date']) await addKind(p, k);
  assert.equal(await cards(p).count(), 14); await axe(p, 'Every kind of question');
  // A password is refused where it is written.
  await cards(p).nth(11).getByLabel('Question 12', { exact: true }).fill('What is your password?'); await p.getByText('A survey can’t ask for passwords, codes or bank details. Change this question.').first().waitFor();
  await p.getByRole('button', { name: 'Share', exact: true }).click(); await p.getByText('Change the marked question first.', { exact: false }).waitFor(); assert.equal(await p.locator('.s2').count(), 0);
  // It is all there after coming back.
  await p.reload(); await cards(p).nth(13).waitFor(); assert.equal(await cards(p).first().getByLabel('Choice 4', { exact: true }).inputValue(), 'By train');
  assert.equal(errors.length, 0, errors.join('; '));
}

async function classAnswers(s, BASE, axe) {
  const { p, demo, errors } = s, id = await start(p, BASE, /^What do you need/);
  await p.getByRole('button', { name: 'Share', exact: true }).click();
  const win = p.getByRole('dialog', { name: 'Share “What do you need?”' }); await win.locator('input').first().click();
  await p.getByRole('option', { name: /Demo class/ }).first().click(); await win.getByText('With names. You’ll see each person’s answers.', { exact: false }).waitFor(); await axe(p, 'Sharing a survey');
  await win.getByRole('button', { name: 'Send the survey' }).click(); await win.getByText(/^Sent to Demo class\./).waitFor({ timeout: 30000 });
  const l = await person(s, BASE, 'Mia', `/surveys/${id}/answer?c=${demo.classId}`);
  await l.getByRole('heading', { name: 'What do you need?' }).waitFor(); await l.getByText('Your name goes with your answers.').waitFor(); await axe(l, 'A survey’s cover');
  // By keyboard, and only what follows from the answers.
  await l.getByRole('button', { name: 'Start' }).press('Enter'); await l.getByRole('radio', { name: 'For work' }).focus(); await l.keyboard.press('ArrowDown'); assert.ok(await l.getByRole('radio', { name: 'For study or an exam' }).isChecked());
  await axe(l, 'A question'); await next(l); await l.getByRole('heading', { name: 'Which exam, and when is it?' }).waitFor();
  await l.getByRole('button', { name: 'Back' }).click(); assert.ok(await l.getByRole('radio', { name: 'For study or an exam' }).isChecked(), 'Back keeps the answer');
  await l.getByText('To travel', { exact: true }).click(); await next(l); await l.getByRole('heading', { name: 'Where do you use English now?' }).waitFor();
  await l.getByText('Other…', { exact: true }).click(); await l.locator('.svq-other').fill('With my cousin'); await next(l);
  await l.getByRole('heading', { name: 'How easy are these for you?' }).waitFor(); assert.ok(await wide(l) <= 0); await axe(l, 'Statements'); for (const r of await l.getByRole('radiogroup').all()) if (await r.getByRole('radio').count() === 4) await r.getByRole('radio').nth(2).check({ force: true });
  await next(l); await l.getByRole('button', { name: /Learn new words/ }).click(); await next(l); await l.getByText('Press the others too, or start the order again.').waitFor();
  for (const n of ['Talk in pairs and groups', 'Practise grammar', 'Listen to real English', 'Write and get feedback']) await l.getByRole('button', { name: new RegExp(n) }).click();
  await next(l); await l.locator('.svy-q input').fill('3'); await next(l);
  // Not sent: the answers are still there, and it goes the second time.
  await l.locator('.svy-q textarea').fill('I like songs.'); await l.evaluate(() => sessionStorage.setItem('mockSurvey', 'down')); await next(l); await l.getByText('Your answers are still here.', { exact: false }).waitFor(); assert.equal(await l.locator('.svy-q textarea').inputValue(), 'I like songs.');
  await l.evaluate(() => sessionStorage.removeItem('mockSurvey')); await next(l); await l.getByRole('heading', { name: 'Thank you' }).waitFor(); await axe(l, 'The end of a survey');
  await until(p, id, (x) => x.state.rounds[0].count === 1, 'the learner’s answer'); const { state, all } = await kept(p, id), said = JSON.stringify(all);
  assert.equal(state.rounds[0].count, 1); assert.match(said, /With my cousin/); assert.match(said, /I like songs/);
  // The teacher sees one answer, and with names can't be changed any more.
  await p.bringToFront(); await win.getByRole('button', { name: 'Done' }).click(); await p.getByText('1 answer so far.', { exact: false }).waitFor();
  await p.getByRole('tab', { name: 'Survey', exact: true }).click(); await p.getByText('Somebody has answered, so this can’t change any more.', { exact: false }).waitFor();
  // Closed by hand, it says so kindly.
  await p.getByRole('button', { name: 'Share', exact: true }).click(); await win.getByRole('button', { name: 'Close the survey' }).click(); await win.getByText('Closed', { exact: true }).waitFor();
  await l.reload(); await l.getByRole('heading', { name: 'You’ve answered this survey' }).waitFor();
  assert.equal(errors.filter((e) => !/unavailable|internal/.test(e)).length, 0, errors.join('; '));
}

async function anyone(s, BASE, axe) {
  const { p, errors } = s, id = await start(p, BASE, /^End of course/);
  await p.getByRole('tab', { name: 'Survey', exact: true }).click(); await p.getByRole('radio', { name: 'Anonymous' }).click(); await until(p, id, (x) => x.file.anonymous === true, 'anonymous');
  await p.getByRole('button', { name: 'Share', exact: true }).click(); const win = p.getByRole('dialog', { name: 'Share “End of course”' }), pick = async (name) => { await win.getByLabel('Who can open it with the link').click(); await p.getByRole('option', { name, exact: true }).click(); };
  await pick('Anyone with the link'); await win.getByText('Anyone with the link can answer, without an account.').waitFor();
  const token = (await kept(p, id)).state.link.token, v = await person(s, BASE, 'signedout', `/survey/${token}`);
  await v.getByText('Your answers are anonymous.').waitFor(); await v.getByText('Never give passwords in a survey.').waitFor(); await axe(v, 'A survey for anyone');
  const report = await v.getByRole('link', { name: 'Report this survey' }).or(v.getByRole('button', { name: 'Report this survey' })).count(); assert.equal(report, 1);
  await v.getByRole('button', { name: 'Start' }).click();
  // A question that needs an answer says so, in place of going on.
  await next(v); await v.getByText('This question needs an answer.').waitFor();
  for (let i = 0; i < 20 && !(await v.locator('.svy-end').count()); i++) {
    const kind = await v.locator('.svy-q').getAttribute('data-kind'), at = await v.locator('.svy-q').getAttribute('data-q');
    if (kind === 'grid') for (const r of await v.locator('.svq-row').all()) await r.getByRole('radio').first().check({ force: true });
    else if (await v.locator('.svy-q input:is([type=radio], [type=checkbox])').count()) await v.locator('.svy-q input:is([type=radio], [type=checkbox])').first().check({ force: true });
    else if (kind === 'text') { await v.getByText('Don’t write your name', { exact: false }).waitFor(); await v.locator('.svy-q textarea').fill('Everything was clear.'); }
    await next(v); await v.waitForFunction((at) => document.querySelector('.svy-q')?.getAttribute('data-q') !== at, at);
  }
  await v.getByRole('heading', { name: 'Thank you' }).waitFor();
  // Nothing kept says who, from where or exactly when; the visitor's page never had the maker's email.
  await until(p, id, (x) => x.all.some(([k]) => /\/packs\//.test(k)), 'the visitor’s answer'); const said = JSON.stringify((await kept(p, id)).all.filter(([k]) => /\/packs\//.test(k)).map(([, x]) => x)); assert.match(said, /Everything was clear/); assert.doesNotMatch(said, /203\.0\.113|17\d{11}|"n":|uid/);
  assert.equal(await v.getByText('teacher@example.com').count(), 0);
  // Turned off, the link opens nothing; on again, it is a new one.
  await p.bringToFront(); await pick('Only the people above'); await p.getByRole('button', { name: 'Turn off the link' }).click(); await win.getByText('Turn on a link to ask anyone, without an account.').waitFor();
  await v.goto(`${BASE}/survey/${token}`); await v.getByRole('heading', { name: 'You can’t open this survey' }).waitFor();
  await p.bringToFront(); await pick('Anyone with the link'); await win.getByText('Anyone with the link can answer, without an account.').waitFor(); assert.notEqual((await kept(p, id)).state.link.token, token);
  assert.equal(errors.length, 0, errors.join('; '));
}

async function onAPhone({ p, errors }, BASE, axe) {
  for (const width of [390, 320]) {
    await p.setViewportSize({ width, height: 700 }); await p.goto(`${BASE}/surveys`);
    await p.getByRole('button', { name: 'Make', exact: true }).click(); await p.getByRole('button', { name: /^Blank survey/ }).click(); await cards(p).first().waitFor();
    assert.ok(await wide(p) <= 0, `sideways at ${width}`); const id = idOf(p);
    await cards(p).first().getByLabel('Question 1', { exact: true }).fill('Do you like the new book?');
    await p.getByRole('group', { name: 'Survey', exact: true }).getByRole('button', { name: 'Add a question' }).click(); await p.getByText('Yes or no', { exact: true }).click(); await cards(p).nth(1).waitFor();
    await cards(p).nth(1).getByRole('button', { name: 'Settings' }).click(); const sheet = p.getByRole('dialog', { name: 'Survey settings' }); await sheet.getByText('People have to answer it').click();
    await until(p, id, (x) => x.file?.sections[0].questions[1]?.needed === true, 'the setting made on a phone'); await axe(p, `Survey settings at ${width} px`); await p.keyboard.press('Escape'); await sheet.waitFor({ state: 'detached' });
    // The buttons for a finger are 44 px.
    for (const b of await cards(p).nth(1).locator('.svc-act:visible').all()) assert.ok((await b.boundingBox()).height >= 44);
    await axe(p, `Making a survey at ${width} px`); await pic(p, `phone-${width}`);
    await p.getByRole('group', { name: 'Survey', exact: true }).getByRole('button', { name: 'Preview' }).click(); await p.getByRole('button', { name: 'Start' }).waitFor(); assert.ok(await wide(p) <= 0); await p.getByRole('button', { name: 'Close', exact: true }).click();
  }
  assert.equal(errors.length, 0, errors.join('; '));
}

async function readyMade({ p, errors }, BASE, axe) {
  await p.goto(`${BASE}/surveys`); await p.getByRole('button', { name: /^Blank survey/ }).first().waitFor();
  const names = await p.evaluate(async () => (await import('/src/surveys/readyMade.ts')).READY_SURVEYS.map((r) => r.name)); assert.ok(names.length >= 6);
  for (const name of names) {
    const card = p.getByRole('button', { name: new RegExp('^' + name.replace(/[?]/g, '\\?')) }).first();
    await p.goto(`${BASE}/surveys`); await p.locator('.mk-cards > li').first().waitFor(); if (!await card.count()) await p.getByRole('button', { name: 'More templates', exact: true }).click();
    await card.click(); const make = p.getByRole('button', { name: 'Make this survey', exact: true }); if (await make.count()) await make.click(); await p.waitForURL(/\/doc\//); await cards(p).first().waitFor(); assert.ok(await cards(p).count() >= 4, name); assert.equal(await p.locator('.svc-note').count(), 0, `${name} has nothing to put right`); await axe(p, name);
  }
  assert.equal(errors.length, 0, errors.join('; '));
}

/** A survey in a lesson: put there from its Share window, the class asked in the lesson, and a learner answering over it. */
async function inALesson(s, BASE, axe) {
  const { p, demo, errors } = s, id = await start(p, BASE); await cards(p).first().getByLabel('Question 1', { exact: true }).fill('Which topic is next?');
  const choice = (n) => cards(p).first().getByLabel(`Choice ${n}`, { exact: true }); await choice(1).fill('Travel'); await choice(2).fill('Food'); await addKind(p, 'Short answer'); await cards(p).nth(1).getByLabel('Question 2', { exact: true }).fill('Why?');
  await p.locator('.suite-mark').getByLabel('Survey name').fill('Our next topic').catch(async () => { await p.getByLabel('Survey name').first().fill('Our next topic'); }); await p.keyboard.press('Enter'); await until(p, id, (x) => x.file?.sections[0].questions[1]?.prompt === 'Why?', 'the questions');
  await p.getByRole('button', { name: 'Add to a class', exact: true }).click();
  const add = p.getByRole('dialog', { name: 'Add to a class' }); await add.getByRole('radio', { name: 'In a lesson' }).click(); await add.getByRole('radio', { name: /^New lesson/ }).click(); await axe(p, 'A survey going into a lesson'); await add.getByRole('button', { name: 'Add to lesson' }).click();
  await p.getByText('choose “Ask this class”', { exact: false }).waitFor(); await p.getByRole('button', { name: 'Open the lesson' }).click(); await p.waitForURL(/\/lesson\//);
  const path = new URL(p.url()).pathname, [, , classId, , itemId] = path.split('/'); const card = p.locator('.svl').first(); await card.getByText('With names · 2 questions').waitFor();
  assert.equal(await p.evaluate((id) => JSON.parse(localStorage.getItem('mockfs'))[`surveys/${id}`], id), undefined, 'putting it in a lesson asks nobody');
  await p.evaluate(async ([c, i]) => { const { adminDb: db } = await import('/test/mock/quiz-admin.ts'); await db.doc(`classes/${c}/items/${i}`).update({ hidden: false }); }, [classId, itemId]); assert.equal(classId, demo.classId);
  // A learner before the class is asked.
  const l = await person(s, BASE, 'Mia', `/learn/${itemId}`); await l.locator('.svl').getByText('This survey isn’t open yet. Your teacher opens it.').waitFor(); await axe(l, 'A survey that isn’t open, in a lesson');
  await p.bringToFront(); await card.click(); const pane = p.locator('.svl-set'); await pane.getByRole('button', { name: 'Ask this class' }).click(); await p.getByText('Their names go with their answers.', { exact: false }).waitFor(); await p.getByRole('button', { name: 'Ask the class', exact: true }).click(); await pane.getByText(/^Open\. 0 answers/).waitFor(); await axe(p, 'A survey in the lesson editor');
  // Over the lesson, on 390 and 320 px: Not now keeps what was written.
  await l.bringToFront(); await l.getByRole('button', { name: 'Look again' }).click(); const go = l.getByRole('button', { name: 'Answer the survey' }); await go.click();
  const over = l.getByRole('dialog', { name: 'Our next topic' }); await over.getByText('Your name goes with your answers.').waitFor(); await axe(l, 'A survey over a lesson'); await over.getByRole('button', { name: 'Start' }).click(); await over.getByText('Food', { exact: true }).click();
  await l.setViewportSize({ width: 320, height: 640 }); assert.ok(await wide(l) <= 0); await axe(l, 'A question over a lesson at 320 px'); await over.getByRole('button', { name: 'Back' }).click(); await over.getByRole('button', { name: 'Not now' }).click(); await over.waitFor({ state: 'detached' }); assert.ok(await wide(l) <= 0);
  await l.getByRole('button', { name: 'Go on with the survey' }).click(); await over.getByRole('button', { name: 'Start' }).click(); assert.ok(await over.getByRole('radio', { name: 'Food' }).isChecked(), 'the answer is still there');
  await next(l); await over.locator('textarea, input').first().fill('I like cooking'); await next(l); await over.getByRole('heading', { name: 'Thank you' }).waitFor(); await over.getByRole('button', { name: 'Back to the lesson' }).click(); await over.waitFor({ state: 'detached' });
  await l.locator('.svl').getByText('Thank you. You’ve answered this survey.').waitFor(); await l.getByRole('button', { name: 'Change my answers' }).waitFor(); await axe(l, 'A lesson with a survey answered');
  // The answer is with the survey, not in the class's own work.
  const all = await p.evaluate(() => Object.entries(JSON.parse(localStorage.getItem('mockfs')))), has = all.filter(([, v]) => JSON.stringify(v).includes('I like cooking')).map(([k]) => k.split('/')[0]); assert.deepEqual([...new Set(has)], ['surveys']);
  await p.bringToFront(); await pane.getByText(/^Open\. 1 answer/).waitFor();
  assert.equal(errors.length, 0, errors.join('; '));
}

/** Beside the lessons of a class: from the class's Add menu, and never anonymous for fewer than five. */
async function besideLessons(s, BASE, axe) {
  const { p, demo, errors } = s, c = demo.classId, id = await start(p, BASE); await cards(p).first().getByLabel('Question 1', { exact: true }).fill('Which day suits you?');
  const choice = (n) => cards(p).first().getByLabel(`Choice ${n}`, { exact: true }); await choice(1).fill('Monday'); await choice(2).fill('Friday');
  await p.getByLabel('Survey name').first().fill('Our lesson day'); await p.keyboard.press('Enter'); await until(p, id, (x) => x.file?.sections[0].questions[0].options.join() === 'Monday,Friday', 'the question');
  const fs = () => p.evaluate(() => JSON.parse(localStorage.getItem('mockfs'))), items = async () => Object.entries(await fs()).filter(([k, v]) => k.startsWith(`classes/${c}/items/`) && k.split('/').length === 4 && v.tool === 'survey').map(([k, v]) => ({ id: k.split('/')[3], ...v }));
  const open = async () => { await p.goto(`${BASE}/class/${c}`); await p.getByRole('button', { name: 'Add', exact: true }).click(); await p.getByRole('menuitem', { name: 'Survey', exact: true }).click(); };
  const win = p.getByRole('dialog', { name: 'Survey', exact: true }), pick = win.getByRole('radio', { name: /Our lesson day/ });
  // Four learners: an anonymous survey can't be chosen, and the server refuses it however it is asked.
  await p.evaluate(async ([c, id]) => { const { adminDb: db } = await import('/test/mock/quiz-admin.ts'); const f = (await db.doc('sharedDocs/' + id).get()).data(); await db.doc('sharedDocs/' + id).update({ survey: { ...f.survey, anonymous: true } });
    const all = JSON.parse(localStorage.getItem('mockfs')), of = (k) => Object.keys(all).filter((x) => x.startsWith(`classes/${c}/${k}/`) && x.split('/').length === 4).sort(); const gone = {}; for (const k of ['learners', 'members']) for (const x of of(k).slice(4)) { gone[x] = (await db.doc(x).get()).data(); await db.doc(x).delete(); } sessionStorage.setItem('goneNow', JSON.stringify(gone)); }, [c, id]);
  await open(); await win.getByText('fewer than five learners', { exact: false }).first().waitFor(); assert.ok(await pick.isDisabled()); await axe(p, 'Add a survey to a small class');
  const no = await p.evaluate(async ([c, id]) => { const { giveSurvey } = await import('/src/beside/give.ts'); return giveSurvey(id, { classId: c, className: 'Demo class', topicId: null }).then(() => '', (e) => e.said); }, [c, id]); assert.match(no, /fewer than five learners/); assert.equal((await items()).length, 0);
  await p.evaluate(async (id) => { const { adminDb: db } = await import('/test/mock/quiz-admin.ts'); for (const [k, v] of Object.entries(JSON.parse(sessionStorage.getItem('goneNow')))) await db.doc(k).set(v); const f = (await db.doc('sharedDocs/' + id).get()).data(); await db.doc('sharedDocs/' + id).update({ survey: { ...f.survey, anonymous: false } }); }, id);
  // Opened as anonymous, then changed before anybody answered: its page offers to show people the change.
  await p.goto(`${BASE}/doc/${id}`); await p.getByRole('button', { name: 'Show the changes' }).waitFor(); assert.equal((await kept(p, id)).state.anonymous, true);
  await open(); await pick.click(); await win.getByText('Learners can answer as soon as you add it.', { exact: false }).waitFor(); assert.equal(await win.getByLabel(/^Due/).count(), 0); await axe(p, 'Add a survey to a class');
  await win.getByRole('button', { name: 'Add survey' }).click(); await win.waitFor({ state: 'detached' }); const [it] = await items(); assert.equal((await kept(p, id)).state.anonymous, false, 'learners are asked the way the window said'); assert.equal(it.type, 'material'); assert.deepEqual(Object.keys(it.survey).sort(), ['anonymous', 'by', 'n', 'owner', 'survey', 'title']); await p.locator(`#item-${it.id}`).getByText('Survey', { exact: true }).waitFor();
  // A learner's tap opens the survey itself; Not now goes back to its page, and nothing counts it as work.
  const l = await person(s, BASE, 'Mia', '/?show=lessons'); await l.getByText('Our lesson day').first().waitFor(); await axe(l, 'A survey in a learner’s class'); await l.goto(`${BASE}/learn/${it.id}`);
  const over = l.getByRole('dialog', { name: 'Our lesson day' }); await over.getByText('Your name goes with your answers.').waitFor(); await over.getByRole('button', { name: 'Not now' }).click(); await over.waitFor({ state: 'detached' });
  await l.setViewportSize({ width: 320, height: 640 }); assert.ok(await wide(l) <= 0); await axe(l, 'A survey beside the lessons, on its page'); await l.getByRole('button', { name: 'Answer the survey' }).click(); await over.getByRole('button', { name: 'Start' }).click(); await over.getByText('Friday', { exact: true }).click(); await next(l);
  await over.getByRole('button', { name: 'Back to the class' }).click(); await l.getByText('Thank you. You’ve answered this survey.').waitFor(); await l.reload(); await l.getByRole('button', { name: 'Change my answers' }).waitFor(); assert.equal(await over.count(), 0, 'answered, it doesn’t open by itself');
  // Its teacher sees how many, and where the answers are. Deleting it leaves the survey as it is.
  await p.bringToFront(); await p.goto(`${BASE}/class/${c}/lesson/${it.id}`); await p.getByText('Open. 1 answer so far, from everyone asked.').waitFor(); await p.getByRole('link', { name: 'See the answers' }).waitFor(); await axe(p, 'A survey beside the lessons, as its teacher');
  await p.goto(`${BASE}/class/${c}`); await p.locator(`#item-${it.id}`).getByRole('button', { name: /^More for/ }).click(); await p.getByRole('menuitem', { name: 'Delete', exact: true }).click(); await p.getByText('The survey and its answers stay in Surveys', { exact: false }).waitFor(); await p.getByRole('button', { name: 'Delete survey' }).click(); await p.locator(`#item-${it.id}`).waitFor({ state: 'detached' });
  assert.equal((await kept(p, id)).state.rounds[0].count, 1);
  // On a phone it is in the survey's menu, and in a lesson from the same window.
  await p.setViewportSize({ width: 390, height: 844 }); await p.goto(`${BASE}/doc/${id}`); await p.getByRole('button', { name: 'More', exact: true }).click(); await p.getByRole('menuitem', { name: 'Add to a class…' }).click(); await p.getByRole('dialog', { name: 'Add to a class' }).getByRole('radio', { name: 'In a lesson' }).waitFor(); await axe(p, 'Add to a class from a survey on a phone');
  assert.equal(errors.length, 0, errors.join('; '));
}

export const surveyJourneys = {
  'Surveys: beside the lessons of a class, answered from there': besideLessons,
  'Surveys: in a lesson, the class is asked and a learner answers there': inALesson,
  'Surveys: a survey is written on its page and kept': making,
  'Surveys: a class is asked, and a learner answers': classAnswers,
  'Surveys: anyone with a link answers, and nothing says who': anyone,
  'Surveys: every ready-made survey opens with nothing to put right': readyMade,
  'Surveys: made on a phone': onAPhone,
  ...surveyResultJourneys,
};
