// SOW-007 screens: sealed bids, compare two accounts, find your partner and case conference,
// played by a teacher and two learners on phones against the Firebase stand-ins, then the
// printed papers, the Add gallery and the online note in the editor.
// Run with the test server: npx vite --config test/vite.config.ts --port 5197
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
// The Add window (SOW-016) lists search matches by the name of what they add; look-alikes are kinds of one card.
const ADD_NAME = { 'Sealed bids': 'Add sealed bids', 'Compare two accounts': 'Add cue cards · compare two accounts', 'Find your partner': 'Add find your partner', 'Crossword': 'Add crossword', 'Back to the board': 'Add taboo · back to the board', 'Paired crossword': 'Add crossword · paired', 'Hangman': 'Add hangman' };

const BASE = process.env.BASE_URL ?? 'http://localhost:5197';
const SHOTS = process.env.SHOTS_DIR ?? 'outputs/communicative';
mkdirSync(SHOTS, { recursive: true });
const browser = await chromium.launch({ headless: true, ...(process.platform === 'darwin' ? { channel: 'chrome' } : {}) });
// One context, so the three pages share the stand-in database; the learners use phone-sized pages.
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
const t = await ctx.newPage(), a = await ctx.newPage(), b = await ctx.newPage(), errors = [];
for (const p of [t, a, b]) p.on('pageerror', e => errors.push(e.message));
for (const p of [a, b]) await p.setViewportSize({ width: 390, height: 844 });
let current = 'setup', checks = 0;
// Task titles a teacher might write. Each is unique, so its button in the task list can be found by name.
const TITLES = { sealedBids: 'Would you buy this sentence?', compareAccounts: 'Our evening out', findPartner: 'Make or do?', caseConference: 'Who gets the café job?' };
const titleRe = kind => new RegExp(TITLES[kind].replace(/[?.]/g, '\\$&') + '(?:$|\\s)');
const pass = label => { assert.deepEqual(errors, []); checks++; console.log('PASS', label); };
const shot = (p, name, options = {}) => p.screenshot({ path: `${SHOTS}/${name}.png`, ...options });
// Learners use phones: nothing in an activity may reach past the edge of the screen.
async function fitsPhone(p) {
  await p.evaluate(() => Promise.all(document.getAnimations().filter(x => x.effect?.getTiming().iterations !== Infinity).map(x => x.finished.catch(() => {}))));
  const wide = await p.evaluate(() => [...document.querySelectorAll('.ca, .ca *')].filter(x => { const r = x.getBoundingClientRect(); return r.width > 1 && (r.right > innerWidth + 1 || r.left < -1); }).map(x => `${x.tagName}.${String(x.className).slice(0, 40)} ${Math.round(x.getBoundingClientRect().left)}–${Math.round(x.getBoundingClientRect().right)} of ${innerWidth}, scrollX ${scrollX}`));
  assert.deepEqual(wide, [], 'the activity fits a 390 px phone screen');
}
// A phone screenshot of what the learner sees, scrolled to the part that matters.
async function phoneShot(p, name, selector) {
  // Scroll down to it only: the page never moves sideways on a phone.
  await p.locator(selector).first().evaluate(x => { x.scrollIntoView({ block: 'start' }); for (let el = x; el; el = el.parentElement) el.scrollLeft = 0; window.scrollTo(0, window.scrollY); });
  await p.evaluate(() => Promise.all(document.getAnimations().filter(x => x.effect?.getTiming().iterations !== Infinity).map(x => x.finished.catch(() => {}))));
  await p.waitForTimeout(150); await shot(p, name);
}
async function stable(p) { await p.waitForFunction(() => ![...document.querySelectorAll('.ca button')].some(x => /…$/.test(x.textContent ?? ''))); await p.waitForTimeout(200); }

