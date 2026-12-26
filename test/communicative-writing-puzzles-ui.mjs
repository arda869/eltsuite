// SOW-008 screens: pass and write (4.15) and four-sided tiles (4.17), played by a teacher and three
// learners on phones against the Firebase stand-ins, then the editor and the printed papers.
// Uses the test server on port 5197 and starts it when it is not running.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { spawn } from 'node:child_process';

const BASE = process.env.BASE_URL ?? 'http://localhost:5197';
const SHOTS = process.env.SHOTS_DIR ?? 'outputs/communicative';
mkdirSync(SHOTS, { recursive: true });
const up = () => fetch(BASE).then(r => r.ok, () => false);
let server;
if (!await up()) {
  server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', new URL(BASE).port], { stdio: 'ignore' });
  for (let n = 0; n < 120 && !await up(); n++) await new Promise(r => setTimeout(r, 500));
  if (!await up()) { server.kill(); throw Error('The test server did not start.'); }
}
const browser = await chromium.launch({ headless: true, executablePath: process.env.SMOKE_BROWSER_PATH || undefined, ...(process.platform === 'darwin' ? { channel: 'chrome' } : {}) });
// One context, so the pages share the stand-in database; the learners use phone-sized pages.
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
ctx.setDefaultTimeout(90000); // four pages load at once from the unbundled test server
const t = await ctx.newPage(), a = await ctx.newPage(), b = await ctx.newPage(), c = await ctx.newPage(), errors = [];
const learners = [a, b, c];
for (const p of [t, ...learners]) p.on('pageerror', e => errors.push(e.message));
for (const p of learners) await p.setViewportSize({ width: 390, height: 844 });
let current = 'setup', checks = 0;
const pass = label => { assert.deepEqual(errors, []); checks++; console.log('PASS', label); };
const shot = (p, name, options = {}) => p.screenshot({ path: `${SHOTS}/${name}.png`, ...options });
// Learners use phones: nothing in an activity may reach past the edge of the screen.
async function fitsPhone(p) {
  await p.evaluate(() => Promise.all(document.getAnimations().filter(x => x.effect?.getTiming().iterations !== Infinity).map(x => x.finished.catch(() => {}))));
  const wide = await p.evaluate(() => [...document.querySelectorAll('.ca, .ca *')].filter(x => { const r = x.getBoundingClientRect(); return r.width > 1 && (r.right > innerWidth + 1 || r.left < -1); }).map(x => `${x.tagName}.${String(x.className).slice(0, 40)} ${Math.round(x.getBoundingClientRect().left)}–${Math.round(x.getBoundingClientRect().right)} of ${innerWidth}`));
  assert.deepEqual(wide, [], 'the activity fits a 390 px phone screen');
}
async function phoneShot(p, name, selector) {
  await p.locator(selector).first().evaluate(x => { x.scrollIntoView({ block: 'start' }); for (let el = x; el; el = el.parentElement) el.scrollLeft = 0; window.scrollTo(0, window.scrollY); });
  await p.waitForTimeout(150); await shot(p, name);
}
async function stable(p) { await p.waitForFunction(() => ![...document.querySelectorAll('.ca button')].some(x => /…$/.test(x.textContent ?? ''))); await p.waitForTimeout(200); }
const card = (id, n, attrs) => ({ type: 'pickCard', attrs: { activityItemId: `${id}:${n}`, ...attrs }, content: [{ type: 'paragraph' }] });
const PAIRS = [['go', 'went'], ['eat', 'ate'], ['see', 'saw'], ['take', 'took'], ['buy', 'bought'], ['make', 'made'], ['run', 'ran'], ['fly', 'flew'], ['write', 'wrote'], ['drink', 'drank'], ['give', 'gave'], ['know', 'knew']];
const TITLES = { passWrite: 'A story in six hands', tiles: 'Past simple tiles' };
const NODES = {
  passWrite: { type: 'communicativeActivity', attrs: { id: 'ui-passWrite', kind: 'passWrite', instruction: 'Read the last line. Write the next one, then pass the story on.', settings: { mode: 'class', passLines: 3, noCorrectAnswer: true } }, content: [card('ui-passWrite', 0, { title: 'The door was open when we arrived.' })] },
  tiles: { type: 'communicativeActivity', attrs: { id: 'ui-tiles', kind: 'tiles', instruction: 'Move and turn the tiles until every touching edge makes a pair.', settings: { mode: 'class', tileRows: 3, tileCols: 3 } }, content: PAIRS.map(([title, match], n) => card('ui-tiles', n, { title, match })) },
};

