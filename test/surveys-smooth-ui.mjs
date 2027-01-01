// Nothing in a survey moves, empties or says something wrong for a moment. Journeys of test/smoke.mjs, joined in surveys-ui.mjs.
// They watch every frame, with the server a little slow, as it is for a teacher.
import assert from 'node:assert/strict';
import { sent } from './surveys-results-ui.mjs';

const until = async (p, ok, what) => { for (let i = 0; i < 80; i++) { if (await ok()) return; await p.waitForTimeout(100); } throw Error(`Not so: ${what}`); };
const tab = (p, name) => p.locator('.sv-tabs').getByRole('tab', { name }).click();
/** Everything `what` (a function in the page) said, frame by frame, until `seen` is called. */
const watch = (p, what) => p.evaluate((f) => { const say = new Function(`return (${f})()`), o = (window.__seen = []); window.__on = true; const next = () => { const v = say(); if (o.at(-1) !== v) o.push(v); if (window.__on) requestAnimationFrame(next); }; next(); }, String(what));
const seen = (p) => p.evaluate(() => { window.__on = false; return window.__seen; });
const slow = (p, ms) => p.evaluate((ms) => sessionStorage.setItem('mockSurveyMs', String(ms)), ms);
const q = (id, prompt, options) => ({ id, type: 'single', prompt, options });
const LONG = { v: 1, intro: '', layout: 'one', look: 'paper', art: 'mountain', anonymous: false, sections: [{ id: 's1', title: '', text: '', questions: [
  q('a1', 'How was the speed?', ['Too slow', 'Just right', 'Too fast']), q('a2', 'Which part helped you most?', ['Speaking', 'Reading', 'Listening', 'Writing', 'Words', 'Grammar', 'Sounds', 'Games']),
  q('a3', 'What would you like more of?', ['Songs', 'Films', 'Stories', 'Talks', 'Plays', 'News', 'Poems', 'Maps']), q('a4', 'How much homework do you want?', ['Less', 'The same', 'More']), q('a5', 'When do you study?', ['Morning', 'Evening', 'At weekends']),
] }], end: { title: 'Thank you', text: '' } };

