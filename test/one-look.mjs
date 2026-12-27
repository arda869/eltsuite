// The same thing looks the same in every app: main buttons, “you are here”, “Which class?” and the settings on the
// right of Writing feedback, Pronunciation and AI conversation. Journeys of test/smoke.mjs.
import assert from 'node:assert/strict';

const pic = (p, name) => (process.env.SMOKE_SHOT ? p.screenshot({ path: `${process.env.SMOKE_SHOT}-${name}.png` }) : null);
const look = (l) => l.evaluate((e) => { const s = getComputedStyle(e), c = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); const of = (x) => { c.clearRect(0, 0, 1, 1); c.fillStyle = x; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data]; }; const light = (x) => { const [r, g, b] = of(x); return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; }; return { h: Math.round(e.getBoundingClientRect().height * 2) / 2, r: parseFloat(s.borderTopLeftRadius), back: light(s.backgroundColor), solid: of(s.backgroundColor)[3] > 250, ink: light(s.color) }; });

const seed = (p, demo) => p.evaluate(async (id) => { const m = await import('/test/hub-fit-seed.ts'); await m.seedFitClasses(id); await m.seedFitHub(); }, demo.classId);

async function buttonsAndPlaces({ p, demo }, BASE, axe) {
  await seed(p, demo);
  for (const [at, main, here] of [
    ['/lessons', '.af-head .btn.primary', '.af-tabs button.on'], ['/collab', '.af-head .btn.primary', '.af-tabs button.on'], ['/flashcards', null, '.af-tabs button.on'], ['/map-maker', null, '.af-tabs button.on'], ['/my-files', '.ma-add .btn.primary', '.ma-places button.on'],
    ['/classes', '.ch-acts .btn.primary', null], ['/resource-hub', null, '.hb-side li button.on'], ['/settings', null, '.stg-place.on'],
  ]) {
    await p.goto(BASE + at);
    if (main) { const b = p.locator(main).first(); await b.waitFor(); const x = await look(b); assert.equal(x.h, 36, `${at}: the main button is ${x.h} px high`); assert.equal(x.r, 10, `${at}: the main button’s corners are ${x.r} px`); }
    if (here) { const t = p.locator(here).first(); await t.waitFor(); await t.evaluate((e) => Promise.all(e.getAnimations().map((a) => a.finished.catch(() => {})))); const x = await look(t); assert.ok(x.solid && x.back > 0.8 && x.back < 0.97 && x.ink < 0.3, `${at}: where you are is a pale tint with dark words: ${JSON.stringify(x)}`); assert.ok(x.r <= 10, `${at}: where you are has ${x.r} px corners`); }
    await axe(p, `One look: ${at}`); await pic(p, 'look' + at.replace('/', '-'));
  }
}

