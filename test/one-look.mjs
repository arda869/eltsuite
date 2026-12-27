// The same thing looks the same in every app: main buttons, “you are here”, “Which class?” and the settings on the
// right of Writing feedback, Pronunciation and AI conversation. Journeys of test/smoke.mjs.
import assert from 'node:assert/strict';

const pic = (p, name) => (process.env.SMOKE_SHOT ? p.screenshot({ path: `${process.env.SMOKE_SHOT}-${name}.png` }) : null);
const look = (l) => l.evaluate((e) => { const s = getComputedStyle(e), c = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); const of = (x) => { c.clearRect(0, 0, 1, 1); c.fillStyle = x; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data]; }; const light = (x) => { const [r, g, b] = of(x); return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; }; return { h: Math.round(e.getBoundingClientRect().height * 2) / 2, r: parseFloat(s.borderTopLeftRadius), back: light(s.backgroundColor), solid: of(s.backgroundColor)[3] > 250, ink: light(s.color) }; });

const seed = (p, demo) => p.evaluate(async (id) => { const m = await import('/test/hub-fit-seed.ts'); await m.seedFitClasses(id); await m.seedFitHub({ pilot: true }); }, demo.classId);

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

async function sameCover({ p, demo }, BASE, axe) {
  await seed(p, demo);
  const set = await p.evaluate(async () => {
    const { doc, updateDoc, setDoc, serverTimestamp } = await import('/test/mock/firestore.ts');
    await updateDoc(doc({}, 'classes/fit-teens'), { themeColor: 'ochre' }); await updateDoc(doc({}, 'classes/fit-marta'), { themeColor: 'plum', cover: 'preset:books' });
    await setDoc(doc({}, 'sharedDocs/onelook'), { kind: 'flash', owner: 'teacher1', ownerName: 'Elif', title: 'Travel words', path: '', docKey: 'konelook', members: {}, memberIds: [], createdAt: serverTimestamp(), updatedAt: serverTimestamp(), flash: { fields: [{ id: 'word', name: 'Expression', type: 'text' }, { id: 'meaning', name: 'Meaning', type: 'text' }], front: ['word'], back: ['meaning'], look: { style: 'classic', font: 'serif', size: 'm', pic: 'top', align: 'center' }, answers: 'whole' } });
    await setDoc(doc({}, 'sharedDocs/onelook/cards/c0'), { order: 0, f: { word: 'ticket', meaning: 'a small piece of paper' } }); return 'onelook';
  });
  const covers = async (box) => { const out = {}; for (const name of ['A2 Teens', 'Marta']) { const row = box.locator('.cls-row', { hasText: name }); await row.waitFor(); out[name] = await row.locator('.cls-pic').evaluate((e) => [getComputedStyle(e).getPropertyValue('--accent').trim(), e.innerHTML].join(' ')); } return out; };
  const top = () => p.locator('.wn:visible').last();
  await p.goto(`${BASE}/class/${demo.classId}`); await p.getByText('Present perfect: experiences').first().waitFor();
  await p.getByRole('button', { name: /^(More|Lesson options|Options|Actions)/ }).last().click(); await p.getByRole('menuitem', { name: /^Copy…/ }).first().click(); await p.getByRole('menuitem', { name: /^To another class/ }).first().click();
  const copy = await covers(top()); assert.notEqual(copy['A2 Teens'], copy.Marta, 'the two classes have covers of their own');
  await p.goto(`${BASE}/doc/${set}`); await p.locator('.fl-tools').waitFor(); await p.getByRole('menuitem', { name: 'File', exact: true }).click(); await p.getByRole('menuitem', { name: 'Share' }).last().click(); await p.getByRole('menuitem', { name: /^With a class/ }).last().click();
  assert.deepEqual(await covers(top()), copy, 'Share shows the same covers as Copy');
  const hub = async (button, title) => { await p.goto(`${BASE}/resource-hub`); await p.getByText('Class habits survey').first().click(); await p.locator('.hb-pv').getByRole('button', { name: button }).click(); const w = p.getByRole('dialog', { name: title }); await w.waitFor(); const change = w.getByRole('button', { name: 'Change', exact: true }); await w.locator('.cls-row').or(change).first().waitFor(); if (await change.isVisible()) await change.click(); return w; };
  const add = await hub(/^Add to/, /^Add to/); assert.deepEqual(await covers(add), copy, 'the Hub’s Add window shows the same covers as Copy');
  // What doesn't fit is reached by scrolling, and fades at the edge until then.
  const body = add.locator('.wn-body'), foot = add.locator('.wn-foot'), last = add.locator('.rh-copy-main > :last-child');
  const at = () => body.evaluate((e) => ({ more: e.scrollHeight - e.clientHeight - e.scrollTop, fade: getComputedStyle(e, '::after').backgroundImage }));
  const start = await at(); assert.ok(start.more > 20 && start.fade.includes('gradient'), `the Add window is longer than its frame, with a fade: ${JSON.stringify(start)}`);
  await pic(p, 'hub-add'); await body.evaluate((e) => { e.scrollTop = e.scrollHeight; }); await p.waitForTimeout(200);
  const [end, sill, frame] = [await last.boundingBox(), await foot.boundingBox(), await body.boundingBox()]; assert.ok(end.y + end.height <= sill.y && end.y + end.height <= frame.y + frame.height - 16, 'the last words are clear of the foot and the fade');
  assert.ok((await at()).more < 2, 'the Add window scrolls to its end'); await axe(p, 'The Hub’s Add window'); await pic(p, 'hub-add-end');
  const adapt = await hub(/^Adapt/, /^Adapt/); assert.deepEqual(await covers(adapt), copy, 'the Hub’s Adapt window shows the same covers as Copy'); await axe(p, 'The Hub’s Adapt window'); await pic(p, 'hub-adapt');
  // On a phone the same rows fit.
  await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(400);
  const over = await adapt.locator('.cls-row').evaluateAll((all) => all.filter((e) => { const r = e.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth || r.height < 44 || e.scrollWidth > e.clientWidth + 1; }).length); assert.equal(over, 0, 'a class row does not fit a phone'); await pic(p, 'phone-hub-adapt');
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
    // Someone who can only view it sees what learners get, with no settings.
    if (at === '/ai-conversation') {
      await p.setViewportSize({ width: 1300, height: 900 });
      await p.evaluate(async () => { const { doc, updateDoc } = await import('/test/mock/firestore.ts'); await updateDoc(doc({}, `sharedDocs/${location.pathname.split('/').pop()}`), { owner: 'colleague9', ownerName: 'Ana', members: { teacher1: { role: 'view', name: 'Elif' } }, memberIds: ['teacher1'] }); });
      await p.reload(); await card.waitFor(); await p.waitForTimeout(800);
      assert.equal(await p.locator('.xt-form').count(), 0, 'no settings for someone who can only view'); assert.equal(await p.getByRole('button', { name: /conversation settings/ }).count(), 0, 'and nothing to open them');
      await axe(p, 'View only'); await pic(p, 'view-only');
    }
  }
}

export const oneLookJourneys = {
  'One look: main buttons are 36 px high with 10 px corners, and where you are is a pale tint, in every app': buttonsAndPlaces,
  'Which class is asked one way: the class’s cover, name, level and learners, in windows and drop-downs': whichClass,
  'A class has the same cover in Copy, Share and the Resource Hub’s Add and Adapt windows, and Add shows there is more below': sameCover,
  'Writing feedback, Pronunciation and AI conversation: what learners get is large, with the settings in the pane on the right': settingsOnTheRight,
};