try {
  await t.goto(BASE + '/dev.html?seed&as=teacher');
  await t.waitForFunction(() => { if (!window.__mockDone) return false; return !!localStorage.getItem('mockdemo'); }, null, { timeout: 180000 });
  await t.waitForLoadState('networkidle');
  const d = await t.evaluate(async ({ nodes, titles }) => {
    const d = JSON.parse(localStorage.getItem('mockdemo')), fs = await import('/test/mock/firestore.ts'), { addTask } = await import('/src/lib/tasks.ts');
    const prefix = `classes/${d.classId}/items/${d.itemId}/tasks/`, store = JSON.parse(localStorage.getItem('mockfs'));
    for (const k of Object.keys(store)) if (k.startsWith(prefix)) await fs.deleteDoc(fs.doc({}, k));
    const roster = Object.entries(store).filter(([k]) => k.startsWith(`classes/${d.classId}/learners/`));
    const keep = ['Mia', 'Leo', 'Sara'];
    for (const [k, v] of roster) if (!keep.some(name => String(v.displayName).startsWith(name))) await fs.deleteDoc(fs.doc({}, k));
    d.uids = Object.fromEntries(keep.map(name => [name, String(roster.find(([, v]) => String(v.displayName).startsWith(name))[1].authUid)]));
    for (const [n, kind] of Object.keys(nodes).entries()) await addTask(d.classId, d.itemId, n, 'task', { title: titles[kind], instructions: '', content: { type: 'doc', content: [nodes[kind]] } });
    return d;
  }, { nodes: NODES, titles: TITLES });
  await Promise.all([t.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?as=teacher`), a.goto(`${BASE}/learn/${d.itemId}?as=Mia`), b.goto(`${BASE}/learn/${d.itemId}?as=Leo`), c.goto(`${BASE}/learn/${d.itemId}?as=Sara`)]);
  await t.locator('.mode-btn').click(); await t.getByRole('menuitemradio', { name: /Teaching/ }).click();
  async function open(kind) {
    current = kind;
    for (const p of [t, ...learners]) {
      // On a phone the task list folds away once a task is open.
      const toggle = p.locator('.mobile-task-toggle[aria-expanded="false"]');
      if (await toggle.isVisible()) await toggle.click();
      await p.getByRole('button', { name: new RegExp(TITLES[kind] + '(?:$|\\s)') }).first().click();
    }
    await t.locator('.ca-live-host .ca-stage-main, .ca-live-host .ca-inline').first().waitFor({timeout:60000});
    for (const p of learners) await p.locator('.ca-kind-' + kind).waitFor();
  }
  const text = p => p.locator('.ca').first().innerText();
  const room = kind => t.evaluate(({ classId, kind }) => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).find(([k]) => k.startsWith(`classes/${classId}/activities/`) && k.includes(`ui-${kind}/rooms/`))[1].state, { classId: d.classId, kind });
  const view = (kind, uid) => t.evaluate(({ classId, kind, uid }) => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).find(([k]) => k.startsWith(`classes/${classId}/activities/`) && k.endsWith(`ui-${kind}/views/${uid}`))[1], { classId: d.classId, kind, uid });

  // 4.15 Pass and write: each writer sees only the last line; every line is kept with its writer; the
  // teacher shows the whole stories at the end.
  await open('passWrite');
  for (const p of learners) await p.locator('.pw-last', { hasText: 'The door was open when we arrived.' }).waitFor();
  const LINES = { Mia: ['Nobody answered when Mia called.', 'A note lay on the kitchen table.', 'So we locked the door and left.'], Leo: ['Leo heard music from upstairs.', 'It was only the radio.', 'We laughed all the way home.'], Sara: ['Sara found a cat asleep on the stairs.', 'The cat followed us into the garden.', 'And that is how we met Biscuit.'] };
  const names = ['Mia', 'Leo', 'Sara'];
  const write = async (p, line) => { await p.getByPlaceholder('Write your line…').fill(line); await p.getByRole('button', { name: 'Pass it on', exact: true }).click(); await stable(p); };
  for (const [n, p] of learners.entries()) await write(p, LINES[names[n]][0]);
  // Round 2: Leo now holds Mia's story. He reads her line, and nothing before it.
  await b.locator('.pw-last', { hasText: 'Nobody answered when Mia called.' }).waitFor();
  const leoSees = await text(b);
  assert.doesNotMatch(leoSees, /The door was open/, 'the opening line is folded away once there is a later line');
  assert.doesNotMatch(leoSees, /Leo heard music|Sara found a cat/, 'Leo sees only the story in front of him');
  assert.doesNotMatch(await b.locator('.pw-sheet').innerText(), /Mia Chan|Sara Lee/, 'the last line doesn’t say who wrote it');
  assert.doesNotMatch(leoSees, /’s turn/, 'nobody takes turns in pass and write');
  assert.equal(await b.locator('.pw-hidden').getAttribute('aria-label'), '1 earlier line is hidden');
  const leoView = JSON.stringify(await view('passWrite', d.uids.Leo));
  for (const hidden of ['The door was open', LINES.Leo[0], LINES.Sara[0]]) assert.ok(!leoView.includes(hidden), `Leo’s device never receives “${hidden}”`);
  pass('4.15 each writer sees only the last line of the story in front of them');
  await b.getByPlaceholder('Write your line…').fill(LINES.Leo[1]);
  await fitsPhone(b);
  await phoneShot(b, '4.15-pass-and-write-learner', '.ca-kind-passWrite');
  await b.getByRole('button', { name: 'Pass it on', exact: true }).click(); await stable(b);
  await b.getByText('Passed on', { exact: true }).waitFor();
  await phoneShot(b, '4.15-pass-and-write-learner-passed', '.ca-kind-passWrite');
  await t.getByText('1 of 3 have passed it on', { exact: false }).waitFor();
  await t.getByRole('button', { name: 'Read the stories', exact: true }).click();
  await t.locator('.pw-stories').waitFor();
  await t.locator('.ca-kind-passWrite').evaluate(x => x.scrollIntoView({ block: 'start' }));
  await shot(t, '4.15-pass-and-write-teacher');
  await write(a, LINES.Mia[1]); await write(c, LINES.Sara[1]);
  for (const [n, p] of learners.entries()) await write(p, LINES[names[n]][2]);
  for (const p of learners) await p.getByText('All the stories are finished', { exact: true }).waitFor();
  const saved = (await room('passWrite')).stories;
  assert.deepEqual(saved.map(s => s.lines.map(l => l.by)), [[d.uids.Mia, d.uids.Leo, d.uids.Sara], [d.uids.Leo, d.uids.Sara, d.uids.Mia], [d.uids.Sara, d.uids.Mia, d.uids.Leo]], 'every line is saved with its writer');
  assert.deepEqual(saved[0].lines.map(l => l.text), [LINES.Mia[0], LINES.Leo[1], LINES.Sara[2]]);
  assert.deepEqual((await view('passWrite', d.uids.Mia)).state.stories, [], 'no story text reaches learners between the last line and the reveal');
  pass('4.15 every contribution is saved with its writer');
  await t.getByRole('button', { name: 'Show the stories', exact: true }).click(); await stable(t);
  for (const p of learners) await p.locator('.pw-story').nth(2).waitFor();
  const shown = await text(a);
  for (const line of [...LINES.Mia, ...LINES.Leo, ...LINES.Sara, 'The door was open when we arrived.']) assert.ok(shown.includes(line), `the whole story is shown: ${line}`);
  assert.match(shown, /Leo Wong/); assert.match(shown, /You/);
  await fitsPhone(a);
  await phoneShot(a, '4.15-pass-and-write-learner-stories', '.ca-kind-passWrite');
  await t.locator('.ca-kind-passWrite').evaluate(x => x.scrollIntoView({ block: 'start' }));
  await shot(t, '4.15-pass-and-write-teacher-stories');
  pass('4.15 the full stories are revealed at the end, with their writers');

  // 4.17 Four-sided tiles: move and turn, every touching edge checked.
  await open('tiles');
  await a.locator('.ft-tile').nth(8).waitFor();
  const tileView = await view('tiles', d.uids.Mia);
  assert.equal(tileView.state.tileMap, undefined, 'the solved places stay with the server');
  assert.ok(tileView.config.items.every(i => i.tileEdges?.length === 4 && !i.match && !i.title), 'learners get tile faces, never the pairs');
  await fitsPhone(a);
  await phoneShot(a, '4.17-tiles-learner-start', '.ca-kind-tiles');
  // Mia checks the mixed-up tiles: every touching edge gets a mark.
  await a.getByRole('button', { name: 'Check', exact: true }).click(); await stable(a);
  await a.locator('.ft-mark').nth(11).waitFor();
  assert.equal(await a.locator('.ft-mark').count(), 12, 'all 12 touching edges of a 3 × 3 grid are checked');
  const first = await room('tiles');
  assert.equal(Object.keys(first.tileChecks).length, 12); assert.equal(first.correct, false);
  await phoneShot(a, '4.17-tiles-learner-checked', '.ca-kind-tiles');
  pass('4.17 every touching edge is checked');
  // Solve it the way a learner would: choose a tile, choose its place, then turn it.
  const before = await room('tiles');
  // Keep the grid and its buttons clear of the floating reactions bar at the foot of a phone screen.
  await a.locator('.ft-tools').evaluate(x => { x.scrollIntoView({ block: 'center' }); for (let el = x; el; el = el.parentElement) el.scrollLeft = 0; window.scrollTo(0, window.scrollY); });
  const clear = await a.evaluate(() => { const tools = document.querySelector('.ft-turn').getBoundingClientRect(), bar = document.querySelector('.live-float')?.getBoundingClientRect(); return !bar || tools.bottom <= bar.top || tools.top >= bar.bottom || tools.right <= bar.left || tools.left >= bar.right; });
  assert.ok(clear, 'the buttons under the tiles come clear of the floating reactions bar');
  for (const [id, want] of Object.entries(before.tileMap)) {
    let now = await room('tiles');
    if (now.tilePlaces[want.at] !== id) {
      await a.locator('.ft-tile').nth(now.tilePlaces.indexOf(id)).click();
      await a.locator('.ft-tile').nth(want.at).click(); await stable(a);
      await a.waitForFunction(({ classId, id, at }) => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).find(([k]) => k.startsWith(`classes/${classId}/activities/`) && k.includes('ui-tiles/rooms/'))[1].state.tilePlaces[at] === id, { classId: d.classId, id, at: want.at });
    }
    for (let turns = (4 - want.offset) % 4, n = 0; n < turns; n++) {
      // Choose the tile, then choose it again to turn it; the button under the grid does the same.
      if (!await a.locator('.ft-tile.picked').count()) await a.locator('.ft-tile').nth(want.at).click();
      if (n % 2) await a.getByRole('button', { name: 'Turn the tile', exact: true }).click(); else await a.locator('.ft-tile').nth(want.at).click();
      await stable(a);
      await a.waitForFunction(({ classId, id, n }) => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).find(([k]) => k.startsWith(`classes/${classId}/activities/`) && k.includes('ui-tiles/rooms/'))[1].state.tileTurns[id] === n, { classId: d.classId, id, n: n + 1 });
    }
    if (await a.locator('.ft-tile.picked').count()) await a.keyboard.press('Escape');
  }
  const moved = await room('tiles');
  assert.notDeepEqual(moved.tilePlaces, before.tilePlaces, 'tiles move'); assert.notDeepEqual(moved.tileTurns, before.tileTurns, 'tiles turn');
  // Everyone in the room shares the board: Leo sees Mia's moves.
  await b.waitForFunction(() => document.querySelectorAll('.ft-tile').length === 9);
  await a.getByRole('button', { name: 'Check', exact: true }).click(); await stable(a);
  await a.getByText('Every touching edge makes a pair.', { exact: true }).waitFor();
  await b.getByText('Every touching edge makes a pair.', { exact: true }).waitFor();
  assert.equal(await a.locator('.ft-mark.ok').count(), 12);
  await fitsPhone(a);
  await phoneShot(a, '4.17-tiles-learner-solved', '.ca-kind-tiles');
  await t.locator('.ca-kind-tiles').evaluate(x => x.scrollIntoView({ block: 'start' }));
  await shot(t, '4.17-tiles-teacher');
  pass('4.17 tiles move and turn, and a solved grid passes the check on every edge');
  // Keyboard: arrow keys move between tiles, R turns the tile, Enter picks it up and swaps it.
  await t.getByRole('button', { name: 'Play again', exact: true }).waitFor({ state: 'detached' }).catch(() => {});
  const kb = await room('tiles');
  await a.locator('.ft-tile').first().focus();
  await a.keyboard.press('r'); await stable(a);
  await a.waitForFunction(({ classId, id, n }) => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).find(([k]) => k.startsWith(`classes/${classId}/activities/`) && k.includes('ui-tiles/rooms/'))[1].state.tileTurns[id] === n, { classId: d.classId, id: kb.tilePlaces[0], n: (kb.tileTurns[kb.tilePlaces[0]] + 1) % 4 });
  await a.keyboard.press('Enter'); await a.keyboard.press('ArrowRight'); await a.keyboard.press('Enter'); await stable(a);
  await a.waitForFunction(({ classId, id }) => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).find(([k]) => k.startsWith(`classes/${classId}/activities/`) && k.includes('ui-tiles/rooms/'))[1].state.tilePlaces[1] === id, { classId: d.classId, id: kb.tilePlaces[0] });
  pass('4.17 tiles move and turn from the keyboard');

  // The editor: both activities are set up in the same card editor as the other activities.
  const e = await ctx.newPage(); e.on('pageerror', x => errors.push(x.message));
  await e.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?as=teacher`);
  for (const kind of ['passWrite', 'tiles']) {
    current = kind + '-editor';
    await e.getByRole('button', { name: new RegExp(TITLES[kind] + '(?:$|\\s)') }).first().click();
    const edit = e.getByRole('button', { name: 'Edit the lesson', exact: true }); // the lesson is live, so the task opens as taught
    await e.locator('.ca-editing-' + kind).or(edit).first().waitFor();
    if (await edit.isVisible()) await edit.click();
    await e.locator('.ca-editing-' + kind).waitFor(); await e.waitForTimeout(300);
    // It is typed on as learners see it, and its settings are in the pane at the right.
    await e.locator('.ca-editing-' + kind + ' .ca-typing').first().waitFor(); await e.locator('.ca-editing-' + kind).click({ position: { x: 240, y: 24 } });
    await e.getByRole('button', { name: 'Settings', exact: true }).last().click(); await e.locator('.el-win').first().waitFor({ timeout: 8000 });
    await e.waitForTimeout(400);
    await shot(e, `${kind === 'passWrite' ? '4.15-pass-and-write' : '4.17-tiles'}-editor`);
  }
  await e.close();
  pass('4.15 and 4.17 open in the lesson editor');

  // Paper: the folded pass and write sheet, and the tiles as cut-out cards with their pairs in the answer key.
  current = 'paper';
  const html = await t.evaluate(async ({ nodes, titles }) => {
    const { flattenTask } = await import('/src/lib/worksheet.ts'), { worksheetHtml } = await import('/src/lib/worksheetHtml.ts');
    const items = Object.entries(nodes).map(([kind, node]) => ({ kind: 'task', task: flattenTask({ title: titles[kind], instructions: node.attrs.instruction, content: { type: 'doc', content: [node] } }) }));
    return worksheetHtml('Stories and puzzles', items, { header: true, key: true, paper: 'A4', columns: 1, accent: '#5b8881', className: 'Demo class', level: 'B1' });
  }, { nodes: NODES, titles: TITLES });
  const out = await ctx.newPage();
  await out.setContent(html, { waitUntil: 'domcontentloaded' }); await out.waitForFunction(() => window.__laidOut, null, { timeout: 30000 });
  const paper = await out.evaluate(() => ({
    pass: document.querySelectorAll('.page .pa-pass').length, tiles: document.querySelectorAll('.page .pa-tile').length,
    spill: [...document.querySelectorAll('.page .pa-tile, .page .pa-pass')].filter(x => { const r = x.getBoundingClientRect(), page = x.closest('.page').getBoundingClientRect(); return r.right > page.right + 1 || r.bottom > page.bottom + 1 || r.left < page.left - 1; }).length,
    text: document.body.innerText,
  }));
  assert.ok(paper.pass >= 1, 'pass and write prints a sheet to fold'); assert.equal(paper.tiles, 9, 'every tile prints as a cut-out card');
  assert.equal(paper.spill, 0, 'nothing runs off the page'); assert.match(paper.text, /go.{0,6}went/s, 'the answer key lists the pairs');
  await out.locator('.page', { has: out.locator('.pa-pass') }).first().screenshot({ path: `${SHOTS}/4.15-pass-and-write-paper.png` });
  await out.locator('.page', { has: out.locator('.pa-tile') }).first().screenshot({ path: `${SHOTS}/4.17-tiles-paper.png` });
  await out.close();
  pass('4.15 and 4.17 print: a sheet to fold and pass on, and cut-out tiles');

  console.log(`${checks} pass and write and tiles screen checks passed.`);
} catch (error) {
  for (const [n, p] of ctx.pages().entries()) await shot(p, `FAIL-${current}-${['teacher', 'learner-0', 'learner-1', 'learner-2'][n] ?? 'page-' + n}`).catch(() => {});
  throw error;
} finally { await browser.close(); server?.kill(); }