async function whichClass({ p, demo }, BASE, axe) {
  await seed(p, demo);
  const row = async (l, what) => { const text = await l.innerText(); assert.match(text, /\b(1 learner|\d+ learners)\b/, `${what}: how many learners`); assert.ok(!/\b1 learners/.test(text), what); assert.ok(await l.locator('.cls-pic svg, .cls-pic .cover').count(), `${what}: the class’s cover`); };
  // In a window: a row for each class.
  await p.goto(`${BASE}/class/${demo.classId}`); await p.getByText('Present perfect: experiences').first().waitFor();
  await p.getByRole('button', { name: /^(More|Lesson options|Options|Actions)/ }).last().click(); await p.getByRole('menuitem', { name: /^Copy…/ }).first().click(); await p.getByRole('menuitem', { name: /^To another class/ }).first().click();
  const copy = p.locator('.wn:visible').last(), marta = copy.getByRole('button', { name: /^Marta/ }); await marta.waitFor();
  await row(marta, 'Copy a lesson'); await marta.click(); assert.equal(await marta.getAttribute('aria-pressed'), 'true'); await copy.getByText('Copy to Marta', { exact: true }).waitFor(); await axe(p, 'Which class: copy a lesson'); await pic(p, 'class-copy');
  // Where there is less room: the same rows in a drop-down, and the keys work.
  await p.goto(`${BASE}/map-maker`); await p.locator('.mk-cards button').nth(1).click(); await p.waitForURL(/\/doc\//);
  await p.getByRole('button', { name: 'Add to a lesson' }).click();
  const add = p.getByRole('dialog', { name: 'Add to a lesson' }), box = add.getByRole('button', { name: 'Class', exact: true }); await box.click();
  const options = p.getByRole('option'); await options.first().waitFor(); await row(options.filter({ hasText: 'Marta' }), 'Add to a lesson');
  await p.waitForTimeout(300); await axe(p, 'Which class: the drop-down'); await pic(p, 'class-list');
  await p.keyboard.press('Home'); const first = (await options.first().locator('.sel-t').innerText()).split('\n')[0]; await p.keyboard.press('Enter'); await options.first().waitFor({ state: 'detached' });
  assert.equal((await box.innerText()).trim(), first, 'the class chosen with the keyboard');
  // The Resource Hub, for a class.
  await p.goto(`${BASE}/resource-hub`); await p.getByRole('button', { name: /Change class/ }).click(); await row(options.filter({ hasText: 'Marta' }), 'Resource Hub: for a class');
  await options.filter({ hasText: 'Marta' }).click(); await p.getByRole('button', { name: 'For Marta. Change class' }).waitFor();
}

async function settingsOnTheRight({ p }, BASE, axe) {
  for (const [at, label, fields, modes] of [
    ['/writing-feedback', 'task settings', ['Name', 'What learners read', 'At least how many words'], ['They write', 'They get back']],
    ['/pronunciation', 'practice settings', ['Name', 'Learners’ first language', 'Level', 'What learners record', 'Then they talk about'], ['They practise', 'They get back']],
    ['/ai-conversation', 'conversation settings', ['Name', 'The situation', 'The learner is', 'The AI partner is', 'Level', 'How long'], ['They talk', 'They get back']],
  ]) {
    await p.setViewportSize({ width: 1300, height: 900 });
    await p.goto(BASE + at); await p.locator('.mk-cards button').nth(1).click(); await p.waitForURL(/\/doc\//);
    const pane = p.getByRole('complementary', { name: label[0].toUpperCase() + label.slice(1) }), see = p.getByRole('region', { name: 'As a learner' }); await pane.waitFor();
    for (const f of fields) await pane.getByText(f, { exact: true }).first().waitFor();
    const kinds = pane.getByRole('radiogroup', { name: 'What learners get back' }).getByRole('radio'); assert.ok(await kinds.count() >= 3, `${at}: what learners get back`);
    const card = see.locator('.xt-task, .speak-card, .sy').first(); await card.waitFor();
    const [a, b] = [await card.boundingBox(), await pane.boundingBox()];
    assert.ok(a.width >= 600 && a.width <= 864, `${at}: the learner’s view is ${a.width} px wide`); assert.ok(b.x >= a.x + a.width && b.x + b.width <= 1301, `${at}: the settings are on the right`);
    await axe(p, `Settings on the right: ${at}`); await pic(p, 'pane' + at.replace('/', '-'));
    // Choosing what they get back shows it, and the switch goes back.
    await kinds.nth(0).click(); await see.getByRole('radio', { name: modes[1], checked: true }).waitFor(); await see.getByRole('radio', { name: modes[0] }).click(); await see.getByRole('radio', { name: modes[0], checked: true }).waitFor();
    // The same fold as a lesson’s, remembered for this app.
    await p.getByRole('button', { name: `Hide the ${label}` }).click(); await pane.waitFor({ state: 'hidden' }); await p.reload(); await p.getByRole('button', { name: `Show the ${label}` }).waitFor(); assert.ok(!await pane.isVisible(), `${at}: folded, and still folded after a reload`);
    await p.getByRole('button', { name: `Show the ${label}` }).click(); await pane.waitFor();
    // A phone: one under the other, nothing wider than the screen.
    await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(400);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${at} is wider than a phone`);
    const form = p.locator('.xt-form'), [f, s] = [await form.boundingBox(), await see.boundingBox()]; assert.ok(s.y >= f.y + f.height - 1, `${at}: on a phone the learner’s view is under the form`); await axe(p, `On a phone: ${at}`); await pic(p, 'phone' + at.replace('/', '-'));
  }
}

export const oneLookJourneys = {
  'One look: main buttons are 36 px high with 10 px corners, and where you are is a pale tint, in every app': buttonsAndPlaces,
  'Which class is asked one way: the class’s cover, name, level and learners, in windows and drop-downs': whichClass,
  'Writing feedback, Pronunciation and AI conversation: what learners get is large, with the settings in the pane on the right': settingsOnTheRight,
};