async function writing({ p, errors }, BASE) {
  const { id } = await sent(p, BASE); await p.evaluate(async ([id, form]) => { const { adminDb: db } = await import('/test/mock/quiz-admin.ts'); await db.doc(`sharedDocs/${id}`).update({ survey: form }); }, [id, LONG]);
  await slow(p, 300); await p.goto(`${BASE}/doc/${id}`); const card = (n) => p.locator('.svc-card').nth(n); await card(4).waitFor(); await p.locator('.svc-now').getByText('Show the changes').waitFor();
  // Every page is as high from the start as when it is drawn, so the list on the left goes to the right place at once.
  const heights = () => p.locator('.svc-card .svc-sheet').evaluateAll((l) => l.map((x) => Math.round(x.offsetHeight / 4)));
  const before = await heights(); await p.locator('.svo-item .svo-row').nth(4).click(); await p.waitForTimeout(1200);
  const place = (n) => p.evaluate((n) => Math.round(document.querySelectorAll('.svc-card')[n].getBoundingClientRect().top - document.querySelector('.svc').getBoundingClientRect().top), n);
  // A busy computer may still be drawing: where it stays is what counts.
  let top = await place(4); for (let same = 0, i = 0; same < 4 && i < 40; i++) { await p.waitForTimeout(150); const now = await place(4); same = now === top ? same + 1 : 0; top = now; }
  assert.ok((top >= 0 && top <= 40) || await p.evaluate(() => { const s = document.querySelector('.svc'); return s.scrollTop + s.clientHeight >= s.scrollHeight - 2; }), `the last question is where it was asked for: ${top}`); assert.deepEqual((await heights()).slice(1, 4), before.slice(1, 4), 'a page is as high before it is drawn');
  // What is pressed in a question that isn't chosen stays under the mouse, and the first press does its work.
  for (const [from, to] of [[4, 1], [1, 2], [2, 1]]) {
    await card(from).locator('.svc-prompt').click(); const add = card(to).locator('.svc-more .svc-add').first(), rows = await card(to).locator('.svc-row').count();
    await add.evaluate((e) => { document.querySelector('.svc').scrollTop += e.getBoundingClientRect().top - 450; }); await p.waitForTimeout(200);
    const r = await add.boundingBox(); await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2); await p.mouse.down(); await p.waitForTimeout(90); assert.ok(Math.abs((await add.boundingBox()).y - r.y) < 1, 'it doesn’t move while it is pressed'); await p.mouse.up();
    await until(p, async () => await card(to).locator('.svc-row').count() === rows + 1, 'one press adds one choice'); assert.equal(await card(to).getAttribute('data-on'), 'true');
  }
  // The words of a question stay in their place as it is chosen, and as the line over the page changes.
  await card(4).locator('.svc-prompt').click(); const words = card(3).locator('.svc-prompt'); await words.evaluate((e) => { document.querySelector('.svc').scrollTop += e.getBoundingClientRect().top - 450; }); await p.waitForTimeout(200);
  const y = (await words.boundingBox()).y; await words.click(); await p.waitForTimeout(400); assert.ok(Math.abs((await words.boundingBox()).y - y) < 1.5, 'choosing it doesn’t move it');
  // The letter after Enter goes to the new choice, however fast somebody writes.
  const last = card(3).locator('.svc-row textarea').last(); await last.click(); await p.keyboard.press('End');
  // Enter and the next letter in one go, as they come when the page is busy.
  const cdp = await p.context().newCDPSession(p); await Promise.all([cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' }), cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 }), ...[...'Much'].map((text) => cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: text, text }))]); await p.waitForTimeout(200);
  assert.deepEqual((await card(3).locator('.svc-row textarea').evaluateAll((l) => l.map((x) => x.value))).slice(-2), ['More', 'Much']);
  // Another tab and back: where it was.
  const at = await p.locator('.svc').evaluate((e) => e.scrollTop); assert.ok(at > 300); await tab(p, /^Answers/); await p.locator('.sva').waitFor(); await tab(p, /^Questions/); await p.locator('.svc-card').first().waitFor(); await p.waitForTimeout(600);
  assert.ok(Math.abs(await p.locator('.svc').evaluate((e) => e.scrollTop) - at) < 3, 'the page is where it was left');
  // Another look: its pictures take the place of the ones before, and the pane doesn't close up and open again.
  await p.getByRole('tab', { name: 'Survey', exact: true }).click(); const look = (name) => p.locator('.svs-looks').getByRole('radio', { name, exact: true }); await look('Letter').waitFor(); await p.waitForTimeout(800);
  await watch(p, () => document.querySelectorAll('.svs-arts [role=radio]').length); for (const name of ['Letter', 'Bold colour', 'Cut paper']) { await look(name).click(); await p.waitForTimeout(500); } assert.deepEqual(await seen(p), [7]);
  assert.equal(errors.length, 0, errors.join('; '));
}

async function numbers({ p, errors }, BASE) {
  const { id, desk, answer } = await sent(p, BASE); await desk({ do: 'to', classes: await p.evaluate(() => window.surveyClasses), people: [], org: false });
  await answer(6); await slow(p, 500); await tab(p, /^Dashboard/); await p.locator('.dsh-block .svd-col').first().waitFor(); await tab(p, /^Answers/); await p.getByRole('button', { name: 'By question' }).click(); await p.locator('.sva-q .svd-cols, .sva-q .svd-bars, .sva-q .svd-wholes').first().waitFor(); await p.waitForTimeout(900);
  // From one tab to another nothing is asked for again before it shows.
  const look = () => [document.querySelectorAll('.sva-q, .dsh-block').length > 2, document.querySelectorAll('.svd-col, .svd-bars').length > 0, !!document.querySelector('.sva-wait')].join();
  for (const name of [/^Dashboard/, /^Answers/, /^Dashboard/]) { await watch(p, look); await tab(p, name); await p.waitForTimeout(700); assert.deepEqual([...new Set(await seen(p))], ['true,true,false'], `everything is there at once: ${name}`); }
  // An answer comes while the page is open: every number changes together, and nothing else moves.
  const band = () => [...document.querySelectorAll('.dsb-n, .dsb-below')].map((x) => x.textContent).join(' · '), was = await p.evaluate(`(${band})()`);
  await watch(p, band); await answer(1, { from: 6 }); await until(p, async () => /^7/.test(await p.locator('.dsb-n').textContent()), 'the new answer'); await p.waitForTimeout(2000);
  const said = await seen(p); assert.equal(said.length, 2, `it changes once: ${said.join(' | ')}`); assert.equal(said[0], was);
  // A block that isn't chosen stays under the mouse from the moment its handle is pressed.
  const it = p.locator('.dsh-block').nth(1); await it.scrollIntoViewIfNeeded(); await it.hover(); const grip = it.locator('.svc-grip'), g = await grip.boundingBox(); await p.mouse.move(g.x + 6, g.y + 6); await p.mouse.down(); await p.mouse.move(g.x + 6, g.y + 16); await p.mouse.move(g.x + 6, g.y + 26); await p.waitForTimeout(400);
  const now = await grip.boundingBox(); assert.ok(Math.abs(now.x - g.x) < 2 && Math.abs(now.y - g.y - 20) < 2, `it is held where it was taken: ${Math.round(now.x - g.x)}, ${Math.round(now.y - g.y)}`); await p.keyboard.press('Escape'); await p.mouse.up(); await until(p, async () => await it.getAttribute('data-on') === 'true', 'then it is chosen');
  assert.ok(id); assert.equal(errors.length, 0, errors.join('; '));
}

async function link({ p, errors }, BASE) {
  const { id, desk } = await sent(p, BASE); await desk({ do: 'link', on: true }); const token = await p.evaluate((id) => JSON.parse(localStorage.getItem('mockfs'))[`surveys/${id}`].link.token, id);
  await p.goto(`${BASE}/dev.html?as=Mia`); await p.waitForFunction(() => window.__mockReady || window.__mockDone); await p.goto(`${BASE}/survey/${token}`); await p.locator('.svy-go').waitFor();
  // The account is slow to come: the survey doesn't wait for it, and stays when it does.
  await p.evaluate(() => sessionStorage.setItem('mockfs-faults', JSON.stringify([{ op: 'get', path: 'users/', count: 9, delay: 2500 }]))); await p.reload(); await p.locator('.svy-go').waitFor();
  await p.evaluate(() => { document.querySelector('.svy').dataset.same = ''; }); const go = p.locator('.svy-go'), y = (await go.boundingBox()).y; await p.locator('.svy-name input').pressSequentially('Ana', { delay: 40 });
  assert.equal((await go.boundingBox()).y, y, 'the page stays still as the name is written'); assert.equal((await go.innerText()).trim(), 'Start');
  await watch(p, () => (document.querySelector('.svy[data-same]') ? 'here' : 'gone')); await go.click(); await p.locator('.svy-q').waitFor(); await p.waitForTimeout(3200); assert.deepEqual(await seen(p), ['here']); await p.locator('.svy-q').waitFor();
  assert.equal(errors.length, 0, errors.join('; '));
}

export const surveySmoothJourneys = {
  'Surveys: writing one, nothing moves under the mouse and no letter is lost': writing,
  'Surveys: answers and the dashboard stay on the page while new ones come': numbers,
  'Surveys: a link opens before the account is known, and stays': link,
};
