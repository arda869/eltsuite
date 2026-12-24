// SOW-007, all seven pair, group and team activities from start to finish, the way a teacher meets them.
// For each one: the teacher adds it from the Add gallery and fills it in, the lesson saves it, it starts in
// Teach live, two learners get it on their phones, the teacher's controls reach them, and it prints.
// The same activity also comes through SuiteScript and through import, ready to start.
// Run with the test server: npx vite --config test/vite.config.ts --port 5197
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { newImportElement } from '../functions/ai/import-types.js';
import { nativeImportedElements } from '../functions/ai/import-elements.js';
import { checkImportElements } from '../functions/ai/import-validation.js';
// The Add window (SOW-016) lists search matches by the name of what they add; look-alikes are kinds of one card.
const ADD_NAME = { 'Sealed bids': 'Add sealed bids', 'Compare two accounts': 'Add cue cards · compare two accounts', 'Find your partner': 'Add find your partner', 'Crossword': 'Add crossword', 'Back to the board': 'Add taboo · back to the board', 'Paired crossword': 'Add crossword · paired', 'Hangman': 'Add hangman' };

const BASE = process.env.BASE_URL ?? 'http://localhost:5197';
const SHOTS = process.env.SHOTS_DIR ?? 'outputs/communicative';
mkdirSync(SHOTS, { recursive: true });
const starters = JSON.parse(readFileSync(new URL('../src/editor/suiteScriptStarterCatalog.json', import.meta.url), 'utf8'));

// What an import gives for each activity: the same shapes the import job returns.
const card = (title, extra = {}) => ({ title, text: '', picture: '', alt: '', ...extra });
const IMPORTED = {
  sealedBids: { budget: 200, teamScoring: true, cards: [card('She’s lived here since 2019.', { verdict: 'correct', correction: '', note: '' }), card('He suggested to take a taxi.', { verdict: 'incorrect', correction: 'He suggested taking a taxi.', note: 'suggest + -ing' })] },
  compareAccounts: { cards: [card('What time did you meet?'), card('Where did you go?')] },
  findPartner: { cards: [card('fall', { match: 'asleep', matchPicture: '', matchAlt: '' }), card('catch', { match: 'a cold', matchPicture: '', matchAlt: '' })] },
  caseConference: { caseQuestion: 'Who should get the job?', caseOptions: ['Hire Maya', 'Hire Tom'], cards: [card('Interview notes', { text: 'Maya has café work. Tom speaks three languages.', cardType: 'evidence' }), card('Café owner', { text: 'You need weekend staff.', cardType: 'role' }), card('Head chef', { text: 'You want someone calm.', cardType: 'role' })] },
  backToBoard: { teamScoring: true, cards: [card('umbrella'), card('library'), card('pharmacy')] },
  pairedCrossword: { cards: [card('airport', { clue: 'A place where planes land.' }), card('train', { clue: 'It runs on rails.' }), card('port', { clue: 'Ships stop here.' })] },
  hangman: { lives: 8, cards: [card('airport', { clue: 'A place where planes land.' }), card('ice cream', { clue: '' })] },
};
const importedNode = kind => {
  // Import never offers a retired kind; an older lesson file that names one is read as cue cards.
  const element = ['caseConference', 'hangman'].includes(kind) ? { kind: 'ca-' + kind, prompt: '', reason: 'From an older lesson file.', feedback: '', example: false, needs: [], data: {} } : newImportElement('ca-' + kind, '');
  element.data = { ...element.data, instruction: '', ...IMPORTED[kind] };
  checkImportElements([element], false);
  const made = nativeImportedElements([element], 'all');
  // Hangman became the minigame Word bridge, with the same words and clues.
  return kind === 'hangman' ? made.content.find(node => node.type === 'miniGame') : Object.values(made.activities)[0];
};

