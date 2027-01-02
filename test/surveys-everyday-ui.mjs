// A teacher's ordinary week with a survey: a long one written and scrolled, one changed after it was sent, a link, a reminder.
// Journeys of test/smoke.mjs, joined in surveys-ui.mjs.
import assert from 'node:assert/strict';
import { sent } from './surveys-results-ui.mjs';

const until = async (p, ok, what) => { for (let i = 0; i < 80; i++) { if (await ok()) return; await p.waitForTimeout(100); } throw Error(`Not so: ${what}`); };
const idOf = (p) => new URL(p.url()).pathname.split('/')[2];
const tab = (p, name) => p.locator('.sv-tabs').getByRole('tab', { name }).click();
const pic = (p, name) => (process.env.SMOKE_SHOT ? p.screenshot({ path: `${process.env.SMOKE_SHOT}-${name}.png` }) : null);
const blank = async (p, BASE) => { await p.goto(`${BASE}/surveys`); await p.getByRole('button', { name: /^Blank survey/ }).first().click(); await p.waitForURL(/\/doc\//); await p.locator('.svc-card').first().waitFor(); await p.waitForTimeout(900); return idOf(p); };
const write = (p, id, more) => p.evaluate(async ([id, more]) => { const { adminDb: db } = await import('/test/mock/quiz-admin.ts'), f = await db.doc(`sharedDocs/${id}`).get(); await db.doc(`sharedDocs/${id}`).update({ ...more, ...(more.survey ? { survey: { ...f.get('survey'), ...more.survey } } : {}) }); }, [id, more]);
const many = (n) => [{ id: 's1', title: '', text: '', questions: Array.from({ length: n }, (_, i) => ({ id: `q${i}`, type: 'single', prompt: `Question ${i + 1}: how was this part of the course for you?`, options: ['Good', 'Fine', 'Not good'] })) }];

/** More questions than the list on the left can show: the page stays still, and the wheel works wherever the mouse is. */
async function longOne({ p, errors }, BASE) {
  const id = await blank(p, BASE); await write(p, id, { survey: { sections: many(18) } }); await p.goto(`${BASE}/doc/${id}`); await p.locator('.svc-card').nth(17).waitFor(); await p.waitForTimeout(600);
  const top = () => p.locator('.sv-tabs').evaluate((e) => Math.round(e.getBoundingClientRect().top)), at = () => p.locator('.svc').evaluate((e) => Math.round(e.scrollTop)), was = await top();
  const slid = () => p.evaluate(() => { const l = []; for (let e = document.querySelector('.svc').parentElement; e; e = e.parentElement) if (e.scrollTop) l.push(`${e.className} ${e.scrollTop}`); return l.join(); });
  for (const n of [4, 12, 17, 0]) {
    await p.locator('.svo-item .svo-row').nth(n).click(); await p.waitForTimeout(900);
    assert.equal(await top(), was, `the tabs stay under the bar after question ${n + 1}: ${await slid()}`); assert.equal(await slid(), '', 'only the middle scrolls');
    await until(p, () => p.locator('.svc-card').nth(n).evaluate((e) => { const r = e.getBoundingClientRect(), b = document.querySelector('.svc').getBoundingClientRect(); return r.top >= b.top - 1 && r.top < b.bottom - 100; }), `question ${n + 1} shows`);
  }
  // Moved by its buttons, and a new one added: the same.
  await p.locator('.svo-item .svo-row').nth(9).click(); await p.waitForTimeout(700); await p.locator('.svc-card').nth(9).getByRole('button', { name: 'Move down', exact: true }).click(); await p.waitForTimeout(500); assert.equal(await slid(), ''); await pic(p, 'long-list');
  // The wheel over a card, over the cover, and back.
  const over = async (el, by) => { const b = await el.boundingBox(), m = await p.locator('.svc').boundingBox(); await p.mouse.move(b.x + b.width / 2, Math.min(m.y + m.height - 40, Math.max(m.y + 40, b.y + b.height / 2))); const from = await at(); await p.mouse.wheel(0, by); await until(p, async () => (await at() - from) * Math.sign(by) > 100, `the wheel scrolls over ${await el.evaluate((e) => e.className)}`); await p.waitForTimeout(200); };
  await p.locator('.svc').evaluate((e) => { e.scrollTop = 0; }); await over(p.locator('.svc-cover'), 400); await over(p.locator('.svc-card').first(), 400); await over(p.locator('.svc-card').nth(1), -300);
  assert.equal(errors.length, 0, errors.join('; '));
}

const form = (p, id) => p.evaluate((id) => JSON.parse(localStorage.getItem('mockfs'))[`sharedDocs/${id}`]?.survey, id);
const surveys = (p, id) => p.evaluate((id) => JSON.parse(localStorage.getItem('mockfs'))[`surveys/${id}`], id);
const yes = (p, name) => p.getByRole('dialog').or(p.getByRole('alertdialog')).getByRole('button', { name, exact: true }).click();

/** A choice is taken out after people have answered: the way back, Undo, and a round of its own. No answer is lost or mixed. */
async function biggerChange({ p, errors }, BASE, axe) {
  const { id, answer, desk } = await sent(p, BASE); await answer(3); await p.goto(`${BASE}/doc/${id}`); const card = p.locator('.svc-card').first(); await card.waitFor(); await p.waitForTimeout(800); const was = (await form(p, id)).sections;
  // Only words: they can go to everybody.
  await card.getByLabel('Choice 1', { exact: true }).fill('Much too slow'); await p.getByRole('button', { name: 'Send the changes' }).click(); await p.locator('.svc-now').getByText('Open. 3 answers so far.').waitFor();
  await card.click(); await card.getByRole('button', { name: 'Remove choice 3' }).click({ force: true });
  const line = p.locator('.svc-now'); await line.getByText('People have started to answer, so everyone still sees the survey as you sent it.', { exact: false }).waitFor(); await axe(p, 'A change that needs a new round'); await pic(p, 'cant-join');
  // Opened again, its page has no Undo, and the way back is still there.
  await until(p, async () => (await form(p, id)).sections[0].questions[0].options.length === 2, 'the change is kept'); await p.reload(); await line.getByRole('button', { name: 'Go back to the questions you sent' }).click();
  await until(p, async () => (await form(p, id)).sections[0].questions[0].options.join() === 'Much too slow,Just right,Too fast', 'the questions as they were sent'); await line.getByText('Open. 3 answers so far.').waitFor(); await pic(p, 'went-back');
  { const rest = (l) => l[0].questions.slice(1).map((q) => [q.id, q.type, q.prompt, q.max]); assert.deepEqual(rest((await form(p, id)).sections), rest(was), 'nothing else changed'); };
  await p.getByRole('button', { name: 'Undo', exact: true }).click(); await until(p, async () => (await form(p, id)).sections[0].questions[0].options.length === 2, 'Undo brings the change back');
  // A new round with the change. The first keeps its answers, under the choices it was asked with.
  await line.getByRole('button', { name: 'Ask again' }).click(); await p.getByText('your answers so far stay', { exact: false }).waitFor(); await yes(p, 'Ask again'); await p.getByText('Round 2 is open.', { exact: false }).waitFor(); await pic(p, 'asked-again');
  const two = await surveys(p, id); assert.deepEqual(two.rounds.map((r) => [r.n, r.count, r.open]), [[1, 3, false], [2, 0, true]]);
  const one = await desk({ do: 'table', round: 1 }); assert.equal(one.rows.length, 3); assert.equal(one.form.sections[0].questions[0].options.length, 3, 'the first round has its own choices'); assert.ok(one.rows.some((r) => r.answers.q1 === 2), 'the choice that went is still somebody’s answer');
  const now = await desk({ do: 'form' }); assert.deepEqual(now.form.sections[0].questions[0].options, ['Much too slow', 'Just right']);
  assert.equal(errors.length, 0, errors.join('; '));
}

/** An anonymous survey: nobody says whether somebody has answered, and the message offers the same two ways. */
async function biggerAnonymous({ p, errors }, BASE) {
  const { id, answer } = await sent(p, BASE, { anonymous: true }); await answer(6); await p.goto(`${BASE}/doc/${id}`); const card = p.locator('.svc-card').first(); await card.waitFor(); await p.waitForTimeout(800);
  await card.click(); await card.getByRole('button', { name: 'Remove choice 3' }).click({ force: true }); await p.getByRole('button', { name: 'Send the changes' }).click(); const line = p.locator('.svc-now'); await line.getByText('Somebody may have answered already', { exact: false }).waitFor();
  await line.getByRole('button', { name: 'Ask again' }).click(); await p.getByText('round 1 closes for good', { exact: false }).waitFor(); await yes(p, 'Ask again'); await p.getByText('Round 2 is open.', { exact: false }).waitFor();
  const s = await surveys(p, id); assert.equal(s.rounds[0].done, true); assert.equal(s.rounds[0].count, 6, 'the first round closed with its results');
  assert.equal(errors.length, 0, errors.join('; '));
}

/** Answered only by its link: its line about people who were asked by name isn't there, and the list tells people apart by time. */
async function onlyByLink(s, BASE, axe) {
  const { p, errors } = s;
  for (const anonymous of [true, false]) {
    const { id, desk } = await sent(p, BASE, { anonymous }); await desk({ do: 'to', classes: [], people: [], org: false }); await desk({ do: 'link', on: true });
    const by = (n, from = 0) => p.evaluate(async ([id, list]) => { const S = await import('/functions/surveys/core.js'), { adminDb: db } = await import('/test/mock/quiz-admin.ts'), s = (await db.doc(`surveys/${id}`).get()).data(), r = s.rounds.at(-1); for (const k of list) await S.surveyDoorFor({ db, data: { do: 'send', token: s.link.token, answers: { q1: 1, q2: 3 }, ...(s.anonymous ? {} : { name: 'Ana' }), anonymous: s.anonymous, round: r.n, form: r.form, once: `link-link-link-${k}` }, now: Date.now() - k * 60000 }); }, [id, Array.from({ length: n }, (_, i) => from + i)]);
    await by(3);
    if (!anonymous) {
      // Too few for others to see anything: said where the dashboard is shared.
      await p.goto(`${BASE}/doc/${id}?tab=dashboard&share=1`); await p.getByRole('button', { name: 'Share the dashboard' }).first().click(); await p.getByText('Only 3 people have answered so far.', { exact: false }).waitFor(); assert.match(await p.getByLabel('Who can open it with the link').innerText(), /Nobody: the link is off/); await pic(p, 'share-few'); await p.keyboard.press('Escape');
      await p.goto(`${BASE}/doc/${id}?tab=answers`); await p.locator('.sva').getByRole('button', { name: 'By person' }).click(); const at = await p.locator('.sva-people nav small').allInnerTexts(); assert.equal(new Set(at).size, 3, at.join(' | ')); for (const t of at) assert.match(t, /^By link, \d+ \w+,? \d\d:\d\d$/); await pic(p, 'by-link'); continue;
    }
    await by(3, 3); await desk({ do: 'stop' }); await desk({ do: 'board', link: true });
    for (const tab of ['answers', 'dashboard']) { await p.goto(`${BASE}/doc/${id}?tab=${tab}`); await p.locator('.dsb').getByText(/6/).first().waitFor(); await p.waitForTimeout(600); assert.equal(await p.getByText('asked by name', { exact: false }).count(), 0, `nobody was asked by name: ${tab}`); await pic(p, `link-only-${tab}`); }
    const token = (await surveys(p, id)).board.link.token, o = await s.ctx.newPage(); await o.goto(`${BASE}/dashboard/${token}`); await o.getByText('people answered').waitFor(); assert.equal(await o.getByText('asked by name', { exact: false }).count(), 0); assert.equal(await o.getByText(/\byou\b/i).count(), 0, 'somebody who is shown it asked nobody'); await axe(o, 'A shared dashboard'); await o.close();
  }
  assert.equal(errors.length, 0, errors.join('; '));
}

/** A learner who stops half way is told they have started; a reminder says that it is one. */
async function halfAndReminded(s, BASE, axe) {
  const { p, demo, errors } = s; await p.goto(`${BASE}/surveys`); await p.getByRole('button', { name: /^What do you need/ }).first().click(); await p.waitForURL(/\/doc\//); await p.locator('.svc-card').first().waitFor(); const id = idOf(p);
  const l = await s.ctx.newPage(); await l.setViewportSize({ width: 390, height: 844 }); await l.goto(`${BASE}/dev.html?as=Mia`); await l.waitForFunction(() => window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')), null, { timeout: 30000 });
  await p.getByRole('button', { name: 'Send', exact: true }).click(); const win = p.getByRole('dialog', { name: 'Send “What do you need?”' }); await win.locator('input').first().click(); await p.getByRole('option', { name: /Demo class/ }).first().click(); await win.getByRole('button', { name: 'Send the survey' }).click(); await win.getByText(/^Sent to Demo class\./).waitFor({ timeout: 30000 }); await win.getByRole('button', { name: 'Done' }).click();
  await l.goto(`${BASE}/surveys/${id}/answer?c=${demo.classId}`); await l.getByText(/Up to 8 questions/).waitFor(); await pic(l, 'cover-up-to'); await l.getByRole('button', { name: 'Start' }).click(); await l.getByText('To travel', { exact: true }).click(); await l.locator('.svy-nav .svy-go').click(); await l.getByRole('heading', { name: 'Where do you use English now?' }).waitFor();
  await l.goto(`${BASE}/`); await l.getByRole('button', { name: 'Later', exact: true }).click({ timeout: 6000 }).catch(() => {}); const card = l.locator('.lh-carry').filter({ hasText: 'What do you need?' }); await card.waitFor(); await card.getByText('Carry on', { exact: true }).waitFor(); assert.match(await card.innerText(), /Survey · You’ve started this/); await pic(l, 'carry-on');
  await l.goto(`${BASE}/?show=lessons`); await l.locator('li.item').filter({ hasText: 'What do you need?' }).getByText('You’ve started this', { exact: true }).waitFor(); await axe(l, 'A survey somebody has started');
  // The reminder, in the chat under the first message.
  await p.evaluate(async ([id]) => { const S = await import('/functions/surveys/core.js'), { adminDb: db } = await import('/test/mock/quiz-admin.ts'), s = (await db.doc(`surveys/${id}`).get()).data(), r = s.rounds.at(-1), c = s.classIds[0]; await db.doc(`classes/${c}/members/seat1`).set({ name: 'Learner 1', classId: c }, { merge: true }); await S.surveyDoorFor({ db, uid: 'seat1', data: { do: 'send', id, answers: { p1q1: 0 }, anonymous: false, round: r.n, form: r.form, once: 'once-once-once-1' }, now: Date.now() }); }, [id]);
  await p.goto(`${BASE}/doc/${id}?tab=answers`); await p.getByRole('button', { name: 'Remind people' }).click(); await p.getByRole('button', { name: 'Send the reminder' }).click(); await p.getByText(/^Sent to /).waitFor({ timeout: 30000 });
  const said = await p.evaluate((id) => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).filter(([k, v]) => /^chats\/[^/]+\/msgs\//.test(k) && v.place?.to?.includes(id)).map(([k, v]) => ({ chat: k.split('/')[1], text: v.text, shown: JSON.stringify(v.content) })), id);
  assert.ok(said.length >= 2); for (const m of said) { assert.ok(m.shown.includes(m.text.slice(0, 20)), 'the sentence stands over the card'); assert.doesNotMatch(m.text, /\?”?\./); assert.match(m.text, /I can see your name with your answers\.$/); }
  const both = said.filter((m) => m.chat === said.find((x) => x.text.startsWith('A reminder'))?.chat).map((m) => m.text).sort(); assert.equal(both.length, 2); assert.match(both[0], /^A reminder\. You haven’t answered this survey yet: “What do you need\?” I can/); assert.match(both[1], /^Please answer this survey: “What do you need\?” I can/);
  await l.goto(`${BASE}/messages`); await l.getByText(/A reminder\./).first().click(); const over = l.getByText('A reminder. You haven’t answered this survey yet:', { exact: false }).last(); await over.waitFor(); await l.getByText('Please answer this survey:', { exact: false }).last().waitFor(); await l.waitForTimeout(600); await pic(l, 'reminder'); await axe(l, 'A reminder in the chat');
  assert.equal(errors.length, 0, errors.join('; '));
}

/** A blank survey: a template can take its place until the first letter; Enter goes to the next empty line; Escape leaves the preview. */
async function small(s, BASE, axe) {
  const { p, errors } = s; await p.goto(`${BASE}/surveys`); await p.getByRole('button', { name: /^Blank survey/ }).first().click(); await p.waitForURL(/\/doc\//); const card = p.locator('.svc-card'); await card.first().waitFor();
  const offer = p.getByRole('button', { name: 'Start from a template' }); await offer.waitFor(); await axe(p, 'A blank survey'); await pic(p, 'blank');
  const words = card.first().getByLabel('Question 1', { exact: true }), y = async () => Math.round((await words.boundingBox()).y); await words.click(); await p.waitForTimeout(400); const at = await y(); await p.keyboard.type('How'); await offer.waitFor({ state: 'detached' }); assert.ok(Math.abs(await y() - at) < 2, 'the first letter moves nothing');
  await p.keyboard.type(' was it?'); await p.keyboard.press('Enter'); await p.keyboard.type('Good'); await p.keyboard.press('Enter'); await p.keyboard.type('Bad'); await p.keyboard.press('Enter'); await p.keyboard.type('Not sure'); await p.waitForTimeout(900);
  assert.deepEqual((await form(p, idOf(p))).sections[0].questions[0].options, ['Good', 'Bad', 'Not sure'], 'no empty line between them');
  const open = p.getByRole('button', { name: 'Preview', exact: true }).first(); await open.click(); await p.getByText('Try different answers. Nothing is sent.', { exact: false }).waitFor(); await p.keyboard.press('Escape'); await p.locator('.svy-preview').waitFor({ state: 'detached' }); assert.ok(await open.evaluate((e) => e === document.activeElement), 'the button has the keyboard again');
  // A new blank one, from a template.
  await p.goto(`${BASE}/surveys`); await p.getByRole('button', { name: /^Blank survey/ }).first().click(); await p.waitForURL(/\/doc\//); await offer.click(); const win = p.getByRole('dialog', { name: 'Start from a template' }); await win.getByRole('button', { name: /^What do you need/ }).click(); await axe(p, 'Templates over a blank survey'); await pic(p, 'templates'); await win.getByRole('button', { name: 'Use this template' }).click(); await win.waitFor({ state: 'detached' });
  await p.getByRole('textbox', { name: 'Question 8', exact: true }).waitFor(); await until(p, async () => p.evaluate((id) => JSON.parse(localStorage.getItem('mockfs'))[`sharedDocs/${id}`].title === 'What do you need?', idOf(p)), 'its name came too'); assert.equal(await offer.count(), 0); await pic(p, 'from-template');
  // Trying it: one box to write in has the cursor, on a computer only.
  await open.click(); await p.getByRole('button', { name: 'Start' }).click(); await p.getByRole('radio', { name: 'For study or an exam' }).check({ force: true }); await p.locator('.svy-nav button.svy-go').click(); await p.locator('form').getByRole('heading', { name: 'Which exam?' }).waitFor(); await p.keyboard.type('B2 First'); assert.equal(await p.locator('form .svq-field').inputValue(), 'B2 First'); await pic(p, 'cursor');
  assert.equal(errors.length, 0, errors.join('; '));
}

/** 10 is one number in every look, and a longer name keeps clear of the picture on the dashboard. */
async function looksFit(s, BASE) {
  const { p, errors } = s, { id, answer } = await sent(p, BASE); await answer(6);
  for (const look of ['professional', 'paper', 'bold', 'letter']) {
    await write(p, id, { title: 'How was the trip to the museum', survey: { look, art: 'mountain', sections: [{ id: 's1', title: '', text: '', questions: [{ id: 'n1', type: 'nps', prompt: 'How likely are you to tell a friend about this trip to the museum?', low: 'Not likely', high: 'Very likely' }] }] } });
    for (const [w, h] of [[1280, 800], [700, 900], [390, 844]]) {
      await p.setViewportSize({ width: w, height: h }); await p.goto(`${BASE}/doc/${id}`); await p.locator('.svc-card').first().waitFor(); await p.waitForTimeout(700);
      const tall = await p.locator('.svc-card .svq-steps .svq-opt > span').evaluateAll((l) => l.map((e) => { const r = document.createRange(); r.selectNodeContents(e); return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size; })); assert.equal(tall.length, 11); assert.ok(tall.every((n) => n === 1), `${look} ${w}: 10 on one line on the survey’s page`);
      assert.ok(await p.locator('.svc-prompt').evaluateAll((l) => l.every((e) => e.scrollHeight <= e.clientHeight + 2)), `${look} ${w}: the whole question shows`);
      const out = await p.locator('.svc-card .svq-steps .svq-opt').evaluateAll((l) => l.filter((e) => e.firstElementChild.nextElementSibling.scrollWidth > e.clientWidth + 1).length); assert.equal(out, 0, `${look} ${w}: 10 fits its step`);
    }
    await p.setViewportSize({ width: 1280, height: 800 }); await p.goto(`${BASE}/doc/${id}`); await p.locator('.svc-card').first().waitFor(); await p.waitForTimeout(500); await p.locator('.svc-card').first().scrollIntoViewIfNeeded(); await pic(p, `ten-${look}`);
    if (look === 'paper') for (const [tab, w] of [['dashboard', 1280], ['answers', 1000], ['dashboard', 900]]) { await p.setViewportSize({ width: w, height: 800 }); await p.goto(`${BASE}/doc/${id}?tab=${tab}`); await p.locator('.dsb h2').waitFor(); await p.locator('.dsb-n').waitFor(); await p.waitForTimeout(500);
      { const over = await p.evaluate(() => { const b = document.querySelector('.dsb').getBoundingClientRect(), a = document.querySelector('.lka-dash').getBoundingClientRect(), r = document.createRange(); r.selectNodeContents(document.querySelector('.dsb h2')); return Math.max(...[...r.getClientRects()].map((x) => { const y = ((x.top + x.bottom) / 2 - a.top) / a.height, half = Math.sqrt(Math.max(0, 1 - ((y - 0.62) / 1.3) ** 2)); return x.right - (a.right - a.width * half); })); }); assert.ok(over <= 0, `the name is clear of the picture at ${w} on ${tab}: ${Math.round(over)} px over`); }
      await pic(p, `head-${look}-${tab}-${w}`); }
  }
  // The list down the right is called Compare, and starts with everyone.
  await p.setViewportSize({ width: 1280, height: 800 }); await p.goto(`${BASE}/doc/${id}?tab=dashboard`); await p.locator('.dsh-by').getByText('Compare', { exact: true }).waitFor(); await p.getByLabel('Compare', { exact: true }).first().click(); assert.equal((await p.getByRole('option').allTextContents())[0], 'Everyone together'); await pic(p, 'compare');
  assert.equal(errors.length, 0, errors.join('; '));
}

export const surveyEverydayJourneys = {
  'Surveys: a bigger change after it was sent goes back, or starts a round of its own': biggerChange,
  'Surveys: a bigger change to an anonymous one closes its round with the results': biggerAnonymous,
  'Surveys: answered only by a link, nothing is said about people asked by name': onlyByLink,
  'Surveys: half answered it says so, and a reminder reads as one': halfAndReminded,
  'Surveys: a blank one offers the templates, and the keyboard goes on to the next line': small,
  'Surveys: 10 is one number and a longer name clears the picture, in every look': looksFit,
  'Surveys: a long one stays still while its questions are chosen, and scrolls wherever the mouse is': longOne,
};
