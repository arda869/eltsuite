// SOW-008 screens: Snap (4.19) and counters on a board (4.20), played by a teacher and three learners on
// phones against the Firebase stand-ins, then the editor and the printed papers.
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
ctx.setDefaultTimeout(90000);
const t = await ctx.newPage(), a = await ctx.newPage(), b = await ctx.newPage(), c = await ctx.newPage(), errors = [];
const learners = [a, b, c];
for (const p of [t, ...learners]) p.on('pageerror', e => errors.push(e.message));
for (const p of learners) await p.setViewportSize({ width: 390, height: 844 });
let current = 'setup', checks = 0;
const pass = label => { assert.deepEqual(errors, []); checks++; console.log('PASS', label); };
const shot = (p, name, options = {}) => p.screenshot({ path: `${SHOTS}/${name}.png`, ...options });
async function fitsPhone(p) {
  await p.evaluate(() => Promise.all(document.getAnimations().filter(x => x.effect?.getTiming().iterations !== Infinity).map(x => x.finished.catch(() => {}))));
  const wide = await p.evaluate(() => [...document.querySelectorAll('.ca, .ca *')].filter(x => { const r = x.getBoundingClientRect(); return r.width > 1 && (r.right > innerWidth + 1 || r.left < -1); }).map(x => `${x.tagName}.${String(x.className).slice(0, 40)} ${Math.round(x.getBoundingClientRect().left)}–${Math.round(x.getBoundingClientRect().right)} of ${innerWidth}`));
  assert.deepEqual(wide, [], 'the activity fits a 390 px phone screen');
}
async function phoneShot(p, name, selector) {
  await p.locator(selector).first().evaluate(x => { x.scrollIntoView({ block: 'start' }); for (let el = x; el; el = el.parentElement) el.scrollLeft = 0; window.scrollTo(0, window.scrollY); });
  await p.waitForTimeout(200); await shot(p, name);
}
async function stable(p) { await p.waitForFunction(() => ![...document.querySelectorAll('.ca button')].some(x => /…$/.test(x.textContent ?? ''))); await p.waitForTimeout(200); }
const card = (id, n, attrs) => ({ type: 'pickCard', attrs: { activityItemId: `${id}:${n}`, ...attrs }, content: [{ type: 'paragraph' }] });
const GROUPS = [['big', 'large', 'huge'], ['small', 'little', 'tiny'], ['happy', 'glad', 'cheerful'], ['fast', 'quick', 'rapid'], ['begin', 'start'], ['end', 'finish']];
const SPACES = ['', 'Ask about a hobby', 'Say what you did yesterday', 'Describe your street', 'Make a polite request', 'Talk about a film', 'Give some advice', 'Compare two places', ''];
const TITLES = { snap: 'Synonym snap', counters: 'Talk your way across' };
const NODES = {
  snap: { type: 'communicativeActivity', attrs: { id: 'ui-snap', kind: 'snap', instruction: 'Watch the cards. When two mean the same, tap Snap.', settings: { mode: 'class', snapPenalty: 'card', snapQuestion: 'Do they mean the same?' } }, content: GROUPS.map(([title, ...options], n) => card('ui-snap', n, { title, options })) },
  counters: { type: 'communicativeActivity', attrs: { id: 'ui-counters', kind: 'counters', instruction: 'Choose a space and use the language on it. Your group decides.', settings: { mode: 'class', counterCols: 3, counterLinks: 'touching', counterOccupied: 'bump', counterAccept: 'most', counterWin: 'finish' } }, content: SPACES.map((title, n) => card('ui-counters', n, { title, ...(n === 0 ? { special: 'start' } : n === SPACES.length - 1 ? { special: 'finish' } : {}) })) },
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
  const byUid = Object.fromEntries(Object.entries(d.uids).map(([name, uid], n) => [uid, { name, page: learners[n] }]));
  await Promise.all([t.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?as=teacher`), a.goto(`${BASE}/learn/${d.itemId}?as=Mia`), b.goto(`${BASE}/learn/${d.itemId}?as=Leo`), c.goto(`${BASE}/learn/${d.itemId}?as=Sara`)]);
  await t.locator('.mode-btn').click(); await t.getByRole('menuitemradio', { name: /Teaching/ }).click();
  async function open(kind) {
    current = kind;
    for (const p of [t, ...learners]) {
      const toggle = p.locator('.mobile-task-toggle[aria-expanded="false"]');
      if (await toggle.isVisible()) await toggle.click();
      await p.getByRole('button', { name: new RegExp(TITLES[kind] + '(?:$|\\s)') }).first().click();
    }
    await t.locator('.ca-live-host .ca-stage-main, .ca-live-host .ca-inline').first().waitFor({timeout:60000});
    for (const p of learners) await p.locator('.ca-kind-' + kind).waitFor();
  }
  const room = kind => t.evaluate(({ classId, kind }) => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).find(([k]) => k.startsWith(`classes/${classId}/activities/`) && k.includes(`ui-${kind}/rooms/`))[1].state, { classId: d.classId, kind });
  const view = (kind, uid) => t.evaluate(({ classId, kind, uid }) => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).find(([k]) => k.startsWith(`classes/${classId}/activities/`) && k.endsWith(`ui-${kind}/views/${uid}`))[1], { classId: d.classId, kind, uid });
  const until = (kind, test, arg) => t.waitForFunction(({ classId, kind, test, arg }) => { const s = Object.entries(JSON.parse(localStorage.getItem('mockfs'))).find(([k]) => k.startsWith(`classes/${classId}/activities/`) && k.includes(`ui-${kind}/rooms/`))[1].state; return new Function('s', 'arg', 'return ' + test)(s, arg); }, { classId: d.classId, kind, test, arg });
  const turnPage = s => byUid[s.people[s.turn % s.people.length].id].page;

  // 4.19 Snap: a card turns over on every screen at once; the first right call wins the pile.
  await open('snap');
  let s = await room('snap');
  const mia = await view('snap', d.uids.Mia);
  assert.equal(mia.state.snapDeck, undefined); assert.equal(mia.state.snapCards, undefined); assert.deepEqual(mia.config.items, []);
  for (const word of GROUPS.flat()) assert.ok(!JSON.stringify(mia).includes(`"${word}"`), `Mia’s device has no unturned card (“${word}”)`);
  pass('4.19 learners’ devices hold no deck and no groups');
  // Before the first card turns over, the kicker counts the deck rather than saying “Card 0”.
  assert.equal(await learners[0].locator('.sn-kicker').innerText(), `${GROUPS.flat().length} CARDS`.toUpperCase());
  let matched = false;
  for (let k = 0; k < GROUPS.flat().length && !matched; k++) {
    const p = turnPage(s), seq = s.seq;
    await p.getByRole('button', { name: 'Turn over the next card', exact: true }).click();
    await until('snap', 's.seq > arg', seq);
    s = await room('snap');
    const top = s.snapPile.at(-1).text;
    // Everyone sees the same new card.
    for (const q of learners) await q.locator('.sn-card.top .sn-word', { hasText: new RegExp(`^${top}$`) }).waitFor();
    const under = s.snapPile.at(-2);
    matched = !!under && s.snapCards[under.id].group === s.snapCards[s.snapPile.at(-1).id].group;
    if (k === 1 && !matched) {
      // A wrong call costs a card.
      await fitsPhone(a);
      await a.getByRole('button', { name: 'Snap', exact: true }).click(); await stable(a);
      await a.getByText('You called Snap, but the cards don’t match.', { exact: false }).waitFor();
      await b.getByText('Mia Chan called Snap, but the cards don’t match.', { exact: false }).or(b.getByText(/Mia\b.*called Snap, but the cards don’t match/)).first().waitFor();
      await phoneShot(a, '4.19-snap-learner-wrong-call', '.ca-kind-snap');
      s = await room('snap');
      assert.equal(s.snapWrong[d.uids.Mia], 1);
    }
  }
  assert.ok(matched, 'the deal turns up a match');
  await phoneShot(b, '4.19-snap-learner-match', '.ca-kind-snap');
  await t.locator('.ca-kind-snap').evaluate(x => x.scrollIntoView({ block: 'start' }));
  await t.getByText('These two match.', { exact: false }).waitFor();
  await shot(t, '4.19-snap-teacher');
  // Leo and Sara both tap Snap; the server judges who was first.
  const pile = s.snapPile.length;
  // Both buttons are ready, then both are tapped at once. A tap that lands after the pile has gone finds the
  // button off, as on a real phone: that learner was too late.
  const snaps = [b, c].map(q => q.getByRole('button', { name: 'Snap', exact: true }));
  for (const q of [b, c]) await q.locator('.sn-snap:not([disabled])').waitFor();
  await Promise.all(snaps.map(button => button.evaluate(x => x.click())));
  await until('snap', 's.snapLast && s.snapLast.ok', null);
  s = await room('snap');
  const winner = byUid[s.snapLast.by];
  assert.ok(['Leo', 'Sara'].includes(winner.name));
  assert.equal(s.scores[s.snapLast.by], pile); assert.deepEqual(s.snapPile, []);
  await winner.page.getByText('You won the pile', { exact: false }).waitFor();
  const loser = winner.name === 'Leo' ? c : b;
  await loser.getByText(/Too late\. .* called Snap first\./).or(loser.getByText(/won the pile/)).first().waitFor();
  await fitsPhone(winner.page);
  await phoneShot(winner.page, '4.19-snap-learner-won', '.ca-kind-snap');
  pass('4.19 the same card reaches everyone; the first right call wins the pile and a wrong call costs a card');
  await t.getByRole('button', { name: 'Show the groups', exact: true }).click(); await stable(t);
  await a.locator('.sn-groups li').nth(5).waitFor();
  assert.match(await a.locator('.sn-groups').innerText(), /big\s*=\s*large\s*=\s*huge/);
  await phoneShot(a, '4.19-snap-learner-groups', '.ca-kind-snap');
  pass('4.19 the teacher shows the groups at the end');

  // 4.20 Counters on a board: a counter moves only after the group accepts the language.
  await open('counters');
  s = await room('counters');
  const first = turnPage(s), firstUid = s.people[s.turn % s.people.length].id;
  const others = learners.filter(p => p !== first);
  await first.getByText('Your turn.', { exact: false }).waitFor();
  await fitsPhone(first);
  await phoneShot(first, '4.20-counters-learner-turn', '.ca-kind-counters');
  // Mia's single counter is already chosen: the spaces it can reach have a dashed ring.
  assert.equal(await first.locator('.ct-space.target').count(), 2, 'Start (top left) links to the space beside it and the one below');
  await first.getByRole('button', { name: /^Space 2: Ask about a hobby\./ }).click(); await stable(first);
  await until('counters', '!!s.counterMove', null);
  for (const p of others) await p.getByText(/Did .* use the language well\?/).waitFor();
  await first.getByText('Use the language on the space, then wait for your group.', { exact: true }).waitFor();
  await phoneShot(others[0], '4.20-counters-learner-vote', '.ca-kind-counters');
  s = await room('counters');
  assert.equal(s.counters[`${firstUid}:1`], s.counterMove.from, 'the counter waits for the group');
  await t.locator('.ca-kind-counters').evaluate(x => x.scrollIntoView({ block: 'start' }));
  await shot(t, '4.20-counters-teacher-pending');
  // Both others accept at the same moment.
  await Promise.all(others.map(p => p.getByRole('button', { name: 'Accept', exact: true }).click()));
  await until('counters', '!s.counterMove && s.counterLast && s.counterLast.ok', null);
  s = await room('counters');
  assert.equal(s.counters[`${firstUid}:1`], 'ui-counters:1');
  await first.getByText('You moved to “Ask about a hobby”.', { exact: true }).waitFor();
  pass('4.20 a move waits for the group and the counter moves once most accept');
  // The next player tries; one says not yet, so most of the group can't accept.
  const second = turnPage(s), secondUid = s.people[s.turn % s.people.length].id;
  const voters = learners.filter(p => p !== second);
  await second.getByRole('button', { name: /^Space 4: Describe your street\./ }).click(); await stable(second);
  await until('counters', '!!s.counterMove', null);
  await voters[0].getByRole('button', { name: 'Not yet', exact: true }).click();
  await until('counters', '!s.counterMove && s.counterLast && !s.counterLast.ok', null);
  s = await room('counters');
  assert.equal(s.counters[`${secondUid}:1`], 'ui-counters:0');
  await second.getByText('Not yet. Your counter stays where it is.', { exact: true }).waitFor();
  await phoneShot(second, '4.20-counters-learner-not-yet', '.ca-kind-counters');
  pass('4.20 a move the group doesn’t accept leaves the counter where it is');
  // The teacher can decide too, and a counter landing on another sends it back to Start.
  const third = turnPage(s), thirdUid = s.people[s.turn % s.people.length].id;
  await third.getByRole('button', { name: /^Space 2: Ask about a hobby\./ }).click(); await stable(third);
  await until('counters', '!!s.counterMove', null);
  await t.getByRole('button', { name: 'Accept the move', exact: true }).click(); await stable(t);
  await until('counters', '!s.counterMove && s.counterLast && s.counterLast.ok', null);
  s = await room('counters');
  assert.equal(s.counters[`${thirdUid}:1`], 'ui-counters:1'); assert.equal(s.counters[`${firstUid}:1`], 'ui-counters:0', 'the counter there goes back to Start');
  await first.getByText(/went back to Start/).waitFor();
  await fitsPhone(first);
  await phoneShot(first, '4.20-counters-learner-bumped', '.ca-kind-counters');
  await t.locator('.ca-kind-counters').evaluate(x => x.scrollIntoView({ block: 'start' }));
  await shot(t, '4.20-counters-teacher');
  pass('4.20 the teacher accepts a move, and the counter there goes back to Start');

  // The editor: both games are set up in the same card editor as the other activities.
  const e = await ctx.newPage(); e.on('pageerror', x => errors.push(x.message));
  await e.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?as=teacher`);
  for (const kind of ['snap', 'counters']) {
    current = kind + '-editor';
    await e.getByRole('button', { name: new RegExp(TITLES[kind] + '(?:$|\\s)') }).first().click();
    const edit = e.getByRole('button', { name: 'Edit the lesson', exact: true });
    await e.locator('.ca-editing-' + kind).or(edit).first().waitFor();
    if (await edit.isVisible()) await edit.click();
    await e.locator('.ca-editing-' + kind).waitFor(); await e.waitForTimeout(300);
    // It is typed on as learners see it, and its settings are in the pane at the right.
    await e.locator('.ca-editing-' + kind + ' .ca-typing').first().waitFor(); await e.locator('.ca-editing-' + kind).click({ position: { x: 240, y: 24 } });
    await e.getByRole('button', { name: 'Settings', exact: true }).last().click(); await e.locator('.el-win').first().waitFor({ timeout: 8000 });
    await e.waitForTimeout(400);
    await shot(e, `${kind === 'snap' ? '4.19-snap' : '4.20-counters'}-editor`);
    if (kind === 'counters') {
      // Own lines: the teacher draws the lines a counter may follow.
      await e.locator('.el-win').getByRole('button', { name: /^More settings/ }).or(e.locator('.el-win summary', { hasText: 'More settings' })).first().click(); await e.locator('.el-win').getByRole('button', { name: /^Linked spaces/ }).or(e.locator('.el-win').getByRole('combobox', { name: /^Linked spaces/ })).first().click({ timeout: 8000 });
      await e.getByRole('option', { name: 'Only the lines you draw' }).click(); await e.waitForTimeout(300);
      await e.locator('.ct-draw').waitFor();
      await e.locator('.ct-draw').evaluate(x => x.scrollIntoView({ block: 'center' }));
      await shot(e, '4.20-counters-editor-own-lines');
    }
  }
  await e.close();
  pass('4.19 and 4.20 open in the lesson editor');

  // Paper: Snap cards to cut out with the groups in the answer key; the board with its lines and rules (coins are the counters).
  current = 'paper';
  const html = await t.evaluate(async ({ nodes, titles }) => {
    const { flattenTask } = await import('/src/lib/worksheet.ts'), { worksheetHtml } = await import('/src/lib/worksheetHtml.ts');
    const items = Object.entries(nodes).map(([kind, node]) => ({ kind: 'task', task: flattenTask({ title: titles[kind], instructions: node.attrs.instruction, print: kind === 'counters' ? { place: 'sheet' } : null, content: { type: 'doc', content: [node] } }) }));
    return worksheetHtml('Classroom games', items, { header: true, key: true, notes: true, paper: 'A4', columns: 1, accent: '#5b8881', className: 'Demo class', level: 'B1' });
  }, { nodes: NODES, titles: TITLES });
  const out = await ctx.newPage();
  await out.setContent(html, { waitUntil: 'domcontentloaded' }); await out.waitForFunction(() => window.__laidOut, null, { timeout: 30000 });
  const paper = await out.evaluate(() => ({
    snap: document.querySelectorAll('.page .pa-snap-card').length, spaces: document.querySelectorAll('.page .pa-ct-space').length, counters: document.querySelectorAll('.page .pa-ct-counter').length, land: !!document.querySelector('.page.land .pa-ct'),
    spill: [...document.querySelectorAll('.page .pa-snap-card, .page .pa-ct, .page .pa-ct-rules, .page .pa-ct-set')].filter(x => { const r = x.getBoundingClientRect(), page = x.closest('.page').getBoundingClientRect(); return r.right > page.right + 1 || r.bottom > page.bottom + 1 || r.left < page.left - 1; }).length,
    text: document.body.innerText,
  }));
  assert.ok(paper.snap >= GROUPS.flat().length && paper.snap % GROUPS.flat().length === 0, 'every Snap card prints to cut out, in whole sets'); assert.equal(paper.spaces, SPACES.length); assert.equal(paper.counters, 0); assert.ok(paper.land, 'the board has a landscape page'); assert.match(paper.text, /Each learner needs (a coin or a small object as a counter|\d+ coins or small objects as counters)/, 'the teacher’s page says what to bring');
  assert.equal(paper.spill, 0, 'nothing runs off the page');
  assert.match(paper.text, /big = large = huge/, 'the answer key lists the groups');
  assert.match(paper.text, /goes back to Start/);
  await out.locator('.page', { has: out.locator('.pa-snap-card') }).first().screenshot({ path: `${SHOTS}/4.19-snap-paper.png` });
  await out.locator('.page', { has: out.locator('.pa-ct') }).first().screenshot({ path: `${SHOTS}/4.20-counters-paper.png` });
  await out.close();
  pass('4.19 and 4.20 print: cut-out Snap cards, and the landscape board with its rules');

  console.log(`${checks} Snap and counters screen checks passed.`);
} catch (error) {
  for (const [n, p] of ctx.pages().entries()) await shot(p, `FAIL-${current}-${['teacher', 'learner-0', 'learner-1', 'learner-2'][n] ?? 'page-' + n}`).catch(() => {});
  throw error;
} finally { await browser.close(); server?.kill(); }
