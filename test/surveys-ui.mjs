// The Surveys app (src/surveys): making a survey, sending it, and answering it. Journeys of test/smoke.mjs; the server's own
// code runs behind them (functions/surveys, through test/mock/functions.ts).
import assert from 'node:assert/strict';
import { surveyLanguageJourneys } from './surveys-languages-ui.mjs';
import { surveyResultJourneys } from './surveys-results-ui.mjs';
import { surveyEverydayJourneys } from './surveys-everyday-ui.mjs';
import { surveySmoothJourneys } from './surveys-smooth-ui.mjs';

const pic = (p, name) => (process.env.SMOKE_SHOT ? p.screenshot({ path: `${process.env.SMOKE_SHOT}-${name}.png` }) : null);
const wide = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const cards = (p) => p.locator('.svc-card');
const kept = (p, id) => p.evaluate((id) => { const all = JSON.parse(localStorage.getItem('mockfs')); return { file: all[`sharedDocs/${id}`]?.survey, state: all[`surveys/${id}`], all: Object.entries(all).filter(([k]) => k.startsWith(`surveys/${id}`)) }; }, id);
const idOf = (p) => new URL(p.url()).pathname.split('/')[2];
const start = async (p, BASE, name = /^Blank survey/) => { await p.goto(`${BASE}/surveys`); await p.getByRole('button', { name }).first().click(); await p.waitForURL(/\/doc\//); await cards(p).first().waitFor(); return idOf(p); };
/** Waits until the file holds what is on the page. */
const until = async (p, id, ok, what) => { for (let i = 0; i < 60; i++) { if (ok(await kept(p, id))) return; await p.waitForTimeout(100); } throw Error(`Not kept: ${what}`); };
const addKind = async (p, name) => { await p.getByRole('button', { name: 'Add a question', exact: true }).last().click(); await p.getByRole('dialog', { name: 'Add a question' }).getByRole('button', { name, exact: true }).click(); };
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
  assert.equal(await choice(2).inputValue(), 'On foot'); await choice(2).press('Enter');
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
  await p.getByRole('button', { name: 'Send', exact: true }).click(); await p.getByText('Change the marked question first.', { exact: false }).waitFor(); assert.equal(await p.locator('.s2').count(), 0);
  // It is all there after coming back.
  await p.reload(); await cards(p).nth(13).waitFor(); assert.equal(await cards(p).first().getByLabel('Choice 4', { exact: true }).inputValue(), 'By train');
  assert.equal(errors.length, 0, errors.join('; '));
}

async function classAnswers(s, BASE, axe) {
  const { p, demo, errors } = s, id = await start(p, BASE, /^What do you need/);
  await p.getByRole('button', { name: 'Send', exact: true }).click();
  const win = p.getByRole('dialog', { name: 'Send “What do you need?”' }); assert.equal(await win.getByRole('button', { name: 'Send the survey' }).count(), 0, 'nobody is chosen at first'); await win.locator('input').first().click();
  { const last = win.getByRole('option').last(), foot = win.getByRole('button', { name: 'Done' }); await last.scrollIntoViewIfNeeded(); const a = await last.boundingBox(), b = await foot.boundingBox(); assert.ok(a.y + a.height <= b.y, 'the last name is whole, over the foot of the window'); }
  await p.getByRole('option', { name: /Demo class/ }).first().click(); await win.getByText('With names. You see each person’s answers beside their name.', { exact: false }).waitFor(); await axe(p, 'Sending a survey');
  await win.getByRole('button', { name: 'Send the survey' }).click(); await win.getByText(/^Sent to Demo class\./).waitFor({ timeout: 30000 });
  // It stands in the class, and a message with its link told each learner.
  await win.getByText('The survey is in the class too.', { exact: false }).waitFor(); await win.getByText('In the class', { exact: true }).waitFor(); const [it] = await p.evaluate(([c, id]) => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).filter(([k, v]) => k.startsWith(`classes/${c}/items/`) && v.survey?.survey === id).map(([k]) => k.split('/').at(-1)), [demo.classId, id]); assert.ok(it); assert.ok(await p.evaluate((id) => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).some(([k, v]) => /^chats\//.test(k) && JSON.stringify(v).includes(`/surveys/${id}/answer`)), id), 'the message');
  const l = await person(s, BASE, 'Mia', '/?show=lessons'), row = l.locator('li.item').filter({ hasText: 'What do you need?' }); await row.getByText('New', { exact: true }).waitFor(); await axe(l, 'A learner’s class with a survey'); assert.equal(await row.getByRole('link').getAttribute('href'), `/learn/${it}`); await l.goto(`${BASE}/surveys/${id}/answer?c=${demo.classId}`);
  await l.getByRole('heading', { name: 'What do you need?' }).waitFor(); await l.getByText('can see your name and your answers', { exact: false }).waitFor(); await axe(l, 'A survey’s cover');
  // By keyboard, and only what follows from the answers.
  await l.getByRole('button', { name: 'Start' }).press('Enter'); await l.getByRole('radio', { name: 'For work' }).focus(); await l.keyboard.press('ArrowDown'); assert.ok(await l.getByRole('radio', { name: 'For study or an exam' }).isChecked());
  await axe(l, 'A question'); await next(l); await l.getByRole('heading', { name: 'Which exam?' }).waitFor();
  await l.getByRole('button', { name: 'Back' }).click(); assert.ok(await l.getByRole('radio', { name: 'For study or an exam' }).isChecked(), 'Back keeps the answer');
  await l.getByText('To travel', { exact: true }).click(); await next(l); await l.getByRole('heading', { name: 'Where do you use English now?' }).waitFor();
  await l.getByText('Other…', { exact: true }).click(); await l.locator('.svq-other').fill('With my cousin'); await next(l);
  await l.getByRole('heading', { name: 'How easy are these for you?' }).waitFor(); assert.ok(await wide(l) <= 0); await axe(l, 'Statements'); for (const r of await l.getByRole('radiogroup').all()) if (await r.getByRole('radio').count() === 4) await r.getByRole('radio').nth(2).check({ force: true });
  await next(l); await l.getByRole('button', { name: /Learn new words/ }).click(); await next(l); await l.getByText('Press all of them.').waitFor();
  for (const n of ['Talk in pairs and groups', 'Practise grammar', 'Listen to real English', 'Write and get feedback']) await l.getByRole('button', { name: new RegExp(n) }).click();
  await next(l); await l.locator('.svy-q input').fill('3'); await next(l);
  // Not sent: the answers are still there, and it goes the second time.
  await l.locator('.svy-q textarea').fill('I like songs.'); await l.evaluate(() => sessionStorage.setItem('mockSurvey', 'down')); await next(l); await l.getByText('Your answers are still here.', { exact: false }).waitFor(); assert.equal(await l.locator('.svy-q textarea').inputValue(), 'I like songs.');
  await l.evaluate(() => sessionStorage.removeItem('mockSurvey')); await next(l); await l.getByRole('heading', { name: 'Thank you' }).waitFor(); await axe(l, 'The end of a survey');
  await l.goto(`${BASE}/?show=lessons`); await row.getByText('Done', { exact: true }).waitFor();
  await until(p, id, (x) => x.state.rounds[0].count === 1, 'the learner’s answer'); const { state, all } = await kept(p, id), said = JSON.stringify(all);
  assert.equal(state.rounds[0].count, 1); assert.match(said, /With my cousin/); assert.match(said, /I like songs/);
  // The teacher sees one answer, and with names can't be changed any more.
  await p.bringToFront(); await win.getByRole('button', { name: 'Done' }).click(); await p.getByText('1 answer so far.', { exact: false }).waitFor();
  // Said quietly on Home and in the list, until Answers is opened.
  await p.goto(`${BASE}/`); await p.getByRole('link', { name: /1 new answer to “What do you need\?”/ }).waitFor(); await axe(p, 'Home with a new answer'); await p.goto(`${BASE}/surveys`); await p.getByText('1 new answer', { exact: true }).first().waitFor(); await p.goto(`${BASE}/doc/${id}`);
  // Who has answered, of everyone who was asked, and who hasn't: for a survey with names.
  await p.getByRole('tab', { name: 'Answers' }).click(); await p.getByRole('region', { name: 'People who answered' }).getByText(/^of \d+ people answered$/).waitFor(); await p.getByText(/^Who hasn’t answered/).click(); assert.doesNotMatch(await p.locator('.sva-left dd').first().textContent(), /Mia/); await axe(p, 'Who hasn’t answered'); await until(p, id, (x) => x.state.seen?.count === 1, 'the answers are seen');
  // The dashboard says it in the same words, and leads to who hasn't.
  { const says = p.getByRole('region', { name: 'People who answered' }), words = await says.textContent(); await p.getByRole('tab', { name: 'Dashboard' }).click(); await says.getByText(/^of \d+ people answered$/).waitFor(); assert.equal(await says.textContent(), words); await p.getByRole('button', { name: /answered yet$/ }).click(); await p.getByText(/^Who hasn’t answered/).waitFor(); }
  await p.getByRole('button', { name: 'By person' }).and(p.locator('[aria-pressed=true]')).waitFor(); await p.getByText('Not asked').first().waitFor(); await p.getByRole('tab', { name: 'Questions' }).click();
  await p.getByRole('tab', { name: 'Survey', exact: true }).click(); await p.getByText('Somebody has answered, so this can’t change any more.', { exact: false }).waitFor();
  // Closed by hand, it says so kindly.
  await p.getByRole('button', { name: 'Send', exact: true }).click(); await win.getByRole('button', { name: 'Close the survey' }).click(); await win.getByText('Closed', { exact: true }).waitFor();
  await l.goto(`${BASE}/surveys/${id}/answer?c=${demo.classId}`); await l.getByRole('heading', { name: 'You’ve answered this survey' }).waitFor();
  assert.equal(errors.filter((e) => !/unavailable|internal/.test(e)).length, 0, errors.join('; '));
}

async function anyone(s, BASE, axe) {
  const { p, errors } = s, id = await start(p, BASE, /^End of course/);
  // It starts anonymous.
  await p.getByRole('tab', { name: 'Survey', exact: true }).click(); assert.ok(await p.getByRole('radio', { name: 'Anonymous' }).isChecked()); assert.equal((await kept(p, id)).file.anonymous, true);
  await p.getByRole('button', { name: 'Send', exact: true }).click(); const win = p.getByRole('dialog', { name: 'Send “End of course”' }), pick = async (name) => { await win.getByLabel('Who can open it with the link').click(); await p.getByRole('option', { name, exact: true }).click(); };
  await win.getByRole('button', { name: 'A link or QR code' }).click(); await pick('Anyone with the link'); await win.getByText('Anyone with the link can answer, without an account.').waitFor(); await axe(p, 'Sending a survey by a link');
  const token = (await kept(p, id)).state.link.token, v = await person(s, BASE, 'signedout', `/survey/${token}`);
  await v.getByText('Your answers are anonymous.').waitFor(); await v.getByText('How this works').click(); await v.getByText('Nobody sees any answers until the survey closes.', { exact: false }).waitFor(); await v.getByText('reads what you write word for word', { exact: false }).waitFor(); await v.getByText('Never give passwords in a survey.').waitFor(); await axe(v, 'A survey for anyone');
  const report = await v.getByRole('link', { name: 'Report this survey' }).or(v.getByRole('button', { name: 'Report this survey' })).count(); assert.equal(report, 1);
  await v.getByRole('button', { name: 'Start' }).click();
  // A question that needs an answer says so, in place of going on.
  await next(v); await v.getByText('You must answer this question.').waitFor();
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
  await p.bringToFront(); await pick('Nobody: the link is off'); await p.getByRole('button', { name: 'Turn off the link' }).click(); await win.getByText('Turn on a link to ask anyone, without an account.').waitFor();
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

/** A survey in a lesson: put there from its Send window, the class asked in the lesson, and a learner answering over it. */
async function inALesson(s, BASE, axe) {
  const { p, demo, errors } = s, id = await start(p, BASE); await cards(p).first().getByLabel('Question 1', { exact: true }).fill('Which topic is next?');
  const choice = (n) => cards(p).first().getByLabel(`Choice ${n}`, { exact: true }); await choice(1).fill('Travel'); await choice(2).fill('Food'); await addKind(p, 'Short answer'); await cards(p).nth(1).getByLabel('Question 2', { exact: true }).fill('Why?');
  await p.locator('.suite-mark').getByLabel('Survey name').fill('Our next topic').catch(async () => { await p.getByLabel('Survey name').first().fill('Our next topic'); }); await p.keyboard.press('Enter'); await until(p, id, (x) => x.file?.sections[0].questions[1]?.prompt === 'Why?', 'the questions');
  await p.getByRole('button', { name: 'Send', exact: true }).click(); await p.getByRole('dialog', { name: /^Send “/ }).getByRole('button', { name: 'In a lesson' }).click(); await p.getByRole('button', { name: 'Choose a lesson…' }).click();
  const add = p.getByRole('dialog', { name: 'Add to a lesson' }); await add.getByRole('radio', { name: /^New lesson/ }).click(); await axe(p, 'A survey going into a lesson'); await add.getByRole('button', { name: 'Add to lesson' }).click();
  await p.getByText('choose “Ask this class”', { exact: false }).waitFor(); await p.getByRole('button', { name: 'Open the lesson' }).click(); await p.waitForURL(/\/lesson\//);
  const path = new URL(p.url()).pathname, [, , classId, , itemId] = path.split('/'); const card = p.locator('.svl').first(); await card.getByText('With names · 2 questions').waitFor();
  assert.equal(await p.evaluate((id) => JSON.parse(localStorage.getItem('mockfs'))[`surveys/${id}`], id), undefined, 'putting it in a lesson asks nobody');
  await p.evaluate(async ([c, i]) => { const { adminDb: db } = await import('/test/mock/quiz-admin.ts'); await db.doc(`classes/${c}/items/${i}`).update({ hidden: false }); }, [classId, itemId]); assert.equal(classId, demo.classId);
  // A learner before the class is asked.
  const l = await person(s, BASE, 'Mia', `/learn/${itemId}`); await l.locator('.svl').getByText('This survey isn’t open yet. Your teacher opens it.').waitFor(); await axe(l, 'A survey that isn’t open, in a lesson');
  await p.bringToFront(); await card.click(); const pane = p.locator('.svl-set'); await pane.getByRole('button', { name: 'Ask this class' }).click(); await p.getByText('You see each learner’s name with their answers.', { exact: false }).waitFor(); await p.getByRole('button', { name: 'Ask the class', exact: true }).click(); await pane.getByText(/^Open\. 0 answers/).waitFor(); await axe(p, 'A survey in the lesson editor');
  // Its look changes after the class was asked, and the lesson shows the new one.
  await p.evaluate(async (id) => { const { adminDb: db } = await import('/test/mock/quiz-admin.ts'); await db.doc(`sharedDocs/${id}`).update({ 'survey.look': 'paper', 'survey.art': 'boat' }); }, id);
  // Over the lesson, on 390 and 320 px: Not now keeps what was written.
  await l.bringToFront(); await l.getByRole('button', { name: 'Look again' }).click(); const go = l.getByRole('button', { name: 'Answer the survey' }); await go.click();
  const over = l.getByRole('dialog', { name: 'Our next topic' }); await over.getByText('can see your name and your answers', { exact: false }).waitFor(); await over.locator('[data-sv-look="paper"]').first().waitFor(); await axe(l, 'A survey over a lesson'); await pic(l, 'lesson-cover'); await over.getByRole('button', { name: 'Start' }).click(); await over.getByText('Food', { exact: true }).click();
  await l.setViewportSize({ width: 320, height: 640 }); assert.ok(await wide(l) <= 0); await axe(l, 'A question over a lesson at 320 px'); await pic(l, 'lesson-q'); await over.getByRole('button', { name: 'Back' }).click(); await over.getByRole('button', { name: 'Not now' }).click(); await over.waitFor({ state: 'detached' }); assert.ok(await wide(l) <= 0);
  await l.getByRole('button', { name: 'Go on with the survey' }).click(); await over.getByRole('button', { name: 'Start again' }).waitFor(); await over.getByRole('button', { name: 'Go on with the survey' }).click(); assert.ok(await over.getByRole('radio', { name: 'Food' }).isChecked(), 'the answer is still there');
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
  await p.goto(`${BASE}/doc/${id}`); await p.getByRole('button', { name: 'Send the changes' }).waitFor(); assert.equal((await kept(p, id)).state.anonymous, true);
  await open(); await pick.click(); await win.getByText('Learners can answer as soon as you add it.', { exact: false }).waitFor(); assert.equal(await win.getByLabel(/^Due/).count(), 0); await axe(p, 'Add a survey to a class');
  await win.getByRole('button', { name: 'Add survey' }).click(); await win.waitFor({ state: 'detached' }); const [it] = await items(); assert.equal((await kept(p, id)).state.anonymous, false, 'learners are asked the way the window said'); assert.equal(it.type, 'material'); assert.deepEqual(Object.keys(it.survey).sort(), ['anonymous', 'by', 'n', 'owner', 'survey', 'title']); await p.locator(`#item-${it.id}`).getByText('Survey', { exact: true }).waitFor();
  // A learner's tap opens the survey itself; Not now goes back to its page, and nothing counts it as work.
  const l = await person(s, BASE, 'Mia', '/?show=lessons'); await l.getByText('Our lesson day').first().waitFor(); await axe(l, 'A survey in a learner’s class'); await l.goto(`${BASE}/learn/${it.id}`);
  const over = l.getByRole('dialog', { name: 'Our lesson day' }); await over.getByText('can see your name and your answers', { exact: false }).waitFor(); await over.getByRole('button', { name: 'Not now' }).click(); await over.waitFor({ state: 'detached' });
  await l.setViewportSize({ width: 320, height: 640 }); assert.ok(await wide(l) <= 0); await axe(l, 'A survey beside the lessons, on its page'); await l.getByRole('button', { name: 'Answer the survey' }).click(); await over.getByRole('button', { name: 'Start' }).click(); await over.getByText('Friday', { exact: true }).click(); await next(l);
  await over.getByRole('button', { name: 'Back to the class' }).click(); await l.getByText('Thank you. You’ve answered this survey.').waitFor(); await l.reload(); await l.getByRole('button', { name: 'Change my answers' }).waitFor(); assert.equal(await over.count(), 0, 'answered, it doesn’t open by itself');
  // Its teacher sees how many, and where the answers are. Deleting it leaves the survey as it is.
  await p.bringToFront(); await p.goto(`${BASE}/class/${c}/lesson/${it.id}`); await p.getByText('Open. 1 answer so far, from everyone asked.').waitFor(); await p.getByRole('link', { name: 'See the answers' }).waitFor(); await axe(p, 'A survey beside the lessons, as its teacher');
  await p.goto(`${BASE}/class/${c}`); await p.locator(`#item-${it.id}`).getByRole('button', { name: /^More for/ }).click(); await p.getByRole('menuitem', { name: 'Delete', exact: true }).click(); await p.getByText('The survey and the answers it has stay in Surveys', { exact: false }).waitFor(); await p.getByRole('button', { name: 'Delete survey' }).click(); await p.locator(`#item-${it.id}`).waitFor({ state: 'detached' });
  assert.equal((await kept(p, id)).state.rounds[0].count, 1);
  // On a phone it is sent from the same window, where a class it was deleted from can be chosen again.
  await p.setViewportSize({ width: 390, height: 844 }); await p.goto(`${BASE}/doc/${id}`); await p.getByRole('button', { name: 'Send', exact: true }).click(); const sheet = p.getByRole('dialog', { name: 'Send “Our lesson day”' }); await sheet.getByText('You’ve deleted it from the class').waitFor(); for (const w of [390, 320]) { await p.setViewportSize({ width: w, height: 700 }); assert.ok(await wide(p) <= 0, `the Send window at ${w}`); await axe(p, `Sending a survey at ${w} px`); } await sheet.locator('input').first().click(); await p.getByRole('option', { name: /Demo class/ }).first().waitFor();
  assert.equal(errors.length, 0, errors.join('; '));
}

/** Hidden, locked and deleted in the class, as its teacher does it and as a learner finds it; and what a colleague who teaches the class sees. */
async function closedInClass(s, BASE, axe) {
  const { p, demo, errors } = s, c = demo.classId, id = await start(p, BASE); await cards(p).first().getByLabel('Question 1', { exact: true }).fill('What helped you most?');
  await p.getByLabel('Survey name').first().fill('After unit one'); await p.keyboard.press('Enter');
  const choice = (n) => cards(p).first().getByLabel(`Choice ${n}`, { exact: true }); await choice(1).fill('Songs'); await choice(2).fill('Games'); await until(p, id, (x) => x.file?.sections[0].questions[0].options.join() === 'Songs,Games', 'the question');
  const it = await p.evaluate(async ([c, id]) => (await import('/src/beside/give.ts')).giveSurvey(id, { classId: c, className: 'Demo class', topicId: null }), [c, id]); assert.deepEqual((await kept(p, id)).state.to.classes[c].via, [it]);
  const lesson = await p.evaluate(async ([c, id]) => { const { adminDb: db } = await import('/test/mock/quiz-admin.ts'), { surveyNode, takeSurvey } = await import('/src/surveys/inLesson.ts'); await db.doc(`classes/${c}/items/svles`).set({ type: 'lesson', title: 'Unit one review', order: 90, topicId: null, hidden: false, locked: false, taskCount: 1 }); await db.doc(`classes/${c}/items/svles/tasks/k`).set({ kind: 'task', order: 0, title: 'After unit one', instructions: 'Answer the survey.', hidden: false, locked: false, content: { type: 'doc', content: [surveyNode(await takeSurvey(id)), { type: 'paragraph' }] } }); return 'svles'; }, [c, id]);
  const l = await person(s, BASE, 'Mia', `/learn/${it}`), over = l.getByRole('dialog', { name: 'After unit one' }); await over.getByRole('button', { name: 'Not now' }).click();
  // The teacher locks it from its ⋯. The learner's page closes, the message's link says so plainly, and an answer sent anyway is refused.
  const more = async (name) => { await p.bringToFront(); await p.goto(`${BASE}/class/${c}`); await p.locator(`#item-${it}`).getByRole('button', { name: /^More for/ }).click(); await p.getByRole('menuitem', { name, exact: true }).click(); };
  const item = async (how) => { for (let i = 0; i < 60; i++) { if (await p.evaluate(([c, it, how]) => JSON.parse(localStorage.getItem('mockfs'))[`classes/${c}/items/${it}`][how] === true, [c, it, how])) return; await p.waitForTimeout(100); } throw Error(`Not ${how}`); };
  const tried = () => l.evaluate(async ([c, id, it]) => { const { send } = await import('/src/surveys/store.ts'); return send({ id, classId: c, itemId: it }, { answers: {}, anonymous: false, round: 1, form: 1, once: 'sent-anyway-0000001' }).then(() => 'sent', (e) => e.message); }, [c, id, it]);
  await more('Lock'); await item('locked'); await l.bringToFront(); await l.getByText('This is closed for now').waitFor(); assert.match(await tried(), /closed for now/);
  await l.goto(`${BASE}/surveys/${id}/answer?c=${c}`); await l.getByText('This survey is closed for now').waitFor(); await axe(l, 'A survey closed for now'); await l.setViewportSize({ width: 320, height: 640 }); assert.ok(await wide(l) <= 0);
  await p.goto(`${BASE}/class/${c}/lesson/${it}`); await p.getByText('Closed here for now. 0 answers so far, from everyone asked.').waitFor(); await p.getByText('This is locked. Learners can’t answer from here until you open it.', { exact: false }).waitFor(); await axe(p, 'A locked survey, as its teacher');
  // The lesson that holds it too is open, so it can be answered there; hidden task, and it is closed there as well.
  await l.goto(`${BASE}/learn/${lesson}`); await l.getByRole('button', { name: 'Answer the survey' }).waitFor(); await more('Unlock'); await more('Hide from learners'); await item('hidden'); assert.match(await tried(), /closed for now/);
  await more('Show to learners'); await l.goto(`${BASE}/learn/${it}`); await over.getByRole('button', { name: 'Start' }).click(); await over.getByText('Games', { exact: true }).click(); await next(l); await over.getByRole('heading', { name: 'Thank you' }).waitFor(); assert.equal((await kept(p, id)).state.rounds[0].count, 1);
  // The Send window says where the survey is.
  await p.bringToFront(); await p.goto(`${BASE}/doc/${id}`); await p.getByRole('button', { name: 'Send', exact: true }).first().click(); await p.getByText('In the class', { exact: true }).waitFor(); await axe(p, 'Send, with a class asked through an item');

  // A colleague who teaches the class: the survey stands there, whose it is, and nothing of who answered or what.
  await p.evaluate(async (c) => { const { adminDb: db } = await import('/test/mock/quiz-admin.ts'); await db.doc('users/teacher2').set({ role: 'teacher', displayName: 'Beth', email: 'beth@example.com' }); await db.doc(`classes/${c}`).update({ coTeachers: { teacher2: { role: 'co', email: 'beth@example.com', name: 'Beth' } }, teacherIds: ['teacher1', 'teacher2'] }); const all = JSON.parse(localStorage.mockauth); all.teacher2 = { uid: 'teacher2', email: 'beth@example.com', displayName: 'Beth', password: 'x' }; localStorage.mockauth = JSON.stringify(all); }, c);
  const b = await s.ctx.newPage(); b.on('pageerror', (e) => errors.push(e.message)); await b.setViewportSize({ width: 1280, height: 860 }); await b.goto(`${BASE}/test/mock/store.ts`); await b.evaluate(() => sessionStorage.setItem('mockuid', 'teacher2'));
  const nothing = async () => { const t = await b.locator('body').innerText(); assert.ok(!/1 answer|See the answers|Open in Surveys|Ask this class|Open the survey again/.test(t), t.slice(0, 900)); };
  for (const [w, h] of [[1280, 860], [390, 844], [320, 640]]) {
    await b.setViewportSize({ width: w, height: h }); await b.goto(`${BASE}/class/${c}`); await b.waitForTimeout(500); await pic(b, `co-class-${w}`); await b.locator(`#item-${it}`).getByText('After unit one').first().waitFor(); await nothing(); await pic(b, `co-class-${w}`);
    await b.goto(`${BASE}/class/${c}/lesson/${it}`); await b.getByText('made this survey. They choose who can answer it, and they see the answers.', { exact: false }).waitFor(); await nothing(); assert.ok(await wide(b) <= 0); await axe(b, `A colleague’s survey in a class at ${w} px`); await pic(b, `co-item-${w}`);
    await b.goto(`${BASE}/class/${c}/lesson/${lesson}`); await b.locator('.svl').first().getByText('After unit one').waitFor(); await nothing(); assert.ok(await wide(b) <= 0); await pic(b, `co-lesson-${w}`);
  }
  await b.goto(`${BASE}/doc/${id}`); await b.waitForTimeout(1500); await nothing(); assert.equal(await b.locator('.svc-card').count(), 0, 'the survey itself doesn’t open'); await pic(b, 'co-doc');
  assert.deepEqual(await b.evaluate(async (id) => { const { desk } = await import('/src/surveys/store.ts'); return Promise.all(['results', 'table', 'answered', 'sheet', 'words', 'themes', 'stop', 'to'].map((w) => desk(id, w, {}).then(() => w, (e) => (String(e.code).includes('permission-denied') ? '' : `${w}: ${e.code}`)))); }, id), Array(8).fill(''));
  // Deleted from the class, it is closed there; the answer stays.
  await more('Delete'); await p.getByText('Learners can’t answer it from here any more.', { exact: false }).waitFor(); await p.getByRole('button', { name: /^Delete/ }).last().click(); await p.locator(`#item-${it}`).waitFor({ state: 'detached' });
  await l.goto(`${BASE}/surveys/${id}/answer?c=${c}`); await l.getByText('You’ve answered this survey').waitFor(); assert.match(await tried(), /closed for now/); assert.equal((await kept(p, id)).state.rounds[0].count, 1);
  assert.equal(errors.length, 0, errors.join('; '));
}

/** The four looks: chosen in the pane, taken back with Undo, seen in Preview, and worn by everything a person answering sees. */
const LOOKS = [['professional', 'Professional'], ['paper', 'Cut paper'], ['bold', 'Bold colour'], ['letter', 'Letter']];
const worn = (p, k) => p.locator(`[data-sv-look="${k}"]`).first().waitFor();
async function looks(s, BASE, axe) {
  const { p, errors } = s, id = await start(p, BASE, /^End of course/), was = (await kept(p, id)).file; assert.deepEqual([was.look, was.art], ['professional', 'mountain']);
  await p.getByRole('tab', { name: 'Survey', exact: true }).click(); const all = p.getByRole('radiogroup', { name: 'Look', exact: true }), one = (n) => all.getByRole('radio', { name: n, exact: true });
  assert.deepEqual(await all.getByRole('radio').allTextContents(), LOOKS.map((l) => l[1])); assert.ok(await one('Professional').isChecked()); assert.equal(await p.getByRole('radiogroup', { name: 'Picture' }).count(), 0, 'Professional has no picture');
  for (const [k] of LOOKS) await all.locator(`[data-sv-look="${k}"]`).first().waitFor(); await axe(p, 'Choosing how a survey looks');
  // One press, or the arrow keys, and only the look changes. Undo takes it back.
  await one('Cut paper').click(); await until(p, id, (x) => x.file.look === 'paper', 'the look'); await p.keyboard.press('ArrowRight'); await until(p, id, (x) => x.file.look === 'bold', 'the look by keyboard'); assert.equal(await p.evaluate(() => document.activeElement.textContent), 'Bold colour');
  const { look: _l, ...rest } = (await kept(p, id)).file, { look: _w, ...before } = was; assert.deepEqual(rest, before);
  await p.locator('.suite-mark').first().hover(); await p.evaluate(() => document.activeElement.blur()); await p.keyboard.press('Control+z'); await until(p, id, (x) => x.file.look === 'paper', 'Undo');
  await p.getByRole('radiogroup', { name: 'Picture' }).getByRole('radio').nth(2).click(); await until(p, id, (x) => x.file.art !== 'mountain', 'the picture'); await axe(p, 'Choosing a picture for a survey');
  for (const [k, name] of LOOKS) { await one(name).click(); await p.getByRole('button', { name: 'Preview' }).click(); await p.getByRole('button', { name: 'Start' }).waitFor(); await worn(p, k); await axe(p, `The preview of a survey in ${name}`); await pic(p, `preview-${k}`); await p.getByRole('region', { name: 'Preview' }).getByRole('button', { name: 'Close', exact: true }).click(); await cards(p).first().waitFor(); }
  // Sent out, it can still change: the round stays open, with the answers it has.
  await p.getByRole('button', { name: 'Send', exact: true }).click(); const win = p.getByRole('dialog', { name: 'Send “End of course”' }); await win.getByRole('button', { name: 'A link or QR code' }).click(); await win.getByLabel('Who can open it with the link').click(); await p.getByRole('option', { name: 'Anyone with the link' }).click(); await win.getByText('Anyone with the link can answer, without an account.').waitFor(); await p.keyboard.press('Escape'); await win.waitFor({ state: 'detached' });
  const token = (await kept(p, id)).state.link.token; let v;
  for (const [n, [k, name]] of LOOKS.entries()) {
    await p.bringToFront(); const state = JSON.stringify((await kept(p, id)).state.rounds); await one(name).click(); await until(p, id, (x) => x.file.look === k, name); assert.equal(JSON.stringify((await kept(p, id)).state.rounds), state, 'the round is as it was');
    v = await person(s, BASE, 'signedout', `/survey/${token}`, [{ width: 390, height: 844 }, { width: 1280, height: 800 }, { width: 320, height: 640 }, { width: 390, height: 844 }][n]); await v.getByRole('button', { name: 'Start' }).waitFor(); await worn(v, k);
    assert.ok(await wide(v) <= 0, `${name}: sideways`); await axe(v, `A survey in ${name}: its first page`); await pic(v, `look-${k}`); await v.getByRole('button', { name: 'Start' }).click(); const seen = new Set();
    for (let i = 0; i < 20 && !(await v.locator('.svy-end').count()); i++) {
      const q = v.locator('.svy-q'), kind = await q.getAttribute('data-kind'), at = await q.getAttribute('data-q');
      if (!seen.has(kind)) { seen.add(kind); await v.waitForTimeout(500); assert.ok(await wide(v) <= 0, `${name}, ${kind}: sideways`); await axe(v, `A survey in ${name}: ${kind}`); }
      if (kind === 'grid') for (const r of await v.locator('.svq-row').all()) await r.getByRole('radio').first().check({ force: true });
      else if (await q.locator('input:is([type=radio], [type=checkbox])').count()) await q.locator('input:is([type=radio], [type=checkbox])').first().check({ force: true });
      else if (kind === 'text') await q.locator('textarea').fill('Everything was clear.');
      await next(v); await v.waitForFunction((at) => document.querySelector('.svy-q')?.getAttribute('data-q') !== at, at);
    }
    await v.getByRole('heading', { name: 'Thank you' }).waitFor(); await worn(v, k); await v.waitForTimeout(700); await axe(v, `A survey in ${name}: thank you`); assert.ok(await wide(v) <= 0); await v.close();
  }
  assert.equal(errors.length, 0, errors.join('; '));
}
/** A survey from before there were looks opens as Professional in the shade it had, and nothing is written into it by opening. */
async function olderLook(s, BASE, axe) {
  const { p, errors } = s, id = await start(p, BASE, /^End of course/);
  await p.evaluate(async (id) => { const { adminDb: db } = await import('/test/mock/quiz-admin.ts'), r = db.doc(`sharedDocs/${id}`), { look, art, ...survey } = (await r.get()).data().survey; await r.update({ survey }); }, id); await p.reload(); await cards(p).first().waitFor();
  await p.getByRole('tab', { name: 'Survey', exact: true }).click(); assert.ok(await p.getByRole('radio', { name: 'Professional', exact: true }).isChecked()); await p.waitForTimeout(800); assert.equal((await kept(p, id)).file.look, undefined);
  await p.getByRole('button', { name: 'Preview' }).click(); await p.getByRole('button', { name: 'Start' }).waitFor(); await worn(p, 'professional'); await axe(p, 'The preview of an older survey');
  // On a phone the same choice is in the settings.
  await p.getByRole('button', { name: 'Close', exact: true }).first().click(); await p.setViewportSize({ width: 390, height: 844 }); await p.reload(); await cards(p).first().waitFor(); await cards(p).first().getByRole('button', { name: 'Settings' }).click(); const sheet = p.getByRole('dialog', { name: 'Survey settings' }); await sheet.getByRole('tab', { name: 'Survey', exact: true }).click();
  await sheet.getByRole('radio', { name: 'Letter', exact: true }).click(); await until(p, id, (x) => x.file.look === 'letter', 'a look chosen on a phone'); await axe(p, 'Choosing how a survey looks, on a phone'); assert.ok(await wide(p) <= 0);
  assert.equal(errors.length, 0, errors.join('; '));
}

export const surveyJourneys = {
  'Surveys: four looks, chosen by the teacher and worn by every page': looks,
  'Surveys: one from before the looks, and the choice on a phone': olderLook,
  'Surveys: hidden, locked or deleted in a class, and what a colleague sees': closedInClass,
  'Surveys: beside the lessons of a class, answered from there': besideLessons,
  'Surveys: in a lesson, the class is asked and a learner answers there': inALesson,
  'Surveys: a survey is written on its page and kept': making,
  'Surveys: a class is asked, and a learner answers': classAnswers,
  'Surveys: anyone with a link answers, and nothing says who': anyone,
  'Surveys: every ready-made survey opens with nothing to put right': readyMade,
  'Surveys: made on a phone': onAPhone,
  ...surveyResultJourneys,
  ...surveyLanguageJourneys,
  ...surveySmoothJourneys,
  ...surveyEverydayJourneys,
};