const browser = await chromium.launch({ headless: true, ...(process.platform === 'darwin' ? { channel: 'chrome' } : {}) });
// One context, so the three pages share the stand-in database; the learners use phone-sized pages.
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
const t = await ctx.newPage(), a = await ctx.newPage(), b = await ctx.newPage(), errors = [];
for (const p of [t, a, b]) p.on('pageerror', e => errors.push(e.message));
for (const p of [a, b]) await p.setViewportSize({ width: 390, height: 844 });
let current = 'setup', checks = 0;
const pass = label => { assert.deepEqual(errors, []); checks++; console.log('PASS', label); };
async function fitsPhone(p) {
  await p.evaluate(() => Promise.all(document.getAnimations().filter(x => x.effect?.getTiming().iterations !== Infinity).map(x => x.finished.catch(() => {}))));
  // A screen that is still sliding into place can be caught part-way, so look again for a moment before failing.
  let wide = [];
  for (let tries = 0; tries < 10; tries++) {
    wide = await p.evaluate(() => [...document.querySelectorAll('.ca, .ca *')].filter(x => { const r = x.getBoundingClientRect(); return r.width > 1 && (r.right > innerWidth + 1 || r.left < -1); }).map(x => `${x.tagName}.${String(x.className).slice(0, 40)}`));
    if (!wide.length) break;
    await p.waitForTimeout(250);
  }
  assert.deepEqual(wide, [], 'the activity fits a 390 px phone screen');
}
async function stable(p) { await p.waitForFunction(() => ![...document.querySelectorAll('.ca button')].some(x => /…$/.test(x.textContent ?? ''))); await p.waitForTimeout(200); }
const both = fn => Promise.all([a, b].map(fn));

// Each activity: its name in the gallery, the saved groups it is played in, what marks its paper, and the first thing that happens live.
const PLAN = [
  { kind: 'sealedBids', label: 'Sealed bids', groups: 'teams-all', paper: '.pa-bids', live: async () => {
    await both(p => p.getByText('Bidding isn’t open yet', { exact: true }).waitFor());
    await t.getByRole('button', { name: 'Open bidding', exact: true }).click();
    await both(p => p.getByLabel(/^Your (team’s )?bid$/).waitFor());
  } },
  { kind: 'compareAccounts', label: 'Compare two accounts', groups: 'pairs-all', paper: '.pa-questions', live: async () => {
    await both(p => p.locator('.ca-pair-acc-form textarea').first().waitFor());
    await a.locator('.ca-pair-acc-form textarea').first().fill('At half past seven.');
    assert.doesNotMatch(await b.locator('.ca').first().innerText(), /half past seven/, 'a partner’s account stays private until both hand in');
  } },
  { kind: 'findPartner', label: 'Find your partner', groups: 'pairs-all', paper: '.pa-pair-half', live: async () => {
    await both(p => p.getByText('Only you can see this card', { exact: false }).waitFor());
    await t.getByText(/0 of \d+ pairs? found/).first().waitFor();
  } },
  // No longer offered: this one stands for an older lesson's, which still opens, goes to SuiteScript, prints and plays.
  { kind: 'caseConference', label: 'Case conference', retired: true, groups: 'pairs-all', paper: '.pa-pair-evidence, .pa-pair-record', live: async () => {
    await both(p => p.locator('.ca-private').first().waitFor());
    assert.notEqual(await a.locator('.ca-private').first().innerText(), await b.locator('.ca-private').first().innerText(), 'each learner has their own role');
  } },
  { kind: 'backToBoard', label: 'Back to the board', groups: 'teams-all', paper: '.pa-tg-words', live: async () => {
    await both(p => p.locator('.ca-tg-guessing, .ca-wait').first().waitFor());
    await t.getByRole('button', { name: 'Show the word', exact: true }).click(); await stable(t);
    await t.locator('.ca-tg-board .ca-tg-word').waitFor();
    await both(p => p.locator('.ca-tg-guessing, .ca-tg-explain').first().waitFor());
    assert.equal(await a.locator('.ca-tg-explain').count() + await b.locator('.ca-tg-explain').count(), 1, 'one learner explains the word and the guesser has none');
  } },
  { kind: 'pairedCrossword', label: 'Paired crossword', groups: 'pairs-all', paper: '.pa-tg-grid', live: async () => {
    await both(p => p.locator('.ca-tg-cw').first().waitFor());
    const halves = await both(p => p.locator('.ca-pair-bar b').first().innerText());
    assert.notEqual(halves[0], halves[1], 'one learner has the across words and the other the down words');
    await t.getByRole('button', { name: 'Show both halves', exact: true }).waitFor();
  } },
  { kind: 'hangman', label: 'Hangman', retired: true, groups: 'pairs-all', paper: '.pa-tg-hang', live: async () => {
    await both(p => p.locator('.ca-tg-letters').first().waitFor());
    await a.getByRole('group', { name: 'Suggest a letter' }).getByRole('button', { name: 'A', exact: true }).click(); await stable(a);
    await t.getByText('Suggested: A (1).', { exact: false }).waitFor();
    await t.getByRole('group', { name: 'Choose a letter' }).getByRole('button', { name: /^A, suggested by 1$/ }).click(); await stable(t);
    await both(p => p.locator('.ca-tg-letter.on').first().waitFor());
  } },
];

