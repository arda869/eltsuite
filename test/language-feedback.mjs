// AI Language Feedback: one app for writing and speaking tasks (src/feedback/FeedbackStart.tsx, src/pages/AppFiles.tsx).
// Journeys of test/smoke.mjs.
import assert from 'node:assert/strict';

const pic = (p, name) => (process.env.SMOKE_SHOT ? p.screenshot({ path: `${process.env.SMOKE_SHOT}-${name}.png` }) : null);

/** Tasks of the three kinds, used in the class's lesson, with 3 texts, 2 conversations and 1 recording to check. */
export const seedFeedback = (p, { classId, itemId }) => p.evaluate(async ({ classId, itemId }) => {
  const { doc, setDoc, updateDoc, serverTimestamp } = await import('/test/mock/firestore.ts'), { newSharedDoc } = await import('/src/lib/sharedDocs.ts'), t = await import('/src/tools/templates.ts');
  const fs = JSON.parse(localStorage.getItem('mockfs')), me = { uid: 'teacher1', name: 'Arda' }, className = fs[`classes/${classId}`].name, lesson = fs[`classes/${classId}/items/${itemId}`].title;
  const learners = Object.entries(fs).filter(([k, v]) => k.startsWith(`classes/${classId}/learners/`) && v.authUid).map(([k, v]) => ({ learnerId: k.split('/').pop(), uid: v.authUid, name: v.displayName }));
  const who = (n) => learners[n % learners.length], general = { kind: 'general', areas: [], guide: null };
  const make = async (kind, title, tool, use) => {
    const id = await newSharedDoc(me, kind, title, '', { tool });
    if (use) await updateDoc(doc({}, 'sharedDocs', id), { used: { [use.taskId]: { classId, className, itemId, lesson, at: Date.now(), ...use } } });
    return id;
  };
  const answer = (taskId, qid, n, response) => { const l = who(n); return setDoc(doc({}, 'classes', classId, 'answers', `${taskId}_${l.uid}_${n}`), { itemId, taskId, learnerId: l.learnerId, learnerUid: l.uid, checked: true, waiting: true, toMark: [qid], responses: { [qid]: response }, submittedAt: Date.now(), at: serverTimestamp() }); };
  const task = (id, title, node) => setDoc(doc({}, 'classes', classId, 'items', itemId, 'tasks', id), { title, order: 90, content: { type: 'doc', content: [node] } });
  const [w1, w2] = t.WRITE_TEMPLATES, [c1, c2] = t.TALK_TEMPLATES, [s1, s2] = t.SAY_TEMPLATES, ids = {};
  await task('lfwrite', w1.name, { type: 'writing', attrs: { id: 'w1', minWords: 0, getsBack: general } });
  await task('lfsay', s1.name, { type: 'pronunciation', attrs: { ...s1.say, id: 's1' } });
  ids.saySpare = await make('say', s2.title, { say: s2.say });
  ids.talkSpare = await make('talk', c2.name, { talk: c2.talk });
  ids.writeSpare = await make('write', w2.name, { write: w2.write });
  ids.say = await make('say', s1.title, { say: s1.say }, { taskId: 'lfsay', nodeId: 's1' });
  ids.talk = await make('talk', c1.name, { talk: c1.talk }, { taskId: 'lftalk', nodeId: 'lfact' });
  ids.write = await make('write', w1.name, { write: w1.write }, { taskId: 'lfwrite', nodeId: 'w1' });
  for (const n of [0, 1, 2]) await answer('lfwrite', 'w1', n, 'My brother go there every day. He like the park because it is quiet.');
  await answer('lfsay', 's1', 0, { files: [{ id: 'lff1', name: 'f1.webm', secs: 4 }] });
  for (const n of [0, 1]) await setDoc(doc({}, 'classes', classId, 'feedbackChecks', `talk_lf${n}`), { kind: 'talk', taskKey: 'talk_lfact', link: `/ai-conversation/check/${classId}/lfact`, title: c1.name, uid: who(n).uid, name: who(n).name, itemId, sessionId: `lf${n}`, activityId: 'lfact', turns: [], draft: { ...general, well: 'You ask clearly.', quotes: [], fix: null, next: 'Say please.' }, mistakes: [], state: 'waiting', opened: false, edit: null, at: Date.now() });
  return ids;
}, { classId, itemId });

const wide = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const cards = (p) => p.locator('.fbs > section');

