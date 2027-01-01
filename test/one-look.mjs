// The same thing looks the same in every app: main buttons, “you are here”, “Which class?” and the settings on the
// right of every task in AI Language Feedback. Journeys of test/smoke.mjs.
import assert from 'node:assert/strict';
import { button, fakeMic } from './recording-everyday.mjs';
import { seedPdf } from './pdf-edit-journey.mjs';

const pic = (p, name) => (process.env.SMOKE_SHOT ? p.screenshot({ path: `${process.env.SMOKE_SHOT}-${name}.png` }) : null);
const look = (l) => l.evaluate((e) => { const s = getComputedStyle(e), c = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); const of = (x) => { c.clearRect(0, 0, 1, 1); c.fillStyle = x; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data]; }; const light = (x) => { const [r, g, b] = of(x); return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; }; return { h: Math.round(e.getBoundingClientRect().height * 2) / 2, r: parseFloat(s.borderTopLeftRadius), back: light(s.backgroundColor), solid: of(s.backgroundColor)[3] > 250, ink: light(s.color) }; });

const seed = (p, demo) => p.evaluate(async (id) => { const m = await import('/test/hub-fit-seed.ts'); await m.seedFitClasses(id); await m.seedFitHub({ pilot: true }); }, demo.classId);

async function buttonsAndPlaces({ p, demo }, BASE, axe) {
  await seed(p, demo);
  for (const [at, main, here] of [
    ['/lessons', '.af-head .btn.primary', '.af-tabs button.on'], ['/collab', '.af-head .btn.primary', '.af-tabs button.on'], ['/flashcards', null, '.af-tabs button.on'], ['/my-files', '.ma-add .btn.primary', '.ma-places button.on'],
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
  await p.getByRole('button', { name: /^(More|Lesson options|Options|Actions)/ }).last().click(); await p.getByRole('menuitem', { name: 'Copy to another class…' }).first().click();
  const copy = p.locator('.wn:visible').last(), marta = copy.getByRole('button', { name: /^Marta/ }); await marta.waitFor();
  await row(marta, 'Copy a lesson'); await marta.click(); assert.equal(await marta.getAttribute('aria-pressed'), 'true'); await copy.getByText('Copy to Marta', { exact: true }).waitFor(); await axe(p, 'Which class: copy a lesson'); await pic(p, 'class-copy');
  // Where there is less room: the same rows in a drop-down, and the keys work.
  // The game comes after Add to a class was pressed, as on a slow connection: it asks about the sample words once.
  let come; const pressed = new Promise((ok) => { come = ok; }), game = '**/src/minigames/MiniFile.tsx*'; await p.route(game, async (r) => { await pressed; await r.continue(); });
  await p.goto(`${BASE}/minigames`); await p.locator('.mk-cards button').nth(1).click(); await p.waitForURL(/\/doc\//);
  await p.locator('.dp-add').click(); come(); const yes = p.getByRole('button', { name: 'Add it', exact: true }); await yes.or(p.getByRole('dialog', { name: 'Add to a class' })).first().waitFor(); if (await yes.isVisible()) await yes.click(); await p.unroute(game);
  const add = p.getByRole('dialog', { name: 'Add to a class' }); await add.getByRole('radio', { name: 'In a lesson' }).click(); const box = add.getByRole('button', { name: 'Class', exact: true }); await box.click();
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
  await p.getByRole('button', { name: /^(More|Lesson options|Options|Actions)/ }).last().click(); await p.getByRole('menuitem', { name: 'Copy to another class…' }).first().click();
  const copy = await covers(top()); assert.notEqual(copy['A2 Teens'], copy.Marta, 'the two classes have covers of their own');
  await p.goto(`${BASE}/doc/${set}`); await p.locator('.fl-tools').waitFor(); await p.getByRole('menuitem', { name: 'File', exact: true }).click(); await p.getByRole('menuitem', { name: 'Add to a class…' }).last().click();
  assert.deepEqual(await covers(top()), copy, 'Add to a class shows the same covers as Copy');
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

// A blank task in AI Language Feedback, the way a teacher makes one.
const makeFeedback = async (p, BASE, kind) => {
  await p.goto(BASE + '/language-feedback'); await p.getByRole('button', { name: kind === 'writing' ? 'Make a writing task' : 'Make a speaking task' }).click();
  if (kind !== 'writing') await p.getByRole('dialog', { name: 'How will learners speak?' }).getByRole('button', { name: kind === 'conversation' ? /^A conversation/ : /^Pronunciation/ }).click();
  await p.waitForURL(/\/doc\//);
};
async function settingsOnTheRight({ p }, BASE, axe) {
  for (const [at, label, fields, modes] of [
    ['writing', 'task settings', ['Name', 'What learners read', 'Minimum number of words'], ['Task', 'Feedback']],
    ['pronunciation', 'task settings', ['Name', 'Learners’ first language', 'Level', 'What learners record', 'Topic to discuss next'], ['Task', 'Feedback']],
    ['conversation', 'task settings', ['Name', 'The situation', 'The learner is', 'The AI partner is', 'Level', 'How long'], ['Task', 'Feedback']],
  ]) {
    await p.setViewportSize({ width: 1300, height: 900 });
    await makeFeedback(p, BASE, at);
    const pane = p.getByRole('complementary', { name: label[0].toUpperCase() + label.slice(1) }), see = p.getByRole('region', { name: 'As a learner' }); await pane.waitFor();
    for (const f of fields) await pane.getByText(f, { exact: true }).first().waitFor();
    const kinds = pane.getByRole('radiogroup', { name: 'Feedback for learners' }).getByRole('radio'); assert.ok(await kinds.count() >= 3, `${at}: what learners get back`);
    const card = see.locator('.xt-task, .speak-card, .sy').first(); await card.waitFor();
    const [a, b] = [await card.boundingBox(), await pane.boundingBox()];
    assert.ok(a.width >= 600 && a.width <= 864, `${at}: the learner’s view is ${a.width} px wide`); assert.ok(b.x >= a.x + a.width && b.x + b.width <= 1301, `${at}: the settings are on the right`);
    await axe(p, `Settings on the right: ${at}`); await pic(p, 'pane-' + at);
    // Choosing what they get back shows it, and the switch goes back.
    await kinds.nth(0).click(); await see.getByRole('radio', { name: modes[1], exact: true, checked: true }).waitFor(); await see.getByRole('radio', { name: modes[0], exact: true }).click(); await see.getByRole('radio', { name: modes[0], exact: true, checked: true }).waitFor();
    // The same fold as a lesson’s, remembered for this app.
    await p.getByRole('button', { name: `Hide the ${label}` }).click(); await pane.waitFor({ state: 'hidden' }); await p.reload(); await p.getByRole('button', { name: `Show the ${label}` }).waitFor(); assert.ok(!await pane.isVisible(), `${at}: folded, and still folded after a reload`);
    await p.getByRole('button', { name: `Show the ${label}` }).click(); await pane.waitFor();
    // A phone: the settings alone, and what learners get opens over them; nothing wider than the screen.
    await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(400);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${at} is wider than a phone`);
    await p.locator('.xt-form').waitFor(); assert.equal(await see.count(), 0, `${at}: on a phone the page is only the settings`); await p.locator('.phone-foot').getByRole('button', { name: 'As a learner' }).click(); await p.getByRole('dialog', { name: 'As a learner' }).locator('.xt-task, .speak-card, .sy').first().waitFor(); await p.getByRole('dialog', { name: 'As a learner' }).getByRole('button', { name: 'Close' }).click(); await p.getByRole('dialog', { name: 'As a learner' }).waitFor({ state: 'detached' }); await axe(p, `On a phone: ${at}`); await pic(p, 'phone-' + at);
    // Someone who can only view it sees what learners get, with no settings.
    if (at === 'conversation') {
      await p.setViewportSize({ width: 1300, height: 900 });
      await p.evaluate(async () => { const { doc, updateDoc } = await import('/test/mock/firestore.ts'); await updateDoc(doc({}, `sharedDocs/${location.pathname.split('/').pop()}`), { owner: 'colleague9', ownerName: 'Ana', members: { teacher1: { role: 'view', name: 'Elif' } }, memberIds: ['teacher1'] }); });
      await p.reload(); await card.waitFor(); await p.waitForTimeout(800);
      assert.equal(await p.locator('.xt-form').count(), 0, 'no settings for someone who can only view'); assert.equal(await p.getByRole('button', { name: /task settings/ }).count(), 0, 'and nothing to open them');
      await axe(p, 'View only'); await pic(p, 'view-only');
    }
  }
}

// Share, then Add to a lesson: last of the file’s own buttons, and the only filled one. What a file has more of comes before Comments.
const barOf = (p) => p.evaluate(() => {
  const bar = document.querySelector('.dp-bar, .sx-bar'), seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const name = (e) => (e.getAttribute('aria-label') || e.innerText).trim().replace(/\s+/g, ' ');
  const all = [...bar.querySelectorAll('.dp-acts button, .dp-acts a, .sx-tools button')].filter((e) => seen(e) && !e.closest('.pml, .cd-people, .apps-grid-anchor, .account-anchor') && !/Schwa/.test(name(e)));
  return { names: all.map(name), filled: all.filter((e) => e.classList.contains('primary')).map(name), heights: [...new Set(all.map((e) => Math.round(e.getBoundingClientRect().height)))], over: Math.max(0, ...[...bar.querySelectorAll('button, a')].filter(seen).map((e) => Math.round(e.getBoundingClientRect().right - innerWidth))), wide: document.documentElement.scrollWidth - innerWidth };
});
const add = (p, name = 'Add to a lesson') => p.getByRole('dialog', { name });
// What can stand on its own in a class says so on its button.
const addName = (name) => (['writing', 'pronunciation', 'conversation', 'flashcards', 'minigame', 'document', 'pdf', 'recording'].includes(name) ? 'Add to a class' : 'Add to a lesson');
const filesOf = (p, BASE) => {
  const make = async (at) => { await p.goto(BASE + at); await p.locator('.mk-cards button').nth(1).click(); await p.waitForURL(/\/doc\//); };
  // Maps and charts are made in a lesson now. The files made before still open, with the same bar.
  const figure = async (kind) => { await p.goto(`${BASE}/my-files`); const id = await p.evaluate(async (kind) => { const { CHART_PRESETS, MAP_PRESETS } = await import('/src/figures/figureTemplates.ts'); return (await import('/src/lib/sharedDocs.ts')).newSharedDoc({ uid: 'teacher1', name: 'Arda' }, kind, 'Made before', '', { tool: { figure: structuredClone((kind === 'map' ? MAP_PRESETS : CHART_PRESETS)[1].figure) } }); }, kind); await p.goto(`${BASE}/doc/${id}`); };
  return [
    ['writing', () => makeFeedback(p, BASE, 'writing'), ['Print', 'Comments']], ['pronunciation', () => makeFeedback(p, BASE, 'pronunciation'), ['Print', 'Comments']], ['conversation', () => makeFeedback(p, BASE, 'conversation'), ['Print', 'Comments']],
    ['chart', () => figure('chart'), ['Download', 'Print', 'Comments']], ['map', () => figure('map'), ['Download', 'Print', 'Comments']],
    ['flashcards', async () => { await p.goto(BASE + '/flashcards'); await p.locator('.mk-row, .af').getByRole('button', { name: /In the kitchen/ }).first().click(); await p.locator('.fl-show').waitFor(); }, ['Show in class', 'Practise', 'More ways to practise', 'Comments']],
    ['minigame', () => make('/minigames'), ['Comments']],
    ['pdf', async () => { const id = await seedPdf(p, 'worksheet', 'Writing page'); await p.goto(`${BASE}/doc/${id}`); await p.locator('.pdf-pagewrap').first().waitFor({ timeout: 60000 }); }, []],
    ['recording', async () => {
      await p.goto(`${BASE}/media/recording/new`); await button(p, 'Start recording').waitFor({ timeout: 30000 }); await fakeMic(p); await p.evaluate(() => localStorage.setItem('ll.countIn', 'off'));
      assert.ok(await p.locator('.sx-tools .primary').isDisabled(), 'nothing to add before there is a sound');
      await button(p, 'Start recording').click(); await p.waitForTimeout(1500); await p.getByRole('button', { name: /^Stop/ }).first().click(); await p.locator('.sx .sx-tl').waitFor(); await p.locator('.sx-tools .primary:enabled').waitFor({ timeout: 60000 });
    }, []],
  ];
};
async function oneBar({ p, demo }, BASE, axe) {
  await seed(p, demo);
  for (const [name, open, before] of filesOf(p, BASE)) {
    await p.setViewportSize({ width: 1300, height: 860 }); await open(); await p.locator('.dp-add, .sx-tools .primary').waitFor({ timeout: 60000 }); await p.waitForTimeout(500);
    const b = await barOf(p), own = b.names.map((n) => n.replace(/^Comments.*/, 'Comments'));
    assert.deepEqual(own, [...before, 'Share', addName(name)], `${name}: the bar’s buttons, in order`); assert.deepEqual(b.filled, [addName(name)], `${name}: the one filled button`); assert.deepEqual(b.heights, [36], `${name}: every button is 36 px high`);
    await axe(p, `One bar: ${name}`); await pic(p, `bar-${name}`);
    if (name === 'recording') assert.doesNotMatch(await p.locator('.ed-mark').innerText(), /My Files/);
    for (const width of [1024, 820, name === 'recording' ? 700 : 390]) { await p.setViewportSize({ width, height: 844 }); await p.waitForTimeout(400); const n = await barOf(p); assert.equal(n.over, 0, `${name} at ${width} px: a button is off the screen`); assert.ok(n.wide <= 1, `${name} at ${width} px is wider than the screen`); await pic(p, `bar-${name}-${width}`); }
    // On a phone Add to a lesson is in the bar or in the file’s menu. The Recording editor asks for a bigger screen there.
    if (await p.locator('.dp-add, .sx-tools .primary').isVisible()) assert.equal(await p.locator('.dp-add, .sx-tools .primary').getAttribute('aria-label'), addName(name));
    else { await p.locator('.document-menu-one').click(); await p.waitForTimeout(300); const more = p.locator('.ctx-sheet').getByRole('menuitem', { name: 'More', exact: true }); if (await more.count()) await more.click(); /* a document’s own menus */ const row = p.getByRole('menuitem', { name: addName(name) + '…' }), file = p.getByRole('menuitem', { name: 'File', exact: true }); await row.or(file).first().waitFor(); if (!await row.isVisible()) await file.click(); /* a minigame’s menu is one level */ await row.click(); const yes = p.getByRole('button', { name: 'Add it', exact: true }); const w = add(p, addName(name)); await w.or(yes).first().waitFor(); if (await yes.isVisible()) await yes.click(); /* a game with its sample words asks first */ await w.waitFor(); await axe(p, `Add to a lesson on a phone: ${name}`); await p.keyboard.press('Escape'); await w.waitFor({ state: 'detached' }); }
  }
}
async function intoALesson({ p, demo }, BASE, axe) {
  await seed(p, demo); await p.setViewportSize({ width: 1300, height: 860 });
  // Into a new lesson of Marta’s class, then the task as it is kept there.
  const put = async (title) => {
    await p.locator('.dp-add, .sx-tools .primary').click(); const w = add(p, 'Add to a class'), yes = p.getByRole('button', { name: 'Add it', exact: true }); await w.or(yes).first().waitFor(); if (await yes.isVisible()) { await axe(p, 'Add a game with sample words'); await yes.click(); } await w.waitFor(); await w.getByRole('radio', { name: 'In a lesson' }).click(); await w.getByRole('button', { name: 'Class', exact: true }).click(); await p.getByRole('option').filter({ hasText: 'Marta' }).click();
    await w.getByRole('radio', { name: /^New lesson/ }).click(); await axe(p, `Add to a lesson: ${title}`);
    // What can be pasted can be copied for later here. A PDF can’t: the server makes the learner’s copy.
    assert.equal(await w.getByRole('button', { name: 'Copy to paste later' }).count(), title === 'PDF' ? 0 : 1, title); await pic(p, `add-${title.toLowerCase().replace(/\W+/g, '-')}`);
    await w.getByRole('button', { name: 'Add to lesson', exact: true }).click(); await w.waitFor({ state: 'detached', timeout: 60000 }); await p.getByText(/^Added to “/).waitFor();
    return p.evaluate(() => { const all = JSON.parse(localStorage.mockfs), t = Object.entries(all).filter(([k]) => /^classes\/fit-marta\/items\/[^/]+\/tasks\/[^/]+$/.test(k)).pop(); return { task: t[1], node: t[1].content.content[0], media: Object.keys(all).filter((k) => k.startsWith('classes/fit-marta/media/')).map((k) => k.split('/').pop()) }; });
  };
  const open = Object.fromEntries(filesOf(p, BASE).map(([n, o]) => [n, o])), ready = () => p.locator('.dp-add:enabled, .sx-tools .primary:enabled').waitFor({ timeout: 60000 });
  await open.minigame(); await ready(); const game = await put('Minigame');
  assert.equal(game.node.type, 'miniGame'); assert.ok(game.node.attrs.mini.items.length, 'the game went with its words'); assert.equal(game.task.instructions, 'Play the game.');
  await open.pdf(); await ready(); const pdf = await put('PDF');
  assert.equal(pdf.node.type, 'pdfBlock'); assert.equal(pdf.node.attrs.inLesson, true); assert.equal(pdf.task.title, 'Writing page'); assert.ok(pdf.media.includes(pdf.node.attrs.src.slice(6)), 'the PDF is in the class');
  assert.match(pdf.node.attrs.src, /^media:pdf-/, 'the server put the PDF there'); assert.ok(!pdf.task.givenPdf, 'a task like any other');
  await open.recording(); await ready(); const sound = await put('Recording');
  assert.equal(sound.node.type, 'media'); assert.equal(sound.node.attrs.kind, 'audio'); assert.match(sound.task.title, /^(Recording, |Could you explain that\?)/); assert.ok(sound.media.includes(sound.node.attrs.media), 'the sound is in the class');
  await p.locator('.sx-tools').getByRole('button', { name: 'Share' }).click(); await p.getByRole('dialog', { name: /^Share “(Recording, |Could you explain that\?)/ }).waitFor(); await axe(p, 'Share a recording'); await pic(p, 'share-recording'); await p.keyboard.press('Escape');
  // A lesson plays the recording now, so a change is offered to the lesson, and Add to a class stands beside it.
  await p.locator('.sx-name').fill('Morning news'); await p.keyboard.press('Tab'); await p.locator('.sx-tools').getByRole('button', { name: 'Update lessons' }).waitFor({ timeout: 60000 });
  const b = await barOf(p); assert.deepEqual([b.names, b.filled], [['Share', 'Add to a class', 'Update lessons'], ['Update lessons']]);
}

export const oneLookJourneys = {
  'One look: main buttons are 36 px high with 10 px corners, and where you are is a pale tint, in every app': buttonsAndPlaces,
  'Which class is asked one way: the class’s cover, name, level and learners, in windows and drop-downs': whichClass,
  'A class has the same cover in Copy, Share and the Resource Hub’s Add and Adapt windows, and Add shows there is more below': sameCover,
  'AI Language Feedback: what learners get is large, with the settings in the pane on the right': settingsOnTheRight,
  'One bar in every app that makes something: Share, then Add to a lesson or a class, last and filled': oneBar,
  'Add to a lesson puts a minigame, a PDF and a recording in a lesson from their bars': intoALesson,
};