try {
  await t.goto(BASE + '/dev.html?seed&as=teacher');
  await t.waitForFunction(() => { if (!window.__mockDone) return false; return !!localStorage.getItem('mockdemo'); }, null, { timeout: 180000 });
  await t.waitForLoadState('networkidle');
  const d = await t.evaluate(async titles => {
    const d = JSON.parse(localStorage.getItem('mockdemo')), fs = await import('/test/mock/firestore.ts'), { addTask } = await import('/src/lib/tasks.ts'), { pairFixture } = await import('/test/communicative-pair-fixtures.ts');
    const prefix = `classes/${d.classId}/items/${d.itemId}/tasks/`, store = JSON.parse(localStorage.getItem('mockfs'));
    for (const k of Object.keys(store)) if (k.startsWith(prefix)) await fs.deleteDoc(fs.doc({}, k));
    const roster = Object.entries(store).filter(([k]) => k.startsWith(`classes/${d.classId}/learners/`));
    for (const [k] of roster.slice(2)) await fs.deleteDoc(fs.doc({}, k));
    const learnerId = name => roster.slice(0, 2).find(([, v]) => String(v.displayName).startsWith(name))[0].split('/').pop();
    d.mia = learnerId('Mia'); d.leo = learnerId('Leo');
    // Sealed bids in teams from the class groups; the other two in one pair.
    await fs.setDoc(fs.doc({}, `classes/${d.classId}/groupSets/teams-ui`), { name: 'Teams', groups: [{ id: 'red', name: 'Red team', members: [d.mia] }, { id: 'blue', name: 'Blue team', members: [d.leo] }] });
    await fs.setDoc(fs.doc({}, `classes/${d.classId}/groupSets/pairs-ui`), { name: 'Pairs', groups: [{ id: 'pair1', name: 'Pair 1', members: [d.mia, d.leo] }] });
    const kinds = ['sealedBids', 'compareAccounts', 'findPartner', 'caseConference'];
    for (const [n, kind] of kinds.entries()) {
      const node = pairFixture(kind);
      if (kind === 'sealedBids') node.attrs.settings = { ...node.attrs.settings, teamScoring: true };
      await addTask(d.classId, d.itemId, n, 'task', { title: titles[kind], instructions: 'Work with your partner.', content: { type: 'doc', content: [node] } });
    }
    await addTask(d.classId, d.itemId, 10, 'task', { title: 'Mingle warm-up', content: { type: 'doc', content: [{ type: 'paragraph' }] } });
    return d;
  }, TITLES);
  const groups = id => t.evaluate(async ({ classId, id }) => { const fs = await import('/test/mock/firestore.ts'); await fs.setDoc(fs.doc({}, `classes/${classId}/live/state`), { groupSetId: id }, { merge: true }); }, { classId: d.classId, id });
  // The first task starts as the lesson opens, so its teams are chosen before that.
  await groups('teams-ui');
  await Promise.all([t.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?as=teacher`), a.goto(`${BASE}/learn/${d.itemId}?as=Mia`), b.goto(`${BASE}/learn/${d.itemId}?as=Leo`)]);
  await t.locator('.mode-btn').click(); await t.getByRole('menuitemradio', { name: /Teaching/ }).click();
  async function open(kind) {
    current = kind;
    for (const p of [t, a, b]) {
      // On a phone the task list folds away once a task is open.
      const toggle = p.locator('.mobile-task-toggle[aria-expanded="false"]');
      if (await toggle.isVisible()) await toggle.click();
      await p.getByRole('button', { name: titleRe(kind) }).first().click();
    }
    await t.locator('.ca-live-host .ca-stage-main, .ca-live-host .ca-inline').first().waitFor({timeout:60000});
    await a.locator('.ca-kind-' + kind).waitFor(); await b.locator('.ca-kind-' + kind).waitFor();
  }
  const text = p => p.locator('.ca').first().innerText();

  // 4.08 Sealed bids: private bids, the reveal, a tie to the first bid, one charge per lot.
  await open('sealedBids');
  await a.getByText('Bidding isn’t open yet', { exact: true }).waitFor();
  await t.getByRole('button', { name: 'Open bidding', exact: true }).click();
  const bid = async (p, amount) => { await p.getByLabel('Your team’s bid').fill(String(amount)); await p.getByRole('button', { name: 'Send our bid', exact: true }).click(); await stable(p); };
  await bid(a, 50); await a.getByText('Your team bid 50.', { exact: false }).waitFor();
  await phoneShot(a, '4.08-sealed-bids-learner-bid', '.ca-kind-sealedBids');
  await bid(b, 70);
  await t.getByText('2 of 2 teams have bid', { exact: false }).waitFor();
  assert.deepEqual(await t.locator('.ca-pair-chip.in .sr-only').allTextContents().then(x => x.map(v => v.trim())), ['has bid', 'has bid'], 'a screen reader hears who has bid, not a tick');
  assert.doesNotMatch(await text(a), /\b70\b/, 'Mia must not see the Blue team’s bid before the reveal');
  assert.doesNotMatch(await text(b), /\b50\b/, 'Leo must not see the Red team’s bid before the reveal');
  assert.doesNotMatch(await t.locator('.ca-pair-bids').innerText(), /\b(50|70)\b/, 'the teacher sees who has bid, not the amounts');
  pass('4.08 bids stay private until the reveal');
  await t.getByRole('button', { name: 'Close bidding', exact: true }).click(); await stable(t);
  await a.getByText(/Bidding has closed/).first().waitFor();
  assert.equal(await a.getByLabel('Your team’s bid').count(), 0, 'no bid after bidding closes');
  await t.getByRole('button', { name: 'Reveal bids', exact: true }).click(); await stable(t);
  await a.getByText('Blue team bought it for 70.', { exact: true }).waitFor();
  await t.getByText('Bought by Blue team for 70', { exact: true }).waitFor();
  await t.getByRole('button', { name: 'Next sentence', exact: true }).click(); await stable(t);
  await t.getByRole('button', { name: 'Open bidding', exact: true }).click(); await stable(t);
  await bid(a, 60); await bid(b, 60);
  await t.getByRole('button', { name: 'Close bidding', exact: true }).click(); await stable(t);
  await t.getByRole('button', { name: 'Reveal bids', exact: true }).click(); await stable(t);
  await a.getByText('Your team bought it for 60. A tie at 60. Your team bid first.', { exact: true }).waitFor();
  await b.getByText('Red team bought it for 60. A tie at 60. Red team bid first.', { exact: true }).waitFor();
  await t.getByText('A tie at 60. Red team bid first.', { exact: true }).waitFor();
  const balances = await t.evaluate(({ classId }) => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).find(([k]) => k.startsWith(`classes/${classId}/activities/`) && k.includes('fixture-sealedBids/rooms/'))[1].state.auction.balances, { classId: d.classId });
  assert.deepEqual(balances, { red: { left: 240, stars: 0 }, blue: { left: 230, stars: 0 } }, 'each winning bid is charged once and only the winner pays');
  pass('4.08 a tie goes to the earliest bid and each winning bid is charged once');
  await t.locator('.ca-pair-bar').first().evaluate(x => x.scrollIntoView({ block: 'start' }));
  await shot(t, '4.08-sealed-bids-teacher');
  for (const p of [a, b]) await fitsPhone(p);
  await phoneShot(a, '4.08-sealed-bids-learner', '.ca-kind-sealedBids');

  // 4.09 Compare two accounts: separate answers, then both side by side with differences marked.
  await groups('pairs-ui');
  await open('compareAccounts');
  const answer = async (p, values) => { const boxes = p.locator('.ca-pair-acc-form textarea'); for (const [n, v] of values.entries()) await boxes.nth(n).fill(v); await p.getByRole('button', { name: 'Hand in', exact: true }).click(); await stable(p); };
  await answer(a, ['At half past seven.', 'The cinema on King Street.', 'Pizza with mushrooms.']);
  await a.getByText('Your account is handed in', { exact: false }).waitFor();
  await b.locator('.ca-pair-acc-form textarea').first().fill('At eight o’clock.');
  assert.doesNotMatch(await text(b), /half past seven/, 'Leo can’t read Mia’s account before both hand in');
  await answer(b, ['At eight o’clock.', 'The cinema on King Street.', 'Pizza with olives.']);
  await a.getByText('Your accounts side by side', { exact: true }).waitFor();
  await a.getByText('1 of 3 answers match. Words that differ are marked.', { exact: true }).waitFor();
  assert.ok(await a.locator('.ca-kind-compareAccounts mark').count() >= 3, 'differing words are marked');
  pass('4.09 partners answer separately, then see both accounts with the differences marked');
  for (const p of [a, b]) await fitsPhone(p);
  await phoneShot(a, '4.09-compare-accounts-learner', '.ca-pair-acc-wrap');
  await shot(t, '4.09-compare-accounts-teacher');

  // 4.10 Find your partner: a match counts only when both confirm, and can be reopened.
  await open('findPartner');
  await a.getByText('Only you can see this card', { exact: false }).waitFor();
  const own = await a.locator('.ca-private').first().innerText(), other = await b.locator('.ca-private').first().innerText();
  assert.notEqual(own, other, 'each learner sees only their own half');
  await phoneShot(b, '4.10-find-partner-learner-card', '.ca-kind-findPartner');
  await a.getByRole('group', { name: 'Choose your partner' }).getByRole('button', { name: /Leo/ }).click(); await stable(a);
  await a.getByText(/Wait for them to choose you too/).waitFor();
  await t.getByText('0 of 1 pair found', { exact: false }).waitFor();
  await b.getByRole('button', { name: /^Confirm Mia/ }).click(); await stable(b);
  await t.getByText('1 of 1 pair found', { exact: false }).waitFor();
  await a.getByRole('button', { name: 'Not a match', exact: true }).waitFor();
  for (const p of [a, b]) await fitsPhone(p);
  await phoneShot(a, '4.10-find-partner-learner', '.ca-kind-findPartner');
  await shot(t, '4.10-find-partner-teacher');
  await t.getByRole('button', { name: 'Open again', exact: true }).click(); await stable(t);
  await t.getByText('0 of 1 pair found', { exact: false }).waitFor();
  await a.getByRole('group', { name: 'Choose your partner' }).getByRole('button', { name: /Leo/ }).waitFor();
  pass('4.10 a match counts only when both confirm, and the teacher can open it again');

  // 4.11 Case conference: shared evidence, only your own role, a saved decision with who agreed.
  await open('caseConference');
  await a.getByText('Interview notes', { exact: false }).first().waitFor();
  const roleA = await a.locator('.ca-private').first().innerText(), roleB = await b.locator('.ca-private').first().innerText();
  assert.notEqual(roleA, roleB);
  for (const role of ['Café owner', 'Head chef', 'Regular customer']) {
    const seen = [roleA.includes(role), (await text(a)).includes(role)];
    assert.equal(seen[1], seen[0], `Mia sees the ${role} role only if it is her own`);
  }
  await a.getByRole('radio', { name: 'Hire Maya', exact: true }).check();
  await a.getByLabel('Our reasons').fill('She has café experience and can start on Monday.');
  await fitsPhone(a);
  await phoneShot(a, '4.11-case-conference-learner', '.ca-pair-roles');
  await a.getByRole('button', { name: 'Save our decision', exact: true }).click(); await stable(a);
  // Leo reads the saved decision, with who has agreed so far, before he agrees.
  await b.getByRole('button', { name: 'I agree', exact: true }).waitFor();
  await b.getByText(/Mia Chan agrees\. Written by Mia Chan\./).waitFor();
  await fitsPhone(b);
  await phoneShot(b, '4.11-case-conference-learner-decision', '.ca-pair-case-record');
  await b.getByRole('button', { name: 'I agree', exact: true }).click(); await stable(b);
  await a.getByText('Everyone agrees.', { exact: true }).waitFor();
  await t.getByText('She has café experience', { exact: false }).first().waitFor();
  pass('4.11 each learner sees the evidence and only their own role; the decision, reasons and who agreed are saved');
  // Leo is writing when Mia saves a new decision: his words stay, beside hers, and he can still save them.
  await b.getByRole('button', { name: 'Change the decision', exact: true }).click();
  await b.getByLabel('Our reasons').fill('Tom can cook.');
  await a.getByRole('button', { name: 'Change the decision', exact: true }).click();
  await a.getByLabel('Our reasons').fill('She has run a café before.');
  await a.getByRole('button', { name: 'Save our decision', exact: true }).click(); await stable(a);
  await b.getByText('What you wrote is still here', { exact: false }).waitFor();
  assert.equal(await b.getByLabel('Our reasons').inputValue(), 'Tom can cook.');
  await b.getByText('She has run a café before.', { exact: true }).waitFor(); await fitsPhone(b);
  await b.getByRole('button', { name: 'Save our decision', exact: true }).click(); await stable(b);
  await a.getByText('Tom can cook.', { exact: true }).waitFor();
  assert.equal(await b.getByText('What you wrote is still here', { exact: false }).count(), 0);
  pass('4.11 what a learner is typing stays when somebody else in the group saves the decision');
  for (const p of [a, b]) await fitsPhone(p);
  await shot(t, '4.11-case-conference-teacher');

  // Paper: team budget sheets and the other papers, in the worksheet house style, with no answers.
  current = 'print';
  const html = await t.evaluate(async () => {
    const { pairFixture } = await import('/test/communicative-pair-fixtures.ts'), { ACTIVITY_LABELS } = await import('/src/communicative/model.ts');
    const { flattenTask } = await import('/src/lib/worksheet.ts'), { worksheetHtml } = await import('/src/lib/worksheetHtml.ts');
    const items = ['sealedBids', 'compareAccounts', 'findPartner', 'caseConference'].map(kind => ({ kind: 'task', task: flattenTask({ title: ACTIVITY_LABELS[kind], instructions: 'Work with your partner.', content: { type: 'doc', content: [pairFixture(kind)] } }) }));
    return worksheetHtml('Pair and group activities', items, { media: {}, header: true, key: false, paper: 'A4', columns: 1, accent: '#5b8881', className: 'Synthetic test class', level: 'B1' });
  });
  const out = await ctx.newPage(); out.on('pageerror', e => errors.push(e.message));
  await out.setViewportSize({ width: 900, height: 1200 });
  await out.setContent(html, { waitUntil: 'domcontentloaded' }); await out.waitForFunction(() => window.__laidOut, { timeout: 30000 });
  const paper = await out.evaluate(() => ({
    sheets: document.querySelectorAll('.page .pa-bids').length,
    text: [...document.querySelectorAll('.page')].map(p => p.innerText).join('\n'),
    overflow: [...document.querySelectorAll('.page [data-cut], .page .pa-activity')].filter(x => { const r = x.getBoundingClientRect(), p = x.closest('.page').getBoundingClientRect(); return r.bottom > p.bottom + 1 || r.right > p.right + 1; }).length,
  }));
  assert.equal(paper.sheets, 1, 'the sentences to bid on, with room for each price');
  assert.match(paper.text, /our bid/i); assert.match(paper.text, /we paid/i); assert.match(paper.text, /\d+ points/);
  assert.doesNotMatch(paper.text, /If I had known|for three years/, 'learners’ paper shows no corrections');
  assert.equal(paper.overflow, 0);
  await out.locator('.page:has(.pa-bids)').first().screenshot({ path: `${SHOTS}/4.08-sealed-bids-print.png` });
  await out.locator('.page:has(.pa-pair-role)').first().screenshot({ path: `${SHOTS}/4.11-case-conference-print.png` });
  await out.close();
  pass('team budget sheets and the other papers print without answers');

  // Editor: the Add gallery offers all four, and Find your partner in an online lesson has a short note.
  current = 'editor';
  await t.evaluate(async ({ classId, itemId }) => { const fs = await import('/test/mock/firestore.ts'); await fs.updateDoc(fs.doc({}, `classes/${classId}/items/${itemId}`), { mode: 'online' }); }, d);
  await t.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?as=teacher`);
  // The class is still being taught, so the lesson opens on the teaching screen: Edit is on the task.
  await t.getByRole('button', { name: 'Edit the lesson' }).first().click();
  await t.getByRole('button', { name: 'Mingle warm-up', exact: false }).first().click();
  await t.locator('.task-editor').first().waitFor(); await t.waitForLoadState('networkidle');
  await t.locator('.task-editor .ProseMirror').first().focus();
  const trigger = t.locator('.lesson-tools-row .tb-add').first(), dialog = t.getByRole('dialog', { name: 'Add to task' });
  await trigger.click(); if (!await dialog.isVisible()) await trigger.click();
  // Case conference is no longer offered; the one in this lesson is an older one, and still plays and prints above.
  await dialog.getByRole('searchbox', { name: 'Search what you can add' }).fill('Case conference');
  await t.waitForTimeout(400);
  assert.equal(await dialog.getByRole('option', { name: /case conference/i }).count(), 0, 'the Add window no longer offers a case conference');
  for (const label of ['Sealed bids', 'Compare two accounts', 'Find your partner']) {
    await dialog.getByRole('searchbox', { name: 'Search what you can add' }).fill(label);
    await dialog.getByRole('option', { name: ADD_NAME[label], exact: true }).waitFor();
  }
  await shot(t, '4.10-find-partner-gallery');
  await dialog.getByRole('option', { name: ADD_NAME['Find your partner'], exact: true }).click();
  const node = t.locator('.ca-editor-node').last(); await node.waitFor();
  if (await node.locator('.ca-rest').isVisible()) await node.locator('.ca-rest').dispatchEvent('mousedown');
  // An activity's settings, and this note with them, are in the pane at the right.
  const note = t.getByRole('note').filter({ hasText: 'This may not work well online.' });
  await note.waitFor();
  await note.scrollIntoViewIfNeeded();
  await shot(t, '4.10-find-partner-online-warning');
  pass('the Add gallery offers all four, and Find your partner warns in an online lesson');
  // Two activities in one task: neither has the room to itself, so nothing is squeezed and the task scrolls.
  const two = await t.evaluate(async d => { const { addTask } = await import('/src/lib/tasks.ts'), { pairFixture } = await import('/test/communicative-pair-fixtures.ts');
    const node = kind => { const f = pairFixture(kind); return { ...f, attrs: { ...f.attrs, id: 'two-' + kind } }; };
    return addTask(d.classId, d.itemId, 99, 'Two activities', { title: 'Two activities', content: { type: 'doc', content: [node('compareAccounts'), node('caseConference')] } }); }, d);
  await t.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?as=teacher&task=${two}`);
  await t.waitForFunction(() => document.querySelectorAll('.task-frame .ca').length === 2 || document.querySelectorAll('.frame-body .ca').length === 2);
  await t.waitForTimeout(1500);
  assert.equal(await t.locator('.ca[data-fit]').count(), 0, 'two activities in one task keep their own height');
  pass('two activities in one task keep their own height');
  console.log(`${checks} pair and group activity checks passed.`);
} catch (e) {
  await t.screenshot({ path: `${SHOTS}/failure-pairs-${current}-teacher.png` }).catch(() => {});
  await a.screenshot({ path: `${SHOTS}/failure-pairs-${current}-learner.png` }).catch(() => {});
  console.error(errors); throw e;
} finally { await browser.close(); }