try {
  await t.goto(BASE + '/dev.html?seed&as=teacher');
  await t.waitForFunction(() => { if (!window.__mockDone) return false; return !!localStorage.getItem('mockdemo'); }, null, { timeout: 180000 });
  await t.waitForLoadState('networkidle');
  // A lesson with seven empty tasks and two learners, who are one pair and two teams.
  const d = await t.evaluate(async labels => {
    const d = JSON.parse(localStorage.getItem('mockdemo')), fs = await import('/test/mock/firestore.ts'), { addTask } = await import('/src/lib/tasks.ts');
    const prefix = `classes/${d.classId}/items/${d.itemId}/tasks/`, store = JSON.parse(localStorage.getItem('mockfs'));
    for (const k of Object.keys(store)) if (k.startsWith(prefix)) await fs.deleteDoc(fs.doc({}, k));
    const roster = Object.entries(store).filter(([k]) => k.startsWith(`classes/${d.classId}/learners/`));
    for (const [k] of roster.slice(2)) await fs.deleteDoc(fs.doc({}, k));
    const learnerId = name => roster.slice(0, 2).find(([, v]) => String(v.displayName).startsWith(name))[0].split('/').pop();
    d.mia = learnerId('Mia'); d.leo = learnerId('Leo');
    await fs.setDoc(fs.doc({}, `classes/${d.classId}/groupSets/teams-all`), { name: 'Teams', groups: [{ id: 'red', name: 'Red team', members: [d.mia] }, { id: 'blue', name: 'Blue team', members: [d.leo] }] });
    await fs.setDoc(fs.doc({}, `classes/${d.classId}/groupSets/pairs-all`), { name: 'Pairs', groups: [{ id: 'pair1', name: 'Pair 1', members: [d.mia, d.leo] }] });
    d.tasks = [];
    for (const [n, label] of labels.entries()) d.tasks.push(await addTask(d.classId, d.itemId, n, 'task', { title: `Play ${n + 1}: ${label}`, instructions: 'Work with your partner.', content: { type: 'doc', content: [{ type: 'paragraph' }] } }));
    return d;
  }, PLAN.map(p => p.label));
  const taskButton = (p, n) => p.getByRole('button', { name: new RegExp(`Play ${n + 1}: `) }).first();

  // 1. The teacher adds each activity from the Add gallery, fills it in, and the lesson saves it.
  current = 'adding';
  await t.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?as=teacher`);
  await t.locator('.mode-btn').click(); await t.getByRole('menuitemradio', { name: /Editing/ }).click();
  const made = {};
  for (const [n, { kind, label, retired }] of PLAN.entries()) {
    current = 'adding ' + kind;
    await taskButton(t, n).click();
    await t.locator('.task-editor').first().waitFor(); await t.waitForLoadState('networkidle');
    await t.locator('.task-editor .ProseMirror').first().evaluate(el => el.editor.commands.focus('end'));
    const trigger = t.locator('.lesson-tools-row .tb-add').first(), dialog = t.getByRole('dialog', { name: 'Add to the task' });
    await trigger.click(); if (!await dialog.isVisible()) await trigger.click();
    await dialog.getByRole('searchbox', { name: 'Search what you can add' }).fill(label);
    if (retired) {
      await t.waitForTimeout(400);
      assert.equal(await dialog.getByRole('option', { name: new RegExp(label, 'i') }).count(), 0, `the gallery no longer offers a ${label}`);
      for (let n = 0; n < 3 && await dialog.isVisible(); n++) { await t.keyboard.press('Escape'); await t.waitForTimeout(300); }
      await dialog.waitFor({ state: 'hidden' });
      // As an older lesson holds it.
      await t.evaluate(async kind => { const { pairFixture } = await import('/test/communicative-pair-fixtures.ts'); const editor = document.querySelector('.task-editor .ProseMirror').editor; editor.view.dispatch(editor.state.tr.replaceWith(0, editor.state.doc.content.size, editor.schema.nodeFromJSON({ type: 'doc', content: [pairFixture(kind)] }).content)); }, kind);
    } else await dialog.getByRole('option', { name: ADD_NAME[label], exact: true }).click();
    await t.locator('.ca-editor-node').last().waitFor();
    // The cards a teacher would type are put in through the editor itself, so the lesson's own saving stores them.
    made[kind] = await t.evaluate(async kind => {
      const { pairFixture } = await import('/test/communicative-pair-fixtures.ts'), { configFromNode, validateActivity } = await import('/src/communicative/model.ts');
      const editor = document.querySelector('.task-editor .ProseMirror').editor, fresh = editor.getJSON().content.find(node => node.type === 'communicativeActivity');
      if (!fresh || fresh.attrs.kind !== kind) return { added: fresh?.attrs.kind ?? null };
      const filled = pairFixture(kind), node = { ...fresh, attrs: { ...fresh.attrs, instruction: filled.attrs.instruction, settings: { ...fresh.attrs.settings, ...filled.attrs.settings } }, content: filled.content };
      editor.view.dispatch(editor.state.tr.replaceWith(0, editor.state.doc.content.size, editor.schema.nodeFromJSON({ type: 'doc', content: [node] }).content));
      const saved = editor.getJSON().content.find(x => x.type === 'communicativeActivity');
      return { added: kind, id: saved.attrs.id, node: saved, issues: validateActivity(configFromNode(saved)).map(i => i.message) };
    }, kind);
    assert.equal(made[kind].added, kind, retired ? `an older ${label} is in the task` : `the gallery’s ${label} card adds a ${label} activity`);
    assert.deepEqual(made[kind].issues, [], `${label} is ready to start once its cards are filled in`);
    await t.locator('.save-state.saved').first().waitFor({ state: 'attached' });
    // The lesson's own save has stored it, and learners can't read the cards from the lesson: they are sealed away.
    await t.waitForFunction(({ prefix, id }) => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).some(([k, v]) => k.startsWith(prefix) && JSON.stringify(v).includes(id)), { prefix: `classes/${d.classId}/items/${d.itemId}/`, id: made[kind].id });
  }
  pass('the teacher adds all seven from the Add gallery and the lesson saves each one');

  // 2. SuiteScript: each activity writes out as text and comes back the same, and its starter makes the same activity.
  current = 'suitescript';
  const script = await t.evaluate(async ({ nodes, starters }) => {
    const { toSuiteScript, parseSuiteScript } = await import('/src/lib/suiteScript.ts'), { SUITE_TYPES } = await import('/src/editor/TaskEditor.tsx');
    const { configFromNode, validateActivity } = await import('/src/communicative/model.ts');
    const out = {};
    for (const [kind, node] of Object.entries(nodes)) {
      const text = toSuiteScript([node], SUITE_TYPES), back = parseSuiteScript(String(text), SUITE_TYPES), again = back.content.find(x => x.type === 'communicativeActivity');
      const starter = parseSuiteScript('SuiteScript v1\n' + starters[kind], SUITE_TYPES), first = starter.content.find(x => x.type === 'communicativeActivity');
      out[kind] = { text: text.slice(0, 200), errors: back.errors, same: JSON.stringify(again) === JSON.stringify(node), issues: again ? validateActivity(configFromNode(again)).map(i => i.message) : ['missing'],
        starterErrors: starter.errors, starterKind: first?.attrs.kind ?? null };
    }
    return out;
  }, { nodes: Object.fromEntries(PLAN.map(p => [p.kind, made[p.kind].node])), starters: Object.fromEntries(PLAN.map(p => [p.kind, starters.find(s => s.key === 'activity-' + p.kind)?.body ?? ''])) });
  for (const { kind, label, retired } of PLAN) {
    const s = script[kind];
    assert.match(s.text, new RegExp(`@question\\(\\s*type: "${label}"`), `${label} is written as its own SuiteScript question`);
    assert.deepEqual(s.errors, [], label); assert.ok(s.same, `${label} comes back from SuiteScript unchanged`); assert.deepEqual(s.issues, [], label);
    if (retired) { assert.ok(!starters.some(x => x.key === 'activity-' + kind), `${label} has no starter any more`); continue; }
    assert.deepEqual(s.starterErrors, [], label + ' starter'); assert.equal(s.starterKind, kind, `the ${label} starter makes a ${label} activity`);
  }
  pass('all seven go to SuiteScript and back unchanged, and each has a starter');

  // 3. Import: what the import job returns for each one becomes the same activity, ready to start, in the real editor.
  current = 'import';
  const imported = Object.fromEntries(PLAN.map(p => [p.kind, importedNode(p.kind)]));
  assert.deepEqual([imported.hangman.attrs.mini.game, imported.hangman.attrs.mini.items[0]], ['bridge', { w: 'airport', c: 'A place where planes land.' }], 'an imported Hangman becomes a Word bridge');
  delete imported.hangman;
  const importCheck = await t.evaluate(async nodes => {
    const { configFromNode, validateActivity } = await import('/src/communicative/model.ts');
    const editor = document.querySelector('.task-editor .ProseMirror').editor, out = {};
    for (const [kind, node] of Object.entries(nodes)) {
      let schema = '';
      try { editor.schema.nodeFromJSON({ type: 'doc', content: [node] }).check(); } catch (e) { schema = String(e); }
      out[kind] = { kind: node.attrs.kind, schema, issues: validateActivity(configFromNode(node)).map(i => i.message) };
    }
    return out;
  }, imported);
  for (const { kind, label, retired } of PLAN) if (imported[kind]) assert.deepEqual(importCheck[kind], { kind: retired ? 'cue' : kind, schema: '', issues: [] }, retired ? `an imported ${label} becomes cue cards, ready to start` : `an imported ${label} opens in the editor ready to start`);
  pass('all seven come through import ready to start');

  // 4. Paper: each one prints, made in the editor or imported, with nothing running off a page.
  current = 'print';
  const html = await t.evaluate(async ({ plan, made, imported }) => {
    const { flattenTask } = await import('/src/lib/worksheet.ts'), { worksheetHtml } = await import('/src/lib/worksheetHtml.ts');
    const items = plan.flatMap(({ kind, label }) => [[label, made[kind]], [label + ' (imported)', imported[kind]]]).filter(([, node]) => node).map(([title, node]) => ({ kind: 'task', task: flattenTask({ title, instructions: 'Work with your partner.', content: { type: 'doc', content: [node] } }) }));
    return worksheetHtml('Activities for pairs, groups and teams', items, { media: {}, header: true, key: false, notes: true, paper: 'A4', columns: 1, accent: '#5b8881', className: 'Synthetic test class', level: 'B1' });
  }, { plan: PLAN.map(({ kind, label }) => ({ kind, label })), made: Object.fromEntries(PLAN.map(p => [p.kind, made[p.kind].node])), imported });
  const out = await ctx.newPage(); out.on('pageerror', e => errors.push(e.message));
  await out.setViewportSize({ width: 900, height: 1200 });
  await out.setContent(html, { waitUntil: 'domcontentloaded' }); await out.waitForFunction(() => window.__laidOut, { timeout: 60000 });
  const paper = await out.evaluate(marks => ({
    pages: document.querySelectorAll('.page').length,
    sheets: Object.fromEntries(Object.entries(marks).map(([kind, mark]) => [kind, [...document.querySelectorAll('.page .pa-activity')].filter(x => x.querySelector(mark)).length])),
    overflow: [...document.querySelectorAll('.page [data-cut], .page .pa-activity')].filter(x => { const r = x.getBoundingClientRect(), p = x.closest('.page').getBoundingClientRect(); return r.bottom > p.bottom + 1 || r.right > p.right + 1; }).length,
  }), Object.fromEntries(PLAN.map(p => [p.kind, p.paper])));
  await out.close();
  // Two of each at least: the one made in the editor and the imported one.
  for (const { kind, label, retired } of PLAN) assert.ok(paper.sheets[kind] >= (retired ? 1 : 2), `${label} prints its own paper, made in the editor and imported (${paper.sheets[kind]} on ${paper.pages} pages)`);
  assert.equal(paper.overflow, 0, 'nothing runs off a page');
  pass('all seven print, made in the editor or imported');

  // 5. Teach live: each one starts, reaches both phones, answers to the teacher's controls and ends.
  current = 'live';
  // Rooms come from the task's own grouping (the Teach pane's “Who works together”), so that is where each one is chosen.
  const groups = (id, n) => t.evaluate(async ({ classId, itemId, taskId, id }) => { const fs = await import('/test/mock/firestore.ts'); await fs.setDoc(fs.doc({}, `classes/${classId}/live/state`), { groupSetId: id }, { merge: true }); await fs.setDoc(fs.doc({}, `classes/${classId}/items/${itemId}/tasks/${taskId}`), { grouping: id }, { merge: true }); }, { classId: d.classId, itemId: d.itemId, taskId: d.tasks[n], id });
  await Promise.all([t.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?as=teacher`), a.goto(`${BASE}/learn/${d.itemId}?as=Mia`), b.goto(`${BASE}/learn/${d.itemId}?as=Leo`)]);
  await t.locator('.mode-btn').click(); await t.getByRole('menuitemradio', { name: /Teaching/ }).click();
  for (const [n, step] of PLAN.entries()) {
    current = 'live ' + step.kind;
    await groups(step.groups, n);
    for (const p of [t, a, b]) {
      // On a phone the task list folds away once a task is open.
      const toggle = p.locator('.mobile-task-toggle[aria-expanded="false"]');
      if (await toggle.isVisible()) await toggle.click();
      await taskButton(p, n).click();
    }
    // The task a learner loads never holds the cards: the lesson keeps them in the teacher's part, and they arrive only through the running activity.
    const loaded = await a.evaluate(({ key }) => JSON.stringify(JSON.parse(localStorage.getItem('mockfs'))[key] ?? null), { key: `classes/${d.classId}/items/${d.itemId}/tasks/${d.tasks[n]}` });
    assert.ok(loaded.includes(made[step.kind].id) && loaded.includes('"sealed":true'), `${step.label}: the saved task holds the activity, sealed`);
    assert.ok(!loaded.includes('pickCard'), `${step.label}: the task learners load has no cards in it`);
    await t.locator('.ca-live-host .ca-stage-main, .ca-live-host .ca-inline').first().waitFor({timeout:60000});
    await both(p => p.locator('.ca-kind-' + step.kind).waitFor());
    await step.live();
    await both(fitsPhone);
    // End is in the activity's commands in the right-hand pane, and the pane's header says the state.
    await t.getByRole('button', { name: 'Activity commands' }).click(); await t.getByRole('menuitem', { name: 'End', exact: true }).click(); await stable(t);
    await t.locator('.live-panel .lr-head .lr-state').filter({ hasText: 'Ended' }).waitFor();
    await both(p => p.getByText('This activity has ended.', { exact: true }).waitFor());
    pass(`${step.label}: starts from the lesson, reaches both phones, follows the teacher’s controls and ends`);
  }
  console.log(`${checks} of ${4 + PLAN.length} checks passed for the seven activities.`);
} catch (e) {
  const name = current.replace(/\s/g, '-');
  await t.screenshot({ path: `${SHOTS}/failure-all-${name}-teacher.png` }).catch(() => {});
  await a.screenshot({ path: `${SHOTS}/failure-all-${name}-mia.png` }).catch(() => {});
  await b.screenshot({ path: `${SHOTS}/failure-all-${name}-leo.png` }).catch(() => {});
  console.error(errors); throw e;
} finally { await browser.close(); }