async function startPage({ p, demo, errors }, BASE, axe) {
  // Nothing made yet: the two ways to start, and no row about checking.
  await p.goto(`${BASE}/language-feedback`); await cards(p).first().waitFor();
  assert.deepEqual(await cards(p).locator('h2').allInnerTexts(), ['Writing', 'Speaking']);
  assert.equal(await p.getByText('Pronunciation', { exact: true }).count(), 0, 'pronunciation is part of Speaking, not a third choice');
  assert.equal(await p.locator('.fbs-due').count(), 0, 'nothing waits, so nothing says so');
  await seedFeedback(p, demo); await p.reload();
  const due = p.getByRole('region', { name: 'To check' }); await due.getByText('3 texts, 2 conversations and 1 recording', { exact: true }).waitFor();
  assert.ok((await due.boundingBox()).y < (await cards(p).first().boundingBox()).y, 'what waits comes first');
  const row = (name) => p.locator('.af-row').filter({ has: p.locator('.fbs-n') }).filter({ hasText: name });
  assert.equal(await p.locator('.af-row').count(), 6); assert.equal(await p.locator('.af-row .fbs-n').count(), 3);
  assert.match(await row('Speaking · Conversation').innerText(), /2 to check[\s\S]*Demo class/); assert.match(await row('Speaking · Pronunciation').innerText(), /1 to check/); assert.match(await row('Writing').first().innerText(), /3 to check/);
  await axe(p, 'AI Language Feedback'); await pic(p, 'start');
  // One choice for the ready-made tasks and the list; the address keeps it.
  const made = p.locator('.mk-make'), names = () => made.locator('.mk-card b').allInnerTexts(), some = await names(); await made.getByRole('button', { name: /^Show all/ }).click(); const all = await names(); assert.ok(all.length > some.length, `${some.length} of ${all.length}`);
  const show = p.getByRole('radiogroup', { name: 'Show' });
  await show.getByRole('radio', { name: 'Speaking', exact: true }).click(); assert.equal(await p.locator('.af-row').count(), 4); const speaking = await names(); assert.match(p.url(), /show=speaking$/);
  await p.keyboard.press('ArrowLeft'); await show.getByRole('radio', { name: 'Writing', exact: true, checked: true }).waitFor(); assert.equal(await p.locator('.af-row').count(), 2); const writing = await names();
  assert.ok(writing.length >= 4 && speaking.length >= 8 && writing.length + speaking.length === all.length && !speaking.some((x) => writing.includes(x)), `${writing} / ${speaking}`);
  // One press opens what waits first.
  await due.getByRole('link').click(); await p.waitForURL(/\/language-feedback\/(texts|conversations|recordings)\//); await p.locator('.chq-row, .chw').first().waitFor();
  assert.equal(errors.length, 0, errors.join('; '));
}

async function speaking({ p, errors }, BASE, axe) {
  const ask = async () => { await p.goto(`${BASE}/language-feedback`); await p.getByRole('button', { name: 'Make a speaking task' }).click(); const w = p.getByRole('dialog', { name: 'How will learners speak?' }); await w.waitFor(); return w; };
  const w = await ask(); assert.deepEqual(await w.locator('.nm-words strong').allInnerTexts(), ['A conversation', 'Pronunciation']); await axe(p, 'How will learners speak?'); await pic(p, 'how');
  // By keyboard: the first choice has the cursor, the arrows move, Escape closes, Enter makes the task.
  assert.match(await p.evaluate(() => document.activeElement.innerText), /A conversation/); await p.keyboard.press('Escape'); await w.waitFor({ state: 'detached' });
  await ask(); await p.keyboard.press('ArrowRight'); await p.keyboard.press('Enter'); await p.waitForURL(/\/doc\//);
  const steps = p.locator('.xt-step h2'), titles = ['1The task', '2Feedback for learners'], step = (name) => p.getByRole('region', { name, exact: true }); await steps.first().waitFor();
  assert.deepEqual((await steps.allTextContents()), titles); await p.getByLabel('What learners record').waitFor();
  // Suggestions are off here: the page says who listens, and never that AI does.
  await step('The task').getByRole('button', { name: /Long and short vowels/ }).click(); await step('Feedback for learners').getByText('You listen to each recording and write the feedback.').waitFor();
  assert.doesNotMatch(await step('Feedback for learners').innerText(), /\bAI\b|suggest/); await step('Feedback for learners').getByRole('radio', { name: /certain areas/ }).click(); await p.getByText('Areas of pronunciation, up to three').waitFor();
  await axe(p, 'Pronunciation');
  // A conversation has the same two steps. It has no pronunciation feedback, says why, and makes the task that has.
  await ask(); await p.keyboard.press('Enter'); await p.waitForURL(/\/doc\//); await p.getByLabel('The situation').fill('You are at a hotel. Your room is too noisy.');
  assert.deepEqual(await steps.allTextContents(), titles); assert.match(await p.locator('.dp-bar').innerText(), /AI Language Feedback/);
  await step('Feedback for learners').getByRole('radio', { name: /certain areas/ }).click(); assert.equal(await step('Feedback for learners').getByRole('button', { name: /^pronunciation/i }).count(), 0, 'no pronunciation among the areas of a conversation');
  await axe(p, 'A conversation'); const at = p.url();
  await p.getByRole('button', { name: 'Make a pronunciation task' }).click(); await p.waitForURL((u) => /\/doc\//.test(u.pathname) && u.href !== at); assert.equal(await p.getByLabel('Topic to discuss next').inputValue(), 'You are at a hotel. Your room is too noisy.');
  // Add to a lesson is in the bar, and nowhere else on the page.
  assert.equal(await p.getByRole('button', { name: /Add to a lesson|Choose a lesson/ }).count(), 1);
  assert.equal(errors.length, 0, errors.join('; '));
}

async function oldAddresses({ p, demo, errors }, BASE) {
  await seedFeedback(p, demo); const { classId, itemId } = demo;
  for (const [from, to] of [
    ['/writing-feedback', '/language-feedback?show=writing'], ['/ai-conversation', '/language-feedback?show=speaking'], ['/pronunciation', '/language-feedback?show=speaking'],
    [`/writing-feedback/read/${classId}/${itemId}/lfwrite/w1?of=x`, `/language-feedback/texts/${classId}/${itemId}/lfwrite/w1?of=x`], [`/ai-conversation/check/${classId}/lfact`, `/language-feedback/conversations/${classId}/lfact`], [`/pronunciation/check/${classId}/${itemId}/lfsay/s1`, `/language-feedback/recordings/${classId}/${itemId}/lfsay/s1`],
  ]) {
    await p.goto(BASE + from); await p.waitForURL((u) => u.pathname + u.search === to, { timeout: 15000 }).catch(() => { throw Error(`${from} went to ${p.url()}`); });
    await p.locator(from.split('/').length > 2 ? '.chq-row, .chw' : '.fbs').first().waitFor();
  }
  // One tile in place of three, and Search finds it by the old names.
  await p.goto(BASE + '/language-feedback'); await p.getByRole('button', { name: /^Apps|All apps/ }).first().click(); const tools = p.locator('.is-tools'); await tools.first().waitFor();
  const names = (await tools.first().innerText()).split('\n').map((x) => x.trim()).filter(Boolean); assert.deepEqual(names, ['AI Language Feedback', 'Flashcards', 'Map maker', 'Chart maker']); await p.keyboard.press('Escape');
  for (const q of ['writing feedback', 'speaking feedback', 'pronunciation', 'AI conversation']) { await p.keyboard.press('Control+k'); await p.locator('.sp-back input').first().fill(q); await p.locator('.sp-row').filter({ hasText: 'AI Language Feedback' }).first().waitFor({ timeout: 15000 }).catch(() => { throw Error(`“${q}” doesn’t find the app`); }); await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); }
  assert.equal(errors.length, 0, errors.join('; '));
}

async function onAPhone(s, BASE, axe) {
  const { p, demo, errors } = s; await seedFeedback(p, demo);
  for (const width of [390, 360]) {
    await p.setViewportSize({ width, height: 844 }); await p.goto(`${BASE}/language-feedback`); await p.locator('.fbs-n').first().waitFor();
    const [a, b] = [await cards(p).nth(0).boundingBox(), await cards(p).nth(1).boundingBox()]; assert.ok(b.y >= a.y + a.height && a.x >= 0 && a.x + a.width <= width, 'the cards are one under the other, inside the screen');
    assert.ok(await wide(p) <= 1, `wider than ${width}`); await axe(p, `AI Language Feedback at ${width} px`); await pic(p, `phone-${width}`);
    await p.getByRole('button', { name: 'Make a speaking task' }).click(); const w = p.getByRole('dialog', { name: 'How will learners speak?' }), r = await w.boundingBox(); assert.ok(r.x >= 0 && r.x + r.width <= width + 1 && r.y >= 0 && r.y + r.height <= 845, 'the window is inside the screen');
    await w.getByRole('button', { name: /^A conversation/ }).click(); await p.waitForURL(/\/doc\//); await p.locator('.xt-step').nth(1).waitFor(); assert.ok(await wide(p) <= 1, `the task is wider than ${width}`);
  }
  assert.equal(errors.length, 0, errors.join('; '));
}

export const languageFeedbackJourneys = {
  'AI Language Feedback: what waits to be checked, Writing and Speaking, and one choice for ready-made tasks and the list': startPage,
  'A speaking task: a conversation or pronunciation, each with the same two steps': speaking,
  'The old addresses of Writing feedback, AI conversation and Pronunciation open AI Language Feedback': oldAddresses,
  'AI Language Feedback on a phone: 390 and 360 px wide': onAPhone,
};
