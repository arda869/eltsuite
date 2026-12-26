import { deleteHubResource, liveAnswerMemory } from './wishes-live.mjs';
// The lesson's AI jobs (once the bar's Actions) are in its Tools menu, under the title in the top bar.
async function openPlanning(p){const menu=p.getByRole('menu',{name:'Tools',exact:true});if(await menu.isVisible().catch(()=>false))return;await p.getByRole('menubar',{name:'Lesson menus'}).getByRole('menuitem',{name:'Tools',exact:true}).click();await menu.waitFor();}
const aiJob=(p,name)=>p.getByRole('menu',{name:'Tools',exact:true}).getByRole('menuitem',{name:name.endsWith('…')?name:name+'…',exact:true});
// The rows for text as code sit together in the task’s right-click menu, under More.
async function moreRow(p,name){await p.getByRole('menuitem',{name:'More',exact:true}).last().click();await p.getByRole('menuitem',{name,exact:true}).last().click();}
async function blankTask(p){const gap=p.locator('.task-insert').last();await gap.locator('summary').click();await p.getByRole('dialog',{name:'Add a task'}).getByRole('button',{name:'New task',exact:true}).click();}
import {seedPeople} from './people-seed.mjs';
import {documentChrome,highlightJourney} from './tuesday-latest.mjs';
import {documentSharing} from './document-sharing.mjs';
import {teachFile,teachFromHub,sessionInNoList} from './session-class-ui.mjs';
import {roomsJourneys} from './rooms-journeys.mjs';
import {lessonLiveJourneys} from './lesson-live-journeys.mjs';
import {standaloneLinksGone} from './standalone-links-gone.mjs';
import {startPagesLook,startPagesFiles,startPagesTemplates} from './start-pages.mjs';
import { minigamesHome, minigameFile, minigameLink } from './minigames.mjs';
import { filesSelect } from './files-select.mjs';
import {resourcesLayout,fieldCut} from './resources-layout.mjs';
import { abCopies, explainWords, largerPrint, pictureAndCode, smallerFile, printSavers } from './pdf-tools-more.mjs';
import { firstClickStays, scanEdges, scanReadAndChanged } from './pdf-scan-journey.mjs';
import { cleanScan, editRefused, editTogether, editWords, pdfList, teacherTools } from './pdf-edit-journey.mjs';
import { boxDrawn } from './pdf-box-drawn.mjs';
import {chooseSelect} from './select.mjs';
import {neverLost,controlsInReach,replacing} from './recording-editor.mjs';
import { atThePlayhead, keyboardOnly, quickEdits, takes } from './recording-everyday.mjs';
import { downloads, evenAndSlower, gapsAndMusic, learnerStops, markers, noiseHeard } from './recording-listening.mjs';
import {oneList,waysIn,oldAddresses,inLessons} from './media-editor.mjs';
import { speedPlayed, togetherKept, undoWhileRecording, voiceOverKept } from './kept-voices.mjs';
import {saving,features,voiceOver,finishing,again,onlySound} from './video-mode.mjs';
import {tuesdayForms,tuesdayLinks} from './tuesday.mjs';
import {reviewAi,returnDuringAi,backgroundSongAudit,suiteCohesionAudit} from './cohesion.mjs';
import {pageWidths} from './page-widths.mjs';
import { keepsSize, openers } from './window-size.mjs';
import { readingLooksJourneys } from './reading-looks-journeys.mjs';
import { goFishJourneys } from './go-fish-journeys.mjs';
import { gridJourneys } from './grid-journeys.mjs';
// Smoke tests: the journeys teachers and learners take most, run in a real browser against the
// app with stand-ins for Firebase (test/vite.config.ts). Run with: npm run smoke
// Each journey fails on a crash in the page, a missing screen, or something that does not stay.
// With --a11y, each main screen is also checked for accessibility problems (axe-core).
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';
import { pointingLive } from './pointing-live.mjs';
import { miniJourneys } from './minigame-play.mjs';
import { classicJourneys } from './minigame-classic-play.mjs';
import { moreJourneys } from './minigames-more-live.mjs';
import { sharedWorkJourneys } from './shared-work-live.mjs';
import { AI_FEATURES } from '../functions/ai/features.js';
import { AI_ACTIONS, ALL_MODELS } from '../functions/ai/models.js';

const require = createRequire(import.meta.url);
// A document menu command, through its sub-menus: menuPick(d, 'View', 'Page layout', 'Pages').
async function menuPick(d, top, ...path) {
  // On a phone the menus are behind one button, a level at a time in a sheet.
  await d.locator('.document-menu-one').or(d.getByRole('menuitem', { name: top, exact: true })).first().waitFor(); await d.waitForTimeout(150);
  if (await d.locator('.document-menu-one').isVisible()) {
    await d.locator('.document-menu-one').click();
    for (const name of [top, ...path]) { const sheet = d.locator('.ctx-sheet'); await sheet.getByRole('menuitem', { name, exact: true }).or(sheet.getByRole('menuitemradio', { name, exact: true })).or(sheet.getByRole('menuitemcheckbox', { name, exact: true })).click(); }
    return;
  }
  await d.getByRole('menuitem', { name: top, exact: true }).click();
  for (const [i, name] of path.entries()) {
    const menu = d.locator('.document-menu-popup').last();
    if (i < path.length - 1) { await menu.getByRole('menuitem', { name, exact: true }).click(); await d.locator('.document-submenu').nth(i).waitFor(); }
    else await menu.getByRole('menuitem', { name, exact: true }).or(menu.getByRole('menuitemradio', { name, exact: true })).or(menu.getByRole('menuitemcheckbox', { name, exact: true })).click();
  }
}
const BASE = process.env.SMOKE_BASE_URL || `http://localhost:${process.env.SMOKE_PORT || '5184'}`;
const LIVE_PUBLIC = BASE === 'https://eltsuite.com';
const A11Y = process.argv.includes('--a11y');
const ONLY = process.argv.find((a) => a.startsWith('--only='))?.slice(7);
// SMOKE_LANE=2/3 runs every third journey, starting with the second, so the whole suite can run side by side.
const LANE = /^(\d+)\/(\d+)$/.exec(process.env.SMOKE_LANE ?? '')?.slice(1).map(Number);
if(process.env.SMOKE_BASE_URL && (!LIVE_PUBLIC || ONLY !== 'Public homepage')) throw Error('Live checks only support the isolated public homepage journey on eltsuite.com.');
const OWNER = 'ardanurioglu@gmail.com';

// ------------------------------------------------------------------ the app
async function up() {
  const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', new URL(BASE).port], { stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  let log = '';
  vite.stdout.on('data', (d) => (log += d));
  vite.stderr.on('data', (d) => (log += d));
  for (let i = 0; i < 60; i++) {
    if (await fetch(BASE).then((r) => r.ok, () => false)) {
      // Finish the editor dependency prebundle before any browser context loads a
      // second ProseMirror copy. The first transform can otherwise trigger a
      // Vite reload halfway through a later document-export journey.
      const editorModule = await fetch(BASE + '/test/document-tools-check.ts').then((r) => r.ok ? r.text() : '', () => '');
      if (editorModule.includes('@tiptap_core.js')) return vite;
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('The test server did not start:\n' + log);
}

// ------------------------------------------------------------------ helpers
const NOISE = [/Future Flag/, /Failed to load resource/, /ERR_TUNNEL|ERR_NAME|ERR_INTERNET|net::/, /Download the React DevTools/];
let activeSession;
// How a lesson is taught, in its File menu.
async function openLessonTypes(p) {
  await p.getByRole('menubar', { name: 'Lesson menus' }).getByRole('menuitem', { name: 'File', exact: true }).click();
  await p.getByRole('menu', { name: 'File', exact: true }).getByRole('menuitem', { name: 'Lesson type', exact: true }).click();
  await p.getByRole('menu', { name: 'Lesson type', exact: true }).waitFor();
}
async function chooseLessonType(p, name) {
  await openLessonTypes(p);
  await p.getByRole('menu', { name: 'Lesson type', exact: true }).locator('[role^="menuitem"]').filter({ hasText: new RegExp('^\\s*' + name) }).click();
}
async function lessonTypeNow(p) {
  await openLessonTypes(p);
  const now = (await p.getByRole('menu', { name: 'Lesson type', exact: true }).locator('[aria-checked="true"]').innerText()).trim();
  await p.keyboard.press('Escape'); await p.keyboard.press('Escape');
  return now;
}
async function session(browser, { as = 'teacher', owner = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1300, height: 900 } });
  const errors = [];
  const watch = (pg) => {
    pg.on('pageerror', (e) => errors.push('Crash: ' + e.message));
    pg.on('console', (m) => m.type() === 'error' && !NOISE.some((n) => n.test(m.text())) && errors.push('Error: ' + m.text().slice(0, 500)));
  };
  ctx.on('page', watch);
  const p = await ctx.newPage();
  await p.goto(`${BASE}/dev.html?seed&as=teacher`);
  await p.waitForFunction(() => !!window.__mockReady, null, { timeout: 30000 });
  await p.waitForFunction(()=>{if (!window.__mockDone) return false;return true;},null,{timeout:180000});
  // The seeded app can keep background listeners open; readiness is the mock seed below.
  await p.waitForLoadState('domcontentloaded');
  await p.waitForFunction(() => !!localStorage.getItem('mockdemo'), null, { timeout: 30000 });
  if (owner) await p.evaluate((e) => { const a = JSON.parse(localStorage.getItem('mockauth')); a.teacher1.email = e; localStorage.setItem('mockauth', JSON.stringify(a)); }, OWNER);
  if (as !== 'teacher') {
    await p.goto(`${BASE}/dev.html?as=${as}`);
    // The switch is asynchronous. Tests that seed answers immediately need the
    // learner's uid, otherwise they may save those answers under the teacher.
    await p.waitForFunction(() => {
      if (!window.__mockDone) return false;
      return !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid'));
    }, null, { timeout: 30000 });
  }
  const demo = await p.evaluate(() => JSON.parse(localStorage.getItem('mockdemo')));
  activeSession={ctx,p,errors,demo};return activeSession;
}
// A refusal the test asked for is logged; nothing else may be.
const refusedOnly = (s, asked) => { const other = s.errors.filter((e) => !asked.test(e)); if (other.length) throw Error(other.join('; ')); s.errors.length = 0; };
const see = async (p, sel, what, timeout = 15000) => {
  try {
    await p.locator(sel).first().waitFor({ state: 'visible', timeout });
  } catch {
    throw new Error(`Not shown: ${what} (${sel})`);
  }
};
const count = (p, sel) => p.locator(sel).count();
// What just opened in the first tab, in a tab of its own: many journeys need the file and the page it came from.
async function toItsOwnTab(s, at) {
  await s.p.waitForURL(at);
  const [tab] = await Promise.all([s.ctx.waitForEvent('page'), s.p.evaluate(() => void window.open(location.href, '_blank'))]);
  await tab.waitForLoadState(); await s.p.goBack();
  return tab;
}
const pasteInto = (field, text, html = '') => field.evaluate((el, [t, h]) => { const data = new DataTransfer(); data.setData('text/plain', t); if (h) data.setData('text/html', h); el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })); }, [text, html]);
async function newFile(s, label, paged=true) {
  await s.p.goto(`${BASE}/archive`);
  await see(s.p, 'text=+ New', 'the New button in Files');
  await s.p.click('text=+ New');
  // A new file opens in this tab. The journey goes on with it in a tab of its own, keeping the first where it was.
  await s.p.click(`[role=menuitem]:has-text("${label}")`);
  const tab = await toItsOwnTab(s, /\/(doc|studio)\//);
  if(label==='Collab document'&&paged){await menuPick(tab,'View','Page layout','Pages');}
  return tab;
}
// The "/" menu: wait until it lists what was typed, as a slow machine takes longer.
// An element's settings are a tab of the right-hand pane. Where the pane is closed (or the task has none and the
// element leaves no room beside it), the small bar offers “Settings”: this presses it, as a teacher would.
async function elementSettings(p) {
  const win = p.locator('.el-win');
  const button = p.locator('.el-quick').getByRole('button', { name: 'Settings', exact: true });
  for (let i = 0; i < 40; i++) {
    if (await win.count() && await win.first().isVisible()) return;
    if (await button.count()) { await button.click(); await win.first().waitFor(); return; }
    await p.waitForTimeout(250);
  }
  throw Error('An element is chosen, but neither its settings nor a “Settings” button show.');
}
async function slash(p, words) {
  await p.keyboard.type('/' + words, { delay: 30 });
  await p.locator('.slash-float').first().waitFor({ state: 'visible', timeout: 8000 }).catch(() => {});
  await p.waitForTimeout(600);
  await p.keyboard.press('Enter');
  await p.waitForTimeout(800);
}
// Tasks for the task pane journeys: a gap task, plain text, a board game, bingo, a task in versions A and B,
// and the class in pairs and in threes.
async function seedPaneTasks(p, demo) {
  await p.evaluate(({ classId, itemId }) => {
    const fs = JSON.parse(localStorage.getItem('mockfs')), root = `classes/${classId}/items/${itemId}/tasks/`;
    for (const k of Object.keys(fs)) if (k.startsWith(root)) delete fs[k];
    const ids = Object.keys(fs).filter((k) => k.startsWith(`classes/${classId}/learners/`)).map((k) => k.split('/').pop());
    const cut = (n, word) => Array.from({ length: Math.ceil(ids.length / n) }, (_, i) => ({ id: word[0].toLowerCase() + i, name: `${word} ${i + 1}`, members: ids.slice(i * n, i * n + n) }));
    fs[`classes/${classId}/groupSets/pairs`] = { name: 'Pairs', groups: cut(2, 'Pair'), createdAt: 1 };
    fs[`classes/${classId}/groupSets/threes`] = { name: 'Groups of three', groups: cut(3, 'Group'), createdAt: 2 };
    const para = (text) => ({ type: 'paragraph', content: [{ type: 'text', text }] });
    const gap = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'She ' }, { type: 'gap', attrs: { id: 'g1', answers: [] } }, { type: 'text', text: ' to Rome.' }] }] };
    const game = (id, kind, n) => ({ type: 'doc', content: [{ type: 'communicativeActivity', attrs: { id, kind, instruction: 'Take turns.', settings: {} }, content: Array.from({ length: n }, (_, i) => ({ type: 'pickCard', attrs: { activityItemId: id + i, title: 'Have you ever been to place ' + (i + 1) + '?' }, content: [{ type: 'paragraph' }] })) }] });
    const task = (id, order, title, content, more = {}) => { fs[root + id] = { kind: 'task', title, instructions: '', content, order, hidden: false, locked: false, ...more }; };
    task('pane-gap', 0, 'Fill the gap', gap); fs[root + 'pane-gap/private/key'] = { g1: { kind: 'gap', answers: ['has been'] } };
    task('pane-text', 1, 'Read this', { type: 'doc', content: [para('Only words here.')] });
    task('pane-board', 2, 'Board game', game('bg', 'board', 12));
    task('pane-bingo', 3, 'Bingo', game('bi', 'bingo', 18));
    task('pane-ab', 4, 'Find the differences', { type: 'doc', content: [para('There is a cat.')] }, { variants: ['pane-ab-b'] });
    task('pane-ab-b', 4.5, 'Find the differences', { type: 'doc', content: [para('There is a dog.')] }, { family: 'pane-ab', variant: 'Version B' });
    localStorage.setItem('mockfs', JSON.stringify(fs));
  }, demo);
}
// A task of a chart and a map (or a blank map), opened in the lesson editor.
async function seedFigureTask(s, blank = false) {
  const { classId, itemId } = s.demo;
  await s.p.evaluate(async ({ classId, itemId, blank }) => {
    const { blankMap, CHART_PRESETS, MAP_PRESETS } = await import('/src/figures/figureTemplates.ts');
    const fs = JSON.parse(localStorage.getItem('mockfs')), root = `classes/${classId}/items/${itemId}/tasks/`;
    for (const k of Object.keys(fs)) if (k.startsWith(root)) delete fs[k];
    const figure = (type, id, figure) => ({ type, attrs: { id, figure, caption: '' } });
    const content = blank ? [figure('map', 'm1', blankMap())] : [figure('chart', 'c1', CHART_PRESETS.find((p) => p.id === 'grouped-bars').figure), figure('map', 'm1', MAP_PRESETS.find((p) => p.id === 'recreation').figure)];
    fs[root + 'figures'] = { kind: 'task', title: 'Describe the figures', instructions: '', order: 0, hidden: false, locked: false, content: { type: 'doc', content: [...content, { type: 'paragraph' }] } };
    localStorage.setItem('mockfs', JSON.stringify(fs));
  }, { classId, itemId, blank });
}
async function openFigure(s, kind) {
  const p = s.p, node = p.getByRole('button', { name: `Edit this ${kind}` });
  if (!await node.count()) {
    await p.getByRole('button', { name: /Describe the figures/ }).first().click({ position: { x: 14, y: 14 } });
    await p.locator('.lesson-task-surface__preview').or(node).first().waitFor();
    if (!await node.count()) await p.locator('.lesson-task-surface__preview').click();
  }
  const dialog = p.getByRole('dialog', { name: 'Edit ' + kind });
  await node.first().click();
  await dialog.waitFor({ timeout: 3000 }).catch(() => p.locator('.el-bar').getByRole('button', { name: `Edit the ${kind}`, exact: true }).click());
  await dialog.waitFor();
  return dialog;
}
const savedFigures = (s) => s.p.evaluate(({ classId, itemId }) => (JSON.parse(localStorage.getItem('mockfs'))[`classes/${classId}/items/${itemId}/tasks/figures`].content.content).filter((n) => n.attrs?.figure).map((n) => n.attrs.figure), s.demo);

async function openRecordingComposer(page, name) {
  // An empty recording offers both on its start screen; after that they are in the Add menu.
  const start = page.getByRole('button', { name: name === 'Make song' ? 'Make a song' : name, exact: true }), add = page.getByRole('menuitem', { name: 'Add', exact: true });
  await start.or(add).first().waitFor();
  if (await start.count()) return start.click();
  await add.click();
  await page.getByRole('menuitem', { name: name === 'Make song' ? 'Song…' : 'Speech…', exact: true }).click();
}
async function axe(p, name, out) {
  if (!A11Y) return;
  await p.addScriptTag({ content: readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8') });
  const r = await p.evaluate(async () => {
    // Measure the page as people see it, not halfway through a dialog fading in or a toast fading out
    // (a toast stays two and a half seconds).
    const finite = document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity);
    await Promise.race([Promise.allSettled(finite.map((a) => a.finished)), new Promise((r) => setTimeout(r, 3000))]);
    const res = await window.axe.run(document, { resultTypes: ['violations'], runOnly: ['wcag2a', 'wcag2aa'] });
    return res.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, n: v.nodes.length, where: v.nodes.slice(0, 3).map((x) => x.target.join(' ')), details: v.nodes.slice(0, 3).map((x) => x.failureSummary) }));
  });
  out.push(...r.map((v) => ({ page: name, ...v })));
}

async function openAssistant(p, section = 'help') {
  // Help is one press: a pane with Ask, Topics and Feature tips.
  const pane = p.getByRole('dialog', { name: 'Help', exact: true });
  if (!await pane.count()) await p.getByRole('button', { name: 'Help', exact: true }).click();
  await pane.getByRole('navigation', { name: 'Help views' }).getByRole('button', { name: section === 'help' ? 'Ask' : 'Feature tips', exact: true }).click();
}

// ------------------------------------------------------------------ the journeys
const A11Y_FOUND = [];
const J = {
  ...readingLooksJourneys((...a) => session(...a), BASE, slash),
  'Wishes: deleting a Hub resource preserves its editions and other number claims': async b => {
    const s = await session(b, {owner:true}); await deleteHubResource(s.p); return s;
  },
  'Wishes: live answers keep the teacher’s place across docking': async b => {
    const s = await session(b); await liveAnswerMemory(s, BASE); return s;
  },
  'The lesson editor numbers questions as learners see them, and the element bar keeps the next line clear': async b => {
    const s = await session(b);
    const { classId, itemId } = s.demo;
    const edit = async () => { if (await s.p.locator('.lesson-task-surface:not(.is-editing)').count()) await s.p.getByRole('button', { name: 'Edit task', exact: true }).click(); await s.p.locator('.lesson-task-surface.is-editing .lesson-task-surface__editor .ProseMirror').first().waitFor(); };
    // The numbers the editor shows, in reading order: in the text, at the start of a sentence, and in questions drawn as learners see them.
    const editorNumbers = () => s.p.evaluate(() => {
      const out = [];
      for (const el of document.querySelectorAll('.lesson-task-surface__editor .ProseMirror *')) {
        if (el.matches('.ar-screen .q-num')) { if (el.offsetParent && el.textContent.trim()) out.push(el.textContent.trim()); }
        else if (el.matches('.gap-node, .choice-node, .drop-node, .mcq-node, p[data-qn-lead]')) {
          const b = getComputedStyle(el, '::before');
          const label = el.matches('p') ? el.getAttribute('data-qn-lead') : b.content.replace(/"/g, '');
          if (b.display !== 'none' && b.content !== 'none' && label) out.push(label);
        }
      }
      return out;
    });
    const tasks = ['Notice the rule', 'Practice', 'Complete the email'];
    const editor = {};
    for (const style of ['adult', 'young', 'exam']) {
      await s.p.evaluate(({ c, style }) => { const fs = JSON.parse(localStorage.getItem('mockfs')); fs[`classes/${c}`].lessonStyle = style; localStorage.setItem('mockfs', JSON.stringify(fs)); }, { c: classId, style });
      await s.p.goto(`${BASE}/class/${classId}/lesson/${itemId}`);
      for (const title of tasks) {
        await s.p.locator('.task-row').filter({ hasText: title }).first().click();
        await edit();
        await s.p.locator('.lesson-task-surface__editor .ProseMirror :is(.gap-node, .choice-node, .ar-rest)').first().waitFor();
        await s.p.waitForTimeout(400);
        const got = await editorNumbers();
        const want = got.map((_, i) => String(i + 1));
        if (got.length < 3 || got.join() !== want.join()) throw Error(`In the ${style} style the editor should number “${title}” 1, 2, 3…, got ${JSON.stringify(got)}.`);
        editor[title] = got;
      }
    }
    const tasksAt = await s.p.evaluate(({ c, i }) => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).filter(([k]) => k.startsWith(`classes/${c}/items/${i}/tasks/`) && k.split('/').length === 6).map(([k, v]) => [v.title, k.split('/')[5]]), { c: classId, i: itemId });

    // The element bar, with the element's top scrolled above the task's top edge: pinned there, never over the line after or the heading.
    await s.p.evaluate(({ c, i }) => {
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      const line = (t) => ({ type: 'paragraph', content: [{ type: 'text', text: t }] });
      const filler = (n) => Array.from({ length: n }, (_, k) => line(`Line ${k + 1} of the reading text for this task.`));
      fs[`classes/${c}/items/${i}/tasks/barcheck`] = { kind: 'task', title: 'Element bar check', instructions: 'Read and complete.', order: -1, hidden: false, locked: false, content: { type: 'doc', content: [...filler(12),
        { type: 'paragraph', content: [{ type: 'text', text: 'She ' }, { type: 'gap', attrs: { id: 'bc1', answers: [] } }, { type: 'text', text: ' to Rome.' }] }, line('The line after the gap.'), ...filler(3),
        { type: 'match', attrs: { id: 'bc2', pairs: [{ left: 'ever', right: 'at any time' }, { left: 'never', right: 'not at any time' }, { left: 'already', right: 'sooner than expected' }, { left: 'yet', right: 'until now' }] } },
        line('The line after the matching.'), ...filler(14)] } };
      localStorage.setItem('mockfs', JSON.stringify(fs));
    }, { c: classId, i: itemId });
    await s.p.goto(`${BASE}/class/${classId}/lesson/${itemId}`);
    await s.p.locator('.task-row').filter({ hasText: 'Element bar check' }).first().click();
    await edit();
    for (const [sel, after] of [['.gap-node', 'The line after the gap.'], [':scope > .node-match', 'The line after the matching.']]) {
      const pm = s.p.locator('.lesson-task-surface__editor .ProseMirror').first();
      await pm.getByText(after, { exact: true }).scrollIntoViewIfNeeded();
      await pm.locator(sel).first().click({ position: { x: 10, y: 8 } });
      // What stands by the element now is its small bar (its settings are in the tab beside the page).
      await s.p.locator('.el-quick').first().waitFor();
      for (const hidden of [-20, 0, 8, 20, 40]) {
        const m = await s.p.evaluate(({ sel, after, hidden }) => {
          const pm = document.querySelector('.lesson-task-surface__editor .ProseMirror');
          // The text tools are the lesson's row above the task: the top edge is the task's scrolling box.
          const el = pm.querySelector(sel), bar = document.querySelector('.el-quick'), tb = document.querySelector('.lesson-tools-row .toolbar').getBoundingClientRect();
          const scroller = el.closest('.frame-body'), edge = scroller.getBoundingClientRect().top;
          scroller.scrollTop += el.getBoundingClientRect().top - (edge - hidden);
          return new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => {
            // The words of the line after (a paragraph is as wide as the page; its words are what is read).
            const words = document.createRange(); words.selectNodeContents([...pm.querySelectorAll('p')].find((p) => p.textContent === after)); const next = words.getBoundingClientRect();
            const r = bar.getBoundingClientRect(), e = el.getBoundingClientRect();
            const meets = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
            done({ shown: getComputedStyle(bar).visibility !== 'hidden', overNext: meets(r, next), overEl: meets(r, e), overBar: meets(r, tb), inBox: r.top >= edge - 1, topHidden: e.top < edge });
          })));
        }, { sel, after, hidden });
        // The small bar stands above a gap, clear of the gap and the line after; a block's goes above it or
        // under it. It never covers the element itself, the task's bar or the heading above.
        if (m.shown && ((sel === '.gap-node' && m.overNext) || m.overEl || m.overBar || !m.inBox)) throw Error(`The small bar (${sel}, top ${hidden} px above the task’s top edge) covers ${m.overNext && sel === '.gap-node' ? 'the line after it' : m.overEl ? 'the element itself' : m.overBar ? 'the task’s bar' : 'the task’s heading above its scrolling box'}.`);
        if (sel !== '.gap-node' && m.topHidden && !m.shown) throw Error(`With the top of the matching above the task’s top edge (${hidden} px), its small bar should still show: ${JSON.stringify(m)}.`);
      }
      await s.p.keyboard.press('Escape');
    }

    // Learners see the same numbers.
    await s.p.goto(`${BASE}/dev.html?as=Mia`);
    await s.p.waitForFunction(() => !!window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')));
    for (const title of tasks) {
      const id = tasksAt.find(([t]) => t === title)?.[1];
      await s.p.goto(`${BASE}/learn/${itemId}?task=${id}`);
      await s.p.locator('.task-body .q-num').first().waitFor();
      const learner = (await s.p.locator('.task-body .q-num:visible').allInnerTexts()).map((t) => t.trim()).filter(Boolean);
      if (learner.join() !== editor[title].join()) throw Error(`“${title}”: the editor shows ${JSON.stringify(editor[title])}, learners see ${JSON.stringify(learner)}.`);
    }
    return s;
  },
  'Density: a Dense lesson sits closer on screen than Cozy, in the editor and for learners, with the same numbers': async b => {
    const s = await session(b);
    const { classId, itemId } = s.demo;
    const setDensity = (density) => s.p.evaluate(({ c, i, density }) => { const fs = JSON.parse(localStorage.getItem('mockfs')); fs[`classes/${c}/items/${i}`].density = density; localStorage.setItem('mockfs', JSON.stringify(fs)); }, { c: classId, i: itemId, density });
    // The task's height on screen: from its first block's top to its last block's bottom, and the numbers shown in it.
    const measure = () => s.p.evaluate(() => {
      const main = document.querySelector('main.task-frame');
      const box = main.querySelector('.frame-body .ProseMirror') || main.querySelector('.frame-body .task-body');
      const kids = [...box.children].filter((k) => k.getBoundingClientRect().height);
      return { density: main.dataset.density, height: kids.at(-1).getBoundingClientRect().bottom - kids[0].getBoundingClientRect().top, size: getComputedStyle(box).fontSize, nums: [...box.querySelectorAll('.q-num')].filter((n) => n.offsetParent && n.textContent.trim()).map((n) => n.textContent.trim()) };
    });
    const tasksAt = await s.p.evaluate(({ c, i }) => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).filter(([k]) => k.startsWith(`classes/${c}/items/${i}/tasks/`) && k.split('/').length === 6).map(([k, v]) => [v.title, k.split('/')[5]]), { c: classId, i: itemId });
    const practice = tasksAt.find(([t]) => t === 'Practice')?.[1];
    const editor = {};
    for (const density of ['cozy', 'dense']) {
      await setDensity(density);
      await s.p.goto(`${BASE}/class/${classId}/lesson/${itemId}`);
      await s.p.locator('.task-row').filter({ hasText: 'Practice' }).first().click();
      await s.p.locator('.frame-body .ProseMirror .ar-rest').first().waitFor();
      await s.p.mouse.move(700, 880);
      await s.p.waitForTimeout(600);
      editor[density] = await measure();
      if (editor[density].density !== density) throw Error(`The lesson editor should show a ${density} lesson as ${density} on screen, got ${editor[density].density}.`);
    }
    if (!(editor.dense.height < editor.cozy.height * 0.9)) throw Error(`A Dense lesson should sit closer in the editor: Practice is ${Math.round(editor.dense.height)} px Dense, ${Math.round(editor.cozy.height)} px Cozy.`);
    if (editor.dense.size !== editor.cozy.size || editor.dense.nums.join() !== editor.cozy.nums.join()) throw Error(`Dense should keep the text size and numbers: ${JSON.stringify(editor)}.`);
    // The Paper view draws the page itself: the screen's Density stays off there.
    await s.p.evaluate(() => window.dispatchEvent(new CustomEvent('elt:lesson-view', { detail: 'paper' })));
    await s.p.locator('.density-switch').first().waitFor();
    if (await s.p.locator('.density-switch [aria-checked="true"]').first().innerText() !== 'Dense') throw Error('The Paper view’s Density should show the lesson’s Dense.');
    if (await s.p.locator('main.task-frame[data-density]').count()) throw Error('The Paper view should not carry the screen’s Density.');

    // Learners see the lesson in its Density too.
    await s.p.goto(`${BASE}/dev.html?as=Mia`);
    await s.p.waitForFunction(() => !!window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')));
    const learner = {};
    for (const density of ['cozy', 'dense']) {
      await setDensity(density);
      await s.p.goto(`${BASE}/learn/${itemId}?task=${practice}`);
      await s.p.locator('.task-body .q-num').first().waitFor();
      await s.p.waitForTimeout(400);
      learner[density] = await measure();
      if (learner[density].density !== density) throw Error(`Learners should see a ${density} lesson as ${density}, got ${learner[density].density}.`);
    }
    if (!(learner.dense.height < learner.cozy.height * 0.9)) throw Error(`A Dense lesson should sit closer for learners: Practice is ${Math.round(learner.dense.height)} px Dense, ${Math.round(learner.cozy.height)} px Cozy.`);
    if (learner.dense.size !== learner.cozy.size || learner.dense.nums.join() !== learner.cozy.nums.join()) throw Error(`Dense should keep the text size and numbers for learners: ${JSON.stringify(learner)}.`);
    return s;
  },
  'Right-click keeps the selection, the menu opens 4 px from the pointer, and Young learners bubbles look the same while editing': async b => {
    const s = await session(b);
    const { classId, itemId } = s.demo;
    await s.p.goto(`${BASE}/class/${classId}/lesson/${itemId}`);
    await s.p.locator('.frame-body .ProseMirror').first().waitFor();
    await s.p.getByText('Notice the rule').first().click();
    const para = s.p.locator('.frame-body .ProseMirror > p').filter({ hasText: 'Tokyo' }).first();
    await para.waitFor();
    const at = await para.evaluate(el => { const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const i = n.data.indexOf('Tokyo'); if (i >= 0) { const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + 5); const b = r.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; } } return null; });
    if (!at) throw Error('The demo sentence with “Tokyo” was not found.');
    await s.p.mouse.dblclick(at.x, at.y);
    await s.p.mouse.click(at.x, at.y, { button: 'right' });
    const menu = s.p.locator('.ctx-menu').first();
    await menu.waitFor();
    // Where it rests, once its short opening (a fade with a 4 px slide) has finished.
    await menu.evaluate(e => Promise.all(e.getAnimations().map(a => a.finished)));
    const held = await s.p.locator('.pm-held-sel').allInnerTexts();
    if (held.join('') !== 'Tokyo') throw Error(`The selection should stay marked while the menu is open, got ${JSON.stringify(held)}.`);
    const box = await menu.boundingBox();
    // 4 px from the pointer: right and below, or flipped left or above only when the window ends.
    // If it fits neither way, it stays 8 px inside the window.
    const win = await s.p.evaluate(() => ({ w: innerWidth, h: innerHeight }));
    const near = (start, len, p, room) => Math.abs(start - (p + 4)) <= 1 || Math.abs(start + len - (p - 4)) <= 1 || (p + 4 + len > room - 8 && p - 4 - len < 8 && Math.abs(start - Math.max(8, room - 8 - len)) <= 1);
    if (!near(box.x, box.width, at.x, win.w) || !near(box.y, box.height, at.y, win.h)) throw Error(`The menu should open 4 px from the pointer (${at.x}, ${at.y}), got ${JSON.stringify(box)}.`);
    if (box.y < at.y && at.y + 4 + box.height <= win.h - 8) throw Error('The menu moved up although it fitted below.');
    await s.p.keyboard.press('Escape');
    await menu.waitFor({ state: 'hidden' });
    if (await s.p.locator('.pm-held-sel').count()) throw Error('The held selection mark stayed after the menu closed.');

    // Young learners: the bubbles and dialogue look the same while editing as after clicking out.
    await s.p.evaluate(({ c, item }) => {
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      fs[`classes/${c}`].lessonStyle = 'young';
      fs[`classes/${c}/items/yl`] = { ...fs[`classes/${c}/items/${item}`], title: 'Bubbles', type: 'lesson', order: 93, hidden: false, locked: false, taskCount: 1 };
      fs[`classes/${c}/items/yl/tasks/t1`] = { kind: 'task', title: 'Say hello', instructions: 'Read and say.', order: 0, hidden: false, locked: false, content: { type: 'doc', content: [
        { type: 'textBox', attrs: { style: 'speech', tone: 'grey', label: '', meta: '', side: 'left', symbol: '' }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Hello' }] }] },
        { type: 'dialogue', attrs: { speakers: ['A', 'B'], layout: 'stacked' }, content: [{ type: 'dialogueLine', attrs: { who: 0 }, content: [{ type: 'text', text: 'How are you?' }] }, { type: 'dialogueLine', attrs: { who: 1 }, content: [{ type: 'text', text: 'Fine.' }] }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'The end.' }] }] } };
      localStorage.setItem('mockfs', JSON.stringify(fs));
    }, { c: classId, item: itemId });
    await s.p.goto(`${BASE}/class/${classId}/lesson/yl`);
    await s.p.locator('.frame-body .ProseMirror .dl-text').first().waitFor();
    const size = () => s.p.evaluate(() => [...document.querySelectorAll('.dl-text')].filter(e => e.offsetParent).map(e => getComputedStyle(e).fontSize));
    const editing = await size();
    if (await s.p.locator('.frame-body .tbox-node .box-input:visible').count()) throw Error('Empty speech-bubble fields should only show while you work in the bubble.');
    // Click out: the empty part of the lesson list.
    await s.p.mouse.click(120, 600);
    await s.p.locator('.lesson-task-surface__preview .dl-text').first().waitFor();
    const resting = await size();
    if (!editing.length || editing.join() !== resting.join()) throw Error(`Dialogue lines changed size on click-out: ${editing} while editing, ${resting} after.`);
    return s;
  },
  'Mind maps branch at any depth, choices are typed where they are, and task parts show their answers until you click them': async b => {
    const s = await session(b);
    const { classId, itemId } = s.demo;
    await s.p.evaluate(({ c, item }) => {
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      const P = t => ({ type: 'paragraph', content: [{ type: 'text', text: t }] });
      const cell = t => ({ type: 'diagramCell', attrs: { label: '' }, content: [P(t)] });
      fs[`classes/${c}/items/dg`] = { ...fs[`classes/${c}/items/${item}`], title: 'Maps', type: 'lesson', order: 94, hidden: false, locked: false, taskCount: 1 };
      fs[`classes/${c}/items/dg/tasks/t1`] = { kind: 'task', title: 'Holidays', instructions: 'Add more words.', order: 0, hidden: false, locked: false, content: { type: 'doc', content: [
        { type: 'diagram', attrs: { id: 'm1', kind: 'mind', title: '', labels: [] }, content: [cell('Holidays'), cell('transport'), cell('food')] },
        { type: 'paragraph', content: [{ type: 'text', text: 'After the map.' }] }] } };
      localStorage.setItem('mockfs', JSON.stringify(fs));
    }, { c: classId, item: itemId });
    await s.p.goto(`${BASE}/class/${classId}/lesson/dg`);
    await s.p.locator('.frame-body .dg-cell').first().waitFor();
    const transport = s.p.locator('.dg-cell').filter({ hasText: 'transport' }).first();
    await transport.hover();
    await transport.getByRole('button', { name: 'Add a branch to this box' }).click();
    await s.p.keyboard.type('train');
    await s.p.keyboard.press('Enter');
    await s.p.keyboard.type('bus');
    await s.p.keyboard.press('Tab');
    await s.p.keyboard.type('double-decker');
    await s.p.locator('.dg.is-deep').waitFor();
    const tree = await s.p.locator('.task-editor .ProseMirror').first().evaluate(el => {
      const d = el.editor.getJSON().content.find(n => n.type === 'diagram');
      const cells = d.content.map(c => ({ text: c.content?.[0]?.content?.[0]?.text, id: c.attrs.id, parent: c.attrs.parent }));
      const byText = t => cells.find(c => c.text === t);
      const idOf = t => byText(t)?.id;
      return { under: t => 0, train: byText('train')?.parent === idOf('transport'), bus: byText('bus')?.parent === idOf('transport'), dd: byText('double-decker')?.parent === idOf('bus'), order: cells.map(c => c.text) };
    });
    if (!tree.train || !tree.bus || !tree.dd) throw Error(`+ , Enter and Tab should add a branch, a sibling and a child: ${JSON.stringify(tree)}.`);
    const busBox = await s.p.locator('.dg-cell').filter({ hasText: /^bus/ }).first().boundingBox();
    const ddBox = await s.p.locator('.dg-cell').filter({ hasText: 'double-decker' }).first().boundingBox();
    if (!(ddBox.x > busBox.x + busBox.width)) throw Error('A third-level box should sit a column further out than its parent.');

    // Choices: the options are typed where they are, and the panel only holds settings.
    await s.p.goto(`${BASE}/class/${classId}/lesson/${itemId}`);
    await s.p.locator('.frame-body .ProseMirror').first().waitFor();
    await s.p.getByText('Practice', { exact: true }).first().click();
    const option = s.p.getByText('I am going to Paris.').first();
    await option.waitFor();
    const ob = await option.boundingBox();
    await s.p.mouse.click(ob.x + ob.width - 2, ob.y + ob.height / 2);
    const chip = s.p.locator('.choice-chip.is-editing').first();
    await chip.waitFor();
    // Each option is a card-editor field (words with their marks): the caret is in the one clicked.
    await s.p.waitForFunction(() => !!document.activeElement?.closest('.c-opt-in'));
    await s.p.keyboard.type(' soon');
    const values = await chip.locator('.c-opt-in').evaluateAll(es => es.map(e => ((e.querySelector('[role=textbox]') ?? e).textContent ?? '').replace(/\s+/g, ' ').trim()));
    if (values[2] !== 'I am going to Paris. soon' || values[0].endsWith('soon')) throw Error(`Typing should go into the option that was clicked: ${JSON.stringify(values)}.`);
    if (await s.p.locator('.choice-pop [aria-label^="Option"], .el-panel [aria-label^="Option"]').count()) throw Error('The choice panel should hold settings only, not the options.');
    await s.p.keyboard.press('Escape');

    // Matching shows as the learner sees it, with the answers, also when it is clicked.
    // The question and its options are one paragraph: click its first words, not its middle.
    await s.p.getByText('Which sentence talks about an experience?').click({ position: { x: 8, y: 8 } });
    if (await s.p.locator('.choice-pop').count()) throw Error('Clicking out of the choices should close their settings.');
    const resting = s.p.locator('.ar-lesson').first();
    await resting.waitFor();
    if (!await resting.locator('.ar-screen').count()) throw Error('A task part you are not working in should show as the learner sees it.');
    const never = resting.getByText('never', { exact: true }).first();
    const nb = await never.boundingBox();
    await s.p.mouse.click(nb.x + nb.width / 2, nb.y + nb.height / 2);
    // A click only chooses it: it keeps the look learners see, and its form is in its settings, each side a
    // card-editor field (words with their marks). What is typed there shows on the look straight away.
    await elementSettings(s.p);
    const side = s.p.locator('.el-win .el-form .cf.match-in .instr-editor').filter({ hasText: /^never$/ }).first();
    await side.waitFor();
    if (!await resting.locator('.ar-screen').count() || await resting.locator('.cf.match-in').count()) throw Error('A chosen task part should keep the look learners see, with its form in its settings.');
    await side.click();
    await s.p.keyboard.press('End');
    await s.p.keyboard.type(' ever');
    await resting.getByText('never ever', { exact: true }).first().waitFor();
    return s;
  },
  'One top bar: 36 px controls in one order, text size in your menu, the lesson file bar on one line': async b => {
    const s = await session(b);
    await s.p.setViewportSize({ width: 1440, height: 900 });
    const bar = async where => s.p.evaluate(where => {
      const top = document.querySelector('.suite-topbar');
      const shown = [...top.querySelectorAll('button, summary, .sp-launch')].filter(e => e.getBoundingClientRect().width > 0 && !e.closest('.menu, [role="menu"], .lesson-support-actions, [role="radiogroup"]'));
      // A lesson's or document's menus have their own row under the title row, 24 px triggers, so they sit right under the name (as in Docs).
      const size = e => e.closest('.suite-menu-row') ? 24 : 36;
      const off = shown.filter(e => Math.round(e.getBoundingClientRect().height) !== size(e)).map(e => `${(e.getAttribute('aria-label') || e.textContent).trim().slice(0, 24)} ${Math.round(e.getBoundingClientRect().height)}`);
      const right = [...top.querySelector('.right').children].filter(e => e.getBoundingClientRect().width > 0).map(e => e.className.split(' ')[0]);
      const spill = [...top.querySelectorAll('*')].some(e => e.getBoundingClientRect().width && e.getBoundingClientRect().right > innerWidth + 1);
      const pill = top.querySelector('.bar-search .sp-pill')?.getBoundingClientRect();
      const tint = getComputedStyle(top).backgroundColor;
      return { where, off, right, h: Math.round(top.getBoundingClientRect().height), menuRow: !!top.querySelector('.suite-menu-row'), spill, pill: pill && { w: Math.round(pill.width), h: Math.round(pill.height), mid: Math.round(pill.left + pill.width / 2 - (top.getBoundingClientRect().left + top.getBoundingClientRect().width / 2)) }, tint };
    }, where);
    // apps: false for a start page in the newer shell (My Files' Home, SOW-029 14), which has no apps grid.
    const check = (r, oneLine = true, file = false, apps = true) => {
      if (r.off.length) throw Error(`${r.where}: every control in the top bar should be 36 px (the menus in their own row 24 px): ${r.off.join(', ')}`);
      // An app's start page: Search in the middle (560 px), then Messages, Help, the apps grid and you. Inside a file
      // or lesson, the same without Search (Ctrl+K still searches).
      if (r.right.join(' ') !== (!apps ? 'pml help-menu account-anchor' : 'pml help-menu apps-grid-anchor account-anchor')) throw Error(`${r.where}: the right of the bar should be Messages, Help, ${!apps ? '' : 'the apps grid, '}you: ${r.right.join(' ')}`);
      if (!file && (!r.pill || r.pill.w !== 560 || r.pill.h !== 36 || Math.abs(r.pill.mid) > 1)) throw Error(`${r.where}: Search should be a 560 px pill in the middle of the bar: ${JSON.stringify(r.pill)}`);
      if (file && r.pill) throw Error(`${r.where}: a file has no Search pill.`);
      // Every app's bar is a light tint of its colour, never plain white or the page.
      if (/^rgba?\(255, 255, 255|^rgba\(0, 0, 0, 0\)/.test(r.tint)) throw Error(`${r.where}: the bar should be tinted in the app's colour: ${r.tint}`);
      // One line of controls; a file's name and its menus share a 60 px bar.
      if (oneLine && r.h > (r.menuRow ? 60 : 64)) throw Error(`${r.where}: the top bar should be ${r.menuRow ? '60 px with its menus' : 'one line, 64 px'} (${r.h}).`);
      if (r.spill) throw Error(`${r.where}: something in the top bar runs off the screen.`);
    };
    await s.p.goto(`${BASE}/`); await s.p.locator('.suite-topbar .avatar').waitFor(); check(await bar('Home'));
    for (const [path, name] of [['/classes', 'Classes'], ['/my-files', 'My Files'], ['/collab', 'Collab']]) {
      await s.p.goto(BASE + path); await s.p.locator('.suite-topbar .sp-pill').waitFor(); check(await bar(name), true, false);
      if (await s.p.locator('.sp-pill').innerText().then((t) => !t.includes('Search ELT Suite'))) throw Error(`${name}: the pill should say “Search ELT Suite”.`);
    }
    // The apps grid: this app's tile full, the others lighter; it opens the same apps as your menu.
    const tiles = await s.p.locator('.apps-grid > i').evaluateAll(els => els.map(e => getComputedStyle(e).opacity));
    if (tiles.length !== 9 || tiles.filter(o => o === '1').length !== 1 || tiles.filter(o => o === '0.55').length !== 8) throw Error('The apps grid should be nine tiles, this app full and the others at 55%: ' + tiles.join(' '));
    await s.p.getByRole('button', { name: 'All apps', exact: true }).click();
    await s.p.getByRole('menu', { name: 'All apps' }).getByRole('menuitem', { name: 'Calendar', exact: true }).waitFor();
    await s.p.keyboard.press('Escape');
    // At 390 px wide the pill becomes a search button, and nothing wraps or runs off the screen.
    await s.p.setViewportSize({ width: 390, height: 844 });
    const phone = await s.p.evaluate(() => { const top = document.querySelector('.suite-topbar'), r = top.getBoundingClientRect(), pill = top.querySelector('.sp-pill').getBoundingClientRect(); const shown = [...top.querySelectorAll('.suite-mark, .sp-pill, .right > *')].filter(e => e.getBoundingClientRect().width > 0).map(e => e.getBoundingClientRect()); return { h: Math.round(r.height), pill: [Math.round(pill.width), Math.round(pill.height)], spill: shown.some(b => b.right > innerWidth + 1 || b.bottom > r.bottom + 1), overlap: shown.some((a, i) => shown.some((b, j) => j > i && a.left < b.right - 1 && b.left < a.right - 1)) }; });
    if (phone.h > 64 || phone.pill.join() !== '36,36' || phone.spill || phone.overlap) throw Error('At 390 px the bar should hold one line with a round search button: ' + JSON.stringify(phone));
    await s.p.setViewportSize({ width: 1440, height: 900 });
    await s.p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`); await s.p.locator('.frame-body').first().waitFor();
    const lesson = await bar('Classes lesson'); check(lesson, true, true);
    if (await s.p.locator('.suite-topbar .ts-ctl').count()) throw Error('Text size should be in your menu, not a button in the bar.');
    // Everything saves on its own, so the bar never says so. The menus sit right under the name.
    if (/Sav(ed|ing)/.test(await s.p.locator('.suite-topbar').innerText())) throw Error('The bar should not say Saved or Saving.');
    const near = await s.p.evaluate(() => document.querySelector('.document-menu-trigger').getBoundingClientRect().top - document.querySelector('.suite-line').getBoundingClientRect().bottom);
    if (near < -3 || near > 0) throw Error(`The menus should sit right under the lesson’s name (${near} px).`);
    // Text size and reading, from your menu.
    await s.p.locator('.suite-topbar .avatar').click();
    await s.p.getByRole('menuitem', { name: 'Text size and reading' }).click();
    await s.p.getByRole('radio', { name: 'Large', exact: true }).click();
    await s.p.waitForFunction(() => document.querySelector('[role="radio"][aria-label="Large"]')?.getAttribute('aria-checked') === 'true');
    await s.p.keyboard.press('Escape');
    // F.09: a lesson file's bar fits on one line at 1440 and at 1024, labels giving way to icons.
    await s.p.evaluate(async () => {
      const { db } = await import('/src/lib/firebase.ts');
      const { doc, setDoc } = await import('/test/mock/firestore.ts');
      await setDoc(doc(db, 'sharedDocs', 'bar-file'), { owner: 'teacher1', ownerName: 'Teacher', title: 'Talk about last weekend', kind: 'lesson', standaloneLesson: true, docKey: 'bar-key', members: {}, memberIds: [] });
      await setDoc(doc(db, 'sharedDocs', 'bar-file', 'tasks', 'first'), { order: 0, kind: 'task', title: 'First task', instructions: 'Complete it.', content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Hello.' }] }] } });
    });
    for (const width of [1440, 1024]) {
      await s.p.setViewportSize({ width, height: 900 });
      await s.p.goto(`${BASE}/doc/bar-file`);
      // The file's menus sit under its title in the bar (its old ⋯ and Actions are in them).
      await s.p.getByRole('menubar', { name: 'Lesson menus' }).waitFor();
      check(await bar(`Lesson file at ${width}`), true, true);
    }
    return s;
  },
  'Messages sit in the top bar: no strip at the bottom, chats float, minimised chats are faces': async b => {
    const s = await session(b);
    await s.p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);
    await s.p.locator('.frame-body .ProseMirror').first().waitFor();
    if (await s.p.locator('.dock-launch').count()) throw Error('The old Messages tab at the bottom is still there.');
    const room = await s.p.evaluate(() => ({ pad: parseFloat(getComputedStyle(document.body).paddingBottom), page: document.querySelector('.dp, .shell')?.getBoundingClientRect().bottom, h: innerHeight }));
    if (room.pad !== 0 || Math.abs(room.page - room.h) > 1) throw Error(`The page should use the full height: ${JSON.stringify(room)}.`);
    const button = s.p.locator('.suite-topbar').getByRole('button', { name: /^Messages/ });
    await button.click();
    const list = s.p.locator('.dock-pop');
    await list.waitFor();
    const [bb, lb] = [await button.boundingBox(), await list.boundingBox()];
    if (lb.y < bb.y + bb.height || lb.y > bb.y + bb.height + 16) throw Error('The list should open just under the Messages button.');
    // The Companion has gone: the list holds people and groups only.
    if (await list.getByText(/Companion/).count()) throw Error('Teacher’s Companion is still in Messages.');
    await list.getByRole('searchbox', { name: 'Find a person or a group' }).fill('Mia');
    await list.getByRole('option', { name: /Mia Chan/ }).click();
    await list.waitFor({ state: 'hidden' });
    const win = s.p.locator('.dock-bar .dock-win').filter({ hasText: 'Mia Chan' });
    await win.waitFor();
    await win.evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)));
    // The right edge fixed things measure from (the page keeps a scrollbar gutter).
    const edge = await s.p.evaluate(() => { const t = document.createElement('div'); t.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px'; document.body.append(t); const r = t.getBoundingClientRect(); t.remove(); return { x: r.right, y: r.bottom }; });
    const wb = await win.boundingBox();
    if (Math.abs(edge.x - (wb.x + wb.width) - 16) > 1 || Math.abs(edge.y - (wb.y + wb.height) - 16) > 1) throw Error(`An open chat floats 16 px from the bottom right, got ${JSON.stringify(wb)}.`);
    await win.getByRole('button', { name: 'Minimise', exact: true }).click();
    const face = s.p.getByRole('button', { name: 'Open Mia Chan' });
    await face.waitFor();
    const fb = await face.boundingBox();
    if (fb.width !== 44 || Math.abs(edge.x - (fb.x + fb.width) - 16) > 1) throw Error(`A minimised chat is a 44 px face on the right edge, got ${JSON.stringify(fb)}.`);
    await s.p.getByRole('textbox', { name: 'Lesson title' }).click();
    await s.p.keyboard.press('End');
    await s.p.keyboard.type(' ');
    await s.p.locator('.dock-faces.quiet').waitFor();
    await s.p.mouse.move(1290, 860);
    await s.p.locator('.dock-faces:not(.quiet)').waitFor();
    await s.p.keyboard.press('Backspace');
    // A dialog opening folds open chats into faces, so nothing covers its buttons.
    await face.click();
    await win.waitFor();
    await s.p.evaluate(async () => { const { ask } = await import('/src/lib/ask.tsx'); void ask('Delete this test? You can’t undo this.', { ok: 'Delete test' }); });
    await win.waitFor({ state: 'hidden' });
    await face.waitFor();
    await s.p.getByRole('button', { name: 'Cancel' }).click();
    // Teaching live keeps the Messages button in the bar, and hides open chats and faces.
    await s.p.evaluate(({ classId, itemId }) => {
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      fs[`classes/${classId}/live/state`] = { teaching: true, itemId };
      localStorage.setItem('mockfs', JSON.stringify(fs));
    }, s.demo);
    await s.p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);
    await s.p.locator('.frame-body').first().waitFor();
    await s.p.waitForTimeout(500);
    await s.p.locator('.suite-topbar .msgs-btn').waitFor({ timeout: 10000 }).catch(() => { throw Error('Teaching live should keep the Messages button in its bar.'); });
    if (await s.p.locator('.dock-faces, .dock-bar .dock-win').count()) throw Error('Open chats and faces should hide while you teach live.');
    await s.p.goto(`${BASE}/rooms`);
    await s.p.waitForLoadState('networkidle');
    // Rooms is part of the Timetable, a place like any other: Messages is in its bar.
    await s.p.waitForURL('**/timetable');
    await s.p.locator('.suite-topbar .msgs-btn').waitFor({ timeout: 10000 }).catch(() => { throw Error('The Timetable should have the Messages button in its bar.'); });
    return s;
  },
  'Confirmations name what goes, end “You can’t undo this.” and the button names the action': async b => {
    const s = await session(b);
    await s.p.goto(`${BASE}/class/${s.demo.classId}`);
    const more = s.p.getByRole('button', { name: 'More for Present perfect: experiences', exact: true });
    await more.waitFor();
    await more.click();
    await s.p.getByRole('menuitem', { name: 'Delete', exact: true }).click();
    const d = s.p.getByRole('dialog').filter({ hasText: 'You can’t undo this.' });
    await d.waitFor();
    if (!/learners’ answers to it go too/.test(await d.innerText())) throw Error('Deleting a lesson must say its answers go too.');
    if (!await d.getByRole('button', { name: 'Delete lesson', exact: true }).count()) throw Error('The button must name the action: Delete lesson.');
    if (await d.getByRole('button', { name: /^(OK|Yes)$/ }).count()) throw Error('No confirmation button says OK or Yes.');
    await d.getByRole('button', { name: 'Cancel', exact: true }).click();
    await d.waitFor({ state: 'hidden' });
    return s;
  },
  'Class editor: the task scrolls, the formatting bar stays put, no line above the task': async b => {
    const s = await session(b);
    await s.p.setViewportSize({ width: 1440, height: 900 });
    await s.p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);
    await s.p.locator('.frame-body .ProseMirror').first().waitFor();
    // The centre column is laid out by the editor shell, not inside the settings tabs (which drew a line above the task).
    if (await s.p.locator('.center-col').evaluate(el => !!el.closest('.lesson-settings'))) throw Error('The task column sits inside the settings tabs.');
    const fits = await s.p.locator('.center-col').evaluate(el => el.getBoundingClientRect().bottom <= innerHeight + 1);
    if (!fits) throw Error('The task column runs past the bottom of the window.');
    // A long task scrolls to its end with the mouse wheel.
    const body = s.p.locator('.frame-body').first();
    await s.p.mouse.move(700, 500);
    for (let i = 0; i < 25; i++) await s.p.mouse.wheel(0, 400);
    await s.p.waitForTimeout(400);
    const [top, max] = await body.evaluate(el => [el.scrollTop, el.scrollHeight - el.clientHeight]);
    if (max > 0 && top < max - 2) throw Error(`The task stopped scrolling at ${top} of ${max}.`);
    // Clicking away keeps the formatting bar (the lesson's row of tools) in the same place, scrolled or not.
    const bar = s.p.locator('.lesson-tools-row .toolbar').first();
    const at = async () => { const b2 = await bar.boundingBox(), f = await body.boundingBox(); return b2 && f ? Math.round(b2.y - f.y) : null; };
    await body.evaluate(el => { el.scrollTop = 0; });
    const editingTop = await at();
    await s.p.mouse.click(110, 800); // an empty part of the task list
    await s.p.locator('.lesson-task-surface:not(.is-editing)').waitFor();
    if (!(await bar.isVisible()) || (await at()) !== editingTop) throw Error('The formatting bar moved or went away after clicking away.');
    await body.evaluate(el => { el.scrollTop = Math.min(300, el.scrollHeight); });
    if (!(await bar.isVisible()) || (await at()) !== editingTop) throw Error('The formatting bar scrolled away after clicking away.');
    // Using the bar goes straight back to editing.
    await bar.locator('button.tool').first().click();
    await s.p.locator('.lesson-task-surface.is-editing').waitFor();
    return s;
  },
  'Class editor: adding a task is in plain sight, tasks have room, panel buttons sit mid-screen': async b => {
    const s = await session(b);
    await s.p.setViewportSize({ width: 1440, height: 900 });
    await s.p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);
    await s.p.locator('.frame-body .ProseMirror').first().waitFor();
    await s.p.mouse.move(900, 500);
    // A labelled button at the end of the task list, visible without hovering.
    const add = s.p.locator('.task-list .task-insert--labelled > summary');
    if (!(await add.isVisible()) || !(await add.innerText()).includes('Add a task')) throw Error('No visible Add a task button at the end of the task list.');
    if ((await add.evaluate(el => getComputedStyle(el).opacity)) !== '1') throw Error('Add a task is hidden until you hover.');
    await add.click();
    await s.p.getByRole('dialog', { name: 'Add a task' }).waitFor();
    await s.p.keyboard.press('Escape');
    // Pointing anywhere on a task shows the + under it.
    const row = s.p.locator('.task-list .task-row').filter({ hasText: 'Talk about it' }).first();
    await row.hover();
    const under = row.locator('xpath=following-sibling::*[1]');
    if (!(await under.evaluate(el => el.classList.contains('task-insert')))) throw Error('No + under the task.');
    await under.locator('summary').evaluate(el => new Promise((done, fail) => { const t0 = Date.now(); const tick = () => getComputedStyle(el).opacity === '1' ? done() : Date.now() - t0 > 2000 ? fail(Error('Pointing at a task does not show the + under it.')) : requestAnimationFrame(tick); tick(); }));
    // Tasks sit close together, as the owner asked, but never touch.
    const gaps = await s.p.locator('.task-list').evaluate(list => { const rows = [...list.querySelectorAll(':scope > .task-row')].map(r => r.getBoundingClientRect()); return rows.slice(1).map((r, i) => Math.round(r.top - rows[i].bottom)); });
    if (!gaps.length || Math.min(...gaps) < 2 || Math.max(...gaps) > 8) throw Error('Tasks in the list touch, or sit too far apart: ' + JSON.stringify(gaps));
    // The buttons that hide the side panels sit in the middle of the editor, on screen, at any window height.
    for (const height of [900, 640]) {
      await s.p.setViewportSize({ width: 1440, height });
      await s.p.waitForTimeout(200);
      const ys = await s.p.locator('.panel-toggle').evaluateAll(els => els.map(el => { const r = el.getBoundingClientRect(); return r.top + r.height / 2; }));
      if (!ys.length || ys.some(y => Math.abs(y - height / 2) > height * 0.08)) throw Error(`Panel buttons are not mid-screen at ${height}px: ${JSON.stringify(ys)}`);
    }
    await s.p.setViewportSize({ width: 1440, height: 900 });
    // A callout keeps its place when you click away from the task.
    const callout = () => s.p.locator('.lesson-task-surface .tbox-body li').first().evaluate(el => Math.round(el.getBoundingClientRect().top));
    const editingY = await callout();
    await s.p.mouse.click(110, 860);
    await s.p.locator('.lesson-task-surface:not(.is-editing)').waitFor();
    const awayY = await callout();
    if (Math.abs(editingY - awayY) > 3) throw Error(`The callout moved ${awayY - editingY}px when clicking away.`);
    return s;
  },
  'Lesson editor: an activity keeps its picture when the cursor moves to the next line': async b => {
    const s = await session(b);
    await s.p.setViewportSize({ width: 1440, height: 900 });
    await s.p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);
    await s.p.locator('.frame-body .ProseMirror').first().waitFor();
    // Let the lesson finish loading before typing, as a teacher would.
    await s.p.waitForFunction(() => !document.body.textContent.includes('One moment'));
    await s.p.waitForTimeout(1500);
    // The editor takes the cursor a moment later: wait for it, so nothing typed goes to the button pressed last.
    const atEnd = async text => { await s.p.evaluate(t => { const e = document.querySelector('.frame-body .ProseMirror').editor; e.chain().insertContentAt(e.state.doc.content.size, t ? { type: 'paragraph', content: [{ type: 'text', text: t }] } : { type: 'paragraph' }).focus('end').run(); }, text); await s.p.waitForFunction(() => document.activeElement === document.querySelector('.frame-body .ProseMirror')); };
    // Cue cards (activity-cue) have one name everywhere: the Add window, the "/" menu and the activity itself.
    for (const kind of ['Board game', 'Bingo', 'Cue cards']) {
      const before = await s.p.locator('.ca-editor-node').count();
      if (await s.p.locator('.lesson-task-surface:not(.is-editing)').count()) await s.p.getByRole('button', { name: 'Edit task', exact: true }).click();
      await s.p.locator('.lesson-task-surface.is-editing').waitFor();
      await atEnd('');
      await s.p.keyboard.type('/' + kind);
      await s.p.locator('#slash-list').getByText(kind, { exact: true }).last().click();
      await s.p.waitForFunction(n => document.querySelectorAll('.ca-editor-node').length > n, before);
      // A new activity starts from a filled example (src/communicative/examples.ts); moving on must not swap its picture for a line of text.
      await atEnd('Next line');
      // A new activity stays open to edit until you click somewhere else.
      await s.p.locator('.frame-body .ProseMirror > p', { hasText: 'Next line' }).last().click();
      const node = s.p.locator('.ca-editor-node').last();
      // Cue cards are shown as the learner's card, at rest and while editing: it stays when the cursor moves on.
      if (kind === 'Cue cards') {
        await node.locator('.ca-typing-look .ca-cue').waitFor();
        if (!(await node.locator('.ca-typing-look .ca-cue-text').innerText()).trim()) throw Error(`${kind}: the card went when the cursor moved on.`);
        if (await node.locator('.ca-rest-missing').count()) throw Error(`${kind}: a new one should start filled, with nothing still to do, as its own look.`);
        continue;
      }
      // A board game starts from a filled example and keeps the learners' board in place (SOW-029 item 12).
      if (kind === 'Board game') {
        await node.locator('.ca-board-typing .ca-rest-stage').waitFor();
        if (!(await node.locator('.ca-rest-stage').isVisible())) throw Error(`${kind}: the picture went when the cursor moved on.`);
        if (await node.locator('.ca-rest-missing').count()) throw Error(`${kind}: a new board should start filled, with nothing still to do.`);
        continue;
      }
      // Bingo is edited on its own look (ActivityTyping): the look is the picture, and it stays too.
      await node.locator('.ca-rest .ca-rest-stage, .ca-typing .ca-rest-stage').waitFor();
      if (!(await node.locator('.ca-rest-stage').isVisible())) throw Error(`${kind}: the picture went when the cursor moved on.`);
      if (await node.locator('.ca-rest-missing').count()) throw Error(`${kind}: a new one should start filled, with nothing still to do.`);
      // Its try-out opens in a window that is all on the screen, and Escape closes it.
      await node.locator('.ca-part').first().click();
      await s.p.keyboard.press('Escape');
      for (const name of ['Try it', 'See it on paper']) {
        await s.p.locator('.el-win').getByRole('button', { name, exact: true }).click();
        const win = s.p.getByRole('dialog', { name: 'Preview: ' + kind });
        await win.waitFor();
        const box = await win.boundingBox(), page = s.p.viewportSize();
        if (box.x < 0 || box.y < 0 || box.x + box.width > page.width || box.y + box.height > page.height) throw Error(`${kind}: “${name}” opens off the screen: ` + JSON.stringify(box));
        await s.p.keyboard.press('Escape');
        await win.waitFor({ state: 'detached' });
      }
    }
    return s;
  },
  'Renaming: one click picks the whole name, Enter keeps it, Escape and an empty name bring the old one back': async b => {
    const s = await session(b);
    await s.p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);
    const name = s.p.getByRole('textbox', { name: 'Lesson title' });
    await name.waitFor({ timeout: 30000 });
    const first = await name.inputValue();
    const picked = () => name.evaluate((el) => el.value.slice(el.selectionStart, el.selectionEnd));
    const place = () => name.evaluate((el) => { const r = el.getBoundingClientRect(); return [r.left, r.top, r.height].map(Math.round).join(); });
    const before = await place();
    await name.click();
    if (await picked() !== first) throw Error(`One click picked “${await picked()}”, not the whole name.`);
    if (await place() !== before) throw Error('The name moves when it is clicked.');
    // The box round it is there and nothing cuts it off.
    const box = await name.evaluate((el) => { const g = getComputedStyle(el); let cut = false; for (let n = el.parentElement; n && !n.matches('.suite-mark'); n = n.parentElement) { const r = n.getBoundingClientRect(), e = el.getBoundingClientRect(); if (getComputedStyle(n).overflowX !== 'visible' && (r.left > e.left - 3 || r.top > e.top - 3 || r.bottom < e.bottom + 3)) cut = true; } return { ring: g.boxShadow, cut }; });
    if (!/3px/.test(box.ring) || box.cut) throw Error('The name has no clear box while it is typed: ' + JSON.stringify(box));
    // A second click puts the cursor in the name.
    await s.p.waitForTimeout(600);
    await name.click();
    if (await picked()) throw Error('A second click should put the cursor in the name.');
    await name.fill('Something else'); await s.p.keyboard.press('Escape');
    if (await name.inputValue() !== first) throw Error('Escape did not bring the old name back.');
    await name.fill('   '); await s.p.keyboard.press('Enter');
    if (await name.inputValue() !== first) throw Error('An empty name did not become the old one again.');
    await name.click(); await s.p.keyboard.type('Travel  plans '); await s.p.keyboard.press('Enter');
    await s.p.waitForFunction(({ c, i }) => JSON.parse(localStorage.getItem('mockfs'))[`classes/${c}/items/${i}`].title === 'Travel plans', { c: s.demo.classId, i: s.demo.itemId }, { timeout: 15000 });
    if (await name.inputValue() !== 'Travel plans') throw Error('The new name does not show.');
    if (await name.evaluate((el) => el === document.activeElement)) throw Error('Enter should leave the name.');
    return s;
  },
  'Blank lesson: task 1 opens ready with ways to start, and learners never see it empty': async b => {
    const s = await session(b);
    await s.p.setViewportSize({ width: 1440, height: 900 });
    const makeLesson = (id, title) => s.p.evaluate(({ c, item, id, title }) => {
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      fs[`classes/${c}/items/${id}`] = { ...fs[`classes/${c}/items/${item}`], title, type: 'lesson', order: 90, hidden: false, locked: false, taskCount: 0 };
      localStorage.setItem('mockfs', JSON.stringify(fs));
    }, { c: s.demo.classId, item: s.demo.itemId, id, title });
    await makeLesson('blank-start-a', 'Blank A');
    await makeLesson('blank-start-b', 'Blank B');
    await s.p.goto(`${BASE}/class/${s.demo.classId}/lesson/blank-start-a`);
    await see(s.p, '.lesson-start', 'the ways to start a blank lesson', 30000);
    if (await s.p.getByText('Add the first task', { exact: true }).count()) throw Error('The old empty lesson screen still shows.');
    if (await s.p.locator('.task-list .task-row').count() !== 1) throw Error('A blank lesson does not open with exactly one task.');
    for (const card of ['Paste a task', 'From another lesson', 'From the Resource Hub']) if (!await s.p.locator('.lesson-start__card').filter({ hasText: card }).count()) throw Error('Missing way to start: ' + card);
    for (const pill of ['Gap', 'Multiple choice', 'Matching', 'Reading text', 'Speaking prompt', 'Find someone who']) if (!await s.p.locator('.lesson-start__pill').filter({ hasText: pill }).count()) throw Error('Missing quick element: ' + pill);
    // The options sit right under the task, in the place it will fill.
    const [editor, start] = await Promise.all([s.p.locator('.frame-body .ProseMirror').first().boundingBox(), s.p.locator('.lesson-start').boundingBox()]);
    if (!editor || !start || start.y > editor.y + editor.height + 48 || start.y + 120 > 900) throw Error('The ways to start are not under the task.');
    // A quick element goes into the task, and the options go.
    await s.p.locator('.lesson-start__pill').filter({ hasText: 'Matching' }).click();
    await s.p.locator('.lesson-start').waitFor({ state: 'detached' });
    await s.p.waitForFunction(() => /"type":"match/.test(localStorage.getItem('mockfs') || '') , null, { timeout: 15000 });
    await s.p.reload();
    await s.p.locator('.frame-body .ProseMirror').first().waitFor();
    await s.p.waitForTimeout(1000);
    if (await s.p.locator('.lesson-start').count()) throw Error('The ways to start came back once the task had something in it.');
    // Opening lesson B makes its empty task 1; learners see none of it.
    await s.p.goto(`${BASE}/class/${s.demo.classId}/lesson/blank-start-b`);
    await see(s.p, '.lesson-start', 'the ways to start lesson B', 30000);
    await s.p.goto(`${BASE}/dev.html?as=Mia`);
    await s.p.waitForFunction(() => !!window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')));
    await s.p.goto(`${BASE}/learn/blank-start-a`);
    await s.p.locator('.task-row').first().waitFor({ timeout: 30000 });
    await s.p.goto(`${BASE}/learn/blank-start-b`);
    await s.p.waitForTimeout(2500);
    if (await s.p.locator('.task-row').count()) throw Error('Learners can see an empty task 1.');
    return s;
  },
  'Blank lesson: a Resource Hub activity drops into an empty lesson in one step': async b => {
    const s = await session(b);
    await s.p.setViewportSize({ width: 1440, height: 900 });
    await s.p.evaluate(({ c, item }) => {
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      fs[`classes/${c}/items/blank-hub`] = { ...fs[`classes/${c}/items/${item}`], title: 'From the Hub', type: 'lesson', order: 91, hidden: false, taskCount: 0 };
      localStorage.setItem('mockfs', JSON.stringify(fs));
    }, { c: s.demo.classId, item: s.demo.itemId });
    // The Hub only holds published activities, so publish some first.
    await s.p.evaluate(async () => (await import('/test/public-hub-seed.ts')).seedPublicHub());
    await s.p.goto(`${BASE}/class/${s.demo.classId}/lesson/blank-hub`);
    await see(s.p, '.lesson-start', 'the ways to start a blank lesson', 30000);
    await s.p.locator('.lesson-start__card').filter({ hasText: 'From the Resource Hub' }).click();
    await see(s.p, '.hub-pick .library-task-row', 'a Resource Hub activity to choose');
    await s.p.locator('.hub-pick .library-task-row').first().click();
    await s.p.getByRole('button', { name: 'Add to this lesson', exact: true }).click();
    await s.p.locator('.hub-pick').waitFor({ state: 'detached', timeout: 30000 });
    await s.p.waitForFunction(() => document.querySelectorAll('.task-list .task-row').length > 2, null, { timeout: 30000 });
    // The activity took the empty task's place.
    await s.p.waitForFunction(c => !localStorage.getItem('mockfs').includes(`"classes/${c}/items/blank-hub/tasks/start"`), s.demo.classId, { timeout: 15000 });
    if (await s.p.locator('.task-list .task-row').filter({ hasText: 'Untitled task' }).count()) throw Error('The empty task 1 stayed after the Hub activity was added.');
    // The same window is in Add a task, for any lesson.
    await s.p.locator('summary[aria-label="Add a task at the end"]').click();
    await s.p.getByRole('tab', { name: 'From the Resource Hub' }).click();
    await see(s.p, '.library-task-row', 'From the Resource Hub in Add a task');
    return s;
  },
  'Lesson files: a blank file starts the same way and its task list matches a class lesson': async b => {
    const s = await session(b);
    await s.p.setViewportSize({ width: 1440, height: 900 });
    await s.p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);
    await s.p.locator('.task-list .task-row').nth(2).waitFor();
    const rows = sel => s.p.evaluate(sel => [...document.querySelectorAll(sel)].filter(r => r.querySelector('.n')).slice(0, 3).map(r => { const b = r.getBoundingClientRect(); const n = r.querySelector('.n')?.getBoundingClientRect(); return { y: b.y, h: b.height, nx: n ? n.x - b.x : 0 }; }), sel);
    const cls = await rows('.task-list > .task-row');
    await s.p.evaluate(() => {
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      const doc = id => ({ owner: 'teacher1', ownerName: 'Arda', title: 'Blank file', kind: 'lesson', standaloneLesson: true, docKey: id, members: {}, memberIds: [], createdAt: Date.now(), updatedAt: Date.now() });
      fs['sharedDocs/blank-file'] = doc('blank-file');
      fs['sharedDocs/list-file'] = { ...doc('list-file'), title: 'Three tasks' };
      ['Warm-up', 'Gap fill', 'Speaking'].forEach((title, i) => { fs[`sharedDocs/list-file/tasks/t${i}`] = { order: i, kind: 'task', title, instructions: 'Do it.', content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Hello' }] }] } }; });
      localStorage.setItem('mockfs', JSON.stringify(fs));
    });
    await s.p.goto(`${BASE}/doc/list-file`);
    // One lesson editor: a lesson file opens the same task list as a class lesson.
    await s.p.locator('.lesson-file-shell .task-list > .task-row').nth(2).waitFor();
    await s.p.waitForTimeout(800);
    const file = await rows('.lesson-file-shell .task-list > .task-row');
    for (let i = 0; i < 3; i++) {
      if (Math.abs(file[i].h - cls[i].h) > 2) throw Error(`Task rows are a different height: file ${file[i].h}, class ${cls[i].h}.`);
      if (Math.abs(file[i].nx - cls[i].nx) > 2) throw Error('Task numbers sit in a different place from a class lesson.');
    }
    if (Math.abs((file[2].y - file[1].y) - (cls[2].y - cls[1].y)) > 2) throw Error(`Tasks are spaced differently: file ${file[2].y - file[1].y}, class ${cls[2].y - cls[1].y}.`);
    await s.p.goto(`${BASE}/doc/blank-file`);
    await see(s.p, '.lesson-start', 'the ways to start a blank lesson file', 30000);
    const title = await s.p.getByRole('textbox', { name: 'Task title' }).boundingBox();
    if (!title || title.width < 60) throw Error('The empty task title cannot be seen.');
    if (!await s.p.locator('.lesson-start__card').filter({ hasText: 'Paste a task' }).count()) throw Error('Paste a task is missing from the ways to start a lesson file.');
    await s.p.locator('.lesson-start__pill').filter({ hasText: /^Gap$/ }).click();
    await s.p.locator('.lesson-file-shell .frame-body .gap-node').first().waitFor();
    return s;
  },
  'Lesson files: Learner A and B versions as in a class, on the same page colour as a class lesson': async b => {
    const s = await session(b);
    await s.p.setViewportSize({ width: 1440, height: 900 });
    await s.p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);
    await s.p.locator('.task-title.input').first().waitFor();
    const page = () => s.p.evaluate(() => [getComputedStyle(document.body).backgroundColor, getComputedStyle(document.querySelector('.lesson-file-shell, .ed-shell, main') ?? document.body).backgroundColor]);
    const classBg = await s.p.evaluate(() => getComputedStyle(document.body).backgroundColor);
    await s.p.evaluate(() => {
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      fs['sharedDocs/ab-file'] = { owner: 'teacher1', ownerName: 'Arda', title: 'Plans', kind: 'lesson', standaloneLesson: true, docKey: 'ab-file', members: {}, memberIds: [], createdAt: Date.now(), updatedAt: Date.now() };
      fs['sharedDocs/ab-file/tasks/t1'] = { order: 0, kind: 'task', title: 'Find the differences', instructions: 'Ask your partner.', content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'There is a cat.' }] }] } };
      localStorage.setItem('mockfs', JSON.stringify(fs));
    });
    await s.p.goto(`${BASE}/doc/ab-file`);
    await s.p.locator('.task-title.input').first().waitFor();
    const [fileBg] = await page();
    if (fileBg !== classBg) throw Error(`A lesson file's page colour (${fileBg}) differs from a class lesson's (${classBg}).`);
    // Teach › Make Version B makes it at once, with nothing to name, in a lesson file too.
    const teachRow = async (name) => { await s.p.getByRole('menubar', { name: 'Lesson menus' }).getByRole('menuitem', { name: 'Teach', exact: true }).click(); await s.p.getByRole('menu', { name: 'Teach', exact: true }).getByRole('menuitem', { name, exact: true }).click(); };
    await teachRow('Make Version B');
    await s.p.waitForFunction(() => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).some(([k, v]) => k.startsWith('sharedDocs/ab-file/tasks/') && k !== 'sharedDocs/ab-file/tasks/t1' && v.family === 't1' && v.variant === 'B'), null, { timeout: 10000 }).catch(() => { throw Error('Version B was not saved in the lesson file.'); });
    await see(s.p, '.task-list .task-row:has-text("Version B")', 'Version B in the task list');
    await teachRow('Versions…');
    await see(s.p, '.aud-version:has-text("Version A")', 'both versions in the Versions window');
    const panel = s.p.getByRole('dialog').filter({ has: s.p.locator('.aud-version') });
    await panel.getByRole('button', { name: 'Version for everyone' }).waitFor();
    await panel.getByRole('button', { name: 'Done', exact: true }).click();
    // Version B opens in a fresh editor that fades in: check once it has settled.
    await s.p.locator('.frame-veil').waitFor({ state: 'hidden' }).catch(() => {});
    await s.p.waitForFunction(() => [...document.querySelectorAll('.lesson-tools-row .toolbar')].every((el) => { for (let e = el; e; e = e.parentElement) if (getComputedStyle(e).opacity !== '1') return false; return true; }));
    await axe(s.p, 'Lesson file: versions', A11Y_FOUND);
    return s;
  },
  'Blank lesson: “Hide these” turns the ways to start off, and Settings brings them back': async b => {
    const s = await session(b);
    await s.p.setViewportSize({ width: 1440, height: 900 });
    const open = async id => {
      await s.p.evaluate(({ c, item, id }) => { const fs = JSON.parse(localStorage.getItem('mockfs')); fs[`classes/${c}/items/${id}`] = { ...fs[`classes/${c}/items/${item}`], title: id, type: 'lesson', order: 92, taskCount: 0 }; localStorage.setItem('mockfs', JSON.stringify(fs)); }, { c: s.demo.classId, item: s.demo.itemId, id });
      await s.p.goto(`${BASE}/class/${s.demo.classId}/lesson/${id}`);
      await s.p.locator('.task-list .task-row').first().waitFor({ timeout: 30000 });
      await s.p.waitForTimeout(1200);
    };
    await open('hide-a');
    await s.p.getByRole('button', { name: 'Hide these', exact: true }).click();
    await s.p.locator('.lesson-start').waitFor({ state: 'detached' });
    await open('hide-b');
    if (await s.p.locator('.lesson-start').count()) throw Error('The ways to start came back after Hide these.');
    await s.p.goto(`${BASE}/settings#set-editing`);
    const toggle = s.p.getByRole('switch', { name: 'Ways to start a blank lesson' });
    if (await toggle.getAttribute('aria-checked') !== 'false') throw Error('Settings does not show the ways to start as off.');
    await toggle.click();
    await open('hide-c');
    await see(s.p, '.lesson-start', 'the ways to start, back on');
    return s;
  },
  'Pictures: a width and height for screen and paper, cropped not stretched, while old pictures print as before': async b => {
    const s = await session(b);
    await s.p.setViewportSize({ width: 1440, height: 900 });
    const dot = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    await s.p.evaluate(({ c, item, dot }) => {
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      const base = `classes/${c}/items/${item}`;
      const first = Object.keys(fs).find((k) => k.startsWith(base + '/tasks/'));
      fs[`classes/${c}/items/pic-paper`] = { ...fs[base], title: 'Picture sizes', type: 'lesson', order: 91, hidden: false, locked: false, taskCount: 1 };
      fs[`classes/${c}/items/pic-paper/tasks/t1`] = { ...(first ? fs[first] : {}), kind: 'task', title: 'Look and say', instruction: '', order: 0, starter: false,
        content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'picture', attrs: { src: dot, size: 's', alt: 'A dot' } }] }] } };
      localStorage.setItem('mockfs', JSON.stringify(fs));
    }, { c: s.demo.classId, item: s.demo.itemId, dot });
    const printed = () => s.p.evaluate(async (c) => {
      const content = JSON.parse(localStorage.getItem('mockfs'))[`classes/${c}/items/pic-paper/tasks/t1`].content;
      const { flattenTask } = await import('/src/lib/worksheet.ts');
      const { inlineWorksheetHtml } = await import('/src/lib/worksheetHtml.ts');
      const el = new DOMParser().parseFromString(inlineWorksheetHtml(flattenTask({ title: 'Look', instruction: '', content })), 'text/html').querySelector('.ws-picture');
      return { cls: el?.className || '', style: el?.getAttribute('style') || '' };
    }, s.demo.classId);
    // A picture saved before paper sizes prints at its screen size.
    const before = await printed();
    if (!before.cls.includes('pic-s') || before.style) throw Error('An old picture no longer prints at its screen size: ' + JSON.stringify(before));
    await s.p.goto(`${BASE}/class/${s.demo.classId}/lesson/pic-paper`);
    await s.p.locator('.pic-node .pic').first().click();
    // The edit window opens with the element: its settings are in it, nothing to press.
    const pop = s.p.locator('.el-panel');
    if (await pop.getByRole('radio', { name: 'Small' }).count()) throw Error('The picture still offers Small, Medium and Large.');
    const sizeFor = pop.getByRole('radiogroup', { name: 'Size for' });
    if (await sizeFor.getByRole('radio', { name: 'Screen' }).getAttribute('aria-checked') !== 'true') throw Error('The picture size does not open on Screen.');
    const set = async (group, name, v) => { const f = pop.getByRole('group', { name: group }).getByRole('spinbutton', { name }); await f.fill(String(v)); await f.press('Enter'); };
    const frame = s.p.locator('.pic-node .pic').first();
    // The tabs and the width and height boxes are one height (36 px, like every Settings panel).
    const heights = await pop.evaluate((el) => [...el.querySelectorAll('.el-seg, .pic-dim input')].map((x) => Math.round(x.getBoundingClientRect().height)));
    if (heights.some((h) => h !== 36)) throw Error('The picture settings are not all 36 px high: ' + heights.join(', '));
    // On screen: a width and a height. The height crops the picture; it never stretches.
    await set('Size on screen', 'Width', 240);
    await set('Size on screen', 'Height', 80);
    await s.p.waitForFunction(() => { const el = document.querySelector('.pic-node .pic'); return el?.style.width === '240px' && el?.style.height === '80px'; });
    const fit = await frame.evaluate((el) => { const img = el.querySelector('img'); const r = el.getBoundingClientRect(); return { fit: getComputedStyle(img).objectFit, w: Math.round(r.width), h: Math.round(r.height) }; });
    if (fit.fit !== 'cover' || fit.w !== 240 || fit.h !== 80) throw Error('A set height does not crop the picture: ' + JSON.stringify(fit));
    await sizeFor.getByRole('radio', { name: 'Paper' }).click();
    const same = pop.getByRole('checkbox', { name: 'Same as screen' });
    if (!await same.isChecked()) throw Error('“Same as screen” is not on by default.');
    await same.uncheck();
    await set('Size on paper', 'Width', 60);
    await set('Size on paper', 'Height', 30);
    await s.p.waitForFunction((c) => /"print":\{"mm":60,"hmm":30\}/.test(JSON.stringify(JSON.parse(localStorage.getItem('mockfs'))[`classes/${c}/items/pic-paper/tasks/t1`]?.content)), s.demo.classId, { timeout: 15000 });
    if ((await frame.evaluate((el) => el.style.width)) !== '240px') throw Error('Changing the paper size changed the screen size.');
    const paper = await s.p.evaluate(async (c) => {
      const content = JSON.parse(localStorage.getItem('mockfs'))[`classes/${c}/items/pic-paper/tasks/t1`].content;
      const { flattenTask } = await import('/src/lib/worksheet.ts');
      const { inlineWorksheetHtml } = await import('/src/lib/worksheetHtml.ts');
      const doc = new DOMParser().parseFromString(inlineWorksheetHtml(flattenTask({ title: 'Look', instruction: '', content })), 'text/html');
      return { outer: doc.querySelector('.ws-picture')?.getAttribute('style') || '', inner: doc.querySelector('.ws-picture .pic')?.getAttribute('style') || '', img: doc.querySelector('.ws-picture img')?.getAttribute('style') || '' };
    }, s.demo.classId);
    if (!/width:min\(100%,60mm\)/.test(paper.outer) || !/height:30mm/.test(paper.inner) || !/object-fit:cover/.test(paper.img)) throw Error('The paper width and height do not print in mm, cropped: ' + JSON.stringify(paper));
    // Back to the same size as on screen.
    await same.check();
    await s.p.waitForFunction((c) => !/"print":\{/.test(JSON.stringify(JSON.parse(localStorage.getItem('mockfs'))[`classes/${c}/items/pic-paper/tasks/t1`]?.content)), s.demo.classId, { timeout: 15000 });
    if (!/width:min\(100%,36\.8mm\)/.test((await printed()).style)) throw Error('“Same as screen” did not bring back the screen size on paper: ' + JSON.stringify(await printed()));
    return s;
  },
  'Lesson editors: a task has one instruction, and a paper instruction saved before still prints until the teacher takes it away': async b => {
    const s = await session(b);
    const { p, demo } = s;
    await p.setViewportSize({ width: 1440, height: 900 });
    await p.evaluate(({ c, item }) => {
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      fs[`classes/${c}/items/one-instr`] = { ...fs[`classes/${c}/items/${item}`], title: 'One instruction', type: 'lesson', order: 92, hidden: false, locked: false, taskCount: 1 };
      fs[`classes/${c}/items/one-instr/tasks/t1`] = { kind: 'task', title: 'Choose the word', instructions: 'Choose the right word.', order: 0, hidden: false, locked: false, print: { instr: 'Older paper words.' },
        content: { type: 'doc', content: [{ type: 'subTask', attrs: { id: 'st1', instr: 'Complete the line.', paperInstr: 'Older part words.' }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'I went ' }, { type: 'gap', attrs: { id: 'g1', answers: ['home'] } }] }] }] } };
      localStorage.setItem('mockfs', JSON.stringify(fs));
    }, { c: demo.classId, item: demo.itemId });
    await p.goto(`${BASE}/class/${demo.classId}/lesson/one-instr`);
    const sub = p.locator('.task-editor .subtask-node');
    await sub.waitFor();
    // The saved paper instructions print, so the editor shows them: a quiet line under each instruction, with one button.
    if (await p.locator('.instr-pair, .st-paper-row').count()) throw Error('The editor still has the instruction pair.');
    const taskLine = p.locator('.frame-head .paper-instr'), subLine = sub.locator('.paper-instr');
    await taskLine.waitFor();
    if (!/^On paper: Older paper words\.\s*Use the same on paper$/.test((await taskLine.innerText()).replace(/\s+/g, ' ').trim())) throw Error('The task does not show its saved paper instruction: ' + await taskLine.innerText());
    if (!/^On paper: Older part words\.\s*Use the same on paper$/.test((await subLine.innerText()).replace(/\s+/g, ' ').trim())) throw Error('The sub-task does not show its saved paper instruction: ' + await subLine.innerText());
    const print = (task) => p.evaluate(async (t) => { const { flattenTask } = await import('/src/lib/worksheet.ts'); const r = flattenTask(t, 'adult'); return { instructions: r.instructions, sub: r.blocks.find((x) => x.kind === 'subtask')?.text }; }, task);
    const content = (attrs) => ({ type: 'doc', content: [{ type: 'subTask', attrs, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'I went home.' }] }] }] });
    const both = await print({ title: 'A', kind: 'task', instructions: 'Choose the right word.', print: { instr: 'Older paper words.' }, content: content({ id: 'a', instr: 'Complete the line.', paperInstr: 'Older part words.' }) });
    if (both.instructions !== 'Older paper words.' || both.sub !== 'Older part words.') throw Error('A saved paper instruction no longer prints in place of the instruction: ' + JSON.stringify(both));
    const one = await print({ title: 'A', kind: 'task', instructions: 'Choose the right word.', print: { instr: '', instrDoc: null }, content: content({ id: 'a', instr: 'Complete the line.', paperInstr: '' }) });
    if (one.instructions !== 'Choose the right word.' || one.sub !== 'Complete the line.') throw Error('Paper does not use the one instruction: ' + JSON.stringify(one));
    const only = await print({ title: 'A', kind: 'task', instructions: '', print: { instr: 'Older paper words.' }, content: content({ id: 'a', instr: '', paperInstr: 'Older part words.' }) });
    if (only.instructions !== 'Older paper words.' || only.sub !== 'Older part words.') throw Error('Words written only for paper no longer print: ' + JSON.stringify(only));
    // “Use the same on paper” takes it away: the sub-task's at once, the task's after it asks.
    await subLine.getByRole('button', { name: 'Use the same on paper', exact: true }).click();
    await subLine.waitFor({ state: 'detached' });
    await taskLine.getByRole('button', { name: 'Use the same on paper', exact: true }).click();
    const sure = p.getByRole('dialog', { name: 'Use the same instruction on paper?' });
    if (!/The separate paper instruction goes\. You can’t undo this\./.test(await sure.innerText())) throw Error('The question does not say what goes: ' + await sure.innerText());
    await sure.getByRole('button', { name: 'Use the same on paper', exact: true }).click();
    await taskLine.waitFor({ state: 'detached' });
    await p.waitForFunction((c) => { const t = JSON.parse(localStorage.getItem('mockfs'))[`classes/${c}/items/one-instr/tasks/t1`]; return t.print?.instr === '' && t.print?.instrDoc === null && t.instructions === 'Choose the right word.' && !/Older part words/.test(JSON.stringify(t.content)); }, demo.classId, { timeout: 15000 });
    // Nothing adds one: no line now, and the sub-task has no setting for it.
    if (await p.locator('.paper-instr').count() || /Older|On paper/.test(await p.locator('.task-frame').innerText())) throw Error('The editor still shows a paper instruction after it was taken away.');
    await sub.locator('.st-l').click();
    await p.locator('.el-win').waitFor();
    if (/on paper/i.test(await p.locator('.el-win').innerText())) throw Error('The sub-task still offers an instruction for paper.');
    return s;
  },
  'Lesson editor: holding Backspace to the start of a task never breaks the page': async b => {
    const s = await session(b);
    const { p, demo } = s;
    const t = (text) => ({ type: 'text', text });
    const para = (...c) => ({ type: 'paragraph', content: c });
    await p.evaluate(({ d, content }) => {
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      const key = Object.keys(fs).find((k) => k.startsWith(`classes/${d.classId}/items/${d.itemId}/tasks/`) && fs[k].title === 'Talk about it');
      fs[key].content = content;
      localStorage.setItem('mockfs', JSON.stringify(fs));
    }, { d: demo, content: { type: 'doc', content: [para(t('One line.')), para({ type: 'gap', attrs: { id: 'g1', answers: ['went'] } }), para(t('Then a '), { type: 'choice', attrs: { id: 'c1', options: ['choice', 'chance'], correct: 0, display: 'letters' } }), para(t('The end.'))] } });
    const broken = () => p.locator('.app-err').count();
    // The pointer rests on a line lower down, as it does when a teacher has just clicked there.
    for (const [name, keys, times] of [['one at a time', 'Backspace', 45], ['a word at a time', 'ControlOrMeta+Backspace', 14], ['all at once', 'Backspace', 3]]) {
      await p.goto(`${BASE}/class/${demo.classId}/lesson/${demo.itemId}`);
      const pm = p.locator('.task-editor .ProseMirror').first();
      await pm.locator('.choice-chip').waitFor();
      await pm.getByText('The end.').click();
      await p.locator('.block-handle').waitFor();
      await p.keyboard.press(name === 'all at once' ? 'ControlOrMeta+a' : 'ControlOrMeta+End');
      for (let i = 0; i < times; i++) { await p.keyboard.press(keys); if (i % 5 === 4 && await broken()) throw Error(`Backspace ${name} broke the page after ${i + 1} presses.`); }
      await p.waitForTimeout(200);
      if (await broken()) throw Error(`Backspace ${name} broke the page.`);
      await p.keyboard.type('Still here');
      if (!(await pm.innerText()).includes('Still here')) throw Error(`Typing stopped working after Backspace ${name}.`);
      await p.waitForTimeout(900);
      await p.evaluate(({ d, content }) => {
        const fs = JSON.parse(localStorage.getItem('mockfs'));
        const key = Object.keys(fs).find((k) => k.startsWith(`classes/${d.classId}/items/${d.itemId}/tasks/`) && fs[k].title === 'Talk about it');
        fs[key].content = content;
        localStorage.setItem('mockfs', JSON.stringify(fs));
      }, { d: demo, content: { type: 'doc', content: [para(t('One line.')), para({ type: 'choice', attrs: { id: 'c1', options: ['choice', 'chance'], correct: 0, display: 'letters' } }), para(t('The end.'))] } });
    }
    return s;
  },
  'Lesson editor: anything can be picked up without clicking it first, and Escape puts it back': async b => {
    const s = await session(b);
    const { p, demo } = s;
    await p.setViewportSize({ width: 1440, height: 900 });
    const t = (text) => ({ type: 'text', text });
    const para = (...c) => ({ type: 'paragraph', content: c });
    await p.evaluate(({ d, content }) => {
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      const key = Object.keys(fs).find((k) => k.startsWith(`classes/${d.classId}/items/${d.itemId}/tasks/`) && fs[k].title === 'Talk about it');
      fs[key].content = content;
      localStorage.setItem('mockfs', JSON.stringify(fs));
    }, { d: demo, content: { type: 'doc', content: [
      para(t('First line here.')),
      { type: 'subTask', attrs: { id: 's1', instr: 'Part one.' }, content: [para(t('Inside '), { type: 'gap', attrs: { id: 'g1', answers: ['one'] } }, t(' and on.'))] },
      { type: 'subTask', attrs: { id: 's2', instr: 'Part two.' }, content: [para(t('Inside two.'))] },
      { type: 'match', attrs: { id: 'm1', pairs: [{ left: 'miss', right: 'a flight' }, { left: 'win', right: 'a prize' }] } },
    ] } });
    await p.goto(`${BASE}/class/${demo.classId}/lesson/${demo.itemId}`);
    const pm = p.locator('.task-editor .ProseMirror').first();
    await pm.locator('.node-match').waitFor();
    const types = () => pm.evaluate((e) => e.editor.getJSON().content.map((n) => n.type === 'subTask' ? n.attrs.id : n.type).filter((x, i, l) => !(x === 'paragraph' && i === l.length - 1)).join(','));
    if (await types() !== 's1,s2,match' && await types() !== 'paragraph,s1,s2,match') throw Error('The task did not open as written: ' + await types());
    // The words of the task start where its title and instruction do.
    const left = (l) => l.evaluate((e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect().left; });
    let head = 0, line = 99;
    // The task may still be settling in when its last part appears: give it a moment to come to rest.
    for (let n = 0; n < 30 && Math.abs(head - line) > 2; n++) { if (n) await p.waitForTimeout(100); [head, line] = await Promise.all([left(p.locator('.frame-head .ProseMirror p').first()), left(pm.locator('> p').first())]); }
    if (Math.abs(head - line) > 2) throw Error(`The task's words do not line up with its instruction: ${head} and ${line}`);
    const handle = p.locator('.block-handle:not(.is-away)');
    const pick = async (over) => { const r = await over.boundingBox(); await p.mouse.move(r.x + 140, r.y + 12); await p.mouse.move(r.x + 144, r.y + 14); await handle.waitFor(); const h = await handle.boundingBox(); const at = { x: h.x + h.width / 2, y: h.y + h.height / 2 }; await p.mouse.move(at.x, at.y); await p.mouse.down(); return at; };
    const go = async (a, z) => { for (let i = 1; i <= 12; i++) { await p.mouse.move(a.x + (z.x - a.x) * i / 12, a.y + (z.y - a.y) * i / 12); await p.waitForTimeout(20); } };
    // A sub-task never clicked: a card follows the pointer and its old place stays marked.
    const top = await pm.locator('> p').first().boundingBox();
    let at = await pick(pm.locator('.subtask-node').nth(1));
    await go(at, { x: top.x + 200, y: top.y + 2 });
    await p.locator('.drag-card').waitFor();
    if (!await p.locator('.drag-hole').isVisible() || !await p.locator('.block-drop-line.is-on').count()) throw Error('Dragging does not show the old place and the landing place.');
    if (await p.locator('.el-win').isVisible()) throw Error('The settings window is in the way of the drag.');
    // Escape puts it back.
    await p.keyboard.press('Escape');
    await p.mouse.up();
    if (await p.locator('.drag-card, .drag-hole, .block-drop-line').count() || await types() !== 'paragraph,s1,s2,match') throw Error('Escape did not put the sub-task back: ' + await types());
    await p.waitForTimeout(400); // the parts settle back first
    at = await pick(pm.locator('.subtask-node').nth(1));
    await go(at, { x: top.x + 200, y: top.y + 2 });
    await p.mouse.up();
    if (await types() !== 's2,paragraph,s1,match') throw Error('An unclicked sub-task did not move: ' + await types());
    await p.keyboard.press('Escape');
    await p.keyboard.press('Escape');
    // Matching never clicked, from the dots beside it.
    await p.waitForTimeout(400);
    const first = await pm.locator('> *').first().boundingBox();
    at = await pick(pm.locator('.node-match'));
    await go(at, { x: first.x + 200, y: first.y - 2 });
    await p.mouse.up();
    if (await types() !== 'match,s2,paragraph,s1') throw Error('Unclicked matching did not move: ' + await types());
    await p.keyboard.press('Escape');
    await p.keyboard.press('Escape');
    // A gap never clicked, by the gap itself, into another line.
    await p.waitForTimeout(400);
    const gap = await pm.locator('.gap-chip').boundingBox();
    const words = await pm.getByText('First line here.').boundingBox();
    at = { x: gap.x + gap.width / 2, y: gap.y + gap.height / 2 };
    await p.mouse.move(at.x, at.y);
    await p.mouse.down();
    await go(at, { x: words.x + 3, y: words.y + words.height / 2 });
    await p.mouse.up();
    const where = await pm.evaluate((e) => e.editor.getJSON().content.find((n) => n.type === 'paragraph').content?.some((n) => n.type === 'gap'));
    if (!where) throw Error('An unclicked gap did not move to another line.');
    return s;
  },
  'Monday navigation: sidebar hover stays stable and app search works': async b=>{
    const s=await session(b,{owner:true});
    await s.p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);
    const row=s.p.locator('.task-row').filter({has:s.p.locator('.row-actions')}).first();await row.waitFor();
    for(const width of [1300,900]){
      await s.p.setViewportSize({width,height:900});await s.p.mouse.move(0,0);
      if(width<=1100)await s.p.getByRole('button',{name:'Show the task list',exact:true}).click();
      const before=await row.boundingBox(),titleBefore=await row.locator('.task-pick').boundingBox();
      await row.hover();const after=await row.boundingBox(),titleAfter=await row.locator('.task-pick').boundingBox();
      if(Math.abs(before.height-after.height)>0.5||Math.abs(titleBefore.width-titleAfter.width)>0.5)throw Error('Hover changed the row or title dimensions');
    }
    await s.p.mouse.move(0,0);
    // Every app is in the grid beside your picture, on every screen.
    const accountHit=await s.p.locator('.suite-topbar .avatar').evaluate(el=>{const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;return {x,y,viewport:innerWidth,hit:el===document.elementFromPoint(x,y)||el.contains(document.elementFromPoint(x,y))};});
    if(!accountHit.hit)throw Error('Your menu is obscured at tablet width: '+JSON.stringify(accountHit));
    const grid=s.p.getByRole('button',{name:'All apps',exact:true});await grid.click();
    const apps=s.p.getByRole('group',{name:'Apps',exact:true});
    await apps.getByRole('menuitem',{name:'Resource Hub',exact:true}).waitFor();
    if(await apps.getByRole('menuitem',{name:/Companion/}).count())throw Error('Teacher’s Companion is still in the apps');
    await axe(s.p,'All apps',A11Y_FOUND);
    await s.p.keyboard.press('Escape');
    await s.p.goto(BASE+'/');
    for (const width of [320,390]) {
      await s.p.setViewportSize({width,height:720});
      for(const [open,where] of [[s.p.locator('.suite-topbar .avatar'),'.account-anchor > .menu'],[grid,'.apps-grid-menu']]){
        await open.click();
        const menu=s.p.locator(where);
        await menu.waitFor();
        const fit=await menu.evaluate((el)=>{const r=el.getBoundingClientRect();return r.left>=-1&&r.right<=innerWidth+1&&el.scrollWidth<=el.clientWidth+1;});
        if(!fit)throw Error(`${where} does not fit a ${width}px phone`);
        await axe(s.p,`${where} at ${width}px`,A11Y_FOUND);
        await s.p.keyboard.press('Escape');
      }
    }
    await grid.click();
    await s.p.getByRole('group',{name:'Apps',exact:true}).getByRole('menuitem',{name:'My Files',exact:true}).click();
    await s.p.waitForURL('**/my-files');
    if(await s.p.locator('.apps-grid-menu').count())throw Error('The apps stayed open after going to an app');
    return s;
  },
  'Reserved shortcuts and device choices stay with their teacher': async b => {
    const s = await session(b);
    await s.p.goto(BASE + '/');
    await s.p.getByRole('button', { name: 'Account', exact: true }).waitFor();
    const result = await s.p.evaluate(async () => {
      const shortcuts = await import('/src/lib/shortcuts.ts');
      const status = await import('/src/lib/status.tsx');
      localStorage.setItem('ll.keys.teacher1', JSON.stringify({ 'go-home': 'Mod+T' }));
      await shortcuts.loadKeys('teacher1');
      const before = shortcuts.keysNow()['go-home'];
      const event = new KeyboardEvent('keydown', { key: 't', code: 'KeyT', ctrlKey: true, metaKey: true, bubbles: true, cancelable: true });
      window.dispatchEvent(event);
      const reservedIgnored = !event.defaultPrevented && !shortcuts.canRunHere('Mod+T', false) && shortcuts.canRunHere('Mod+T', true);
      await shortcuts.loadKeys('teacher2');
      const next = shortcuts.keysNow()['go-home'];
      status.setMyStatus('hidden');
      const teacher1Choice = localStorage.getItem('ll.statusSet.teacher1');
      const stop = status.startStatus('teacher2');
      const teacher2Choice = status.mySet();
      stop();
      return { before, next, reservedIgnored, teacher1Choice, teacher2Choice };
    });
    if (result.before !== 'Mod+T' || result.next || !result.reservedIgnored || result.teacher1Choice !== 'hidden' || result.teacher2Choice !== 'auto') throw Error('Shortcut or status choice leaked across teachers, or reserved shortcut ran outside fullscreen: ' + JSON.stringify(result));
    return s;
  },
  'Copy as text: the shortcut and the menu in the task and the instruction, and an older script still pastes': async b => {
    const s = await session(b);
    const demo = await s.p.evaluate(async () => {
      const d = JSON.parse(localStorage.mockdemo);
      const { addTask } = await import('/src/lib/tasks.ts');
      d.taskId = await addTask(d.classId, d.itemId, 190, 'task', { title: 'Copy as text check', content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Listen for the room number.' }] }] } });
      return d;
    });
    await s.p.goto(`${BASE}/class/${demo.classId}/lesson/${demo.itemId}?as=teacher`);
    await s.p.getByRole('button', { name: 'Copy as text check', exact: false }).first().click();
    const field = s.p.locator('.task-editor .ProseMirror').first();
    await field.waitFor();
    await field.focus();
    await s.p.evaluate(() => {
      window.__suiteCopied = '';
      navigator.clipboard.writeText = async text => { window.__suiteCopied = text; };
    });
    await s.p.keyboard.press(process.platform === 'darwin' ? 'Meta+Shift+C' : 'Control+Shift+C');
    // Chromium can keep Ctrl+Shift+C for itself in a normal tab: then the editor's own handler is tried.
    if (!await s.p.evaluate(() => window.__suiteCopied)) {
      const handled = await s.p.evaluate(() => { const event = new KeyboardEvent('keydown', { key: 'C', code: 'KeyC', ctrlKey: true, shiftKey: true, bubbles: true, cancelable: true }); document.activeElement?.dispatchEvent(event); return event.defaultPrevented; });
      if (!handled) throw Error('The focused editor did not handle Copy as text.');
    }
    const copied = async (what) => { await s.p.waitForFunction(() => !!window.__suiteCopied); await s.p.getByRole('status').filter({ hasText: 'Copied as text' }).first().waitFor(); const text = await s.p.evaluate(() => window.__suiteCopied); if (what !== undefined && text !== what) throw Error(`Copied “${text}”`); await s.p.evaluate(() => { window.__suiteCopied = ''; }); return text; };
    const text = await copied('Listen for the room number.');
    const instructionField = s.p.locator('.instr-editor').first();
    await instructionField.waitFor();
    await instructionField.focus();
    await s.p.keyboard.type('Work in pairs.');
    await s.p.keyboard.press('Control+Shift+C');
    await copied('Work in pairs.');
    await field.focus();
    await field.click({ button: 'right' });
    await s.p.locator('.ctx-menu').getByRole('menuitem', { name: 'More', exact: true }).click();
    await s.p.getByText('Copy as text', { exact: true }).last().click();
    await copied(text);
    await s.p.keyboard.press(process.platform === 'darwin' ? 'Meta+C' : 'Control+C');
    if (await s.p.evaluate(() => window.__suiteCopied)) throw Error('Ordinary copy went through Copy as text.');
    await field.focus();
    await field.evaluate(el => { const data = new DataTransfer(); data.setData('text/plain', 'SuiteScript v1\nA @bold("new") note.'); el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })); });
    await s.p.waitForFunction(() => document.querySelector('.task-editor .ProseMirror')?.textContent?.includes('A new note.'));
    if (!await field.locator('strong').filter({ hasText: 'new' }).count()) throw Error('An older script did not paste as editable bold text.');
    await field.evaluate(el => { const data = new DataTransfer(); data.setData('text/plain', ' Ordinary prose.'); el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })); });
    await s.p.waitForFunction(() => document.querySelector('.task-editor .ProseMirror')?.textContent?.includes('Ordinary prose.'));
    return s;
  },
  'Teach live: a communicative activity starts by itself, and its editor has no “Play with”': async b => {
    const s = await session(b);
    const demo = await s.p.evaluate(async () => {
      const d = JSON.parse(localStorage.mockdemo);
      const { addTask } = await import('/src/lib/tasks.ts');
      const { communicativeFixture } = await import('/test/communicative-fixtures.ts');
      const survey = communicativeFixture('survey'); survey.attrs.id = 'auto-survey'; delete survey.attrs.settings.mode;
      d.taskId = await addTask(d.classId, d.itemId, 195, 'task', { title: 'Starts by itself', content: { type: 'doc', content: [survey] } });
      return d;
    });
    await s.p.goto(`${BASE}/class/${demo.classId}/lesson/${demo.itemId}?as=teacher`);
    await s.p.getByRole('button', { name: 'Starts by itself', exact: false }).first().click();
    // In the editor the way it is done is not a setting of the activity any more: it comes from the task.
    await s.p.locator('.ca-editor-node, .ca-rest').first().click();
    await see(s.p, '.ca-editor-node', 'the activity in the lesson editor');
    for (const old of ['Play with', 'Who plays', 'Timer for']) if (await s.p.locator('.ca-editor-node, .el-panel').getByText(old, { exact: true }).count()) throw Error(`The activity still has its own “${old}” setting.`);
    const run = () => s.p.evaluate(d => Object.keys(JSON.parse(localStorage.mockfs)).filter(k => k.startsWith(`classes/${d.classId}/activities/${d.taskId}_auto-survey`)).length, demo);
    if (await run()) throw Error('The activity started while the teacher was only editing the lesson.');
    // Teach live: opening the task is what starts it. There is no Start step.
    await s.p.locator('.mode-btn').click();
    await s.p.getByRole('menuitemradio', { name: /Teaching/ }).click();
    await see(s.p, '.ca-live-host .ca-stage-main', 'the activity running in Teach live without a Start step', 30000);
    if (await s.p.getByRole('button', { name: 'Start the activity', exact: true }).count()) throw Error('Teach live still asks the teacher to start the activity.');
    const state = await s.p.evaluate(d => { const store = JSON.parse(localStorage.mockfs); return store[`classes/${d.classId}/activities/${d.taskId}_auto-survey/rooms/class`]?.state?.phase; }, demo);
    if (state !== 'running') throw Error(`The activity should be running for the whole class; it is ${state}.`);
    return s;
  },
  'Learner on a phone: the die, whose turn it is and a counters game’s buttons stay in view with the whole board': async (b) => {
    const s = await session(b);
    const demo = await s.p.evaluate(async () => {
      const d = JSON.parse(localStorage.mockdemo), store = JSON.parse(localStorage.mockfs);
      const fsm = await import('/test/mock/firestore.ts'), { addTask } = await import('/src/lib/tasks.ts'), { communicativeFixture } = await import('/test/communicative-fixtures.ts');
      const prefix = `classes/${d.classId}/items/${d.itemId}/tasks/`;
      for (const key of Object.keys(store)) if (key.startsWith(prefix)) await fsm.deleteDoc(fsm.doc({}, key));
      d.games = [];
      for (const [name, kind, count, settings] of [['path', 'board', 20, { boardStyle: 'snake' }], ['ring', 'board', 16, { boardStyle: 'ring' }], ['ladders', 'board', 24, { boardStyle: 'ladders' }], ['forty', 'board', 40, { boardStyle: 'snake' }], ['counters', 'counters', 20, {}]]) {
        const node = communicativeFixture(kind); Object.assign(node.attrs, { id: `strip-${name}`, settings: { ...node.attrs.settings, ...settings } });
        const from = node.content;
        if (count) node.content = Array.from({ length: count }, (_, i) => { const item = structuredClone(from[i % from.length]); Object.assign(item.attrs, { activityItemId: `strip-${name}-${i}`, special: i === 0 ? 'start' : i === count - 1 ? 'finish' : null, title: i === 0 ? 'Start' : i === count - 1 ? 'Finish' : (kind === 'counters' ? ['always', 'every day', 'sometimes'] : ['Have you ever missed a train?', 'Describe a good meal.', 'What have you always wanted to learn?'])[i % 3] }); return item; });
        const id = await addTask(d.classId, d.itemId, d.games.length, 'task', { title: `Phone ${name}`, instructions: 'Take turns.', content: { type: 'doc', content: [node] } });
        await fsm.updateDoc(fsm.doc({}, prefix + id), { interaction: 'class' });
        d.games.push({ name, id });
      }
      return d;
    });
    const learner = await s.p.context().newPage();
    await learner.goto(`${BASE}/dev.html?as=Mia`);
    await learner.waitForFunction(() => { if (!window.__mockDone) return false; return !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')); });
    await s.p.setViewportSize({ width: 1440, height: 900 }); await learner.setViewportSize({ width: 1440, height: 900 });
    await s.p.goto(`${BASE}/class/${demo.classId}/lesson/${demo.itemId}?as=teacher`);
    await learner.goto(`${BASE}/learn/${demo.itemId}?as=Mia`);
    await s.p.locator('.mode-btn').click();
    await s.p.getByRole('menuitemradio', { name: /Teaching/ }).click();
    for (const { name, id } of demo.games) {
      const counters = name === 'counters', strip = counters ? '.ct-ask' : '.as-strip', board = counters ? '.ct-board' : '.bg-board';
      await learner.setViewportSize({ width: 1440, height: 900 });
      for (const page of [s.p, learner]) await page.locator('button:visible', { hasText: `Phone ${name}` }).first().click();
      await see(s.p, '.ca-live-host', `the ${name} game in Teach live`, 30000);
      // Counters are played in pairs: the room is the one Mia is in.
      const rooms = `classes/${demo.classId}/activities/${id}_strip-${name}/rooms/`;
      const room = await (await s.p.waitForFunction((rooms) => Object.entries(JSON.parse(localStorage.mockfs)).find(([k, v]) => k.startsWith(rooms) && v.state?.people?.some((p) => p.name.startsWith('Mia')))?.[0], rooms, { timeout: 30000 })).jsonValue();
      await learner.setViewportSize({ width: 390, height: 844 });
      await see(learner, strip, `the strip of the ${name} game`, 30000);
      // The others play until it is Mia's turn.
      const mine = () => learner.waitForFunction((q) => document.querySelector(q)?.textContent.includes('Your turn') && !document.querySelector(`${q} button:disabled`), strip, { timeout: 5000 }).then(() => true, () => false);
      for (let n = 0; !await mine(); n++) {
        if (n > 8) throw Error(`${name}: it never became Mia’s turn.`);
        await s.p.evaluate(async ({ room, type, ...where }) => {
          const [{ runCommunicativeActivity }, { adminDb }] = await Promise.all([import('/functions/communicative/service.js'), import('/test/mock/quiz-admin.ts')]);
          await runCommunicativeActivity(adminDb, { uid: 'teacher1', token: {} }, { ...where, op: 'command', roomId: room.split('/').pop(), expectedSeq: JSON.parse(localStorage.mockfs)[room].state.seq, command: type === 'roll' ? { type, die: 1 } : { type } });
        }, { room, type: counters ? 'counterPass' : 'roll', classId: demo.classId, itemId: demo.itemId, taskId: id, activityId: `strip-${name}` });
      }
      if (!counters) {
        // From the top of the page the die is in reach, and rolling brings the whole board into view.
        await learner.evaluate(() => { for (const el of [document.scrollingElement, document.body]) el.scrollTop = 0; });
        const label = await learner.locator('.as-strip .mact-label').innerText();
        if (label !== 'Roll') throw Error(`${name}: beside the die it should say “Roll”, and says “${label}”.`);
        await learner.locator('.as-strip .bp-die').click();
        await learner.waitForFunction(() => { const b = document.querySelector('.bg-board').getBoundingClientRect(); return b.top >= 54 && b.bottom <= document.querySelector('.as-strip').getBoundingClientRect().top + 1; }, null, { timeout: 10000 }).catch(() => { throw Error(`${name}: rolling did not bring the whole board into view.`); });
        await learner.waitForFunction(() => !!document.querySelector('.ca-sq.landed'), null, { timeout: 20000 });
      }
      for (const theme of ['light', 'dark']) for (const [w, h] of [[390, 844], [360, 740]]) for (const keyboard of [0, 300]) {
        await learner.setViewportSize({ width: w, height: h });
        const wrong = await learner.evaluate(async ({ theme, keyboard, strip, board }) => {
          const root = document.documentElement, out = [], wait = () => new Promise((r) => setTimeout(r, 250));
          root.dataset.theme = theme; root.toggleAttribute('data-keyboard', keyboard > 0); root.style.setProperty('--kb', `${keyboard}px`);
          await wait();
          const box = (q) => document.querySelector(q).getBoundingClientRect(), bottom = innerHeight - keyboard;
          document.querySelector(board).scrollIntoView({ block: 'start' }); await wait();
          const at = box(strip), top = box('.topbar').bottom;
          if (at.bottom > bottom + 1 || at.top < top) out.push(`the strip is at ${Math.round(at.top)}–${Math.round(at.bottom)} of ${bottom}`);
          if (!keyboard) {
            if (at.bottom > box('.frame-foot').top + 1) out.push('the strip lies on Previous and Next');
            for (const el of document.querySelectorAll(`${board} :is([data-sq], .ct-space), .ca-sq-open`)) { const r = el.getBoundingClientRect(); if (r.height && (r.bottom > at.top + 1 || r.top < top - 1)) { out.push(`${el.className} is not whole above the strip`); break; } }
          }
          for (const el of document.querySelectorAll(`${strip} button`)) { const r = el.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (!el.contains(hit)) out.push('something covers a button of the strip'); if (r.height < 36) out.push('a button of the strip is under 36 px'); }
          for (const el of document.querySelectorAll(`${strip} *, ${board} *`)) if (!el.closest('.sr-only, svg, sub') && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && el.getBoundingClientRect().width > 1 && parseFloat(getComputedStyle(el).fontSize) < 12) out.push(`“${el.textContent.trim().slice(0, 20)}” is under 12 px`);
          if (root.scrollWidth > innerWidth) out.push('the page is wider than the screen');
          // Scrolled to the end, the strip lies in its own place and covers nothing of the card or the scores.
          for (const el of [document.scrollingElement, document.body]) el.scrollTop = 1e6; await wait();
          const end = box(strip);
          if (!keyboard) for (const el of document.querySelectorAll('.as-rest, .ct-scores, .ct-rules')) { const r = el.getBoundingClientRect(); if (r.top < end.bottom - 1 && end.top < r.bottom - 1) out.push(`${el.className} (${r.top}–${r.bottom}) is under the strip (${end.top}–${end.bottom}) at the end of the page`); }
          root.toggleAttribute('data-keyboard', false); root.style.setProperty('--kb', '0px'); delete root.dataset.theme;
          return out;
        }, { theme, keyboard, strip, board });
        if (wrong.length) throw Error(`${name}, ${w}x${h}, ${theme}, keyboard ${keyboard ? 'open' : 'closed'}: ${wrong.join('; ')}`);
      }
    }
    await learner.close();
    return s;
  },
  'Teach live: one shared copy for the class, one for each learner, one for each group': async b => {
    const s = await session(b), T = s.p, { classId, itemId } = s.demo;
    await T.evaluate(({ classId, itemId }) => {
      const fs = JSON.parse(localStorage.mockfs), C = `classes/${classId}`, R = `${C}/items/${itemId}/tasks/`;
      for (const k of Object.keys(fs)) if (k.startsWith(R) || k.startsWith(`${C}/groupSets/`) || k.startsWith(`${C}/answers/`)) delete fs[k];
      const L = Object.entries(fs).filter(([k]) => k.startsWith(`${C}/learners/`)).map(([k, v]) => ({ id: k.split('/').pop(), first: v.displayName.split(' ')[0] }));
      const pair = ['Mia', 'Leo'].map((n) => L.find((l) => l.first === n).id), rest = L.map((l) => l.id).filter((id) => !pair.includes(id));
      fs[`${C}/groupSets/pairs`] = { name: 'Pairs', createdAt: 1, groups: [{ id: 'p1', name: 'Group 1', members: pair }, { id: 'p2', name: 'Group 2', members: rest }] };
      const tx = (text) => ({ type: 'text', text }), gap = (id) => ({ type: 'gap', attrs: { id, answers: ['went'] } });
      const doc = (id, words) => ({ type: 'doc', content: [1, 2, 3].map((n) => ({ type: 'paragraph', content: [tx(`${words} ${n}: she `), gap(id + n), tx(' home.')] })) });
      const key = (id) => Object.fromEntries([1, 2, 3].map((n) => [id + n, { kind: 'gap', answers: ['went'] }]));
      const put = (id, order, more) => { fs[R + id] = { kind: 'task', instructions: 'Complete the sentences.', order, hidden: false, locked: false, ...more }; fs[`${R}${id}/private/key`] = key(more.k); delete fs[R + id].k; };
      fs[R + 'start'] = { kind: 'section', title: 'Warm-up', order: -1, hidden: false, locked: false };
      put('one', 0, { title: 'Yesterday', content: doc('g', 'Line'), k: 'g' });
      put('two', 1, { title: 'Partners', content: doc('a', 'Card A'), k: 'a', family: 'two', variant: 'A', variants: ['two-b'] });
      put('two-b', 1.5, { title: 'Partners', content: doc('b', 'Card B'), k: 'b', family: 'two', variant: 'B' });
      localStorage.mockfs = JSON.stringify(fs);
    }, s.demo);
    await T.setViewportSize({ width: 1440, height: 900 });
    await T.goto(`${BASE}/class/${classId}/lesson/${itemId}?task=one`);
    await T.locator('.mode-btn').click();
    await T.getByRole('menuitemradio', { name: /Teaching/ }).click();
    await T.locator('.live-panel').waitFor();
    const learner = async (name) => {
      const p = await s.ctx.newPage();
      await p.setViewportSize({ width: 1280, height: 800 });
      await p.goto(`${BASE}/dev.html?as=${name}`);
      await p.waitForFunction(() => window.__mockDone && sessionStorage.getItem('mockuid') !== 'teacher1');
      await p.goto(`${BASE}/learn/${itemId}?task=one`);
      await p.locator('.task-frame .gap-input').first().waitFor();
      return p;
    };
    const mia = await learner('Mia'), leo = await learner('Leo');
    const box = (p, n) => p.locator('.task-frame .gap-input').nth(n);
    const has = (p, n, v, why) => p.waitForFunction(([n, v]) => document.querySelectorAll('.task-frame .gap-input')[n]?.value === v, [n, v], { timeout: 10000 }).catch(() => { throw Error(why); });
    const way = async (name) => { await T.locator('.cp-way .tp-pick').click(); await T.locator('.cp-way').getByRole('option', { name: new RegExp('^' + name) }).click(); };
    const row = (name) => T.locator('.copy-row', { hasText: name }), open = (name) => row(name).locator('button').click();
    const main = (name) => T.locator('.task-list .task-row:not(.copy-row) .task-pick', { hasText: name }).first().click();

    // On their own: a copy for each learner under the task; learners see one task and only their own work.
    await row('Mia').waitFor(); await row('Leo').waitFor();
    if (await mia.locator('.copy-row').count()) throw Error('A learner sees one task, not the copies.');
    await box(mia, 0).fill('goes'); await box(leo, 0).fill('ran');
    await T.waitForFunction(() => { const row = [...document.querySelectorAll('.lg-row')].find((r) => r.textContent.includes('Mia')); return row && row.querySelectorAll('.lg-cell').length === 3 && row.querySelectorAll('.lg-cell:not(.empty)').length === 1; });
    await axe(T, 'Teach live, on their own', A11Y_FOUND);
    await open('Mia');
    await has(T, 0, 'goes', 'The teacher should see what Mia wrote.');
    await mia.locator('.cp-faces').waitFor();
    // The teacher clicks into the learner's gap and types; the learner sees it, and it is kept as theirs.
    await box(T, 1).click(); await T.keyboard.type('went');
    await has(mia, 1, 'went', 'Mia should see what the teacher typed.');
    await mia.locator('.cp-cur.is-teacher').waitFor();
    await mia.waitForFunction(() => Object.entries(JSON.parse(localStorage.mockfs)).some(([k, v]) => k.includes('/answers/one_') && v.responses?.g1 === 'goes' && v.responses?.g2 === 'went'));
    if (await leo.locator('.cp-cur').count() || await box(leo, 1).inputValue()) throw Error('Leo should see nothing of the teacher’s visit to Mia.');
    // Answers shown to the class go beside what Mia wrote, never in her handwriting.
    await T.getByRole('button', { name: 'Show the answers', exact: true }).click();
    await T.locator('.task-frame .reveal-ans', { hasText: 'went' }).first().waitFor();
    if (await box(T, 0).inputValue() !== 'goes' || await box(T, 2).inputValue()) throw Error('Showing the answers wrote them into Mia’s copy on the teacher’s screen.');
    await T.getByRole('button', { name: 'Hide the answers', exact: true }).click(); await T.locator('.task-frame .reveal-ans').first().waitFor({ state: 'detached' });
    await axe(T, 'Teach live, in a learner’s copy', A11Y_FOUND); await axe(mia, 'A learner with the teacher in their copy', A11Y_FOUND);

    // In groups: a fresh copy each group shares. Two people typing in one gap lose nothing.
    await main('Yesterday'); await way('In groups');
    await row('Group 1').waitFor();
    await has(mia, 0, '', 'The group should start with an empty copy.');
    await box(mia, 0).click(); await mia.keyboard.type('went');
    await has(leo, 0, 'went', 'Leo should see what Mia typed.');
    await box(leo, 0).click(); await leo.keyboard.press('End'); await leo.keyboard.type('x');
    await has(mia, 0, 'wentx', 'Mia should see what Leo added.');
    await box(mia, 0).click(); await mia.keyboard.press('Home'); await mia.keyboard.type('a');
    await has(leo, 0, 'awentx', 'Both changes should be kept.');
    await box(leo, 0).fill('went');
    await has(mia, 0, 'went', 'Mia should see the group’s answer.');
    await open('Group 1');
    await has(T, 0, 'went', 'The teacher should see the group’s copy.');
    await axe(T, 'Teach live, in a group’s copy', A11Y_FOUND);
    // One of them checks for the group: all of them see the marks, and nobody can change it.
    await mia.getByRole('button', { name: /^Check/ }).click();
    for (const p of [mia, leo, T]) await p.locator('.task-frame .gap-result .right').first().waitFor();

    // Whole class: one copy, who wrote what on the right, no checking by a learner.
    await main('Yesterday'); await way('Whole class');
    await T.waitForFunction(() => !document.querySelector('.copy-row'));
    await has(mia, 0, '', 'The class should start with an empty copy.');
    await box(mia, 0).click(); await mia.keyboard.type('walked');
    await has(mia, 0, 'walked', 'What Mia types should stay in the class’s copy.');
    await has(leo, 0, 'walked', 'The class should share one copy.'); await has(T, 0, 'walked', 'The teacher should see the class’s copy.');
    await T.locator('.lp-class li').first().getByRole('img', { name: /Written by: Mia/ }).waitFor();
    if (await mia.getByRole('button', { name: /^Check/ }).count()) throw Error('In the class’s copy the teacher shows the answers.');
    await axe(T, 'Teach live, whole class', A11Y_FOUND); await axe(mia, 'A learner in the class’s copy', A11Y_FOUND);
    // Back to their own: nothing was lost.
    await way('On their own');
    await has(mia, 0, 'goes', 'Mia’s own work should come back.'); await has(mia, 1, 'went', 'The teacher’s word should still be there.'); await has(leo, 0, 'ran', 'Leo’s own work should come back.');

    // Two versions: partners get one each; the whole class sees Version A until the teacher shows another.
    await main('Partners'); await way('In groups');
    for (const p of [mia, leo]) await p.locator('.task-list button, .task-pick', { hasText: 'Partners' }).first().click();
    const card = (p) => p.locator('.task-frame').getByText(/Card [AB] 1/).first().innerText();
    await mia.waitForFunction(() => /Card [AB] 1/.test(document.querySelector('.task-frame')?.innerText ?? '')); await leo.waitForFunction(() => /Card [AB] 1/.test(document.querySelector('.task-frame')?.innerText ?? ''));
    await leo.waitForTimeout(800);
    const [m, l] = [await card(mia), await card(leo)];
    if (m.slice(0, 6) === l.slice(0, 6)) throw Error(`Partners should get different versions; both have ${m}.`);
    // People says which task they are on, by its number in the list (no heading counts, and a version is its task).
    await main('Yesterday'); await T.locator('.live-panel').getByRole('tab', { name: 'People', exact: true }).click();
    for (const n of ['Mia', 'Leo']) await T.locator('.session-people .person', { hasText: n }).locator('.ptask', { hasText: /^Task 2$/ }).waitFor({ timeout: 10000 }).catch(async () => { throw Error(`${n} is on task 2; People says: ${await T.locator('.session-people').innerText()}`); });
    // Who needs you comes first, in words, and Seen takes it away on the learner's side too.
    await leo.getByRole('button', { name: /^I’m stuck/ }).click(); await mia.getByRole('button', { name: 'Hand up' }).click();
    const asks = T.locator('.session-people .person');
    for (const [n, who, word] of [[0, 'Mia', 'Hand up'], [1, 'Leo', 'Stuck']]) await asks.nth(n).filter({ hasText: who }).locator('.psig', { hasText: word }).waitFor({ timeout: 10000 }).catch(async () => { throw Error(`${who} should be number ${n + 1} in People with “${word}”: ${await T.locator('.session-people').innerText()}`); });
    await axe(T, 'Teach live, People with a hand up and someone stuck', A11Y_FOUND);
    for (const who of ['Mia', 'Leo']) await T.getByRole('button', { name: new RegExp(`^Seen, ${who}`) }).click();
    await T.waitForFunction(() => !document.querySelector('.psig')); await mia.getByRole('button', { name: 'Hand up' }).waitFor();
    await T.locator('.live-panel').getByRole('tab', { name: 'Task', exact: true }).click(); await main('Partners');
    await way('Whole class');
    for (const p of [mia, leo]) await p.locator('.task-frame').getByText(/Card A 1/).first().waitFor();

    // A message to the class is there at once, not a minute or two later.
    const told = await T.evaluate(async (c) => { const { postAnnouncement } = await import('/src/lib/announce.ts'); await postAnnouncement(c, { text: 'You have two minutes left.', to: 'all', chime: false }); return Date.now(); }, classId);
    for (const p of [mia, leo]) { const card = p.locator('.news', { hasText: 'You have two minutes left.' }); await card.waitFor({ timeout: 10000 }).catch(() => { throw Error(`A message to the class wasn’t there ${Math.round((Date.now() - told) / 1000)} seconds later.`); }); await card.getByRole('button', { name: 'Got it' }).click(); await card.waitFor({ state: 'detached' }); }

    // The lesson ends: a learner with no answers of their own keeps what the class wrote.
    await box(leo, 0).click(); await leo.keyboard.type('went'); await has(T, 0, 'went', 'The teacher should see Leo’s answer.');
    await T.getByRole('button', { name: 'End the lesson' }).first().click();
    await T.getByRole('dialog').getByRole('button', { name: /^End/ }).first().click();
    await leo.waitForFunction(() => !document.querySelector('.cp-faces'));
    await has(leo, 0, 'went', 'Leo should keep what the class wrote.');
    for (const p of [mia, leo]) await p.close();
    return s;
  },
  'Teach live: you see what the others in your copy point at and click, and never another group’s, another version’s or a test’s': async b => {
    const s = await session(b);
    await pointingLive(s, BASE, { axe: (p, name) => axe(p, name, A11Y_FOUND) });
    return s;
  },
  ...Object.fromEntries(Object.entries({ ...miniJourneys, ...classicJourneys, ...moreJourneys, ...sharedWorkJourneys }).map(([name, run]) => [name, async b => { const s = await session(b); await run(s, BASE); return s; }])),
  'A lesson file taught live: the class screens, with a lesson code, guests, copies, a game, checking, the end and its history': async b => { const s = await session(b); await teachFile(s, BASE, { axe: (p, name) => axe(p, name, A11Y_FOUND) }); return s; },
  'A Resource Hub activity taught live: copied to My Files, then the same class screens': async b => { const s = await session(b); await teachFromHub(s, BASE); return s; },
  'A lesson file taught live is in no list of classes, search or admin page': async b => { const s = await session(b, { owner: true }); await sessionInNoList(s, BASE); return s; },
  'Teach live: every communicative activity fits its frame, with who is playing and what to do beside it': async b => {
    const s = await session(b);
    const demo = await s.p.evaluate(async () => {
      const d = JSON.parse(localStorage.mockdemo), store = JSON.parse(localStorage.mockfs);
      const fsm = await import('/test/mock/firestore.ts');
      const { addTask } = await import('/src/lib/tasks.ts');
      const { communicativeFixture } = await import('/test/communicative-fixtures.ts');
      const { OFFERED_KINDS, ACTIVITY_LABELS } = await import('/src/communicative/model.ts');
      const prefix = `classes/${d.classId}/items/${d.itemId}/tasks/`;
      for (const k of Object.keys(store)) if (k.startsWith(prefix)) await fsm.deleteDoc(fsm.doc({}, k));
      d.kinds = [];
      // The board game has its own journey (below); the timer is a tool, not an activity.
      for (const [n, kind] of OFFERED_KINDS.filter(k => k !== 'board' && k !== 'speaking').entries()) {
        const node = communicativeFixture(kind); node.attrs.id = 'all-' + kind; delete node.attrs.settings?.mode;
        await addTask(d.classId, d.itemId, n, 'task', { title: `Fits: ${ACTIVITY_LABELS[kind]}`, instructions: 'Work together.', content: { type: 'doc', content: [node] } });
        d.kinds.push({ kind, title: `Fits: ${ACTIVITY_LABELS[kind]}` });
      }
      return d;
    });
    if (demo.kinds.length < 20) throw Error(`Expected every offered kind, found ${demo.kinds.length}.`);
    // The games are drawn at their plainest, as in their own journeys: this one is about what fits, and a busy machine has no graphics card.
    await s.p.context().addInitScript(() => { window.__miniQuality = 0; });
    const learner = await s.p.context().newPage();
    await learner.goto(`${BASE}/dev.html?as=Mia`);
    await learner.waitForFunction(() => { if (!window.__mockDone) return false; return sessionStorage.getItem('mockuid') !== 'teacher1'; });
    await s.p.setViewportSize({ width: 1440, height: 900 }); await learner.setViewportSize({ width: 1440, height: 900 });
    await s.p.goto(`${BASE}/class/${demo.classId}/lesson/${demo.itemId}?as=teacher`);
    await learner.goto(`${BASE}/learn/${demo.itemId}?as=Mia`);
    await s.p.locator('.mode-btn').click();
    await s.p.getByRole('menuitemradio', { name: /Teaching/ }).click();
    await s.p.getByRole('group', { name: 'Teaching tools' }).waitFor();
    // What must hold for every kind: nothing scrolls, nothing a learner reads is under 14 px, none of the old
    // head, turn strip or score strip is drawn, and a learner has the side: players, what to do, the main action.
    const faults = (page, kind, who) => page.evaluate(({ kind, who }) => {
      const out = [], ca = document.querySelector('.ca-kind-' + kind) ?? document.querySelector('.frame-body .ca, .frame-body .cal-pair');
      if (!ca) return ['no activity on the screen'];
      for (let el = ca.parentElement; el; el = el.parentElement) {
        const cs = getComputedStyle(el), over = el.scrollHeight - el.clientHeight;
        if ((/(auto|scroll)/.test(cs.overflowY) || el === document.documentElement) && over > 1) out.push(`${(typeof el.className === 'string' && el.className) || el.tagName} scrolls by ${over} px`);
      }
      for (const el of ca.querySelectorAll('*')) {
        const cs = getComputedStyle(el);
        if (/(auto|scroll)/.test(cs.overflowY) && el.scrollHeight - el.clientHeight > 1) out.push(`${String(el.className).split(' ')[0]} scrolls inside the activity`);
      }
      for (const old of ['.ca-run', '.ca-turn', '.ca-head', '.ca-rooms', '.ca-share-screen', '.ca-player', '.ca-players', '.tq-board']) if (document.querySelector('.frame ' + old)) out.push(`the old ${old} is still drawn`);
      // Where an activity shows a page at a time, a page ends between rows: no word, button or square is in two pieces.
      for (const el of ca.querySelectorAll('.fb-paged .fb-inner *')) {
        if (el.children.length || el.closest('svg') || !el.textContent.trim() || getComputedStyle(el).display === 'inline') continue;
        const rects = el.getClientRects();
        if (rects.length > 1 && [...rects].reduce((a, r) => a + r.height, 0) < 160) { out.push(`“${el.textContent.trim().slice(0, 20)}” is cut in two at a page end`); break; }
      }
      if ((document.querySelector('.frame')?.innerText ?? '').includes('Teacher view')) out.push('“Teacher view” is still on the screen');
      for (const el of ca.querySelectorAll('*')) {
        if (![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) || el.closest('.sr-only, [hidden], svg')) continue;
        const cs = getComputedStyle(el), r = el.getBoundingClientRect();
        if (cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0 && parseFloat(cs.fontSize) * (parseFloat(cs.zoom) || 1) < 13.9) out.push(`“${el.textContent.trim().slice(0, 20)}” is ${cs.fontSize}`);
      }
      const frame = ca.closest('.frame-body')?.getBoundingClientRect(), box = ca.getBoundingClientRect();
      if (frame && box.bottom > frame.bottom + 1) out.push(`the activity reaches ${Math.round(box.bottom - frame.bottom)} px below its frame`);
      // Go fish, Battleships and Secret picture are played at a table of their own, with the players' names on it.
      const table = ['goFish', 'ships', 'secretPicture'].includes(kind);
      if (who === 'learner' && ca.matches('.ca') && !ca.querySelector(table ? '.gft, .gf, .gg' : '.fb')) out.push('the activity has not started on the learner’s screen');
      if (who === 'learner' && ca.matches('.ca') && !ca.querySelector(table ? '.gft-seats > li, .gg-owner' : '.as-side .pl-row')) out.push('the learner has no side with the players');
      return out;
    }, { kind, who });
    for (const { kind, title } of demo.kinds) {
      await s.p.locator('.task-list .task-row', { hasText: title }).first().click({ timeout: 60000 });
      await learner.locator('button:visible', { hasText: title }).first().click();
      const there = learner.locator(`.ca-kind-${kind}, .cal-pair`).first(), start = s.p.getByRole('button', { name: 'Start the activity', exact: true });
      await Promise.race([there.waitFor({ timeout: 30000 }), start.waitFor({ timeout: 30000 }).then(() => start.click())]).catch(() => {});
      await there.waitFor({ timeout: 30000 });
      await learner.waitForFunction(() => !document.querySelector('.gb-is-opening'), null, { timeout: 15000 }).catch(() => {});
      // The teacher's commands move into the pane as soon as it is ready; if they never do, the check below says so.
      await s.p.waitForFunction(k => !!document.querySelector('.ca-kind-' + k + ', .cal-pair') && !document.querySelector('.frame .ca-run'), kind, { timeout: 15000 }).catch(() => {});
      for (const [w, h] of [[1440, 900], [1280, 720]]) {
        for (const [who, page] of [['teacher', s.p], ['learner', learner]]) {
          await page.setViewportSize({ width: w, height: h });
          await page.waitForTimeout(600);
          // A table with its players is drawn a moment after the activity opens: what is still wrong after ten seconds is a fault.
          let found = await faults(page, kind, who);
          for (let n = 0; found.length && n < 20; n++) { await page.waitForTimeout(500); found = await faults(page, kind, who); }
          if (found.length) throw Error(`${kind}, ${who}, ${w}x${h}: ${found.slice(0, 4).join('; ')}`);
        }
      }
      await s.p.setViewportSize({ width: 1440, height: 900 }); await learner.setViewportSize({ width: 1440, height: 900 });
    }
    await learner.close();
    return s;
  },
  'Teach live: a board game fits its frame on every board, with its controls in the right-hand pane': async b => {
    const s = await session(b);
    // Three shapes are offered. A board saved with a shape from before opens as the nearest one, as it was saved.
    const styles = ['snake', 'ring', 'ladders', 'spiral', 'track', 'circles', 'border'];
    const shapeOf = { snake: 'snake', ring: 'ring', ladders: 'ladders', spiral: 'snake', track: 'ring', circles: 'ring', border: 'ring' };
    const demo = await s.p.evaluate(async styles => {
      const d = JSON.parse(localStorage.mockdemo), store = JSON.parse(localStorage.mockfs);
      const fsm = await import('/test/mock/firestore.ts');
      const { addTask } = await import('/src/lib/tasks.ts');
      const { communicativeFixture } = await import('/test/communicative-fixtures.ts');
      const prefix = `classes/${d.classId}/items/${d.itemId}/tasks/`;
      for (const k of Object.keys(store)) if (k.startsWith(prefix)) await fsm.deleteDoc(fsm.doc({}, k));
      // One learner has chosen a profile picture; the others play with their initial.
      const mia = Object.entries(store).find(([k, v]) => k.startsWith(`classes/${d.classId}/learners/`) && String(v.displayName).startsWith('Mia'));
      await fsm.setDoc(fsm.doc({}, `classes/${d.classId}/avatars/fox`), { uid: mia[1].authUid, name: mia[1].displayName, learnerId: mia[0].split('/').pop() });
      const questions = ['Have you ever missed a train or a bus? What happened?', 'Describe the best meal you’ve had this year.', 'What’s one thing you’ve always wanted to learn?', 'Tell us about a time you got lost.', 'Have you ever met someone famous?', 'What’s the longest journey you’ve ever made?'];
      d.boards = [];
      for (const [n, style] of styles.entries()) {
        const node = communicativeFixture('board'); node.attrs.id = 'fit-' + style; node.attrs.settings = { ...node.attrs.settings, boardStyle: style }; delete node.attrs.settings.mode;
        const originals = node.content;
        node.content = Array.from({ length: 24 }, (_, i) => { const item = structuredClone(originals[i % originals.length]); item.attrs.activityItemId = `fit-${style}-${i}`; item.attrs.special = i === 0 ? 'start' : i === 23 ? 'finish' : i === 7 ? 'back' : i === 13 ? 'again' : i === 18 ? 'miss' : null; if (i === 7) item.attrs.move = 2; item.attrs.title = i === 0 ? 'Start' : i === 23 ? 'Finish' : i === 7 ? 'Go back 2' : i === 13 ? 'Roll again' : i === 18 ? 'Miss a turn' : questions[i % questions.length]; return item; });
        const id = await addTask(d.classId, d.itemId, n, 'task', { title: `Board ${style}`, instructions: 'Roll and move.', content: { type: 'doc', content: [node] } });
        await fsm.updateDoc(fsm.doc({}, prefix + id), { interaction: 'class' });
        d.boards.push({ style, taskId: id });
      }
      return d;
    }, styles);
    const learner = await s.p.context().newPage();
    await learner.goto(`${BASE}/dev.html?as=Mia`);
    await learner.waitForFunction(() => { if (!window.__mockDone) return false; return !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')); });
    await s.p.setViewportSize({ width: 1440, height: 900 }); await learner.setViewportSize({ width: 1440, height: 900 });
    await s.p.goto(`${BASE}/class/${demo.classId}/lesson/${demo.itemId}?as=teacher`);
    await learner.goto(`${BASE}/learn/${demo.itemId}?as=Mia`);
    await s.p.locator('.mode-btn').click();
    await s.p.getByRole('menuitemradio', { name: /Teaching/ }).click();
    // What must hold on a screen with a board game on it: nothing scrolls, nothing readable is under 14 px (the words on the
    // squares, which the card shows large, 12 px),
    // and none of the strips that used to stand above the board is there.
    const faults = page => page.evaluate(() => {
      const out = [], ca = document.querySelector('.ca-kind-board');
      if (!ca) return ['no board game on the screen'];
      for (let el = ca.parentElement; el; el = el.parentElement) {
        const cs = getComputedStyle(el), over = el.scrollHeight - el.clientHeight;
        if ((/(auto|scroll)/.test(cs.overflowY) || el === document.documentElement) && over > 1) out.push(`${el.className || el.tagName} scrolls by ${over} px`);
      }
      for (const old of ['.ca-run', '.ca-turn', '.ca-head', '.ca-rooms', '.ca-share-screen', '.ca-player', '.ca-move-rule', '.ca-move-result', '.bp-pawn']) if (document.querySelector(old)) out.push(`the old ${old} is still drawn`);
      const words = (document.querySelector('.frame')?.innerText ?? '') + (document.querySelector('.frame-foot')?.innerText ?? '');
      for (const old of ['Teacher view', 'Share screen with class', 'Learner’s screen', 'View room', 'Roll the die. Move', 'You rolled', '’s turn', 'click a question to show its answer']) if (words.includes(old)) out.push(`“${old}” is still on the screen`);
      for (const el of ca.querySelectorAll('*')) {
        if (![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) || el.closest('.sr-only, [hidden]')) continue;
        const cs = getComputedStyle(el), r = el.getBoundingClientRect();
        if (cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && parseFloat(cs.fontSize) < (el.closest('[data-sq] .ca-sq-text') ? 12 : 14)) out.push(`“${el.textContent.trim().slice(0, 20)}” is ${cs.fontSize}`);
      }
      const stage = ca.querySelector('.ca-board-stage'), board = ca.querySelector('.bg-board')?.getBoundingClientRect(), side = ca.querySelector('.as-side')?.getBoundingClientRect();
      if (!side || !board) out.push('the board has no side beside it');
      else if (innerWidth >= 760 && (Math.abs(side.height - board.height) > 2 || side.left < board.right)) out.push('the side is not beside the board at the board’s height');
      if (stage?.dataset.words === 'full') for (const t of stage.querySelectorAll('[data-sq] .ca-sq-text:not(.sf-text)')) if (t.scrollHeight > t.clientHeight + 1 || t.scrollWidth > t.clientWidth + 1) out.push(`square text is cut off: ${t.textContent.slice(0, 20)}`);
      const pieces = [...ca.querySelectorAll('.bp-pawns .plp')];
      if (!pieces.length) out.push('no pieces on the board');
      for (const piece of pieces) { const r = piece.getBoundingClientRect(); if (Math.abs(r.width - r.height) > 1 || r.width < 28) out.push('a piece is not a circle of 28 px or more'); }
      // A piece has a place of its own: it never lies on a square's number or words.
      const read = [];
      for (const el of stage?.querySelectorAll('[data-sq] :is(.ca-sq-n, .ca-sq-text, .sf-word)') ?? []) {
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || el.closest('.sr-only')) continue;
        for (const n of el.childNodes) if (n.nodeType === 3 && n.textContent.trim()) { const range = document.createRange(); range.selectNodeContents(n); for (const r of range.getClientRects()) if (r.width > 0) read.push({ r, text: n.textContent.trim().slice(0, 16) }); }
      }
      for (const piece of pieces) {
        const p = piece.getBoundingClientRect(), cx = p.left + p.width / 2, cy = p.top + p.height / 2, rad = p.width / 2 - 1;
        for (const { r, text } of read) { const dx = Math.max(r.left - cx, 0, cx - r.right), dy = Math.max(r.top + 2 - cy, 0, cy - (r.bottom - 2)); if (Math.hypot(dx, dy) < rad) { out.push(`a piece lies on “${text}”`); break; } }
      }
      if ((ca.querySelector('.prc-card .prc-kicker')?.textContent ?? '').includes('Square') && !ca.querySelector('.prc-card .prc-num .sr-only')) out.push('the question card still says “Square”');
      return out;
    });
    for (const { style, taskId } of demo.boards) {
      for (const page of [s.p, learner]) await page.locator('button:visible', { hasText: `Board ${style}` }).first().click();
      await see(s.p, '.ca-live-host .ca-kind-board .bg-board [data-sq]', `the ${style} board in Teach live`, 30000);
      await see(learner, '.ca-kind-board .bg-board [data-sq]', `the ${style} board on the learner’s screen`, 30000);
      for (const [who, page] of [['teacher', s.p], ['learner', learner]]) {
        // The board before this one may still be going away: what is judged is the one that stays.
        await page.waitForFunction((shape) => { const all = document.querySelectorAll('.ca-kind-board .ca-board-wrap'); return all.length === 1 && all[0].classList.contains('bg-' + shape); }, shapeOf[style], { timeout: 15000 }).catch(() => {});
        await page.locator('.ca-kind-board .ca-board-wrap').first().waitFor({ state: 'attached' });
        const shown = await page.evaluate(() => { const wrap = document.querySelector('.ca-kind-board .ca-board-wrap'); return { shape: [...wrap.classList].find(c => /^bg-./.test(c))?.slice(3), squares: wrap.querySelectorAll('[data-sq]').length, words: wrap.closest('.ca').textContent }; });
        if (shown.shape !== shapeOf[style] || shown.squares !== 24) throw Error(`${style}, ${who}: it should open as ${shapeOf[style]} with its 24 squares, and showed ${JSON.stringify({ shape: shown.shape, squares: shown.squares })}.`);
      }
      const saved = await s.p.evaluate(id => { const d = JSON.parse(localStorage.mockdemo), task = Object.entries(JSON.parse(localStorage.mockfs)).filter(([k]) => k.includes(id) && !k.includes('/activities/')).map(([, v]) => v); const text = JSON.stringify(task).replace(/\\"/g, '"'); return { style: /"boardStyle":"([a-z]+)"/.exec(text)?.[1], titles: (text.match(/"title":"[^"]+"/g) ?? []).length }; }, taskId);
      if (saved.style !== style || saved.titles < 5) throw Error(`${style}: the saved board should keep its own shape name and words, and has ${JSON.stringify(saved)}.`);
      // The controls are in the right-hand pane: the header with its commands, and the players as a list.
      const pane = s.p.locator('.live-panel .lr');
      await see(s.p, '.live-panel .lr .lr-head', 'the activity’s header in the right-hand pane');
      if (await pane.locator('.lr-row').count() < 2) throw Error(`${style}: the pane should list the players.`);
      if (style === 'snake') {
        await pane.getByRole('button', { name: 'Activity commands' }).click();
        for (const name of ['Reset', 'End']) await s.p.getByRole('menuitem', { name, exact: true }).waitFor();
        await s.p.keyboard.press('Escape');
        await pane.locator('.lr-row').first().click();
        await pane.getByRole('button', { name: 'Show this screen to the class', exact: true }).waitFor();
        await pane.locator('.lr-row').first().click();
        // With the pane closed nothing takes its place above the board, and the pane opens again with its commands.
        await s.p.getByRole('button', { name: 'Hide the live answers', exact: true }).click();
        await pane.waitFor({ state: 'hidden' });
        if (await s.p.locator('.ca-run').count()) throw Error('Closing the pane put its commands above the board.');
        await s.p.getByRole('button', { name: 'Show the live answers', exact: true }).click();
        await pane.getByRole('button', { name: 'Activity commands' }).waitFor();
        // The die is the button. The piece moves, its square is marked and the card shows the square's words.
        const at = () => s.p.evaluate(d => Object.values(JSON.parse(localStorage.mockfs)[`classes/${d.classId}/activities/${d.taskId}_fit-snake/rooms/class`].state.positions).reduce((a, n) => a + n, 0), { classId: demo.classId, taskId });
        const before = await at();
        await s.p.locator('.ca-kind-board .as-side .bp-die').click();
        await s.p.waitForFunction(() => !!document.querySelector('.ca-kind-board .ca-sq.landed'), null, { timeout: 15000 });
        if (await at() <= before) throw Error('Rolling the die did not move a piece.');
        await learner.waitForFunction(() => !!document.querySelector('.ca-kind-board .ca-sq.landed') && (document.querySelector('.ca-kind-board .prc-card .prc-text')?.textContent ?? '').trim().length > 0, null, { timeout: 15000 });
        // Mia chose a picture: it is her piece on the board, in the players row and in the teacher's list.
        for (const [page, where] of [[learner, '.bp-pawns'], [learner, '.pl-row'], [s.p, '.live-panel .lr-list']]) if (!await page.locator(`${where} .plp svg, ${where} .plp img`).count()) throw Error(`Mia’s profile picture is missing in ${where}.`);
      }
      if (style === 'ladders') {
        // A roll onto the foot of a ladder: once the pieces have settled, the teacher's list, both boards and the
        // question card all show the square at the top of the ladder.
        const jump = await s.p.evaluate(async ({ classId, itemId, taskId }) => {
          const [{ runCommunicativeActivity }, { adminDb }, model] = await Promise.all([import('/functions/communicative/service.js'), import('/test/mock/quiz-admin.ts'), import('/src/communicative/model.ts')]);
          const state = JSON.parse(localStorage.mockfs)[`classes/${classId}/activities/${taskId}_fit-ladders/rooms/class`].state, jumps = model.boardJumps(24);
          const from = Number(Object.keys(jumps).find(k => Number(k) >= 1 && Number(k) <= 6 && jumps[k] > Number(k))), who = state.people[state.turn % state.people.length];
          if (!from || Object.values(state.positions).some(n => n > 0)) return { error: `no ladder within one roll of Start, or the game has moved: ${JSON.stringify(jumps)}` };
          // The service rolls its own die. For this one roll it is given the number that lands on the ladder.
          const real = crypto.getRandomValues;
          crypto.getRandomValues = buffer => { buffer[0] = from - 1; return buffer; };
          try { await runCommunicativeActivity(adminDb, { uid: 'teacher1', token: {} }, { classId, itemId, taskId, activityId: 'fit-ladders', op: 'command', roomId: 'class', expectedSeq: state.seq, command: { type: 'roll', die: from } }); }
          finally { crypto.getRandomValues = real; }
          const after = JSON.parse(localStorage.mockfs)[`classes/${classId}/activities/${taskId}_fit-ladders/rooms/class`].state;
          if (after.die !== from || after.positions[who.id] !== jumps[from]) return { error: `a roll of ${from} from Start should climb the ladder to square ${jumps[from] + 1}: die ${after.die}, now on square ${after.positions[who.id] + 1}` };
          return { name: who.name, square: jumps[from] + 1 };
        }, { classId: demo.classId, itemId: demo.itemId, taskId });
        if (jump.error) throw Error(jump.error);
        const seen = page => page.evaluate(name => {
          const first = name.split(' ')[0], num = t => Number((/(\d+)\s*$/.exec(t ?? '') ?? [])[1]);
          const piece = [...document.querySelectorAll('.ca-kind-board .bp-pawns .plp')].find(p => (p.getAttribute('title') ?? '').startsWith(name));
          const row = [...document.querySelectorAll('.live-panel .lr-row')].find(r => r.textContent.includes(first));
          return { piece: num(piece?.getAttribute('title')), card: num(document.querySelector('.ca-kind-board .prc-card .prc-num')?.textContent), ...(row ? { list: num(row.textContent) } : {}) };
        }, jump.name);
        let last = {};
        for (let n = 0; n < 60; n++) { last = { teacher: await seen(s.p), learner: await seen(learner) }; if ([last.teacher.piece, last.teacher.card, last.teacher.list, last.learner.piece, last.learner.card].every(v => v === jump.square)) break; await s.p.waitForTimeout(250); }
        if (![last.teacher.piece, last.teacher.card, last.teacher.list, last.learner.piece, last.learner.card].every(v => v === jump.square)) throw Error(`After a ladder to square ${jump.square}, the list, the boards and the card should agree, and show ${JSON.stringify(last)}.`);
      }
      for (const [w, h] of [[1440, 900], [1280, 720]]) {
        for (const [who, page] of [['teacher', s.p], ['learner', learner]]) {
          await page.setViewportSize({ width: w, height: h });
          await page.waitForTimeout(700);
          const found = await faults(page);
          if (found.length) throw Error(`${style}, ${who}, ${w}x${h}: ${found.slice(0, 4).join('; ')}`);
        }
      }
      await s.p.setViewportSize({ width: 1440, height: 900 }); await learner.setViewportSize({ width: 1440, height: 900 });
    }
    await learner.close();
    return s;
  },
  // Owner, December: cue cards and spot the difference always have an A and a B; the timer is a tool of its
  // own; case conference is no longer offered but an older one still works.
  'Cue cards start with one card and spot the difference with A and B, and each partner gets a different version': async b => {
    const s = await session(b);
    await s.p.setViewportSize({ width: 1440, height: 900 });
    const demo = await s.p.evaluate(async () => {
      const d = JSON.parse(localStorage.mockdemo);
      const { addTask } = await import('/src/lib/tasks.ts');
      d.taskId = await addTask(d.classId, d.itemId, 196, 'task', { title: 'Two versions', content: { type: 'doc', content: [{ type: 'paragraph' }] } });
      return d;
    });
    await s.p.goto(`${BASE}/class/${demo.classId}/lesson/${demo.itemId}`);
    await s.p.getByRole('button', { name: 'Two versions', exact: false }).first().click();
    await s.p.locator('.frame-body .ProseMirror').first().waitFor();
    await s.p.waitForFunction(() => !document.body.textContent.includes('One moment'));
    // Let the lesson finish loading before typing, as a teacher would.
    await s.p.waitForTimeout(1500);
    const atEnd = async () => { await s.p.evaluate(() => { const e = document.querySelector('.frame-body .ProseMirror').editor; e.chain().insertContentAt(e.state.doc.content.size, { type: 'paragraph' }).focus('end').run(); }); await s.p.waitForFunction(() => document.querySelector('.frame-body .ProseMirror').editor.view.hasFocus()); };
    const nodes = () => s.p.evaluate(() => { const out = []; document.querySelector('.frame-body .ProseMirror').editor.state.doc.descendants(n => { if (n.type.name === 'communicativeActivity') out.push({ kind: n.attrs.kind, cards: n.childCount }); }); return out; });
    const add = async name => {
      const before = await s.p.locator('.ca-editor-node').count();
      if (await s.p.locator('.lesson-task-surface:not(.is-editing)').count()) await s.p.getByRole('button', { name: 'Edit task', exact: true }).click();
      await s.p.locator('.lesson-task-surface.is-editing').waitFor();
      await atEnd();
      await s.p.keyboard.type('/' + name);
      await s.p.locator('#slash-list').getByText(name, { exact: true }).last().click();
      await s.p.waitForFunction(n => document.querySelectorAll('.ca-editor-node').length > n, before);
    };
    // The older Cue cards element is not offered: “/cue cards” gives one row, the communicative activity.
    if (await s.p.locator('.lesson-task-surface:not(.is-editing)').count()) await s.p.getByRole('button', { name: 'Edit task', exact: true }).click();
    await atEnd();
    await s.p.keyboard.type('/cue cards');
    await s.p.locator('#slash-list').getByText('Cue cards', { exact: true }).first().waitFor();
    const rows = await s.p.locator('#slash-list').getByText('Cue cards', { exact: true }).count();
    if (rows !== 1) throw Error(`“/cue cards” should offer Cue cards once, not ${rows} times.`);
    if (await s.p.locator('#slash-list').getByText(/Case conference|Role cards/).count()) throw Error('The “/” menu still offers an old name or a case conference.');
    await s.p.locator('#slash-list').getByText('Cue cards', { exact: true }).click();
    await s.p.locator('.ca-editor-node').first().waitFor();
    let made = await nodes();
    if (made.length !== 1 || made[0].kind !== 'cue' || made[0].cards !== 1) throw Error(`New cue cards should start with one card, the same for everyone: ${JSON.stringify(made)}`);
    // Open the activity: one card with no letter, and it says what adding a version does.
    const cue = s.p.locator('.ca-editor-node').first();
    await cue.click();
    const host = s.p.locator('.ca-editor-node, .el-panel');
    await host.getByText('One card, the same for everyone.', { exact: false }).first().waitFor();
    if (await host.getByText('This activity needs at least two versions.', { exact: false }).count()) throw Error('Cue cards no longer need two versions.');
    // “Add a version” makes card B: the cards are lettered A and B, and each learner in a group gets a different one.
    await host.getByRole('button', { name: 'Add a version', exact: true }).first().click();
    await host.getByText('each learner in a group gets a different card', { exact: false }).first().waitFor();
    made = await nodes();
    if (made[0].cards !== 2) throw Error(`“Add a version” should make card B: ${JSON.stringify(made)}`);
    // The cards are listed in the edit window (“See all 2 cards as a list”).
    { const toggle = s.p.locator('.el-win .ca-panel-list .el-more-toggle'); if (await toggle.count() && await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click(); }
    // The list is a window of its own, opened from the tab.
    const listed = s.p.locator('.ca-editor-node, .ca-list-win');
    await listed.locator('.ig-num, .cv-n').first().waitFor();
    const letters = await listed.locator('.ig-num, .cv-n').allInnerTexts();
    if (letters.slice(0, 2).join('') !== 'AB') throw Error(`The two cards should be lettered A and B: ${JSON.stringify(letters)}`);
    // Card A starts as a filled example (src/communicative/examples.ts); empty it, so its grey example text shows too.
    await s.p.evaluate(() => {
      const e = document.querySelector('.frame-body .ProseMirror').editor;
      e.commands.command(({ tr, state }) => {
        state.doc.descendants((n, pos) => {
          if (n.type.name !== 'communicativeActivity') return true;
          const card = n.child(0), blank = state.schema.nodes.pickCard.create({ id: card.attrs.id }, state.schema.nodes.paragraph.create());
          tr.replaceWith(pos + 1, pos + 1 + card.nodeSize, blank);
          return false;
        });
        return true;
      });
    });
    await s.p.waitForTimeout(300);
    // The grey example text fits its cell, and rows A and B show it alike.
    const examples = await listed.locator('.ig-row:not(.ig-head)').evaluateAll(rows => rows.slice(0, 2).map(row => [...row.querySelectorAll('p.is-editor-empty, input[placeholder]')].map(el => { const text = el.getAttribute('data-placeholder') ?? el.getAttribute('placeholder') ?? ''; const probe = document.createElement('span'); probe.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;font:' + getComputedStyle(el, el.tagName === 'P' ? '::before' : '::placeholder').font; probe.textContent = text; document.body.append(probe); const fits = probe.offsetWidth <= el.clientWidth + 1; probe.remove(); return { text, fits }; })));
    if (examples.length < 2 || JSON.stringify(examples[0].map(e => e.text)) !== JSON.stringify(examples[1].map(e => e.text)) || !examples[0].some(e => e.text)) throw Error(`Rows A and B should show the same example text: ${JSON.stringify(examples)}`);
    const cut = examples.flat().filter(e => e.text && !e.fits);
    if (cut.length) throw Error(`Example text is cut off: ${JSON.stringify(cut)}`);
    if (process.env.SHOT_DIR) await s.p.screenshot({ path: `${process.env.SHOT_DIR}/kinds-cue-editor.png` });
    if (await s.p.locator('.ca-list-win').count()) { await s.p.locator('.ca-list-win').getByRole('button', { name: 'Done', exact: true }).click(); await s.p.locator('.ca-list-win').waitFor({ state: 'detached' }); }
    await s.p.keyboard.press('Escape');
    await add('Spot the difference');
    made = await nodes();
    if (made.length !== 2 || made[1].kind !== 'spot' || made[1].cards !== 2) throw Error(`A new spot the difference should start with pictures A and B: ${JSON.stringify(made)}`);
    await s.p.locator('.ca-editor-node').nth(1).click();
    await s.p.getByRole('region', { name: 'The differences', exact: true }).waitFor();
    // Its two pictures are named as the learners' versions are: Picture A and Picture B, never Card 1 and Card 2.
    // The version switcher chooses whose picture is on show and edited: Learner A’s, then Learner B’s.
    const showHalf = async l => {
      await s.p.locator('.task-row.half-row', { hasText: `Learner ${l}` }).first().getByRole('button').click();
      if (await s.p.locator('.lesson-task-surface:not(.is-editing)').count()) await s.p.getByRole('button', { name: 'Edit task', exact: true }).click();
      await s.p.locator(`.ca-editor-node[data-half="${l}"]:visible`).click();
      await s.p.getByRole('region', { name: 'The differences', exact: true }).waitFor();
    };
    await showHalf('A');
    const pictures = l => s.p.getByRole('region', { name: `Learner ${l}’s picture`, exact: true });
    if (!(await pictures('A').innerText()).includes('Picture A')) throw Error('Learner A of spot the difference should show “Picture A”.');
    await showHalf('B');
    const spotText = await pictures('B').innerText();
    if (!spotText.includes('Picture B')) throw Error('Learner B of spot the difference should show “Picture B”.');
    if (/card [12]\b/i.test(spotText)) throw Error('Spot the difference still says Card 1 or Card 2.');
    const tags = await s.p.locator('.ca-editor-node').nth(1).locator('.pick-card-n').evaluateAll(els => els.map(el => getComputedStyle(el, '::before').content));
    if (!tags.length || tags.some(t => !/^"Picture /.test(t))) throw Error(`Spot the difference pictures are tagged ${JSON.stringify(tags)}.`);
    if (process.env.SHOT_DIR) await s.p.screenshot({ path: `${process.env.SHOT_DIR}/kinds-spot-editor.png` });
    await s.p.keyboard.press('Escape');
    await s.p.waitForTimeout(2500);
    // The task pane: partners always get a different one. It is said, not offered as a choice.
    await s.p.goto(`${BASE}/class/${demo.classId}/lesson/${demo.itemId}`);
    await s.p.getByRole('button', { name: 'Two versions', exact: false }).first().click();
    await see(s.p, '.task-pane', 'the task pane');
    const pane = s.p.locator('.task-pane');
    await pane.getByText('Different versions', { exact: false }).first().waitFor();
    await pane.getByText('Each partner gets a different card, so they have to talk to finish.', { exact: false }).first().waitFor();
    if (await pane.getByText('Same version', { exact: false }).count()) throw Error('Cue cards and spot the difference should not offer “Same version”.');
    if (process.env.SHOT_DIR) await s.p.screenshot({ path: `${process.env.SHOT_DIR}/kinds-cue-pane.png` });
    return s;
  },
  'The timer is a tool of its own: outside Communicative activities, no Interaction, and it runs live by itself': async b => {
    const s = await session(b);
    await s.p.setViewportSize({ width: 1440, height: 900 });
    const demo = await s.p.evaluate(async () => {
      const d = JSON.parse(localStorage.mockdemo);
      const { addTask } = await import('/src/lib/tasks.ts');
      d.taskId = await addTask(d.classId, d.itemId, 197, 'task', { title: 'Timed task', content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Talk about your weekend.' }] }] } });
      return d;
    });
    await s.p.goto(`${BASE}/class/${demo.classId}/lesson/${demo.itemId}`);
    await s.p.getByRole('button', { name: 'Timed task', exact: false }).first().click();
    await s.p.locator('.frame-body .ProseMirror').first().waitFor();
    await s.p.waitForFunction(() => !document.body.textContent.includes('One moment'));
    // Let the lesson finish loading before typing, as a teacher would.
    await s.p.waitForTimeout(1500);
    if (await s.p.locator('.lesson-task-surface:not(.is-editing)').count()) await s.p.getByRole('button', { name: 'Edit task', exact: true }).click();
    await s.p.locator('.lesson-task-surface.is-editing').waitFor();
    await s.p.evaluate(() => { const e = document.querySelector('.frame-body .ProseMirror').editor; e.chain().insertContentAt(e.state.doc.content.size, { type: 'paragraph' }).focus('end').run(); });
    // The cursor goes in a moment later: a teacher types once it is there.
    await s.p.waitForFunction(() => !!document.activeElement?.closest('.frame-body .ProseMirror'));
    // Found by teachers' words, under its own name.
    for (const word of ['stopwatch', 'countdown']) {
      await s.p.keyboard.type('/' + word);
      await s.p.locator('#slash-list').getByText('Timer', { exact: true }).first().waitFor({ timeout: 15000 }).catch(async e => { throw Error(`“/${word}” did not find Timer: ${await s.p.locator('#slash-list').innerText().catch(() => 'no list')} :: ${e.message.slice(0, 80)}`); });
      for (let i = 0; i <= word.length; i++) await s.p.keyboard.press('Backspace');
    }
    await s.p.keyboard.type('/timer');
    await s.p.locator('#slash-list').getByText('Timer', { exact: true }).first().click();
    await s.p.locator('.ca-editor-node').first().waitFor();
    const kind = await s.p.evaluate(() => { let k = ''; document.querySelector('.frame-body .ProseMirror').editor.state.doc.descendants(n => { if (n.type.name === 'communicativeActivity') k = n.attrs.kind; }); return k; });
    if (kind !== 'speaking') throw Error(`“/timer” should add the timer, not ${kind}.`);
    await s.p.keyboard.press('Escape');
    // The Add window: a card called Timer, not among the communicative activities.
    await s.p.evaluate(() => { const e = document.querySelector('.frame-body .ProseMirror').editor; e.chain().insertContentAt(e.state.doc.content.size, { type: 'paragraph' }).focus('end').run(); });
    await s.p.keyboard.type('/');
    await s.p.locator('#slash-list').waitFor();
    await s.p.keyboard.press('Escape');
    await s.p.waitForTimeout(2500);
    // The task pane has nothing to say about a timer: no Interaction and no version choice.
    await s.p.goto(`${BASE}/class/${demo.classId}/lesson/${demo.itemId}`);
    await s.p.getByRole('button', { name: 'Timed task', exact: false }).first().click();
    await s.p.locator('.ca-timer, .ca-timer-only, .ca-editor-node').first().waitFor();
    for (const word of ['Interaction', 'Different versions', 'Same version']) if (await s.p.locator('.task-pane').getByText(word, { exact: false }).count()) throw Error(`A task with only a timer should not show “${word}”.`);
    // Live: just the timer and its own controls. No game box, players row or progress list, and no run on the server.
    await s.p.goto(`${BASE}/class/${demo.classId}/lesson/${demo.itemId}?as=teacher`);
    await s.p.getByRole('button', { name: 'Timed task', exact: false }).first().click();
    await s.p.locator('.mode-btn').click();
    await s.p.getByRole('menuitemradio', { name: /Teaching/ }).click();
    // A task with questions counts learners in three boxes, and no label runs out of its box.
    await s.p.getByRole('button', { name: 'Practice', exact: false }).first().click();
    await see(s.p, '.lp-status', 'the counts for a task with questions', 30000);
    const spill = await s.p.locator('.lp-stat').evaluateAll(els => els.filter(el => el.scrollWidth > el.clientWidth + 1 || [...el.children].some(c => c.getBoundingClientRect().right > el.getBoundingClientRect().right + 0.5)).map(el => el.textContent));
    if (spill.length) throw Error(`These counts run out of their boxes: ${JSON.stringify(spill)}`);
    if (process.env.SHOT_DIR) await s.p.screenshot({ path: `${process.env.SHOT_DIR}/kinds-live-counts.png` });
    await s.p.getByRole('button', { name: 'Timed task', exact: false }).first().click();
    await see(s.p, '.ca-timer-only, .ca-inline', 'the timer in Teach live', 30000);
    const timer = s.p.locator('.ca-timer-only, .ca-inline').first();
    for (const gone of ['.gbx', '.ca-frame', '.ca-players', '.ca-progress', '.ca-stage-main']) if (await s.p.locator(gone).count()) throw Error(`The timer should stand alone in Teach live; found ${gone}.`);
    const face = () => timer.locator('[role="timer"]').first().innerText();
    const before = await face();
    await timer.getByRole('button', { name: /^Start/ }).first().click();
    await s.p.waitForFunction(({ sel, was }) => { const el = document.querySelector(sel)?.querySelector('[role="timer"]'); return !!el && el.textContent !== was; }, { sel: '.ca-timer-only, .ca-inline', was: before }, { timeout: 8000 });
    // Nothing to answer, so the side of the screen counts no one.
    if (await s.p.locator('.lp-status').count()) throw Error('A task with nothing to answer should not show Handed in, Working and Not started.');
    if (process.env.SHOT_DIR) await s.p.screenshot({ path: `${process.env.SHOT_DIR}/kinds-timer-live.png` });
    const runs = await s.p.evaluate(d => Object.keys(JSON.parse(localStorage.mockfs)).filter(k => k.startsWith(`classes/${d.classId}/activities/${d.taskId}_`)).length, demo);
    if (runs) throw Error('A timer should not start an activity run for the class.');
    return s;
  },
  'An older case conference still opens, plays and prints, and is no longer offered': async b => {
    const s = await session(b);
    await s.p.setViewportSize({ width: 1440, height: 900 });
    const demo = await s.p.evaluate(async () => {
      const d = JSON.parse(localStorage.mockdemo);
      const { addTask } = await import('/src/lib/tasks.ts');
      const { communicativeFixture } = await import('/test/communicative-fixtures.ts');
      const old = communicativeFixture('caseConference'); old.attrs.id = 'old-case';
      d.taskId = await addTask(d.classId, d.itemId, 198, 'task', { title: 'Older case', content: { type: 'doc', content: [old] } });
      return d;
    });
    await s.p.goto(`${BASE}/class/${demo.classId}/lesson/${demo.itemId}`);
    await s.p.getByRole('button', { name: 'Older case', exact: false }).first().click();
    await s.p.locator('.ca-editor-node, .ca-rest').first().click();
    await see(s.p, '.ca-editor-node', 'the older case conference in the editor');
    await s.p.locator('.ca-editor-node, .el-panel').getByText('This activity is no longer offered. It still works in this lesson.', { exact: true }).first().waitFor();
    if (process.env.SHOT_DIR) await s.p.screenshot({ path: `${process.env.SHOT_DIR}/kinds-case-editor.png` });
    await s.p.keyboard.press('Escape');
    // Not offered: the “/” menu finds nothing by its name.
    if (await s.p.locator('.lesson-task-surface:not(.is-editing)').count()) await s.p.getByRole('button', { name: 'Edit task', exact: true }).click();
    await s.p.evaluate(() => { const e = document.querySelector('.frame-body .ProseMirror').editor; e.chain().insertContentAt(e.state.doc.content.size, { type: 'paragraph' }).focus('end').run(); });
    await s.p.keyboard.type('/case conference');
    await s.p.waitForTimeout(600);
    if (await s.p.locator('#slash-list').getByText('Case conference', { exact: true }).count()) throw Error('The “/” menu still offers a case conference.');
    for (let i = 0; i < 17; i++) await s.p.keyboard.press('Backspace');
    await s.p.waitForTimeout(2500);
    // It is kept in the saved task, and it prints its evidence sheet and role cards.
    const sheet = await s.p.evaluate(async d => {
      const fs = JSON.parse(localStorage.mockfs), prefix = `classes/${d.classId}/items/${d.itemId}/tasks/${d.taskId}`;
      const saved = Object.entries(fs).filter(([k]) => k.startsWith(prefix)).some(([, v]) => JSON.stringify(v).includes('caseConference'));
      const { flattenTask } = await import('/src/lib/worksheet.ts'), { worksheetHtml } = await import('/src/lib/worksheetHtml.ts'), { communicativeFixture } = await import('/test/communicative-fixtures.ts');
      const html = worksheetHtml('Older case', [{ kind: 'task', task: flattenTask({ title: 'Older case', instructions: '', content: { type: 'doc', content: [communicativeFixture('caseConference')] } }) }], { media: {}, header: true, key: false, paper: 'A4', columns: 1, accent: '#5b8881', className: 'Demo class', level: 'B1' });
      return { saved, paper: /pa-pair-evidence|pa-pair-record/.test(html) };
    }, demo);
    if (!sheet.saved) throw Error('The older case conference was not kept in the saved task.');
    if (!sheet.paper) throw Error('The older case conference no longer prints its paper.');
    // It plays: live, it starts for its groups as before.
    await s.p.goto(`${BASE}/class/${demo.classId}/lesson/${demo.itemId}?as=teacher`);
    await s.p.getByRole('button', { name: 'Older case', exact: false }).first().click();
    await s.p.locator('.mode-btn').click();
    await s.p.getByRole('menuitemradio', { name: /Teaching/ }).click();
    await see(s.p, '.ca-live-host', 'the older case conference running in Teach live', 30000);
    await s.p.waitForFunction(d => Object.entries(JSON.parse(localStorage.mockfs)).some(([k, v]) => k.startsWith(`classes/${d.classId}/activities/${d.taskId}_old-case/rooms/`) && v?.state?.phase === 'running' && v?.config?.kind === 'caseConference'), demo, { timeout: 30000 });
    if (process.env.SHOT_DIR) await s.p.screenshot({ path: `${process.env.SHOT_DIR}/kinds-case-live.png` });
    return s;
  },
  'PDF: change the page’s own words, undo, download and go back to the original': async b => { const s = await session(b); return editWords(s, BASE, A11Y && axe, A11Y_FOUND); },
  'PDF: two teachers change words at once, and pages turn under them': async b => { const s = await session(b); return editTogether(s, BASE); },
  'PDF: pages whose words can’t be changed say why': async b => { const s = await session(b); return editRefused(s, BASE, A11Y && axe, A11Y_FOUND); },
  'PDF: gaps, the two copies, a header and an exercise on the board; the page never moves': async b => { const s = await session(b); return teacherTools(s, BASE, A11Y && axe, A11Y_FOUND); },
  'PDF: the list shows first pages, and starts a PDF four ways': async b => { const s = await session(b); return pdfList(s, BASE, A11Y && axe, A11Y_FOUND); },
  'PDF: Learner A and Learner B copies, and neither holds the other’s part': async b => { const s = await session(b); return abCopies(s, BASE, A11Y && axe, A11Y_FOUND); },
  'PDF: two pages on a sheet, a booklet and black and white, as they will print': async b => { const s = await session(b); return printSavers(s, BASE, A11Y && axe, A11Y_FOUND); },
  'PDF: a picture and a sound’s QR code on the page, and in the learner’s copy': async b => { const s = await session(b); return pictureAndCode(s, BASE, A11Y && axe, A11Y_FOUND); },
  'PDF: larger print on more pages or on A3, with nothing cut off': async b => { const s = await session(b); return largerPrint(s, BASE, A11Y && axe, A11Y_FOUND); },
  'PDF: a smaller file keeps its words, notes and changes, and the original comes back': async b => { const s = await session(b); return smallerFile(s, BASE, A11Y && axe, A11Y_FOUND); },
  'PDF: words are explained at the foot of the page, or on a page at the end': async b => { const s = await session(b); return explainWords(s, BASE, A11Y && axe, A11Y_FOUND); },
  'PDF: a photo of a page is cleaned up here, and Undo brings it back': async b => { const s = await session(b); return cleanScan(s, BASE, A11Y && axe, A11Y_FOUND); },
  'PDF: a scan is read by itself, and a line of it is changed, found, downloaded and undone': async b => { const s = await session(b); return scanReadAndChanged(s, BASE, A11Y && axe, A11Y_FOUND); },
  'PDF: a phone asks before it reads a scan, a changed scan is turned, and crooked words say why not': async b => { const s = await session(b); return scanEdges(s, BASE); },
  'PDF: the first click on a page leaves it where it is, with every tool': async b => { const s = await session(b); return firstClickStays(s, BASE); },
  'PDF: a text box is seen in the download, where it stands on the page': async b => { const s = await session(b); return boxDrawn(s, BASE); },
  'A task kept in the older text form: its PDF from Organisation Files pastes in': async b => {
    const s = await session(b);
    const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
    const pdf = await PDFDocument.create();
    const page = pdf.addPage([612, 792]);
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    page.drawText('Class worksheet', { x: 52, y: 710, size: 30, font, color: rgb(0.2, 0.3, 0.4) });
    page.drawText('This PDF remains visible to the learner after reload.', { x: 52, y: 665, size: 14, font });
    page.drawRectangle({ x: 52, y: 620, width: 280, height: 20, color: rgb(0.78, 0.36, 0.19) });
    const pdfBytes = await pdf.save();
    const demo = await s.p.evaluate(async ({ base64, bytesLength }) => {
      const d = JSON.parse(localStorage.mockdemo);
      const { addTask } = await import('/src/lib/tasks.ts');
      d.taskId = await addTask(d.classId, d.itemId, 192, 'task', { title: 'PDF picker check', content: { type: 'doc', content: [{ type: 'paragraph' }] } });
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      fs['orgs/suite-org'] = { name: 'Harbour School', plan: 'school', limitGb: 50, adminEmails: ['teacher@example.com'], teachers: { teacher1: { name: 'Arda', email: 'teacher@example.com' } } };
      fs['accounts/teacher1'] = { ...(fs['accounts/teacher1'] ?? {}), org: 'suite-org' };
      fs['sharedFolders/suite-folder'] = { owner: 'teacher1', ownerName: 'Harbour School', name: 'Worksheets', org: 'suite-org', memberIds: [], members: {}, access: { all: 'view', people: {} } };
      fs['sharedDocs/suite-pdf'] = { suiteScriptRef: 'ELTSUITE-0001-0002-0003-0786', owner: 'teacher1', ownerName: 'Arda', title: 'Class worksheet.pdf', kind: 'file', uploadStatus: 'ready', file: { name: 'Class worksheet.pdf', type: 'application/pdf', bytes: bytesLength, parts: 1 }, memberIds: [], members: {}, folder: 'suite-folder' };
      fs['sharedDocs/suite-pdf/blob/p0'] = { part: 0, data: base64 };
      localStorage.setItem('mockfs', JSON.stringify(fs));
      return d;
    }, { base64: Buffer.from(pdfBytes).toString('base64'), bytesLength: pdfBytes.length });
    await s.p.goto(`${BASE}/class/${demo.classId}/lesson/${demo.itemId}?as=teacher`);
    await s.p.getByRole('button', { name: 'PDF picker check', exact: false }).first().click();
    const field = s.p.locator('.task-editor .ProseMirror').first();
    await field.waitFor();
    await pasteInto(field, 'SuiteScript v1\n@pdf("ELTSUITE-0001-0002-0003-0786")');
    // The class gets its own copy, so learners can open it.
    await s.p.waitForFunction(({ classId, itemId, taskId }) => /"(?:src|media)":"/.test(JSON.stringify(JSON.parse(localStorage.getItem('mockfs'))[`classes/${classId}/items/${itemId}/tasks/${taskId}`]?.content ?? {})), demo);
    await s.p.goto(`${BASE}/dev.html?as=Mia`);
    await s.p.waitForFunction(() => !!window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')));
    await s.p.goto(`${BASE}/learn/${demo.itemId}`);
    await s.p.locator('.task-row').last().locator('button').first().click();
    await s.p.waitForFunction(() => {
      const canvas = document.querySelector('.frame-body .pdf-pagewrap canvas');
      return canvas instanceof HTMLCanvasElement && canvas.width > 0 && canvas.height > 0;
    });
    if (await s.p.locator('.frame-body .pdf-err').count()) throw Error('Learner could not open the copied PDF after reload.');
    return s;
  },
  'A task kept in the older text form: its picture from Organisation Files pastes in': async b => {
    const s = await session(b);
    const demo = await s.p.evaluate(async () => {
      const d = JSON.parse(localStorage.mockdemo);
      const { addTask } = await import('/src/lib/tasks.ts');
      d.taskId = await addTask(d.classId, d.itemId, 195, 'task', { title: 'Image picker check', content: { type: 'doc', content: [{ type: 'paragraph' }] } });
      const canvas = document.createElement('canvas'); canvas.width = 64; canvas.height = 48;
      const paint = canvas.getContext('2d'); paint.fillStyle = '#c65a34'; paint.fillRect(0, 0, 64, 48);
      const base64 = canvas.toDataURL('image/png').split(',')[1];
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      fs['orgs/suite-org'] = { name: 'Harbour School', plan: 'school', limitGb: 50, adminEmails: ['teacher@example.com'], teachers: { teacher1: { name: 'Arda', email: 'teacher@example.com' } } };
      fs['accounts/teacher1'] = { ...(fs['accounts/teacher1'] ?? {}), org: 'suite-org' };
      fs['sharedFolders/suite-folder'] = { owner: 'teacher1', ownerName: 'Harbour School', name: 'Pictures', org: 'suite-org', memberIds: [], members: {}, access: { all: 'view', people: {} } };
      fs['sharedDocs/suite-image'] = { suiteScriptRef: 'ELTSUITE-0001-0002-0003-0786', owner: 'teacher1', ownerName: 'Arda', title: 'Front desk.png', kind: 'file', uploadStatus: 'ready', file: { name: 'Front desk.png', type: 'image/png', bytes: atob(base64).length, parts: 1 }, memberIds: [], members: {}, folder: 'suite-folder' };
      fs['sharedDocs/stranger-image'] = { owner: 'teacher2', ownerName: 'Other teacher', title: 'Private staff photo.png', kind: 'file', uploadStatus: 'ready', file: { name: 'Private staff photo.png', type: 'image/png', bytes: atob(base64).length, parts: 1 }, memberIds: [], members: {}, folder: 'suite-folder' };
      fs['sharedDocs/suite-image/blob/p0'] = { part: 0, data: base64 };
      localStorage.setItem('mockfs', JSON.stringify(fs));
      return d;
    });
    await s.p.goto(`${BASE}/class/${demo.classId}/lesson/${demo.itemId}?as=teacher`);
    await s.p.getByRole('button', { name: 'Image picker check', exact: false }).first().click();
    const field = s.p.locator('.task-editor .ProseMirror').first();
    await field.waitFor();
    await pasteInto(field, 'SuiteScript v1\n@image("ELTSUITE-0001-0002-0003-0786")');
    // The class gets its own copy, so learners can open it.
    await s.p.waitForFunction(({ classId, itemId, taskId }) => /"(?:src|media)":"/.test(JSON.stringify(JSON.parse(localStorage.getItem('mockfs'))[`classes/${classId}/items/${itemId}/tasks/${taskId}`]?.content ?? {})), demo);
    await s.p.goto(`${BASE}/dev.html?as=Mia`);
    await s.p.waitForFunction(() => !!window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')));
    await s.p.goto(`${BASE}/learn/${demo.itemId}`);
    await s.p.locator('.task-row').last().locator('button').first().click();
    await s.p.waitForFunction(() => {
      const image = document.querySelector('.frame-body .pic-rendered img');
      return image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0;
    });
    return s;
  },
  'A task kept in the older text form: its recording from Organisation Files pastes in, and plays': async b => {
    const s = await session(b);
    const demo = await s.p.evaluate(async () => {
      const d = JSON.parse(localStorage.mockdemo);
      const { addTask } = await import('/src/lib/tasks.ts');
      d.taskId = await addTask(d.classId, d.itemId, 196, 'task', { title: 'Audio picker check', content: { type: 'doc', content: [{ type: 'paragraph' }] } });
      const rate = 8000, samples = rate * 3;
      const bytes = new Uint8Array(44 + samples * 2), view = new DataView(bytes.buffer);
      const word = (offset, value) => { for (let i = 0; i < value.length; i++) bytes[offset + i] = value.charCodeAt(i); };
      word(0, 'RIFF'); view.setUint32(4, bytes.length - 8, true); word(8, 'WAVE'); word(12, 'fmt ');
      view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
      view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true); view.setUint16(32, 2, true);
      view.setUint16(34, 16, true); word(36, 'data'); view.setUint32(40, samples * 2, true);
      for (let i = 0; i < samples; i++) view.setInt16(44 + i * 2, Math.round(Math.sin(i * 2 * Math.PI * 440 / rate) * 9000), true);
      let binary = ''; for (const byte of bytes) binary += String.fromCharCode(byte);
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      fs['orgs/suite-org'] = { name: 'Harbour School', plan: 'school', limitGb: 50, adminEmails: ['teacher@example.com'], teachers: { teacher1: { name: 'Arda', email: 'teacher@example.com' } } };
      fs['accounts/teacher1'] = { ...(fs['accounts/teacher1'] ?? {}), org: 'suite-org' };
      fs['sharedFolders/suite-folder'] = { owner: 'teacher1', ownerName: 'Harbour School', name: 'Recordings', org: 'suite-org', memberIds: [], members: {}, access: { all: 'view', people: {} } };
      fs['sharedDocs/suite-audio'] = { suiteScriptRef: 'ELTSUITE-0001-0002-0003-0786', owner: 'teacher1', ownerName: 'Arda', title: 'Greeting.wav', kind: 'file', uploadStatus: 'ready', file: { name: 'Greeting.wav', type: 'audio/wav', bytes: bytes.length, parts: 1 }, memberIds: [], members: {}, folder: 'suite-folder' };
      fs['sharedDocs/suite-audio/blob/p0'] = { part: 0, data: btoa(binary) };
      localStorage.setItem('mockfs', JSON.stringify(fs));
      return d;
    });
    await s.p.goto(`${BASE}/class/${demo.classId}/lesson/${demo.itemId}?as=teacher`);
    await s.p.getByRole('button', { name: 'Audio picker check', exact: false }).first().click();
    const field = s.p.locator('.task-editor .ProseMirror').first();
    await field.waitFor();
    await pasteInto(field, 'SuiteScript v1\n@audio("ELTSUITE-0001-0002-0003-0786")');
    // The class gets its own copy, so learners can open it.
    await s.p.waitForFunction(({ classId, itemId, taskId }) => /"(?:src|media)":"/.test(JSON.stringify(JSON.parse(localStorage.getItem('mockfs'))[`classes/${classId}/items/${itemId}/tasks/${taskId}`]?.content ?? {})), demo);
    await s.p.goto(`${BASE}/dev.html?as=Mia`);
    await s.p.waitForFunction(() => !!window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')));
    await s.p.goto(`${BASE}/learn/${demo.itemId}`);
    await s.p.locator('.task-row').last().locator('button').first().click();
    const play = s.p.locator('.frame-body .mp-play').first();
    await play.waitFor();
    await s.p.waitForFunction(() => {
      const control = document.querySelector('.frame-body .mp-play');
      return control instanceof HTMLButtonElement && !control.disabled;
    });
    await play.click();
    await s.p.locator('.frame-body .mp-play[aria-label="Pause"]').waitFor();
    await s.p.waitForFunction(() => {
      const label = document.querySelector('.frame-body .mp-time')?.textContent ?? '';
      return /0:0[1-3]/.test(label);
    });
    return s;
  },
  'A task kept in the older text form: a recording the teacher can’t open is left out, and says why': async b => {
    const s = await session(b);
    const { suiteScriptId } = await import('../functions/suitescript/id.js');
    const hiddenId = suiteScriptId();
    const demo = await s.p.evaluate(async id => {
      const d = JSON.parse(localStorage.mockdemo);
      const { addTask } = await import('/src/lib/tasks.ts');
      d.taskId = await addTask(d.classId, d.itemId, 197, 'task', { title: 'Inaccessible reference check', content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Keep this valid task.' }] }] } });
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      fs['sharedDocs/private-audio'] = { owner: 'teacher2', ownerName: 'Other teacher', title: 'Private recording', kind: 'file', uploadStatus: 'ready', suiteScriptRef: id, file: { name: 'Private.wav', type: 'audio/wav', bytes: 8000, parts: 1 }, memberIds: [], members: {} };
      localStorage.setItem('mockfs', JSON.stringify(fs));
      return d;
    }, hiddenId);
    await s.p.goto(`${BASE}/class/${demo.classId}/lesson/${demo.itemId}?as=teacher`);
    await s.p.getByRole('button', { name: 'Inaccessible reference check', exact: false }).first().click();
    const field = s.p.locator('.task-editor .ProseMirror').first();
    await field.waitFor();
    const stored = () => s.p.evaluate(({ classId, itemId, taskId }) => JSON.stringify(JSON.parse(localStorage.getItem('mockfs'))[`classes/${classId}/items/${itemId}/tasks/${taskId}`]?.content ?? {}), demo), saved = await stored();
    for (const id of [hiddenId, `${hiddenId.slice(0, -1)}${hiddenId.at(-1) === '0' ? '1' : '0'}`]) {
      await pasteInto(field, `SuiteScript v1\n@audio("${id}")`);
      const said = s.p.getByRole('alertdialog').filter({ hasText: 'We couldn’t paste that here.' });
      await said.waitFor();
      await said.getByRole('button').last().click();
      await s.p.waitForTimeout(700);
      if (await stored() !== saved || !saved.includes('Keep this valid task.')) throw Error('A recording the teacher can’t open changed the task.');
    }
    return s;
  },
  'Copy as text works in a Collab document': async b => {
    const s = await session(b);
    const d = await newFile(s, 'Collab document');
    const field = d.locator('.ProseMirror').first();
    await field.waitFor();
    await field.focus();
    await d.evaluate(() => { window.__suiteCopied = ''; navigator.clipboard.writeText = async value => { window.__suiteCopied = value; }; });
    await d.keyboard.type('A sentence.');
    await d.keyboard.press('Control+Shift+C');
    await d.waitForFunction(() => window.__suiteCopied === 'A sentence.');
    return s;
  },
  'Signing out clears the teacher online tab': async b => {
    const s = await session(b);
    await s.p.goto(BASE + '/settings#set-account');
    await s.p.waitForFunction(() => Object.keys(JSON.parse(localStorage.getItem('mockrtdb') || '{}').presence?.teacher1?.c || {}).length > 0);
    await s.p.getByRole('button', { name: 'Sign out', exact: true }).click();
    await s.p.waitForFunction(() => !Object.keys(JSON.parse(localStorage.getItem('mockrtdb') || '{}').presence?.teacher1?.c || {}).length);
    return s;
  },
  'Resource Hub A/B task reorder stays grouped': async b => {
    const s = await session(b);
    const result = await s.p.evaluate(async () => {
      const { reorderSections } = await import('/src/resourceHub/hubEditorData.ts');
      const sections = [
        { id: 'intro' }, { id: 'a', versionGroup: 'ab' }, { id: 'b', versionGroup: 'ab' }, { id: 'outro' },
      ];
      return {
        sameGroup: reorderSections(sections, 'b', 1).map(s => s.id),
        moved: reorderSections(sections, 'b', 4).map(s => s.id),
      };
    });
    if (result.sameGroup.join(',') !== 'intro,a,b,outro' || result.moved.join(',') !== 'intro,outro,a,b') throw Error('A/B drag moved or split its own group: ' + JSON.stringify(result));
    return s;
  },
  'A lesson a colleague shared shows all of it, on a computer and a phone': async (b) => {
    const s = await session(b);
    await s.p.evaluate(() => {
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      const line = (i) => ({ type: 'paragraph', content: [{ type: 'text', text: `Sentence ${i}: we have travelled by train, by bus and on foot.` }] });
      fs['shares/long-lesson'] = { owner: 't-lena', ownerName: 'Lena Park', kind: 'lesson', title: 'Talking about travel', mode: 'people', people: ['teacher1'], src: {}, count: 1, at: Date.now(), updated: Date.now() };
      fs['shares/long-lesson/tasks/t1'] = { order: 0, data: { kind: 'task', title: 'Read about the trip', instructions: '', content: { type: 'doc', content: Array.from({ length: 40 }, (_, i) => line(i + 1)) } } };
      localStorage.setItem('mockfs', JSON.stringify(fs));
    });
    for (const [width, height] of [[1366, 768], [390, 844]]) {
      await s.p.setViewportSize({ width, height });
      await s.p.goto(`${BASE}/s/long-lesson`);
      const last = s.p.getByText('Sentence 40:');
      await last.waitFor({ state: 'attached' });
      const cut = await s.p.locator('.shv .task-frame').evaluate((e) => e.scrollHeight - e.clientHeight);
      if (cut > 1) throw new Error(`A shared lesson is cut off at ${width} px: ${cut} px of it are hidden.`);
      await s.p.mouse.move(width / 2, height / 2);
      await s.p.mouse.wheel(0, 9000);
      await s.p.waitForFunction((e) => { const r = e.getBoundingClientRect(); return r.top > 0 && r.bottom <= innerHeight; }, await last.elementHandle(), { timeout: 8000 })
        .catch(() => { throw new Error(`The end of a shared lesson can’t be reached by scrolling at ${width} px.`); });
    }
    await see(s.p, '.suite-title:has-text("Talking about travel")', 'the name of the lesson');
    // Offline: the message is clear of the bar and its search box.
    await s.p.setViewportSize({ width: 1366, height: 768 });
    await s.ctx.setOffline(true);
    await see(s.p, '.conn-banner:has-text("You’re offline. Your work is kept on this device.")', 'the offline message');
    if (await s.p.evaluate(() => document.querySelector('.conn-banner').getBoundingClientRect().top < document.querySelector('.topbar').getBoundingClientRect().bottom)) throw Error('The offline message covers the top bar');
    await s.ctx.setOffline(false);
    await see(s.p, '.conn-banner:has-text("You’re back online.")', 'back online');
    return s;
  },
  'Search removes edited, deleted and cleared message text': async b => {
    const s = await session(b);
    const chat = { id: 'search-audit', members: ['teacher1', 'teacher2'], names: { teacher1: 'Arda', teacher2: 'Sofia' }, roles: { teacher1: 'teacher', teacher2: 'teacher' }, kind: 'dm', createdBy: 'teacher1', at: Date.now() - 2000, lastAt: Date.now() - 500, last: { id: 'keep', text: 'fennel', name: 'Sofia', by: 'teacher2' } };
    await s.p.evaluate(c => {
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      fs['chats/' + c.id] = c;
      fs['chats/' + c.id + '/msgs/old'] = { by: 'teacher2', name: 'Sofia', role: 'teacher', at: c.at + 100, text: 'amaranth private note' };
      fs['chats/' + c.id + '/msgs/keep'] = { by: 'teacher2', name: 'Sofia', role: 'teacher', at: c.lastAt, text: 'fennel stays until clear' };
      localStorage.setItem('mockfs', JSON.stringify(fs));
    }, chat);
    await s.p.goto(BASE + '/');
    await s.p.evaluate(async c => {
      const { kvSet } = await import('/src/search/kv.ts');
      await kvSet('m:teacher1:' + c.id, { upTo: c.lastAt, rows: [{ id: 'old', at: c.at + 100, text: 'amaranth private note', name: 'Sofia' }] });
    }, chat);
    // Home is a start page: Search is the pill in the middle of the bar.
    await s.p.getByRole('button', { name: 'Search ELT Suite' }).click();
    const q = s.p.getByRole('combobox', { name: 'Search ELT Suite' });
    const message = s.p.locator('.sp-group[aria-label="Messages"] .sp-row');
    await q.fill('amaranth');
    await message.filter({ hasText: 'amaranth' }).waitFor();
    await s.p.evaluate(async c => { const { editMsg } = await import('/src/lib/chat.ts'); await editMsg(c, { id: 'old', by: 'teacher2', at: c.at + 100 }, { text: 'clove revised note' }); }, chat);
    await message.filter({ hasText: 'amaranth' }).waitFor({ state: 'hidden' });
    await q.fill('clove');
    await message.filter({ hasText: 'clove' }).waitFor();
    await s.p.evaluate(async c => { const { deleteMsg } = await import('/src/lib/chat.ts'); await deleteMsg(c, { id: 'old', by: 'teacher2', at: c.at + 100 }); }, chat);
    await message.filter({ hasText: 'clove' }).waitFor({ state: 'hidden' });
    await q.fill('fennel');
    await message.filter({ hasText: 'fennel' }).waitFor();
    await s.p.evaluate(async c => { const { doc, updateDoc } = await import('/test/mock/firestore.ts'); const { db } = await import('/src/lib/firebase.ts'); await updateDoc(doc(db, 'chats', c.id), { 'hidden.teacher1': Date.now() }); }, chat);
    await message.filter({ hasText: 'fennel' }).waitFor({ state: 'hidden' });
    await s.p.waitForTimeout(20);
    await s.p.evaluate(async c => { const { sendMsg } = await import('/src/lib/chat.ts'); await sendMsg(c, { key: 'teacher2', name: 'Sofia', role: 'teacher' }, { text: 'oregano new note' }); }, chat);
    await q.fill('oregano');
    await message.filter({ hasText: 'oregano' }).waitFor();
    await q.fill('fennel');
    if (await message.filter({ hasText: 'fennel' }).count()) throw Error('Cleared message was exposed after a new message reopened the chat');
    return s;
  },
  'Tuesday wishlist: Resources columns, full width and cut move':async b=>{const s=await session(b,{owner:true});await resourcesLayout(s,BASE,axe,A11Y_FOUND);return s;},
  'Tuesday wishlist: Cut in ordinary fields preserves text':async b=>{const s=await session(b,{owner:true});await fieldCut(s,BASE,axe,A11Y_FOUND);return s;},
  'Recording editor: unsaved work is asked about, kept as a draft and offered again':async b=>{const s=await session(b);await neverLost(s,BASE,axe,A11Y_FOUND);return s;},
  'Recording editor: Delete, volume, lines, script, dragging, menus and Ctrl S':async b=>{const s=await session(b);await controlsInReach(s,BASE,axe,A11Y_FOUND);return s;},
  'Recording editor: the whole of an edit from the keyboard':async b=>{const s=await session(b);await keyboardOnly(s,BASE,axe,A11Y_FOUND);return s;},
  'Recording editor: Shift Delete, zoom that keeps its place, and effects to search':async b=>{const s=await session(b);await quickEdits(s,BASE,axe,A11Y_FOUND);return s;},
  'Recording editor: markers and pause points':async b=>{const s=await session(b);await markers(s,BASE,axe,A11Y_FOUND);return s;},
  'A lesson’s player stops at a recording’s pause points, and the QR page doesn’t':async b=>{const s=await session(b);await learnerStops(s,BASE,axe,A11Y_FOUND);return s;},
  'Recording editor: the sound, the script and captions as files':async b=>{const s=await session(b);await downloads(s,BASE,axe,A11Y_FOUND);return s;},
  'Recording editor: even voices and a slower version':async b=>{const s=await session(b);await evenAndSlower(s,BASE,axe,A11Y_FOUND);return s;},
  'Recording editor: gaps to repeat, shorter pauses and music under speech':async b=>{const s=await session(b);await gapsAndMusic(s,BASE,axe,A11Y_FOUND);return s;},
  'Recording editor: noise before and after':async b=>{const s=await session(b);await noiseHeard(s,BASE,axe,A11Y_FOUND);return s;},
  'Recording editor: speech and songs go in at the playhead':async b=>{const s=await session(b);await atThePlayhead(s,BASE,axe,A11Y_FOUND,{review:reviewAi,back:returnDuringAi});return s;},
  'Recording editor: reading from a script on any take, the count-in and the microphone':async b=>{const s=await session(b);await takes(s,BASE,axe,A11Y_FOUND);return s;},
  'Recording editor: replacing a recording that lessons use':async b=>{const s=await session(b);await replacing(s,BASE,axe,A11Y_FOUND);return s;},
  'Media Editor: one list of recordings and videos, with a filter, search, stars, rename and delete':async b=>{const s=await session(b);await oneList(s,BASE,axe,A11Y_FOUND);return s;},
  'Media Editor, video: Save, Save as a new video, leaving asks, and Discard changes':async b=>{const s=await session(b);await saving(s,BASE);return s;},
  'Media Editor, video: every feature, the menus by mouse and keys, and the same parts as a recording':async b=>{const s=await session(b);await features(s,BASE,axe,A11Y_FOUND);return s;},
  'Media Editor, video: a voice-over that can’t be sent is kept, and leaving asks':async b=>{const s=await session(b);await voiceOverKept(s,BASE);return s;},
  'Media Editor, record together: a voice that can’t be sent is kept and sent again, and leaving asks':async b=>{const s=await session(b);await togetherKept(s,BASE);return s;},
  'Media Editor, recording: undo and delete leave a take that is being recorded alone':async b=>{const s=await session(b);await undoWhileRecording(s,BASE);return s;},
  'Media Editor: a lesson’s player opens its speeds on the screen and plays the speed it shows':async b=>{const s=await session(b);await speedPlayed(s,BASE);return s;},
  'Media Editor, video: a voice-over plays the video without its sound and lands on the timeline':async b=>{const s=await session(b);await voiceOver(s,BASE);return s;},
  'Media Editor, video: Finish makes one file in My Files and one download, with captions for learners':async b=>{const s=await session(b);await finishing(s,BASE,axe,A11Y_FOUND);return s;},
  'Media Editor, video: finishing again shows the lessons that use it, and a WebM when the MP4 can’t be made':async b=>{const s=await session(b);await again(s,BASE);return s;},
  'Media Editor, recording: nothing about video in it, and a video dropped there asks':async b=>{const s=await session(b);await onlySound(s,BASE);return s;},
  'Media Editor: New, Home, the shortcuts and My Files all lead to it':async b=>{const s=await session(b);await waysIn(s,BASE,axe,A11Y_FOUND);return s;},
  'Media Editor: every old address opens the same thing':async b=>{const s=await session(b);await oldAddresses(s,BASE);return s;},
  'Media Editor: a lesson’s sound or video block, an old Record together link and a printed QR link':async b=>{const s=await session(b);await inLessons(s,BASE,axe,A11Y_FOUND);return s;},
  'Tuesday wishlist: available inline forms and separate sheets':async b=>{const s=await session(b,{owner:true});await tuesdayForms(s,BASE,newFile,axe,A11Y_FOUND);return s;},
  'Tuesday wishlist: internal document and classroom links persist':async b=>{const s=await session(b,{owner:true});await tuesdayLinks(s,BASE,newFile,axe,A11Y_FOUND);return s;},
  'Document sharing: organisation links, revocation and signed-out return':async b=>{const s=await session(b,{owner:true});await documentSharing(s,BASE,axe,A11Y_FOUND);return s;},
  'Start pages: templates at the top, the same edges at every width, and folded away for good':async b=>{const s=await session(b);return startPagesLook(s,BASE,axe,A11Y_FOUND);},
  'Start pages: recent files, sorting, filtering, cards and the menu, with delete undone':async b=>{const s=await session(b);return startPagesFiles(s,BASE,axe,A11Y_FOUND);},
  'Start pages: every lesson template opens in the lesson editor and on paper':async b=>{const s=await session(b);return startPagesTemplates(s,BASE,axe,A11Y_FOUND,'lessons');},
  'Start pages: every Collab template opens as its preview shows it':async b=>{const s=await session(b);return startPagesTemplates(s,BASE,axe,A11Y_FOUND,'collab');},
  'Start pages: every minigame word set opens ready to play':async b=>{const s=await session(b);return startPagesTemplates(s,BASE,axe,A11Y_FOUND,'minigames');},
  'Minigames: the start page has a tile for every game, word sets to start from, and your own games':async b=>{const s=await session(b);return minigamesHome(s,BASE,axe,A11Y_FOUND);},
  'Minigames: a game’s page, its words and settings, saved on their own, at every size':async b=>{const s=await session(b);return minigameFile(s,BASE,axe,A11Y_FOUND);},
  'Minigames: a link to play without an account, its scores, and its QR code on paper':async b=>{const s=await session(b);return minigameLink(s,BASE,axe,A11Y_FOUND);},
  'Start pages: every page to write on opens as a PDF':async b=>{const s=await session(b);return startPagesTemplates(s,BASE,axe,A11Y_FOUND,'pdf');},
  'Old standalone tasks gone: a lesson task that was linked to one opens with its content in the editor, on paper, in Teaching, as a learner, in a lesson file, in the Resource Hub copy, in a shared copy and from search':async b=>{const s=await session(b);await standaloneLinksGone(s,BASE);return s;},
  'Tuesday latest: document menus, citation style and matching controls':async b=>{const s=await session(b,{owner:true});await documentChrome(s,BASE,newFile,axe,A11Y_FOUND);return s;},
  'Tuesday latest: highlight dialogue authoring, save and learner feedback':async b=>{const s=await session(b);await highlightJourney(s,BASE,axe,A11Y_FOUND);return s;},
  'New task: empty lesson opens a blank editor even with AI enabled':async b=>{
    const s=await session(b);
    await s.p.evaluate(async demo=>{
      const {doc,setDoc,collection,getDocs,deleteDoc}=await import('/test/mock/firestore.ts');
      await setDoc(doc({},'aiPilot','teacher1'),{enabled:true});
      const tasks=await getDocs(collection({},'classes',demo.classId,'items',demo.itemId,'tasks'));
      await Promise.all(tasks.docs.map(t=>deleteDoc(t.ref)));
    },s.demo);
    await s.p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);
    // An empty lesson opens task 1, blank and ready to type in (board 13 C), never the AI window.
    const title=s.p.getByRole('textbox',{name:'Task title',exact:true});
    await title.waitFor();
    await s.p.waitForTimeout(800);
    if(await s.p.getByRole('dialog',{name:/Suggest next task|Make a task with AI/}).count())throw Error('New task opened AI creation');
    if(await title.inputValue()!=='')throw Error('The empty lesson did not open a blank task');
    if(await s.p.locator('.task-list .task-row').count()!==1)throw Error('The empty lesson did not open with one task');
    await title.fill('Manual task regression');await title.blur();
    await s.p.waitForTimeout(1400);await s.p.reload();
    await s.p.getByRole('button',{name:/Manual task regression/}).first().click();
    await title.waitFor();
    if(await title.inputValue()!=='Manual task regression')throw Error('Manual task did not persist');
    return s;
  },
  'New task: blank and import choices remain available before AI starts':async b=>{
    const s=await session(b);
    await s.p.evaluate(async()=>{const {doc,setDoc}=await import('/test/mock/firestore.ts');await setDoc(doc({},'aiPilot','teacher1'),{enabled:true});});
    await s.p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);
    const originalTitle = await s.p.getByRole('textbox',{name:'Task title',exact:true}).inputValue();
    const insert=s.p.locator('.task-insert').last();
    await insert.locator('summary').click();
    const addTask=s.p.getByRole('dialog',{name:'Add a task'});
    await addTask.getByRole('button',{name:'New task',exact:true}).waitFor();
    await addTask.getByRole('tab',{name:'Import a task'}).click();
    await addTask.getByRole('button',{name:'Import a task',exact:true}).waitFor();
    await addTask.getByRole('button',{name:'Cancel',exact:true}).click();
    await openPlanning(s.p);
    await aiJob(s.p,'Make a task with AI').click();
    const dialog=s.p.getByRole('dialog',{name:'Make a task with AI'});
    await dialog.getByRole('button',{name:'Make the task',exact:true}).waitFor();
    if(await dialog.locator('.ai-live, .ai-working').count()||await s.p.getByRole('region',{name:'AI activity'}).getByText('AI is working').count())throw Error('Opening the window started AI without a choice');
    // Closed, nothing is made; a blank task is still one press away in Add a task.
    await dialog.getByRole('button',{name:'Close',exact:true}).click();await dialog.waitFor({state:'detached'});
    await insert.locator('summary').click();await addTask.getByRole('button',{name:'New task',exact:true}).click();
    await s.p.locator('.task-row.on').filter({hasText:'New task'}).waitFor();
    await s.p.waitForFunction(() => document.querySelector('input[aria-label="Task title"]')?.value === 'New task');
    await s.p.waitForTimeout(1000);
    if(await s.p.getByRole('textbox',{name:'Task title',exact:true}).inputValue()!=='New task')throw Error('Previous task title appeared in the new blank task');
    await s.p.reload();
    await s.p.locator('.task-row').filter({hasText:'New task'}).getByRole('button').first().click();
    await s.p.locator('.task-row.on').filter({hasText:'New task'}).waitFor();
    await s.p.getByRole('textbox',{name:'Task title',exact:true}).waitFor();
    if(await s.p.getByRole('textbox',{name:'Task title',exact:true}).inputValue()!=='New task')throw Error('New blank task did not stay blank after reload');
    if(originalTitle==='New task')throw Error('The fixture needs a distinct source task title');
    await s.p.locator('.task-row .task-pick').first().click();
    await s.p.waitForFunction(title=>document.querySelector('input[aria-label="Task title"]')?.value===title,originalTitle);
    await axe(s.p,'Blank task authoring after choosing how to start',A11Y_FOUND);
    return s;
  },
  'Lesson editor: a clicked task shows at once, with no loading veil, and settles in softly':async b=>{
    const s=await session(b);
    await s.p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);
    await s.p.getByRole('textbox',{name:'Task title',exact:true}).waitFor({timeout:60000});
    if(!(await s.p.locator('.task-row .task-pick').first().isVisible()))await s.p.locator('.panel-toggle').first().click();
    // Let the other tasks' keys be read in the background, as they are while a teacher looks at a task.
    await s.p.waitForTimeout(2500);
    // Click to the paint where the clicked task's title is on screen, three times between two tasks.
    const times=[];
    for(const name of ['Notice the rule','Practice','Notice the rule']){
      const r=await s.p.evaluate(name=>new Promise(done=>{
        const pick=[...document.querySelectorAll('.task-row .task-pick')].find(b=>b.textContent.includes(name));
        const t0=performance.now();let veil=false;pick.click();
        const tick=()=>{if(document.querySelector('main.task-frame.is-opening, main.task-frame .frame-veil'))veil=true;
          const t=document.querySelector('main.task-frame input.task-title');
          if(t&&t.value===name)return done({ms:performance.now()-t0,veil});
          if(performance.now()-t0>3000)return done({ms:Infinity,veil});requestAnimationFrame(tick);};
        requestAnimationFrame(tick);}),name);
      if(r.veil)throw Error(`Opening “${name}” showed the loading veil`);
      times.push(Math.round(r.ms));await s.p.waitForTimeout(400);
    }
    const median=[...times].sort((a,b)=>a-b)[1];
    if(median>200)throw Error(`A clicked task took ${median} ms to show its title (${times.join(', ')} ms), not 200 ms or less`);
    // A :has() on no particular element makes the browser restyle the whole page at every change.
    const loose=await s.p.evaluate(()=>{const found=[];const walk=rules=>{for(const r of rules){if(/(^|[\s>+~,])(\*)?:has\(/.test(r.selectorText??''))found.push(r.selectorText);if(r.cssRules?.length)walk(r.cssRules);}};
      for(const sheet of document.styleSheets)walk(sheet.cssRules);return found;});
    if(loose.length)throw Error(`Anchor these :has() rules to a class: ${loose.slice(0,3).join(' | ')}`);
    // The task's content comes in with one short animation, and none for less motion.
    const anim=await s.p.evaluate(()=>new Promise(done=>{const pick=[...document.querySelectorAll('.task-row .task-pick')].find(b=>b.textContent.includes('Practice'));pick.click();
      const t0=performance.now();const look=()=>document.querySelector('main.task-frame input.task-title')?.value==='Practice'||performance.now()-t0>3000?done(document.querySelector('main.task-frame .frame-inner')?.getAnimations().map(a=>a.effect.getTiming().duration)??[]):requestAnimationFrame(look);requestAnimationFrame(look);}));
    if(anim.length!==1||anim[0]!==120)throw Error('The opened task should settle in with one 120 ms animation, not '+JSON.stringify(anim));
    // The animation just measured has to finish first: it was asked for before less motion was.
    await s.p.waitForFunction(()=>!document.querySelector('main.task-frame .frame-inner')?.getAnimations().length);
    await s.p.emulateMedia({reducedMotion:'reduce'});
    const still=await s.p.evaluate(()=>new Promise(done=>{const pick=[...document.querySelectorAll('.task-row .task-pick')].find(b=>b.textContent.includes('Notice the rule'));pick.click();
      requestAnimationFrame(()=>done(document.querySelector('main.task-frame .frame-inner')?.getAnimations().length??0));}));
    if(still)throw Error('With reduced motion the opened task should not animate');
    return s;
  },
  'Lesson editor: visual questions, rich picture descriptions and precise add controls':async b=>{
    const s=await session(b);
    await s.p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);
    // One Add button: questions are the first group in its window, not a second button beside it.
    if(await s.p.locator('.lesson-tools-row').getByRole('button',{name:/^Questions/}).count())throw Error('Questions is a second button for the Add window');
    await s.p.locator('.lesson-tools-row .tb-add').first().click();
    const questions=s.p.getByRole('dialog',{name:'Add to task',exact:true});
    await questions.waitFor();
    const questionSearch=questions.getByRole('searchbox',{name:'Search what you can add',exact:true});
    const qOutline=await questionSearch.evaluate(el=>({width:getComputedStyle(el).outlineWidth,style:getComputedStyle(el).outlineStyle,focus:document.activeElement===el}));
    if(qOutline.style!=='none'||!qOutline.focus)throw Error('The search should have focus, with one focus ring: '+JSON.stringify(qOutline));
    await questions.getByRole('tab',{name:'Questions',exact:true}).click();
    mkdirSync('outputs',{recursive:true});await questions.screenshot({path:'outputs/questions-dropdown-preview.png'});
    if(await questions.getByRole('tab',{name:'Questions',exact:true}).getAttribute('aria-selected')!=='true')throw Error('The Add window did not open Questions');
    const cards=await questions.locator('.add-grid .gallery-cell').count();
    if(cards<6||cards>12)throw Error(`Questions should show up to 12 picture cards, found ${cards}`);
    if(await questions.getByText('Corpus Explorer').count()||await questions.getByText('Spin the wheel').count())throw Error('Non-question tools appear in Questions');
    const card=questions.locator('.add-grid .gallery-cell').first();
    if(!await card.locator('.gallery-pic > *').count())throw Error('Question card has no visual preview');
    await questionSearch.fill('Gap fill');
    await questions.getByRole('option',{name:'Add gap',exact:true}).click();
    await s.p.locator('.task-editor .gap-node').first().waitFor();
    await s.p.locator('.lesson-tools-row .tb-add').first().click();
    const gallery=s.p.getByRole('dialog',{name:'Add to task',exact:true});
    const gallerySearch=gallery.getByRole('searchbox',{name:'Search what you can add',exact:true});
    await gallerySearch.fill('Dialogue');
    await gallery.getByRole('option',{name:/^Add dialogue/}).first().waitFor();
    await gallerySearch.fill('Picture');
    await gallery.getByRole('option',{name:'Add picture',exact:true}).first().click();
    const pictures=s.p.getByRole('dialog',{name:'Add pictures',exact:true});
    await pictures.getByRole('textbox',{name:'Caption'}).fill('The shapes are');
    await pictures.getByRole('tab',{name:'Upload',exact:true}).click();
    await pictures.locator('input[type=file]').setInputFiles('test/fixtures/import-shapes.jpg');
    await pictures.waitFor({state:'detached'});
    const caption=s.p.locator('.task-editor .pic-node .pic-caption').last();
    await caption.getByText('The shapes are').waitFor();
    await caption.click();
    await s.p.keyboard.press('End');await s.p.keyboard.type(' a red circle and');
    if(!(await caption.innerText()).includes('The shapes are a red circle and'))throw Error('Picture description did not stay editable: '+JSON.stringify(await caption.innerText()));
    await s.p.keyboard.press('ControlOrMeta+b');await s.p.keyboard.type(' a blue square');await s.p.keyboard.press('ControlOrMeta+b');
    await caption.locator('strong').filter({hasText:'a blue square'}).waitFor();
    await s.p.locator('.lesson-tools-row .tb-add').first().click();
    const inlineQuestions=s.p.getByRole('dialog',{name:'Add to task',exact:true});
    await inlineQuestions.getByRole('searchbox',{name:'Search what you can add',exact:true}).fill('Gap fill');
    await inlineQuestions.getByRole('option',{name:'Add gap',exact:true}).click();
    await caption.locator('.gap-node').waitFor();
    await s.p.locator('.task-editor .pic-node').last().screenshot({path:'outputs/picture-description-preview.png'});
    await s.p.waitForFunction(()=>JSON.stringify(localStorage.getItem('mockfs')).includes('The shapes are a red circle and'),null,{timeout:30000});
    await s.p.reload();
    await s.p.locator('.task-editor .pic-node .pic-caption').filter({hasText:'The shapes are a red circle and'}).locator('.gap-node').waitFor();
    const insert=s.p.locator('.task-list .task-insert').first();
    await s.p.mouse.move(900,500);
    if(await insert.locator('summary').evaluate(el=>getComputedStyle(el).opacity)!=='0')throw Error('Task plus is visible without hover');
    await insert.hover();
    await s.p.waitForFunction(()=>getComputedStyle(document.querySelector('.task-list .task-insert summary')).opacity==='1');
    const gap=await insert.boundingBox(),firstRow=await s.p.locator('.task-list .task-row').first().boundingBox();
    const endInsert=s.p.locator('.task-list .task-insert').last(),endGap=await endInsert.boundingBox(),lastRow=await s.p.locator('.task-list .task-row').last().boundingBox();
    if(!gap||!firstRow||!endGap||!lastRow||gap.y+gap.height>firstRow.y||endGap.y<lastRow.y+lastRow.height)throw Error('Task insertion guide overlaps a task row');
    const guide=await insert.locator('summary').evaluate(el=>({line:getComputedStyle(el,'::before').height,ring:getComputedStyle(el.querySelector('span')).borderTopWidth}));
    if(parseFloat(guide.line)<2||parseFloat(guide.ring)<2)throw Error('Task insertion guide is too faint: '+JSON.stringify(guide));
    await insert.locator('summary').click();
    const addWindow=s.p.getByRole('dialog',{name:'Add a task'});
    await addWindow.waitFor();
    const actionIcons=await addWindow.locator('.library-task-row').evaluateAll(buttons=>buttons.map(button=>({name:button.textContent,hasIcon:!!button.querySelector('svg *')})));
    if(!actionIcons.length||actionIcons.some(action=>!action.hasIcon))throw Error('Task insertion action has no icon: '+JSON.stringify(actionIcons));
    await addWindow.screenshot({path:'outputs/task-insert-preview.png'});
    await s.p.keyboard.press('Escape');
    if(await s.p.locator('.task-list .task-insert[open]').count()||await addWindow.count())throw Error('Escape did not close the task insertion menu');
    await endInsert.locator('summary').click();
    if(await s.p.locator('.task-list .task-insert[open]').count()!==1||!await endInsert.evaluate(el=>el.open))throw Error('More than one task insertion menu can open');
    await addWindow.getByText('Add at the end',{exact:true}).first().waitFor();
    await s.p.keyboard.press('Escape');
    // Clicking outside the task shows its preview; Edit task returns to the editor.
    await s.p.getByRole('button',{name:'Edit task',exact:true}).click();
    const paragraph=s.p.locator('.task-editor .ProseMirror > p').last();
    await paragraph.hover();
    const line=s.p.getByRole('button',{name:'Add a line below',exact:true});
    await line.waitFor();
    // The + stands under the line's six dots, where the new line goes, never on top of them.
    const aligned=await line.evaluate(el=>{const h=el.parentElement.querySelector('.block-handle');if(!h)return false;const a=el.getBoundingClientRect(),b=h.getBoundingClientRect();return Math.abs(a.left-b.left)<2&&a.top>=b.bottom-1.5;});
    if(!aligned)throw Error('Line plus is not under the block handle');
    const edges=await s.p.evaluate(()=>['.frame-head .instr','.task-editor .ProseMirror > p'].map(q=>{const e=document.querySelector(q);const r=document.createRange();if(e)r.selectNodeContents(e);return e?r.getBoundingClientRect().left:null;}));
    if(edges[0]!==null&&Math.abs(edges[0]-edges[1])>2)throw Error('The task words do not line up with its instruction: '+edges.join(', '));
    const before=await s.p.locator('.task-editor .ProseMirror > p').count();
    await line.click();
    if(await s.p.locator('.task-editor .ProseMirror > p').count()<=before)throw Error('Line plus was not clickable');
    await openPlanning(s.p);
    const widths=await s.p.getByRole('menu',{name:'Tools',exact:true}).locator('.ctx-item').evaluateAll(els=>els.map(el=>Math.round(el.getBoundingClientRect().width)));
    if(widths.length<4||widths.some(w=>Math.abs(w-widths[0])>1))throw Error('Planning menu actions have different widths: '+widths.join(', '));
    await s.p.keyboard.press('Escape');
    await s.p.locator('.mode-btn').click();
    await s.p.getByRole('menuitemradio',{name:/^As a learner/}).click();
    const learnerCaption=s.p.locator('.frame-body .pic-rendered .pic-caption').filter({hasText:'The shapes are a red circle and'});
    await learnerCaption.waitFor();
    await learnerCaption.locator('strong').filter({hasText:'a blue square'}).waitFor();
    await learnerCaption.locator('.gap-wrap').waitFor();
    const digitalCaption=await learnerCaption.evaluate(el=>({height:el.getBoundingClientRect().height,font:parseFloat(getComputedStyle(el).fontSize)}));
    if(digitalCaption.height<18||digitalCaption.font<14)throw Error('Picture description is too small in learner view: '+JSON.stringify(digitalCaption));
    const printed=await s.p.evaluate(async()=>{
      const {flattenTask}=await import('/src/lib/worksheet.ts');
      const {inlineWorksheetHtml}=await import('/src/lib/worksheetHtml.ts');
      const content={type:'doc',content:[{type:'paragraph',content:['Camping holiday','Sea holiday','City break'].map(text=>({type:'picture',attrs:{src:'/test/fixtures/import-shapes.jpg',size:'m',mark:'1'},content:[{type:'text',text,marks:[{type:'bold'}]}]}))}]};
      const html=inlineWorksheetHtml(flattenTask({title:'Pictures',instruction:'Compare.',content}));
      const doc=new DOMParser().parseFromString(html,'text/html');
      return {captions:[...doc.querySelectorAll('.ws-picture-caption')].map(x=>x.textContent),labels:[...doc.querySelectorAll('.pic-label')].map(x=>x.textContent),bold:doc.querySelectorAll('.ws-picture-caption strong,.ws-picture-caption b').length};
    });
    if(printed.captions.join('|')!=='Camping holiday|Sea holiday|City break'||printed.labels.join(',')!=='1,2,3'||printed.bold!==3)throw Error('Printed picture descriptions or numbering lost: '+JSON.stringify(printed));
    await s.p.evaluate(({classId,itemId})=>{
      const fs=JSON.parse(localStorage.getItem('mockfs'));const root='classes/'+classId+'/items/'+itemId+'/tasks/';
      for(const k of Object.keys(fs))if(k.startsWith(root))delete fs[k];
      fs[root+'pictures']={kind:'task',title:'Aligned pictures',instructions:'Compare the pictures.',order:0,content:{type:'doc',content:[{type:'paragraph',content:['Camping holiday','Sea holiday','City break'].map((text,i)=>({type:'picture',attrs:{src:'/test/fixtures/import-shapes.jpg',size:'m',mark:'1',crop:i===1?'0 0 0.5 1':'',ar:i===1?1:1.5},content:[{type:'text',text}]}))}]}};
      localStorage.setItem('mockfs',JSON.stringify(fs));
    },s.demo);
    await s.p.reload();await s.p.locator('.task-editor .pic-label').nth(2).waitFor();
    const labels=await s.p.locator('.task-editor .pic-label').allTextContents();
    if(labels.join(',')!=='1,2,3')throw Error('Editor picture numbers are not sequential: '+labels);
    const tops=await s.p.locator('.task-editor .pic-caption').evaluateAll(xs=>xs.map(x=>x.getBoundingClientRect().top));
    if(Math.max(...tops)-Math.min(...tops)>2)throw Error('Picture descriptions are not aligned: '+tops);
    await s.p.locator('.task-list').first().waitFor().then(()=>s.p.evaluate(()=>(localStorage.setItem('ll.sheetView','1'),window.dispatchEvent(new CustomEvent('elt:lesson-view',{detail:'paper'})))));
    await s.p.locator('.sh-left .sh-hit').first().waitFor();
    const sheetCaptions=await s.p.evaluate(()=>{
      const root=document.querySelector('.sh-left .sh-hit > div')?.shadowRoot;
      return [...(root?.querySelectorAll('.ws-picture-caption')??[])].map(el=>({text:el.textContent,box:el.getBoundingClientRect().toJSON(),style:{color:getComputedStyle(el).color,font:getComputedStyle(el).fontSize}}));
    });
    if(sheetCaptions.map(c=>c.text).join('|')!=='Camping holiday|Sea holiday|City break')throw Error('Picture descriptions are missing from the worksheet: '+JSON.stringify(sheetCaptions));
    if(Math.max(...sheetCaptions.map(c=>c.box.top))-Math.min(...sheetCaptions.map(c=>c.box.top))>2)throw Error('Worksheet picture descriptions are not aligned: '+JSON.stringify(sheetCaptions));
    if(sheetCaptions.some(c=>parseFloat(c.style.font)<16||c.style.color!=='rgb(57, 53, 47)'))throw Error('Worksheet picture descriptions are too faint: '+JSON.stringify(sheetCaptions));
    await s.p.locator('.sh-left').screenshot({path:'outputs/picture-worksheet-preview.png'});
    await s.p.locator('.task-list').first().waitFor().then(()=>s.p.evaluate(()=>(localStorage.setItem('ll.sheetView',''),window.dispatchEvent(new CustomEvent('elt:lesson-view',{detail:'screen'})))));
    await s.p.locator('.task-editor .pic-caption').first().fill('A longer picture description that wraps onto several lines');
    const wrappedTops=await s.p.locator('.task-editor .pic-caption').evaluateAll(xs=>xs.map(x=>x.getBoundingClientRect().top));
    if(Math.max(...wrappedTops)-Math.min(...wrappedTops)>2)throw Error('Wrapped descriptions start at different heights: '+wrappedTops);
    await s.p.locator('.task-list').first().waitFor().then(()=>s.p.evaluate(()=>(localStorage.setItem('ll.sheetView','1'),window.dispatchEvent(new CustomEvent('elt:lesson-view',{detail:'paper'})))));
    const boxes=await s.p.locator('.task-editor .pic-caption').evaluateAll(xs=>xs.map(x=>({caption:x.getBoundingClientRect().toJSON(),wrapper:x.closest('.node-picture').getBoundingClientRect().toJSON()})));
    for(let i=0;i<boxes.length;i++){
      const {caption,wrapper}=boxes[i];
      if(caption.right>wrapper.right+2||caption.left<wrapper.left-2)throw Error('Caption overflows its picture column: '+JSON.stringify(boxes));
      if(i&&caption.left<boxes[i-1].caption.right-2)throw Error('Adjacent captions overlap: '+JSON.stringify(boxes));
    }
    await axe(s.p,'Visual question and picture editing',A11Y_FOUND);
    return s;
  },
  'Page widths: the same clear space at both sides of every page, and the bar in one place':async b=>{const s=await session(b,{owner:true});return pageWidths(s,BASE);},
  'Suite cohesion: all app headers, menus, light and dark phone layouts': async b=>{const s=await session(b,{owner:true});await suiteCohesionAudit(s,BASE,A11Y_FOUND,axe);return s;},
  'Shared control gallery: states, choices, narrow screens and 200% zoom': async b=>{
    const s=await session(b,{owner:true});await s.p.goto(BASE+'/test/control-gallery.html');
    await s.p.getByRole('heading',{name:'Controls and states'}).waitFor();
    mkdirSync('outputs/ui-ux-brief/control-gallery',{recursive:true});
    for(const width of [320,375,768,1024,1440])for(const theme of ['light','dark']){
      await s.p.setViewportSize({width,height:900});
      await s.p.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
      const overflow=await s.p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
      if(overflow>2)throw Error(`Control gallery overflows ${width}px ${theme} by ${overflow}px`);
      await s.p.screenshot({path:`outputs/ui-ux-brief/control-gallery/${width}-${theme}.png`,fullPage:true});
      if((width===375&&theme==='dark')||(width===1440&&theme==='light'))await axe(s.p,`Control gallery ${width}px ${theme}`,A11Y_FOUND);
    }
    await s.p.setViewportSize({width:768,height:900});
    await s.p.evaluate(()=>document.documentElement.style.zoom='200%');
    const zoomOverflow=await s.p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
    if(zoomOverflow>2)throw Error(`Control gallery overflows at 200% zoom by ${zoomOverflow}px`);
    await s.p.screenshot({path:'outputs/ui-ux-brief/control-gallery/768-zoom-200.png',fullPage:true});
    await s.p.evaluate(()=>document.documentElement.style.zoom='');
    await s.p.getByRole('button',{name:'One option'}).click();
    await s.p.getByRole('option',{name:'Third option'}).click();
    if(!(await s.p.getByRole('button',{name:'One option'}).innerText()).includes('Third option'))throw Error('Shared dropdown did not select an option');
    await s.p.getByRole('button',{name:'Several options'}).click();
    await s.p.getByRole('option',{name:'Speaking'}).click();
    await s.p.keyboard.press('Escape');
    await s.p.getByRole('button',{name:'Several options'}).press('Backspace');
    if((await s.p.getByRole('button',{name:'Several options'}).innerText()).includes('Speaking'))throw Error('Backspace did not remove the last multiselect chip');
    await s.p.getByRole('button',{name:'Several options'}).click();
    await s.p.getByRole('option',{name:'Use any'}).click();
    if(!(await s.p.getByRole('button',{name:'Several options'}).innerText()).includes('Any'))throw Error('Multiselect did not clear its selected values');
    await s.p.keyboard.press('Escape');
    await s.p.getByRole('button',{name:'Large option list'}).click();
    const find=s.p.getByRole('searchbox',{name:'Find in Large option list'});
    await find.fill('Writing');
    await s.p.getByRole('option',{name:'Writing'}).waitFor();
    if(await s.p.getByRole('option',{name:'Reading'}).count())throw Error('Multiselect search did not filter options');
    await axe(s.p,'Searchable multiselect open',A11Y_FOUND);
    await find.fill('unmatched skill');
    await s.p.getByText('Nothing matches.',{exact:true}).waitFor();
    await axe(s.p,'Searchable multiselect no results',A11Y_FOUND);
    await s.p.keyboard.press('Escape');
    await s.p.getByRole('button',{name:'Open dialog'}).click();
    await s.p.getByRole('dialog',{name:'Control example'}).getByRole('button',{name:'Done'}).click();
    await s.p.getByRole('dialog',{name:'Control example'}).waitFor({state:'detached'});
    return s;
  },
  'Each chat window keeps its own size': async b => {
    const s=await session(b,{owner:true});
    await s.p.setViewportSize({width:1600,height:900});
    await s.p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);
    const openChat=async name=>{
      await s.p.locator('.suite-topbar .msgs-btn').click();
      const list=s.p.locator('.dock-pop');
      await list.waitFor();
      const width=await list.locator('.dock-win').evaluate(el=>parseFloat(getComputedStyle(el).width));
      await list.getByRole('searchbox',{name:'Find a person or a group'}).fill(name);
      await list.getByRole('option',{name:new RegExp(name)}).first().click();
      const win=s.p.locator('.dock-bar .dock-win').filter({has:s.p.locator('.dock-title',{hasText:name})});
      await win.waitFor();
      return {win,width};
    };
    const {win:first,width}=await openChat('Mia Chan');
    const firstWidth=await first.evaluate(el=>parseFloat(getComputedStyle(el).width));
    if(Math.abs(firstWidth-width)>1)throw Error(`The chat opened at a different width from the list: ${width}px → ${firstWidth}px`);
    const other=s.demo.pins.find(x=>x.name!=='Mia Chan').name;
    const {win:second}=await openChat(other);
    await s.p.waitForTimeout(500); // Let the opening animation settle before using the corner handle.
    const otherWidth=await second.evaluate(el=>el.getBoundingClientRect().width);
    const corner=await first.locator('.dock-size').boundingBox();
    await s.p.mouse.move(corner.x+8,corner.y+8);
    await s.p.mouse.down();
    await s.p.mouse.move(corner.x-65,corner.y-35,{steps:4});
    await s.p.mouse.up();
    await s.p.waitForTimeout(200);
    const after=await first.evaluate(el=>el.getBoundingClientRect().width);
    if(after<=firstWidth+40)throw Error(`Dragging the corner did not resize the chat: ${firstWidth}px → ${after}px`);
    const otherAfter=await second.evaluate(el=>el.getBoundingClientRect().width);
    if(Math.abs(otherAfter-otherWidth)>1)throw Error(`Resizing one chat also resized the other: ${otherWidth}px → ${otherAfter}px`);
    await first.getByRole('button',{name:'Minimise',exact:true}).click();
    await s.p.getByRole('button',{name:'Open Mia Chan'}).click();
    await first.waitFor();
    await axe(s.p,'Two chats in small windows',A11Y_FOUND);
    // Reply belongs to its own window, whichever stands first on the page: what is written next goes to that person.
    for(const [win,name] of [[second,other],[first,'Mia Chan']]){
      const words=`A note for ${name}`,sent=win.locator('.bub').filter({hasText:words}),box=win.locator('.chat-box .ProseMirror');
      await box.fill(words);
      await win.getByRole('button',{name:'Send',exact:true}).click();
      await sent.waitFor();
      await sent.getByRole('button',{name:'Reply',exact:true}).dispatchEvent('click');
      await win.locator('.chat-replying').filter({hasText:words}).waitFor();
      if(await s.p.locator('.chat-replying').count()!==1)throw Error(`Reply in ${name}’s window should quote the message there only.`);
      await s.p.keyboard.type('My reply');
      if(!await box.evaluate(el=>document.activeElement===el&&el.textContent.trim()==='My reply'))throw Error(`Reply in ${name}’s window put the cursor in another chat.`);
      await win.getByRole('button',{name:'Cancel',exact:true}).click();
      // Cancel takes away the quote, never the words already written.
      await win.locator('.chat-replying').waitFor({state:'detached'});
      if((await box.innerText()).trim()!=='My reply')throw Error(`Cancelling a reply in ${name}’s window lost the words written.`);
      await box.fill('');
    }
    // A window opened from a chat is that chat's alone, over it, and closing it leaves the chat open.
    const mine=second.locator('.bub').filter({hasText:`A note for ${other}`}),emoji=s.p.getByRole('dialog',{name:'Emoji',exact:true});
    await mine.getByRole('button',{name:'React',exact:true}).dispatchEvent('click');
    await mine.getByRole('button',{name:'More emoji',exact:true}).dispatchEvent('click');
    await emoji.waitFor();
    if(!await emoji.evaluate(async el=>{await Promise.all(el.getAnimations().map(a=>a.finished));const r=el.getBoundingClientRect();return [.1,.5,.9].every(y=>el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height*y)));}))throw Error('The emoji window opens behind the small chat window.');
    await s.p.keyboard.press('Escape');
    await emoji.waitFor({state:'detached'});
    await second.locator('.chat-box .ProseMirror').click();
    await s.p.keyboard.type('/picture');
    await s.p.locator('.slash-float').waitFor();
    await s.p.keyboard.press('Enter');
    await s.p.getByRole('dialog',{name:'Add pictures',exact:true}).first().waitFor();
    if(await s.p.locator('.wn').count()!==1)throw Error('Picture in one chat opened a window for another box too.');
    await s.p.keyboard.press('Escape');
    await s.p.locator('.wn').waitFor({state:'detached'});
    if(!await second.isVisible()||!await first.isVisible())throw Error('A window opened from a small chat should leave the chat open.');
    return s;
  },
  'A learner’s tag waits for the teacher, wherever they are': async b => {
    const s=await session(b);
    const tag=(tid,text)=>s.p.evaluate(async({classId,tid,text})=>{
      const {addDoc,collection,doc,serverTimestamp,setDoc}=await import('/test/mock/firestore.ts');
      const now=Date.now();
      await setDoc(doc({},'classes',classId,'threads',tid),{title:`Question ${tid}`,body:text,by:'mia-uid',byName:'Mia',teacher:false,at:now,lastAt:now,replyCount:0,pinned:false,locked:false,hidden:false,approved:true,link:null,reactions:{},mentions:[]});
      await addDoc(collection({},'classes',classId,'notices'),{to:'teacher',fromName:'Mia',fromUid:'mia-uid',what:'in a discussion',text,itemId:'disc',taskId:tid,at:serverTimestamp()});
    },{classId:s.demo.classId,tid,text});
    const cards=s.p.locator('.toasts .toast'),card=text=>cards.filter({hasText:text});
    // They come while no lesson is open, and are still there on another page and after a reload.
    await tag('one','Can you check my answer?');
    await tag('two','Is this sentence right?');
    await s.p.goto(BASE);
    await card('Can you check my answer?').waitFor();
    await s.p.goto(`${BASE}/settings`);
    await card('Is this sentence right?').getByRole('button',{name:'Dismiss'}).click();
    await card('Is this sentence right?').waitFor({state:'detached'});
    // From the class's own page too: the tag opens its discussion.
    await s.p.goto(`${BASE}/class/${s.demo.classId}`);
    await card('Can you check my answer?').getByRole('button',{name:'Go there'}).click();
    await s.p.locator('.thread-title').filter({hasText:'Question one'}).waitFor();
    await s.p.goto(BASE);
    await s.p.locator('.suite-topbar .msgs-btn').waitFor();
    await tag('three','One more question.');
    await card('One more question.').waitFor();
    if(await cards.count()!==1)throw Error('A tag that was opened or dismissed came back.');
    return s;
  },
  'A misspelt word has one right-click menu, with its suggestions first': async (b) => {
    const s = await session(b);
    await s.p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);
    const field = s.p.locator('.task-editor .ProseMirror').first();
    await field.waitFor();
    await field.locator('p').last().click();
    await s.p.keyboard.press('ControlOrMeta+End');
    await s.p.keyboard.press('Enter');
    await s.p.keyboard.press('ControlOrMeta+b');
    await s.p.keyboard.type('Then I deckded to go');
    // Underlined means the dictionary has answered.
    await s.p.waitForFunction(() => [...(CSS.highlights?.get('elt-spelling') ?? [])].some((r) => r.toString() === 'deckded'), null, { timeout: 120000 });
    const rightClick = async () => {
      const at = await s.p.evaluate(() => { const r = [...CSS.highlights.get('elt-spelling')].find((x) => x.toString() === 'deckded').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
      await s.p.mouse.click(at.x, at.y, { button: 'right' });
      await s.p.locator('.editor-ctx .ctx-spell').waitFor();
    };
    await rightClick();
    if (await s.p.locator('[role=menu]:visible').count() !== 1) throw new Error('A misspelt word opened more than one menu.');
    const menu = s.p.locator('.editor-ctx');
    await menu.getByRole('menuitem', { name: /^Copy/ }).first().waitFor();
    if (process.env.SPELLING_SCREENSHOT) await s.p.screenshot({ path: process.env.SPELLING_SCREENSHOT });
    await menu.getByRole('menuitem', { name: 'decided', exact: true }).click();
    await field.locator('strong', { hasText: 'Then I decided to go' }).waitFor();
    if (await s.p.locator('[role=menu]:visible').count()) throw new Error('The menu stayed open after a suggestion was chosen.');
    await s.p.keyboard.press('ControlOrMeta+z');
    await field.locator('strong', { hasText: 'Then I deckded to go' }).waitFor();
    await s.p.waitForFunction(() => [...(CSS.highlights?.get('elt-spelling') ?? [])].some((r) => r.toString() === 'deckded'), null, { timeout: 30000 });
    await rightClick();
    await menu.getByRole('menuitem', { name: /^Ignore/ }).click();
    await s.p.waitForFunction(() => ![...(CSS.highlights?.get('elt-spelling') ?? [])].some((r) => r.toString() === 'deckded'));
    // A plain field has the same: the suggestions are in its own menu.
    const title = s.p.locator('.lesson-title-input, .task-title input, input.task-title, .te-title').first();
    if (await title.count() && await title.evaluate((e) => e.tagName === 'INPUT' && e.spellcheck)) {
      await title.fill('Holidey');
      await s.p.waitForTimeout(2500);
      const box = await title.boundingBox();
      await s.p.mouse.click(box.x + 20, box.y + box.height / 2, { button: 'right' });
      await s.p.locator('.ctx-menu .ctx-spell').getByRole('menuitem', { name: 'Holiday', exact: true }).click();
      if (await title.inputValue() !== 'Holiday') throw new Error('The suggestion did not replace the word in a field: ' + await title.inputValue());
    } else console.log('   no plain title field here');
    return s;
  },
  'Right-click menus: the chosen words stay chosen, instructions are spell-checked, and Print is the lesson’s own': async (b) => {
    const s = await session(b), p = s.p;
    await p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);
    const field = p.locator('.task-editor .ProseMirror').first(), menu = p.locator('.ctx-menu');
    await field.waitFor();
    const rows = () => menu.locator('.ctx-l').allInnerTexts();
    await field.locator('p').last().click(); await p.keyboard.press('ControlOrMeta+End'); await p.keyboard.press('Enter'); await p.keyboard.type('She crossed the wonderful ocean');
    // Esc puts the reader back in the text with the same words chosen, so the next key works on them.
    const at = await p.evaluate(() => { const w = document.createTreeWalker(document.querySelector('.task-editor .ProseMirror'), 4); let n; while ((n = w.nextNode())) { const i = n.data.indexOf('wonderful'); if (i >= 0) { const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + 9); const b = r.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; } } });
    await p.mouse.dblclick(at.x, at.y); await p.mouse.click(at.x, at.y, { button: 'right' }); await menu.waitFor(); await p.keyboard.press('Escape'); await menu.waitFor({ state: 'detached' });
    // The text has the cursor again a moment after the menu has gone.
    await p.waitForFunction(() => document.activeElement?.closest('.task-editor .ProseMirror'), null, { timeout: 5000 });
    await p.keyboard.type('blue');
    if (!(await field.innerText()).includes('She crossed the blue ocean')) throw Error('After Esc the chosen word was not kept: ' + (await field.innerText()).slice(-80));
    // A right-click away from chosen words is about the page, not about them.
    await p.mouse.dblclick(at.x - 60, at.y);
    await p.locator('.suite-topbar').click({ button: 'right', position: { x: 560, y: 4 } }); await menu.waitFor();
    let has = await rows();
    if (has.includes('Copy')) throw Error('Copy was offered away from the chosen words: ' + has.join(', '));
    if (!has.includes('Print…') || has.includes('Print this page')) throw Error('Print is not the lesson’s own: ' + has.join(', '));
    await menu.getByRole('menuitem', { name: /^Print…/ }).click(); await p.getByRole('dialog').filter({ hasText: /Worksheet|Print/ }).first().waitFor(); await p.keyboard.press('Escape');
    // The instruction has the same suggestions as the task's text.
    const instr = p.locator('.instr-editor').first(); await instr.click(); await p.keyboard.press('ControlOrMeta+a'); await p.keyboard.type('Work with a partnr now');
    await p.waitForFunction(() => [...(CSS.highlights?.get('elt-spelling') ?? [])].some((r) => r.toString() === 'partnr'), null, { timeout: 120000 });
    const bad = await p.evaluate(() => { const r = [...CSS.highlights.get('elt-spelling')].find((x) => x.toString() === 'partnr').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    await p.mouse.click(bad.x, bad.y, { button: 'right' }); await menu.locator('.ctx-spell').getByRole('menuitem', { name: 'partner', exact: true }).click();
    if (!/Work with a partner now/.test(await instr.innerText())) throw Error('The suggestion did not go into the instruction: ' + await instr.innerText());
    // Make Version B in the task list makes one version.
    const count = () => p.evaluate(() => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).filter(([k, v]) => k.includes('/tasks/') && v.variant === 'B').length), had = await count();
    await p.locator('.task-row').last().click({ button: 'right' }); await menu.getByRole('menuitem', { name: 'Make Version B' }).click();
    await p.locator('.task-list .task-row:has-text("Version B")').first().waitFor(); await p.waitForTimeout(800);
    if (await count() !== had + 1) throw Error('Make Version B made ' + (await count() - had) + ' versions.');
    // The Paper view: a page break is one step, and Ctrl+Z takes it off again.
    await p.evaluate(() => (localStorage.setItem('ll.sheetView', '1'), window.dispatchEvent(new CustomEvent('elt:lesson-view', { detail: 'paper' }))));
    const block = p.locator('.sh-block.pick').nth(1); await block.waitFor(); await block.click({ button: 'right' }); await menu.waitFor(); has = await rows();
    if (!has.includes('Print…')) throw Error('A task in the Paper view has no Print…: ' + has.join(', '));
    await menu.getByRole('menuitem', { name: /^Start on a new page/ }).click(); await p.locator('.sh-break-chip').first().waitFor(); await p.getByText('Starts on a new page.').waitFor();
    await p.keyboard.press('ControlOrMeta+z'); await p.locator('.sh-break-chip').first().waitFor({ state: 'detached' });
    return s;
  },
  'Right-click menus: the Timetable, the Resource Hub, people, class cards and empty space have their own, and Paste after keeps the question': async (b) => {
    const s = await session(b), p = s.p, menu = p.locator('.ctx-menu');
    const rows = () => menu.locator('.ctx-l').allInnerTexts();
    const same = (have, want, what) => { if (have.join('|') !== want.join('|')) throw Error(`${what}: ${have.join(', ')}. It should be: ${want.join(', ')}`); };
    const open = async (loc, o = {}) => { await loc.click({ button: 'right', ...o }); await menu.waitFor(); return rows(); };
    const choose = (name) => menu.getByRole('menuitem', { name, exact: true }).click();
    const close = async () => { await p.keyboard.press('Escape'); await menu.waitFor({ state: 'detached' }); };
    // The page's own menu: nothing the browser has already.
    await p.goto(`${BASE}/classes`); await p.locator('.ch-card').first().waitFor();
    let has = await open(p.locator('.suite-topbar'), { position: { x: 560, y: 4 } });
    if (has.some((x) => /^(Back|Reload)$/.test(x))) throw Error('The page menu still has Back or Reload: ' + has.join(', '));
    await close();
    // A class card.
    const card = p.locator('.ch-card').first();
    same(await open(card.locator('h2 a')), ['Open', 'Open in a new tab', 'Copy the link', 'Class settings', 'Message the class'], 'A class card');
    await choose('Class settings'); await p.getByRole('dialog').first().waitFor(); await p.keyboard.press('Escape'); await p.getByRole('dialog').first().waitFor({ state: 'detached' });
    await open(card.locator('h2 a')); await choose('Message the class'); await p.waitForURL(/\/people\?.*c=/); await p.locator('.pp-main.is-chat').waitFor();
    // A person in the list: Message and the calls.
    const cls = await p.evaluate(async (d) => { const { addSession } = await import('/src/lib/sessions.ts'); const at = new Date(); at.setHours(10, 0, 0, 0); await addSession({ owner: 'teacher1', ownerName: 'Test teacher', kind: 'class', title: 'Menu lesson', classId: d.classId, itemId: d.itemId, start: at.getTime(), mins: 60, weeks: 1, online: false, live: null }); return d.classId; }, s.demo);
    await p.goto(`${BASE}/people?show=learners`); await p.locator('.pp-row').first().waitFor();
    const fresh = p.locator('.pp-row').filter({ hasText: 'No messages yet' }).first(), who = await fresh.locator('b').innerText();
    same(await open(fresh), ['Message', 'Audio call', 'Video call'], 'A learner in the list');
    await choose('Message'); await p.waitForURL(/[?&]c=/); await p.locator('.chat-head', { hasText: who }).waitFor();
    same(await open(p.locator('.pp-row.on')), ['Open', 'Audio call', 'Video call', 'Delete chat for everyone'], 'Their chat in the list');
    await close();
    // The Timetable: a session, and an empty time.
    await p.goto(`${BASE}/timetable`); const ev = p.locator('.ttb-ev', { hasText: 'Menu lesson' }).first(); await ev.waitFor(); await ev.scrollIntoViewIfNeeded();
    same(await open(ev, { position: { x: 20, y: 12 } }), ['Start teaching', 'Edit', 'Take out'], 'A session');
    if (await p.locator('.ttb-pop').count()) throw Error('A right-click opened the session’s card as well.');
    await choose(/^Edit/); await p.getByRole('dialog').first().waitFor(); await p.keyboard.press('Escape'); await p.getByRole('dialog').first().waitFor({ state: 'detached' });
    const box = await ev.boundingBox();
    await p.mouse.click(box.x + 20, box.y + box.height + 60, { button: 'right' }); await menu.waitFor(); same(await rows(), ['New session here'], 'An empty time');
    await choose('New session here'); await p.locator('.ttb-pop-quick').waitFor(); await p.keyboard.press('Escape'); await p.locator('.ttb-pop-quick').waitFor({ state: 'detached' });
    await open(ev, { position: { x: 20, y: 12 } }); await choose(/^Take out/); await ev.waitFor({ state: 'detached' }); await p.getByRole('button', { name: 'Undo', exact: true }).click(); await ev.waitFor();
    // A Resource Hub card, saved from its menu.
    await p.evaluate(() => { const fs = JSON.parse(localStorage.getItem('mockfs')); fs['resourceHubPublished/hubm'] = { id: 'hubm', resourceType: 'lesson', collectionId: 'upr', number: '', title: 'Talk about plans', summary: 'Plans.', focus: 'going to', level: 'A2', minutes: 30, interaction: 'Pairs', prep: 'None', energy: 2, mode: 'Face-to-face and online', publishedAt: Date.now(), edition: 1, sections: [{ id: 'a', title: 'Talk', audience: 'learner', kind: 'task', instructions: 'Talk.', content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'What are you going to do?' }] }] } }] }; localStorage.setItem('mockfs', JSON.stringify(fs)); });
    await p.goto(`${BASE}/resource-hub`); const hub = p.locator('.hb-card', { hasText: 'Talk about plans' }).first(); await hub.waitFor();
    same(await open(hub), ['Open', 'Save', 'Add to a class…'], 'A Resource Hub card');
    await choose('Save'); await hub.locator('.hb-save-mark.saved').waitFor(); same(await open(hub), ['Open', 'Remove from Saved', 'Add to a class…'], 'A saved card');
    await choose('Add to a class…'); await p.getByRole('dialog').first().waitFor();
    // Empty space in My Files; the rest of the new things are one step in.
    await p.goto(`${BASE}/my-files?show=files`); await p.locator('.ma-files').waitFor(); await p.waitForTimeout(600);
    const empty = async () => { const r = await p.locator('.ma-files').boundingBox(); await p.mouse.click(r.x + r.width / 2, r.y + r.height - 6, { button: 'right' }); await menu.waitFor(); return rows(); };
    has = await empty(); same(has.filter((x) => x !== 'Select all'), ['New folder', 'Upload files…', 'New'], 'Empty space in My Files');
    await choose(/^New$/); await menu.getByRole('menuitem', { name: 'Collab document', exact: true }).waitFor(); if ((await rows()).includes('New folder')) throw Error('New › repeats New folder'); await close();
    // A question in a task: Paste after, and Ctrl+V with it chosen, keep it. One Undo takes the words away.
    await p.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await p.goto(`${BASE}/class/${cls}/lesson/${s.demo.itemId}`);
    const field = p.locator('.task-editor .ProseMirror').first(); await field.waitFor(); await field.locator('p').last().click(); await p.keyboard.press('ControlOrMeta+End');
    for (const how of ['menu', 'keys']) {
      const q = field.locator('[data-node-view-wrapper]').first(), n = await field.locator('[data-node-view-wrapper]').count(), before = await field.innerText();
      await p.evaluate(() => navigator.clipboard.writeText('pasted words'));
      has = await open(q); if (!has.includes('Paste after') || has.includes('Paste')) throw Error('A question has no Paste after: ' + has.join(', '));
      if (how === 'menu') await choose(/^Paste after/); else { await close(); await p.keyboard.press('ControlOrMeta+v'); }
      await field.getByText('pasted words').waitFor();
      if (await field.locator('[data-node-view-wrapper]').count() !== n) throw Error(`Pasting (${how}) took the question away.`);
      await p.keyboard.press('ControlOrMeta+z'); await field.getByText('pasted words').waitFor({ state: 'detached' });
      if (await field.innerText() !== before) throw Error(`One Undo after pasting (${how}) did not leave the task as it was.`);
    }
    // On a phone, a long press opens the same menu, and lifting the finger does nothing more.
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, storageState: await p.context().storageState() }), f = await c.newPage();
    f.on('pageerror', (e) => s.errors.push('phone: ' + e.message));
    await f.addInitScript((x) => { for (const k in x) sessionStorage.setItem(k, x[k]); }, await p.evaluate(() => ({ ...sessionStorage })));
    const cdp = await c.newCDPSession(f), sheet = f.locator('.ctx-menu.ctx-sheet');
    const hold = async (x, y) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await f.waitForTimeout(900); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await f.waitForTimeout(400); return sheet.locator('.ctx-l').allInnerTexts(); };
    await f.goto(`${BASE}/timetable`); const block = f.locator('.ttb-ev', { hasText: 'Menu lesson' }).first(); await block.waitFor(); await block.scrollIntoViewIfNeeded(); await f.waitForTimeout(500);
    const r = await block.boundingBox();
    same(await hold(r.x + 40, r.y + 16), ['Start teaching', 'Edit', 'Take out', 'Cancel'], 'A long press on a session');
    await sheet.getByRole('menuitem', { name: 'Cancel', exact: true }).tap(); await sheet.waitFor({ state: 'detached' });
    same(await hold(r.x + 40, r.y + r.height + 40), ['New session here', 'Cancel'], 'A long press on an empty time');
    if (await f.locator('.ttb-pop').count()) throw Error('Lifting the finger opened something behind the menu.');
    await c.close();
    return s;
  },
  'Words joined by a linking mark, a line break or a gap are checked one by one': async (b) => {
    const s = await session(b);
    await s.p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);
    const field = s.p.locator('.task-editor .ProseMirror').first();
    await field.waitFor();
    await field.locator('p').last().click();
    await s.p.keyboard.press('ControlOrMeta+End');
    await s.p.keyboard.press('Enter');
    const t = (text) => ({ type: 'text', text }), link = (k) => ({ type: 'plink', attrs: { k } });
    await field.evaluate((el, inline) => el.editor.chain().focus().insertContent(inline).run(), [
      t('This is a sample'), link('link'), t('sentence'), link('pause'), t('about'), { type: 'hardBreak' }, t('travel. I am cook'), { type: 'gap', attrs: { answers: ['ing'] } }, t(' at home. '),
    ]);
    await s.p.keyboard.type('Then I deckded to go');
    const wrong = () => [...(CSS.highlights?.get('elt-spelling') ?? [])].map((r) => r.toString());
    await s.p.waitForFunction(() => [...(CSS.highlights?.get('elt-spelling') ?? [])].some((r) => r.toString() === 'deckded'), null, { timeout: 120000 });
    const found = await s.p.evaluate(wrong);
    if (found.join() !== 'deckded') throw new Error('Words spelled correctly are underlined: ' + found.join(', '));
    return s;
  },
  'Collab: every menu of the toolbar opens over the ruler': async (b) => {
    const s = await session(b), p = s.p;
    await p.goto(`${BASE}/my-files`);
    await p.getByText('+ New', { exact: true }).first().click();
    await p.getByRole('menuitem', { name: /^Collab document/ }).first().click(); await p.waitForURL(/\/doc\//);
    await p.waitForFunction(() => document.querySelector('.ProseMirror')?.editor);
    await p.getByRole('menuitem', { name: 'View', exact: true }).click();
    await p.locator('.document-menu-popup').last().getByRole('menuitem', { name: 'Page layout', exact: true }).click(); await p.locator('.document-submenu').first().waitFor();
    await p.locator('.document-menu-popup').last().getByRole('menuitemradio', { name: 'Pages', exact: true }).or(p.locator('.document-menu-popup').last().getByRole('menuitem', { name: 'Pages', exact: true })).click();
    const bar = p.locator('.cd-pagebar').first(), pop = p.locator('.cd-pagebar :is([class$="-pop"], [class*="-pop "], [role=menu], [role=dialog], [role=listbox]):visible, body > :is([role=menu], [role=dialog], [role=listbox]):visible');
    await p.locator('.pg-ruler').waitFor();
    await p.locator('.ProseMirror').first().click();
    let opened = 0;
    const n = await bar.locator('button:visible').count();
    for (let i = 0; i < n; i++) {
      const button = bar.locator('button:visible').nth(i);
      if (await button.isDisabled() || await button.getAttribute('aria-label') === 'Undo' || await button.evaluate((el) => el.matches('.top-fold'))) continue;
      const name = await button.getAttribute('aria-label') ?? await button.innerText();
      await button.click();
      const shown = await pop.first().waitFor({ timeout: 400 }).then(() => true, () => false);
      if (shown) {
        await p.waitForTimeout(250);
        const under = await pop.first().evaluate((el) => {
          const r = el.getBoundingClientRect(), hidden = [];
          for (let x = r.left + 6; x < r.right - 4; x += 12) for (let y = r.top + 6; y < r.bottom - 4; y += 6) { const at = document.elementFromPoint(x, y); if (at?.closest('.pg-ruler')) hidden.push([Math.round(x), Math.round(y)]); }
          return hidden.length;
        });
        if (process.env.RULER_SHOTS) await p.screenshot({ path: `${process.env.RULER_SHOTS}-${String(name).replace(/\W+/g, '-')}.png` });
        if (under) throw new Error(`The ruler covers the menu of “${name}”`);
        opened++;
      }
      await p.keyboard.press('Escape');
      if (await pop.count()) await p.locator('.ProseMirror').first().click({ position: { x: 5, y: 5 } });
    }
    if (opened < 4) throw new Error(`Only ${opened} menus of the toolbar were checked`);
    // Scrolled, none of the page shows above, beside or between the bar, the tools and the ruler; the ruler doesn't move.
    await p.evaluate(() => document.querySelector('.ProseMirror').editor.commands.setContent({ type: 'doc', content: Array.from({ length: 60 }, () => ({ type: 'paragraph', content: [{ type: 'text', text: 'The quick brown fox jumps over the lazy dog. '.repeat(3) }] })) }));
    const top = () => p.evaluate(() => Math.round(document.querySelector('.pg-ruler').getBoundingClientRect().top));
    const through = () => p.evaluate(() => { const end = document.querySelector('.pg-ruler').getBoundingClientRect().bottom, seen = new Set(); for (let y = 1; y < end; y += 1) for (let x = 4; x < innerWidth; x += 24) if (document.elementFromPoint(x, y)?.closest('.pg-paper')) seen.add(y); return [...seen]; });
    await p.evaluate(() => scrollTo(0, 0)); const rest = await top();
    for (const folded of [false, true]) {
      if (folded) await p.getByRole('button', { name: 'Hide the title and menus' }).click();
      await p.evaluate(() => scrollTo(0, 600)); await p.waitForTimeout(150);
      const shows = await through(), at = await top();
      if (shows.length) throw new Error(`The page shows through the tools at ${shows.join(', ')} px${folded ? ', folded' : ''}`);
      if (!folded && at !== rest) throw new Error(`The ruler moves from ${rest} to ${at} px as the page scrolls`);
      if (folded && at > 60) throw new Error(`Folded, the ruler should be right under the tools (${at} px)`);
    }
    await p.reload(); await p.getByRole('button', { name: 'Show the title and menus' }).waitFor();
    if (await p.getByRole('menuitem', { name: 'File', exact: true }).isVisible()) throw new Error('The bar should stay folded after a reload');
    await p.keyboard.press('ControlOrMeta+Shift+f'); await p.getByRole('menuitem', { name: 'File', exact: true }).waitFor();
    // Nothing says Saved. The browser asks before the window closes only while something isn't saved yet.
    const asks = () => p.evaluate(() => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; });
    await p.waitForFunction(() => document.querySelector('.cd-saved')?.dataset.state === 'saved');
    if (await asks()) throw new Error('Closing asks although everything is saved');
    await p.locator('.ProseMirror').first().click(); await p.keyboard.type('Hi');
    if (!await asks()) throw new Error('Closing does not ask while something is not saved yet');
    if (/Saved|Saving/.test(await p.locator('.dp-bar').innerText())) throw new Error('The bar should not say Saved or Saving');
    return s;
  },
  'Class spelling and a saved question exception apply to the learner answer': async b => {
    const s=await session(b,{owner:true});
    await s.p.goto(`${BASE}/class/${s.demo.classId}`);
    await s.p.getByRole('button',{name:'Class actions'}).click();
    await s.p.getByRole('menuitem',{name:'Class settings'}).click();
    const settings=s.p.getByRole('dialog',{name:'Class settings'});
    await settings.getByRole('tab',{name:'Writing'}).click();
    await chooseSelect(s.p, settings.getByRole('button', { name: 'Class spelling spell check' }), 'off');
    await settings.getByRole('button',{name:'Save changes'}).click();
    await s.p.waitForFunction(id=>JSON.parse(localStorage.getItem('mockfs'))['classes/'+id]?.spelling?.enabled===false,s.demo.classId);
    await s.p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);
    await s.p.getByRole('button',{name:/Your experiences/}).click();
    const taskId=await s.p.locator('[data-open-task-id]').getAttribute('data-open-task-id');
    const editor=s.p.locator('.frame-inner .ProseMirror').first();
    await editor.click();
    await s.p.waitForFunction(()=>document.querySelector('.frame-inner .ProseMirror')?.getAttribute('spellcheck')==='true');
    // The spelling row says what the class does; Its own spelling opens the questions.
    const pane=s.p.getByRole('complementary',{name:'Task settings',exact:true});
    await pane.getByRole('button',{name:'Spelling: Spelling isn’t checked',exact:true}).click();
    await pane.getByRole('option',{name:/^Its own spelling/}).click();
    await pane.locator('.tp-spell:has-text("Your class doesn’t check spelling.")').waitFor();
    const exception=s.p.getByRole('checkbox',{name:'Override class spelling for question 1'});
    await exception.check();
    await s.p.waitForFunction(({classId,itemId,taskId})=>JSON.stringify(JSON.parse(localStorage.getItem('mockfs'))[`classes/${classId}/items/${itemId}/tasks/${taskId}`]?.content).includes('"spellingOverride":true'),{...s.demo,taskId});
    await s.p.reload();
    await s.p.getByRole('button',{name:/Your experiences/}).click();
    const savedException=s.p.getByRole('checkbox',{name:'Override class spelling for question 1'});
    if(!await savedException.count())throw Error('Question spelling control disappeared after reload: '+(await s.p.locator('.task-side').innerText()).slice(0,800));
    if(!await savedException.isChecked())throw Error('Question spelling exception was not saved');
    await s.p.goto(`${BASE}/dev.html?as=Mia`);
    await s.p.waitForFunction(()=>{if (!window.__mockDone) return false;const uid=sessionStorage.getItem('mockuid');return !!uid&&JSON.parse(localStorage.getItem('mockfs')||'{}')['users/'+uid]?.displayName?.startsWith('Mia');},null,{timeout:180000});
    await s.p.waitForLoadState('networkidle');
    await s.p.goto(`${BASE}/learn/${s.demo.itemId}?task=${taskId}`);
    const answer=s.p.getByRole('textbox',{name:'Question 1',exact:true});
    await answer.click();
    await s.p.waitForFunction(()=>document.querySelector('[aria-label="Question 1"]')?.getAttribute('spellcheck')==='true');
    if(!await answer.locator('xpath=ancestor::*[@data-spelling-question-override="true"]').count())throw Error('Question exception was not rendered around the learner answer');
    await axe(s.p,'Class spelling and question exception',A11Y_FOUND);
    return s;
  },
  'Learner readiness: cited evidence, insufficient history and saved reports': async(b)=>{
    const s=await session(b,{owner:true});
    await s.p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);
    await openPlanning(s.p);await aiJob(s.p,'How learners are doing…').click();
    let dialog=s.p.getByRole('dialog',{name:'How your learners are doing'});
    await dialog.getByRole('radio',{name:'This task',exact:true}).click();await dialog.getByRole('button',{name:'Check this task',exact:true}).click();await reviewAi(s.p,'How your learners are doing');
    await dialog.getByText('Alex answered two of three assessed items correctly.',{exact:true}).waitFor();
    await dialog.getByText(/We need at least three checked tasks from two lessons to say more/).waitFor();
    await dialog.getByText('See Alex’s answers',{exact:true}).click();
    await dialog.getByText(/No time recorded/).waitFor();
    await dialog.getByRole('radio',{name:'Whole lesson',exact:true}).click();await dialog.getByRole('button',{name:'Check this lesson',exact:true}).click();await reviewAi(s.p,'How your learners are doing');
    await s.p.waitForFunction(()=>Object.keys(JSON.parse(localStorage.getItem('mockfs'))).filter(k=>k.includes('/learningReports/')).length===2);
    await dialog.getByRole('button',{name:'Close',exact:true}).click();
    await s.p.reload();
    await openPlanning(s.p);await aiJob(s.p,'How learners are doing…').click();
    dialog=s.p.getByRole('dialog',{name:'How your learners are doing'});
    await dialog.getByText('Alex answered two of three assessed items correctly.',{exact:true}).waitFor();
    await axe(s.p,'Learner readiness',A11Y_FOUND);return s;
  },
  'Google teachers can add a password without changing their account': async b=>{
    const s=await session(b);
    await s.p.evaluate(()=>{const all=JSON.parse(localStorage.getItem('mockauth'));all.teacher1.providers=['google.com'];delete all.teacher1.password;localStorage.setItem('mockauth',JSON.stringify(all));sessionStorage.setItem('mock-link-recent','1');});
    await s.p.goto(BASE+'/settings#set-sign-in-and-security');await s.p.getByRole('button',{name:'Add a password',exact:true}).click();
    const save=s.p.getByRole('button',{name:'Add password',exact:true});if(await save.isEnabled())throw Error('Empty password accepted');
    await s.p.getByText('Enter a new password with at least 8 characters.',{exact:true}).waitFor();
    await s.p.getByLabel('New password',{exact:true}).fill('Test-only-friday-123');await s.p.getByLabel('New password again',{exact:true}).fill('wrong');
    if(await save.isEnabled())throw Error('Mismatched passwords accepted');
    await s.p.getByLabel('New password again',{exact:true}).fill('Test-only-friday-123');await save.click();
    await s.p.getByRole('button',{name:'Confirm with Google and add password',exact:true}).click();await s.p.getByText(/Password added\. You can now sign in/).waitFor();
    await s.p.reload();await s.p.getByRole('button',{name:'Change password',exact:true}).waitFor();
    const uid=await s.p.evaluate(async()=>{const a=await import('/test/mock/auth.ts');const auth=a.getAuth();await a.signOut(auth);return(await a.signInWithEmailAndPassword(auth,'teacher@example.com','Test-only-friday-123')).user.uid;});if(uid!=='teacher1')throw Error('Password sign-in created a different identity');
    await s.p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);await s.p.getByRole('textbox',{name:'Task title',exact:true}).waitFor();
    await axe(s.p,'Same teacher lesson after password sign-in',A11Y_FOUND);return s;
  },
  'Teaching shortcuts: H hides answers without hiding the task': async (b) => {
    const s = await session(b);
    const taskId = 'shortcut-answer-task';
    await s.p.evaluate(({ classId, itemId, taskId }) => {
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      const root = `classes/${classId}/items/${itemId}/tasks/`;
      for (const key of Object.keys(fs)) if (key.startsWith(root)) delete fs[key];
      fs[root + taskId] = {
        kind: 'task', title: 'Answer shortcut check', instructions: '',
        content: { type: 'doc', content: [{ type: 'paragraph', content: [
          { type: 'text', text: 'I ' }, { type: 'gap', attrs: { id: 'one', answers: [] } }, { type: 'text', text: ' at home.' },
        ] }] },
        order: 0, hidden: false, locked: false,
      };
      fs[root + taskId + '/private/key'] = { one: { kind: 'gap', answers: ['work'] } };
      localStorage.setItem('mockfs', JSON.stringify(fs));
    }, { ...s.demo, taskId });
    await s.p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);
    await s.p.locator('.mode-btn').click();
    await s.p.getByRole('menuitemradio', { name: /Teaching/ }).click();
    const showAll = s.p.getByRole('button', { name: 'Show the answers', exact: true });
    await showAll.waitFor();
    await showAll.click();
    const liveKey = `classes/${s.demo.classId}/live/state`;
    const taskKey = `classes/${s.demo.classId}/items/${s.demo.itemId}/tasks/${taskId}`;
    await s.p.waitForFunction(({ liveKey, taskId }) => JSON.parse(localStorage.getItem('mockfs'))[liveKey]?.revealed?.[taskId] === -1, { liveKey, taskId });
    await s.p.keyboard.press('h');
    await s.p.waitForFunction(({ liveKey, taskId }) => JSON.parse(localStorage.getItem('mockfs'))[liveKey]?.revealed?.[taskId] === 0, { liveKey, taskId });
    if ((await s.p.evaluate((taskKey) => JSON.parse(localStorage.getItem('mockfs'))[taskKey]?.hidden, taskKey)) !== false) throw Error('H hid the task instead of its answers');
    await s.p.keyboard.press('Shift+H');
    await s.p.waitForFunction((taskKey) => JSON.parse(localStorage.getItem('mockfs'))[taskKey]?.hidden === true, taskKey);
    return s;
  },
  'Lesson editor: compact panels and non-overlapping toolbars': async(b)=>{
    const s=await session(b,{owner:true});
    await s.p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);
    await s.p.getByRole('textbox',{name:'Task title',exact:true}).waitFor();
    mkdirSync('outputs/friday',{recursive:true});
    // A task with something to check, so it has task settings (a task with none has no pane and no handle).
    const withSettings=async()=>{await s.p.getByRole('button',{name:/Your experiences/}).click();await s.p.waitForFunction(()=>document.querySelector('[aria-label="Task title"]')?.value==='Your experiences');
      // A task slides 4 px into place as it opens: measure when it has landed.
      await s.p.evaluate(()=>Promise.allSettled(document.getAnimations().filter(a=>a.effect?.getTiming().iterations!==Infinity).map(a=>a.finished)));};
    for(const theme of ['light','dark'])for(const width of [1280,1100,900,785,390]){
      if(width===1280){await s.p.setViewportSize({width,height:900});await s.p.reload();await s.p.getByRole('textbox',{name:'Task title',exact:true}).waitFor();await withSettings();}
      await s.p.setViewportSize({width,height:900});
      await s.p.evaluate(t=>document.documentElement.dataset.theme=t,theme);
      // The instruction has no bar of its own: the lesson's one row of tools acts on it, and writing it never moves the task down.
      const bodyTop=await s.p.evaluate(()=>document.querySelector('.frame-body')?.getBoundingClientRect().top);
      if(width>700){await s.p.getByRole('textbox',{name:'Instruction',exact:true}).click();
      await s.p.locator('.lesson-tools-row .toolbar.tb-field').waitFor({state:'visible'});}
      const layout=await s.p.evaluate(({before,editing})=>{
        const bar=document.querySelector('.lesson-tools-row .toolbar'),body=document.querySelector('.frame-body')?.getBoundingClientRect();
        const headerOffenders=[...document.querySelector('.suite-topbar').children].flatMap(e=>{const r=e.getBoundingClientRect();return r.width&&r.right>innerWidth+1?[`${e.tagName.toLowerCase()}.${String(e.className).replace(/\s+/g,'.')} right=${Math.round(r.right)}`]:[]});
        const barRect=bar?.getBoundingClientRect();
        const moved=!!body&&before!=null&&Math.abs(body.top-before)>1;
        const ownBar=!!document.querySelector('.frame-head .instr-bar');
        const offPage=!!barRect&&(barRect.right>innerWidth+1||barRect.left<-1);
        const noRow=editing&&!bar;
        return {overlap:moved||ownBar||offPage||noRow,moved,ownBar,offPage,noRow,overflow:document.documentElement.scrollWidth>innerWidth+1,headerOverflow:headerOffenders.length>0,headerOffenders};
      },{before:bodyTop,editing:width>700});
      if(layout.overlap||layout.overflow||layout.headerOverflow)throw Error(`Editor layout ${theme} ${width}: ${JSON.stringify(layout)}`);
      if(width>700)await s.p.getByRole('textbox',{name:'Task title',exact:true}).click();
      if(width>700&&!await s.p.locator('.lesson-tools-row .toolbar.tb-field').waitFor({state:'detached',timeout:3000}).then(()=>true,()=>false))throw Error('The row still acts on the instruction after focus left');
      if(width<=1100&&width>700){
        const clipped=await s.p.locator('.panel-toggle').evaluateAll(els=>els.some(el=>{const r=el.getBoundingClientRect();return r.left<0||r.right>innerWidth;}));
        if(clipped)throw Error('Panel handles are clipped by compact gutters');
        await s.p.getByRole('button',{name:'Show the task settings',exact:true}).click();
        const panel=s.p.getByRole('complementary',{name:'Task settings',exact:true});await panel.waitFor({state:'visible'});
        const box=await panel.boundingBox();if(!box||box.y+box.height>892||box.x<0)throw Error(`Settings drawer is clipped ${JSON.stringify(box)}`);
        await panel.getByRole('button',{name:'Close task settings',exact:true}).click();
      }
      await s.p.screenshot({path:`outputs/friday/editor-${theme}-${width}.png`});
    }
    return s;
  },

  // The task pane has no tabs: what it holds follows the place (a lesson taught live, homework, the Paper
  // view) and the task (a question with a correct answer, an activity, versions).
  'Task pane: its parts follow the lesson and the task': async(b)=>{
    const s=await session(b);
    await seedPaneTasks(s.p,s.demo);
    const pane=s.p.getByRole('complementary',{name:'Task settings',exact:true});
    const open=async(id)=>{await s.p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}?task=${id}`);await s.p.locator('.task-list .task-row').first().waitFor();await s.p.locator('.frame-body .ProseMirror').first().waitFor();};
    const sections=()=>pane.locator('[data-setting]').evaluateAll(els=>els.map(e=>e.dataset.setting).join(','));
    // A lesson taught live, Screen view: Teach live, with Interaction then Checking.
    await open('pane-gap');
    await pane.locator('.tp-title:has-text("Teach live")').waitFor();
    if(await sections()!=='who,check,paper')throw Error('A gap task in a live lesson should show Interaction, Checking, then On paper, not '+await sections());
    if(await pane.getByRole('tab').count())throw Error('The task pane still has tabs');
    for(const gone of ['Hide this task','Who sees this','History','Groupings'])if(await pane.getByText(gone,{exact:true}).count())throw Error(`“${gone}” is still in the task pane`);
    await open('pane-board');
    if(await sections()!=='who,paper')throw Error('A board game has nothing to check, so only Interaction: '+await sections());
    await pane.getByRole('heading',{name:'Interaction',exact:true}).waitFor();
    // A task with nothing to check keeps its pane, with how it prints.
    await open('pane-text');
    await pane.getByRole('heading',{name:'On paper',exact:true}).waitFor();
    if(await sections()!=='paper')throw Error('A task with only words has nothing to set but how it prints: '+await sections());
    // What left the pane is in the Teach menu.
    await s.p.getByRole('menubar',{name:'Lesson menus'}).getByRole('menuitem',{name:'Teach',exact:true}).click();
    const teach=s.p.getByRole('menu',{name:'Teach',exact:true});
    for(const row of ['Who sees this…','Make Version B'])await teach.getByRole('menuitem',{name:row,exact:true}).waitFor();
    await teach.getByRole('menuitem',{name:'Who sees this…',exact:true}).click();
    const who=s.p.getByRole('dialog',{name:'Who sees this'});
    await who.getByRole('radio',{name:'Groups',exact:true}).waitFor();
    await axe(s.p,'Who sees this window',A11Y_FOUND);
    await who.getByRole('button',{name:'Done',exact:true}).click();
    // The Paper view: only how the task prints, in the same pane.
    await open('pane-gap');await pane.waitFor();
    await s.p.evaluate(()=>(localStorage.setItem('ll.sheetView','1'),window.dispatchEvent(new CustomEvent('elt:lesson-view',{detail:'paper'}))));
    await pane.locator('[data-setting="who"]').waitFor({state:'detached'});if(await sections()!=='paper')throw Error('The Paper view should show only On paper: '+await sections());
    await s.p.evaluate(()=>(localStorage.setItem('ll.sheetView',''),window.dispatchEvent(new CustomEvent('elt:lesson-view',{detail:'screen'}))));
    await pane.waitFor();
    await axe(s.p,'Task pane: Teach live',A11Y_FOUND);
    // Homework: no Teach live part, only Checking (a board game there has no pane at all).
    await s.p.evaluate(({classId,itemId})=>{const fs=JSON.parse(localStorage.getItem('mockfs'));fs[`classes/${classId}/items/${itemId}`].type='homework';localStorage.setItem('mockfs',JSON.stringify(fs));},s.demo);
    await open('pane-gap');await pane.waitFor();
    if(await pane.locator('.tp-title').count())throw Error('Homework shows a Teach live part');
    if(await sections()!=='check,paper')throw Error('Homework should show Checking only, not '+await sections());
    await open('pane-board');
    await pane.getByRole('heading',{name:'On paper',exact:true}).waitFor();if(await sections()!=='paper')throw Error('Homework shows Interaction for a board game');
    return s;
  },
  'Task pane: Interaction, who works together and versions': async(b)=>{
    const s=await session(b);
    await seedPaneTasks(s.p,s.demo);
    const pane=s.p.getByRole('complementary',{name:'Task settings',exact:true});
    const open=async(id)=>{await s.p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}?task=${id}`);await s.p.locator('.task-list .task-row').first().waitFor();await pane.waitFor();};
    const saved=(id)=>s.p.evaluate(({classId,itemId,id})=>JSON.parse(localStorage.getItem('mockfs'))[`classes/${classId}/items/${itemId}/tasks/${id}`],{...s.demo,id});
    const until=(id,test,what)=>s.p.waitForFunction(({classId,itemId,id,test})=>new Function('t','return '+test)(JSON.parse(localStorage.getItem('mockfs'))[`classes/${classId}/items/${itemId}/tasks/${id}`]),{...s.demo,id,test},{timeout:10000}).catch(()=>{throw Error(what);});
    // Bingo is always played one way: its name and a sentence, no picker.
    await open('pane-bingo');
    await pane.locator('.tp-main:has-text("On their own")').waitFor();
    if(await pane.getByRole('button',{name:/^Interaction:/}).count())throw Error('Bingo offers a choice of interaction');
    // A board game: one list of three ways, the one that makes no sense greyed out with its reason.
    await open('pane-board');
    const picker=pane.getByRole('button',{name:/^Interaction:/});
    if(await picker.getAttribute('aria-haspopup')!=='listbox'||await picker.getAttribute('aria-expanded')!=='false')throw Error('The Interaction picker does not say it opens a list');
    await picker.focus();await s.p.keyboard.press('Enter');
    const list=pane.getByRole('listbox',{name:'Interaction',exact:true});await list.waitFor();
    if(await list.getByRole('option').count()!==3)throw Error('Interaction should offer three ways');
    const own=list.getByRole('option',{name:/^On their own/});
    if(await own.getAttribute('aria-disabled')!=='true')throw Error('On their own can be chosen for a board game');
    await list.getByText('A board game needs other players.',{exact:true}).waitFor();
    if(await list.getByRole('option',{selected:true}).count()!==1)throw Error('One way should be ticked');
    await axe(s.p,'Task pane: Interaction list',A11Y_FOUND);
    // The greyed-out way does nothing; arrows skip it; Escape closes and gives the focus back.
    await own.click({force:true});await list.waitFor();
    await s.p.keyboard.press('Escape');await list.waitFor({state:'detached'});
    if(!await picker.evaluate(el=>el===document.activeElement))throw Error('Escape did not return the focus to the picker');
    await s.p.keyboard.press('Enter');await list.waitFor();
    await list.getByRole('option',{name:/^Whole class/}).click();
    await until('pane-board',"t.interaction==='class'",'Whole class was not saved');
    if(await pane.locator('.tp-who').count())throw Error('Whole class still shows who works together');
    await picker.click();await list.getByRole('option',{name:/^In groups/}).click();
    await until('pane-board',"t.interaction==='groups'",'In groups was not saved');
    // Who works together: the class's groupings, one row a group, first names.
    await pane.locator('.tp-group').first().waitFor();
    await until('pane-board',"t.grouping==='pairs'",'The grouping in use was not saved with the task');
    if(await pane.locator('.tp-group').count()!==3)throw Error('Three pairs should show');
    const names=await pane.locator('.tp-names').allInnerTexts();
    if(!names.every(n=>/^\S+ and \S+$/.test(n)))throw Error('Pairs should read like “Ana and Ken”: '+names.join(' | '));
    await pane.getByRole('button',{name:/^Who works together:/}).click();
    await pane.getByRole('listbox',{name:'Who works together',exact:true}).getByRole('option',{name:/^Groups of three/}).click();
    await until('pane-board',"t.grouping==='threes'",'The chosen grouping was not saved');
    await pane.getByRole('button',{name:'Edit groups',exact:true}).waitFor();
    if(await pane.locator('.tp-group').count()!==2)throw Error('Two groups of three should show');
    await pane.getByRole('button',{name:/^Who works together:/}).click();
    await pane.getByRole('listbox',{name:'Who works together',exact:true}).getByRole('option',{name:/^Pairs/}).click();
    await pane.getByRole('button',{name:'Edit pairs',exact:true}).waitFor();
    // Shuffle keeps everyone, in new pairs.
    const members=()=>s.p.evaluate(({classId})=>JSON.parse(localStorage.getItem('mockfs'))[`classes/${classId}/groupSets/pairs`].groups.map(g=>g.members),s.demo);
    const before=await members();
    await pane.getByRole('button',{name:'Shuffle',exact:true}).click();
    await s.p.waitForFunction(({classId,was})=>JSON.stringify(JSON.parse(localStorage.getItem('mockfs'))[`classes/${classId}/groupSets/pairs`].groups.map(g=>g.members))!==was,{...s.demo,was:JSON.stringify(before)},{timeout:10000}).catch(()=>{throw Error('Shuffle changed nothing');});
    const after=await members();
    if(after.flat().sort().join()!==before.flat().sort().join()||after.some(m=>m.length!==2))throw Error('Shuffle lost or doubled a learner');
    // Edit pairs opens the class's groups window.
    await pane.getByRole('button',{name:'Edit pairs',exact:true}).click();
    await s.p.getByRole('dialog').first().waitFor();
    await s.p.keyboard.press('Escape');
    // Versions: a second row. Different versions gives partners A and B; a click on a letter swaps them.
    await open('pane-ab');
    await pane.getByRole('heading',{name:'Versions',exact:true}).waitFor();
    await pane.getByRole('button',{name:/^Versions:/}).click();
    const ways=pane.getByRole('listbox',{name:'Versions',exact:true});
    for(const way of ['Different versions','The same version','You choose','Learners choose','Mixed at random'])await ways.getByRole('option',{name:new RegExp('^'+way)}).waitFor();
    await ways.getByText('Partners get A and B, so they have to talk to finish.',{exact:true}).waitFor();
    await ways.getByRole('option',{name:/^Different versions/}).click();
    // Versions for partners keep each version's words apart; the task stays open, and so does a list.
    const way=async(name)=>{await pane.getByRole('button',{name:/^Versions:/}).click();await ways.getByRole('option',{name}).click();};
    await until('pane-ab',"t.dist&&t.dist.mode==='role'&&t.dist.groupSetId==='pairs'&&t.grouping==='pairs'",'Different versions was not saved');
    if((await saved('pane-ab-b')).grouping!=='pairs')throw Error('Version B does not know who works together');
    const chips=pane.locator('.tp-group').first().locator('.tp-v');
    if((await chips.allInnerTexts()).sort().join('')!=='AB')throw Error('Partners should get A and B: '+(await chips.allInnerTexts()).join(''));
    const first=await chips.first().innerText(),label=await chips.first().getAttribute('aria-label');
    if(!/^.+: Version [AB]\. Change it$/.test(label||''))throw Error('A letter does not say whose version it is: '+label);
    await chips.first().click();
    await s.p.waitForFunction(was=>document.querySelector('.tp-group .tp-v')?.textContent!==was,first,{timeout:10000}).catch(()=>{throw Error('A click on a letter did not change it');});
    if((await chips.allInnerTexts()).sort().join('')!=='AB')throw Error('After the swap partners should still have A and B');
    await axe(s.p,'Task pane: versions for pairs',A11Y_FOUND);
    // The same version: one letter for everyone, changed with a click.
    await way(/^The same version/);
    await until('pane-ab',"t.dist&&t.dist.mode==='same'",'The same version was not saved');
    const everyone=pane.locator('.tp-everyone .tp-v');
    if(await everyone.innerText()!=='A')throw Error('Everyone should start on version A');
    await everyone.click();
    await until('pane-ab',"t.dist&&t.dist.sameId==='pane-ab-b'",'Everyone gets version B was not saved');
    if(await everyone.innerText()!=='B')throw Error('The letter did not change to B');
    await way(/^Learners choose/);
    await until('pane-ab',"t.dist&&t.dist.mode==='choose'",'Learners choose was not saved');
    // Every way of giving out versions is still in Teach › Versions…
    await s.p.getByRole('menubar',{name:'Lesson menus'}).getByRole('menuitem',{name:'Teach',exact:true}).click();
    await s.p.getByRole('menu',{name:'Teach',exact:true}).getByRole('menuitem',{name:'Versions…',exact:true}).click();
    const win=s.p.getByRole('dialog',{name:'Versions'});
    await win.locator('.aud-version:has-text("Version B")').waitFor();
    await axe(s.p,'Versions window',A11Y_FOUND);
    await win.getByRole('button',{name:'Done',exact:true}).click();
    return s;
  },
  'Task pane: Checking is saved and learners get it': async(b)=>{
    const s=await session(b);
    await seedPaneTasks(s.p,s.demo);
    const pane=s.p.getByRole('complementary',{name:'Task settings',exact:true});
    const open=async()=>{await s.p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}?task=pane-gap`);await s.p.locator('.task-list .task-row').first().waitFor();await pane.waitFor();};
    const until=(test,what)=>s.p.waitForFunction(({classId,itemId,test})=>new Function('t','return '+test)(JSON.parse(localStorage.getItem('mockfs'))[`classes/${classId}/items/${itemId}/tasks/pane-gap`]),{...s.demo,test},{timeout:10000}).catch(()=>{throw Error(what);});
    const asLearner=async()=>{
      await s.p.goto(`${BASE}/dev.html?as=Mia`);
      await s.p.waitForFunction(()=>{if (!window.__mockDone) return false;const uid=sessionStorage.getItem('mockuid');return !!uid&&JSON.parse(localStorage.getItem('mockfs')||'{}')['users/'+uid]?.displayName?.startsWith('Mia');},null,{timeout:180000});
      await s.p.waitForLoadState('networkidle');
      await s.p.goto(`${BASE}/learn/${s.demo.itemId}?task=pane-gap`);
      await s.p.getByRole('textbox',{name:'Question 1',exact:true}).waitFor();
    };
    const asTeacher=async()=>{
      await s.p.goto(`${BASE}/dev.html?as=teacher`);
      await s.p.waitForFunction(()=>{if (!window.__mockDone) return false;return sessionStorage.getItem('mockuid')==='teacher1';},null,{timeout:180000});
      await s.p.waitForLoadState('networkidle');
      await open();
    };
    await open();
    const check=pane.getByRole('button',{name:/^Checking:/});
    if(await check.getAttribute('aria-label')!=='Checking: Show answers')throw Error('Checking should start on Show answers');
    await check.click();
    const list=pane.getByRole('listbox',{name:'Checking',exact:true});
    for(const o of ['Show answers','Try again','No checking'])await list.getByRole('option',{name:new RegExp('^'+o)}).waitFor();
    await axe(s.p,'Task pane: Checking list',A11Y_FOUND);
    // The keyboard: down to Try again, Enter chooses it.
    await s.p.keyboard.press('ArrowDown');await s.p.keyboard.press('Enter');
    await until("t.afterCheck==='retry'",'Try again was not saved');
    const score=pane.getByRole('checkbox',{name:/Show the score/});
    if(!await score.isChecked())throw Error('Show the score should start on');
    await score.click();
    await until('t.showScore===false','Show the score, off, was not saved');
    await s.p.reload();await pane.waitFor();
    if(await check.getAttribute('aria-label')!=='Checking: Try again')throw Error('Try again was not kept after a reload');
    if(await score.isChecked())throw Error('Show the score came back on after a reload');
    // A learner can check under Try again…
    await asLearner();
    await s.p.getByRole('button',{name:'Check answers',exact:true}).waitFor();
    // …and with No checking there is nothing to check.
    await asTeacher();
    await check.click();await list.getByRole('option',{name:/^No checking/}).click();
    await until("t.afterCheck==='none'",'No checking was not saved');
    if(await pane.getByRole('checkbox',{name:/Show the score/}).count())throw Error('No checking still offers the score');
    await asLearner();
    if(await s.p.getByRole('button',{name:'Check answers',exact:true}).count())throw Error('With No checking a learner can still check');
    return s;
  },

  'Friday wishes: AI edit review and spelling scope': async(b)=>{
    const s=await session(b,{owner:true});
    // An offline lesson is for teaching in the room, so this one is face-to-face. Only a lesson with devices checks
    // answers: one with printouts has no spelling setting.
    await s.p.evaluate(({classId,itemId})=>{const fs=JSON.parse(localStorage.getItem('mockfs')),root='classes/'+classId+'/items/'+itemId+'/tasks/';fs['classes/'+classId+'/items/'+itemId].mode='devices';for(const k of Object.keys(fs))if(k.startsWith(root))delete fs[k];fs[root+'friday']={kind:'task',title:'Friday activity',instructions:'',content:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'I '},{type:'gap',attrs:{id:'typed',answers:[]}},{type:'text',text:' at home.'}]},{type:'mcq',attrs:{id:'choice',prompt:'Where?',options:['Home','School'],correct:-1}}]},order:0,hidden:false,locked:false};fs[root+'friday/private/key']={typed:{kind:'gap',answers:['work']},choice:{kind:'mcq',correct:0}};localStorage.setItem('mockfs',JSON.stringify(fs));},s.demo);
    await s.p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);
    await s.p.locator('.task-list').first().waitFor().then(()=>s.p.evaluate(()=>(localStorage.setItem('ll.sheetView',''),window.dispatchEvent(new CustomEvent('elt:lesson-view',{detail:'screen'})))));
    await s.p.getByRole('complementary',{name:'Task settings',exact:true}).getByRole('button',{name:/^Spelling:/}).click();
    await s.p.getByRole('complementary',{name:'Task settings',exact:true}).getByRole('option',{name:/^Its own spelling/}).click();
    if(await s.p.locator('.question-spelling-toggle').count()!==1)throw Error('Choice question has an irrelevant spelling setting');
    await openPlanning(s.p);await aiJob(s.p,'Edit with AI').click();
    const dialog=s.p.getByRole('dialog',{name:'Edit with AI',exact:true});
    if(await dialog.getByRole('button',{name:'Change the task',exact:true}).isEnabled())throw Error('Blank required direction should not submit');
    await dialog.locator('textarea').fill('Change the title to A memorable day. Keep the rest.');
    await dialog.getByRole('button',{name:'Change the task',exact:true}).click();await reviewAi(s.p,'Edit with AI');
    await dialog.getByRole('button',{name:'Use the new version',exact:true}).waitFor();
    if(await s.p.getByRole('textbox',{name:'Task title',exact:true}).inputValue()!=='Friday activity')throw Error('AI applied changes before review');
    await axe(s.p,'AI edit review',A11Y_FOUND);await dialog.getByRole('button',{name:'Use the new version',exact:true}).click();
    await s.p.waitForFunction(()=>document.querySelector('input[aria-label="Task title"]')?.value==='A memorable day');
    await s.p.reload();await s.p.getByRole('textbox',{name:'Task title',exact:true}).waitFor();
    if(await s.p.getByRole('textbox',{name:'Task title',exact:true}).inputValue()!=='A memorable day')throw Error('AI edit did not persist');
    if(await s.p.locator('.task-row').count()!==1)throw Error('AI edit appended a task');
    // The bar's ••• menu is now the lesson's File menu: File › Download.
    await s.p.getByRole('menubar',{name:'Lesson menus'}).getByRole('menuitem',{name:'File',exact:true}).click();
    await s.p.getByRole('menu',{name:'File',exact:true}).getByRole('menuitem',{name:'Download',exact:true}).click();
    await s.p.getByRole('menu',{name:'Download',exact:true}).waitFor();
    if(await s.p.getByRole('menuitem',{name:/Lesson text|Full copy/}).count())throw Error('Legacy exports still in Classes menu');
    const [download]=await Promise.all([s.p.waitForEvent('download'),s.p.getByRole('menu',{name:'Download',exact:true}).getByRole('menuitem',{name:/^Offline lesson/}).click()]);
    if(!download.suggestedFilename().endsWith('.html')||await download.failure())throw Error('Offline lesson download failed');
    await axe(s.p,'Edited lesson',A11Y_FOUND);return s;
  },

  'Lesson tools: keys, a second version and next activities': async(b)=>{
    const s=await session(b,{owner:true});
    await s.p.evaluate(({classId,itemId})=>{const fs=JSON.parse(localStorage.getItem('mockfs'));const root='classes/'+classId+'/items/'+itemId+'/tasks/';for(const k of Object.keys(fs))if(k.startsWith(root))delete fs[k];fs[root+'tool-source']={kind:'task',title:'Yesterday',instructions:'Complete the sentence.',content:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Yesterday I '},{type:'gap',attrs:{id:'missing',answers:[]}},{type:'text',text:' to the park.'}]}]},order:0,hidden:false,locked:false};fs[root+'tool-source/private/key']={missing:{kind:'gap',answers:[]}};localStorage.setItem('mockfs',JSON.stringify(fs));},s.demo);
    await s.p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);
    await openPlanning(s.p);await aiJob(s.p,'Fill in the answer key').click().catch(async e=>{throw Error(e.message+' '+s.errors.join(';')+' '+(await s.p.locator('body').innerText()).slice(0,2500));});
    let dialog=s.p.getByRole('dialog',{name:'Fill in the answer key'});
    await dialog.getByRole('button',{name:'Find the answers'}).click();await reviewAi(s.p,'Fill in the answer key');
    await dialog.getByRole('button',{name:/^Add \d+ answers?$/}).waitFor();
    await axe(s.p,'Answer key review',A11Y_FOUND);
    await dialog.getByRole('button',{name:/^Add \d+ answers?$/}).click();
    await s.p.waitForFunction(({classId,itemId})=>JSON.parse(localStorage.getItem('mockfs'))['classes/'+classId+'/items/'+itemId+'/tasks/tool-source/private/key'].missing.answers[0]==='went',s.demo);
    await s.p.getByRole('menubar',{name:'Lesson menus'}).getByRole('menuitem',{name:'Teach',exact:true}).click();
    const teachMenu=s.p.getByRole('menu',{name:'Teach',exact:true});
    if(await teachMenu.getByRole('menuitem',{name:/Differentiate/}).count())throw Error('Differentiate should have left the Teach menu');
    // A second version is one press: a copy of the task, with nothing to name.
    await teachMenu.getByRole('menuitem',{name:'Make Version B',exact:true}).click();
    await s.p.waitForFunction(({classId,itemId})=>Object.entries(JSON.parse(localStorage.getItem('mockfs'))).some(([k,v])=>k.startsWith('classes/'+classId+'/items/'+itemId+'/tasks/')&&v.family==='tool-source'&&v.variant==='B'),s.demo);
    await openPlanning(s.p);await aiJob(s.p,'Suggest next task').click();await reviewAi(s.p,'Suggest next task');
    dialog=s.p.getByRole('dialog',{name:'Make a task with AI'});
    await dialog.getByRole('button',{name:'Give me two ideas',exact:true}).click();
    await dialog.getByRole('button',{name:/^Plan a weekend/}).click();
    await dialog.getByRole('button',{name:'Make this task'}).click();await reviewAi(s.p,'Suggest next task');
    await dialog.getByRole('button',{name:'Add it to the lesson',exact:true}).click();
    await dialog.waitFor({state:'hidden'});
    await s.p.waitForFunction(({classId,itemId})=>Object.entries(JSON.parse(localStorage.getItem('mockfs'))).some(([k,v])=>k.startsWith('classes/'+classId+'/items/'+itemId+'/tasks/')&&v.title==='Our next plan'&&v.order===1),s.demo);
    await s.p.reload();await openPlanning(s.p);await aiJob(s.p,'Suggest next task').waitFor();await s.p.keyboard.press('Escape');
    const added=await s.p.evaluate(({classId,itemId})=>Object.entries(JSON.parse(localStorage.getItem('mockfs'))).filter(([k,v])=>k.startsWith('classes/'+classId+'/items/'+itemId+'/tasks/')&&v.title==='Our next plan').map(([,v])=>v),s.demo);
    if(added.length!==1||added[0].order!==1)throw Error('Next activity was not appended exactly once');
    await axe(s.p,'Lesson tools',A11Y_FOUND);return s;
  },

  'AI activity draft explains exhausted voice credit': async b => {
    const s=await session(b,{owner:true});
    await s.p.evaluate(({classId,itemId})=>{
      const id='voice-credit-draft';
      localStorage.setItem(`lesson-tool:${classId}:${itemId}:next`,JSON.stringify({id,mode:'next',step:'generate',scope:'activity',direction:'Create a listening activity.',minutes:10}));
      localStorage.setItem('mockLessonToolJobs',JSON.stringify({[id]:{status:'completed',result:{activity:{title:'Lunch before the train',instructions:'Listen to the conversation.'},native:{content:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'What did they order?'}]}]},key:{},notes:''}},media:[{id:'audio',title:'Lunch before the train',status:'failed',error:'The voice service has run out of credit. Your draft is saved. Ask an ELT Suite administrator to restore it, then retry this recording.'}]}}));
    },s.demo);
    await s.p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);
    await openPlanning(s.p);
    await aiJob(s.p,'Suggest next task').click();
    const dialog=s.p.getByRole('dialog',{name:'Make a task with AI'});
    await dialog.getByRole('button',{name:'Check progress'}).click();
    await dialog.getByRole('alert').getByText(/voice service has run out of credit/).waitFor();
    const retry=dialog.getByRole('button',{name:'Retry after credit is restored'});
    await retry.waitFor();
    if(!await retry.isVisible())throw Error('The retry guidance was hidden');
    await axe(s.p,'AI voice credit draft',A11Y_FOUND);
    return s;
  },

  'Make a picture with AI: the same in a lesson and in a Collab document, kept to teachers': async b => {
    const s = await session(b), shots = process.env.AI_PICTURE_SCREENSHOT_DIR;
    const asked = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('mockBriefImage') || '[]'));
    // Describe, choose a look, see it, then use it. A problem keeps the description.
    const makeOne = async (p, where, words, look) => {
      const box = p.getByRole('dialog', { name: 'Add pictures', exact: true });
      const before = (await asked(p)).length;
      await box.getByRole('tab', { name: 'Make a picture with AI', exact: true }).click();
      const make = box.getByRole('button', { name: /^Make the picture/ }), about = box.getByRole('textbox', { name: /Describe the picture/ });
      if (await make.isEnabled()) throw Error(`${where}: a picture can be asked for with nothing described.`);
      await about.fill('FAIL_TEST ' + words);
      await make.click();
      await box.getByRole('alert').filter({ hasText: 'Your description is still here.' }).waitFor();
      if (await about.inputValue() !== 'FAIL_TEST ' + words) throw Error(`${where}: a problem lost the description.`);
      await about.fill('LIMIT_TEST ' + words);
      await make.click();
      await box.getByRole('alert').filter({ hasText: 'you have used your 12 daily uses' }).waitFor();
      await about.fill(words);
      await box.getByRole('radio', { name: new RegExp('^' + look) }).check();
      if (shots) await p.screenshot({ path: `${shots}/${where === 'Lesson' ? 'ai-1' : 'ai-3'}.png` });
      await axe(p, `${where}: make a picture with AI`, A11Y_FOUND);
      await p.evaluate(() => localStorage.setItem('mockBriefImageDelayMs', '900'));
      await make.click();
      await box.getByText('Making your picture…').first().waitFor();
      // Looking at another place to add from loses neither the description nor the picture on its way.
      await box.getByRole('tab', { name: 'Upload', exact: true }).click();
      await box.getByRole('tab', { name: 'Make a picture with AI', exact: true }).click();
      const picture = box.getByRole('img', { name: words, exact: true });
      await picture.waitFor();
      const first = await picture.getAttribute('src');
      await axe(p, `${where}: a picture made with AI, to check`, A11Y_FOUND);
      await box.getByRole('button', { name: 'Try again', exact: true }).click();
      await p.waitForFunction((src) => { const im = document.querySelector('.mkp-made img'); return im && im.getAttribute('src') !== src; }, first);
      const briefs = (await asked(p)).slice(before);
      if (briefs.length !== 4 || briefs.some((x) => 'fileId' in x) || briefs.at(-1).style !== { Photo: 'photo', Bright: 'bright', Ink: 'ink' }[look] || briefs.at(-1).scene !== words) throw Error(`${where}: the request was wrong: ${JSON.stringify(briefs)}`);
      if (shots) await p.screenshot({ path: `${shots}/${where === 'Lesson' ? 'ai-2' : 'ai-4'}.png` });
      await box.getByRole('button', { name: 'Use this picture', exact: true }).click();
      await box.waitFor({ state: 'detached' });
      await p.locator('.pic-node img[alt="' + words + '"]').waitFor();
    };
    const saved = (p, words) => p.waitForFunction((w) => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).some(([k, v]) => k.includes('/archive/') && v.kind === 'image' && v.name === w), words, { timeout: 20000 });

    // In a class lesson: + Add, Picture.
    await s.p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);
    await s.p.locator('.lesson-task-surface').first().waitFor();
    if (await s.p.locator('.lesson-task-surface:not(.is-editing)').count()) await s.p.getByRole('button', { name: 'Edit task', exact: true }).click();
    await s.p.locator('.lesson-tools-row .tb-add').first().click();
    const gallery = s.p.getByRole('dialog', { name: 'Add to task', exact: true });
    await gallery.getByRole('searchbox', { name: 'Search what you can add', exact: true }).fill('AI picture');
    await gallery.getByRole('option', { name: 'Add picture', exact: true }).first().click();
    const lessonWords = 'A family having a picnic by a lake';
    await makeOne(s.p, 'Lesson', lessonWords, 'Bright');
    await saved(s.p, lessonWords);
    await s.p.waitForFunction((w) => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).some(([k, v]) => /^classes\/.*\/tasks\//.test(k) && JSON.stringify(v.content ?? '').includes(w)), lessonWords, { timeout: 30000 });
    await s.p.reload();
    await s.p.locator('.pic-node img[alt="' + lessonWords + '"]').waitFor();

    // In a Collab document: the "/" menu, Picture. The same window, the same words.
    const d = await newFile(s, 'Collab document');
    await d.locator('.ProseMirror').first().click();
    await d.keyboard.type('Look at this. ');
    await slash(d, 'picture');
    const docWords = 'Two friends waiting for a bus in the rain';
    await makeOne(d, 'Collab', docWords, 'Ink');
    await saved(d, docWords);
    const at = new URL(d.url()).pathname, docId = at.split('/').pop();
    await d.waitForTimeout(2500);
    await d.reload();
    await d.locator('.pic-node img[alt="' + docWords + '"]').waitFor();

    // A learner who may edit the document can add a picture, but isn’t offered AI.
    await d.evaluate(({ id, classId }) => {
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      const learner = Object.entries(fs).find(([k, v]) => k.startsWith('users/') && v.role === 'learner' && v.displayName?.startsWith('Mia'));
      const f = fs['sharedDocs/' + id], uid = learner[0].split('/')[1];
      f.members = { ...f.members, [uid]: { role: 'edit', name: 'Mia', kind: 'learner', classId } };
      f.memberIds = [...(f.memberIds ?? []), uid];
      localStorage.setItem('mockfs', JSON.stringify(fs));
      sessionStorage.setItem('mockuid', uid);
    }, { id: docId, classId: s.demo.classId });
    await d.goto(BASE + at);
    await d.locator('.pic-node img[alt="' + docWords + '"]').waitFor();
    await d.locator('.ProseMirror').first().click();
    await slash(d, 'picture');
    const learners = d.getByRole('dialog', { name: 'Add pictures', exact: true });
    await learners.getByRole('tab', { name: 'Upload', exact: true }).waitFor();
    if (await learners.getByRole('tab', { name: /AI/ }).count()) throw Error('A learner is offered pictures made with AI.');
    return s;
  },
  'Pictures in My Files open over the page: next, larger, download, share, close, and on a phone': async b => {
    const s = await session(b), p = s.p, shots = process.env.VIEW_SCREENSHOT_DIR;
    // Four pictures of different shapes, drawn here, added as a teacher does; one more kept as a file, and one from a colleague.
    const drawn = await p.evaluate(() => {
      const draw = (w, h, sky, land, sun) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = sky; g.fillRect(0, 0, w, h); g.fillStyle = land; g.beginPath(); g.moveTo(0, h * .7); g.quadraticCurveTo(w * .3, h * .45, w * .6, h * .68); g.quadraticCurveTo(w * .8, h * .8, w, h * .6); g.lineTo(w, h); g.lineTo(0, h); g.fill(); g.fillStyle = sun; g.beginPath(); g.arc(w * .75, h * .25, Math.min(w, h) * .1, 0, 7); g.fill(); return c.toDataURL('image/png').split(',')[1]; };
      return [['At the beach', 1600, 1000, '#a9d4ea', '#ead9a8', '#f3c34d'], ['Mountain walk', 1000, 1500, '#cfe0ea', '#6f9a78', '#f6d884'], ['Sunset in the park', 1500, 1000, '#f2b38a', '#6d5a6e', '#fbe3a4']].map(([name, ...x]) => ({ name, data: draw(...x) }));
    });
    await p.goto(`${BASE}/my-files?show=files`);
    await p.locator('input[type="file"][accept="image/*"][multiple]').setInputFiles(drawn.map((d) => ({ name: d.name + '.png', mimeType: 'image/png', buffer: Buffer.from(d.data, 'base64') })));
    await p.waitForFunction(() => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).filter(([k, v]) => k.includes('/archive/') && v.kind === 'image').length >= 3);
    await p.evaluate((data) => {
      const fs = JSON.parse(localStorage.getItem('mockfs')), bytes = atob(data).length;
      for (const [id, owner, title] of [['pic-own', 'teacher1', 'Poster for the wall'], ['pic-theirs', 'colleague1', 'Market in Izmir']]) {
        fs['sharedDocs/' + id] = { kind: 'file', title, owner, ownerName: owner === 'teacher1' ? 'Arda' : 'Elif', members: owner === 'teacher1' ? {} : { teacher1: { role: 'view', name: 'Arda', kind: 'teacher' } }, memberIds: owner === 'teacher1' ? [] : ['teacher1'], docKey: id, createdAt: 1, updatedAt: 2, uploadStatus: 'ready', file: { name: title + '.png', type: 'image/png', bytes, parts: 1 } };
        fs['sharedDocs/' + id + '/blob/p0'] = { part: 0, data };
      }
      localStorage.setItem('mockfs', JSON.stringify(fs));
      localStorage.setItem('ll.maSort', '"name"');
    }, drawn[0].data);
    await p.goto(`${BASE}/my-files?show=files`);
    const view = (name) => p.getByRole('dialog', { name: 'Picture: ' + name, exact: true });
    const at = p.url();
    for (const layout of ['Cards', 'A list']) {
      await p.getByRole('button', { name: layout, exact: true }).click();
      const row = p.locator('[data-sel]').filter({ hasText: 'At the beach' }).first();
      await row.dblclick();
      await view('At the beach').getByRole('img', { name: 'At the beach' }).waitFor();
      if (p.url() !== at || s.ctx.pages().length !== 1) throw Error(`${layout}: the picture opened somewhere else.`);
      // As large as fits, and all of it.
      const size = await view('At the beach').getByRole('img').evaluate((im) => { const b = im.getBoundingClientRect(), r = im.closest('.picture-viewer-stage').getBoundingClientRect(); return { w: b.width, h: b.height, rw: r.width, rh: r.height, ratio: im.naturalWidth / im.naturalHeight }; });
      if (size.w > size.rw + 1 || size.h > size.rh + 1 || (size.w < size.rw - 3 && size.h < size.rh - 3) || Math.abs(size.w / size.h - size.ratio) > .02) throw Error(`${layout}: the picture isn’t fitted: ${JSON.stringify(size)}`);
      await p.keyboard.press('Escape');
      await view('At the beach').waitFor({ state: 'detached' });
      if (!await row.evaluate((el) => el.contains(document.activeElement) || el === document.activeElement)) throw Error(`${layout}: focus didn’t go back to the picture’s row.`);
    }
    // The pictures in the list, either side: the buttons and the arrow keys.
    await p.locator('[data-sel]').filter({ hasText: 'At the beach' }).first().dblclick();
    await view('At the beach').getByText('1 of 4').waitFor();
    await axe(p, 'A picture from My Files', A11Y_FOUND);
    if (!await view('At the beach').getByRole('button', { name: 'Previous picture' }).isDisabled()) throw Error('There is a picture before the first.');
    if (await view('At the beach').getByRole('button', { name: 'Share' }).count()) throw Error('A picture that can’t be shared offers Share.');
    await view('At the beach').getByRole('button', { name: 'Next picture' }).click();
    const tall = view('Mountain walk');
    await tall.getByRole('img').waitFor();
    const width = () => tall.getByRole('img').evaluate((im) => im.getBoundingClientRect().width);
    const fitted = await width();
    await p.keyboard.press('+');
    if (await width() < fitted * 1.4) throw Error('+ didn’t make the picture larger.');
    await p.keyboard.press('-');
    if (Math.abs(await width() - fitted) > 2) throw Error('- didn’t make it fit again.');
    await tall.getByRole('img').click();
    if (await width() < fitted * 1.9) throw Error('A click didn’t make the picture larger.');
    await tall.getByRole('img').click();
    if (Math.abs(await width() - fitted) > 2) throw Error('A second click didn’t fit the picture again.');
    const [file] = await Promise.all([p.waitForEvent('download'), tall.getByRole('button', { name: 'Download' }).click()]);
    if (!/Mountain walk\.(png|jpg)/.test(file.suggestedFilename())) throw Error('The download has the wrong name: ' + file.suggestedFilename());
    await p.keyboard.press('ArrowRight');
    const own = view('Poster for the wall');
    await own.getByRole('img').waitFor();
    // A file of your own has the Share window every file has; Escape there closes only that.
    await own.getByRole('button', { name: 'Share' }).click();
    await p.getByRole('dialog', { name: 'Share “Poster for the wall”' }).waitFor();
    await p.keyboard.press('Escape');
    await p.getByRole('dialog', { name: 'Share “Poster for the wall”' }).waitFor({ state: 'detached' });
    await own.waitFor();
    await p.keyboard.press('ArrowLeft'); await tall.waitFor(); await p.keyboard.press('ArrowLeft');
    if (shots) { await view('At the beach').getByRole('img').waitFor(); await p.waitForTimeout(300); await p.screenshot({ path: shots + '/view-1.png' }); }
    // A click beside the picture closes it.
    await p.keyboard.press('ArrowRight'); await tall.getByRole('img').waitFor();
    await p.mouse.click(200, 450);
    await tall.waitFor({ state: 'detached' });

    // My Files’ start page, Shared with me, and Search.
    await p.goto(`${BASE}/my-files`);
    await p.getByRole('row', { name: 'Sunset in the park', exact: true }).first().dblclick();
    await view('Sunset in the park').getByRole('img').waitFor();
    await p.keyboard.press('Escape');
    await p.goto(`${BASE}/my-files?show=shared`);
    await p.getByRole('link', { name: /Market in Izmir/ }).dblclick();
    await view('Market in Izmir').getByRole('img').waitFor();
    if (await view('Market in Izmir').getByRole('button', { name: 'Share' }).count()) throw Error('A colleague’s picture offers Share.');
    await p.keyboard.press('Escape');
    if (!await p.getByRole('link', { name: /Market in Izmir/ }).evaluate((el) => el === document.activeElement)) throw Error('Focus didn’t go back to the shared picture.');
    await p.keyboard.press('ControlOrMeta+k');
    await p.getByRole('combobox', { name: 'Search ELT Suite' }).fill('Mountain walk');
    await p.getByRole('option', { name: /Mountain walk/ }).first().click();
    await tall.getByRole('img').waitFor();
    if (!p.url().includes('show=shared')) throw Error('A picture found by Search left the page.');
    await tall.getByRole('button', { name: 'Close' }).click();
    // Its own address (a link in a message) shows it too.
    await p.goto(`${BASE}/doc/pic-own`);
    await p.getByRole('button', { name: 'See Poster for the wall.png larger' }).click();
    await own.getByRole('img').waitFor();

    // On a phone, in dark mode: the same, with a swipe.
    const phone = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, colorScheme: 'dark', reducedMotion: 'reduce' });
    const kept = await p.evaluate(() => [{ ...localStorage }, { ...sessionStorage }]);
    await phone.addInitScript(([l, x]) => { for (const k in l) localStorage.setItem(k, l[k]); for (const k in x) sessionStorage.setItem(k, x[k]); localStorage.setItem('ll.theme', 'dark'); }, kept);
    const f = await phone.newPage();
    f.on('pageerror', (e) => s.errors.push('Phone crash: ' + e.message));
    await f.goto(`${BASE}/my-files?show=files`);
    await f.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
    await f.locator('[data-sel]').filter({ hasText: 'At the beach' }).first().tap();
    const small = f.getByRole('dialog', { name: 'Picture: At the beach', exact: true });
    await small.getByRole('img').waitFor();
    const wide = await f.evaluate(() => [document.documentElement.scrollWidth, document.querySelector('.picture-viewer').scrollWidth]);
    if (wide.some((w) => w > 391)) throw Error('The picture is wider than the phone: ' + wide);
    if (await f.evaluate(() => getComputedStyle(document.querySelector('.picture-viewer-backdrop')).animationName) !== 'none') throw Error('The picture still fades in with reduced motion.');
    await axe(f, 'A picture from My Files on a phone', A11Y_FOUND);
    if (shots) await f.screenshot({ path: shots + '/view-2.png' });
    const swipe = (from, to) => f.evaluate(([a, z]) => {
      const el = document.querySelector('.picture-viewer-stage'), touch = (x) => new Touch({ identifier: 1, target: el, clientX: x, clientY: 400 });
      el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [touch(a)], changedTouches: [touch(a)] }));
      el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: [touch(z)] }));
    }, [from, to]);
    await swipe(320, 80);
    await f.getByRole('dialog', { name: 'Picture: Mountain walk', exact: true }).getByRole('img').waitFor();
    await swipe(80, 320);
    await small.getByRole('img').waitFor();
    await small.getByRole('button', { name: 'Close' }).tap();
    await small.waitFor({ state: 'detached' });
    await phone.close();
    return s;
  },
  'Charts and maps in a lesson: edit, save, reopen, print and as a learner': async b => {
    const s = await session(b, { owner: true }), design = s.p;
    await seedFigureTask(s);
    await design.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);
    const chart = await openFigure(s, 'chart');
    await chart.getByRole('textbox', { name: 'Group 1' }).fill('Hong Kong');
    await chooseSelect(design, chart.getByRole('button', { name: 'Type', exact: true }), 'pie');
    await chart.getByLabel('Hong Kong slice colour').fill('#506a8f');
    await chooseSelect(design, chart.getByRole('button', { name: 'Type', exact: true }), 'bars');
    const decimal = chart.getByLabel('Hong Kong, Fresh coffee');
    await decimal.fill('');
    await decimal.pressSequentially('0.81');
    if (await decimal.inputValue() !== '0.81') throw Error('Chart cell lost a decimal while typing');
    await decimal.press('Tab');
    const type = chart.getByRole('button', { name: 'Type', exact: true });
    await type.click();
    await axe(design, 'Chart dropdown open', A11Y_FOUND);
    if (process.env.DROPDOWN_SCREENSHOT_DIR) {
      mkdirSync(process.env.DROPDOWN_SCREENSHOT_DIR, { recursive: true });
      await design.screenshot({ path: `${process.env.DROPDOWN_SCREENSHOT_DIR}/chart-desktop-light.png` });
      await type.press('Escape');
      await design.setViewportSize({ width: 390, height: 844 });
      await design.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
      await type.click();
      await design.screenshot({ path: `${process.env.DROPDOWN_SCREENSHOT_DIR}/chart-phone-dark.png` });
      await type.press('Escape');
      await design.setViewportSize({ width: 1300, height: 900 });
      await design.evaluate(() => { document.documentElement.dataset.theme = 'light'; });
    }
    else await type.press('Escape');
    await axe(design, 'Chart editor', A11Y_FOUND);
    await chart.getByRole('button', { name: 'Done' }).click();
    const map = await openFigure(s, 'map');
    // The map editor's tools are a rail down the left; each opens its section beside it (board 08, row 36).
    await map.getByRole('tab', { name: 'Maps', exact: true }).click();
    await axe(design, 'Map editor', A11Y_FOUND);
    await map.getByRole('tab', { name: 'Symbols', exact: true }).click();
    await map.getByRole('searchbox', { name: 'Search map symbols' }).fill('café');
    await map.getByRole('button', { name: 'Café, drag onto map or click to select' }).click();
    const mapCanvas = map.getByLabel('Editable map canvas');
    await mapCanvas.click({position:{x:80,y:80}});
    await map.getByRole('textbox', { name: 'Name this map object' }).press('Enter');
    const symbolPicker = map.getByRole('group', { name: 'Selected symbol appearance', exact: true });
    if (await symbolPicker.getByRole('button', { name: 'Plain' }).getAttribute('aria-pressed') !== 'true') throw Error('New map symbol should use plain artwork');
    await symbolPicker.getByLabel('Selected symbol colour').fill('#286c7d');
    await map.getByRole('button', { name: 'Done', exact: true }).click();
    await design.waitForFunction(({ classId, itemId }) => {
      const figures = (JSON.parse(localStorage.getItem('mockfs'))[`classes/${classId}/items/${itemId}/tasks/figures`].content.content).map((n) => n.attrs?.figure).filter(Boolean);
      return figures.some((f) => f.kind === 'map' && f.items.some((item) => item.icon === 'café'));
    }, s.demo);
    const saved = await savedFigures(s);
    if (!saved.some(f => f.kind === 'chart' && f.categories[0] === 'Hong Kong')) throw Error('Edited chart data did not save');
    if (!saved.some(f => f.kind === 'chart' && f.series[0]?.values[0] === 0.81)) throw Error('Typed chart decimal did not save');
    if (!saved.some(f => f.kind === 'chart' && f.palette?.[0] === '#506a8f')) throw Error('Edited pie slice colour did not save');
    if (!saved.some(f => f.kind === 'map' && f.items.some(item => item.icon === 'café' && item.iconStyle === 'plain' && item.iconColor === '#286c7d'))) throw Error('Map symbol drawer did not save the chosen plain colour');
    await design.reload();
    const again = await openFigure(s, 'chart');
    if (await again.getByRole('textbox', { name: 'Group 1' }).inputValue() !== 'Hong Kong') throw Error('The chart reopened without its changes');
    await again.getByRole('button', { name: 'Done' }).click();
    // On paper, both figures are drawn.
    const printed = await design.evaluate(async (figures) => {
      const { flattenTask } = await import('/src/lib/worksheet.ts');
      return flattenTask({ title: 'Figures', instruction: '', content: { type: 'doc', content: figures.map((figure) => ({ type: figure.kind, attrs: { figure, caption: '' } })) } }).blocks.filter((x) => x.kind === 'figure').length;
    }, saved);
    if (printed !== 2) throw Error('The worksheet lost a figure');
    await design.evaluate(() => { const fs = JSON.parse(localStorage.getItem('mockfs')); sessionStorage.setItem('mockuid', Object.keys(fs).find((k) => k.startsWith('users/') && fs[k].role === 'learner').split('/')[1]); });
    await design.goto(`${BASE}/learn/${s.demo.itemId}`);
    await design.locator('.task-row').first().locator('button').first().click();
    await design.locator('.fig-block-chart canvas').first().waitFor();
    await design.locator('.fig-block-map canvas').first().waitFor();
    return s;
  },

  'Map editing in a lesson: blank map, places, route and saved adjustments': async b => {
    const s = await session(b, { owner: true }), design = s.p;
    await design.setViewportSize(process.env.MAP_PHONE_SCREENSHOT ? { width: 390, height: 844 } : { width: 1280, height: 800 });
    await seedFigureTask(s, true);
    await design.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);
    const map = await openFigure(s, 'map');
    if (await map.getByRole('tab', { name: 'Select', exact: true }).count() !== 1 || await map.getByRole('button', { name: 'Done', exact: true }).count() !== 1) throw Error('Map tools and Done are not immediately available');
    // The right side has what is chosen, and everything on the map in its other tab.
    const pane = map.getByRole('tablist', { name: 'Settings', exact: true }), everything = () => pane.getByRole('tab', { name: 'Everything on it', exact: true }).click(), chosen = () => pane.getByRole('tab').first().click();
    const pick = async name => { await everything(); await map.locator('.dz-layer-main').filter({ hasText: name }).click({ position: { x: 40, y: 12 } }); await chosen(); };
    // The tools are a rail down the left; each opens its section beside it (board 08, row 36).
    await map.getByRole('tab', { name: 'Symbols', exact: true }).click();
    if (await map.getByRole('group', { name: 'Symbol appearance', exact: true }).getByRole('button', { name: 'Plain' }).getAttribute('aria-pressed') !== 'true') throw Error('New map symbols do not start with the plain background');
    const categories = map.locator('.dz-symbol-browse-toggle');
    await categories.click();
    await map.getByRole('group', { name: 'Symbol categories' }).waitFor();
    await categories.press('Escape');
    if (await map.getByRole('group', { name: 'Symbol categories' }).count() || await categories.getAttribute('aria-expanded') !== 'false' || !await categories.evaluate(element => element === document.activeElement)) throw Error('Escape did not close symbol categories and restore keyboard focus');
    await categories.click();
    await map.getByRole('group', { name: 'Symbol categories' }).getByRole('button', { name: 'Nature and water' }).click();
    if (await map.getByRole('group', { name: 'Symbol categories' }).count() || !await categories.evaluate(element => element === document.activeElement)) throw Error('Choosing a symbol category did not return focus to its control');
    await categories.click();
    // Outside the categories: the map’s own settings at the right.
    await map.locator('.dz-map-inspector').getByText('Before and after', { exact: true }).first().click();
    if (await map.getByRole('group', { name: 'Symbol categories' }).count()) throw Error('Symbol categories stayed open after an outside click');
    await map.getByRole('group', { name: 'Browse map symbols' }).getByRole('button', { name: 'All', exact: true }).click();
    await design.waitForFunction(() => {
      const center = document.querySelector('.dz-map-center');
      const canvas = center?.querySelector('canvas');
      if (!center || !canvas) return false;
      const outer = center.getBoundingClientRect(), inner = canvas.getBoundingClientRect();
      return inner.left >= outer.left - 1 && inner.right <= outer.right + 1 && inner.top >= outer.top - 1 && inner.bottom <= outer.bottom + 1 && center.scrollHeight <= center.clientHeight + 2;
    });
    if (process.env.MAP_PHONE_SCREENSHOT) await map.screenshot({ path: process.env.MAP_PHONE_SCREENSHOT.replace(/\.png$/, '-fit.png') });
    await map.getByRole('tab', { name: 'Maps', exact: true }).click();
    const starterNames = await map.locator('.dz-map-start-list button b').allTextContents();
    const presets = await design.evaluate(async () => (await import('/src/figures/figureTemplates.ts')).MAP_PRESETS.map(p => p.name));
    if (presets.length !== 13) throw Error('Expected thirteen ready-made maps');
    for (const name of ['Blank map', ...presets]) {
      if (!starterNames.includes(name)) throw Error(`Ready-made map layout is missing: ${name}`);
    }
    if (await map.locator('.dz-map-start-list canvas:visible').count() !== starterNames.length) throw Error('A ready-made map layout has no visual preview');
    await map.getByRole('tab', { name: 'Places', exact: true }).click();
    await map.getByRole('button', { name: 'Building', exact: true }).click();
    const canvas = map.getByLabel('Editable map canvas');
    const box = await canvas.boundingBox();
    if (!box) throw Error('Map canvas is not visible');
    const clickMap = async (x, y, modifiers = []) => {
      const bounds = await canvas.boundingBox();
      if (!bounds) throw Error('Map canvas disappeared');
      await canvas.click({ position: { x: bounds.width * x, y: bounds.height * y }, modifiers });
    };
    await clickMap(.32, .48);
    await map.getByRole('textbox', { name: 'Name this map object' }).fill('Library');
    await map.getByRole('textbox', { name: 'Name this map object' }).press('Enter');
    await map.getByRole('tab', { name: 'Lines', exact: true }).click();
    await map.getByRole('button', { name: 'Road', exact: true }).click();
    await clickMap(.19, .68);
    await clickMap(.42, .65);
    await clickMap(.65, .76);
    await map.getByRole('button', { name: 'Finish line' }).click();
    await everything();
    await map.getByRole('button', { name: 'Undo', exact: true }).click();
    if (await map.locator('.dz-layer-main').filter({ hasText: 'Road' }).count()) throw Error('Undo did not remove the new route');
    await map.getByRole('button', { name: 'Redo', exact: true }).click();
    await map.locator('.dz-layer-main').filter({ hasText: 'Road' }).waitFor();
    await pick('Library');
    await map.getByText('Exact position and size').click();
    await map.getByRole('spinbutton', { name: 'Width (%)' }).fill('25');
    await map.getByRole('spinbutton', { name: 'Rotation (°)' }).fill('20');
    await map.getByRole('tab', { name: 'Letters', exact: true }).click();
    await map.getByRole('button', { name: 'Add next letter (A)' }).click();
    await clickMap(.77, .32);
    await map.getByRole('textbox', { name: 'Name this map object' }).press('Enter');
    await map.getByRole('button', { name: 'Undo', exact: true }).click();
    if (await map.locator('[aria-label="Map marker A"]').count()) throw Error('Undo did not remove the letter marker');
    await map.getByRole('button', { name: 'Redo', exact: true }).click();
    await map.locator('[aria-label="Map marker A"]').waitFor();
    await map.getByRole('button', { name: 'Add text label' }).click();
    await clickMap(.7, .23);
    await map.getByRole('textbox', { name: 'Name this map object' }).fill('North gate');
    await map.getByRole('textbox', { name: 'Name this map object' }).press('Enter');
    await map.getByRole('spinbutton', { name: 'Rotation (°)' }).fill('15');
    await map.getByRole('tab', { name: 'Lines', exact: true }).click();
    await map.getByRole('button', { name: 'Footpath', exact: true }).click();
    await clickMap(.13, .29);
    await clickMap(.4, .36, ['Shift']);
    await map.getByRole('button', { name: 'Finish line' }).click();
    await everything();
    // Pressing a name chooses only that one; the box beside each adds to what is chosen.
    await map.locator('.dz-layer-main').filter({ hasText: 'Library' }).click({ position: { x: 40, y: 12 } });
    await map.getByRole('checkbox', { name: 'Select Road' }).check();
    await chosen();
    await map.getByRole('region', { name: 'The things chosen' }).getByRole('button', { name: 'Group', exact: true }).click();
    await canvas.scrollIntoViewIfNeeded();
    const groupBox = await canvas.boundingBox();
    if (!groupBox) throw Error('Map canvas disappeared');
    await design.mouse.move(groupBox.x + groupBox.width * .32, groupBox.y + groupBox.height * .48);
    await design.mouse.down();
    await design.mouse.move(groupBox.x + groupBox.width * .37, groupBox.y + groupBox.height * .5, { steps: 6 });
    await design.mouse.up();
    await map.getByRole('button', { name: 'Undo', exact: true }).click();
    await map.getByRole('button', { name: 'Redo', exact: true }).click();
    await pick('Road');
    await map.getByRole('spinbutton', { name: 'Rotation (°)' }).fill('40');
    await map.getByRole('tab', { name: 'Symbols', exact: true }).click();
    await map.getByRole('searchbox', { name: 'Search map symbols' }).fill('café');
    const cafeSymbol = map.getByRole('button', { name: 'Café, drag onto map or click to select' });
    if (process.env.MAP_PHONE_SCREENSHOT) { await cafeSymbol.click(); await clickMap(.72, .53); }
    else { const bounds = await canvas.boundingBox(); await cafeSymbol.dragTo(canvas, { targetPosition: { x: bounds.width * .72, y: bounds.height * .53 } }); }
    await map.getByRole('textbox', { name: 'Name this map object' }).press('Enter');
    await map.getByRole('spinbutton', { name: 'Rotation (°)' }).fill('30');
    const appearance = map.getByRole('group', { name: 'Selected symbol appearance' });
    await appearance.getByRole('button', { name: 'Plain' }).click();
    await appearance.getByLabel('Selected symbol colour').fill('#187a68');
    await map.getByRole('searchbox', { name: 'Search map symbols' }).fill('hospital');
    const hospitalSymbol = map.getByRole('button', { name: 'Hospital, drag onto map or click to select' });
    await hospitalSymbol.click();
    await map.getByRole('group', { name: 'Symbol appearance', exact: true }).getByRole('button', { name: 'Shaded' }).click();
    await map.getByLabel('Symbol colour', { exact: true }).fill('#9b6a40');
    await clickMap(.25, .17);
    await map.getByRole('textbox', { name: 'Name this map object' }).press('Enter');
    await pick('Café');
    if (process.env.MAP_SCREENSHOT) {
      await map.getByRole('searchbox', { name: 'Search map symbols' }).fill('');
      await map.locator('.dz-map-fly-title').filter({ hasText: 'Symbols' }).scrollIntoViewIfNeeded();
      await map.locator('.dz-symbol-results').evaluate(element => { element.scrollTop = 0; });
      await map.locator('.dz-map-inspector').evaluate(element => { element.scrollTop = 0; });
      await map.screenshot({ path: process.env.MAP_SCREENSHOT });
    }
    if (process.env.MAP_DARK_SCREENSHOT) {
      await design.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
      await map.screenshot({ path: process.env.MAP_DARK_SCREENSHOT });
      await axe(design, 'Map editing in dark mode', A11Y_FOUND);
    }
    await everything();
    await map.getByRole('button', { name: 'Hide Café' }).click();
    if (!await map.locator('.dz-layer-main').filter({ hasText: 'Café' }).isDisabled()) throw Error('A hidden symbol can still be selected');
    await map.getByRole('button', { name: 'Show Café' }).click();
    await map.getByRole('button', { name: 'Lock Road' }).click();
    if (!await map.locator('.dz-layer-main').filter({ hasText: 'Road' }).isDisabled()) throw Error('A locked road can still be selected');
    await map.getByRole('button', { name: 'Unlock Road' }).click();
    if (process.env.MAP_PHONE_SCREENSHOT) await map.screenshot({ path: process.env.MAP_PHONE_SCREENSHOT });
    await map.getByRole('button', { name: 'More for this map', exact: true }).click();
    await design.getByRole('menuitemcheckbox', { name: 'On a phone', exact: true }).or(design.getByRole('menuitemradio', { name: 'On a phone', exact: true })).or(design.getByRole('menuitem', { name: 'On a phone', exact: true })).first().click();
    if (!await map.locator('.dz-map-preview-phone').count()) throw Error('Phone preview was not shown');
    await axe(design, 'Map editing', A11Y_FOUND);
    await map.getByRole('button', { name: 'Done', exact: true }).click();
    await design.waitForFunction(({ classId, itemId }) => (JSON.parse(localStorage.getItem('mockfs'))[`classes/${classId}/items/${itemId}/tasks/figures`].content.content).some(({ attrs: value }) => {
      if (value?.figure?.kind !== 'map') return false;
      const library = value.figure.items.find(item => item.label === 'Library');
      const road = value.figure.items.find(item => item.kind === 'road');
      const footpath = value.figure.items.find(item => item.kind === 'footpath');
      return library?.w >= .24 && library.rotation === 20 && library.x > .34 && library.groupId && road?.points?.length === 3 && road.points[0].x > .2 && road.rotation === 40 && road.groupId === library.groupId && footpath?.points?.length === 2 && Math.abs(footpath.points[0].y - footpath.points[1].y) < .002 && value.figure.items.some(item => item.kind === 'marker' && item.label === 'A') && value.figure.items.some(item => item.kind === 'label' && item.label === 'North gate' && item.rotation === 15) && value.figure.items.some(item => item.kind === 'icon' && item.icon === 'café' && item.rotation === 30 && item.iconStyle === 'plain' && item.iconColor === '#187a68') && value.figure.items.some(item => item.kind === 'icon' && item.icon === 'hospital' && item.iconStyle === 'shaded' && item.iconColor === '#9b6a40') && value.figure.items.every(item => !Object.hasOwn(item, 'keyText'));
    }), s.demo);
    await design.reload();
    const reopened = await openFigure(s, 'map');
    await reopened.getByRole('tab', { name: 'Everything on it', exact: true }).click();
    await reopened.locator('.dz-layer-main').filter({ hasText: 'Library' }).waitFor();
    await reopened.getByRole('button', { name: 'Done', exact: true }).click();
    return s;
  },
  'Pictures from Wikimedia Commons keep their credit, in a document and a lesson, for learners too': async (b) => {
    const s = await session(b, { owner: true });
    const png = readFileSync('public/icons/icon-192.png');
    const free = async (p) => {
      await p.route('https://commons.wikimedia.org/w/api.php**', (route) => route.fulfill({ json: { query: { pages: { 1: { pageid: 1, title: 'File:Market.png', imageinfo: [{ url: 'https://upload.wikimedia.org/test/500px-test-market.png', thumburl: 'https://upload.wikimedia.org/test/500px-test-market.png', width: 4000, height: 3000, mime: 'image/png', extmetadata: { Artist: { value: 'Test artist' }, LicenseShortName: { value: 'CC BY 4.0' }, LicenseUrl: { value: 'https://creativecommons.org/licenses/by/4.0/' } } }] } } } } }));
      await p.route('https://upload.wikimedia.org/test/500px-test-market.png', (route) => route.fulfill({ body: png, contentType: 'image/png' }));
    };
    const choose = async (p) => {
      await p.getByRole('tab', { name: 'Wikimedia Commons', exact: true }).click();
      await p.getByLabel('Search Wikimedia Commons').fill('market');
      await p.getByRole('button', { name: 'Search', exact: true }).click();
      await p.locator('.inline-image-list button').filter({ hasText: 'Market' }).click();
      await p.getByRole('dialog', { name: 'Add pictures' }).waitFor({ state: 'detached' });
    };
    const d = await newFile(s, 'Collab document');
    await free(d);
    await d.getByRole('menuitem', { name: 'Insert', exact: true }).click();
    await d.getByRole('menuitem', { name: 'Picture…', exact: true }).click();
    await choose(d);
    await d.locator('.pic-credit').filter({ hasText: 'Test artist' }).waitFor();
    await d.reload(); await d.locator('.pic-credit').filter({ hasText: 'CC BY 4.0' }).waitFor();
    await d.close();
    // The same in a lesson, at a size the teacher sets, which stays for learners.
    await free(s.p);
    await s.p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);
    await s.p.locator('.task-insert').last().waitFor();
    await blankTask(s.p);
    await s.p.locator('.lesson-tools-row .tb-add').first().click();
    const gallery = s.p.getByRole('dialog', { name: 'Add to task' });
    await gallery.getByRole('searchbox', { name: 'Search what you can add' }).fill('picture');
    await gallery.getByRole('option', { name: 'Add picture', exact: true }).first().click();
    const pictures = s.p.getByRole('dialog', { name: 'Add pictures' });
    if (await pictures.getByRole('tab', { name: 'Design' }).count()) throw Error('The picture window still offers Design');
    await pictures.getByRole('radio', { name: 'Large' }).click();
    await choose(s.p);
    if (!await s.p.locator('.pic-node .pic-l').first().count()) throw Error('The picture did not use the chosen Large size');
    await s.p.locator('.pic-node .pic').first().click();
    const widthField = s.p.locator('.el-panel').getByRole('group', { name: 'Size on screen' }).getByRole('spinbutton', { name: 'Width' });
    await widthField.fill('180');
    await widthField.press('Enter');
    await s.p.waitForFunction(() => document.querySelector('.pic-node .pic')?.style.width === '180px');
    await s.p.locator('.save-state.saved').waitFor({ state: 'attached' });
    await s.p.reload();
    await s.p.locator('.task-pick').last().click({ position: { x: 14, y: 14 } });
    await s.p.locator('.pic-node').first().waitFor();
    if (await s.p.locator('.pic-node .pic').first().evaluate((el) => el.style.width) !== '180px') throw Error('Changed picture size did not survive a reload');
    await s.p.evaluate(() => { const fs = JSON.parse(localStorage.getItem('mockfs')); sessionStorage.setItem('mockuid', Object.keys(fs).find((k) => k.startsWith('users/') && fs[k].role === 'learner').split('/')[1]); });
    await s.p.goto(`${BASE}/learn/${s.demo.itemId}`);
    await s.p.locator('.task-row').last().locator('button').first().click();
    await s.p.locator('.pic-rendered img').first().waitFor();
    if (await s.p.locator('.pic-rendered .pic').first().evaluate((el) => el.style.width) !== '180px') throw Error('The learner does not see the size the teacher set');
    return s;
  },

  'Design has gone: old addresses, old files and pictures already in lessons': async (b) => {
    const s = await session(b, { owner: true }), p = s.p;
    // Files of kinds ELT Suite no longer has, and a picture in a lesson that came from a design.
    await p.evaluate(({ classId, itemId }) => {
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      for (const kind of ['design', 'storyboard']) fs['sharedDocs/old-' + kind] = { kind, title: 'Old ' + kind, owner: 'teacher1', ownerName: 'Arda', members: {}, memberIds: [], docKey: 'old-' + kind, createdAt: Date.now(), updatedAt: Date.now() };
      fs['sharedDocs/their-design'] = { kind: 'design', title: 'Their design', owner: 'colleague1', ownerName: 'Elif', members: { teacher1: { role: 'view', name: 'Arda', kind: 'teacher' } }, memberIds: ['teacher1'], docKey: 'their-design', createdAt: Date.now(), updatedAt: Date.now() };
      const root = `classes/${classId}/items/${itemId}/tasks/`;
      for (const k of Object.keys(fs)) if (k.startsWith(root)) delete fs[k];
      const src = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==';
      fs[root + 'old'] = { kind: 'task', title: 'The poster', instructions: '', order: 0, hidden: false, locked: false, content: { type: 'doc', content: [{ type: 'picture', attrs: { src, alt: 'A poster made in Design', size: 'm', mark: '', designerId: 'old-design' } }, { type: 'paragraph' }] } };
      localStorage.setItem('mockfs', JSON.stringify(fs));
    }, s.demo);
    await p.goto(`${BASE}/design`);
    await p.waitForURL(`${BASE}/my-files`);
    await p.getByText('+ New', { exact: true }).first().waitFor();
    for (const layout of ['Cards', 'A list', 'By month']) {
      await p.goto(`${BASE}/my-files?show=files`);
      await p.getByRole('button', { name: layout, exact: true }).click();
      await p.getByText('Old design', { exact: true }).first().waitFor();
      await p.getByText('Old storyboard', { exact: true }).first().waitFor();
    }
    await p.goto(`${BASE}/my-files?show=shared`);
    await p.getByRole('link', { name: /Their design/ }).waitFor();
    for (const id of ['old-design', 'their-design']) {
      await p.goto(`${BASE}/doc/${id}`);
      await p.getByText('This kind of file is no longer part of ELT Suite.').waitFor();
    }
    await p.goto(`${BASE}/`);
    await p.locator('.hm-desk').waitFor();
    await p.keyboard.press('ControlOrMeta+k');
    await p.getByRole('combobox', { name: 'Search ELT Suite' }).fill('Old design');
    await p.getByRole('option', { name: /Old design/ }).first().waitFor();
    await p.getByRole('combobox', { name: 'Search ELT Suite' }).fill('Designer');
    await p.waitForTimeout(300);
    if (await p.getByRole('option', { name: /^Design\b/ }).count()) throw Error('Search still finds Design');
    await p.keyboard.press('Escape');
    await p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);
    await p.getByRole('button', { name: /The poster/ }).first().click();
    await p.locator('.lesson-task-surface__preview').getByRole('img', { name: 'A poster made in Design' }).first().waitFor();
    await p.evaluate(() => { const fs = JSON.parse(localStorage.getItem('mockfs')); sessionStorage.setItem('mockuid', Object.keys(fs).find((k) => k.startsWith('users/') && fs[k].role === 'learner').split('/')[1]); });
    await p.goto(`${BASE}/learn/${s.demo.itemId}`);
    await p.locator('.task-row').first().locator('button').first().click();
    await p.locator('.pic-rendered img').first().waitFor();
    return s;
  },

  'Full-lesson AI stays hidden while task-level AI remains available': async (b) => {
    const s=await session(b);
    await s.p.evaluate(()=>{const fs=JSON.parse(localStorage.getItem('mockfs'));fs['aiPilot/teacher1']={enabled:true};localStorage.setItem('mockfs',JSON.stringify(fs));});
    await s.p.goto(`${BASE}/class/${s.demo.classId}/assistant`);
    await s.p.waitForURL(new RegExp(`/class/${s.demo.classId}$`));
    await s.p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);
    await openPlanning(s.p);
    const taskAi=aiJob(s.p,'Make a task with AI');
    await taskAi.waitFor();
    if(await taskAi.isDisabled()) throw Error('Task-level AI was hidden with full-lesson creation.');
    await axe(s.p,'Task-level AI entry',A11Y_FOUND);
    return s;
  },
  'New teacher signup, Get started and profile retry': async b => {
    const s = await session(b);
    await s.p.evaluate(() => {
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      fs['inviteCodes/ABCD-EF23'] = { code: 'ABCD-EF23', uses: 0, maxUses: 1, usedBy: {}, by: 'teacher1', byName: 'Arda', at: Date.now(), expires: 0 };
      localStorage.setItem('mockfs', JSON.stringify(fs));
      sessionStorage.removeItem('mockuid'); localStorage.removeItem('mockuid');
      sessionStorage.setItem('mockfs-faults', JSON.stringify([{ op: 'get', path: 'users/u', count: 1, delay: 1600 }]));
      sessionStorage.setItem('mockauth-profile-delay', '4000');
    });
    await s.p.goto(BASE + '/?code=ABCD-EF23');
    await see(s.p, 'h1:has-text("Make your teacher account")', 'signup from invitation');
    await s.p.getByRole('textbox', { name: 'Your name', exact: true }).fill('New Teacher');
    await s.p.getByRole('textbox', { name: 'Email', exact: true }).fill('new-teacher@example.com');
    await s.p.locator('input[type="password"]').fill('test-password-123');
    await s.p.getByRole('button', { name: 'Create my account', exact: true }).click();
    if (await s.p.locator('.welcome,.hm').count()) throw Error('Teacher UI opened before account setup completed');
    await see(s.p, '.hm', 'signup opens the teacher home after setup');
    await see(s.p, '.gs-line', 'new teacher can see Get started');
    console.log('Signup: profile confirmed and teacher home opened');
    const uid = await s.p.evaluate(() => sessionStorage.getItem('mockuid'));
    const profile = await s.p.evaluate(id => JSON.parse(localStorage.getItem('mockfs'))['users/' + id], uid);
    if (profile.role !== 'teacher' || profile.displayName !== 'New Teacher') throw Error('New teacher profile was not confirmed');
    await s.p.getByRole('button', { name: 'All steps', exact: true }).click();
    await s.p.getByRole('button', { name: /Write a Collab document/ }).click();
    await s.p.waitForURL('**/collab');
    await see(s.p, 'aside[aria-label="Guide: Write a Collab document"]', 'step guide opens beside Collab');
    await s.p.goto(BASE + '/welcome');
    await see(s.p, '.hm', 'retired welcome route returns to teacher home');
    const saved = await s.p.evaluate(id => { const f = JSON.parse(localStorage.getItem('mockfs')); return { user: f['users/' + id], code: f['inviteCodes/ABCD-EF23'] }; }, uid);
    if (saved.code.uses !== 1 || saved.user.role !== 'teacher') throw Error('Signup was repeated or its teacher profile was lost');
    await s.p.reload();
    await see(s.p, '.hm', 'completed signup stays complete');
    await s.p.evaluate(id => sessionStorage.setItem('mockfs-faults', JSON.stringify([{ op: 'get', path: 'users/' + id, count: 1, code: 'unavailable' }])), uid);
    await s.p.reload();
    await see(s.p, 'button:has-text("Try again")', 'profile loading can recover without a fabricated account');
    await see(s.p, '[role="alert"]:has-text("Your work is safe. Check your connection and try again.")', 'profile load error explains what failed');
    if (await s.p.locator('.hm').count()) throw Error('Teacher content opened with an unconfirmed profile');
    await axe(s.p, 'Teacher account setup recovery', A11Y_FOUND);
    await s.p.getByRole('button', { name: 'Try again' }).click();
    await see(s.p, '.hm', 'retry reloads the real teacher profile');
    return s;
  },
  'Feature discovery is optional, private and based on completed workflows': async (b) => {
    const s = await session(b);
    const saved = () => s.p.evaluate(() => Object.entries(JSON.parse(localStorage.getItem('mockfs') || '{}')).find(([k]) => k.startsWith('featureDiscovery/'))?.[1]);
    const usage = async () => (await saved())?.settings?.tracking === true;
    // Help loads just after the page: pressed before it is there, it still opens.
    await s.p.route('**/HelpAssistant*', async r => { await new Promise(done => setTimeout(done, 3000)); await r.continue(); });
    await s.p.goto(BASE + '/');
    await s.p.getByRole('button', { name: 'Help', exact: true }).click();
    await s.p.getByRole('dialog', { name: 'Help', exact: true }).waitFor();
    await s.p.unroute('**/HelpAssistant*');
    await openAssistant(s.p, 'discovery');
    // The tips are a plain list in Help: what each part does and its three steps, one open at a time.
    const tips = s.p.locator('#elt-help-panel .tips > details');
    await tips.first().waitFor();
    if (await tips.count() < 5) throw Error('Feature tips lost some of its parts.');
    if (!await tips.first().evaluate(d => d.open)) throw Error('The first tip should be open, to show what is inside.');
    await tips.nth(1).locator('summary').click();
    if (await s.p.locator('#elt-help-panel .tips > details[open]').count() !== 1) throw Error('One tip should be open at a time.');
    if (await tips.nth(1).locator('li').count() !== 3) throw Error('A tip should have its three steps.');
    if (await s.p.locator('#elt-help-panel').getByText('Not tried yet').count()) throw Error('Tips are off, so nothing should be counted or shown as not tried.');
    if (await usage()) throw Error('Reading the tips turned counting on.');
    await axe(s.p, 'Feature tips', A11Y_FOUND);
    for (const width of [320, 390, 1280]) {
      await s.p.setViewportSize({ width, height: 800 });
      const fits = await s.p.locator('#elt-help-panel').evaluate(el => { const r = el.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; });
      if (!fits) throw Error('Feature tips go off the screen at ' + width);
    }
    // One switch in Settings turns them on; only then is what you use counted.
    await s.p.goto(BASE + '/settings#set-feature-tips');
    const on = s.p.getByRole('switch', { name: 'Tips about features' });
    if (await on.getAttribute('aria-checked') !== 'false') throw Error('Tips should be off until they are turned on.');
    await on.click();
    await s.p.waitForFunction(() => document.querySelector('[role="switch"][aria-label="Tips about features"]')?.getAttribute('aria-checked') === 'true');
    await s.p.goto(BASE + '/');
    const d = await newFile(s, 'Collab document');
    await see(d, '.ProseMirror', 'created Collab document');
    await d.close();
    await openAssistant(s.p, 'discovery');
    await tips.first().waitFor();
    if (await tips.filter({ hasText: 'Collab' }).first().getByText('Not tried yet').count()) throw Error('Making a Collab document should count as trying it.');
    if (!await s.p.locator('#elt-help-panel').getByText('Not tried yet').count()) throw Error('Parts not used yet should say so.');
    await s.p.goto(BASE + '/settings#set-feature-tips');
    await on.waitFor();
    if (await on.getAttribute('aria-checked') !== 'true') throw Error('The choice was not kept.');
    await s.p.getByRole('button', { name: 'Delete the counts', exact: true }).click();
    await s.p.getByRole('dialog').getByRole('button', { name: /^Delete/ }).click();
    await s.p.waitForFunction(() => document.querySelector('[role="switch"][aria-label="Tips about features"]')?.getAttribute('aria-checked') === 'false');
    if (Object.keys((await saved())?.usage ?? {}).length) throw Error('What was counted should be gone.');
    return s;
  },
  'Help assistant: verified answers, browsing, fallback and phone layout': async (b) => {
    const s = await session(b);
    const panel = s.p.getByRole('dialog', { name: 'Help', exact: true });
    // The questions offered first are about the app you're in, and each is answered from the library.
    await s.p.goto(BASE + '/resource-hub');
    await openAssistant(s.p);
    await panel.getByRole('button', { name: 'How do I add a Resource Hub activity to my class?', exact: true }).click();
    await panel.getByRole('heading', { name: 'Teach, print or add a Resource Hub activity' }).waitFor();
    await s.p.goto(BASE + '/');
    await openAssistant(s.p);
    // A question the library answers word for word is answered at once: recording a lesson has its own answer now.
    for (const q of ['How do I make a lesson?', 'How do I add learners?', 'How do I teach live?', 'How do I print a lesson?']) await panel.getByRole('button', { name: q, exact: true }).waitFor();
    await panel.getByLabel('Ask how to use ELT Suite', { exact: true }).fill('How do I record a lesson?');
    const send = panel.getByRole('button', { name: 'Send', exact: true });
    if (await send.evaluate((b) => { const r = b.getBoundingClientRect(); return [...b.children].some((c) => { const x = c.getBoundingClientRect(); return x.left < r.left || x.right > r.right || x.width < 12; }); })) throw Error('The send button in Help cuts off its arrow.');
    await send.click();
    await panel.getByRole('heading', { name: 'Record an online lesson' }).waitFor();
    if (!await panel.getByText(/It’s off until ELT Suite and your organisation’s admins turn it on/).isVisible()) throw Error('Help should say that recording a lesson is off until it is turned on.');
    await panel.getByRole('button', { name: 'Start again' }).click();
    await panel.getByLabel('Ask how to use ELT Suite', { exact: true }).fill('I want to record some listening');
    await panel.getByRole('button', { name: 'Send', exact: true }).click();
    await panel.locator('.help-thinking .ai-mark.is-working').waitFor();
    await panel.getByRole('heading', { name: 'Make a listening recording' }).waitFor();
    await panel.getByRole('heading', { name: 'Turn a script into AI speech' }).waitFor();
    await panel.locator('.help-suggestion summary').click();
    await panel.getByText(/choose Draft with AI/).waitFor();
    if (await s.p.locator('.help-launch, .discovery-launch').count()) throw Error('Floating launchers still cover page content.');
    if (!await panel.getByText(/To record a lesson you teach online/).isVisible()) throw Error('The way to recording a lesson was lost.');
    await panel.getByRole('button', { name: 'Yes, this helped' }).click();
    await panel.getByText('Thank you.', { exact: true }).waitFor();
    await panel.getByLabel('Ask how to use ELT Suite', { exact: true }).fill('FAIL_TEST');
    await panel.getByRole('button', { name: 'Send', exact: true }).click();
    // Without AI, Help shows the topics that fit best; with none, it says so and how to go on.
    await panel.getByText('These topics fit your question best.', { exact: true }).waitFor();
    await panel.getByLabel('Ask how to use ELT Suite', { exact: true }).fill('Who won the football?');
    await panel.getByRole('button', { name: 'Send', exact: true }).click();
    await panel.getByRole('heading', { name: 'We don’t have an answer to that yet' }).waitFor();
    await panel.getByRole('button', { name: 'Topics', exact: true }).click();
    await panel.getByRole('searchbox').fill('files');
    await panel.locator('summary').filter({ hasText: 'Keep your resources together' }).click();
    await panel.getByRole('link', { name: /Open My Files/ }).waitFor();
    await panel.getByRole('button', { name: 'Ask', exact: true }).click();
    await panel.getByRole('button', { name: 'Start again' }).click();
    await panel.getByRole('heading', { name: 'What would you like to do?' }).waitFor();
    await axe(s.p, 'Help assistant desktop', A11Y_FOUND);
    await s.p.setViewportSize({ width: 390, height: 844 });
    await s.p.waitForTimeout(200);
    if (await panel.getAttribute('aria-modal') !== 'true') throw Error('Phone help must be modal.');
    const box = await panel.boundingBox();
    if (!box || box.x < 0 || box.width > 391 || box.height > 845) throw Error('Phone help overflows the viewport.');
    await axe(s.p, 'Help assistant phone', A11Y_FOUND);
    await panel.getByRole('button', { name: 'Topics', exact: true }).click();
    const category = panel.getByRole('button', { name: 'Category', exact: true });
    await category.click();
    const categoryMenu = s.p.locator('.sel-list:visible').last();
    const categoryVisible = await categoryMenu.evaluate(el => { const r = el.getBoundingClientRect(); const target = document.elementFromPoint(r.left + r.width / 2, r.top + 20); return r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight + 1 && !!target && el.contains(target); });
    if (!categoryVisible) throw Error('Help category dropdown is clipped or covered on a phone');
    await axe(s.p, 'Help category dropdown open on phone', A11Y_FOUND);
    await category.press('Escape');
    await category.click();
    const chosenCategory = (await categoryMenu.getByRole('option').nth(1).innerText()).trim();
    await categoryMenu.getByRole('option').nth(1).click();
    if (!(await category.innerText()).includes(chosenCategory)) throw Error('Help category dropdown did not keep the chosen category');
    await panel.getByRole('button', { name: 'Close help' }).click();
    await s.p.getByRole('button', { name: 'Help', exact: true }).waitFor();
    await s.p.setViewportSize({ width: 1280, height: 900 });
    await openAssistant(s.p, 'discovery');
    await panel.locator('.tips').waitFor();
    await openAssistant(s.p);
    await panel.locator('.tips').waitFor({ state: 'hidden' });
    await panel.getByLabel('Ask how to use ELT Suite', { exact: true }).waitFor();
    return s;
  },

  'Public header and footer: four places, a quiet Sign in, one main button, the learners’ link, and Sign in on a phone without opening the menu': async (b) => {
    const ctx=await b.newContext({viewport:{width:1440,height:900}}),p=await ctx.newPage(),errors=[];
    p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    await p.goto(BASE+'/pricing');
    const nav=p.getByRole('navigation',{name:'Main navigation'});
    await nav.getByRole('link',{name:'For schools'}).waitFor();
    const names=(await nav.locator(':scope > a').allInnerTexts()).map(t=>t.trim());
    if(names.join('|')!=='Resource Hub|Tour|For schools|Pricing')throw Error('Header places are not Resource Hub, Tour, For schools, Pricing: '+names.join('|'));
    if(await nav.locator('a[aria-current="page"]').innerText()!=='Pricing')throw Error('The current page is not marked');
    const line=await nav.locator('a[aria-current="page"]').evaluate(e=>getComputedStyle(e).borderBottomStyle+' '+getComputedStyle(e).borderBottomWidth);
    if(line!=='solid 2px')throw Error('The current page is not underlined: '+line);
    const bar=p.locator('.pub-header');
    const main=bar.locator('.pub-header-main');
    if(await main.innerText()!=='Ask for an invitation')throw Error('Main button should ask for an invitation while sign-up is closed');
    await main.click();const ask=p.getByRole('dialog',{name:'Ask for an invitation',exact:true});await ask.getByLabel('Your name',{exact:true}).waitFor();await ask.getByRole('button',{name:'Cancel',exact:true}).click();await ask.waitFor({state:'detached'});
    if(await bar.getByRole('link',{name:'Learner? Join a class'}).getAttribute('href')!=='https://learn.eltsuite.com/')throw Error('Learners’ link is wrong');
    for(const el of await bar.locator('.pub-header-actions > :visible').all()){const h=Math.round((await el.boundingBox()).height);if(h!==36)throw Error('Header control is '+h+' px, not 36');}
    await nav.getByRole('link',{name:'Resource Hub'}).click();await p.waitForURL(BASE+'/resources');
    await p.getByRole('heading',{name:'Resource Hub',level:1}).waitFor();
    await p.goto(BASE+'/explore');await p.waitForURL(BASE+'/tour');
    if(await nav.locator('a[aria-current="page"]').innerText()!=='Tour')throw Error('Tour is not marked on the tour page');
    const foot=p.getByRole('navigation',{name:'Footer'});
    const cols=await foot.locator('.pub-footer-group').evaluateAll(gs=>gs.map(g=>[...g.querySelectorAll('strong,a')].map(e=>e.textContent.trim()).join('|')));
    if(cols.join(' / ')!=='Explore|Resource Hub|Tour|Pricing / ELT Suite|About|Help|Contact|For schools / Trust|Trust and privacy|AI and your teaching|Privacy|Terms|Cookie policy|Safeguarding|Accessibility')throw Error('Footer columns: '+cols.join(' / '));
    if(await foot.getByRole('link',{name:'For schools'}).getAttribute('href')!=='mailto:arda@eltsuite.com?subject=ELT%20Suite%20for%20schools')throw Error('For schools does not email us');
    await p.locator('.pub-footer').getByText('For schools: email us, and we’ll work out a plan with you.').waitFor();
    await p.locator('.pub-footer-bottom').getByText(new Date().getFullYear()+' ELT Suite').waitFor();
    await p.locator('.pub-footer-bottom').getByText('Learners: join your class at').waitFor();
    await p.locator('.pub-footer-brand').getByText('Made for teachers. Built for teaching. Better together.').waitFor();
    await axe(p,'Public header and footer desktop',A11Y_FOUND);
    for(const w of [390,320]){
      await p.setViewportSize({width:w,height:740});await p.goto(BASE+'/about');
      const signin=bar.getByRole('link',{name:'Sign in',exact:true});
      const box=await signin.boundingBox();
      if(!box||box.y+box.height>64||box.x+box.width>w)throw Error('Sign in is not in the phone bar at '+w);
      if(await nav.isVisible())throw Error('The menu is open before it is asked for');
      await bar.getByRole('button',{name:'Menu'}).click();
      for(const n of ['Resource Hub','Tour','For schools','Pricing','Ask for an invitation','Learner? Join a class'])if(!await nav.getByRole(n==='Ask for an invitation'?'button':'link',{name:n,exact:true}).isVisible())throw Error(n+' is not in the phone menu at '+w);
      if(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1))throw Error('Header overflows at '+w);
      await axe(p,'Public header phone menu '+w,A11Y_FOUND);
      await p.keyboard.press('Escape');
      if(await nav.isVisible())throw Error('Escape does not close the menu');
    }
    if(errors.length)throw Error(errors.join('; '));return {ctx,errors};
  },
  // SOW-011 2.02: the school enquiry address is the one in the code (PublicSite.tsx SCHOOLS, the schools
  // page and the For schools data page). Arda confirms it; this only checks every way there mails it.
  'Public homepage footer: For schools shows the school enquiry address and opens an email to it, on a laptop and a phone, and the For schools pages email the same address': async (b) => {
    const ADDRESS='arda@eltsuite.com',errors=[];
    const ctx=await b.newContext({viewport:{width:1440,height:900}});
    // Each click on an email link is noted, then kept from opening a mail app in the test browser.
    await ctx.addInitScript(()=>{window.__mail=[];addEventListener('click',e=>{const a=e.target instanceof Element&&e.target.closest('a[href^="mailto:"]');if(!a)return;window.__mail.push({href:a.getAttribute('href'),prevented:e.defaultPrevented,target:a.target});e.preventDefault();});});
    const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
    const mails=async(link,subject,where,shown=false)=>{
      const href=await link.getAttribute('href'),url=new URL(href);
      if(url.protocol!=='mailto:'||decodeURIComponent(url.pathname)!==ADDRESS)throw Error(where+' does not email '+ADDRESS+': '+href);
      if(subject!==undefined&&(url.searchParams.get('subject')??'')!==subject)throw Error(where+' has the subject “'+url.searchParams.get('subject')+'”');
      const before=p.url();await link.click();
      // On the public pages our address shows first, with a button to copy it: an email link does nothing for many people.
      if(shown){
        const box=p.getByRole('dialog',{name:'ELT Suite for schools'});await box.getByText(ADDRESS).waitFor();await box.getByRole('button',{name:'Copy the address'}).waitFor();
        await p.evaluate(()=>window.__mail.splice(0));await box.getByRole('link',{name:'Open my email app'}).click();
      }
      const sent=await p.evaluate(()=>window.__mail.splice(0));
      if(sent.length!==1||sent[0].href!==href)throw Error(where+' did not open an email when clicked');
      if(sent[0].prevented)throw Error('The page stops '+where+' from opening an email');
      if(sent[0].target)throw Error(where+' opens a new window instead of an email');
      if(p.url()!==before)throw Error(where+' leaves the page');
      if(shown)await p.keyboard.press('Escape');
    };
    const footerLink=()=>p.getByRole('navigation',{name:'Footer'}).getByRole('link',{name:'For schools',exact:true});
    for(const width of [1440,390]){
      await p.setViewportSize({width,height:width>400?900:844});
      await p.goto(BASE+'/');await footerLink().scrollIntoViewIfNeeded();
      if(!await footerLink().isVisible())throw Error('For schools is not in the footer at '+width);
      await mails(footerLink(),'ELT Suite for schools','For schools in the footer at '+width,true);
    }
    await p.setViewportSize({width:1440,height:900});
    // The schools page (the old Professional learning address opens it too), and the For schools data page.
    await p.goto(BASE+'/professional-learning');await p.waitForURL(BASE+'/schools');
    await mails(p.locator('main').getByRole('link',{name:'Email us'}),'','Email us on the schools page');
    await p.goto(BASE+'/data-processing');
    const data=p.locator('main a[href^="mailto:"]');await data.first().waitFor();
    for(const [i,link] of (await data.all()).entries())await mails(link,undefined,'Email link '+(i+1)+' on For schools: how we handle data');
    if(errors.length)throw Error(errors.join('; '));return {ctx,errors};
  },
  'Public home: one lesson three ways, a look for each class, AI said plainly, clips that play once, and the questions': async (b) => {
    const ctx=await b.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'}),p=await ctx.newPage(),errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('console',m=>m.type()==='error'&&!NOISE.some(n=>n.test(m.text()))&&errors.push(m.text().slice(0,240)));
    await p.goto(BASE+'/');
    const hero=p.locator('.hp-hero');
    await hero.getByRole('heading',{level:1,name:'Your English lessons, ready to teach.'}).waitFor();
    if(await p.getByRole('heading',{level:1}).count()!==1)throw Error('The home page has more than one main heading');
    // The main button opens a short form while sign-up is closed; closing it leaves the page as it was.
    await hero.getByRole('button',{name:'Ask for an invitation',exact:true}).click();
    const ask=p.getByRole('dialog',{name:'Ask for an invitation',exact:true});await ask.getByLabel('Your name',{exact:true}).waitFor();await axe(p,'Ask for an invitation',A11Y_FOUND);
    await ask.getByRole('button',{name:'Cancel',exact:true}).click();await ask.waitFor({state:'detached'});
    // While sign-up is closed, the page says so beside the button, before anyone presses it.
    await hero.getByText('Open by invitation for now',{exact:false}).waitFor();
    if(await hero.getByRole('link',{name:'Look through a lesson'}).getAttribute('href')!=='/resources')throw Error('Look through a lesson does not go to the Resource Hub');
    // One lesson on a screen, on a phone and on paper, with a line about each.
    const loaded=async(where,n)=>{const imgs=where.locator('img');if(await imgs.count()!==n)throw Error('Expected '+n+' pictures, found '+await imgs.count());
      for(const i of await imgs.all())if(!await i.evaluate(async e=>{e.loading='eager';try{await e.decode()}catch{};return e.naturalWidth>700}))throw Error('A picture did not load: '+await i.getAttribute('src'));};
    await loaded(hero,3);
    if((await hero.locator('.hp-ways h2').allInnerTexts()).join('|')!=='Online|In class, with phones|On paper')throw Error('The three ways to teach are not named');
    // The parts of the page, in order.
    const parts=await p.locator('main > section').evaluateAll(l=>l.map(e=>e.id).filter(Boolean));
    if(parts.join('|')!=='live|hub|activities|worksheets|classes|language|ai|questions')throw Error('The parts are not in the agreed order: '+parts.join('|'));
    if(await p.locator('#hub').getByRole('link',{name:'Browse the Resource Hub'}).getAttribute('href')!=='/resources')throw Error('Browse the Resource Hub does not go to /resources');
    // The same task in the three looks a class can have.
    await loaded(p.locator('#classes'),3);
    if((await p.locator('#classes h3').allInnerTexts()).join('|')!=='Regular|Exam Prep|Young learner')throw Error('The looks are not the three a class can have');
    await loaded(p.locator('#ai'),1);await p.locator('#ai').getByText('You can leave AI out completely.').waitFor();
    if(await p.locator('#ai').getByRole('link',{name:'How AI works here'}).getAttribute('href')!=='/ai-and-your-teaching')throw Error('How AI works here goes to the wrong page');
    // Language: one part open at a time, with its own picture.
    const lang=p.locator('#language');
    for(const [name,src] of [['Timelines for tenses','home-timeline'],['Gaps, choices and matching','home-questions'],['Learner A and Learner B','home-partners'],['Grammar and sounds','home-language']]){
      await lang.getByRole('button',{name}).click();
      await lang.locator(`img[src="/shots/${src}.webp"]`).waitFor();
      if(await lang.locator('.hp-choices p:visible').count()!==1)throw Error('More than one language part is open');
    }
    // The questions open and close, one at a time.
    const qs=p.locator('#questions');
    if(await qs.getByRole('button',{expanded:true}).count()!==1)throw Error('One question should start open');
    await qs.getByRole('button',{name:'What does it cost?'}).click();
    await qs.getByText('The Teacher plan is £10 a month').waitFor();
    if(await qs.getByRole('button',{expanded:true}).count()!==1)throw Error('Two questions are open');
    await qs.getByRole('button',{name:'What does it cost?'}).click();
    if(await qs.locator('p:visible').count())throw Error('A question does not close');
    await p.getByText('I built ELT Suite for teachers like you. I’d love to hear what you think. — Arda').waitFor();
    if(await p.locator('.hc').getByRole('img').count())throw Error('The closing part shows an empty picture');
    if(await p.locator('video[src]').count())throw Error('A clip loads with reduced motion on');
    await axe(p,'Public home desktop',A11Y_FOUND);
    // Without reduced motion a clip plays once when it is on screen, has no sound, then rests; pointing plays it again.
    const moving=await b.newContext({viewport:{width:1440,height:900},reducedMotion:'no-preference'});
    try{
      const m=await moving.newPage();await m.goto(BASE+'/');
      const clip=m.locator('.hp-game-wide video');
      // The test server mounts a page twice and goes to its top again, so scroll once more if that took it back.
      const inView=()=>clip.evaluate(v=>{const r=v.parentElement.getBoundingClientRect();return Math.min(innerHeight,r.bottom)-Math.max(0,r.top)>r.height*.9});
      for(let n=0;n<20;n++){await clip.scrollIntoViewIfNeeded();await m.waitForTimeout(250);if(await inView())break;}
      if(!await inView())throw Error('The clip does not fit on the screen');
      const playable=await m.evaluate(()=>document.createElement('video').canPlayType('video/mp4; codecs="avc1.42E01E"'));
      await m.waitForFunction(()=>document.querySelector('.hp-game-wide video')?.getAttribute('src')==='/shots/home-ladders.mp4');
      if(!await clip.evaluate(v=>v.muted&&!v.loop&&v.playsInline&&!v.controls))throw Error('A clip is not silent and playing once');
      if(playable){
        // Scrolled past part-way, it stops, and carries on when it is back on screen.
        await m.waitForFunction(()=>document.querySelector('.hp-game-wide video').currentTime>.2,null,{timeout:15000}).catch(()=>{throw Error('The clip did not start')});
        await m.evaluate(()=>scrollTo({top:document.body.scrollHeight,behavior:'instant'}));
        await m.waitForFunction(()=>document.querySelector('.hp-game-wide video').paused,null,{timeout:5000}).catch(()=>{throw Error('The clip plays on off screen')});
        await clip.scrollIntoViewIfNeeded();
        await m.waitForFunction(()=>document.querySelector('.hp-game-wide video').ended,null,{timeout:15000}).catch(()=>{throw Error('The clip did not play to its end')});
        if(await clip.evaluate(v=>v.duration)>5.2)throw Error('A clip is longer than five seconds');
        await m.waitForTimeout(800);if(!await clip.evaluate(v=>v.ended))throw Error('The clip starts again by itself');
        await m.mouse.move(5,5);await m.locator('.hp-game-wide .hp-pic').first().hover();
        await m.waitForFunction(()=>!document.querySelector('.hp-game-wide video').ended,null,{timeout:4000}).catch(()=>{throw Error('Pointing at the clip does not play it again')});
      }else if(await clip.evaluate(v=>v.classList.contains('on')))throw Error('A clip that can’t play covers its picture');
    }finally{await moving.close();}
    // A phone: everything fits, and each picture shows a closer part of the app.
    for(const width of [390,320]){
      const phone=await b.newContext({viewport:{width,height:800},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
      try{
        const q=await phone.newPage();q.on('pageerror',e=>errors.push(e.message));await q.goto(BASE+'/');
        await q.getByRole('heading',{level:1,name:'Your English lessons, ready to teach.'}).waitFor();
        if(await q.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1))throw Error('The home page overflows at '+width);
        const [t,v]=await Promise.all([q.locator('.hp-hero-text').boundingBox(),q.locator('.hp-three').boundingBox()]);
        if(!(v.y>=t.y+t.height-1))throw Error('On a phone the picture is not under the text');
        const zoom=await q.locator('#ai .hp-pic').evaluate(e=>e.querySelector('img').getBoundingClientRect().width/e.getBoundingClientRect().width);
        if(zoom<2)throw Error('On a phone the picture is not a closer part ('+zoom.toFixed(1)+')');
        if(width===390)await axe(q,'Public home phone',A11Y_FOUND);
      }finally{await phone.close();}
    }
    if(errors.length)throw Error(errors.join('; '));return {ctx,errors};
  },
  'Lesson editor: instructions take links and Refer to, both side panes hide, and the whole lesson copies as text with its board game': async (b) => {
    const s=await session(b);
    const demo=await s.p.evaluate(async()=>(await import('/test/public-shots-seed.ts')).seedPublicShots());
    const p=s.p;
    await p.goto(`${BASE}/class/${demo.classId}/lesson/${demo.itemId}`);
    await p.locator('.frame-body .ProseMirror').first().waitFor();
    await p.locator('.task-list').first().waitFor().then(()=>p.evaluate(()=>(localStorage.setItem('ll.sheetView',''),window.dispatchEvent(new CustomEvent('elt:lesson-view',{detail:'screen'})))));
    await p.locator('.task-list .task-row').nth(1).click();
    await p.locator('.instr-wrap .ProseMirror').first().waitFor();
    // A link in the instruction: select “Task 1” and link it to the first task. The lesson's row of tools acts on the instruction.
    const bar=p.locator('.lesson-tools-row .toolbar').first();
    await p.locator('.instr-wrap .ProseMirror').first().click();
    await p.locator('.lesson-tools-row .toolbar.tb-field').waitFor();
    for(const [name,what] of [['Link to a task, a learner or a web page','Link']])if(!await bar.getByRole('button',{name}).isEnabled())throw Error(`The instruction has no ${what} button`);
    await p.locator('.instr-wrap .ProseMirror').first().evaluate(el=>{const ed=el.editor;let at=-1;ed.state.doc.descendants((n,pos)=>{if(at<0&&n.isText&&n.text.includes('Task 1'))at=pos+n.text.indexOf('Task 1');});ed.chain().focus().setTextSelection({from:at,to:at+6}).run();});
    await bar.getByRole('button',{name:'Link to a task, a learner or a web page'}).click();
    const pop=p.getByRole('dialog',{name:'Link'});await pop.waitFor();
    await pop.locator('.link-item',{hasText:'Useful language'}).click();
    await p.waitForFunction(()=>!!document.querySelector('.instr-wrap .ProseMirror [data-lesson-link], .instr-wrap .ProseMirror a, .instr-wrap .ProseMirror .lesson-link'));
    if(!(await p.locator('.instr-wrap .ProseMirror').first().evaluate(el=>JSON.stringify(el.editor.getJSON()))).includes('"lessonLink"'))throw Error('The instruction link was not kept');
    // Both side panes hide, and the task takes the room.
    const width=()=>p.locator('.center-col').first().evaluate(e=>e.getBoundingClientRect().width);
    const before=await width();
    await p.getByRole('button',{name:'Hide the task settings'}).click();
    await p.locator('.lesson-layout > .task-side').first().waitFor({state:'hidden',timeout:2000}).catch(()=>{throw Error('The task settings stay on screen after Hide');});
    const mid=await width();if(mid<before+150)throw Error(`Hiding the settings only widened the task by ${mid-before}px`);
    await p.getByRole('button',{name:'Hide the task list'}).click();
    await p.locator('.lesson-layout > .task-list').first().waitFor({state:'hidden',timeout:2000}).catch(()=>{throw Error('The task list stays on screen after Hide');});
    if(await width()<mid+150)throw Error('Hiding the task list did not widen the task');
    await p.getByRole('button',{name:'Show the task settings'}).click();await p.getByRole('button',{name:'Show the task list'}).click();
    await p.locator('.lesson-layout > .task-side').first().waitFor();
    // Edit › Copy as text › Copy the lesson as text: every task, with its title and its questions in brackets.
    await p.evaluate(()=>{window.__suiteCopied='';navigator.clipboard.writeText=async t=>{window.__suiteCopied=t;};});
    await p.getByRole('menubar',{name:'Lesson menus'}).getByRole('menuitem',{name:'Edit',exact:true}).click();
    await p.getByRole('menu',{name:'Edit',exact:true}).getByRole('menuitem',{name:'Copy as text',exact:true}).click();
    await p.getByRole('menu',{name:'Copy as text',exact:true}).getByRole('menuitem',{name:'Copy the lesson as text',exact:true}).click();
    await p.waitForFunction(()=>!!window.__suiteCopied);
    const copied=await p.evaluate(()=>window.__suiteCopied),titles=copied.match(/^# .+$/gm)??[],rows=await p.locator('.task-list .task-row').count();
    if(titles.length<rows)throw Error(`The copied lesson has ${titles.length} titles for ${rows} tasks`);
    if(!/^\{board game:/m.test(copied)||/SuiteScript|"type"/.test(copied))throw Error('The board game is not in the copied lesson in its plain form');
    if(s.errors.length)throw Error(s.errors.join('; '));
    return s;
  },
  'Lesson editor: what you type goes in the Link window, lists stay in sight in a window, and no bar covers the symbol keys': async (b) => {
    const s=await session(b);const p=s.p,demo=s.demo;
    await p.evaluate(async(d)=>{
      const fs=await import('/test/mock/firestore.ts'),{addTask}=await import('/src/lib/tasks.ts');
      const prefix=`classes/${d.classId}/items/${d.itemId}/tasks/`,store=JSON.parse(localStorage.getItem('mockfs'));
      for(const k of Object.keys(store))if(k.startsWith(prefix))await fs.deleteDoc(fs.doc({},k));
      await addTask(d.classId,d.itemId,0,'task',{title:'Museum',instructions:'Read the text.',content:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Sam went to the museum.'}]}]}});
      await fs.setDoc(fs.doc({},'aiPilot','teacher1'),{enabled:true});
    },demo);
    await p.goto(`${BASE}/class/${demo.classId}/lesson/${demo.itemId}`);
    const text=p.locator('.task-editor .ProseMirror').first();await text.waitFor();await text.click();
    // Ctrl+K on a word: the address goes in the window, never over the word.
    await text.evaluate(el=>{const ed=el.editor;ed.chain().focus().setTextSelection({from:17,to:23}).run();});
    await p.keyboard.press('Control+k');
    const link=p.getByRole('dialog',{name:'Link'});await link.waitFor();
    await p.waitForFunction(()=>!!document.activeElement?.closest('[role="dialog"]'));
    await p.keyboard.type('www.example.com');
    if(!/Sam went to the museum\./.test(await text.innerText()))throw Error('Typing in the Link window changed the text: '+await text.innerText());
    await p.keyboard.press('Enter');await link.waitFor({state:'detached'});
    if(await text.locator('a[href^="https://www.example.com"]').innerText()!=='museum')throw Error('The link is not on the word that was selected');
    const add=async(find)=>{await p.locator('.lesson-tools-row .tb-add').first().click();const g=p.getByRole('dialog',{name:'Add to task',exact:true});await g.getByRole('searchbox',{name:'Search what you can add'}).fill(find);return g;};
    // The symbol keyboard: nothing lies over its keys.
    await(await add('IPA')).getByRole('option',{name:/IPA/}).first().click();
    const keys=p.locator('.ipa-keys');await keys.waitFor();await p.waitForTimeout(500);
    const covered=await keys.locator('.ipa-row button').evaluateAll(all=>all.filter(k=>{const r=k.getBoundingClientRect(),y=r.y+r.height/2;if(y<0||y>innerHeight||!r.width)return false;const at=document.elementFromPoint(r.x+r.width/2,y);return !!at?.closest('.el-bar');}).map(k=>k.textContent));
    if(covered.length)throw Error('The item’s bar covers symbols: '+covered.join(' '));
    await p.keyboard.press('Escape');
    // Add a PDF: the search box is one line high and the list is under it.
    await(await add('PDF')).getByRole('option',{name:/PDF/}).first().click();
    const pdf=p.getByRole('dialog',{name:'Add a PDF'});await pdf.waitFor();
    const find=await pdf.getByRole('searchbox').first().boundingBox();
    if(!find||find.height>40)throw Error('The PDF search box is '+find?.height+' px high');
    await pdf.getByText(/No PDFs in My Files yet/).waitFor();
    await p.keyboard.press('Escape');await pdf.waitFor({state:'detached'});
    // Use your own AI opens on its steps, with the guide to copy and a place to paste.
    await p.locator('.task-insert').last().locator('summary').click();
    const addTaskWin=p.getByRole('dialog',{name:'Add a task'});
    await addTaskWin.getByRole('tab',{name:'Use your own AI'}).click();
    await addTaskWin.getByRole('button',{name:'Use your own AI',exact:true}).click();
    await p.getByRole('dialog',{name:'Use your own AI'}).getByText('Say what you want',{exact:true}).waitFor();
    if(await p.getByRole('textbox',{name:'SuiteScript source'}).count())throw Error('Use your own AI opened a page of code');
    return s;
  },
  'Lesson editor: an instruction’s links use the task’s Link button and panel, learners follow them, and paper prints their words': async (b) => {
    const s=await session(b);const p=s.p,demo=s.demo;
    const ids=await p.evaluate(async(d)=>{
      const fs=await import('/test/mock/firestore.ts'),{addTask}=await import('/src/lib/tasks.ts');
      const prefix=`classes/${d.classId}/items/${d.itemId}/tasks/`,store=JSON.parse(localStorage.getItem('mockfs'));
      for(const k of Object.keys(store))if(k.startsWith(prefix))await fs.deleteDoc(fs.doc({},k));
      const P=(...c)=>({type:'paragraph',content:c}),T=t=>({type:'text',text:t});
      const warm=await addTask(d.classId,d.itemId,0,'task',{title:'Warm-up',instructions:'Talk with a partner.',content:{type:'doc',content:[P(T('What did you do at the weekend?'))]}});
      const read=await addTask(d.classId,d.itemId,1,'task',{title:'Reading',instructions:'Read the text. Then go back to the warm-up and see the BBC page.',content:{type:'doc',content:[P(T('Sam went to the '),{type:'text',text:'museum',marks:[{type:'link',attrs:{href:'https://example.org/museum'}}]},T(' on Saturday.'))]}});
      return {warm,read};
    },demo);
    await p.goto(`${BASE}/class/${demo.classId}/lesson/${demo.itemId}`);
    await p.locator('.task-list .task-row').nth(1).click();
    const instr=p.locator('.frame-head .instr-wrap .ProseMirror').first();await instr.waitFor();await instr.click();
    // The same Link button as the task's own: the lesson's one row of tools acts on the instruction. One control per job.
    const NAME='Link to a task, a learner or a web page';
    await p.locator('.lesson-tools-row .toolbar.tb-field').waitFor();
    if(await p.locator('.frame-head .instr-bar').count())throw Error('The instruction has a bar of its own besides the lesson’s row');
    if(!await p.locator(`.lesson-tools-row [aria-label="${NAME}"]`).isEnabled())throw Error('The row’s Link button is not ready for the instruction');
    const pick=(w)=>instr.evaluate((el,w)=>{const ed=el.editor;let at=-1;ed.state.doc.descendants((n,pos)=>{if(at<0&&n.isText&&n.text.includes(w))at=pos+n.text.indexOf(w);});ed.chain().focus().setTextSelection({from:at,to:at+w.length}).run();},w);
    const bar=p.locator('.lesson-tools-row .toolbar').first(),pop=p.getByRole('dialog',{name:'Link'});
    await pick('the warm-up');await bar.getByRole('button',{name:NAME}).click();await pop.waitFor();
    await pop.locator('.link-item',{hasText:'Warm-up'}).click();
    await pick('the BBC page');await bar.getByRole('button',{name:NAME}).click();await pop.waitFor();
    await pop.getByRole('tab',{name:'Web page'}).click();
    await pop.getByLabel('Web address').fill('https://www.bbc.co.uk/learningenglish');
    await pop.getByRole('button',{name:'Add link'}).click();
    const where={c:demo.classId,i:demo.itemId,t:ids.read};
    await p.waitForFunction(({c,i,t})=>{const s=JSON.stringify(JSON.parse(localStorage.getItem('mockfs'))[`classes/${c}/items/${i}/tasks/${t}`]?.instrDoc??{});return s.includes('"lessonLink"')&&s.includes('bbc.co.uk');},where,{timeout:10000}).catch(()=>{throw Error('The instruction’s links were not saved');});
    // On paper the links print as their words, as links in the task do.
    const paper=await p.evaluate(async({c,i,t})=>{
      const task=JSON.parse(localStorage.getItem('mockfs'))[`classes/${c}/items/${i}/tasks/${t}`];
      const {flattenTask}=await import('/src/lib/worksheet.ts'),{worksheetHtml}=await import('/src/lib/worksheetHtml.ts');
      const ws=flattenTask({...task,id:t});
      const html=worksheetHtml('Lesson',[{kind:'task',task:ws}],{header:true,key:false,notes:false,paper:'A4',columns:1,accent:'#13579b',className:'Demo class',origin:location.origin});
      const head=html.match(/<span class="ex-text">([\s\S]*?)<\/span><\/div><div class="ex-body">/)?.[1]??'';
      return {words:head.replace(/<[^>]+>/g,''),anchors:(head.match(/<a\b/g)||[]).length,rich:!!ws.instrRuns};
    },where);
    if(!paper.rich||paper.words.trim()!=='Read the text. Then go back to the warm-up and see the BBC page.')throw Error('The instruction prints as: '+paper.words);
    if(paper.anchors)throw Error('The instruction’s links print as links, not as their words');
    // Learners follow a link to another task from the instruction, as from the task.
    await p.goto(`${BASE}/dev.html?as=Mia`);
    await p.waitForFunction(()=>!!window.__mockDone && sessionStorage.getItem('mockuid')!=='teacher1');
    await p.goto(`${BASE}/learn/${demo.itemId}`);
    await p.locator('.task-row',{hasText:'Reading'}).first().click();
    const link=p.locator('.frame-head .task-instr .lesson-link').first();await link.waitFor();
    if(await link.isDisabled())throw Error('A learner can’t follow the link in the instruction');
    if(await p.locator('.frame-head .task-instr a.web-link').getAttribute('href')!=='https://www.bbc.co.uk/learningenglish')throw Error('The instruction’s web link is not shown to learners');
    await link.click();
    await p.locator('.frame-head .task-title',{hasText:'Warm-up'}).waitFor({timeout:5000}).catch(()=>{throw Error('The instruction’s link did not open the Warm-up task');});
    return s;
  },
  'Lesson editor: Backspace and Ctrl+Backspace around gaps, choices, pictures, symbols, lists, tables and selected parts, in the task and its instruction, raise no error': async (b) => {
    const s=await session(b);const p=s.p,demo=s.demo;
    await p.evaluate(async(d)=>{
      const fs=await import('/test/mock/firestore.ts'),{addTask}=await import('/src/lib/tasks.ts');
      const prefix=`classes/${d.classId}/items/${d.itemId}/tasks/`,store=JSON.parse(localStorage.getItem('mockfs'));
      for(const k of Object.keys(store))if(k.startsWith(prefix))await fs.deleteDoc(fs.doc({},k));
      const P=(...c)=>({type:'paragraph',content:c}),T=t=>({type:'text',text:t});
      const pic='data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="#c9dbe8"/></svg>');
      await addTask(d.classId,d.itemId,0,'task',{title:'Keys',instructions:'Read and choose the answer.',content:{type:'doc',content:[
        P(T('I '),{type:'gap',attrs:{id:'g1',answers:['have']}},{type:'gap',attrs:{id:'g2',answers:['been']}},T(' to '),{type:'choice',attrs:{id:'c1',options:['Paris','Rome'],correct:0}},T(' x')),
        P({type:'sym',attrs:{text:'★',shape:'box',tone:'ink'}},T('star '),{type:'picture',attrs:{src:pic,alt:'',size:'s'}},T(' end')),
        {type:'mcq',attrs:{id:'q1',prompt:'Pick one.',options:['a','b'],correct:0}},
        {type:'bulletList',content:[{type:'listItem',content:[P(T('one'))]},{type:'listItem',content:[{type:'paragraph'}]},{type:'listItem',content:[P(T('three'))]}]},
        {type:'table',content:[{type:'tableRow',content:[{type:'tableHeader',content:[P(T('A'))]},{type:'tableHeader',content:[P(T('B'))]}]},{type:'tableRow',content:[{type:'tableCell',content:[P(T('x'))]},{type:'tableCell',content:[{type:'paragraph'}]}]}]},
        P(T('after the table')),
      ]}});
    },demo);
    await p.goto(`${BASE}/class/${demo.classId}/lesson/${demo.itemId}`);
    await p.locator('.task-list .task-row').first().click();
    await p.locator('.frame-head .instr-wrap .ProseMirror').first().waitFor();
    // Every place the caret can be, and every part that can be selected: press the key for real, then put the words back.
    for(const sel of ['.frame-body .task-editor .ProseMirror.has-el-bar','.frame-head .instr-wrap .ProseMirror']){
      const orig=await p.evaluate(s=>JSON.stringify(document.querySelector(s).editor.getJSON()),sel);
      const size=await p.evaluate(s=>document.querySelector(s).editor.state.doc.content.size,sel);
      for(const key of ['Backspace','Control+Backspace'])for(const kind of ['caret','node'])for(let pos=0;pos<=size;pos++){
        const ok=await p.evaluate(({s,pos,kind})=>{const ed=document.querySelector(s).editor,doc=ed.state.doc;try{if(kind==='caret'){if(!doc.resolve(pos).parent.inlineContent)return false;ed.chain().focus().setTextSelection(pos).run();}else{const n=doc.nodeAt(pos);if(!n||n.isText||n.type.name==='paragraph')return false;ed.chain().focus().setNodeSelection(pos).run();}return true;}catch{return false;}},{s:sel,pos,kind});
        if(!ok)continue;
        const before=s.errors.length;
        await p.keyboard.press(key);await p.waitForTimeout(30);
        if(s.errors.length>before)throw Error(`${key} with the ${kind} at ${pos} in ${sel}: ${s.errors.slice(before).join('; ')}`);
        await p.evaluate(({s,orig})=>document.querySelector(s).editor.commands.setContent(JSON.parse(orig),false),{s:sel,orig});
      }
    }
    return s;
  },
  'Public home, Resource Hub, Tour and pricing: new activities on the home page, filters win over keywords, open and locked activities, and the Hub’s tick boxes': async (b) => {
    const s=await session(b);const p=s.p;
    await p.evaluate(()=>{const fs=JSON.parse(localStorage.getItem('mockfs'));fs['superAdmins/teacher@example.com']={name:'Arda',by:'x',byName:'The owner',at:Date.now()};localStorage.setItem('mockfs',JSON.stringify(fs));});
    // The Hub's two tick boxes, beside a linked lesson's details, and the homepage date they record.
    await p.setViewportSize({width:1440,height:900});
    await p.evaluate(()=>{const fs=JSON.parse(localStorage.getItem('mockfs'));fs['sharedDocs/hublf']={owner:'teacher1',ownerName:'Arda',title:'Plans lesson',kind:'lesson',standaloneLesson:true,docKey:'hublf-key',members:{},memberIds:[],createdAt:Date.now(),updatedAt:Date.now()};localStorage.setItem('mockfs',JSON.stringify(fs));});
    await p.goto(`${BASE}/resource-hub/admin`);
    await p.getByRole('button',{name:'Link a lesson',exact:true}).click();
    await p.getByText('Plans lesson').click();await p.getByRole('button',{name:'Link lesson',exact:true}).click();
    await p.getByRole('checkbox',{name:/Open to visitors/}).check();
    await p.getByRole('checkbox',{name:/Show on the homepage/}).check();
    await p.getByText(/In “New in the Resource Hub” since/).waitFor();
    // The details keep themselves: there is no Save button.
    await p.waitForFunction(()=>Object.entries(JSON.parse(localStorage.getItem('mockfs'))).some(([k,v])=>k.startsWith('resourceHubDrafts/')&&v.openToVisitors===true&&v.onHomeAt>0),null,{timeout:8000}).catch(()=>{throw Error('The tick boxes were not saved with the draft')});
    await p.evaluate(async()=>(await import('/test/public-hub-seed.ts')).seedPublicHub());
    await p.goto(`${BASE}/classes`);await p.getByRole('button',{name:'Account',exact:true}).click();await p.getByRole('menuitem',{name:'Sign out',exact:true}).click();
    await p.locator('.pub-design-home').waitFor();
    // The newest ticked activities, newest first, with their date, in place of the worksheets that wait there.
    await p.locator('#hub a.hp-sheet-link').first().waitFor();
    const cards=await p.locator('#hub a.hp-sheet-link > strong').allInnerTexts();
    if(cards.join('|')!=='Expressing opinions|Weekend plans|Have you ever…?')throw Error('New in the Resource Hub: '+cards.join('|'));
    await p.locator('#hub a.hp-sheet-link').first().getByText('Added 3 December').waitFor();
    if(await p.locator('#hub a.hp-sheet-link').first().getAttribute('href')!=='/resources/pub-opinions')throw Error('A new activity does not open its page');
    await axe(p,'Public homepage sections',A11Y_FOUND);
    // 2.12: open activities first; filters win over keywords; level codes work; one click removes the last filter.
    await p.goto(BASE+'/resources');
    await p.locator('.ph-card').first().waitFor();
    if((await p.locator('.ph-card-copy > strong').first().innerText())!=='Expressing opinions')throw Error('Open activities do not come first');
    await p.locator('.ph-card').first().getByText('Open to preview').waitFor();
    await p.locator('.ph-card').nth(1).getByText('With an account').waitFor();
    const search=p.getByRole('searchbox',{name:'Search activities'});
    await search.fill('C1');await p.getByRole('status').getByText('1 activity').waitFor();
    await search.fill('debate');
    await p.getByRole('button',{name:'Level',exact:true}).click();await p.getByRole('option',{name:'A2',exact:true}).click();
    await p.getByText('No activities match all your filters. Try removing one.').waitFor();
    await p.getByRole('button',{name:'Remove “Level: A2”'}).click();
    await p.locator('.ph-card-copy > strong',{hasText:'Balloon debate'}).waitFor();
    await search.fill('volcanoes');await p.getByText('We couldn’t find “volcanoes”. Try fewer or simpler words.').waitFor();
    await p.getByRole('button',{name:'Clear the search'}).click();await p.locator('.ph-card').first().waitFor();
    await p.getByRole('button',{name:'Works online'}).click();
    await p.getByRole('button',{name:'Remove Works online'}).waitFor();
    await axe(p,'Public Resource Hub',A11Y_FOUND);
    // 2.13: an open activity.
    await p.goto(BASE+'/resources/pub-opinions');
    // Its pages are the printed ones: the learner pages, the teacher's notes and the answers.
    await p.locator('.pa-pages img.hb-pv-page').first().waitFor({timeout:30000});
    const printed=p.frameLocator('.pa-pages .printed-sheet iframe');
    await p.getByRole('tab',{name:'Teacher’s notes'}).click();
    await printed.getByText('Learners complete the phrases alone, then check in pairs.').waitFor();
    await p.getByRole('tab',{name:'Answers'}).click();
    await printed.locator('.unit.key').filter({hasText:'opinion'}).first().getByText('think').first().waitFor();
    await p.getByRole('button',{name:'Print'}).click();
    await p.getByText('Teachers with an account can print, adapt and teach this. Accounts are by invitation for now.').waitFor();
    await p.keyboard.press('Escape');
    await p.getByRole('button',{name:'Try it as a learner'}).click();
    await p.getByRole('dialog').getByText('This is a preview. Your answers aren’t kept.').waitFor();
    if(await p.getByRole('dialog').getByRole('button',{name:'Learner A',exact:true}).evaluate(e=>getComputedStyle(e).borderStyle)!=='solid')throw Error('Learner A and Learner B have no styles in the preview');
    await p.getByRole('button',{name:'Close the preview'}).click();
    await p.locator('.pub-header').getByRole('link',{name:'Sign in',exact:true}).click();
    if(await p.evaluate(()=>sessionStorage.getItem('ll.afterSignIn'))!=='/resource-hub?activity=upr-051')throw Error('Signing in does not come back to the activity');
    // 2.14: a locked activity.
    await p.goto(BASE+'/resources/pub-debate');
    await p.getByText('This activity is part of the full Resource Hub. Teachers with an account can print, adapt and teach it. Accounts are by invitation for now.').waitFor();
    if(await p.getByRole('tab').count())throw Error('A locked activity shows its pages');
    // 2.16: the Tour, its menu and an anchor per app.
    await p.goto(BASE+'/tour#recordings');
    await p.getByRole('heading',{name:'Take a look around.',level:1}).waitFor();
    if(await p.locator('.tour-apps li > :first-child:not(:has(svg))').count())throw Error('An app in the Tour has an empty square for an icon');
    for(const id of ['plan','make','teach','follow-up','grow','media-editor','classes','lessons','people','reading-journal'])if(!await p.locator('#'+id).count())throw Error('The Tour has no #'+id);
    await axe(p,'Public Tour',A11Y_FOUND);
    if(s.errors.length)throw Error(s.errors.join('; '));
    return s;
  },
  'Pictures centre, with their settings shown in full': async (b) => {
    const s=await session(b);const p=s.p;
    await p.setViewportSize({width:1440,height:900});
    // A picture's settings show in full beside it, and Centre centres it.
    await p.goto(`${BASE}/dev.html?seed&as=teacher`);await p.waitForFunction(()=>window.__mockReady);
    const demo=await p.evaluate(async()=>(await import('/test/public-shots-seed.ts')).seedPublicShots());
    await p.goto(`${BASE}/class/${demo.classId}/lesson/${demo.itemId}`);
    await p.locator('.frame-body .ProseMirror').first().waitFor();
    await p.locator('.task-list').first().waitFor().then(()=>p.evaluate(()=>(localStorage.setItem('ll.sheetView',''),window.dispatchEvent(new CustomEvent('elt:lesson-view',{detail:'screen'})))));
    if(await p.getByRole('button',{name:'Edit task'}).count())await p.getByRole('button',{name:'Edit task'}).first().click();
    await p.locator('.ProseMirror[aria-label=Task]').first().evaluate(el=>{el.editor.chain().focus('end').insertContent({type:'paragraph',content:[{type:'picture',attrs:{src:'/shots/home-timeline.webp',w:300}}]}).run();});
    const pic=p.locator('.pic-node .pic').last();await pic.scrollIntoViewIfNeeded();await pic.click();
    const pop=p.locator('.el-panel');await pop.waitFor();await p.waitForTimeout(300);
    const box=await pop.evaluate(e=>{const r=e.getBoundingClientRect();const bar=document.querySelector('.topbar')?.getBoundingClientRect();return {top:r.top,bottom:r.bottom,scroll:e.scrollHeight-e.clientHeight,bar:bar?bar.bottom:0,vh:innerHeight};});
    if(box.top<box.bar||box.bottom>box.vh||box.scroll>2)throw Error('The picture settings are cut off: '+JSON.stringify(box));
    await p.locator('.el-bar').getByRole('radio',{name:'Centre'}).click();await p.waitForTimeout(300);
    const mid=await p.evaluate(()=>{const e=document.querySelector('.ProseMirror[aria-label=Task]').getBoundingClientRect();const q=[...document.querySelectorAll('.pic-node .pic')].pop().getBoundingClientRect();return Math.abs((q.left+q.width/2)-(e.left+e.width/2));});
    if(mid>24)throw Error(`Centre leaves the picture ${Math.round(mid)}px off the middle`);
    if(s.errors.length)throw Error(s.errors.join('; '));
    return s;
  },
  'Resource Hub: Unstressed is a collection with its own artwork, coming soon until its first activity': async (b) => {
    const s=await session(b);const p=s.p;
    await p.goto(`${BASE}/resource-hub`);
    const item=p.locator('.hb-side button.is-coll',{hasText:'Unstressed'});
    await item.locator('em',{hasText:'Soon'}).waitFor({timeout:15000});
    await item.click();
    await p.getByRole('heading',{name:'Coming soon'}).waitFor({timeout:8000});
    if(!decodeURIComponent(await p.locator('.hb-coll-head img').getAttribute('src')).includes('cy="50" r="6.2"'))throw Error('Unstressed does not show its own artwork');
    // Its name is the page's heading, and there is nothing to search or filter yet.
    await p.getByRole('heading',{level:1,name:'Unstressed',exact:true}).waitFor();
    if(await p.locator('.hb-tools, main input[type=search]').count())throw Error('An empty collection still has search and filters');
    if(s.errors.length)throw Error(s.errors.join('; '));
    return s;
  },
  'A class a colleague invited you to: its own address shows the invitation, Accept opens it and Decline takes you to Classes': async (b) => {
    const s = await session(b);
    for (const yes of [true, false]) {
      await s.p.evaluate(() => {
        const fs = JSON.parse(localStorage.getItem('mockfs')), id = JSON.parse(localStorage.getItem('mockdemo')).classId;
        fs['classes/asked'] = { ...fs['classes/' + id], name: 'Asked class', teacherId: 'zed', teacherIds: ['zed'], coTeachers: {}, invites: { 'teacher@example,com': { role: 'co', by: 'Zed', at: Date.now() } }, inviteEmails: ['teacher@example.com'] };
        localStorage.setItem('mockfs', JSON.stringify(fs));
      });
      await s.p.goto(`${BASE}/class/asked`);
      const card = s.p.getByRole('region', { name: 'Invitation', exact: true });
      await card.getByText('Zed invited you as a co-teacher').waitFor();
      if (await s.p.getByText(/couldn’t load/).count()) throw Error('An invited teacher is told the class could not load');
      if (await s.p.getByRole('tab').count()) throw Error('The class opens before the invitation is accepted');
      await axe(s.p, 'Class invitation', A11Y_FOUND);
      if (process.env.SHOT) await s.p.screenshot({ path: process.env.SHOT });
      await card.getByRole('button', { name: yes ? 'Accept' : 'Decline', exact: true }).click();
      if (yes) { await card.waitFor({ state: 'detached' }); await s.p.locator('.cw-cover').waitFor(); }
      else { await s.p.waitForURL(/\/classes$/); await s.p.getByText('Asked class').waitFor({ state: 'detached' }); }
    }
    return s;
  },
  'Resource Hub: Add to a class has one name, says when learners see it, and can wait': async (b) => {
    const s=await session(b);const p=s.p;
    await p.evaluate(async()=>(await import('/test/hub-pages-seed.ts')).seedPreparedHub());
    const lesson=()=>p.evaluate(()=>Object.entries(JSON.parse(localStorage.getItem('mockfs'))).filter(([k,v])=>/^classes\/[^/]+\/items\/[^/]+$/.test(k)&&/^When can we meet/.test(v.title??'')).map(([,v])=>`${v.title}|${!!v.hidden}|${v.taskCount}`).sort());
    const add=async(now,title)=>{
      await p.goto(`${BASE}/resource-hub?activity=upr-003`);
      await p.locator('.hb-pv').getByRole('button',{name:'Add to a class',exact:true}).click();
      const w=p.getByRole('dialog',{name:'Add to Demo class'});await w.waitFor({timeout:15000});
      await w.getByLabel('New lesson name').fill(title);
      const box=w.getByRole('checkbox',{name:'Show it to learners now'});
      if(!await box.isChecked())throw Error('Showing it now is not the usual choice');
      if(!now)await box.uncheck();
      await w.getByText(now?'Your learners can open it as soon as you add it.':'Only you see it until you show it.',{exact:true}).waitFor();
      await w.getByRole('button',{name:'Add to Demo class',exact:true}).click();
      await w.getByRole('heading',{name:'It’s in Demo class'}).waitFor({timeout:15000});
      await w.getByText(now?'Your learners can see it now.':/is hidden, so your learners can’t see it yet/).waitFor();
    };
    await add(true,'When can we meet?');await add(false,'When can we meet? Later');
    // Save counts once, and a class you only view isn't a place to add to.
    await p.goto(`${BASE}/resource-hub?activity=upr-003`);
    await p.locator('.hb-pv .hb-save').waitFor({timeout:30000});
    await p.evaluate(()=>{window.metricsSaved=[];const set=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k.startsWith('rh.metrics.pending.'))for(const m of JSON.parse(v))if(m.kind==='save')window.metricsSaved.push(m.requestId);return set.call(this,k,v);};});
    await p.locator('.hb-pv .hb-save').click();
    await p.locator('.hb-pv .hb-save.on').waitFor();
    const saves=await p.evaluate(()=>new Set(window.metricsSaved).size);
    if(saves!==1)throw Error(`One press of Save counted ${saves} times`);
    await p.evaluate(()=>{const fs=JSON.parse(localStorage.getItem('mockfs'));const own=Object.entries(fs).find(([k,v])=>/^classes\/[^/]+$/.test(k)&&v.name==='Demo class')[1];
      fs['classes/co']={...own,name:'Shared class',teacherId:'zed',teacherIds:['zed','teacher1'],coTeachers:{teacher1:{role:'co',email:'teacher@example.com',name:'Arda'}}};
      fs['classes/view']={...own,name:'Watched class',teacherId:'zed',teacherIds:['zed','teacher1'],coTeachers:{teacher1:{role:'viewer',email:'teacher@example.com',name:'Arda'}}};localStorage.setItem('mockfs',JSON.stringify(fs));});
    await p.goto(`${BASE}/resource-hub?activity=upr-003`);
    await p.locator('.hb-pv').getByRole('button',{name:'Add to a class',exact:true}).click();
    const chooser=p.getByRole('dialog',{name:/^Add to/});await chooser.waitFor({timeout:15000});
    if(!await chooser.getByText('Shared class').count())await chooser.getByRole('button',{name:'Change',exact:true}).click();
    await chooser.getByText('Shared class').first().waitFor();
    if(await chooser.getByText('Watched class').count())throw Error('A class you only view is offered as a place to add to');
    const made=(await lesson()).join(' ');
    if(made!=='When can we meet? Later|true|1 When can we meet?|false|1')throw Error('Made: '+made);
    if(s.errors.length)throw Error(s.errors.join('; '));
    return s;
  },
  'Resource Hub publishing: a collection is published with its own cover, and a new promise reaches teachers': async (b) => {
    const s=await session(b);const p=s.p;
    await p.evaluate(()=>{const fs=JSON.parse(localStorage.getItem('mockfs'));fs['superAdmins/teacher@example.com']={name:'Arda',by:'x',byName:'The owner',at:Date.now()};localStorage.setItem('mockfs',JSON.stringify(fs));});
    await p.goto(`${BASE}/resource-hub/admin?collection=otg`);
    // It opens on the form, and Publish is the one button: with nothing changed there is nothing to publish.
    const publish=p.getByRole('button',{name:'Publish',exact:true});await publish.waitFor();
    if(await publish.isEnabled())throw Error('An unchanged collection can be published');
    await p.getByRole('textbox',{name:/^Promise/}).fill('A gap-fill that turns into a conversation.');
    await publish.click();
    await p.getByText('Published. Teachers see it in the Resource Hub now.',{exact:true}).waitFor();
    await p.waitForFunction(()=>JSON.parse(localStorage.getItem('mockfs'))['resourceHubCollectionsPublished/otg']?.promise==='A gap-fill that turns into a conversation.',null,{timeout:8000}).catch(async()=>{throw Error('The collection was not published: '+(await p.locator('.rhe-error').allInnerTexts()).join(' '))});
    await p.goto(`${BASE}/resource-hub`);
    await p.locator('.hb-side button.is-coll',{hasText:'Outside the gap'}).click();
    await p.locator('.hb-coll-head').getByText('A gap-fill that turns into a conversation.').waitFor();
    if(!(await p.locator('.hb-coll-head img').getAttribute('src')).startsWith('data:image/svg+xml'))throw Error('The collection lost its own cover');
    return s;
  },
  'Resource Hub: a super admin links a lesson from My Files, publishes its tasks and notes with the Hub details, sees when it changes, and clears old drafts': async (b) => {
    const s=await session(b);const p=s.p;
    await p.setViewportSize({width:1440,height:900});
    await p.evaluate(()=>{const fs=JSON.parse(localStorage.getItem('mockfs'));
      fs['superAdmins/teacher@example.com']={name:'Arda',by:'x',byName:'The owner',at:Date.now()};
      fs['resourceHubDrafts/old1']={id:'old1',title:'Old draft',resourceType:'activity',collectionId:'otp',number:'7',summary:'',focus:'',level:'A2',minutes:30,interaction:'Pairs',prep:'Print',mode:'Face-to-face and online',energy:2,state:'draft',revision:1,publishedRevision:null,publishedAt:null,sections:[],authorUid:'teacher1',updatedAt:Date.now()};
      fs['sharedDocs/hubl']={owner:'teacher1',ownerName:'Arda',title:'Talk about plans',kind:'lesson',standaloneLesson:true,docKey:'hubl-key',members:{},memberIds:[],createdAt:Date.now(),updatedAt:Date.now()};
      fs['sharedDocs/hubl/tasks/t1']={order:0,kind:'task',title:'Gaps',instructions:'Type the missing words.',hidden:false,locked:false,content:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'I have been to Paris.'}]}]}};
      fs['sharedDocs/hubl/tasks/t2']={order:1,kind:'task',title:'Talk',instructions:'Talk to a partner.',hidden:false,locked:false,content:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'What are you going to do?'}]}]}};
      fs['sharedDocs/hubl/taskNotes/t1']={text:'Check the past participles.'};
      localStorage.setItem('mockfs',JSON.stringify(fs));});
    await p.goto(`${BASE}/resource-hub/admin`);
    if(await p.getByRole('button',{name:/New activity|New lesson/}).count())throw Error('The old Hub editor can still make drafts');
    // The way to My Files from Link a lesson opens My Files.
    await p.getByRole('button',{name:'Link a lesson',exact:true}).click();
    await p.getByRole('dialog').getByRole('link',{name:'Open My Files',exact:true}).click();
    await p.waitForURL('**/my-files');await p.locator('.lib-shell > .ma').waitFor();await p.goBack();
    await p.getByText(/1 draft from the old Hub editor/).waitFor();
    await p.getByRole('button',{name:'Delete old drafts',exact:true}).click();await p.getByRole('button',{name:'Delete draft',exact:true}).click();
    await p.waitForFunction(()=>!JSON.parse(localStorage.getItem('mockfs'))['resourceHubDrafts/old1'],null,{timeout:5000}).catch(()=>{throw Error('The old draft was not deleted')});
    await p.getByRole('button',{name:'Link a lesson',exact:true}).click();
    await p.getByText('Talk about plans').click();await p.getByRole('button',{name:'Link lesson',exact:true}).click();
    await p.getByText(/2 tasks for learners · 1 task with notes/).waitFor();
    await p.getByLabel('Short summary').fill('Learners talk about plans.');
    await p.getByLabel('Language focus').fill('going to');
    await p.getByLabel('Activity description').fill('A short speaking lesson.');
    await p.getByLabel('Lead in').fill('Ask about the weekend.');
    await p.getByRole('button',{name:'Publish',exact:true}).click();
    await p.getByText(/Published\. Teachers see this copy/).waitFor({timeout:30000}).catch(async()=>{throw Error('Publishing failed: '+(await p.locator('.rhe-error').allInnerTexts()).join(' '))});
    const pub=await p.evaluate(()=>Object.entries(JSON.parse(localStorage.getItem('mockfs'))).filter(([k])=>/^resourceHubPublished\/[^/]+$/.test(k)).map(([k,v])=>({id:k.split('/')[1],description:v.description,leadIn:v.leadIn,sections:v.sections.map(x=>x.audience+':'+x.title)})));
    if(pub.length!==1||pub[0].sections.join('|')!=='learner:Gaps|teacher:Notes · Gaps|learner:Talk'||pub[0].description!=='A short speaking lesson.'||pub[0].leadIn!=='Ask about the weekend.')throw Error('Published: '+JSON.stringify(pub));
    // A change to the lesson shows here, ready to publish again.
    await p.evaluate(()=>{const fs=JSON.parse(localStorage.getItem('mockfs'));fs['sharedDocs/hubl/tasks/t2'].title='Talk more';localStorage.setItem('mockfs',JSON.stringify(fs));});
    await p.getByRole('button',{name:'Check the lesson again',exact:true}).click();
    await p.getByText(/The lesson has changed since you published it/).waitFor();
    // Leaving straight after a change keeps it, and the copy teachers see stays as it was published.
    await p.getByLabel('Title',{exact:true}).fill('Talk about your plans');
    await p.getByRole('link',{name:'Publishing',exact:true}).click();
    await p.waitForFunction(id=>JSON.parse(localStorage.getItem('mockfs'))[`resourceHubDrafts/${id}`].title==='Talk about your plans',pub[0].id,{timeout:5000}).catch(()=>{throw Error('A change made just before leaving was lost')});
    if(await p.evaluate(id=>JSON.parse(localStorage.getItem('mockfs'))[`resourceHubPublished/${id}`].title,pub[0].id)!=='Talk about plans')throw Error('A change to the details reached teachers without Publish');
    // Teachers see the lead in on the printed teacher's notes.
    await p.goto(`${BASE}/resource-hub?activity=lesson-${pub[0].id}`);
    await p.getByRole('tab',{name:'Teacher’s notes'}).click();
    await p.frameLocator('.printed-sheet iframe').getByText('Ask about the weekend.').waitFor();
    if(s.errors.length)throw Error(s.errors.join('; '));
    return s;
  },
  'Resource Hub publishing: Load a prepared lesson makes the lesson in My Files with its tasks, versions and notes and a Hub draft with its details, publishes nothing, and a wrong file makes nothing': async (b) => {
    const s=await session(b);const p=s.p;
    await p.evaluate(()=>{const fs=JSON.parse(localStorage.getItem('mockfs'));fs['superAdmins/teacher@example.com']={name:'Arda',by:'x',byName:'The owner',at:Date.now()};localStorage.setItem('mockfs',JSON.stringify(fs));});
    await p.goto(`${BASE}/resource-hub/admin`);
    await p.getByRole('button',{name:'Load a prepared lesson',exact:true}).waitFor();
    const count=()=>p.evaluate(()=>Object.keys(JSON.parse(localStorage.getItem('mockfs'))).filter(k=>/^(resourceHubDrafts|sharedDocs)\/[^/]+$/.test(k)).length);
    const before=await count();
    // A file that isn't a prepared lesson, then one with a wrong detail: each says why, and nothing is made.
    await p.getByLabel('Prepared lesson file').setInputFiles({name:'notes.json',mimeType:'application/json',buffer:Buffer.from('{"title":"Not this"}')});
    await p.getByRole('alert').filter({hasText:'We couldn’t load “notes.json”. It isn’t a prepared lesson. Nothing was made.'}).waitFor();
    const good=JSON.parse(readFileSync('resource-hub/prepared/uncontrolled-practice-003-when-can-we-meet.json','utf8'));
    await p.getByLabel('Prepared lesson file').setInputFiles({name:'wrong.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...good,lesson:{...good.lesson,tasks:[{...good.lesson.tasks[0],content:'words'},good.lesson.tasks[1]]},hub:{...good.hub,minutes:0,collectionId:'nowhere'}}))});
    const alert=p.getByRole('alert').filter({hasText:'wrong.json'});await alert.waitFor();
    const said=await alert.innerText();
    for(const part of ['Task 1’s content is not editor content','The collection should be one of “upr”, “otg”, “ust”.','The time should be from 1 to 240 minutes.','Nothing was made.'])if(!said.includes(part))throw Error(`A wrong file does not say “${part}”: ${said}`);
    if(await count()!==before)throw Error('A wrong file made a lesson or a draft');
    // The real file: Learner A and Learner B, each with their own calendar.
    await p.getByLabel('Prepared lesson file').setInputFiles('resource-hub/prepared/uncontrolled-practice-003-when-can-we-meet.json');
    await p.waitForURL(/\/resource-hub\/admin\/[^/?]+$/,{timeout:15000}).catch(async()=>{throw Error('The prepared lesson did not load: '+(await p.locator('.rhe-error').allInnerTexts()).join(' '))});
    await p.getByText(/2 tasks for learners · 1 task with notes/).waitFor();
    await p.getByText('Ready to publish.').waitFor();
    await p.getByText('Not published yet. Teachers can’t see it.').waitFor();
    if(await p.getByLabel('Language focus').inputValue()!=='Be: Are you free…? on + day, at + time'||await p.getByLabel('Activity number').inputValue()!=='003'||!/A1$/.test((await p.getByRole('button',{name:'Level'}).innerText()).trim())||await p.getByLabel('Time in minutes').inputValue()!==String(good.hub.minutes)||await p.getByLabel('Lead in').inputValue()!==good.hub.leadIn||await p.getByLabel('Activity description').inputValue()!==good.hub.description)throw Error('The draft form does not show the file’s details');
    const made=await p.evaluate(()=>{const fs=JSON.parse(localStorage.getItem('mockfs'));const text=n=>n?(n.text??'')+(n.content??[]).map(text).join(' '):'';
      const drafts=Object.entries(fs).filter(([k])=>/^resourceHubDrafts\/[^/]+$/.test(k)).map(([,v])=>v);const d=drafts[0],f=d&&fs['sharedDocs/'+d.sourceFile];
      const tasks=Object.entries(fs).filter(([k])=>k.startsWith(`sharedDocs/${d?.sourceFile}/tasks/`)&&k.split('/').length===4).map(([k,v])=>({id:k.split('/').pop(),...v})).sort((a,b)=>a.order-b.order);
      const notes=Object.entries(fs).filter(([k])=>k.startsWith(`sharedDocs/${d?.sourceFile}/taskNotes/`)).map(([k,v])=>({id:k.split('/').pop(),text:v.text,doc:!!v.doc?.content?.length}));
      return {drafts:drafts.length,published:Object.keys(fs).filter(k=>k.startsWith('resourceHubPublished/')).length,d,file:f&&{owner:f.owner,kind:f.kind,standalone:f.standaloneLesson,mode:f.mode,title:f.title},
        tasks:tasks.map(t=>({id:t.id,title:t.title,family:t.family,variant:t.variant,variants:t.variants,hidden:t.hidden,words:text(t.content)})),notes};});
    if(made.drafts!==1||made.published!==0||made.d.state!=='draft'||made.d.publishedAt!==null||made.d.publishedRevision!==null)throw Error('Loading should leave one unpublished draft: '+JSON.stringify({...made,d:undefined,tasks:undefined}));
    for(const [key,value] of Object.entries({resourceType:'activity',collectionId:'upr',number:'003',title:'When can we meet?',summary:good.hub.summary,focus:good.hub.focus,level:'A1',minutes:good.hub.minutes,interaction:'Pairs',prep:'Print and cut',mode:'Face-to-face and online',energy:1,description:good.hub.description,leadIn:good.hub.leadIn}))if(made.d[key]!==value)throw Error(`The draft’s ${key} is ${JSON.stringify(made.d[key])}, not ${JSON.stringify(value)}`);
    if(JSON.stringify(made.file)!==JSON.stringify({owner:'teacher1',kind:'lesson',standalone:true,mode:'printouts',title:'When can we meet?'}))throw Error('The lesson in My Files: '+JSON.stringify(made.file));
    const [a,bTask]=made.tasks;
    if(made.tasks.length!==2||a.family!==a.id||a.variant!=='A'||a.variants?.join()!==bTask.id||bTask.family!==a.id||bTask.variant!=='B'||a.hidden||bTask.hidden)throw Error('The two versions: '+JSON.stringify(made.tasks.map(t=>({...t,words:undefined}))));
    if(!a.words.includes('at the gym')||a.words.includes('at the pool')||!bTask.words.includes('at my mum’s')||bTask.words.includes('at the gym'))throw Error('Each learner should have only their own calendar');
    if(made.tasks.some(t=>/Thursday at 4/.test(t.words)))throw Error('The answer is in a learner task');
    if(made.notes.length!==1||made.notes[0].id!==a.id||!made.notes[0].doc||!made.notes[0].text.includes('Thursday at 4 p.m.')||!made.notes[0].text.includes('Copy one worksheet per pair and cut into A and B.'))throw Error('The teacher’s notes: '+JSON.stringify(made.notes));
    // The lesson opens in the lesson editor from the draft, with both versions.
    await p.getByRole('link',{name:'Open the lesson',exact:true}).click();
    await p.locator('.task-row').nth(1).waitFor();
    if(await p.locator('.task-row').count()!==2||await p.locator('.task-row.variant-row').count()!==1)throw Error('The lesson editor does not show a task and its second version');
    // Publishing still goes through Publish: the copy keeps A and B as one set, and the notes for the teacher.
    await p.goBack();
    await p.getByText('Ready to publish.').waitFor();
    await p.getByRole('button',{name:'Publish',exact:true}).click();
    await p.getByText(/Published\. Teachers see this copy/).waitFor({timeout:30000}).catch(async()=>{throw Error('Publishing failed: '+(await p.locator('.rhe-error').allInnerTexts()).join(' '))});
    const pub=await p.evaluate(()=>Object.entries(JSON.parse(localStorage.getItem('mockfs'))).filter(([k])=>/^resourceHubPublished\/[^/]+$/.test(k)).map(([,v])=>v.sections.map(x=>[x.audience,x.title,x.versionLabel??'',x.versionGroup?'set':''].join(':'))));
    if(pub.length!==1||pub[0].join('|')!=='learner:When can we meet?:Learner A:set|learner:When can we meet?:Learner B:set|teacher:Notes · When can we meet?::')throw Error('Published: '+JSON.stringify(pub));
    // Loading the same file again asks first. The second copy says its number is taken, and offers the next free one.
    await p.getByRole('link',{name:'Publishing',exact:true}).click();
    await p.locator('.rad-table-scroll').getByRole('link',{name:'When can we meet?',exact:true}).waitFor();
    const again=async button=>{await p.getByLabel('Prepared lesson file').setInputFiles('resource-hub/prepared/uncontrolled-practice-003-when-can-we-meet.json');await p.getByRole('dialog',{name:'Load “When can we meet?” again?'}).getByRole('button',{name:button,exact:true}).click();};
    const held=await count();
    await again('Cancel');
    await p.getByRole('button',{name:'Load a prepared lesson',exact:true}).waitFor();
    if(await count()!==held)throw Error('Cancel still made a second copy');
    await again('Load it again');
    await p.waitForURL(/\/resource-hub\/admin\/[^/?]+$/,{timeout:15000});
    await p.getByText('Number 003 already belongs to another activity in Uncontrolled practice.').waitFor();
    if(await p.getByRole('button',{name:'Publish',exact:true}).isEnabled())throw Error('An activity whose number is taken can be published');
    await p.getByRole('button',{name:'Use 004, the next free number',exact:true}).click();
    await p.getByText('Ready to publish.').waitFor();
    // As a learner shows each task whole: the window scrolls, a card is never cut.
    await p.goto(`${BASE}/resource-hub?activity=upr-003`);
    await p.getByRole('radio',{name:'As a learner'}).click();
    await p.waitForFunction(()=>{const cards=[...document.querySelectorAll('.hb-pv-stage.is-screen > *')];return cards.some(x=>x.offsetHeight>400)&&cards.every(x=>x.scrollHeight<=x.clientHeight+2);},null,{timeout:15000}).catch(async()=>{throw Error('A task is cut in As a learner: '+JSON.stringify(await p.locator('.hb-pv-stage.is-screen > *').evaluateAll(l=>l.map(x=>[x.className,x.clientHeight,x.scrollHeight]))))});
    if(s.errors.length)throw Error(s.errors.join('; '));
    return s;
  },
  'Learner versions: the page shows the version you select, its mark starts the instruction line, the versions ticked make one PDF, and Refer to offers Learner B in any task once one task has it': async (b) => {
    const s=await session(b);const p=s.p;
    await p.setViewportSize({width:1500,height:950});
    const demo=await p.evaluate(async()=>(await import('/test/public-shots-seed.ts')).seedPublicShots());
    // Printing is for face-to-face lessons: older lessons are online now (SOW-002), so this one is face-to-face.
    await p.evaluate(({classId,itemId})=>{const fs=JSON.parse(localStorage.getItem('mockfs'));const pre=`classes/${classId}/items/${itemId}/tasks/`;fs[`classes/${classId}/items/${itemId}`].mode='printouts';
      const keys=Object.keys(fs).filter(k=>k.startsWith(pre)&&k.split('/').length===6&&fs[k].kind!=='section'&&!fs[k].family).sort((a,b)=>fs[a].order-fs[b].order);
      const main=keys[0].split('/').pop();const m=fs[keys[0]];m.family=main;m.variant='A';m.variants=['vB'];
      fs[pre+'vB']={...m,variants:undefined,variant:'B',family:main,order:m.order+0.5,instructions:'Learner B reads this one.',content:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Only learner B sees this sentence.'}]}]}};
      // A second activity with a B version: choosing B is lesson-wide.
      const main2=keys[1].split('/').pop();const m2=fs[keys[1]];m2.family=main2;m2.variant='A';m2.variants=['vB2'];
      fs[pre+'vB2']={...m2,variants:undefined,variant:'B',family:main2,order:m2.order+0.5,instructions:'Second activity, learner B.',content:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'The second B sentence.'}]}]}};
      localStorage.setItem('mockfs',JSON.stringify(fs));},demo);
    await p.goto(`${BASE}/class/${demo.classId}/lesson/${demo.itemId}`);
    await p.locator('.task-row').first().waitFor();
    await p.locator('.task-list').first().waitFor().then(()=>p.evaluate(() => (localStorage.setItem('ll.sheetView','1'),window.dispatchEvent(new CustomEvent('elt:lesson-view',{detail:'paper'})))));
    const page=()=>p.evaluate(()=>[...document.querySelectorAll('.sh-hit > div')].map(e=>e.shadowRoot?.textContent||'').join(' '));
    await p.locator('.task-row.variant-row').filter({hasText:'Version B'}).first().click();
    await p.waitForFunction(()=>[...document.querySelectorAll('.sh-hit > div')].some(e=>e.shadowRoot?.textContent?.includes('Only learner B sees this sentence.')),null,{timeout:10000}).catch(()=>{throw Error('Selecting Version B does not show it on the page')});
    const first=await p.evaluate(()=>{for(const e of document.querySelectorAll('.sh-hit > div')){const t=e.shadowRoot?.querySelector('.ex-text');if(t?.querySelector('.ws-vsign'))return t.firstElementChild?.className;}return null;});
    if(first!=='ws-vsign')throw Error('The B mark is not at the start of the instruction line: '+first);
    // Lesson-wide: with B chosen, the page shows every activity's B version, and printing starts on Worksheet B.
    await p.waitForFunction(()=>[...document.querySelectorAll('.sh-hit > div')].some(e=>e.shadowRoot?.textContent?.includes('The second B sentence.')),null,{timeout:10000}).catch(()=>{throw Error('Choosing B does not show the B version of every activity on the page')});
    await p.getByRole('menubar',{name:'Lesson menus'}).getByRole('menuitem',{name:'File',exact:true}).click();await p.getByRole('menu',{name:'File',exact:true}).getByRole('menuitem',{name:'Print',exact:true}).click();await p.getByRole('menu',{name:'Print',exact:true}).getByRole('menuitem',{name:/^Worksheet/}).click();
    const ws=p.getByRole('dialog',{name:'Worksheet'});await ws.waitFor();
    // Every version is ticked to begin with, and the pages on the right are the ones that will print.
    const pages=()=>ws.locator('.prv-desk[aria-busy="false"]').waitFor({timeout:40000});
    const drawn=()=>p.evaluate(()=>[...document.querySelector('.prv-frame:not(.getting-ready)').contentDocument.querySelectorAll('.page')].map(x=>x.textContent).join(' '));
    for(const L of ['A','B'])if(!await ws.getByRole('checkbox',{name:'Version '+L,exact:true}).isChecked())throw Error('Every version should be ticked to begin with');
    await pages();
    let look=await drawn();if(!look.includes('Only learner B sees this sentence.')||!look.includes('The second B sentence.'))throw Error('The preview does not show the pages of Version B');
    await axe(p,'Worksheet A and B',A11Y_FOUND);
    await ws.getByRole('checkbox',{name:'Version B',exact:true}).uncheck();
    await p.waitForFunction(()=>!document.querySelector('.prv-frame:not(.getting-ready)')?.contentDocument.body.textContent.includes('Only learner B sees this sentence.'),null,{timeout:40000}).catch(()=>{throw Error('The preview still shows Version B after it is unticked')});
    await ws.getByRole('checkbox',{name:'Version A',exact:true}).uncheck();
    if(!await ws.getByRole('button',{name:'Print',exact:true}).isDisabled())throw Error('With no version ticked there is nothing to print');
    await ws.getByRole('checkbox',{name:'Version A',exact:true}).check();await ws.getByRole('checkbox',{name:'Version B',exact:true}).check();await pages();
    // Every task prints: the window has no list of tasks to choose from.
    if(await ws.locator('.ws-tasks').count()||await ws.getByText('Tasks',{exact:true}).count())throw Error('The print window still asks which tasks');
    await ws.getByRole('button',{name:'PDF',exact:true}).click();
    const pv=p.locator('.pv');await pv.waitFor({timeout:60000});
    if(!/A and B/.test(await pv.locator('.dp-title').inputValue()))throw Error('The PDF is not named for its versions: '+await pv.locator('.dp-title').inputValue());
    const [dl]=await Promise.all([p.waitForEvent('download'),pv.getByRole('button',{name:'Download',exact:true}).click()]);
    const bytes=[...readFileSync(await dl.path())];
    const pdfPages=await p.evaluate(async(b)=>{const {openPdf}=await import('/src/pdf/pdfData.ts');const pdf=await openPdf(new Uint8Array(b));const out=[];
      for(let n=1;n<=pdf.numPages;n++){const c=await (await pdf.getPage(n)).getTextContent();out.push(c.items.map(i=>i.str).join(' ').replace(/\s+/g,' '));}return out;},bytes);
    const startA=pdfPages.findIndex(t=>/\bA · Prepared by/.test(t)&&!/Answer key/.test(t)),startB=pdfPages.findIndex(t=>/\bB · Prepared by/.test(t)&&!/Answer key/.test(t));
    if(startA<0||startB<=startA)throw Error('The PDF should hold Worksheet A, then Worksheet B from a new page: '+pdfPages.map(t=>t.slice(0,60)).join(' | '));
    if(!pdfPages.slice(startB).join(' ').includes('Only learner B sees this sentence.')||pdfPages.slice(startA,startB).join(' ').includes('Only learner B sees this sentence.'))throw Error('Each version in the PDF should hold its own tasks');
    if(!pdfPages.slice(startB).join(' ').includes('The second B sentence.'))throw Error('Worksheet B should hold every activity’s B version');
    await pv.getByRole('button',{name:'Close',exact:true}).click();await pv.waitFor({state:'hidden'});
    await p.keyboard.press('Escape');await ws.waitFor({state:'hidden'}).catch(async()=>{await ws.getByRole('button',{name:'Cancel'}).click().catch(()=>p.mouse.click(5,5));});
    await p.locator('.task-row').first().click();
    await p.waitForFunction(()=>![...document.querySelectorAll('.sh-hit > div')].some(e=>e.shadowRoot?.textContent?.includes('Only learner B sees this sentence.')),null,{timeout:10000}).catch(()=>{throw Error('Selecting the main task still shows Version B')});
    // A task with no versions can still refer to Learner B.
    await p.locator('.task-list').first().waitFor().then(()=>p.evaluate(()=>(localStorage.setItem('ll.sheetView',''),window.dispatchEvent(new CustomEvent('elt:lesson-view',{detail:'screen'})))));
    await p.locator('.task-row').filter({hasText:'What do you think?'}).first().click();
    await p.locator('.instr-wrap .ProseMirror').first().click();await p.keyboard.press('End');
    await p.locator('.lesson-tools-row .toolbar.tb-field').waitFor();
    await p.locator('.lesson-tools-row').getByRole('button',{name:'Link to a task, a learner or a web page'}).click();
    // One Link window: with no words selected, a learner's sign goes in at the cursor.
    const pop=p.getByRole('dialog',{name:'Link',exact:true});await pop.waitFor();
    const size=()=>pop.evaluate(e=>e.offsetWidth+'x'+e.offsetHeight),popSize=await size();
    for(const name of ['Web page','Notebook','ELT Suite','Task','Learner']){await pop.getByRole('tab',{name,exact:true}).click();if(await size()!==popSize)throw Error(`The Link window changes size on ${name}: ${popSize}, then ${await size()}`);}
    await pop.getByRole('button',{name:/Learner B/}).first().waitFor({timeout:4000}).catch(()=>{throw Error('Link does not offer Learner B in a task without versions')});
    await pop.getByRole('button',{name:/Learner B/}).first().click();
    await p.waitForFunction(()=>JSON.stringify(document.querySelector('.instr-wrap .ProseMirror').editor.getJSON()).includes('"version":"B"'));
    // And a task's number, the same way.
    await p.locator('.lesson-tools-row').getByRole('button',{name:'Link to a task, a learner or a web page'}).click();
    await pop.getByRole('tab',{name:'Task',exact:true}).click();await pop.locator('.link-item').first().click();
    await p.locator('.instr-wrap .aref',{hasText:/^Task\s*1$/}).waitFor();
    if(s.errors.length)throw Error(s.errors.join('; '));
    return s;
  },
  'A learner on their own: files reach To mark and come back with a mark, a reload stays in the task, and a shared document and a survey work on a phone and in the dark': async (b) => {
    const s=await session(b), t=s.p;
    const d=await t.evaluate(async()=>{
      const d=JSON.parse(localStorage.mockdemo),{addTask}=await import('/src/lib/tasks.ts');
      const add=(n,title,node)=>addTask(d.classId,d.itemId,900+n,'task',{title,content:{type:'doc',content:[node]}});
      return {...d,up:await add(1,'Send your poster',{type:'upload',attrs:{id:'u1',kinds:['any'],maxMB:5,maxFiles:2,note:'Send a photo of your poster'}}),
        co:await add(2,'Our story',{type:'collab',attrs:{id:'c1',docKey:'own-story',title:'Our story',scope:'class'}}),
        sv:await add(3,'About today',{type:'survey',attrs:{id:'v1',title:'About today',questions:[{id:'a',type:'scale',prompt:'How useful was it?',max:5}]}})};
    });
    const q=await t.context().newPage();q.on('pageerror',e=>s.errors.push('Crash: '+e.message));
    await q.goto(BASE+'/dev.html?as=Mia');await q.waitForFunction(()=>!!window.__mockDone && sessionStorage.getItem('mockuid')!=='teacher1');
    // A link to a task wins over the task they were in, and a reload stays in it.
    await q.goto(`${BASE}/learn/${d.itemId}?task=${d.sv}`);await q.locator('.sv-block').waitFor();
    await q.waitForURL(u=>!u.search.includes('task='));
    await q.goto(`${BASE}/learn/${d.itemId}?task=${d.up}`);await q.locator('.task-upload').waitFor();
    await q.waitForURL(u=>!u.search.includes('task='));
    await q.reload();await see(q,'.task-upload','the task the learner was in, after a reload',30000);
    // Files handed in are marked from Reports, in the window writing is marked in.
    await q.locator('.task-upload input[type=file]').first().setInputFiles({name:'poster.txt',mimeType:'text/plain',buffer:Buffer.from('Our poster')});
    await q.locator('.up-name').getByText('poster.txt').waitFor();
    await q.getByRole('button',{name:'Hand in',exact:true}).click();
    await q.locator('.task-upload .up.locked').waitFor();
    await t.goto(`${BASE}/class/${d.classId}?tab=reports`);
    await t.getByRole('tab',{name:/To mark/}).click();
    await t.locator('.rp-marks button').filter({hasText:'poster.txt'}).first().click();
    const w=t.getByRole('dialog');await w.locator('.mark-block .up-name').getByText('poster.txt').waitFor();
    if(await w.locator('.up-name').count()!==1)throw Error('The file shows twice in the marking window');
    await w.getByLabel('Mark, out of 5').fill('4');await w.getByLabel('A comment for the learner').fill('Clear and colourful.');
    await w.getByRole('button',{name:/^(Done|Next)$/}).click();
    await see(q,'.task-upload .t-mark','the mark under the learner’s files',30000);
    if(!/4 \/ 5[\s\S]*Clear and colourful/.test(await q.locator('.t-mark').innerText()))throw Error('The learner doesn’t see the mark and the comment');
    // On a phone the shared document has the width; in the dark its buttons and the survey can be read.
    await q.setViewportSize({width:390,height:844});
    await q.evaluate(()=>localStorage.setItem('ll.theme','dark'));
    await q.goto(`${BASE}/learn/${d.itemId}?task=${d.co}`);await q.locator('.task-frame .ProseMirror').first().waitFor();
    const wide=(await q.locator('.task-frame .ProseMirror').first().boundingBox()).width;
    if(wide<220)throw Error(`On a phone the shared document leaves ${wide}px to write in`);
    // How light a colour is, from 0 to 255, as it is painted.
    const light=(sel,prop)=>q.locator(sel).first().evaluate((e,prop)=>{const v=getComputedStyle(e),c=document.createElement('canvas').getContext('2d');if(prop==='backgroundColor'&&v.backgroundImage!=='none')return 255;c.fillStyle=v[prop];c.fillRect(0,0,1,1);const p=c.getImageData(0,0,1,1).data;return (p[0]*3+p[1]*6+p[2])/10;},prop);
    const bar=[await light('.cd-bar','backgroundColor'),await light('.cd-bar button','color')];
    if(bar[1]-bar[0]<90)throw Error('In the dark the document’s buttons can’t be seen on their bar: '+bar);
    await q.goto(`${BASE}/learn/${d.itemId}?task=${d.sv}`);await q.locator('.sv-q').first().waitFor();
    const sv=[await light('.sv-block','backgroundColor'),await light('.sv-q','color')];
    if(sv[1]-sv[0]<90)throw Error('In the dark the survey’s questions can’t be read: '+sv);
    if(s.errors.length)throw Error(s.errors.join('; '));
    return s;
  },
  'Gaps sit inside their sentence for learners on a phone and a computer, not as tall text boxes': async (b) => {
    const s=await session(b);
    const demo=await s.p.evaluate(async()=>(await import('/test/public-shots-seed.ts')).seedPublicShots());
    for(const [width,height,isMobile] of [[390,800,true],[1300,900,false]]){
      const ctx=await b.newContext({viewport:{width,height},isMobile,hasTouch:isMobile});
      try{
        const store=await s.p.evaluate(()=>JSON.stringify(localStorage));
        await ctx.addInitScript((store)=>{if(!sessionStorage.getItem('copied')){for(const [k,v] of Object.entries(JSON.parse(store)))localStorage.setItem(k,v);sessionStorage.setItem('copied','1');}},store);
        const q=await ctx.newPage();q.on('pageerror',e=>s.errors.push('Crash: '+e.message));
        await q.goto(BASE+'/dev.html?as=Maya');await q.waitForFunction(()=>!!window.__mockDone && sessionStorage.getItem('mockuid')!=='teacher1');
        await q.goto(`${BASE}/learn/${demo.itemId}?task=${demo.taskIds[0]}`);
        const gap=q.locator('input.gap-input').first();await gap.waitFor();
        const m=await gap.evaluate(i=>{const r=i.getBoundingClientRect(),p=i.closest('p').getBoundingClientRect();return {h:r.height,line:p.height,font:parseFloat(getComputedStyle(i).fontSize),border:getComputedStyle(i).borderTopWidth};});
        if(m.h>m.font*1.6+4)throw Error(`At ${width}px a gap is ${m.h}px tall for ${m.font}px text, so lines spread apart`);
        if(m.line>m.h+16)throw Error(`At ${width}px a line with a gap is ${m.line}px tall`);
        if(m.border!=='0px')throw Error(`At ${width}px a gap is drawn as a box, not a line`);
      }finally{await ctx.close();}
    }
    if(s.errors.length)throw Error(s.errors.join('; '));
    return s;
  },
  'Public screenshots: every shot is a real WebP with alt text, and pronunciation marks stay on their syllables in enlarged Collab text': async (b) => {
    const ctx=await b.newContext(),p=await ctx.newPage(),errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.goto(BASE+'/');
    const shots=await p.evaluate(async()=>Object.fromEntries(Object.entries((await import('/src/public/shots.ts')).SHOTS).map(([k,v])=>[k,v.of])));
    const want=['classes','hub','recording','board','balloon','live','calendar','print','results','team','teachers','plan','ai','language'];
    if(Object.keys(shots).join('|')!==want.join('|'))throw Error('The public pages’ shots are not the agreed set: '+Object.keys(shots).join('|'));
    const home=await p.evaluate(async()=>(await import('/src/public/homeShots.ts')).HOME_SHOTS);
    if(Object.keys(home).length!==20)throw Error('The home page’s pictures are not the agreed twenty');
    for(const [key,shot] of [...Object.entries(shots),...Object.entries(home)]){
      if(!/^\/shots\/[a-z0-9-]+\.webp$/.test(shot.src))throw Error(key+' is not a WebP in /shots');
      if(shot.alt.length<40||/screenshot|image of/i.test(shot.alt))throw Error(key+' has no useful alt text');
      const size=await p.evaluate(async src=>{const r=await fetch(src);if(!r.ok||!/webp/.test(r.headers.get('content-type')||''))return 0;const i=new Image();i.src=src;await i.decode();return i.naturalWidth;},shot.src);
      const least=shot.w?Math.min(1000,shot.w*2):1000;
      if(size<least)throw Error(key+' is missing or too small ('+size+'px)');
      if(shot.clip){const film=await p.evaluate(async src=>{const r=await fetch(src);return {type:r.headers.get('content-type'),kb:(await r.arrayBuffer()).byteLength/1024};},shot.clip);if(!/video\/mp4/.test(film.type||'')||film.kb<20||film.kb>600)throw Error(key+' has no clip, or one that is too heavy: '+JSON.stringify(film));}
    }
    await ctx.close();
    // Enlarged text keeps its marks: the font span wraps the stress, schwa and link marks, not the other way round.
    const s=await session(b);
    const d=await newFile(s,'Collab document');
    await d.waitForFunction(()=>document.querySelector('.ProseMirror')?.editor);
    await d.evaluate(()=>{
      const ed=document.querySelector('.ProseMirror').editor;const big={type:'fontStyle',attrs:{pt:36}};
      ed.commands.setContent({type:'doc',content:[{type:'paragraph',content:[
        {type:'text',text:'o',marks:[big,{type:'speechSound',attrs:{k:'schwa',s:'top'}}]},
        {type:'text',text:'pin',marks:[big,{type:'sstress',attrs:{l:'main',s:'dot'}}]},
        {type:'text',text:'ion',marks:[big]}]}]});
    });
    const nest=await d.evaluate(()=>{const ss=document.querySelector('.ProseMirror .pr-ss'),sd=document.querySelector('.ProseMirror .pr-sd');
      return {ss:!!ss?.closest('[data-font]')&&!ss.querySelector('[data-font]'),sd:!!sd?.closest('[data-font]')&&!sd.querySelector('[data-font]'),size:ss?getComputedStyle(ss).fontSize:''};});
    if(!nest.ss||!nest.sd)throw Error('The pronunciation marks sit outside the enlarged text, so they are drawn for the wrong size');
    if(nest.size!=='48px')throw Error('A stressed syllable in 36pt text is '+nest.size);
    // A link added between large words is as large as they are.
    await d.evaluate(()=>{const ed=document.querySelector('.ProseMirror').editor;ed.commands.setContent({type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'turn off',marks:[{type:'fontStyle',attrs:{pt:36}}]}]}]});ed.chain().focus().setTextSelection(5).run();});
    await d.getByRole('button',{name:'Pronunciation',exact:true}).click();
    await d.getByRole('dialog',{name:'Pronunciation'}).getByTitle('Linking: turn‿off').click();
    await d.locator('.ProseMirror .pr-pl').waitFor();
    const link=await d.locator('.ProseMirror .pr-pl').evaluate(e=>({size:getComputedStyle(e).fontSize,line:parseFloat(getComputedStyle(e.querySelector('path')).strokeWidth)}));
    if(link.size!=='48px'||link.line<3)throw Error('A link in 36pt text is too small: '+JSON.stringify(link));
    if(errors.length)throw Error(errors.join('; '));
    return s;
  },
  'Public homepage: new pages, navigation, images and mobile access': async (b) => {
    const ctx=await b.newContext({viewport:{width:1440,height:1000}}),p=await ctx.newPage(),errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    const requests=[];p.on('request',r=>{if(/cloudfunctions.net|firestore.googleapis.com/.test(r.url()))requests.push(r.url());});
    const pages=[
      ['/','Your English lessons, ready to teach.'],
      ['/tour','Take a look around.'],
      ['/resources','Resource Hub'],
      ['/schools','A shared space for your teaching team'],
      ['/pricing','Pricing'],
      ['/about','Created out of a love for English language teaching'],
      ['/help','A little help to get you started'],
      ['/contact','We’d like to hear from you'],
      ['/ai-and-your-teaching','Useful support. Your judgement.'],
      ['/trust','Your work, your learners, your choices'],
      ['/privacy','How we look after your information'],
      ['/privacy/learners','Your work and your privacy'],
      ['/terms','Terms of use'],
      ['/acceptable-use','Keeping ELT Suite a good place to teach'],
      ['/safeguarding','Helping to keep learners safe'],
      ['/cookies','What your browser remembers'],
      ['/accessibility','Accessibility statement'],
      ['/security','How we keep ELT Suite secure'],
      ['/services-we-use','The services that help run ELT Suite'],
      ['/data-processing','How we handle your school’s data'],
    ];
    for(const [path,heading] of pages){
      const response=await p.goto(BASE+path);
      if(response?.status()!==200)throw Error(path+' did not load');
      await p.getByRole('heading',{name:heading,level:1}).waitFor();
      if(await p.locator('main').count()!==1)throw Error(path+' has more than one main landmark');
      const images=await p.locator('main img').evaluateAll(async elements=>{
        await Promise.all(elements.map(async img=>{img.loading='eager';try{await img.decode()}catch{}}));
        return elements.filter(img=>!img.naturalWidth).map(img=>img.src);
      });
      if(images.length)throw Error(path+' has broken images: '+images.join(', '));
      if(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1))throw Error(path+' overflows horizontally');
      // What src/lib/usage.ts records about a visit is on the page that says what we keep, with who can see it and for how long.
      if(path==='/privacy')for(const says of ['A record of your visits','Only ELT Suite’s super admins can see the record of your visits','each visit goes after 90 days'])await p.getByText(says).first().waitFor();
    }
    // Pricing: Free, Teacher at £10 a month and Schools by email, prices only, the 13th month and the questions.
    await p.goto(BASE+'/pricing');
    await p.getByRole('heading',{name:'Pricing',level:1}).waitFor();
    for(const [where,found] of [['cards',await p.locator('.pr-plans h2').evaluateAll(l=>l.map(h=>h.firstChild.textContent))],['table',await p.locator('.pr-table thead th').allTextContents()]])if(found.join('|')!=='Free|Teacher|Schools')throw Error('Pricing plans are not Free, Teacher and Schools in the '+where);
    await p.locator('.pr-plans').getByText('a month, VAT included').waitFor();
    await p.getByText('Stay with us for 12 months and your 13th month is on us. You don’t need to do anything.').waitFor();
    if(await p.locator('.pr-questions h3').count()!==6)throw Error('Pricing needs its six questions');
    if(!String(await p.locator('.pr-plans').getByRole('link',{name:'Email us'}).getAttribute('href')).startsWith('mailto:arda@eltsuite.com?subject='))throw Error('Schools can’t email us from Pricing');
    if(await p.locator('a[href*="checkout"],a[href*="subscribe"]').count())throw Error('Pricing contains a purchase link before checkout opens');
    await p.locator('.pr-plans .pub-main-button').first().click();await p.getByRole('dialog',{name:'Ask for an invitation',exact:true}).getByRole('button',{name:'Cancel',exact:true}).click();
    await axe(p,'Public pricing desktop',A11Y_FOUND);
    await p.goto(BASE+'/');
    if(await p.getByRole('link',{name:/Buy now|Subscribe|Start free trial/}).count())throw Error('Unapproved purchase action');
    await p.getByRole('navigation',{name:'Main navigation'}).getByRole('link',{name:'Tour'}).click();
    await p.waitForURL(BASE+'/tour');
    await p.goto(BASE+'/explore');await p.waitForURL(BASE+'/tour');
    await p.goto(BASE+'/contact');
    for(const name of ['arda@eltsuite.com','Tell us about a problem','Share an idea','Talk to us about your school','Report a concern'])if(!String(await p.locator('main').getByRole('link',{name,exact:true}).getAttribute('href')).startsWith('mailto:arda@eltsuite.com'))throw Error('Contact: '+name+' does not open an email');
    const zoom=p.getByRole('button',{name:'Can I keep using Zoom or Teams?'});await zoom.click();
    await p.getByText('Put your meeting link in the lesson').waitFor();
    if(await zoom.getAttribute('aria-expanded')!=='true')throw Error('A question on Contact does not say it is open');
    await axe(p,'Public contact',A11Y_FOUND);
    await p.goto(BASE+'/safeguarding');await axe(p,'Public safeguarding',A11Y_FOUND);
    await p.goto(BASE+'/');
    await axe(p,'Public homepage desktop',A11Y_FOUND);
    if(process.env.PUBLIC_SCREENSHOT)await p.screenshot({path:process.env.PUBLIC_SCREENSHOT,fullPage:false});
    await p.setViewportSize({width:390,height:844});
    await p.getByRole('button',{name:'Menu'}).click();
    const nav=p.getByRole('navigation',{name:'Main navigation'});
    await nav.getByRole('link',{name:'Pricing'}).click();
    await p.waitForURL(BASE+'/pricing');
    if(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1))throw Error('Public page overflows on mobile');
    // On a phone the comparison shows one plan at a time, chosen above it, so nothing scrolls sideways.
    if(await p.locator('.pr-table-wrap').first().evaluate(e=>e.scrollWidth>e.clientWidth+1)||await p.locator('.pr-table tbody tr').first().locator('td:visible').count()!==1)throw Error('The pricing comparison should show one plan at a time on a phone');
    await axe(p,'Public pricing phone',A11Y_FOUND);
    await p.locator('.pub-header').getByRole('link',{name:'Sign in',exact:true}).click();
    await p.getByLabel('Email',{exact:true}).waitFor();
    await p.getByRole('button',{name:'Continue with Google'}).hover();
    await axe(p,'Public sign-in Google hover light',A11Y_FOUND);
    await p.emulateMedia({colorScheme:'dark',reducedMotion:'reduce'});
    await p.reload();await p.getByLabel('Email',{exact:true}).waitFor();
    await p.getByRole('button',{name:'Continue with Google'}).hover();
    await axe(p,'Public sign-in dark',A11Y_FOUND);
    // The public pages stay light in the dark theme, so the words on a button stay readable when you point at it.
    const go=p.locator('#teacher-sign-in button[type=submit]');await go.hover();
    await p.waitForTimeout(300);
    const pointed=await go.evaluate(e=>({theme:document.documentElement.dataset.theme,words:getComputedStyle(e).color,back:getComputedStyle(e).backgroundColor}));
    if(pointed.theme!=='light'||pointed.back==='rgb(255, 255, 255)')throw Error('A public page takes the dark theme: '+JSON.stringify(pointed));
    await p.goto(BASE+'/signin?invite');await p.getByRole('heading',{name:'I have an invitation'}).waitFor();
    const mobile=await b.newContext({viewport:{width:320,height:740},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
    try{
      const phone=await mobile.newPage();await phone.goto(BASE+'/');
      await phone.getByRole('heading',{name:'Your English lessons, ready to teach.'}).waitFor();
      if(await phone.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1))throw Error('Small phone overflows');
      if(process.env.PUBLIC_MOBILE_SCREENSHOT)await phone.screenshot({path:process.env.PUBLIC_MOBILE_SCREENSHOT});
    }finally{await mobile.close();}
    if(requests.length)throw Error('Public pages called a data or AI endpoint: '+requests.join(', '));
    if(errors.length)throw Error(errors.join('; '));return {ctx,errors};
  },
  'Games: a learner types the code of a quiz, or opens its link': async (b) => {
    const ctx=await b.newContext(),p=await ctx.newPage(),errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    // The address on the teacher's quiz screen: a learner types it, then the code.
    for(const path of ['/quiz','/game?site=learn']){
      await p.goto(BASE+path);
      await p.getByLabel('Your code',{exact:true}).waitFor();
    }
    await p.getByLabel('Your code',{exact:true}).pressSequentially('654321'); // six figures go on by themselves
    await p.getByLabel('Your name',{exact:true}).waitFor();
    await p.goto(BASE+'/game/654321?site=main');
    await p.getByLabel('Your name',{exact:true}).waitFor();
    if(errors.length)throw Error(errors.join('; '));
    return {ctx,errors};
  },
  'Joining a live lesson with its code: the page is easy to read in both themes': async (b) => {
    const ctx=await b.newContext(),p=await ctx.newPage(),errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    for(const theme of ['light','dark']){
      await p.addInitScript(t=>localStorage.setItem('ll.theme',t),theme);
      await p.goto(BASE+'/lesson-join');
      // Three numbers: with six the page goes on by itself.
      await p.getByLabel('Your code',{exact:true}).fill('482');
      const seen=await p.getByLabel('Your code',{exact:true}).evaluate(e=>{const light=c=>c.match(/\d+/g).slice(0,3).reduce((n,v)=>n+Number(v),0)/3,css=getComputedStyle(e);return Math.abs(light(css.color)-light(css.backgroundColor));});
      if(seen<120)throw Error(`The code a learner types can’t be read in the ${theme} theme`);
      await axe(p,`Join a live lesson, ${theme}`,A11Y_FOUND);
    }
    if(errors.length)throw Error(errors.join('; '));
    return {ctx,errors};
  },
  'Authentication: signed-out teacher homepage': async (b) => {
    const ctx = await b.newContext();
    const p = await ctx.newPage();
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(BASE + '/');
    await see(p, '.pub-design-home', 'public homepage');
    await see(p, '.pub-design-home .hp-hero img[src="/shots/home-path.webp"]', 'a lesson on screen');
    await p.reload();
    await see(p, '.pub-design-home', 'public homepage after reload');
    await p.locator('.pub-header').getByRole('link',{name:'Sign in',exact:true}).click();
    await see(p, '#teacher-sign-in', 'separate sign-in page');
    if (new URL(p.url()).pathname !== '/signin') throw Error('Sign-in route incorrect');
    if (await count(p, '.app-err')) throw Error('Sign-in rendered an error');
    await axe(p, 'Teacher sign-in', A11Y_FOUND);
    for(const flow of [
      ['Forgot password?', 'Send reset link', /we’ve sent it a reset link/i, 'Reset your password.'],
      ['Email me a sign-in link', 'Email me a link', /we’ve sent it a sign-in link/i, 'Sign in without a password.'],
    ]){
      await p.getByRole('button',{name:flow[0],exact:true}).click();
      if(await p.locator('main h1').innerText()!==flow[3])throw Error('Beside the form it still says '+await p.locator('main h1').innerText());
      await p.getByLabel('Email',{exact:true}).fill('teacher@example.test');
      await p.getByRole('button',{name:flow[1],exact:true}).click();
      await p.getByRole('heading',{name:'Check your email',exact:true}).waitFor();
      await p.getByRole('status').filter({hasText:flow[2]}).waitFor();
      await p.getByRole('button',{name:'Send it again',exact:true}).waitFor();
      await p.getByRole('button',{name:'Back to sign in',exact:true}).click();
    }
    await p.getByRole('button',{name:'I have an invitation',exact:true}).click();
    await p.getByPlaceholder('ABCD-EF23').fill('BAD');
    await p.getByRole('button',{name:'Continue',exact:true}).click();
    await p.getByRole('alert').filter({hasText:'eight-character code'}).waitFor();
    // A link a colleague shared: Sign in opens the sign-in page, not the homepage.
    await p.goto(BASE+'/s/shared-lesson');
    await p.getByRole('heading',{name:'Sign in to open what a colleague shared'}).waitFor();
    if(await p.locator('.suite-mark').innerText()!=='ELT Suite\nShared with you')throw Error('The top left of a shared link is not ELT Suite, Shared with you');
    await p.locator('.sp-empty').getByRole('button',{name:'Sign in',exact:true}).click();
    await see(p,'#teacher-sign-in','the sign-in form after a shared link');

    if (errors.length) throw Error(errors.join('; '));
    return { ctx, errors };
  },
  'Authentication: teacher logout from protected page': async (b) => {
    const s = await session(b);
    await s.p.goto(BASE + '/classes');
    await s.p.getByRole('button', { name: 'Account', exact: true }).click();
    await s.p.getByRole('menuitem', { name: 'Sign out', exact: true }).click();
    await see(s.p, '.pub-design-home', 'public homepage after logout');
    if (new URL(s.p.url()).pathname !== '/') throw Error('Logout did not return home');
    await s.p.reload();
    await see(s.p, '.pub-design-home', 'logout persisted after reload');
    if (await count(s.p, '.app-err')) throw Error('Logout rendered an error');
    if (s.errors.length) throw Error(s.errors.join('; '));
    return s;
  },
  'Authentication: a page asked for while signed out opens after signing in, and never another site': async (b) => {
    const s = await session(b), { p } = s;
    await p.evaluate(() => { const all = JSON.parse(localStorage.getItem('mockauth')); all.teacher1.password = 'a-long-password'; localStorage.setItem('mockauth', JSON.stringify(all)); });
    const out = () => p.evaluate(() => { sessionStorage.removeItem('mockuid'); localStorage.removeItem('mockuid'); sessionStorage.removeItem('ll.afterSignIn'); });
    const signIn = async () => {
      await p.getByLabel('Email', { exact: true }).fill('teacher@example.com');
      await p.getByLabel('Password', { exact: true }).fill('a-long-password');
      await p.locator('#teacher-sign-in button[type=submit]').click();
    };
    // A teacher: the class, with the part of it that was asked for.
    await out();
    await p.goto(`${BASE}/class/${s.demo.classId}?tab=people`);
    await p.getByRole('heading', { name: 'You need to sign in to see this.' }).waitFor();
    await p.locator('.pub-error').getByRole('link', { name: 'Sign in', exact: true }).click();
    await signIn();
    await p.waitForURL((url) => url.pathname === `/class/${s.demo.classId}`);
    // Only an address of ours is opened.
    for (const outside of ['//example.org/x', 'https://example.org/x', '/\\example.org', '/.//example.org']) {
      await out();
      await p.goto(BASE + '/signin');
      await p.evaluate((x) => sessionStorage.setItem('ll.afterSignIn', x), outside);
      await signIn();
      await p.waitForFunction(() => sessionStorage.getItem('mockuid') && location.pathname === '/');
      await p.getByRole('button', { name: 'Account', exact: true }).waitFor();
      if (new URL(p.url()).origin !== new URL(BASE).origin) throw Error('Signing in opened another site: ' + p.url());
    }
    // A learner: the join page, then the lesson.
    await out();
    await p.goto(`${BASE}/learn/${s.demo.itemId}`);
    await p.waitForURL(BASE + '/join');
    const mia = s.demo.pins.find((x) => x.name.startsWith('Mia'));
    await p.getByLabel('Your code').fill(await p.evaluate((id) => JSON.parse(localStorage.getItem('mockfs'))[`classes/${id}`].classCode, s.demo.classId));
    await p.getByLabel('Your name').fill(mia.name);
    await p.getByLabel('PIN digit 1').fill(mia.pin);
    await p.getByRole('button', { name: 'Join', exact: true }).click();
    await p.waitForURL(`${BASE}/learn/${s.demo.itemId}`);
    if (s.errors.length) throw Error(s.errors.join('; '));
    return s;
  },

  'Training classes retain task AI while full-lesson generation stays hidden': async (b) => {
    const s=await session(b);
    await s.p.evaluate(({classId})=>{const fs=JSON.parse(localStorage.getItem('mockfs'));fs['aiPilot/teacher1']={enabled:true};fs['classes/'+classId].kind='training';fs['classes/'+classId].level='CELTA';localStorage.setItem('mockfs',JSON.stringify(fs));},s.demo);
    await s.p.goto(`${BASE}/class/${s.demo.classId}/assistant`);
    await s.p.waitForURL(new RegExp(`/class/${s.demo.classId}$`));
    await s.p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);
    await openPlanning(s.p);
    const taskAi=aiJob(s.p,'Make a task with AI');
    await taskAi.waitFor();
    if(await taskAi.isDisabled())throw Error('Training-class task AI is unavailable.');
    return s;
  },

  'Songs: separate tracks preview, mute, save and reopen': async (b) => {
    const s=await session(b);await s.ctx.tracing.start({screenshots:true,snapshots:true,sources:true});try{s.p.setDefaultTimeout(60000);
    const pendingRequests=new Set();s.p.on('request',r=>pendingRequests.add(r.url()));s.p.on('requestfinished',r=>pendingRequests.delete(r.url()));s.p.on('requestfailed',r=>pendingRequests.delete(r.url()));
    const reopened=async()=>{await s.p.getByLabel('Classroom song · Backing volume',{exact:true}).waitFor({timeout:60000}).catch(async()=>{await s.p.screenshot({path:'outputs/song-stems-reopen-failure.png'});throw Error('Reopen failed at '+s.p.url()+'\n'+s.errors.join('\n')+'\nPending: '+[...pendingRequests].join(' ')+'\nDOM: '+(await s.p.locator('#root').innerHTML()).slice(0,1400));});};
    // Set before the page starts, so the first tracks are already slow.
    await s.p.addInitScript(()=>sessionStorage.setItem('mockStemDelayMs','1800'));await s.p.goto(BASE+'/test/speech/fixture.html?as=teacher&savedStudio');
    await openRecordingComposer(s.p, 'Make song');const d=s.p.getByRole('dialog',{name:'Make a song for your class'});
    await d.getByRole('radio',{name:'Adults',exact:true}).check();await d.getByRole('button',{name:'Next: music'}).click();await d.getByRole('radio',{name:'Pop',exact:true}).check();await d.getByRole('radio',{name:'30 seconds',exact:true}).check();await d.getByRole('button',{name:'Next: lyrics'}).click();
    await d.getByLabel('Lyrics',{exact:true}).fill('Hello, hello, sing with me.');await d.getByLabel('I’ve reviewed the lyrics. Use these exact words.').check();await d.getByRole('button',{name:'Make song',exact:true}).click();await returnDuringAi(s.p,'Classroom song');
    await d.getByText(/Preparing sing-along tracks/).waitFor();if(await d.getByRole('button',{name:'Add song to timeline'}).isEnabled())throw Error('Add should explain why tracks are not ready');
    await d.getByRole('button',{name:'Sing-along · no vocals',exact:true}).click();const audio=d.locator('audio');
    await audio.evaluate(el=>el.play());await s.p.waitForFunction(()=>document.querySelector('.song-dialog audio')?.currentTime>.1);await audio.evaluate(el=>el.pause());
    await s.p.setViewportSize({width:390,height:844});if(await d.evaluate(el=>el.scrollWidth>el.clientWidth+2))throw Error('Sing-along controls overflow on mobile');await axe(s.p,'Song stems phone preview',A11Y_FOUND);await s.p.setViewportSize({width:1300,height:900});
    await axe(s.p,'Song stems preview',A11Y_FOUND);if(process.env.SONG_STEMS_SCREENSHOT)await s.p.screenshot({path:process.env.SONG_STEMS_SCREENSHOT});
    await d.getByRole('button',{name:'Vocals only',exact:true}).click();await d.getByRole('button',{name:'Full song',exact:true}).click();await d.getByRole('button',{name:'Add song to timeline'}).click();await d.waitFor({state:'hidden'});
    await s.p.getByRole('button',{name:'Mute Classroom song · Vocals',exact:true}).click();if(await s.p.getByRole('button',{name:'Mute Classroom song · Vocals'}).getAttribute('aria-pressed')!=='true')throw Error('Vocal mute failed');
    await s.p.getByRole('button',{name:'Save',exact:true}).click();const naming=s.p.getByRole('dialog').filter({hasText:'What should it be called?'});await naming.getByRole('textbox').fill('Classroom song');await naming.getByRole('button',{name:'Save',exact:true}).click();
    await s.p.waitForFunction(()=>Object.entries(JSON.parse(localStorage.getItem('mockfs'))).some(([k,v])=>k.includes('/media/')&&v.stems));
    // Saving goes on to the recording's own address; the page left behind shows the same tracks for a moment.
    await s.p.waitForURL(/\/media\/recording\//);await reopened();
    const saved=await s.p.evaluate(()=>{const fs=JSON.parse(localStorage.getItem('mockfs'));return Object.entries(fs).filter(([k,v])=>k.includes('/media/')&&v.stems).map(([k,v])=>({key:k,stems:v.stems}));});if(saved.length!==1)throw Error('Separate tracks were not persisted');
    await s.p.reload();await reopened();await axe(s.p,'Saved separate song tracks reopened',A11Y_FOUND);
    const copied=await s.p.evaluate(async({classId})=>{const fs=JSON.parse(localStorage.getItem('mockfs')),entry=Object.entries(fs).find(([k,v])=>k.startsWith('users/teacher1/archive/')&&v.name==='Classroom song');if(!entry)throw Error('Saved archive entry missing');const item={id:entry[0].split('/').at(-1),...entry[1]},api=await import('/src/lib/archive.ts');return api.mediaIn('teacher1',item,classId);},s.demo);
    await s.p.evaluate(async({classId,itemId,mediaId})=>{
      const full=await import('/src/lib/fullcopy.ts'),fire=await import('/test/mock/firestore.ts'),share=await import('/src/lib/sharing.ts');
      const read=()=>JSON.parse(localStorage.getItem('mockfs'));
      const verify=(space,id)=>{const prefix=space.startsWith('user:')?'users/'+space.slice(5):space.startsWith('share:')?'shares/'+space.slice(6):'classes/'+space;const data=read(),m=data[prefix+'/media/'+id];if(!m?.stems)throw Error('Song links missing after copy');for(const stem of ['vocals','instrumental']){const key=prefix+'/media/'+m.stems[stem];if(!data[key]||!data[key+'_p0']?.data)throw Error('Copied stem audio is missing');}};
      const carried=await full.carryMedia(classId,'song-carry-target',[{audioId:mediaId}]);verify('song-carry-target',carried[mediaId]);
      for(const aiGenerated of [false,true]){
        const sourceId=aiGenerated?'copy-ai-script':'copy-ordinary-script';
        const target=aiGenerated?'copy-ai-target':'copy-ordinary-target';
        const script=[{t:0,e:1,text:aiGenerated?'Private AI line.':'Private teacher line.'}];
        await fire.setDoc(fire.doc({},'classes',classId,'media',sourceId),{kind:'link',url:'https://example.invalid/audio.mp3',title:'Copy test',size:0,public:true,aiGenerated});
        await fire.setDoc(fire.doc({},'classes',classId,'mediaScripts',sourceId),{script,aiGenerated});
        const copy=await full.carryMedia(classId,target,[{audioId:sourceId}]);
        const data=read(),manifest=data[`classes/${target}/media/${copy[sourceId]}`],privateDoc=data[`classes/${target}/mediaScripts/${copy[sourceId]}`];
        if(!manifest||manifest.script!==undefined||JSON.stringify(privateDoc?.script)!==JSON.stringify(script))throw Error(`${aiGenerated?'AI':'Ordinary'} copied recording lost its private script or exposed it publicly`);
      }
      const scriptFreeId='copy-no-script';
      await fire.setDoc(fire.doc({},'classes',classId,'media',scriptFreeId),{kind:'link',url:'https://example.invalid/plain.mp3',title:'No transcript',size:0,public:true});
      const scriptFreeCopy=await full.carryMedia(classId,'copy-no-script-target',[{audioId:scriptFreeId}]);
      if(!read()[`classes/copy-no-script-target/media/${scriptFreeCopy[scriptFreeId]}`])throw Error('A recording without a script could not be copied');
      sessionStorage.setItem('mockfs-faults',JSON.stringify([{op:'get',path:`classes/${classId}/mediaScripts/copy-ordinary-script`,count:1,code:'unavailable'}]));
      let copyFailed=false;
      try{await full.carryMedia(classId,'copy-fault-target',[{audioId:'copy-ordinary-script'}]);}catch(e){copyFailed=String(e?.code||e).includes('unavailable');}
      finally{sessionStorage.removeItem('mockfs-faults');}
      if(!copyFailed||Object.keys(read()).some(k=>k.startsWith('classes/copy-fault-target/media/')))throw Error('A failed private-script read silently copied an incomplete recording');
      await fire.setDoc(fire.doc({},'classes',classId,'items',itemId,'tasks','song-bundle-test'),{kind:'task',order:90,title:'Song',audioId:mediaId});
      sessionStorage.setItem('mockfs-faults',JSON.stringify([{op:'get',path:`classes/${classId}/mediaScripts/${mediaId}`,count:1,code:'unavailable'}]));
      let exportFailed=false;
      try{await full.lessonBundle(classId,itemId);}catch(e){exportFailed=String(e?.code||e).includes('unavailable');}
      finally{sessionStorage.removeItem('mockfs-faults');}
      if(!exportFailed)throw Error('Lesson export silently omitted a recording script after a private read failure');
      const bundle=await full.lessonBundle(classId,itemId),stems=bundle.media[mediaId].stems;if(!bundle.media[stems.vocals]||!bundle.media[stems.instrumental])throw Error('Lesson export omitted stem audio');
      const before=new Set(Object.keys(read()));await full.importBundle('song-bundle-target',bundle,{title:'Song bundle test'});const stored=read();const imported=Object.entries(stored).find(([k,v])=>!before.has(k)&&k.startsWith('classes/song-bundle-target/media/')&&v.stems);if(!imported)throw Error('Imported song manifest missing');verify('song-bundle-target',imported[0].split('/').at(-1));
      const archive={id:'song-shared',kind:'audio',name:'Shared song',folder:'',tags:[],size:0,createdAt:Date.now(),home:{classId,mediaId}},spec={kind:'media',owner:'teacher1',ownerName:'Teacher',title:'Shared song',mode:'link',people:[],src:{},archive,notes:false};
      const sharedId=await share.createShare(spec);verify('share:'+sharedId,mediaId);const own=await share.copyMediaToArchive({...spec,id:sharedId},'teacher1');const resource=read()['users/teacher1/archive/'+own];verify(resource.home.classId,resource.home.mediaId);
      const copy=await import('/src/lib/copy.ts'),sourceTask=`classes/${classId}/items/${itemId}/tasks/private-copy-check`;
      await fire.setDoc(fire.doc({},sourceTask),{kind:'task',order:91,title:'Keep original',content:{type:'doc',content:[{type:'media',attrs:{media:'copy-ordinary-script'}}]}});
      const fault={op:'get',path:`classes/${classId}/mediaScripts/copy-ordinary-script`,count:1,code:'unavailable'};
      sessionStorage.setItem('mockfs-faults',JSON.stringify([fault]));
      let taskCopyFailed=false;
      try{await copy.copyTask(classId,itemId,'private-copy-check','copy-failure-task-target','lesson');}catch(e){taskCopyFailed=String(e?.code||e).includes('unavailable');}
      finally{sessionStorage.removeItem('mockfs-faults');}
      if(!taskCopyFailed||!read()[sourceTask]||Object.keys(read()).some(k=>k.startsWith('classes/copy-failure-task-target/items/')))throw Error('A failed task copy changed the source or created an incomplete task');
      sessionStorage.setItem('mockfs-faults',JSON.stringify([fault]));
      let lessonCopyFailed=false;
      try{await copy.copyLesson(classId,itemId,'copy-failure-lesson-target');}catch(e){lessonCopyFailed=String(e?.code||e).includes('unavailable');}
      finally{sessionStorage.removeItem('mockfs-faults');}
      if(!lessonCopyFailed||!read()[sourceTask]||Object.keys(read()).some(k=>k.startsWith('classes/copy-failure-lesson-target/items/')))throw Error('A failed lesson copy changed the source or created an incomplete lesson');
    },{...s.demo,mediaId:copied});
    await s.p.goto(BASE+'/test/speech/fixture.html?as=teacher&mode=player&class='+s.demo.classId+'&media='+copied);await s.p.getByRole('button',{name:'Vocals off · sing-along',exact:true}).waitFor();await s.p.getByRole('button',{name:'Play',exact:true}).click();await s.p.getByRole('button',{name:'Pause',exact:true}).waitFor();await s.p.getByRole('button',{name:'Vocals off · sing-along',exact:true}).click();await s.p.getByRole('button',{name:'Vocals on',exact:true}).waitFor();await s.p.getByRole('button',{name:'Vocals on',exact:true}).click();await s.p.getByRole('button',{name:'Vocals off · sing-along',exact:true}).waitFor();await s.p.getByRole('button',{name:'Pause',exact:true}).waitFor();await axe(s.p,'Copied song vocals-off player',A11Y_FOUND);return s;}finally{await s.ctx.tracing.stop({path:'outputs/song-stems-trace.zip'});}
  },
  'Songs: topic-only lyric drafting and non-blocking AI activity': async(b)=>{const s=await session(b);await backgroundSongAudit(s,BASE,A11Y_FOUND,axe);return s;},
  'Songs: lesson-linked brief, music styles, exact lyrics and timeline': async (b) => {
    const s=await session(b);await s.p.goto(BASE+'/test/speech/fixture.html?as=teacher');
    await openRecordingComposer(s.p, 'Make song');
    const d=s.p.getByRole('dialog',{name:'Make a song for your class'});
    await d.getByRole('radio',{name:'Young learners',exact:true}).check();
    if(await d.getByRole('textbox',{name:'Language',exact:true}).count())throw Error('Language should be fixed to English');
    const names=await s.p.evaluate(({classId,itemId})=>{const fs=JSON.parse(localStorage.getItem('mockfs'));return {className:fs['classes/'+classId].name,title:fs['classes/'+classId+'/items/'+itemId].title};},s.demo);
    await d.getByRole('button',{name:'Class',exact:true}).click();await s.p.getByRole('option',{name:new RegExp(names.className)}).click();
    await d.getByRole('button',{name:'Lesson',exact:true}).click();await s.p.getByRole('option',{name:names.title,exact:true}).click();
    await d.locator('.song-linked').waitFor();
    if(process.env.SONG_LESSON_SCREENSHOT)await s.p.screenshot({path:process.env.SONG_LESSON_SCREENSHOT});
    await axe(s.p,'Song learners and linked lesson',A11Y_FOUND);
    await d.getByRole('button',{name:'Next: music'}).click();await d.getByRole('radio',{name:'Acoustic',exact:true}).check();await d.getByRole('radio',{name:'30 seconds',exact:true}).check();
    if(process.env.SONG_MUSIC_SCREENSHOT)await s.p.screenshot({path:process.env.SONG_MUSIC_SCREENSHOT});
    await axe(s.p,'Song music style cards',A11Y_FOUND);
    await d.getByRole('button',{name:'Next: lyrics'}).click();await d.getByLabel('Song title',{exact:true}).fill('Morning song');
    const words='  Wake up!\nWake up!\nLet’s go.  ';await d.getByLabel('Lyrics',{exact:true}).fill(words);
    if(await d.getByRole('button',{name:'Make song',exact:true}).isEnabled())throw Error('Song started before lyric approval');
    await d.getByText('Help me write the lyrics',{exact:true}).click();if(!await d.getByRole('button',{name:'Draft lyrics',exact:true}).isEnabled())throw Error('A linked lesson should be sufficient to draft lyrics');await d.getByRole('button',{name:'Draft lyrics',exact:true}).click();await reviewAi(s.p,'Classroom song');
    await d.getByRole('button',{name:'Use these lyrics',exact:true}).waitFor();
    const lyricRequest=await s.p.evaluate(()=>JSON.parse(localStorage.getItem('mockSongLastRequest')));
    if(lyricRequest.brief.lesson.classId!==s.demo.classId||lyricRequest.brief.lesson.itemId!==s.demo.itemId||lyricRequest.brief.language!=='English')throw Error('Lesson link did not reach lyric drafting');
    if(await d.getByLabel('Lyrics',{exact:true}).inputValue()!==words)throw Error('AI replaced lyrics before teacher review');
    await d.getByRole('button',{name:'Keep my current lyrics',exact:true}).click();await d.getByLabel('I’ve reviewed the lyrics. Use these exact words.').check();
    await d.getByRole('button',{name:'Back',exact:true}).click();await d.getByRole('radio',{name:'Pop',exact:true}).check();await d.getByRole('button',{name:'Next: lyrics'}).click();
    if(await d.getByLabel('I’ve reviewed the lyrics. Use these exact words.').isChecked())throw Error('Approval did not reset after a music change');
    await d.getByLabel('I’ve reviewed the lyrics. Use these exact words.').check();
    if(/ChatGPT|Google|Lyria|OpenAI/.test(await d.innerText()))throw Error('Provider names leaked into song creation');
    if(process.env.SONG_SCREENSHOT)await s.p.screenshot({path:process.env.SONG_SCREENSHOT});await axe(s.p,'Song lyric approval',A11Y_FOUND);
    await d.getByRole('button',{name:'Make song',exact:true}).click();await reviewAi(s.p,'Classroom song');await d.locator('audio').waitFor();
    const request=await s.p.evaluate(()=>JSON.parse(localStorage.getItem('mockSongLastRequest')));if(request.name!=='recordingSong'||request.brief.lyrics!==words||request.approved!==true)throw Error('Approved lyrics changed');
    await d.getByRole('button',{name:'Add song to timeline',exact:true}).click();await d.waitFor({state:'hidden'});await s.p.getByRole('tab',{name:'Script',exact:true}).click();await see(s.p,'textarea[aria-label^="Script at"]','song script');
    const scriptLines=await s.p.locator('textarea[aria-label^="Script at"]').evaluateAll(els=>els.map(el=>el.value));
    if(scriptLines.join('\n')!==words.trim())throw Error('Timeline lost the lyric lines');return s;
  },
  'Songs: failures preserve words, completed previews recover and phone layout fits': async (b) => {
    const s=await session(b);await s.p.goto(BASE+'/test/speech/fixture.html?as=teacher');await openRecordingComposer(s.p, 'Make song');let d=s.p.getByRole('dialog',{name:'Make a song for your class'});
    await d.getByRole('radio',{name:'Adults',exact:true}).check();
    const unavailable=await s.p.evaluate(({classId,itemId})=>{const fs=JSON.parse(localStorage.getItem('mockfs'));sessionStorage.setItem('mockSongLessonFailure','1');return {className:fs['classes/'+classId].name,title:fs['classes/'+classId+'/items/'+itemId].title};},s.demo);
    await d.getByRole('button',{name:'Class',exact:true}).click();await s.p.getByRole('option',{name:new RegExp(unavailable.className)}).click();await d.getByRole('button',{name:'Lesson',exact:true}).click();await s.p.getByRole('option',{name:unavailable.title,exact:true}).click();await d.getByRole('alert').waitFor();
    if(await d.getByRole('button',{name:'Next: music'}).isEnabled())throw Error('An unresolved lesson error can strand the later steps');
    await d.getByRole('button',{name:'Continue without a lesson'}).click();await d.getByRole('button',{name:'Next: music'}).click();await d.getByRole('radio',{name:'Custom style',exact:true}).check();await d.getByLabel('Custom music style',{exact:true}).fill('FAIL_TEST');await d.getByRole('button',{name:'Next: lyrics'}).click();
    await d.getByLabel('Song title',{exact:true}).fill('Travel song');await d.getByLabel('Lyrics',{exact:true}).fill('Where shall we go?\nTake a train.');await d.getByLabel('I’ve reviewed the lyrics. Use these exact words.').check();await d.getByRole('button',{name:'Make song',exact:true}).click();await reviewAi(s.p,'Classroom song');await d.getByRole('alert').waitFor();
    if(await d.getByLabel('Lyrics',{exact:true}).inputValue()!=='Where shall we go?\nTake a train.')throw Error('Failure lost lyrics');
    await d.getByRole('button',{name:'Back',exact:true}).click();await d.getByLabel('Custom music style',{exact:true}).fill('Jazz');await d.getByRole('button',{name:'Next: lyrics'}).click();await d.getByLabel('I’ve reviewed the lyrics. Use these exact words.').check();await d.getByRole('button',{name:'Make song',exact:true}).click();await reviewAi(s.p,'Classroom song');await d.locator('audio').waitFor();
    await s.p.waitForFunction(()=>Object.keys(sessionStorage).some(k=>k.startsWith('ll.songDraft:')&&JSON.parse(sessionStorage.getItem(k)).savedSong));
    await d.getByRole('button',{name:'Back',exact:true}).click();await d.getByRole('radio',{name:'Folk',exact:true}).check();await d.getByRole('button',{name:'Next: lyrics'}).click();
    await s.p.reload();await openRecordingComposer(s.p, 'Make song');d=s.p.getByRole('dialog',{name:'Make a song for your class'});await d.getByRole('button',{name:'Get my song back'}).click();await reviewAi(s.p,'Classroom song');await d.locator('audio').waitFor();
    if(!await d.locator('.song-brief-strip').getByText('Folk',{exact:true}).count())throw Error('Recovery overwrote a newer brief');
    await d.getByRole('button',{name:'Use this song’s settings'}).click();await d.getByRole('button',{name:'Back',exact:true}).click();if(await d.getByLabel('Custom music style',{exact:true}).inputValue()!=='Jazz')throw Error('Preview settings were not restored');
    await s.p.setViewportSize({width:390,height:844});await s.p.evaluate(()=>document.documentElement.dataset.theme='dark');
    if(await d.evaluate(el=>el.scrollWidth>el.clientWidth+2))throw Error('Song creator overflows on phone');await axe(s.p,'Song music on phone in dark mode',A11Y_FOUND);
    if(process.env.SONG_MOBILE_SCREENSHOT)await s.p.screenshot({path:process.env.SONG_MOBILE_SCREENSHOT});return s;
  },

  'Speech: saved previews, line controls and reordering': async (b) => {
    const s=await session(b,{owner:true});
    await s.p.goto(BASE+'/admin?tab=defaults');
    await see(s.p,'h2:has-text("Voice samples")','the voice samples');
    if (await s.p.getByText('Game music').count()) throw Error('Sounds for everyone still has the music of the old game');
    const wav=Buffer.alloc(44+48000*2);wav.write('RIFF',0);wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(24000,24);wav.writeUInt32LE(48000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(wav.length-44,40);
    for(let i=0;i<48000;i++)wav.writeInt16LE(Math.round(Math.sin(i*.1)*1500),44+i*2);
    const [voiceFile]=await Promise.all([s.p.waitForEvent('filechooser'),s.p.getByRole('button',{name:'Add a sample for Marin',exact:true}).click()]);
    await voiceFile.setFiles({name:'Marin sample.wav',mimeType:'audio/wav',buffer:wav});
    await see(s.p,'.vp-row:has-text("Marin sample.wav") button:has-text("Listen")','the sample, with Listen',45000).catch(async e=>{throw Error(e.message+' '+(await s.p.locator('body').innerText()).slice(-2000)+' '+s.errors.join(';'));});
    await s.p.goto(BASE+'/test/speech/fixture.html?as=teacher');
    await openRecordingComposer(s.p, 'Make speech');
    await s.p.getByRole('button',{name:'Preview voice for Speaker A',exact:true}).click();
    await see(s.p,'text=■ Stop','saved voice playback');
    await s.p.getByRole('button',{name:'Speaker 1 accent'}).waitFor();
    await s.p.getByLabel('Dialogue line 1',{exact:true}).fill('First take.');
    await s.p.getByLabel('Dialogue line 1',{exact:true}).press('End');await s.p.getByLabel('Dialogue line 1',{exact:true}).press('Enter');
    await s.p.getByLabel('Dialogue line 2',{exact:true}).fill('(laughs) Second take.');
    await s.p.getByRole('button',{name:'Move line 2. Use Arrow Up or Arrow Down to reorder.',exact:true}).press('ArrowUp');
    await s.p.waitForFunction(()=>document.querySelector('[aria-label="Dialogue line 1"]')?.value==='(laughs) Second take.',{},{timeout:5000});
    if(await s.p.getByLabel('Dialogue line 2',{exact:true}).inputValue()!=='First take.')throw Error('Keyboard reorder lost the other line');
    await s.p.locator('.speech-drag').first().dragTo(s.p.locator('.speech-drag').nth(1), { steps: 12 });
    await s.p.waitForFunction(()=>document.querySelector('[aria-label="Dialogue line 1"]')?.value==='First take.',{},{timeout:5000});
    if(await s.p.getByLabel('Dialogue line 2',{exact:true}).inputValue()!=='(laughs) Second take.')throw Error('Drag reorder lost the other line');
    await s.p.getByRole('button',{name:'Make the voice for line 1',exact:true}).click();await reviewAi(s.p,'Speech and dialogue');
    await s.p.getByRole('button',{name:'Listen to line 1',exact:true}).click();
    await axe(s.p,'Dialogue take table',A11Y_FOUND);
    return s;
  },
  'Speech: routed providers use actual voices and protect existing scripts': async (b) => {
    const s = await session(b);
    await s.p.evaluate(() => localStorage.setItem('mockSpeechModel', 'eleven_multilingual_v2'));
    const wav = Buffer.alloc(44 + 48000);
    wav.write('RIFF', 0); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(24000, 24); wav.writeUInt32LE(48000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(48000, 40);
    let providerPreviews = 0;
    await s.p.route('https://voices.example.test/alex.mp3', route => { providerPreviews++; return route.fulfill({ contentType: 'audio/wav', body: wav }); });
    await s.p.goto(BASE + '/test/speech/fixture.html?as=teacher');
    await openRecordingComposer(s.p, 'Make speech');
    // The window never names the service behind the voices: the voices themselves show which one it is.
    const voiceShown = (name, what) => s.p.getByRole('button', { name: 'Speaker 1 voice', exact: true }).filter({ hasText: name }).waitFor({ timeout: 15000 }).catch(() => { throw Error(what); });
    await voiceShown('Alex', 'The configured service’s voices did not load');
    if (/ElevenLabs|OpenAI|Google/.test(await s.p.locator('.speech-dialog:not(.song-dialog)').innerText())) throw Error('The window names the service behind the voices');
    if (!await s.p.getByRole('button', { name: 'Speaker 1 voice', exact: true }).innerText().then(text => text.includes('Alex'))) throw Error('The provider’s actual voice name is missing');
    if (await s.p.getByLabel('Speaker 1 native accent', { exact: true }).inputValue() !== 'British') throw Error('The native voice accent is missing');
    if (await s.p.getByRole('button', { name: 'Speaker 1 accent', exact: true }).count()) throw Error('ElevenLabs must not offer unsupported accent overrides');
    await s.p.getByRole('button', { name: 'Preview voice for Speaker A', exact: true }).click();
    await s.p.waitForFunction(() => !document.querySelector('.speech-voice-preview')?.disabled);
    if (providerPreviews !== 1) throw Error('The preview must use the actual provider sample');
    if (await s.p.evaluate(() => Number(localStorage.getItem('mockVoiceCallCount') || 0)) !== 0) throw Error('Preview must not generate paid speech');
    await s.p.getByLabel('Dialogue line 1', { exact: true }).fill('(whispers) Hello there.');
    await s.p.locator('.speech-line-settings summary').first().click();
    if (!await s.p.getByRole('button', { name: 'Line 1 delivery', exact: true }).isDisabled()) throw Error('Unsupported delivery controls must be disabled');
    await s.p.getByRole('button', { name: 'Make the voice for line 1', exact: true }).click();
    await reviewAi(s.p, 'Speech and dialogue');
    await s.p.getByRole('button', { name: 'Listen to line 1', exact: true }).waitFor();
    const request = await s.p.evaluate(() => JSON.parse(localStorage.getItem('mockSpeechRequest')));
    if (request.voice !== 'elevenlabs:fixture-voice-a' || request.expectedModel !== 'eleven_multilingual_v2' || request.text !== 'Hello there.' || request.accent || request.direction) throw Error('Speech used a remapped voice or unsupported directions: ' + JSON.stringify(request));
    await s.p.evaluate(() => { localStorage.setItem('mockVoiceOptionsError', '1'); window.dispatchEvent(new Event('focus')); });
    await see(s.p, 'text=Voice catalogue temporarily unavailable.', 'a voice refresh error');
    if (await s.p.getByRole('button', { name: 'Listen to line 1', exact: true }).isDisabled() || await s.p.getByRole('button', { name: 'Add to timeline', exact: true }).isDisabled()) throw Error('Finished audio must remain reusable when voice discovery fails');
    await s.p.evaluate(() => { localStorage.removeItem('mockVoiceOptionsError'); localStorage.setItem('mockSpeechModel', 'gpt-realtime-2.1-mini'); window.dispatchEvent(new Event('focus')); });
    await voiceShown('Marin', 'A changed service’s voices were not refreshed');
    if (await s.p.getByLabel('Dialogue line 1', { exact: true }).inputValue() !== '(whispers) Hello there.') throw Error('Changing provider lost the script');
    if (!await s.p.getByRole('button', { name: 'Listen to line 1', exact: true }).isDisabled()) throw Error('An old provider take must not be marked ready for the new model');
    await s.p.getByRole('button', { name: 'Speaker 1 accent', exact: true }).waitFor();
    await s.p.evaluate(() => { localStorage.setItem('mockSpeechModel', 'gemini-3.8-flash-tts'); window.dispatchEvent(new Event('focus')); });
    await voiceShown('Kore', 'The third service’s own voices did not load');
    if (!(await s.p.getByRole('button', { name: 'Speaker 1 voice', exact: true }).innerText()).includes('Kore')) throw Error('Google must expose its actual voice names');
    if (!await s.p.getByRole('button', { name: 'Preview voice for Speaker A', exact: true }).isDisabled()) throw Error('A Google voice without a real sample must not play an OpenAI preview');
    if (await s.p.getByRole('button', { name: 'Line 1 delivery', exact: true }).isDisabled() || await s.p.getByRole('button', { name: 'Speaker 1 accent', exact: true }).isDisabled()) throw Error('Google voices must retain their supported performance controls');
    if (await s.p.getByLabel('Dialogue line 1', { exact: true }).inputValue() !== '(whispers) Hello there.') throw Error('Changing to Google lost the script');
    if (await s.p.evaluate(() => Number(localStorage.getItem('mockVoiceCallCount') || 0)) !== 1) throw Error('Provider changes must not generate paid speech');
    await chooseSelect(s.p, s.p.getByRole('button', { name: 'Line 1 delivery', exact: true }), 'Whisper');
    await chooseSelect(s.p, s.p.getByRole('button', { name: 'Speaker 1 accent', exact: true }), 'British (southern England)');
    await s.p.getByRole('button', { name: 'Make line 1 again', exact: true }).click();
    await reviewAi(s.p, 'Speech and dialogue');
    await s.p.getByRole('button', { name: 'Listen to line 1', exact: true }).waitFor();
    const googleRequest = await s.p.evaluate(() => JSON.parse(localStorage.getItem('mockSpeechRequest')));
    if (googleRequest.voice !== 'google:Kore' || googleRequest.expectedModel !== 'gemini-3.8-flash-tts' || !googleRequest.accent || !googleRequest.direction) throw Error('Google speech lost its native voice or supported performance controls');
    if (await s.p.getByText('What was spoken', { exact: false }).count()) throw Error('Google audio without independent transcription must not invent a transcript');
    await axe(s.p, 'Routed speech voices', A11Y_FOUND);
    return s;
  },
  'Speech: teacher training shares dialogue and speaking authoring': async (b) => {
    const s=await session(b);
    await s.p.evaluate(id=>{const data=JSON.parse(localStorage.getItem('mockfs'));data['classes/'+id].kind='training';localStorage.setItem('mockfs',JSON.stringify(data));},s.demo.classId);
    await s.p.goto(BASE+'/class/'+s.demo.classId+'/lesson/'+s.demo.itemId);
    await blankTask(s.p);
    await s.p.locator('.ProseMirror').nth(1).click();await s.p.keyboard.press('ControlOrMeta+End');await slash(s.p,'Language analysis');
    await see(s.p,'text=Target language','teacher-training language analysis');
    await blankTask(s.p);
    await s.p.locator('.task-editor .editor-host .ProseMirror').first().click();await s.p.keyboard.press('ControlOrMeta+End');await slash(s.p,'AI conversation');
    await see(s.p,'.speak-class','speaking practice in teacher training').catch(async e=>{throw Error(e.message+' '+(await s.p.locator('body').innerText()).slice(-5000)+' '+s.errors.join(';'));});
    return s;
  },
  'Teacher training: forms for trainees, in the class’s own words': async (b) => {
    const s = await session(b), { classId, itemId } = s.demo;
    const at = await s.p.evaluate(async ({ classId, itemId }) => {
      const { doc, updateDoc, collection, getDocs } = await import('/test/mock/firestore.ts'), { addTask } = await import('/src/lib/tasks.ts'), { newTT } = await import('/src/training/Training.tsx');
      await updateDoc(doc({}, 'classes', classId), { kind: 'training' });
      const plan = newTT('plan'); Object.assign(plan.attrs.data, { level: 'B1, 1 hour', n: '2', 's0.time': '30', 's1.time': '40' });
      for (const [title, node] of [['Analyse it', newTT('analysis')], ['Plan it', plan], ['Think about it', newTT('reflection')], ['Watch it', newTT('observe')]]) await addTask(classId, itemId, 90, 'task', { title, instructions: '', content: { type: 'doc', content: [node, { type: 'paragraph' }] } });
      const tasks = await getDocs(collection({}, 'classes', classId, 'items', itemId, 'tasks'));
      return Object.fromEntries(tasks.docs.map((t) => [t.data().title, t.id]));
    }, { classId, itemId });
    const lesson = `${BASE}/class/${classId}/lesson/${itemId}`;
    // Each problem has its solution beside it; what was saved before still reads.
    await s.p.goto(`${lesson}?task=${at['Analyse it']}`);
    await s.p.locator('.tt-pairs').waitFor();
    await s.p.locator('.tt').first().click({ position: { x: 4, y: 4 } });
    await s.p.getByLabel('Problem 1').fill('“I have seen it yesterday”');
    await s.p.getByLabel('Solution 1').fill('A timeline | and two questions');
    await s.p.getByRole('button', { name: '+ Add a problem' }).click();
    await s.p.getByLabel('Problem 2').fill('Weak “been” is hard to hear');
    await s.p.waitForFunction((id) => JSON.stringify(Object.entries(JSON.parse(localStorage.mockfs)).find(([k]) => k.endsWith('/tasks/' + id))?.[1]).includes('“I have seen it yesterday” | A timeline and two questions\\nWeak “been” is hard to hear | '), at['Analyse it']);
    // A plan says when its stages don't fit the lesson.
    await s.p.goto(`${lesson}?task=${at['Plan it']}`);
    await see(s.p, 'text=Total: 70 minutes. The lesson is 60: 10 too many.', 'minutes that don’t fit');
    // Someone else's lesson is observed, and a lesson may give no chance to see something.
    await s.p.goto(`${lesson}?task=${at['Watch it']}`);
    await see(s.p, '.tt-obs >> text=Teacher observed', 'who is observed');
    await s.p.getByRole('radio', { name: 'Not seen' }).first().waitFor();
    await s.p.goto(`${BASE}/class/${classId}?tab=reports`);
    await s.p.getByRole('columnheader', { name: 'Trainee', exact: true }).waitFor();
    if (/\blearners?\b/i.test(await s.p.locator('.rp').first().innerText())) throw Error('Reports call trainees learners');
    // A form is handed in, not checked, and one box filled in is not “1 of 1 answered”.
    const m = await s.p.context().newPage();
    await m.goto(`${BASE}/dev.html?as=Mia`);
    await m.goto(`${BASE}/learn/${itemId}?as=Mia&task=${at['Think about it']}`);
    await m.locator('.tt textarea').first().fill('Do I wait long enough?');
    const foot = m.locator('.frame-foot').last(), hand = foot.getByRole('button', { name: 'Hand in' });
    await hand.waitFor();
    if (/answered/.test(await foot.innerText())) throw Error('A form counts as one answer');
    await hand.click();
    await foot.getByText('Your trainer has your answers.').waitFor();
    return s;
  },
  'Speech: teacher setup, script writing, preview and speaker tracks': async (b) => {
    const s=await session(b);
    await s.p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);
    await see(s.p,'.ProseMirror','the lesson editor');
    await blankTask(s.p);
    await s.p.locator('.ProseMirror').nth(1).fill('At the airport, ask the airline representative to replace your damaged suitcase.');await s.p.keyboard.press('ControlOrMeta+End');await s.p.keyboard.press('Enter');await slash(s.p,'AI conversation');
    await see(s.p,'.speak-class','the settings of the AI conversation');
    // The words are typed at the right (with their marks); the plain words are what the AI partner reads.
    if(!((await s.p.getByRole('textbox',{name:'The situation',exact:true}).textContent())??'').includes('damaged suitcase')) throw Error('AI conversation lost its activity context');
    await s.p.locator('.save-state.saved').waitFor({state:'attached'});
    const focusSource=s.p.getByRole('button',{name:'Feedback focus source',exact:true});
    if(!await focusSource.count())await s.p.getByRole('button',{name:/^Feedback/}).first().click();
    await focusSource.press('ArrowDown');await s.p.getByRole('listbox',{name:'Feedback focus source',exact:true}).waitFor({state:'visible'});await focusSource.press('End');await focusSource.press('Enter');
    if(!(await focusSource.innerText()).includes('Each learner'))throw Error('Feedback focus choice was not applied');
    await s.p.getByRole('button',{name:/Add a choice$/}).click();
    const third=s.p.getByRole('textbox',{name:'Feedback choice 3',exact:true});
    await third.click();await s.p.keyboard.type('Giving reasons');
    await s.p.waitForFunction(()=>document.querySelector('[aria-label="Feedback choice 3"]')?.textContent?.trim()==='Giving reasons');
    // Learners can start only when the teacher says so, and the teacher can pause it again.
    for(const [name,words] of [['The learner is','A passenger'],['The AI partner is','An airline representative'],['Title','Damaged suitcase']]){const box=s.p.getByRole('textbox',{name,exact:true});if(!(await box.textContent()).trim()){await box.click();await s.p.keyboard.type(words);}}
    await s.p.getByRole('button',{name:'Let learners start',exact:true}).click();
    await s.p.locator('.speak-class').getByText('Learners can start',{exact:true}).waitFor();
    await s.p.locator('.speak-class').getByRole('button',{name:'See learners',exact:true}).waitFor();
    await axe(s.p,'Speaking teacher setup',A11Y_FOUND);
    await s.p.goto(BASE+'/test/speech/fixture.html?as=teacher');
    await openRecordingComposer(s.p, 'Make speech');
    await s.p.getByRole('button',{name:'+ Add speaker',exact:true}).click();
    await s.p.getByRole('button',{name:'Preview voice for Speaker C',exact:true}).click();
    await s.p.getByLabel('Dialogue line 1',{exact:true}).fill('(hesitates) Is it Friday?');
    await s.p.getByLabel('Dialogue line 1',{exact:true}).press('End');await s.p.getByLabel('Dialogue line 1',{exact:true}).press('Enter');
    await s.p.getByLabel('Dialogue line 2',{exact:true}).fill('(laughs) Yes, Friday.');
    await s.p.getByLabel('Dialogue line 2',{exact:true}).press('End');await s.p.getByLabel('Dialogue line 2',{exact:true}).press('Enter');
    await s.p.getByLabel('Dialogue line 3',{exact:true}).fill('See you there.');
    await s.p.getByLabel('Line 3 speaker',{exact:true}).click();
    await s.p.getByRole('option',{name:'Speaker C',exact:true}).click();
    await s.p.getByRole('button',{name:'Make the audio',exact:true}).click();await reviewAi(s.p,'Speech and dialogue');
    await s.p.getByRole('button',{name:'Add to timeline',exact:true}).waitFor({state:'visible'});
    await axe(s.p,'Dialogue composer',A11Y_FOUND);
    await s.p.getByRole('button',{name:'Add to timeline',exact:true}).click();
    await see(s.p,'text=Speaker A · Is it Friday?','clean spoken captions');
    await see(s.p,'text=Speaker C · See you there.','the third speaker track');
    return s;
  },
  'Speech: learner choice, timed closing and private teacher monitoring': async (b) => {
    const s=await session(b);
    await s.p.goto(BASE+'/test/speech/fixture.html?as=Mia&mode=learner&focus=choice&fakeRtc');
    const start=s.p.getByRole('button',{name:'Start speaking',exact:true});await start.waitFor({state:'visible'});
    if(await start.isEnabled())throw Error('Learner choice must be explicit.');
    await s.p.getByRole('radio',{name:'Giving reasons',exact:true}).check();
    await axe(s.p,'Learner speaking brief',A11Y_FOUND);
    await start.click();
    await see(s.p,'.speak-feedback','feedback after automatic closing',15000);
    await s.p.getByText('Your conversation · 1 speaking turns').click();
    await see(s.p,'text=That sounds good. See you then!','the final farewell');
    await s.p.goto(BASE+'/test/speech/fixture.html?as=teacher&mode=teacher&focus=choice');
    await s.p.locator('.speak-learner').filter({hasText:'Needs help'}).first().click();
    await see(s.p,'.speak-review','the teacher transcript');
    await axe(s.p,'Teacher speaking monitor',A11Y_FOUND);
    return s;
  },
  'File names, recycle bin and organisation sidebar': async (b) => {
    const s = await session(b);
    await s.p.goto(BASE + '/test/file-tools-check.html');
    await s.p.waitForFunction(() => /ALL PASSED|FAIL/.test(document.querySelector('#result')?.textContent || ''), null, { timeout: 30000 });
    const result = await s.p.locator('#result').innerText();
    if (result.includes('FAIL')) throw new Error(result);
    await s.p.goto(BASE + '/archive');
    await s.p.getByRole('button', { name: 'All apps', exact: true }).click();
    await see(s.p, '.menu-apps-list a[role="menuitem"]:has-text("My Files")', 'My Files in the apps grid');
    if (await s.p.locator('.menu-apps-list a[href="/library"]').count()) throw new Error('Organisation library still appears as a separate app.');
    if (await s.p.locator('.menu-apps-list a[href="/my-files"]').innerText().then((text) => !text.includes('My Files'))) throw new Error('The My Files app still has its old name.');
    await s.p.keyboard.press('Escape');
    await see(s.p, 'nav[aria-label="My Files"] button:has-text("My Files")', 'My Files in the sidebar').catch(async (e) => { throw new Error(e.message + ' ' + s.errors.join(';') + ' ' + (await s.p.locator('body').innerText()).slice(0, 1000)); });
    await s.p.getByRole('button', { name: 'Recycle bin', exact: true }).click();
    await see(s.p, 'h1:has-text("Recycle bin")', 'the recycle bin');
    await s.p.locator('.file-bin-list li').filter({ hasText: 'Restore me' }).getByRole('button', { name: 'Restore', exact: true }).click();
    await s.p.locator('.file-bin-list li').filter({ hasText: 'Restore me' }).waitFor({ state: 'detached' });
    await s.p.locator('.file-bin-list li').filter({ hasText: 'Remove me' }).getByRole('button', { name: /^Permanently delete/ }).click();
    await s.p.getByRole('button', { name: 'Delete permanently', exact: true }).click();
    await see(s.p, 'text=Your recycle bin is empty', 'restored and permanently queued files removed from the bin');
    await axe(s.p, 'Recycle bin', A11Y_FOUND);
    await s.p.locator('nav[aria-label="My Files"] button:has-text("My Files")').click();
    await s.p.locator('[data-sel]').filter({ hasText: 'Restore me' }).first().click({ button: 'right' });
    await s.p.getByRole('menuitem', { name: 'Star', exact: true }).click();
    await s.p.getByRole('button', { name: /^Starred/ }).click();
    await see(s.p, 'h1:has-text("Starred")', 'the Starred view');
    await s.p.locator('[data-sel]').filter({ hasText: 'Restore me' }).first().waitFor();
    const starredSaved = await s.p.evaluate(() => JSON.parse(localStorage.getItem('mockfs'))['users/teacher1']?.starredFiles?.length);
    if (starredSaved !== 1) throw new Error('The star was not kept with the teacher: ' + starredSaved);
    await s.p.locator('[data-sel]').filter({ hasText: 'Restore me' }).first().click({ button: 'right' });
    await s.p.getByRole('menuitem', { name: 'Remove star', exact: true }).click();
    await see(s.p, 'text=Nothing starred yet', 'the empty Starred view');
    await axe(s.p, 'Starred files', A11Y_FOUND);
    await s.p.locator('nav[aria-label="My Files"] button:has-text("My Files")').click();
    await s.p.locator('[data-sel]').filter({ hasText: 'Restore me' }).first().click({ button: 'right' });
    await s.p.getByRole('menuitem', { name: /^(Delete|Remove from the library)$/ }).click();
    const undoToast = s.p.locator('.undo-toast');
    await undoToast.waitFor();
    if (!/^Deleted “Restore me/.test(await undoToast.innerText())) throw new Error('The Undo notice must name what was deleted: ' + await undoToast.innerText());
    await s.p.locator('[data-sel]').filter({ hasText: 'Restore me' }).first().waitFor({ state: 'detached' });
    await axe(s.p, 'Undo after deleting a file', A11Y_FOUND);
    await undoToast.getByRole('button', { name: 'Undo', exact: true }).click();
    await s.p.locator('[data-sel]').filter({ hasText: 'Restore me' }).first().waitFor();
    await undoToast.waitFor({ state: 'detached' });
    await s.p.evaluate(() => {
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      fs['orgs/o1'] = { name: 'Harbour School', adminEmails: ['teacher@example.com'], teachers: { teacher1: { name: 'Arda' } }, drives: {} };
      fs['accounts/teacher1'] = { org: 'o1' };
      fs['sharedFolders/drive-demo'] = { owner: 'teacher1', ownerName: 'Harbour School', name: 'Sample library', org: 'o1', members: {}, memberIds: [] };
      localStorage.setItem('mockfs', JSON.stringify(fs));
    });
    await s.p.goto(BASE + '/library?f=drive-demo');
    await see(s.p, 'nav[aria-label="Harbour School Files"]', 'libraries inside My Files');
    await see(s.p, '.ma-main h1', 'the selected organisation folder');
    await s.p.getByRole('button', { name: 'All apps', exact: true }).click();
    if (await s.p.locator('.menu-apps-list a[href="/library"]').count()) throw new Error('Organisation accounts still have a separate Library app.');
    await s.p.keyboard.press('Escape');
    await axe(s.p, 'Unified Files library', A11Y_FOUND);
    return s;
  },
  'Files open in the same tab from every list, and the mark and Back go to where they were opened from': async (b) => {
    const s = await session(b); const p = s.p;
    const id = await p.evaluate(async () => { const m = await import('/src/lib/sharedDocs.ts'); const id = await m.newSharedDoc({ uid: 'teacher1', name: 'Arda' }, 'doc', 'Trip notes'); await m.setDocPath(id, 'Holidays/Spain'); return id; });
    const mark = p.locator('.suite-icon').first();
    const inFile = async (from, what) => {
      await p.waitForURL(`**/doc/${id}`); await p.locator('.ProseMirror').waitFor();
      if (s.ctx.pages().length !== 1) throw Error(`${what}: the file should open in the same tab.`);
      const says = await mark.getAttribute('aria-label'); if (!says.includes(`Back to ${from}`)) throw Error(`${what}: the mark should go back to ${from}, not “${says}”.`);
    };
    // A folder: there and back with the mark, then with the browser.
    await p.goto(`${BASE}/my-files?show=files`);
    await p.locator('.ma-fcard', { hasText: 'Holidays' }).dblclick(); await p.locator('.ma-fcard', { hasText: 'Spain' }).dblclick();
    const card = p.locator('.ma-card:not(.ma-fcard)', { hasText: 'Trip notes' });
    await card.dblclick(); await inFile('Spain', 'A folder'); await mark.click(); await card.waitFor();
    await card.dblclick(); await inFile('Spain', 'A folder'); await p.goBack(); await card.waitFor();
    // Its box chooses it, without opening it.
    await card.hover(); await p.getByRole('checkbox', { name: 'Choose Trip notes' }).click(); await see(p, '.ma-selbar', 'the bar for chosen files');
    if (!p.url().includes('/my-files')) throw Error('Choosing a file should not open it.');
    // Ctrl or ⌘ with Enter, and the middle button: a new tab, and this one stays. (Ctrl click chooses more: test/files-select.mjs.)
    for (const go of [() => card.locator('[data-main]').press('ControlOrMeta+Enter'), () => card.click({ button: 'middle' })]) {
      const [tab] = await Promise.all([s.ctx.waitForEvent('page'), go()]);
      await tab.waitForURL(`**/doc/${id}`); await tab.close();
      if (!p.url().includes('/my-files')) throw Error('A new tab should leave My Files where it is.');
    }
    // An app’s list and Home.
    await p.goto(`${BASE}/collab`); await p.locator('.af-open', { hasText: 'Trip notes' }).dblclick(); await inFile('Collab', 'An app'); await mark.click(); await p.waitForURL('**/collab');
    await p.goto(`${BASE}/`); await p.locator(`a[href="/doc/${id}"]`).first().click(); await inFile('Home', 'Home'); await p.goBack(); await p.waitForURL(`${BASE}/`);
    // Search: coming back finds the same words.
    const box = p.locator('.sp-input');
    for (const back of [() => mark.click(), () => p.goBack()]) {
      await p.goto(`${BASE}/classes`); await p.locator('.sp-pill').click(); await box.fill('Trip notes');
      await p.locator('.sp-row', { hasText: 'Trip notes' }).first().click(); await inFile('Search', 'Search'); await back();
      await p.waitForURL('**/classes'); await box.waitFor(); if (await box.inputValue() !== 'Trip notes') throw Error('Back should find the search as it was.');
    }
    // An address opened by itself goes to the file’s app; a title half typed is kept on Back.
    await p.goto(`${BASE}/doc/${id}`); await p.locator('.ProseMirror').waitFor();
    if (!/Back to Collab/.test(await mark.getAttribute('aria-label'))) throw Error('With nowhere to go back to, the mark goes to the file’s app.');
    await p.goto(`${BASE}/collab`); await p.locator('.af-open', { hasText: 'Trip notes' }).dblclick(); await inFile('Collab', 'An app');
    await p.locator('.dp-title').first().fill('Trip notes, day two'); await p.goBack(); await see(p, '.af-open:has-text("Trip notes, day two")', 'the new title, saved on leaving');
    return s;
  },
  'Recordings and video have an address, and leaving saves what is not saved yet': async (b) => {
    const s = await session(b); const p = s.p;
    await p.goto(`${BASE}/media`); await see(p, '.af-list, .af-empty', 'Media Editor');
    const id = await p.evaluate(async () => {
      const { saveSound, archiveAdd } = await import('/src/lib/archive.ts'); const { encodeMp3 } = await import('/src/lib/audioEncode.ts');
      const wave = new Float32Array(44100 * 2).map((_, i) => Math.sin(i / 20) * 0.3); const blob = await encodeMp3(wave, 44100, 'standard', () => {});
      const { mediaId } = await saveSound('user:teacher1', blob, { title: 'Station', script: [], duration: 2 }, () => {});
      return archiveAdd('teacher1', { kind: 'audio', name: 'Station', folder: '', tags: [], size: blob.size, home: { classId: 'user:teacher1', mediaId }, script: [], duration: 2 });
    });
    const row = p.locator('.af-open', { hasText: 'Station' }), name = p.locator('.daw').getByLabel('Name', { exact: true });
    const mute = p.getByRole('button', { name: /^Mute/ }).first();
    // Nothing changed: Back just goes back.
    await row.dblclick(); await p.waitForURL(`**/media/recording/${id}`); await name.waitFor(); await mute.waitFor(); await p.goBack(); await row.waitFor();
    // Something changed: it asks, stays when told to, and saves before it leaves.
    await row.dblclick(); await name.waitFor(); await mute.click(); await p.goBack();
    await p.getByRole('button', { name: 'Keep editing' }).click(); await name.waitFor();
    if (!p.url().includes(`/media/recording/${id}`)) throw Error('Keep editing should stay in the editor, at its address.');
    await p.goBack(); await p.getByRole('button', { name: 'Save and leave' }).click(); await p.waitForURL('**/media', { timeout: 60000 }); await row.waitFor();
    // Video asks the same way (SOW-018).
    await p.getByRole('button', { name: '+ New', exact: true }).click(); await p.getByRole('menuitem', { name: 'Blank video' }).click(); await p.getByLabel('Video name').fill('Holiday clip'); await p.waitForTimeout(300); await p.goBack(); await p.getByRole('button', { name: 'Save and leave' }).click(); await row.waitFor(); await p.locator('.af-open', { hasText: 'Holiday clip' }).waitFor();
    return s;
  },
  'One product: names, Search, the apps grid and the main button are the same from app to app': async (b) => {
    const s = await session(b); const p = s.p; await p.setViewportSize({ width: 1440, height: 900 });
    await p.evaluate(async () => { const m = await import('/src/lib/sharedDocs.ts'); await m.newSharedDoc({ uid: 'teacher1', name: 'Arda' }, 'doc', 'Market day doc'); });
    const APPS = [['/classes', 'Classes', 'Make a class'], ['/my-files', 'My Files', '+ New'], ['/resource-hub', 'Resource Hub', ''], ['/collab', 'Collab', '+ New document'], ['/reading', 'Reading Journal', '+ New Reading Journal'], ['/pdf', 'PDF', '+ New PDF'], ['/minigames', 'Minigames', '+ New minigame'], ['/media', 'Media Editor', '+ New'], ['/linguistics', 'Language investigations', '']];
    for (const [path, name, main] of APPS) {
      await p.goto(BASE + path); await p.locator('.suite-topbar .sp-pill').waitFor(); await p.locator('.suite-topbar').getByText(name, { exact: true }).waitFor();
      if (!(await p.locator('.sp-pill').innerText()).includes('Search ELT Suite')) throw Error(`${name}: the box in the bar should say “Search ELT Suite”.`);
      if (await p.locator('.apps-grid-btn').count() !== 1) throw Error(`${name} should have the apps grid.`);
      if (await p.getByText('Designer', { exact: true }).count()) throw Error(`${name} still says Designer.`);
      // The small line starts exactly above the name (words, not boxes: a link's padding would move them).
      const lefts = await p.evaluate(() => ['.suite-path > :first-child', '.suite-title'].map((q) => { const r = document.createRange(); r.selectNodeContents(document.querySelector('.suite-topbar ' + q)); return r.getBoundingClientRect().left; }));
      if (Math.abs(lefts[0] - lefts[1]) > 1) throw Error(`${name}: the small line starts ${lefts[0] - lefts[1]} px from the name.`);
      if (main) {
        await p.getByRole('button', { name: main, exact: true }).first().waitFor();
        // The next lesson's own card has its main action too, Teach live: that one isn't the page's.
        const filled = await p.locator('main .btn.primary, .af .btn.primary, .shell > :not(.suite-topbar) .btn.primary').evaluateAll((l) => [...new Set(l)].filter((e) => e.offsetWidth && !e.closest('.ch-next-acts')).map((e) => e.innerText.trim()));
        if (filled.join('|') !== main) throw Error(`${name} should have one filled button, “${main}”: ${filled.join(', ')}`);
      }
    }
    for (const path of ['/my-files', '/resource-hub']) { await p.goto(BASE + path); await p.getByRole('button', { name: 'Start', exact: true }).first().waitFor(); }
    // This app’s results first, and old names still find an app.
    const search = async (words) => { await p.locator('.sp-pill').click(); await p.locator('.sp-input').fill(words); await p.locator('.sp-row').first().waitFor(); };
    for (const [path, group, first] of [['/collab', 'In Collab', 'Market day doc']]) {
      await p.goto(BASE + path); await p.locator('.af-open').first().waitFor(); await search('Market day');
      await p.waitForFunction(([g, t]) => document.querySelector('.sp-group')?.ariaLabel === g && document.querySelector('.sp-title')?.textContent === t, [group, first]);
      await p.keyboard.press('Escape');
    }
    for (const [old, now] of [['Personal files', 'My Files']]) { await search(old); await p.waitForFunction((n) => document.querySelector('.sp-title')?.textContent === n, now); await p.keyboard.press('Escape'); }
    // Ctrl+K in a document: a link with words selected, Search without. The apps grid is there too.
    await p.locator('.af-open', { hasText: 'Market day doc' }).dblclick(); const text = p.locator('.ProseMirror').first(); await text.click(); await p.keyboard.type('Bring a list');
    if (await p.locator('.apps-grid-btn').count() !== 1) throw Error('A file should have the apps grid.');
    await p.keyboard.press('ControlOrMeta+k'); await p.locator('.sp-input').waitFor(); await p.keyboard.press('Escape'); await p.locator('.sp-input').waitFor({ state: 'detached' });
    await text.click(); await p.keyboard.press('ControlOrMeta+a'); await p.keyboard.press('ControlOrMeta+k'); await p.waitForTimeout(600);
    if (await p.locator('.sp-input').count()) throw Error('With words selected, Ctrl+K should make a link.');
    return s;
  },
  'New folder asks its name first, wherever it is made: Enter makes one, Escape none, and typing never presses the button': async (b) => {
    const s = await session(b); const p = s.p;
    const names = () => p.locator('.ma-tree .ma-fname').allTextContents().then((l) => l.filter((x) => x !== 'Classes'));
    const box = p.getByRole('dialog', { name: 'Name the new folder' });
    const selected = () => box.getByRole('textbox').evaluate((i) => i === document.activeElement && i.value.slice(i.selectionStart, i.selectionEnd));
    const isOne = async (want, how) => { await box.waitFor({ state: 'detached' }); await p.waitForTimeout(500); const now = await names(); if (now.join('|') !== want.join('|')) throw Error(`${how}: the folders are ${now.join(', ') || 'none'}, not ${want.join(', ') || 'none'}`); };
    await p.goto(`${BASE}/my-files`);
    const side = p.locator('.ma-tree').getByRole('button', { name: 'New folder', exact: true });
    // From My Files' first page: the name is ready and selected. Escape makes nothing.
    await side.click(); await box.waitFor();
    if (await selected() !== 'New folder') throw Error('The name isn’t selected');
    await p.keyboard.press('Escape'); await isOne([], 'Escape');
    // Words with spaces, then Enter held down: one folder, and the box stays closed.
    await side.click(); await box.waitFor(); await p.keyboard.type('Term 1 materials');
    for (let i = 0; i < 4; i++) { await p.keyboard.down('Enter'); await p.waitForTimeout(60); }
    await p.keyboard.up('Enter'); await isOne(['Term 1 materials'], 'One Enter');
    // A name already here is said in the box, which stays open.
    await side.click(); await box.waitFor(); await p.keyboard.type('term 1 materials'); await p.keyboard.press('Enter');
    await box.getByRole('alert').waitFor(); await p.keyboard.press('Escape'); await isOne(['Term 1 materials'], 'A taken name');
    // Right-click a folder.
    await p.locator('.ma-tree .ma-fname', { hasText: 'Term 1 materials' }).click({ button: 'right' });
    await p.getByRole('menuitem', { name: 'New folder inside' }).click(); await box.waitFor();
    if (await selected() !== 'New folder') throw Error('Right-click: the name isn’t selected');
    await p.keyboard.type('Unit 1'); await p.keyboard.press('Enter'); await isOne(['Term 1 materials', 'Unit 1'], 'Right-click');
    // + New, in the folder that is now open.
    await p.getByRole('button', { name: '+ New', exact: true }).click(); await p.getByRole('menuitem', { name: 'New folder', exact: true }).click(); await box.waitFor();
    await p.keyboard.type('Unit 2'); await p.keyboard.press('Enter'); await isOne(['Term 1 materials', 'Unit 1', 'Unit 2'], '+ New');
    // Move to…, for a document in the folder.
    await p.evaluate(async () => { const { newSharedDoc, setDocPath } = await import('/src/lib/sharedDocs.ts'); const id = await newSharedDoc({ uid: 'teacher1', name: 'Test teacher' }, 'doc', 'Plan to move', 'Term 1 materials'); await setDocPath(id, 'Term 1 materials'); });
    await p.locator('[data-sel^="d:"]', { hasText: 'Plan to move' }).first().click({ button: 'right' });
    await p.getByRole('menuitem', { name: 'Move to…', exact: true }).click(); const win = p.getByRole('dialog', { name: 'Move', exact: true }); await win.waitFor();
    await win.getByRole('button', { name: 'New folder', exact: true }).click(); await box.waitFor();
    if (await selected() !== 'New folder') throw Error('Move to…: the name isn’t selected');
    await p.keyboard.press('Escape'); await box.waitFor({ state: 'detached' });
    if (!await win.isVisible()) throw Error('Escape in the name closed Move to… as well');
    await win.getByRole('button', { name: 'New folder', exact: true }).click(); await box.waitFor(); await p.keyboard.type('Unit 3'); await p.keyboard.press('Enter');
    await box.waitFor({ state: 'detached' }); await win.locator('.destination-row.selected', { hasText: 'Unit 3' }).waitFor();
    await win.getByRole('button', { name: 'Cancel', exact: true }).click(); await isOne(['Term 1 materials', 'Unit 1', 'Unit 2', 'Unit 3'], 'Move to…');
    return s;
  },
  'Collab document on a phone: the words fill the screen, one button for the outline, one for the menus, one line of tools, comments in a sheet': async (b) => {
    const s = await session(b); const p = s.p;
    const id = await p.evaluate(async () => {
      const { newSharedDoc } = await import('/src/lib/sharedDocs.ts'), { saveStart } = await import('/src/lib/fileStore.ts');
      const id = await newSharedDoc({ uid: 'teacher1', name: 'Test teacher' }, 'doc', 'Unit 3: Travel stories');
      await saveStart(id, '<h1>Before you travel</h1><p>Read the three stories about journeys that went wrong, then compare with your partner.</p><h2>Vocabulary</h2><p>platform, delay, connection</p><h2>Your turn</h2><p>Write about a journey you remember.</p>');
      return id;
    });
    const fits = async (w, least, what) => { const g = await p.evaluate(() => { const r = document.querySelector('.cd-doc .ProseMirror p').getBoundingClientRect(); return { w: r.width, left: r.left, over: document.documentElement.scrollWidth - document.documentElement.clientWidth }; }); if (g.w < least || g.left < 0 || g.over > 1) throw Error(`${what} at ${w} px: the text is ${Math.round(g.w)} px wide, and the page runs ${g.over} px over`); };
    for (const [w, h] of [[360, 740], [390, 844], [430, 932]]) {
      await p.setViewportSize({ width: w, height: h }); await p.goto(`${BASE}/doc/${id}`); await p.locator('.cd-doc .ProseMirror h2').first().waitFor(); await fits(w, w - 60, 'A document');
      const bar = await p.evaluate(() => { const r = (q) => document.querySelector(q)?.getBoundingClientRect(); const tools = document.querySelector('.cd-pagebar'); return { bar: r('.dp-bar').bottom, tools: [r('.cd-pagebar').top, r('.cd-pagebar').height, new Set([...tools.querySelectorAll('.tool')].map((x) => Math.round(x.getBoundingClientRect().top))).size], out: [...document.querySelectorAll('.dp-bar :is(button, .cd-saved)')].filter((x) => x.getClientRects().length && (x.getBoundingClientRect().right > innerWidth || x.getBoundingClientRect().bottom > r('.dp-bar').bottom + 1)).map((x) => x.textContent || x.ariaLabel) }; });
      if (bar.tools[0] < bar.bar - 1 || bar.tools[1] > 48 || bar.tools[2] !== 1 || bar.out.length) throw Error(`At ${w} px the bars are wrong: ${JSON.stringify(bar)}`);
      await p.getByRole('button', { name: 'Share', exact: true }).waitFor(); await p.locator('.cd-saved.saved').waitFor({ state: 'attached' });
    }
    await axe(p, 'Collab document on a phone', A11Y_FOUND);
    // The tabs and the outline, from one button; choosing a heading goes there and closes them.
    const nav = p.getByRole('navigation', { name: 'Tabs and outline' }); if (await nav.count()) throw Error('The outline is over the page before it is asked for');
    await p.getByRole('button', { name: 'Tabs and outline' }).click(); await nav.getByRole('button', { name: 'Your turn' }).click(); await nav.waitFor({ state: 'detached' });
    // The menus, from one button, a level at a time.
    if (await p.locator('.document-menu-trigger').count()) throw Error('The menu words still show on a phone');
    await p.locator('.document-menu-one').click(); await p.getByRole('menuitem', { name: 'View', exact: true }).click(); await p.getByRole('menuitem', { name: 'Page layout', exact: true }).click(); await p.getByRole('menuitemradio', { name: 'Pages', exact: true }).click();
    await p.waitForTimeout(500); await fits(430, 370, 'A document set out in pages');
    // Writing, then a comment in a sheet at the foot of the screen.
    await p.locator('.cd-doc .ProseMirror p').first().click({ position: { x: 3, y: 8 } }); await p.keyboard.press('Home'); await p.keyboard.type('Now. '); await p.keyboard.press('Shift+Home');
    await p.locator('.cd-pagebar').getByRole('button', { name: 'Comment on the selection' }).click(); await p.keyboard.type('Say when');
    const sheet = await p.locator('.cx-foot').evaluate((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(document.querySelector('.dp-bar').getBoundingClientRect().right - r.right), Math.round(innerHeight - r.bottom), getComputedStyle(e).position]; });
    if (sheet.join() !== '0,0,0,fixed') throw Error('Comments aren’t a sheet: ' + sheet);
    await p.locator('.cx-foot').getByRole('button', { name: 'Send', exact: true }).click(); await p.locator('.cd-host .cx-dot, .cx-layer .cx-dot').first().waitFor();
    if (!(await p.locator('.cd-side').count())) await p.getByRole('button', { name: 'Comments and suggestions' }).click(); await p.locator('.cd-side', { hasText: 'Say when' }).waitFor();
    await p.getByRole('button', { name: 'Close comments and suggestions' }).click(); await p.locator('.cd-side').waitFor({ state: 'detached' });
    // An upright tablet has room for the menu words, and the whole width for the text.
    await p.getByRole('button', { name: 'Menu', exact: true }).click(); await p.getByRole('menuitem', { name: 'View', exact: true }).click(); await p.getByRole('menuitem', { name: 'Page layout', exact: true }).click(); await p.getByRole('menuitemradio', { name: 'Pageless', exact: true }).click();
    await p.setViewportSize({ width: 768, height: 1024 }); await p.getByRole('menubar', { name: 'Document menus' }).waitFor(); await p.waitForTimeout(300); await fits(768, 640, 'A document');
    // In between, with a long name: the bar stays one line, so the menus never run into the tools.
    await p.locator('.dp-title').first().fill('Unit 3: travel stories and the past simple with time expressions'); await p.keyboard.press('Tab');
    for (const width of [660, 760, 900]) {
      await p.setViewportSize({ width, height: 850 }); await p.waitForTimeout(400);
      const gap = await p.evaluate(() => document.querySelector('.cd-pagebar').getBoundingClientRect().top - document.querySelector('.document-menubar').getBoundingClientRect().bottom);
      if (gap < 0) throw Error(`At ${width} px the menus run into the tools by ${-gap} px.`);
    }
    await p.setViewportSize({ width: 768, height: 1024 }); await p.waitForTimeout(300);
    return s;
  },
  'My Files: a click chooses, two clicks or Enter open, Ctrl and Shift choose more, and on touch a tap opens and holding chooses': async (b) => { const s = await session(b); await filesSelect(s, b, BASE, axe, A11Y_FOUND); return s; },
  'My Files on phones: a list, ⋮ opens an action sheet, and + makes something': async (b) => {
    const s = await session(b);
    await s.p.evaluate(() => {
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      fs['users/teacher1/archiveFolders/phone-term'] = { name: 'Term 2', at: Date.now() };
      localStorage.setItem('mockfs', JSON.stringify(fs));
    });
    await s.p.setViewportSize({ width: 390, height: 844 });
    // My Files opens on Home; the files themselves are ?show=files.
    await s.p.goto(BASE + '/my-files?show=files');
    await see(s.p, '.ma-list.ma-phone', 'the list on a phone');
    if (await s.p.locator('.ma-views:visible').count()) throw new Error('Phones should not offer the view switch.');
    if (await s.p.locator('.ma-add').count()) throw new Error('Phones use the round + button, not + New.');
    const row = s.p.locator('.ma-lrow').filter({ hasText: 'Term 2' });
    await row.getByRole('button', { name: 'More for Term 2', exact: true }).click();
    const sheet = s.p.locator('.ctx-menu.ctx-sheet');
    await sheet.waitFor();
    const box = await sheet.boundingBox();
    if (!box || box.y + box.height < 844 - 48 || box.width < 360) throw new Error('The action sheet should sit at the bottom, full width: ' + JSON.stringify(box));
    await axe(s.p, 'My Files action sheet on a phone', A11Y_FOUND);
    await sheet.getByRole('menuitem', { name: 'Cancel', exact: true }).click();
    await sheet.waitFor({ state: 'detached' });
    await s.p.getByRole('button', { name: 'New', exact: true }).click();
    await s.p.locator('.ctx-sheet').getByRole('menuitem', { name: 'New folder', exact: true }).waitFor();
    await s.p.keyboard.press('Escape');
    await axe(s.p, 'My Files on a phone', A11Y_FOUND);
    return s;
  },
  'Lessons come in three types: My Files asks, each mode keeps its own options and icon': async (b) => {
    const s = await session(b);
    const open = async (label) => {
      await s.p.goto(`${BASE}/my-files`);
      await s.p.getByRole('button', { name: '+ New', exact: true }).click();
      await s.p.locator('.ctx-item').filter({ hasText: new RegExp('^' + label) }).click();
      const tab = await toItsOwnTab(s, /\/doc\//);
      await see(tab, '[role="menubar"][aria-label="Lesson menus"]', 'the lesson’s menus in its bar');
      return tab;
    };
    const online = await open('Online lesson');
    await see(online, '.lf-topbar-actions button[aria-label="As a learner"]', 'As a learner in an online lesson');
    // Paper is set by the lesson (no switch in the bar); the worksheet is in File › Print, in every
    // lesson: printing an online lesson asks nothing and leaves its type alone.
    await online.locator('.task-list').first().waitFor().then(()=>online.evaluate(() => (localStorage.setItem('ll.sheetView','1'),window.dispatchEvent(new CustomEvent('elt:lesson-view',{detail:'paper'})))));
    const printWorksheet = async (tab) => {
      await tab.getByRole('menubar', { name: 'Lesson menus' }).getByRole('menuitem', { name: 'File', exact: true }).click();
      await tab.getByRole('menu', { name: 'File', exact: true }).getByRole('menuitem', { name: 'Print', exact: true }).click();
      await tab.getByRole('menu', { name: 'Print', exact: true }).getByRole('menuitem', { name: /^Worksheet/ }).click();
    };
    await printWorksheet(online);
    await online.getByRole('dialog', { name: 'Worksheet' }).waitFor();
    await online.keyboard.press('Escape');
    await online.getByRole('dialog', { name: 'Worksheet' }).waitFor({ state: 'detached' });
    await see(online, '.lf-topbar-actions button[aria-label="As a learner"]', 'an online lesson, still online after printing');
    await online.close();
    const f2f = await open('Face-to-face, with printouts');
    if (await f2f.locator('.lf-topbar-actions button[aria-label="As a learner"]').count()) throw new Error('A face-to-face lesson has no As a learner view.');
    await f2f.locator('.task-list').first().waitFor().then(()=>f2f.evaluate(() => (localStorage.setItem('ll.sheetView','1'),window.dispatchEvent(new CustomEvent('elt:lesson-view',{detail:'paper'})))));
    await printWorksheet(f2f);
    await f2f.getByRole('dialog', { name: 'Worksheet' }).waitFor();
    await f2f.keyboard.press('Escape');
    // The mode is switched later with one control, under the lesson's title (SOW-002: no copy of it
    // in the Lesson menu any more).
    if (await f2f.locator('.lf-lesson-menu').count()) {
      await f2f.locator('.lf-lesson-menu').click();
      if (await f2f.getByRole('menuitem', { name: /^(✓ )?(Online|Face-to-face) lesson/ }).count()) throw new Error('The Lesson menu should not repeat the online or face-to-face switch.');
      await f2f.keyboard.press('Escape');
    }
    await chooseLessonType(f2f, 'Online lesson');
    await see(f2f, '.lf-topbar-actions button[aria-label="As a learner"]', 'As a learner after switching to online');
    await f2f.close();
    await s.p.goto(`${BASE}/my-files?show=files`);
    await s.p.getByRole('button', { name: 'A list', exact: true }).click();
    await see(s.p, '.ma-lrow:has-text("Online lesson") .file-ic.ls-online', 'the online lesson icon in My Files');
    await axe(s.p, 'Lesson modes in My Files', A11Y_FOUND);
    return s;
  },
  'Lesson modes: an older lesson is online, one switch changes its icon in the class, search and Shared with me, and Undo puts it back': async (b) => {
    const s = await session(b);
    const { classId, itemId } = s.demo;
    const title = 'Present perfect: experiences';
    // An older lesson (no mode), an older share, a face-to-face share and one of my own shares.
    await s.p.evaluate(({ classId, itemId, title }) => {
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      delete fs[`classes/${classId}/items/${itemId}`].mode;
      const share = (id, owner, item, people, src = {}) => ({ owner, ownerName: owner === 'teacher1' ? 'Arda' : 'Lena Park', kind: 'lesson', title: item.title, mode: 'people', people, src, item, count: 3, at: Date.now() - 6e4, updated: Date.now() - 6e4 });
      fs['shares/sh-older'] = share('sh-older', 't-lena', { title: 'An older shared lesson', type: 'lesson' }, ['teacher1']);
      fs['shares/sh-room'] = share('sh-room', 't-lena', { title: 'A face-to-face shared lesson', type: 'lesson', mode: 'printouts' }, ['teacher1']);
      fs['shares/sh-own'] = share('sh-own', 'teacher1', { title, type: 'lesson' }, ['t-lena'], { classId, itemId });
      localStorage.setItem('mockfs', JSON.stringify(fs));
    }, { classId, itemId, title });
    // In the class, the older lesson shows the screen: it is online.
    await s.p.goto(`${BASE}/class/${classId}`);
    await see(s.p, `.cw-row:has-text("${title}") .kind-tile[data-kind="online"]`, 'the online icon on the older lesson in the class');
    // Search, open in this tab, shows the screen too.
    await s.p.getByRole('button', { name: 'Search ELT Suite' }).click();
    await s.p.locator('.sp-input').fill('Present perfect experiences');
    const hit = `.sp-group:is([aria-label="Lessons"], [aria-label="In Classes"]) .sp-row:has-text("${title}")`;
    await see(s.p, `${hit} .sp-ico[data-icon="lessonOnline"]`, 'the online icon in search', 30000);
    // Beside it is when it was made, which is just now, not a date long ago.
    const made = await s.p.locator(`${hit} .sp-when`).innerText().catch(() => '');
    if (!made || /\d{4}/.test(made)) throw new Error('Search should show when a lesson was made: ' + JSON.stringify(made));
    // Switch it in the editor, in another tab: one control, and nothing in the lesson changes.
    const [ed] = await Promise.all([s.ctx.waitForEvent('page'), s.p.evaluate((to) => void window.open(to, '_blank'), `/class/${classId}/lesson/${itemId}`)]);
    await ed.waitForLoadState();
    // How the lesson is taught is in File › Lesson type, and nowhere above the tasks.
    if (await lessonTypeNow(ed) !== 'Online lesson') throw new Error('An older lesson should open as online.');
    await openLessonTypes(ed);
    const pictured = await ed.getByRole('menu', { name: 'Lesson type', exact: true }).locator('[role="menuitemradio"]').evaluateAll((all) => all.map((e) => !!e.querySelector('.ctx-ic[data-tone] svg')));
    if (pictured.length !== 4 || pictured.includes(false)) throw new Error('Every lesson type should have its icon: ' + JSON.stringify(pictured));
    await ed.keyboard.press('Escape'); await ed.keyboard.press('Escape');
    if (/Online lesson|Change/.test(await ed.locator('.task-list').innerText())) throw new Error('The lesson type is back above the tasks.');
    // File › Print › Worksheet… (once in •••) opens in an online lesson too, asks nothing and leaves its type alone.
    const bar = ed.getByRole('menubar', { name: 'Lesson menus' });
    await bar.getByRole('menuitem', { name: 'File', exact: true }).click();
    await ed.getByRole('menu', { name: 'File', exact: true }).getByRole('menuitem', { name: 'Print', exact: true }).click();
    await ed.getByRole('menu', { name: 'Print', exact: true }).getByRole('menuitem', { name: /^Worksheet…/ }).click();
    await ed.getByRole('dialog', { name: 'Worksheet' }).waitFor();
    if (await ed.evaluate(({ classId, itemId }) => JSON.parse(localStorage.getItem('mockfs'))[`classes/${classId}/items/${itemId}`].mode, { classId, itemId })) throw new Error('Opening the worksheet changed the lesson’s type.');
    await ed.keyboard.press('Escape');
    await ed.getByRole('dialog', { name: 'Worksheet' }).waitFor({ state: 'detached' });
    // A greyed-out menu item looks greyed out (Edit › Undo, with nothing to undo).
    await bar.getByRole('menuitem', { name: 'Edit', exact: true }).click();
    const looks = await ed.getByRole('menu', { name: 'Edit', exact: true }).evaluate((menu) => { const items = [...menu.querySelectorAll('[role="menuitem"]')]; const off = items.find((b) => b.disabled); const on = items.find((b) => !b.disabled); return { off: getComputedStyle(off).color + ' ' + getComputedStyle(off).opacity, on: getComputedStyle(on).color + ' ' + getComputedStyle(on).opacity, cursor: getComputedStyle(off).cursor }; });
    // Greyed out by its colour or by fading the whole row (the menus fade it to 45%).
    if (looks.off === looks.on || looks.cursor === 'pointer') throw new Error(`A greyed-out menu item should look greyed out, not like the others (${JSON.stringify(looks)}).`);
    await ed.keyboard.press('Escape');
    const tasksBefore = await ed.evaluate(({ classId, itemId }) => Object.keys(JSON.parse(localStorage.getItem('mockfs'))).filter((k) => k.startsWith(`classes/${classId}/items/${itemId}/tasks/`)).length, { classId, itemId });
    await chooseLessonType(ed, 'Face-to-face, with printouts');
    await see(ed, '.undo-toast:has-text("This is a face-to-face lesson with printouts now. You can print it as a worksheet.")', 'the switched message with Undo');
    // Face-to-face shows the lesson on paper.
    await see(ed, '.sh-split', 'the paper view after switching to face-to-face');
    // Undo puts it back, and the menu says online again.
    const savedAs = (mode) => ed.waitForFunction(({ k, mode }) => (JSON.parse(localStorage.getItem('mockfs'))[k]?.mode ?? 'online') === mode, { k: `classes/${classId}/items/${itemId}`, mode });
    await ed.locator('.undo-toast-btn').click();
    await savedAs('online');
    if (await lessonTypeNow(ed) !== 'Online lesson') throw new Error('After Undo, Lesson type does not say online.');
    // Switch again with the keyboard: the arrows and Enter, in the same menu.
    await openLessonTypes(ed);
    await ed.getByRole('menu', { name: 'Lesson type', exact: true }).locator('[role^="menuitem"]', { hasText: 'Face-to-face, with printouts' }).focus();
    await ed.keyboard.press('Enter');
    await savedAs('printouts');
    const after = await ed.evaluate(({ classId, itemId }) => { const fs = JSON.parse(localStorage.getItem('mockfs')); return { mode: fs[`classes/${classId}/items/${itemId}`].mode, tasks: Object.keys(fs).filter((k) => k.startsWith(`classes/${classId}/items/${itemId}/tasks/`)).length, share: fs['shares/sh-own']?.item?.mode }; }, { classId, itemId });
    if (after.mode !== 'printouts') throw new Error('The lesson should be saved as face-to-face: ' + JSON.stringify(after));
    if (after.tasks !== tasksBefore) throw new Error(`Switching should keep every task (${tasksBefore} before, ${after.tasks} after).`);
    // The search already open in the first tab shows the board straight away.
    await see(s.p, `${hit} .sp-ico[data-icon="lessonF2f"]`, 'the face-to-face icon in the open search, at once');
    await s.p.keyboard.press('Escape');
    await ed.close();
    // Shared with me: the older share is online, the other face-to-face; my own share follows the switch.
    await s.p.goto(`${BASE}/my-files?show=shared`);
    await see(s.p, '.ftile-file:has-text("An older shared lesson") .file-ic.ls-online', 'the online icon on an older shared lesson');
    await see(s.p, '.ftile-file:has-text("A face-to-face shared lesson") .file-ic.ls-printouts', 'the face-to-face icon on a shared lesson');
    // The row says it in words too, as My Files does, for anyone who cannot see the icon.
    await see(s.p, '.ftile-file:has-text("An older shared lesson") .ftile-note:has-text("Online lesson")', 'the words Online lesson on an older shared lesson');
    await see(s.p, '.ftile-file:has-text("A face-to-face shared lesson") .ftile-note:has-text("Face-to-face, with printouts")', 'the words Face-to-face, with printouts on a shared lesson');
    await s.p.getByRole('tab', { name: /^By me/ }).click();
    await see(s.p, `.ftile-file:has-text("${title}") .file-ic.ls-printouts`, 'my shared lesson shows face-to-face after the switch', 20000);
    await axe(s.p, 'Shared with me lesson icons', A11Y_FOUND);
    return s;
  },
  'Lesson types on a phone: a lesson changes type from its row, and Undo puts it back (SOW-002, 3.14)': async (b) => {
    const s = await session(b); const p = s.p;
    const { classId, itemId } = s.demo;
    await p.setViewportSize({ width: 390, height: 844 });
    await p.goto(`${BASE}/class/${classId}`);
    const row = p.locator(`#item-${itemId}`);
    await see(p, `#item-${itemId} .kind-tile[data-kind="online"]`, 'the online icon on the lesson, on a phone');
    // The bar has room for the class's name and its ⋯, which holds Invite learners, Search and Help.
    const places = await p.evaluate(() => ['.cw-bar-more button'].map((q) => { const e = [...document.querySelectorAll(q)].find((x) => x.getBoundingClientRect().width); const r = e?.getBoundingClientRect(); return r ? { q, left: r.left, right: r.right, on: e.contains(document.elementFromPoint(r.left + 6, r.top + r.height / 2)) } : { q }; }));
    if (places[0].left === undefined || places[0].left < 0 || places[0].right > 390 || !places[0].on) throw new Error('On a phone the class’s ⋯ is not in the bar: ' + JSON.stringify(places));
    await p.getByRole('button', { name: 'Class actions', exact: true }).click();
    for (const name of ['Invite learners', 'Search', 'Help', 'Class settings']) await p.getByRole('menuitem', { name, exact: true }).waitFor();
    await p.keyboard.press('Escape');
    await row.getByRole('button', { name: /^More for / }).click();
    await p.getByRole('menuitem', { name: 'Change type…', exact: true }).click();
    const paper = p.getByRole('menuitemradio', { name: 'Face-to-face, with printouts', exact: true });
    await paper.waitFor();
    // Every type fits on the screen.
    const off = await p.getByRole('menuitemradio').evaluateAll((all) => all.map((e) => { const r = e.getBoundingClientRect(); return { what: e.textContent, left: Math.round(r.left), right: Math.round(r.right), bottom: Math.round(r.bottom) }; }).filter((r) => r.left < 0 || r.right > innerWidth || r.bottom > innerHeight));
    if (off.length) throw new Error('On a phone the lesson types run off the screen: ' + JSON.stringify(off));
    if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) throw new Error('The class page scrolls sideways on a phone with the types open.');
    await paper.click();
    await see(p, '.undo-toast:has-text("This is a face-to-face lesson with printouts now")', 'the changed message with Undo, on a phone');
    await see(p, `#item-${itemId} .kind-tile[data-kind="printouts"]`, 'the printouts icon as soon as the lesson changes, on a phone');
    if ((await p.evaluate((k) => JSON.parse(localStorage.getItem('mockfs'))[k]?.mode, `classes/${classId}/items/${itemId}`)) !== 'printouts') throw new Error('The lesson should be saved as face-to-face with printouts.');
    await axe(p, 'The class page on a phone after a lesson changes type', A11Y_FOUND);
    await p.locator('.undo-toast-btn').click();
    await see(p, `#item-${itemId} .kind-tile[data-kind="online"]`, 'the online icon again after Undo, on a phone');
    return s;
  },
  'The class page: every action of a lesson, a topic and the class is in its ⋯, with the keyboard too': async (b) => {
    const s = await session(b); const p = s.p;
    const { classId, itemId } = s.demo;
    const stored = (path) => p.evaluate((k) => JSON.parse(localStorage.getItem('mockfs'))[k] ?? null, `classes/${classId}/${path}`);
    const until = async (path, test, what) => { for (let n = 0; n < 60; n++) { if (test(await stored(path))) return; await p.waitForTimeout(100); } throw Error(what + ': ' + JSON.stringify(await stored(path))); };
    await p.evaluate(({ classId, itemId }) => {
      const fs = JSON.parse(localStorage.getItem('mockfs')), root = `classes/${classId}/`;
      for (const k of Object.keys(fs)) if (k.startsWith(root + 'topics/')) delete fs[k];
      const topic = (id, name, order) => { fs[root + 'topics/' + id] = { name, order, createdAt: 1, hidden: false, locked: false }; };
      topic('tp-now', 'Unit two', 0); topic('tp-done', 'Unit one', 1); topic('tp-empty', 'Unit three', 2);
      const base = fs[root + 'items/' + itemId], day = 86400000, make = (id, x) => { fs[root + 'items/' + id] = { ...base, hidden: false, locked: false, schedule: null, due: null, ...x }; };
      make(itemId, { title: 'First lesson', topicId: 'tp-now', order: 0, schedule: { at: Date.now() + 2 * day } });
      make('cw-second', { title: 'Second lesson', topicId: 'tp-now', order: 1 });
      make('cw-old1', { title: 'Taught one', topicId: 'tp-done', order: 0, schedule: { at: Date.now() - 9 * day } });
      make('cw-old2', { title: 'Taught two', topicId: 'tp-done', order: 1, schedule: { at: Date.now() - 8 * day } });
      localStorage.setItem('mockfs', JSON.stringify(fs));
    }, { classId, itemId });
    await p.goto(`${BASE}/class/${classId}`);
    const row = p.locator('#item-cw-second');
    await row.waitFor();
    // The next lesson has a date: its card teaches it live or opens it.
    const next = p.getByRole('region', { name: 'Next lesson' });
    await next.getByText('First lesson').waitFor();
    if (!/teach=1/.test(await next.getByRole('link', { name: 'Teach live', exact: true }).getAttribute('href'))) throw Error('Teach live on the next lesson should start teaching.');
    await next.getByRole('link', { name: 'Open the lesson', exact: true }).waitFor();
    // A topic whose lessons are all taught starts folded; opening it is remembered.
    const done = p.getByRole('button', { name: /^Unit one/ });
    if (await done.getAttribute('aria-expanded') !== 'false' || !/2 lessons, all taught/.test(await done.innerText())) throw Error('A topic whose lessons are all taught should start folded: ' + (await done.innerText()));
    await done.focus(); await p.keyboard.press('Enter');
    await p.locator('#item-cw-old1').waitFor();
    await p.reload();
    await p.locator('#item-cw-old1').waitFor();
    await p.getByRole('button', { name: /^Unit one/ }).click();
    await p.locator('#item-cw-old1').waitFor({ state: 'detached' });
    // A lesson's ⋯ opens with the keyboard and holds everything.
    const menu = async (r = row) => { await r.getByRole('button', { name: /^More for / }).focus(); await p.keyboard.press('Enter'); await p.getByRole('menu').first().waitFor(); };
    const choose = async (name) => { await p.getByRole('menuitem', { name }).first().focus(); await p.keyboard.press('Enter'); };
    const names = async () => (await p.locator('[role="menu"] [role="menuitem"]').allInnerTexts()).map((t) => t.split('\n')[0].trim());
    await menu();
    // A mouse nobody is touching, where the menu opens, takes nothing from the keyboard. Once it moves, it does.
    const third = await p.locator('[role="menu"] [role="menuitem"]').nth(2).boundingBox(); await p.keyboard.press('Escape'); await p.getByRole('menu').first().waitFor({ state: 'detached' });
    await p.mouse.move(third.x + 40, third.y + 12); await menu(); await p.waitForTimeout(300);
    const focused = () => p.evaluate(() => document.activeElement?.textContent ?? '');
    if (!/^Set a date/.test(await focused())) throw Error('A still mouse took the focus from the keyboard: ' + (await focused()));
    await p.mouse.move(third.x + 44, third.y + 14); await p.waitForTimeout(100);
    if (!/^Lock/.test(await focused())) throw Error('A menu opened from the keyboard should follow the mouse once it moves: ' + (await focused()) + JSON.stringify([third, await p.locator('[role="menu"] [role="menuitem"]').nth(2).boundingBox(), await p.evaluate(([x, y]) => document.elementFromPoint(x, y)?.outerHTML.slice(0, 200), [third.x + 44, third.y + 14])]));
    const has = await names();
    const want = ['Set a date', 'Hide from learners', 'Lock', 'Move to topic…', 'Move up', 'Move down', 'Change type…', 'Results', 'Lesson recap…', 'PDF to send…', 'Copy…', 'Share…', 'Delete'];
    if (has.join('|') !== want.join('|')) throw Error('A lesson’s ⋯ has ' + has.join(', '));
    await axe(p, 'Class page with a lesson’s menu', A11Y_FOUND);
    await choose('Hide from learners');
    await until('items/cw-second', (i) => i.hidden === true, 'The lesson should be hidden');
    await row.getByText('Hidden', { exact: true }).waitFor();
    await menu(); await choose('Show to learners');
    await until('items/cw-second', (i) => i.hidden === false, 'The lesson should be shown again');
    await menu(); await choose(/^Lock/);
    await until('items/cw-second', (i) => i.locked === true, 'The lesson should be locked');
    await row.getByText('Locked', { exact: true }).waitFor();
    await menu(); await choose('Unlock');
    await until('items/cw-second', (i) => i.locked === false, 'The lesson should be unlocked');
    await menu(); await choose('Move up');
    await p.waitForFunction(() => document.querySelector('.cw-row')?.id === 'item-cw-second');
    // The date, with its own video link for an online lesson.
    await menu(); await choose('Set a date');
    const when = p.getByRole('dialog', { name: 'When it happens' });
    await when.getByLabel('Date and time: day').fill('2031-05-06');
    await when.getByLabel('Date and time: time').fill('18:30');
    await when.getByLabel(/^Video link/).fill('https://meet.example.com/abc');
    await when.getByRole('button', { name: 'Save', exact: true }).click();
    await when.waitFor({ state: 'detached' });
    await until('items/cw-second', (i) => i.schedule?.url === 'https://meet.example.com/abc' && new Date(i.schedule.at).getFullYear() === 2031, 'The date and link should be saved');
    // Moving to another topic, results, sharing and copying.
    await menu(); await choose('Move to topic…');
    await p.getByRole('menuitemradio', { name: 'Unit three', exact: true }).click();
    await until('items/cw-second', (i) => i.topicId === 'tp-empty', 'The lesson should move to Unit three');
    // The row is drawn again in its new topic, and the menu goes with the old one: wait for both.
    await p.locator('section[aria-label="Unit three"] #item-cw-second').waitFor(); await p.getByRole('menu').first().waitFor({ state: 'detached' });
    await menu(); await choose('Copy…'); await choose('In this class');
    await p.locator('.cw-row', { hasText: 'Second lesson (copy)' }).waitFor({ timeout: 30000 });
    await menu(); await choose('Copy…'); await choose('To another class…');
    await p.getByRole('dialog').first().waitFor(); await p.keyboard.press('Escape'); await p.getByRole('dialog').first().waitFor({ state: 'detached' });
    await menu(); await choose('Share…');
    await p.getByRole('dialog').first().waitFor(); await p.keyboard.press('Escape'); await p.getByRole('dialog').first().waitFor({ state: 'detached' });
    const copy = p.locator('.cw-row', { hasText: 'Second lesson (copy)' });
    await menu(copy); await choose('Delete');
    await p.getByRole('dialog').getByText('You can’t undo this.', { exact: false }).waitFor();
    await p.getByRole('button', { name: 'Delete lesson', exact: true }).click();
    await copy.waitFor({ state: 'detached' });
    // A topic's ⋯: add to it, rename, hide, lock, move and delete (only when it is empty).
    const topicMenu = async (name) => { await p.getByRole('button', { name: `More for the topic ${name}`, exact: true }).focus(); await p.keyboard.press('Enter'); await p.getByRole('menu').first().waitFor(); };
    await topicMenu('Unit two');
    if ((await names()).join('|') !== 'Add to this topic…|Rename|Hide from learners|Lock|Move up|Move down|Delete topic') throw Error('A topic’s ⋯ has ' + (await names()).join(', '));
    if (!await p.getByRole('menuitem', { name: /^Delete topic/ }).isDisabled()) throw Error('A topic with lessons in it should not be deleted.');
    await choose('Rename');
    await p.getByRole('textbox', { name: 'Topic name' }).fill('Unit two, again'); await p.keyboard.press('Enter');
    await until('topics/tp-now', (t) => t.name === 'Unit two, again', 'The topic should be renamed');
    await topicMenu('Unit two, again'); await choose('Hide from learners');
    await until('topics/tp-now', (t) => t.hidden === true, 'The topic should be hidden');
    await topicMenu('Unit two, again'); await choose(/^Lock/);
    await until('topics/tp-now', (t) => t.locked === true, 'The topic should be locked');
    await topicMenu('Unit two, again'); await choose('Move down');
    await p.waitForFunction(() => document.querySelectorAll('.cw-topic .topic-name')[1]?.textContent === 'Unit two, again');
    // The class's own ⋯.
    await p.keyboard.press('Escape');
    await p.getByRole('button', { name: 'Class actions', exact: true }).focus(); await p.keyboard.press('Enter');
    await p.getByRole('menuitem', { name: 'Class settings', exact: true }).waitFor();
    const all = (await names()).join('|');
    for (const t of ['Class settings', 'Send an announcement', 'ideo room', 'Archive class', 'Delete class']) if (!all.includes(t)) throw Error(`The class’s ⋯ has no ${t}: ${all}`);
    await p.keyboard.press('Escape');
    // An old link to the Portfolio tab lands on Learners, and the learner opened there shows their portfolio.
    await p.goto(`${BASE}/class/${classId}?tab=portfolio`);
    await p.locator('.learners').first().waitFor();
    await axe(p, 'Class page, Learners', A11Y_FOUND);
    return s;
  },
  '+ Add on the class page: each lesson type, self-practice and a topic, with the keyboard': async (b) => {
    const s = await session(b); const p = s.p;
    const { classId } = s.demo;
    const found = (title) => p.evaluate(({ c, title }) => { const e = Object.entries(JSON.parse(localStorage.getItem('mockfs'))).find(([k, v]) => new RegExp(`^classes/${c}/(items|topics)/[^/]+$`).test(k) && (v.title ?? v.name) === title); return e ? { id: e[0].split('/').pop(), ...e[1] } : null; }, { c: classId, title });
    const add = async (label) => {
      await p.goto(`${BASE}/class/${classId}`);
      await p.getByRole('button', { name: 'Add', exact: true }).focus(); await p.keyboard.press('Enter');
      const all = (await p.getByRole('menuitem').allInnerTexts()).map((t) => t.split('\n')[0].trim()).join('|');
      if (all !== 'Online lesson|Face-to-face, with devices|Face-to-face, with printouts|Self-practice|Topic|From the Resource Hub') throw Error('+ Add offers ' + all);
      await p.getByRole('menuitem', { name: label, exact: true }).focus(); await p.keyboard.press('Enter');
      return p.getByRole('dialog', { name: label === 'Topic' ? 'New topic' : label, exact: true });
    };
    let box = await add('Topic');
    await box.getByLabel('Name', { exact: true }).fill('Added topic'); await p.keyboard.press('Enter');
    await p.locator('.topic-name', { hasText: 'Added topic' }).waitFor();
    const topic = await found('Added topic');
    for (const [label, mode, kind] of [['Online lesson', 'online', 'online'], ['Face-to-face, with devices', 'devices', 'devices'], ['Face-to-face, with printouts', 'printouts', 'printouts'], ['Self-practice', undefined, 'self']]) {
      box = await add(label);
      // The name is ready to type and the topic is chosen already: Enter adds it, and it opens.
      await p.waitForFunction(() => document.activeElement?.matches('.add-to-class input'));
      if (label === 'Online lesson') await axe(p, 'Add a lesson to a class', A11Y_FOUND);
      const title = 'New: ' + label;
      // The day and the time are two boxes.
      if (kind === 'devices' || kind === 'self') { const when = kind === 'self' ? /^Due.*: / : /^Date.*: /; await box.getByLabel(new RegExp(when.source + 'day$')).fill('2031-05-06'); await box.getByLabel(new RegExp(when.source + 'time$')).fill('18:30'); }
      await box.getByLabel('Name', { exact: true }).fill(title); await p.keyboard.press('Enter');
      await p.waitForURL(/\/lesson\//);
      const it = await found(title);
      if (it.mode !== mode || it.type !== (kind === 'self' ? 'practice' : 'lesson') || it.topicId !== topic.id) throw Error(`${label} was stored as ${JSON.stringify(it)}`);
      if (kind === 'devices' && !it.schedule?.at) throw Error('The lesson’s date was not kept.');
      if (kind === 'self' && !it.due) throw Error('The due date was not kept.');
      await p.goto(`${BASE}/class/${classId}`);
      await p.locator(`#item-${it.id} .kind-tile[data-kind="${kind}"]`).waitFor();
    }
    return s;
  },
  'A lesson with printouts has nothing live, and learners get it on paper': async (b) => {
    const s = await session(b); const p = s.p;
    const { classId, itemId } = s.demo;
    await p.evaluate(({ classId, itemId }) => {
      const fs = JSON.parse(localStorage.getItem('mockfs')), root = `classes/${classId}/items/`;
      for (const k of Object.keys(fs)) if (k.startsWith(root) && k.split('/').length === 4 && k !== root + itemId) fs[k] = { ...fs[k], schedule: null };
      fs[root + itemId] = { ...fs[root + itemId], title: 'Pages for class', type: 'lesson', mode: 'printouts', hidden: false, locked: false, schedule: { at: Date.now() + 86400000 } };
      localStorage.setItem('mockfs', JSON.stringify(fs));
    }, { classId, itemId });
    await p.goto(`${BASE}/class/${classId}`);
    const next = p.getByRole('region', { name: 'Next lesson' });
    await next.getByRole('button', { name: 'Print', exact: true }).waitFor();
    if (await next.getByText('Teach live').count()) throw Error('A lesson with printouts should not be taught live.');
    await p.getByRole('button', { name: 'More for Pages for class', exact: true }).click();
    const all = (await p.getByRole('menuitem').allInnerTexts()).map((t) => t.split('\n')[0].trim());
    if (!all.includes('Print…') || all.some((t) => /Results|recap|PDF to send|live/i.test(t))) throw Error('A lesson with printouts offers ' + all.join(', '));
    await p.keyboard.press('Escape');
    // In the lesson: Print is the main action, nothing starts teaching (a teaching link neither), and there
    // are no recap, results, checking choices or view as a learner. Its type is in the File menu.
    await p.goto(`${BASE}/class/${classId}/lesson/${itemId}?teach=1`);
    const bar = p.getByRole('menubar', { name: 'Lesson menus' });
    await bar.waitFor({ timeout: 30000 });
    await p.locator('.topbar-right').getByRole('button', { name: 'Print', exact: true }).waitFor();
    if (await p.getByRole('button', { name: /^(Teach live|As a learner)$/ }).count()) throw Error('A lesson with printouts should not offer Teach live or As a learner.');
    await p.waitForTimeout(800);
    if (await p.evaluate((c) => JSON.parse(localStorage.getItem('mockfs'))[`classes/${c}/live/state`]?.teaching === true, classId)) throw Error('A teaching link should not start a lesson with printouts.');
    for (const [menu, not] of [['Teach', /Teach live|After checking|video room/i], ['File', /recap/i], ['Tools', /How learners are doing/]]) {
      await bar.getByRole('menuitem', { name: menu, exact: true }).click();
      const rows = (await p.getByRole('menu', { name: menu, exact: true }).locator('[role="menuitem"]').allInnerTexts()).join('|');
      if (not.test(rows)) throw Error(`In a lesson with printouts, ${menu} offers ${rows}`);
      if (menu === 'File') {
        await p.getByRole('menu', { name: 'File', exact: true }).getByRole('menuitem', { name: 'Lesson type', exact: true }).click();
        const types = (await p.getByRole('menu', { name: 'Lesson type', exact: true }).locator('[role^="menuitem"]').allInnerTexts()).map((t) => t.trim()).join('|');
        if (types !== 'Online lesson|Face-to-face, with devices|Face-to-face, with printouts|Self-practice') throw Error('Lesson type offers ' + types);
        await p.keyboard.press('Escape');
      }
      await p.keyboard.press('Escape');
    }
    await axe(p, 'A lesson with printouts, for the teacher', A11Y_FOUND);
    // The learner sees its name and date, and no tasks to open.
    await p.goto(`${BASE}/dev.html?as=Mia`);
    await p.waitForFunction(() => !!window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')));
    await p.goto(`${BASE}/`);
    await p.getByText('On paper in class', { exact: false }).first().waitFor({ timeout: 30000 });
    if (await p.locator(`a[href*="/learn/${itemId}"]`).count()) throw Error('A lesson with printouts should not open for learners.');
    await axe(p, 'Learner home with a lesson on paper', A11Y_FOUND);
    await p.goto(`${BASE}/learn/${itemId}`);
    await p.locator('.paper-lesson-card').waitFor({ timeout: 30000 });
    if (await p.locator('.task-title').count()) throw Error('The tasks of a lesson with printouts should not show.');
    await axe(p, 'A lesson on paper, for a learner', A11Y_FOUND);
    return s;
  },
  'Homework and exams made before: homework is self-practice with its date, and an exam keeps its hand-in and its locked answers': async (b) => {
    const s = await session(b); const p = s.p;
    const { classId, itemId } = s.demo;
    await p.evaluate(({ classId, itemId }) => {
      const fs = JSON.parse(localStorage.getItem('mockfs')), root = `classes/${classId}/items/`, base = fs[root + itemId];
      const gap = { kind: 'task', title: 'Finish the sentence', instructions: 'Write one word.', order: 0, hidden: false, locked: false, content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Yesterday I ' }, { type: 'gap', attrs: { id: 'g' } }, { type: 'text', text: ' home.' }] }] } };
      const make = (id, x) => { fs[root + id] = { ...base, hidden: false, locked: false, schedule: null, due: null, taskCount: 1, mode: undefined, ...x }; fs[`${root}${id}/tasks/${id}-t`] = gap; fs[`${root}${id}/tasks/${id}-t/private/key`] = { g: { kind: 'gap', answers: ['went'] } }; };
      make('old-homework', { title: 'Older homework', type: 'homework', due: Date.now() + 2 * 86400000 });
      make('old-exam', { title: 'Older exam', type: 'exam', exam: { minutes: null }, examReleased: false });
      localStorage.setItem('mockfs', JSON.stringify(fs));
    }, { classId, itemId });
    // The teacher: homework shows as self-practice with its due date; the exam still says Exam, and its
    // copy is self-practice.
    await p.goto(`${BASE}/class/${classId}`);
    await p.locator('#item-old-homework .kind-tile[data-kind="self"]').waitFor();
    if (!/^By /.test((await p.locator('#item-old-homework .cw-date').innerText()).trim())) throw Error('Older homework should keep its due date in the list.');
    await p.locator('#item-old-exam .kind-tile[data-kind="exam"]').waitFor();
    await p.getByRole('button', { name: 'More for Older exam', exact: true }).click();
    await p.getByRole('menuitem', { name: 'Copy…', exact: true }).click(); await p.getByRole('menuitem', { name: 'In this class', exact: true }).click();
    await p.locator('.cw-row:has-text("Older exam (copy)") .kind-tile[data-kind="self"]').waitFor({ timeout: 30000 });
    if (/\bhomework\b/i.test((await p.locator('.lessons').innerText()).replace('Older homework', ''))) throw Error('The class page still says homework.');
    // The learner: the homework opens and checks; the exam is handed in and its answers stay locked.
    await p.goto(`${BASE}/dev.html?as=Mia`);
    await p.waitForFunction(() => !!window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')));
    await p.goto(`${BASE}/learn/old-homework`);
    await p.getByRole('textbox', { name: 'Question 1', exact: true }).fill('went', { timeout: 30000 });
    await p.getByRole('button', { name: /^Check/ }).first().click();
    await p.waitForFunction((c) => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).some(([k, v]) => k.startsWith(`classes/${c}/answers/old-homework-t_`) && v.checked && v.score === 1), classId);
    await p.goto(`${BASE}/learn/old-exam`);
    await p.getByRole('button', { name: 'Start the exam' }).click({ timeout: 30000 });
    await p.getByRole('textbox', { name: 'Question 1', exact: true }).fill('go');
    await p.waitForFunction((c) => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).some(([k, v]) => k.startsWith(`classes/${c}/answers/`) && v.itemId === 'old-exam' && Object.values(v.responses ?? {}).includes('go')), classId);
    await p.getByRole('button', { name: 'Hand in the exam' }).click();
    await p.getByRole('button', { name: 'Hand in', exact: true }).last().click();
    await p.waitForFunction((c) => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).some(([k, v]) => k.startsWith(`classes/${c}/examRuns/i_old-exam_`) && v.submittedMs), classId);
    await p.goto(`${BASE}/learn/old-exam`);
    await p.waitForTimeout(1500);
    if (/\bwent\b/.test(await p.locator('body').innerText())) throw Error('An exam’s answers must stay locked until the teacher releases them.');
    const run = await p.evaluate((c) => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).find(([k]) => k.startsWith(`classes/${c}/answers/old-exam-t_`))?.[1], classId);
    if (run?.checked) throw Error('An unreleased exam should not be checked for the learner.');
    // Once the teacher shares the results, the learner opens the exam and sees what they wrote, with no reload.
    await p.evaluate((c) => { const fs = JSON.parse(localStorage.getItem('mockfs')); fs[`classes/${c}/items/old-exam`].examReleased = true; localStorage.setItem('mockfs', JSON.stringify(fs)); }, classId);
    await p.goto(`${BASE}/learn/old-exam`);
    const wrote = p.locator('.gap-result[data-qid="g"] .ans');
    await wrote.waitFor({ timeout: 30000 });
    if ((await wrote.innerText()).trim() !== 'go') throw Error('A learner’s exam answers should show as soon as the results are shared.');
    return s;
  },
  'Due dates: the whole last minute is on time, and moving the date later takes “late” off everywhere': async (b) => {
    const s = await session(b); const p = s.p;
    const { classId, itemId } = s.demo;
    // Checked by the server's own code, with the page's clock in the last minute and just after it.
    const due = await p.evaluate(async ({ classId, itemId }) => {
      const fs = JSON.parse(localStorage.getItem('mockfs')), root = `classes/${classId}/items/`, due = new Date().setHours(12, 0, 0, 0);
      const gap = { kind: 'task', title: 'Finish the sentence', instructions: 'Write one word.', order: 0, hidden: false, locked: false, content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Yesterday I ' }, { type: 'gap', attrs: { id: 'g' } }, { type: 'text', text: ' home.' }] }] } };
      fs[root + 'due-work'] = { ...fs[root + itemId], title: 'Due work', type: 'practice', hidden: false, locked: false, schedule: null, due, taskCount: 1, mode: undefined };
      fs[`${root}due-work/tasks/due-t`] = gap; fs[`${root}due-work/tasks/due-t/private/key`] = { g: { kind: 'gap', answers: ['went'] } };
      localStorage.setItem('mockfs', JSON.stringify(fs)); return due;
    }, { classId, itemId });
    const clock = (t) => { const c = Date.now() - t; return `(() => { const R = Date, off = ${-c}; window.Date = class extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + off); } static now() { return R.now() + off; } }; })()`; };
    const learner = async (name, at) => {
      const l = await s.ctx.newPage(); await l.addInitScript(clock(at));
      await l.goto(`${BASE}/dev.html?as=${name}`); await l.waitForFunction(() => !!window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')));
      await l.goto(`${BASE}/learn/due-work`); await l.getByRole('textbox', { name: 'Question 1', exact: true }).fill('went', { timeout: 30000 });
      await l.getByRole('button', { name: /^Check/ }).first().click();
      const uid = await l.evaluate(() => sessionStorage.getItem('mockuid'));
      await l.waitForFunction(([c, u]) => JSON.parse(localStorage.getItem('mockfs'))[`classes/${c}/answers/due-t_${u}`]?.checked, [classId, uid]);
      return { l, answer: () => l.evaluate(([c, u]) => JSON.parse(localStorage.getItem('mockfs'))[`classes/${c}/answers/due-t_${u}`], [classId, uid]) };
    };
    const mia = await learner('Mia', due + 20_000), leo = await learner('Leo', due + 5 * 60_000);
    if ((await mia.answer()).late !== false) throw Error('Work checked in the last minute should be on time.');
    const was = await leo.answer(); if (was.late !== true) throw Error('Work checked five minutes later should be late.');
    await p.goto(`${BASE}/class/${classId}`);
    await p.getByRole('button', { name: 'More for Due work', exact: true }).click({ timeout: 30000 }); await p.getByRole('menuitem', { name: 'Results', exact: true }).click();
    const late = async (n) => { await p.getByText(new RegExp(`· ${n} late`)).first().waitFor({ timeout: 30000 }); };
    await late(1);
    await leo.l.goto(`${BASE}/`); await leo.l.getByText(/ · late/).first().waitFor({ timeout: 30000 });
    // The teacher moves it later: the report and the learner's Home say so by themselves.
    await p.evaluate(async ([c, due]) => { const { updateItem } = await import('/src/lib/classes.ts'); await updateItem(c, 'due-work', { due }); }, [classId, due + 3600_000]);
    await late(0); await leo.l.waitForFunction(() => document.body.innerText.includes('Due work') && !/ · late/.test(document.body.innerText));
    const now = await leo.answer(); if (now.submittedAt !== was.submittedAt || now.score !== was.score) throw Error('Moving a due date changed when work came in, or its score.');
    return s;
  },
  'Recording and Video editors: one top bar in board order, every control 36 px, one filled button, menus with the one chevron (SOW-002, 1.20)': async (b) => {
    const s = await session(b); const p = s.p;
    await p.setViewportSize({ width: 1440, height: 900 });
    const demo = await p.evaluate(async () => (await import('/test/public-shots-seed.ts')).seedPublicShots());
    // Zones in order: where you are, the tools, a hairline, then your things; nothing runs off the bar.
    const zones = () => p.evaluate(() => {
      const bar = document.querySelector('.sx-bar'), x = (sel) => bar.querySelector(sel)?.getBoundingClientRect();
      const tools = [...bar.querySelectorAll('.sx-tools > .sx-tool')].map((t) => ({ name: t.getAttribute('aria-label'), h: Math.round(t.getBoundingClientRect().height), primary: t.classList.contains('primary'), menu: t.getAttribute('aria-haspopup') === 'menu' }));
      return { mark: x('.ed-mark .suite-icon')?.left, name: x('.sx-name')?.left, tools: x('.sx-tools')?.left, dv: x('.sx-dv')?.left, yours: x('.sx-yours')?.left, right: x('.sx-yours')?.right, w: innerWidth, app: bar.querySelector('.ed-line')?.textContent, icon: x('.ed-mark .app-logo')?.width, list: tools, yoursN: bar.querySelectorAll('.sx-yours > *').length };
    });
    const check = (z, what) => {
      if (![z.mark, z.name, z.tools, z.dv, z.yours].every((v, i, a) => typeof v === 'number' && (!i || v > a[i - 1]))) throw Error(`${what}: the bar is not in board order: ${JSON.stringify(z)}`);
      if (z.right > z.w) throw Error(`${what}: your things run off the bar`);
      if (z.list.some((t) => t.h !== 36)) throw Error(`${what}: every tool should be 36 px high: ${JSON.stringify(z.list)}`);
      if (z.list.filter((t) => t.primary).length !== 1) throw Error(`${what}: one main action is filled`);
    };
    await p.goto(`${BASE}/media/video/new`);
    await p.locator('.sx-tools').waitFor();
    const video = await zones();
    check(video, 'Video editor');
    if (video.app !== 'My Files' || video.icon !== 28 || video.list.map((t) => t.name).join('|') !== 'Save|Finish' || !video.list[1].primary) throw Error('Video editor tools: ' + JSON.stringify(video));
    // Where you are: the kind and the save state sit beside the video's name, and its menus right under it, as in every file.
    const under = await p.evaluate(() => { const n = document.querySelector('.sx-bar .sx-name').getBoundingClientRect(), l = document.querySelector('.sx-bar .ed-line').getBoundingClientRect(), m = document.querySelector('.sx-bar .document-menu-trigger').getBoundingClientRect(); return { beside: Math.round(l.left - n.right), gap: Math.round(m.top - n.bottom), left: Math.round(m.left - n.left) }; });
    if (under.beside < 0 || under.beside > 12 || under.gap < -3 || under.gap > 0 || Math.abs(under.left) > 8) throw Error("The video's save state and menus are not beside and under its name: " + JSON.stringify(under));
    if ((await p.locator('.sx-menus [role=menuitem]').allInnerTexts()).map((t) => t.trim()).join('|') !== 'File|Edit|Add|Help') throw Error('The video’s menus: ' + (await p.locator('.sx-menus').innerText()));
    await p.keyboard.press('?');
    await p.getByRole('dialog', { name: 'Shortcuts', exact: true }).waitFor();
    await p.keyboard.press('Escape');
    await axe(p, 'Video editor top bar', A11Y_FOUND);
    await p.goto(`${BASE}/media/recording/x?class=${demo.classId}&media=${demo.mediaId}`);
    await p.locator('.sx-tools').waitFor({ timeout: 30000 });
    const sound = await zones();
    check(sound, 'Recording editor');
    if (/Saved/.test(sound.app) || sound.icon !== 28 || sound.list.map((t) => t.name).join('|') !== 'Save') throw Error('Recording editor tools: ' + JSON.stringify(sound));
    // The rest is in its menus, in the same place as a document’s, and nothing in them is lost.
    const inMenu = async (menu, names) => { await p.locator('.sx-menus').getByRole('menuitem', { name: menu, exact: true }).click(); for (const name of names) await p.getByRole('menuitem', { name }).first().waitFor(); await p.keyboard.press('Escape'); };
    await inMenu('File', ['Save as a new recording…', 'Download', 'Discard changes']);
    await inMenu('Add', ['Speech…', 'Song…', 'Recording on a new track', 'Recording with others…', 'Marker']);
    await axe(p, 'Recording editor top bar', A11Y_FOUND);
    // Narrower windows and tablets: labels give way to icons, and every control stays on the bar, in order.
    const fits = async (what) => {
      for (const width of [1100, 820, 700]) {
        await p.setViewportSize({ width, height: 900 });
        await p.waitForTimeout(150);
        const z = await zones();
        check(z, `${what} at ${width} px`);
        const bad = await p.evaluate(() => {
          const all = [...document.querySelectorAll('.sx-bar .ed-mark .suite-icon, .sx-bar .sx-name, .sx-bar .sx-tools > *, .sx-bar .sx-yours > *')].filter((e) => e.getBoundingClientRect().width > 0);
          const box = all.map((e) => { const r = e.getBoundingClientRect(); return { what: e.getAttribute('aria-label') || e.className, left: Math.round(r.left), right: Math.round(r.right) }; });
          return box.filter((r, i) => r.left < 0 || r.right > innerWidth || (i && r.left < box[i - 1].right - 1));
        });
        if (bad.length) throw Error(`${what} at ${width} px: controls run off the bar or sit on each other: ${JSON.stringify(bad)}`);
      }
      // A phone says the editor needs a bigger screen. Opened anyway, the bar wraps and nothing is out of reach.
      await p.setViewportSize({ width: 390, height: 844 });
      // One app now: opening a recording anyway opens videos too, until the tab closes.
      const anyway = p.getByRole('button', { name: 'Open it anyway', exact: true });
      await anyway.or(p.locator('.sx-tools')).first().waitFor({ timeout: 30000 });
      if (await anyway.count()) await anyway.click();
      else if (what === 'Recording editor') throw Error('A phone should be told the editor needs a bigger screen');
      await p.locator('.sx-tools').waitFor({ timeout: 30000 });
      const off = await p.evaluate(() => [...document.querySelectorAll('.sx-bar .ed-mark .suite-icon, .sx-bar .sx-name, .sx-bar .sx-tools > *, .sx-bar .sx-yours > *')].filter((e) => e.getBoundingClientRect().width > 0).map((e) => { const r = e.getBoundingClientRect(); return { what: e.getAttribute('aria-label') || e.className, left: Math.round(r.left), right: Math.round(r.right), covered: !e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) }; }).filter((r) => r.left < 0 || r.right > innerWidth || r.covered));
      if (off.length) throw Error(`${what} on a phone: controls are out of reach: ${JSON.stringify(off)}`);
      await p.setViewportSize({ width: 1440, height: 900 });
    };
    await fits('Recording editor');
    await p.goto(`${BASE}/media/video/new`);
    await p.locator('.sx-tools').waitFor();
    await fits('Video editor');
    return s;
  },
  'Teach live: the top bar holds Follow me and End the lesson, the class’s tools have a tab in the right-hand pane, and the keys still work (SOW-002, 1.20)': async (b) => {
    const s = await session(b); const p = s.p;
    await p.setViewportSize({ width: 1440, height: 900 });
    await p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);
    await p.locator('.mode-btn').click();
    await p.getByRole('menuitemradio', { name: /Teaching/ }).click();
    const bar = p.locator('.suite-topbar');
    await bar.getByRole('group', { name: 'Teaching tools' }).waitFor();
    // One bar: nothing of the old second row is left under it.
    if (await p.locator('.teach-bar, .session-strip').count()) throw Error('Teaching still has a second row of tools');
    for (const name of ['Follow me', 'End the lesson']) {
      const c = bar.getByRole('button', { name, exact: true });
      if (!await c.count()) throw Error(`${name} is not in the top bar while teaching`);
      const h = await c.evaluate((e) => Math.round(e.getBoundingClientRect().height));
      if (h !== 36) throw Error(`${name} is ${h} px high in the top bar, not 36`);
    }
    await bar.locator('.live-chip', { hasText: 'Live' }).getByText(/^\d+ of \d+ here$/).waitFor();
    await bar.getByRole('button', { name: 'End the lesson' }).waitFor();
    // Nothing else is in the bar: the tools are in the pane, one place for each.
    for (const name of ['Class tools', 'Timer (T)', 'Notebook', 'Poll']) if (await bar.getByRole('button', { name, exact: true }).count()) throw Error(`${name} is in the top bar as well as the pane`);
    if (await bar.locator('.mode-btn').count()) throw Error('The mode menu is still in the bar while teaching');
    // Zones: where you are, then Follow me, then your things.
    const order = await p.evaluate(() => { const x = (sel) => document.querySelector('.suite-topbar ' + sel)?.getBoundingClientRect().left ?? -1; return [x('.suite-mark'), x('.live-chip'), x('.tb-sync'), x('.msgs-btn'), x('.help-menu'), x('.end-lesson')]; });
    if (order.some((v) => v < 0) || order.some((v, i) => i && v <= order[i - 1])) throw Error('The teaching bar is not in board order: ' + order.join(', '));
    const overflow = await p.evaluate(() => [...document.querySelector('.suite-topbar').querySelectorAll('*')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.right > innerWidth + 1; }).map((e) => e.className).slice(0, 3));
    if (overflow.length) throw Error('The teaching bar runs off the screen: ' + overflow.join(', '));
    // On a laptop the tools' labels give way to icons before the lesson's name is cut short.
    for (const width of [1366, 1280, 1200]) {
      await p.setViewportSize({ width, height: 900 });
      await p.waitForTimeout(150);
      const cut = await p.evaluate(() => { const c = document.querySelector('.suite-topbar .suite-title'); return c.scrollWidth - c.clientWidth; });
      if (cut > 1) throw Error(`At ${width} px the teaching bar cuts ${cut} px off where you are (the class and lesson name)`);
      const off = await p.evaluate(() => [...document.querySelector('.suite-topbar').querySelectorAll('*')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.right > innerWidth + 1; }).map((e) => e.className).slice(0, 3));
      if (off.length) throw Error(`At ${width} px the teaching bar runs off the screen: ` + off.join(', '));
      for (const name of ['Follow me', 'End the lesson']) if (!await bar.getByRole('button', { name, exact: true }).isVisible()) throw Error(`${name} is not in the teaching bar at ${width} px`);
    }
    // On a phone the tools are icons and nothing, the place name included, hangs off the screen.
    await p.setViewportSize({ width: 390, height: 844 });
    await p.waitForTimeout(150);
    const offPhone = await p.evaluate(() => [...document.querySelector('.suite-topbar').querySelectorAll('*')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.height && getComputedStyle(e).visibility !== 'hidden' && r.right > innerWidth + 1; }).map((e) => e.getAttribute('aria-label') || e.className).slice(0, 3));
    if (offPhone.length) throw Error('On a phone the teaching bar runs off the screen: ' + offPhone.join(', '));
    for (const name of ['Follow me', 'Class tools']) if (!await bar.getByRole('button', { name, exact: true }).isVisible()) throw Error(`${name} is not in the teaching bar on a phone`);
    await bar.getByRole('button', { name: 'Class tools', exact: true }).click();
    const phoneTools = p.locator('.ct-pop');
    for (const name of ['Timer (T)', 'Pick a learner', 'Poll']) await phoneTools.getByRole('button', { name, exact: true }).waitFor();
    if (await phoneTools.evaluate((m) => { const r = m.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth || r.bottom > innerHeight; })) throw Error('The class’s tools run off a phone’s screen');
    await p.keyboard.press('Escape');
    await phoneTools.waitFor({ state: 'detached' });
    await p.setViewportSize({ width: 1440, height: 900 });
    if (await bar.locator('.lesson-support-tools').count()) throw Error('AI tools should leave the bar while teaching');
    // The pane's tabs: one part at a time, moved between with the mouse or the arrow keys.
    const pane = p.locator('.live-panel'), tab = (name) => pane.getByRole('tab', { name, exact: true });
    for (const name of ['People', 'Task', 'Tools']) await tab(name).waitFor();
    await tab('People').click();
    await pane.locator('.lp-people').waitFor();
    if (await pane.locator('.class-tools').isVisible()) throw Error('The People tab shows the tools too');
    await tab('People').press('ArrowLeft');
    if (await tab('Tools').getAttribute('aria-selected') !== 'true') throw Error('Arrow keys do not move between the pane’s tabs');
    const tools = pane.getByRole('region', { name: 'Class tools' });
    for (const name of ['Timer (T)', 'Pick a learner', 'Poll', 'Flashcards race', 'Tell your class', 'Show the class code large, with its QR code', 'Full screen (F)', 'Notebook']) await tools.getByRole('button', { name, exact: true }).waitFor();
    for (const name of [/^Edit the lesson/, /^As a learner/, /^Groups/, /^Keyboard shortcuts/, /^Lesson recap/]) await tools.getByRole('button', { name }).waitFor();
    if (await tools.getByRole('button', { name: /Companion/ }).count()) throw Error('Teacher’s Companion is still among the tools');
    if (await pane.locator('.lp-people').isVisible()) throw Error('The Tools tab shows the people too');
    await pane.getByRole('button', { name: 'Open in a separate window' }).waitFor();
    // Every tile's name is whole, and nothing hangs over the pane's edge.
    const cutTiles = await tools.evaluate((el) => { const box = el.closest('.live-panel').getBoundingClientRect(); return [...el.querySelectorAll('button, .ct-label')].filter((x) => { const r = x.getBoundingClientRect(); return r.right > box.right + 1 || r.left < box.left - 1 || (x.matches('.ct-label') && x.scrollWidth > x.clientWidth + 1); }).map((x) => x.textContent); });
    if (cutTiles.length) throw Error('Class tools are cut off: ' + cutTiles.join(', '));
    await axe(p, 'Teaching top bar', A11Y_FOUND);
    // The recap says who had no attendance recorded and what sharing does, with no box to tick that changes nothing.
    await tools.getByRole('button', { name: /^Lesson recap/ }).click();
    const recap = p.getByRole('dialog', { name: 'Lesson recap' });
    await recap.getByText('We don’t know who was in class, because nobody joined this lesson live.', { exact: true }).waitFor();
    if (await recap.getByRole('checkbox').count()) throw Error('Lesson recap: a tick box that nothing reads');
    await recap.getByRole('button', { name: 'Close', exact: true }).last().click(); await recap.waitFor({ state: 'detached' });
    // The keys still work: S syncs the class, T opens the timer.
    const liveKey = `classes/${s.demo.classId}/live/state`;
    await p.locator('.frame-head').first().click({ position: { x: 4, y: 4 } });
    await p.keyboard.press('s');
    await p.waitForFunction((k) => JSON.parse(localStorage.getItem('mockfs'))[k]?.sync === true, liveKey, { timeout: 5000 }).catch(() => { throw Error('S does not sync the class from the top bar'); });
    await bar.getByRole('button', { name: 'Follow me', exact: true, pressed: true }).waitFor();
    await p.keyboard.press('t');
    await tools.locator('.timer-menu').waitFor({ timeout: 4000 }).catch(() => { throw Error('T does not open the timer in the pane'); });
    const wideTimer = await tools.locator('.timer-menu').evaluate((m) => { const b = m.getBoundingClientRect(); return [...m.querySelectorAll('button, input')].some((x) => { const r = x.getBoundingClientRect(); return r.left < b.left || r.right > b.right; }); });
    if (wideTimer) throw Error('The timer’s buttons spill out of its box');
    await tools.getByRole('button', { name: /^Start \d+ min/ }).click();
    // The time left stands on the Tools tab, so it is seen from the others.
    await tab('Task').click();
    await pane.locator('.rm-tabs .timer-left', { hasText: /^\d+:\d\d$/ }).waitFor({ timeout: 5000 }).catch(() => { throw Error('The time left is not on the Tools tab'); });
    await tab('Tools').click();
    // Back to editing: the class's tools leave, the lesson's menus (AI tools in Tools) come back under its title.
    await tools.getByRole('button', { name: /^Edit the lesson/ }).click();
    await bar.getByRole('menubar', { name: 'Lesson menus' }).waitFor();
    if (await bar.getByRole('group', { name: 'Teaching tools' }).count()) throw Error('The teaching tools stay in the bar while editing');
    // A phone keeps one bar too, with icons.
    await p.setViewportSize({ width: 390, height: 844 });
    await p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);
    await p.locator('.mode-btn').click();
    await p.getByRole('menuitemradio', { name: /Teaching/ }).click();
    await bar.getByRole('group', { name: 'Teaching tools' }).waitFor();
    if (await p.locator('.teach-bar, .session-strip').count()) throw Error('A phone still has a second row while teaching');
    const phoneOff = await p.evaluate(() => { const a = document.querySelector('.suite-topbar .avatar')?.getBoundingClientRect(); return a ? Math.round(a.right - innerWidth) : 99; });
    if (phoneOff > 0) throw Error(`Your menu is cut off on a phone while teaching (${phoneOff} px)`);
    return s;
  },
  'Teach live: full screen keeps Follow me and the class’s tools over the task, and they go back to their places after (SOW-002, 1.20)': async (b) => {
    const s = await session(b); const p = s.p;
    await p.setViewportSize({ width: 1440, height: 900 });
    await p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);
    await p.locator('.mode-btn').click();
    await p.getByRole('menuitemradio', { name: /Teaching/ }).click();
    await p.locator('.suite-topbar').getByRole('group', { name: 'Teaching tools' }).waitFor();
    // With both side panes hidden, the buttons that bring them back show whole at the edges.
    for (const what of ['the task list', 'the live answers']) await p.getByRole('button', { name: 'Hide ' + what, exact: true }).click();
    await p.waitForTimeout(500);
    const whole = await p.locator('.panel-toggle').evaluateAll(els => els.map(el => { const r = el.getBoundingClientRect(); return [r.left + 2, r.right - 2].every(x => el.contains(document.elementFromPoint(x, r.top + r.height / 2))); }));
    if (whole.length !== 2 || whole.includes(false)) throw Error('While teaching, a button that shows a side pane is partly cut off: ' + JSON.stringify(whole));
    for (const what of ['the task list', 'the live answers']) await p.getByRole('button', { name: 'Show ' + what, exact: true }).click();
    await p.locator('.frame-head').first().click({ position: { x: 4, y: 4 } });
    await p.keyboard.press('f');
    await p.locator('.lesson-layout.fullscreen').waitFor({ timeout: 5000 }).catch(() => { throw Error('F does not open full screen while teaching'); });
    // The top bar steps aside in full screen. The class’s tools must not go with it.
    const tools = p.getByRole('group', { name: 'Teaching tools' });
    await tools.waitFor({ timeout: 4000 }).catch(() => { throw Error('Full screen hides Follow me and the class’s tools'); });
    if (await tools.count() !== 1) throw Error('The teaching tools are on the page twice in full screen');
    for (const name of ['Follow me', 'Class tools']) {
      const c = tools.getByRole('button', { name, exact: true });
      if (!await c.isVisible().catch(() => false)) throw Error(`${name} cannot be seen in full screen`);
      const h = await c.evaluate((e) => Math.round(e.getBoundingClientRect().height));
      if (h !== 36) throw Error(`${name} is ${h} px high in full screen, not 36`);
    }
    if (!await p.getByText(/^\d+ of \d+ here$/).isVisible()) throw Error('Full screen no longer says how many learners are in the lesson');
    const liveKey = `classes/${s.demo.classId}/live/state`;
    await tools.getByRole('button', { name: 'Follow me', exact: true }).click();
    await p.waitForFunction((k) => JSON.parse(localStorage.getItem('mockfs'))[k]?.sync === true, liveKey, { timeout: 5000 }).catch(() => { throw Error('Follow me does nothing in full screen'); });
    await p.locator('.frame-head').first().click({ position: { x: 4, y: 4 } });
    await p.keyboard.press('t');
    await tools.locator('.timer-menu').waitFor({ timeout: 4000 }).catch(() => { throw Error('T does not open the timer in full screen'); });
    // Esc leaves full screen, so the menus are closed with their own buttons here.
    await tools.getByRole('button', { name: 'Timer (T)', exact: true }).click();
    await tools.locator('.timer-menu').waitFor({ state: 'detached' });
    // T opened the tools for the timer alone, so they close with it. The button opens them all.
    await p.locator('.ct-pop').waitFor({ state: 'detached' });
    await tools.getByRole('button', { name: 'Class tools', exact: true }).click();
    for (const name of ['Pick a learner', 'Poll', 'Tell your class']) await tools.getByRole('button', { name, exact: true }).waitFor();
    await tools.getByRole('button', { name: 'Class tools', exact: true }).click();
    await p.locator('.ct-pop').waitFor({ state: 'detached' });
    // The tools offer the way back, and live answers in the teacher’s own window: never on the presented page.
    await tools.getByRole('button', { name: 'Class tools', exact: true }).click();
    const show = p.locator('.ct-pop');
    await show.getByRole('button', { name: /^More/ }).click();
    await show.getByRole('button', { name: /^Live answers in their own window/ }).waitFor();
    const menuOff = await show.evaluate((m) => { const r = m.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth || r.bottom > innerHeight; });
    if (menuOff) throw Error('The class’s tools run off the screen in full screen');
    await axe(p, 'Teaching in full screen', A11Y_FOUND);
    await show.getByRole('button', { name: /^Leave full screen/ }).click();
    await p.locator('.lesson-layout.fullscreen').waitFor({ state: 'detached', timeout: 5000 }).catch(() => { throw Error('Leave full screen does not leave it'); });
    await p.locator('.suite-topbar').getByRole('group', { name: 'Teaching tools' }).waitFor({ timeout: 4000 }).catch(() => { throw Error('The teaching tools do not go back to the top bar after full screen'); });
    if (await p.locator('.teach-bar, .session-strip').count()) throw Error('A second row of tools stays after leaving full screen');
    return s;
  },
  'Games retired: an old Game element shows its questions as an ordinary list, and lessons offer no Games': async (b) => {
    const s = await session(b);
    await s.p.evaluate(({ classId, itemId }) => {
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      const pre = `classes/${classId}/items/${itemId}/tasks/`;
      const key = Object.keys(fs).filter((k) => k.startsWith(pre) && k.split('/').length === 6 && fs[k].kind !== 'section').sort((a, b) => fs[a].order - fs[b].order)[0];
      fs[key].content = { type: 'doc', content: [{ type: 'gameBlock', attrs: { id: 'old1', title: 'Old game' }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'An old game question.' }] }] }] };
      localStorage.setItem('mockfs', JSON.stringify(fs));
    }, s.demo);
    await s.p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);
    await see(s.p, '.frame-body .ProseMirror :text("An old game question.")', 'the old game’s question in the task');
    if (await s.p.locator('.game-workspace, .qz-btn').count()) throw new Error('The old game controls should be gone.');
    await s.p.locator('.task-insert').last().locator('summary').click();
    const addWin = s.p.getByRole('dialog', { name: 'Add a task' });
    await addWin.waitFor();
    if (await addWin.getByText('Games', { exact: true }).count()) throw new Error('Adding a task should not offer Games.');
    await s.p.keyboard.press('Escape');
    await axe(s.p, 'A lesson with a retired game', A11Y_FOUND);
    return s;
  },
  'Linguistics elements retired: a saved investigation shows its text, turns into text, and none can be added': async (b) => {
    const s = await session(b);
    await s.p.evaluate(({ classId, itemId }) => {
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      const pre = `classes/${classId}/items/${itemId}/tasks/`;
      const key = Object.keys(fs).filter((k) => k.startsWith(pre) && k.split('/').length === 6 && fs[k].kind !== 'section').sort((a, b) => fs[a].order - fs[b].order)[0];
      fs[key].content = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Before the investigation.' }] }, { type: 'investigation', attrs: { id: 'inv-node', embedId: 'emb-old', family: 'corpus', schemaVersion: 1 } }] };
      localStorage.setItem('mockfs', JSON.stringify(fs));
      const ev = { id: 'ev1', text: 'Well, I see your point.', source: 'Tatoeba contributor example', url: '', location: '', licence: '', origin: 'source', shareAllowed: true, consent: false, date: '', context: '' };
      localStorage.setItem('mocklinguistics', JSON.stringify({ investigations: { 'inv-old': { id: 'inv-old', owner: 'teacher1', type: 'corpus', title: 'Well in talk', fields: {}, evidence: [ev], annotations: [], version: 1, schemaVersion: 1 } }, embeds: { 'emb-old': { id: 'emb-old', owner: 'teacher1', investigationId: 'inv-old', title: 'Well in talk', mode: 'snapshot', prompt: 'What do you notice?', responses: true, data: { schemaVersion: 1, type: 'corpus', title: 'Well in talk', evidence: [ev], annotations: [], fields: {} }, target: { type: 'class', id: classId } } }, responses: {} }));
    }, s.demo);
    await s.p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);
    const card = s.p.getByRole('region', { name: 'Well in talk', exact: true });
    await card.getByText('Well, I see your point.', { exact: true }).waitFor();
    if (await s.p.getByRole('textbox', { name: 'Your observations and reasoning' }).count()) throw new Error('A retired investigation should not take new responses.');
    await axe(s.p, 'A lesson with a retired language investigation', A11Y_FOUND);
    await s.p.getByRole('button', { name: 'Turn into text', exact: true }).click();
    await see(s.p, '.frame-body .ProseMirror :text("“Well, I see your point.” — Tatoeba contributor example")', 'the investigation as ordinary text');
    await see(s.p, '.frame-body .ProseMirror :text("What do you notice?")', 'the prompt as ordinary text');
    if (await card.count()) throw new Error('The investigation card should be gone once it is text.');
    const ed = s.p.locator('.frame-body .ProseMirror').first();
    await ed.click();
    await s.p.keyboard.press('Control+End');
    await s.p.keyboard.press('Enter');
    await s.p.keyboard.type('/corpus');
    await s.p.waitForTimeout(300);
    if (await s.p.getByRole('option', { name: /Corpus Explorer/ }).count()) throw new Error('The slash menu should not offer Corpus Explorer.');
    await s.p.keyboard.press('Escape');
    return s;
  },
  'Mobile messages use the whole visible screen': async (b) => {
    const s = await session(b);
    await s.p.evaluate(() => {
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      fs['chats/mobile-check'] = { members: ['teacher1'], names: { teacher1: 'Arda' }, roles: { teacher1: 'teacher' }, kind: 'dm', createdBy: 'teacher1', at: Date.now(), lastAt: Date.now() };
      fs['chats/mobile-check/msgs/one'] = { by: 'teacher1', name: 'Arda', role: 'teacher', at: Date.now(), text: 'Short conversation', content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Short conversation' }] }] } };
      localStorage.setItem('mockfs', JSON.stringify(fs));
    });
    await s.p.setViewportSize({ width: 390, height: 844 });
    await s.p.goto(BASE + '/messages?c=mobile-check');
    await see(s.p, '.chat-compose', 'the mobile composer');
    const fits = async () => s.p.waitForFunction(() => {
      const chat = document.querySelector('.msg.has-chat')?.getBoundingClientRect();
      const composer = document.querySelector('.chat-compose')?.getBoundingClientRect();
      const vv = window.visualViewport;
      const bottom = (vv?.offsetTop || 0) + (vv?.height || innerHeight);
      return chat && composer && Math.abs(chat.bottom - bottom) <= 2 && Math.abs(composer.bottom - bottom) <= 2;
    });
    await fits();
    await s.p.screenshot({ path: '/tmp/eltsuite-mobile-chat-fixed.png' });
    await s.p.setViewportSize({ width: 390, height: 460 });
    await fits();
    await s.p.evaluate(() => {
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      for (let n = 0; n < 55; n++) fs['chats/mobile-check/msgs/long-' + n] = { by: 'teacher1', name: 'Arda', role: 'teacher', at: Date.now() + n, text: 'Message ' + n + ' in a longer conversation.', content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Message ' + n + ' in a longer conversation.' }] }] } };
      localStorage.setItem('mockfs', JSON.stringify(fs));
    });
    await s.p.reload();
    await see(s.p, '.chat-compose', 'the composer with long history');
    await fits();
    const scrolls = await s.p.locator('.chat-body').evaluate((el) => el.scrollHeight > el.clientHeight);
    if (!scrolls) throw new Error('Long history does not scroll independently.');
    await axe(s.p, 'Mobile messages', A11Y_FOUND);
    return s;
  },

  'Mobile class creation and duplicate learner validation': async (b) => {
    const s = await session(b);
    await s.p.setViewportSize({ width: 390, height: 844 });
    await s.p.goto(BASE + '/class/' + s.demo.classId);
    await s.p.getByRole('button', { name: 'Add', exact: true }).click();
    await s.p.getByRole('menuitem', { name: 'Topic', exact: true }).click();
    const newTopic = s.p.getByRole('dialog', { name: 'New topic' });
    await newTopic.getByRole('textbox', { name: 'Name' }).fill('Mobile audit topic');
    await newTopic.getByRole('button', { name: 'Add topic', exact: true }).click();
    await see(s.p, '.topic-name:has-text("Mobile audit topic")', 'the new mobile topic');
    await s.p.getByRole('button', { name: /^Learners/ }).click();
    await s.p.getByRole('button', { name: 'Add learners', exact: true }).click();
    const field = s.p.getByRole('textbox', { name: /^Type or paste their names/ });
    if (!await field.evaluate(el => el === document.activeElement)) throw new Error('Learner form did not receive focus');
    await field.fill('Audit Name\naudit name');
    await s.p.getByRole('button', { name: 'Add 2 learners', exact: true }).click();
    await see(s.p, '.lr-adding [role=alert]', 'duplicate names explained beside the form');
    if (await s.p.locator('.lr-list li').count() !== 6) throw new Error('Duplicate submission added learners');
    // The live pane has a list of learners of its own. Its styles, once loaded, must leave this one alone.
    await s.p.evaluate(() => import('/src/communicative/ProgressPanel.tsx'));
    const apart = await s.p.locator('ul.lr-list li').first().evaluate(li => li.querySelector('.lr-who').getBoundingClientRect().left - li.querySelector('.lr-face').getBoundingClientRect().right);
    if (apart < 8) throw new Error(`A learner’s picture and name are ${apart} px apart.`);
    await field.fill('Audit Name');
    await s.p.getByRole('button', { name: 'Add 1 learner', exact: true }).click();
    await see(s.p, '.lr-added .lr-pins:has-text("Audit Name")', 'one learner added, with their PIN');
    return s;
  },
  'Training course suggestions keep free typing in the suite menu': async (b) => {
    const s = await session(b);
    await s.p.evaluate(() => {
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      fs['accounts/teacher1'] = { ...(fs['accounts/teacher1'] ?? {}), teacherTrainer: true };
      localStorage.setItem('mockfs', JSON.stringify(fs));
    });
    await s.p.setViewportSize({ width: 390, height: 844 });
    await s.p.goto(`${BASE}/classes`);
    await s.p.getByRole('button', { name: 'Make a class' }).first().click();
    await s.p.getByRole('radio', { name: /Teacher training/ }).click();
    const course = s.p.getByRole('combobox', { name: 'Course' });
    await course.click();
    await see(s.p, '.suggest-list [role="option"]:has-text("Delta Module 2")', 'styled training course suggestions');
    const bounds = await s.p.locator('.suggest-list').boundingBox();
    if (!bounds || bounds.x < 0 || bounds.x + bounds.width > 391) throw Error('Course suggestions overflow the phone screen');
    await s.p.locator('.suggest-list [role="option"]:has-text("Delta Module 2")').click();
    if (await course.inputValue() !== 'Delta Module 2') throw Error('Course suggestion was not selected');
    await course.fill('My own teacher programme');
    if (await course.inputValue() !== 'My own teacher programme') throw Error('Custom course was not kept');
    return s;
  },
  'Three-day calendar across themes and screen sizes': async (b) => {
    const s = await session(b);
    for (const width of [390, 1300]) {
      await s.p.setViewportSize({ width, height: 844 });
      for (const theme of ['light', 'dark']) {
        await s.p.evaluate(t => localStorage.setItem('ll.theme', t), theme);
        await s.p.goto(BASE + '/timetable?day=2026-12-31');
        await s.p.getByRole('radio', { name: '3 days', exact: true }).click();
        await see(s.p, '.ttb-grid[data-cols="3"]', 'three calendar columns');
        if (await s.p.locator('.ttb-head-day').count() !== 3) throw new Error('Wrong number of days');
        await s.p.getByRole('button', { name: 'The 3 days after', exact: true }).click();
        await s.p.getByRole('button', { name: /3 January, open the day/ }).waitFor();
        const overflow = await s.p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
        if (overflow) throw new Error('Calendar overflows at ' + width + ' in ' + theme);
        await s.p.evaluate(() => Promise.all(document.getAnimations().map(a => a.finished.catch(() => {}))));
        await axe(s.p, 'Calendar ' + width + ' ' + theme, A11Y_FOUND);
      }
    }
    await s.p.goto(BASE + '/timetable');
    await see(s.p, '.ttb-grid[data-cols="3"]', 'saved three-day preference');
    return s;
  },


  'AI native reading, lists and subtasks survive the lesson editor': async (b) => {
    const s=await session(b);
    const {nativeTask}=await import('../functions/ai/activities.js');
    const oral={format:'discussion',acceptedAnswers:[],prompt:'Which place would you choose?',options:[],answer:'Any justified choice.',explanation:'Listen for a reason.'};
    const task={stageId:'s',title:'Read and compare',format:'reading',minutes:15,instructions:'Read the message.',input:'Summary',blocks:[{kind:'email',title:'From Alex',text:'Shall we visit the museum on Saturday?',items:[]}],visuals:[],roles:[],versions:[],questions:[],teacherOnlyInput:'',teacherNotes:'Monitor pairs.',support:'',challenge:'',subTasks:[{instructions:'Talk to your partner.',input:'',blocks:[],visuals:[],questions:[oral,{...oral,prompt:'Why?'}]}]};
    const native=nativeTask(task,0);
    await s.p.evaluate(({classId,native})=>{
      const fs=JSON.parse(localStorage.getItem('mockfs'));
      const base='classes/'+classId+'/items/ai-native-shapes';
      fs[base]={type:'lesson',title:'Native shapes',order:99,hidden:true,locked:false,taskCount:1};
      fs[base+'/tasks/read']={kind:'task',title:'Read and compare',instructions:'Read the message.',content:native.content,order:0,hidden:false,locked:false};
      fs[base+'/tasks/read/private/key']={key:native.key};
      localStorage.setItem('mockfs',JSON.stringify(fs));
    },{classId:s.demo.classId,native});
    await s.p.goto(BASE+'/class/'+s.demo.classId+'/lesson/ai-native-shapes');
    await s.p.getByText('Shall we visit the museum on Saturday?',{exact:true}).first().waitFor();
    // The instruction is a card-editor field (words with their marks): click into it and type.
    await s.p.getByLabel('Instruction for sub-task a',{exact:true}).click();
    await s.p.waitForFunction(()=>!!document.activeElement?.closest('.st-instr-input'));
    await s.p.keyboard.press(process.platform==='darwin'?'Meta+A':'Control+A');
    await s.p.keyboard.type('Compare your ideas.');
    await s.p.locator('.subtask-node ol li').first().waitFor();
    if(await s.p.locator('.writing-node').count()) throw Error('Oral prompts became writing responses');
    await s.p.waitForTimeout(1000);
    await s.p.reload();
    await s.p.getByLabel('Instruction for sub-task a',{exact:true}).waitFor();
    if((await s.p.getByLabel('Instruction for sub-task a',{exact:true}).textContent())?.trim()!=='Compare your ideas.') throw Error('Subtask edit did not survive reload');
    await s.p.locator('.subtask-node ol li').nth(1).waitFor();
    await axe(s.p,'AI native reading and subtasks',A11Y_FOUND);
    return s;
  },
  'Sound chart themes, page gestures and compact title': async (b) => {
    const s = await session(b);
    const d = await newFile(s, 'Collab document');
    const title = d.locator('input.dp-title');
    await title.fill('Sound notes');
    await title.press('Enter');
    const compact = await title.evaluate((el) => el.getBoundingClientRect().width < el.closest('.dp-bar').getBoundingClientRect().width / 2);
    if (!compact) throw new Error('The title input stretches across its header.');
    const text = d.getByRole('textbox', { name: 'Document text', exact: true });
    await text.click();
    await slash(d, 'phonemic');
    await see(d, '.ph-chart', 'the shared sound chart');
    await text.press('ControlOrMeta+End');
    await text.press('Enter');
    await slash(d, 'phonemic');
    const pagesFit = await d.locator('.ph-node:has(.ph-chart)').evaluateAll((blocks) => blocks.every((el) => {
      const paper = el.closest('.pg-paper');
      const scale = Number(paper.style.zoom);
      const top = (el.getBoundingClientRect().top - paper.getBoundingClientRect().top) / scale;
      const height = el.getBoundingClientRect().height / scale;
      return top + height <= Math.floor(top / 1147) * 1147 + 1123 - 96 + 1;
    }));
    if (!pagesFit) throw new Error('A sound chart crosses a page boundary.');
    for (const colour of ['black', 'white']) {
      await menuPick(d, 'View', 'Page on screen', colour === 'black' ? 'Dark' : 'White');
      const colours = await d.locator('.ph-chart').first().evaluate((el) => ({ ink: getComputedStyle(el).color, paperInk: getComputedStyle(el.closest('.pg-paper')).color, background: getComputedStyle(el).backgroundImage }));
      if (colours.ink !== colours.paperInk || (colour === 'black' && colours.background.includes('255, 255, 255'))) throw new Error('Sound chart does not follow page appearance: ' + JSON.stringify(colours));
    }
    const contained = await d.locator('.ph-chart').first().evaluate((el) => {
      const chart = el.getBoundingClientRect();
      const content = el.closest('.pg-text').getBoundingClientRect();
      return chart.right <= content.right + 1 && chart.width <= content.width + 1 && el.scrollWidth <= el.clientWidth + 1;
    });
    if (!contained) throw new Error('The sound chart overflows the page.');
    await menuPick(d, 'View', 'Page layout', 'Pageless');
    await see(d, '.ph-chart', 'charts after switching to pageless');
    if (await d.locator('.ph-chart').count() !== 2) throw new Error('A chart disappeared in pageless mode.');
    await menuPick(d, 'View', 'Page layout', 'Pages');
    await see(d, '.pg-paper .ph-chart', 'charts after switching back to pages');
    if (await d.locator('.pg-page-info').count()) throw new Error('The paper-size label is still beside zoom.');
    const before = await d.locator('.pg-paper').evaluate((el) => Number(el.style.zoom));
    await d.locator('.pg-paper').dispatchEvent('wheel', { bubbles: true, cancelable: true, ctrlKey: true, deltaY: -30 });
    await d.waitForFunction((old) => Number(document.querySelector('.pg-paper').style.zoom) > old, before);
    const after = await d.locator('.pg-paper').evaluate((el) => Number(el.style.zoom));
    await d.locator('.pg-paper').dispatchEvent('wheel', { bubbles: true, cancelable: true, ctrlKey: false, deltaY: 30 });
    if (await d.locator('.pg-paper').evaluate((el) => Number(el.style.zoom)) !== after) throw new Error('Ordinary scrolling changed page zoom.');
    await axe(d, 'Responsive sound chart', A11Y_FOUND);
    return s;
  },
  'Document find, replace and format painter': async (b) => {
    const s = await session(b);
    const d = await newFile(s, 'Collab document');
    const text = d.getByRole('textbox', { name: 'Document text', exact: true });
    await text.fill('Notes and notes. Plain target.');
    await text.press('ControlOrMeta+Home');
    for (let i = 0; i < 5; i++) await text.press('Shift+ArrowRight');
    await d.getByRole('toolbar', { name: 'Formatting', exact: true }).getByRole('button', { name: /^Bold/ }).click();
    await d.getByRole('menuitem', { name: 'Format', exact: true }).click();
    await d.getByRole('menuitem', { name: 'Copy text formatting', exact: true }).click();
    await d.getByRole('menuitem', { name: 'Edit', exact: true }).click();
    await d.getByRole('menuitem', { name: /^Find and replace…/ }).click();
    const panel = d.getByRole('dialog', { name: 'Find and replace', exact: true });
    const find = panel.getByRole('textbox', { name: 'Find', exact: true });
    await find.fill('Plain target');
    await see(d, '.document-find-navigation:has-text("1 of 1 matches")', 'the formatting target match');
    await panel.getByRole('button', { name: 'Close find and replace', exact: true }).click();
    await d.getByRole('menuitem', { name: 'Format', exact: true }).click();
    await d.getByRole('menuitem', { name: 'Apply text formatting', exact: true }).click();
    await see(d, '.ProseMirror strong:has-text("Plain target")', 'the copied bold formatting');
    await text.press('ControlOrMeta+f');
    await find.fill('notes');
    await see(d, '.document-find-navigation:has-text("1 of 2 matches")', 'case-insensitive matches');
    await panel.getByRole('checkbox', { name: 'Match case', exact: true }).check();
    await see(d, '.document-find-navigation:has-text("1 of 1 matches")', 'case-sensitive matching');
    await panel.getByRole('checkbox', { name: 'Match case', exact: true }).uncheck();
    await panel.getByRole('textbox', { name: 'Replace with', exact: true }).fill('const J = {');
    await panel.getByRole('button', { name: 'Replace all', exact: true }).click();
    await see(d, '.ProseMirror:has-text("const J = { and const J = {. Plain target.")', 'literal replacement text');
    await panel.getByRole('button', { name: 'Close find and replace', exact: true }).click();
    await d.getByRole('menuitem', { name: 'Edit', exact: true }).click();
    await d.getByRole('menuitem', { name: /^Undo/ }).click();
    await see(d, '.ProseMirror:has-text("Notes and notes. Plain target.")', 'one-step replace-all undo');
    await d.reload();
    await see(d, '.ProseMirror strong:has-text("Plain target")', 'the saved copied formatting');
    await axe(d, 'Document editing tools', A11Y_FOUND);
    return s;
  },

  'Advanced document export files': async (b) => {
    const s = await session(b);
    await s.p.goto(BASE + '/test/document-tools-check.html');
    await s.p.waitForFunction(() => ['pass', 'fail'].includes(document.documentElement.dataset.result), null, { timeout: 90000 });
    const result = await s.p.locator('pre').innerText();
    if (!result.startsWith('PASS')) throw new Error(result);
    return s;
  },
  'Document sections, page settings and version restore': async (b) => {
    const s = await session(b);
    const d = await newFile(s, 'Collab document');
    const text = d.getByRole('textbox', { name: 'Document text', exact: true });
    await text.fill('Original notes');
    await text.press('Tab');
    await see(d, '.ProseMirror .doc-tab', 'an inline tab stop');
    await text.press('ControlOrMeta+Enter');
    await see(d, '[data-doc-page-break]', 'a page break');
    await text.press('Enter');
    await d.keyboard.type('A new section');
    await menuPick(d, 'Insert', 'Break', 'Section break');
    await see(d, '[data-doc-section]', 'a document section');
    await menuPick(d, 'Format', 'Columns', '2 columns');
    await see(d, '[data-doc-section][data-columns="2"]', 'section-specific columns');
    await d.getByRole('menuitem', { name: 'File', exact: true }).click();
    await d.getByRole('menuitem', { name: 'Page setup…', exact: true }).click();
    const setup = d.getByRole('dialog', { name: 'Page setup' });
    await setup.getByText('Text, header and footer').click();
    await setup.getByRole('checkbox', { name: 'Page numbers', exact: true }).check();
    await setup.getByRole('spinbutton', { name: 'Start at', exact: true }).fill('4');
    await setup.getByRole('button', { name: 'Apply page setup', exact: true }).click();
    // Headers and footers are written on the page itself (SOW-010), not in Page setup boxes.
    await menuPick(d, 'Insert', 'Header and footer', 'Header');
    const header = d.getByRole('textbox', { name: 'Header', exact: true });
    await header.fill('Research notes');
    await header.press('Escape');
    await see(d, '.pg-running-header:has-text("Research notes")', 'the page header');
    await menuPick(d, 'Insert', 'Header and footer', 'Footer');
    const footer = d.getByRole('textbox', { name: 'Footer', exact: true });
    await footer.fill('Seminar');
    await footer.press('Escape');
    await see(d, '.pg-running-footer:has-text("Seminar")', 'the page footer');
    await d.getByRole('menuitem', { name: 'File', exact: true }).click();
    await d.getByRole('menuitem', { name: 'Version history…', exact: true }).click();
    const history = d.getByRole('dialog', { name: 'Version history', exact: true });
    await history.getByRole('button', { name: 'Save version', exact: true }).click();
    const naming = d.getByRole('dialog').filter({ hasText: 'What do you want to call the document as it is now?' });
    await naming.getByRole('textbox').fill('Before edits');
    await naming.getByRole('button', { name: 'Save version', exact: true }).click();
    await see(d, '.dh-list:has-text("Before edits")', 'the saved version');
    await history.getByRole('button', { name: 'Close version history', exact: true }).click();
    await text.fill('Changed notes');
    await d.getByRole('menuitem', { name: 'File', exact: true }).click();
    await d.getByRole('menuitem', { name: 'Version history…', exact: true }).click();
    // Pressing a version puts it on the page to read; the document changes only on Restore.
    await history.locator('.dh-pick', { hasText: 'Before edits' }).click();
    await see(d, '.cd-view:has-text("Original notes")', 'the earlier version on the page');
    await d.getByRole('region', { name: 'The version on the page', exact: true }).getByRole('button', { name: 'Restore this version', exact: true }).click();
    await d.getByRole('dialog').filter({ hasText: 'What it says now is kept in this list.' }).getByRole('button', { name: 'Restore', exact: true }).click();
    await see(d, '.ProseMirror:has-text("Original notes")', 'restored document content');
    await see(d, '.dh-list:has-text("Before you restored")', 'the recovery version saved before restore');
    await history.getByRole('button', { name: 'Close version history', exact: true }).click();
    await d.waitForTimeout(300);
    await d.reload();
    await see(d, '[data-doc-section][data-columns="2"]', 'saved sections after reload');
    await see(d, '.pg-running-header:has-text("Research notes")', 'saved header after reload');
    await axe(d, 'Advanced document structure', A11Y_FOUND);
    return s;
  },
  'Clipboard, font replacement and consistent lesson dropdowns': async (b) => {
    const s = await session(b);
    await s.ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
    const d = await newFile(s, 'Collab document');
    const text = d.getByRole('textbox', { name: 'Document text', exact: true });
    await text.fill('Clipboard sample');
    await text.press('ControlOrMeta+a');
    await d.getByRole('menuitem', { name: 'Edit', exact: true }).click();
    await d.getByRole('menuitem', { name: /^Copy(?:\s+Ctrl\+C|\s+⌘C)?$/i }).click();
    for (let i = 0; i < 100 && await d.evaluate(() => navigator.clipboard.readText()) !== 'Clipboard sample'; i++) await d.waitForTimeout(100);
    if (await d.evaluate(() => navigator.clipboard.readText()) !== 'Clipboard sample') throw Error('The copied text did not reach the clipboard.');
    await d.getByRole('menuitem', { name: 'Edit', exact: true }).click();
    await d.getByRole('menuitem', { name: /^Cut/ }).click();
    await d.waitForFunction(() => document.querySelector('.ProseMirror').textContent.trim() === '');
    await d.getByRole('menuitem', { name: 'Edit', exact: true }).click();
    await d.getByRole('menuitem', { name: /^Paste without formatting/ }).click();
    await see(d, '.ProseMirror:has-text("Clipboard sample")', 'plain-text paste');
    await d.getByRole('menuitem', { name: 'Edit', exact: true }).click();
    await d.getByRole('menuitem', { name: /^Find and replace/ }).click();
    await d.getByRole('textbox', { name: 'Find', exact: true }).fill('Clipboard');
    await d.getByText('Formatting options', { exact: true }).click();
    await d.getByRole('button', { name: 'Replacement font', exact: true }).click();
    await d.getByRole('option', { name: 'Consolas', exact: true }).click();
    await d.getByRole('button', { name: 'Change font for all matches', exact: true }).click();
    await see(d, '.ProseMirror [data-font][style*="Consolas"]', 'font replacement');
    await d.getByRole('button', { name: 'Close find and replace', exact: true }).click();
    await s.p.goto(BASE + '/class/' + s.demo.classId);
    // A row shows its type as an icon tile, all the same size, and the type changes from the row's ⋯
    // menu: the three lesson types and self-practice, and no exam.
    const tiles = s.p.locator('.cw-row .kind-tile');
    await tiles.first().waitFor();
    if (await s.p.locator('.cw-row .sel.type-pick').count()) throw new Error('A type dropdown is still on a lesson row.');
    const sizes = await tiles.evaluateAll((els) => els.map((el) => { const r = el.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }));
    if (sizes.some(([w, h]) => w !== 40 || h !== 40)) throw new Error('Kind tiles are not all 40 px: ' + JSON.stringify(sizes));
    await s.p.locator('.cw-row').first().getByRole('button', { name: /^More for / }).click();
    await s.p.getByRole('menuitem', { name: 'Change type…', exact: true }).click();
    const kinds = s.p.getByRole('menuitemradio');
    await kinds.first().waitFor();
    if ((await kinds.allInnerTexts()).map((t) => t.trim()).join('|') !== 'Online lesson|Face-to-face, with devices|Face-to-face, with printouts|Self-practice') throw new Error('Change type… does not offer the three lesson types and self-practice.');
    if ((await s.p.locator('[role="menuitemradio"][aria-checked="true"]').count()) !== 1) throw new Error('The current kind is not the one checked.');
    await s.p.keyboard.press('Escape');
    return s;
  },


  'Super Admin controls AI access, off by default': async (b) => {
    const s = await session(b, { owner: true });
    const lessonUrl=`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`;
    const taskAi=async()=>{
      await s.p.goto(lessonUrl);
      await openPlanning(s.p);
      const button=aiJob(s.p,'Make a task with AI');
      await button.waitFor();
      return button;
    };
    if(!(await (await taskAi()).isDisabled()))throw Error('Task AI was enabled before the admin granted access');
    await s.p.goto(BASE + '/admin?tab=ai');
    const toggle = s.p.getByRole('switch', { name: 'AI access for teacher@example.com', exact: true });
    await toggle.waitFor();
    if (await toggle.getAttribute('aria-checked') !== 'false') throw Error('AI access was not off by default');
    await axe(s.p, 'Super Admin: AI access', A11Y_FOUND);
    await toggle.click();
    await see(s.p, '[role=status]:has-text("turned on")', 'grant saved');
    if(await (await taskAi()).isDisabled())throw Error('Task AI stayed disabled after the admin granted access');
    await s.p.goto(BASE + '/admin?tab=ai');
    await s.p.getByRole('switch', { name: 'AI access for teacher@example.com', exact: true }).click();
    await see(s.p, '[role=status]:has-text("turned off")', 'revocation saved');
    if(!(await (await taskAi()).isDisabled()))throw Error('Task AI stayed available after access was revoked');
    return s;
  },

  'Sound chart themes, page gestures and compact title': async (b) => {
    const s = await session(b);
    const d = await newFile(s, 'Collab document');
    const title = d.locator('input.dp-title');
    await title.fill('Sound notes');
    await title.press('Enter');
    const compact = await title.evaluate((el) => el.getBoundingClientRect().width < el.closest('.dp-bar').getBoundingClientRect().width / 2);
    if (!compact) throw new Error('The title input stretches across its header.');
    const text = d.getByRole('textbox', { name: 'Document text', exact: true });
    await text.click();
    await slash(d, 'phonemic');
    await see(d, '.ph-chart', 'the shared sound chart');
    await text.press('ControlOrMeta+End');
    await text.press('Enter');
    await slash(d, 'phonemic');
    const pagesFit = await d.locator('.ph-node:has(.ph-chart)').evaluateAll((blocks) => blocks.every((el) => {
      const paper = el.closest('.pg-paper');
      const scale = Number(paper.style.zoom);
      const top = (el.getBoundingClientRect().top - paper.getBoundingClientRect().top) / scale;
      const height = el.getBoundingClientRect().height / scale;
      return top + height <= Math.floor(top / 1147) * 1147 + 1123 - 96 + 1;
    }));
    if (!pagesFit) throw new Error('A sound chart crosses a page boundary.');
    for (const colour of ['black', 'white']) {
      await menuPick(d, 'View', 'Page on screen', colour === 'black' ? 'Dark' : 'White');
      const colours = await d.locator('.ph-chart').first().evaluate((el) => ({ ink: getComputedStyle(el).color, paperInk: getComputedStyle(el.closest('.pg-paper')).color, background: getComputedStyle(el).backgroundImage }));
      if (colours.ink !== colours.paperInk || (colour === 'black' && colours.background.includes('255, 255, 255'))) throw new Error('Sound chart does not follow page appearance: ' + JSON.stringify(colours));
    }
    const contained = await d.locator('.ph-chart').first().evaluate((el) => {
      const chart = el.getBoundingClientRect();
      const content = el.closest('.pg-text').getBoundingClientRect();
      return chart.right <= content.right + 1 && chart.width <= content.width + 1 && el.scrollWidth <= el.clientWidth + 1;
    });
    if (!contained) throw new Error('The sound chart overflows the page.');
    await menuPick(d, 'View', 'Page layout', 'Pageless');
    await see(d, '.ph-chart', 'charts after switching to pageless');
    if (await d.locator('.ph-chart').count() !== 2) throw new Error('A chart disappeared in pageless mode.');
    await menuPick(d, 'View', 'Page layout', 'Pages');
    await see(d, '.pg-paper .ph-chart', 'charts after switching back to pages');
    if (await d.locator('.pg-page-info').count()) throw new Error('The paper-size label is still beside zoom.');
    const before = await d.locator('.pg-paper').evaluate((el) => Number(el.style.zoom));
    await d.locator('.pg-paper').dispatchEvent('wheel', { bubbles: true, cancelable: true, ctrlKey: true, deltaY: -30 });
    await d.waitForFunction((old) => Number(document.querySelector('.pg-paper').style.zoom) > old, before);
    const after = await d.locator('.pg-paper').evaluate((el) => Number(el.style.zoom));
    await d.locator('.pg-paper').dispatchEvent('wheel', { bubbles: true, cancelable: true, ctrlKey: false, deltaY: 30 });
    if (await d.locator('.pg-paper').evaluate((el) => Number(el.style.zoom)) !== after) throw new Error('Ordinary scrolling changed page zoom.');
    await axe(d, 'Responsive sound chart', A11Y_FOUND);
    return s;
  },
  'Document find, replace and format painter': async (b) => {
    const s = await session(b);
    const d = await newFile(s, 'Collab document');
    const text = d.getByRole('textbox', { name: 'Document text', exact: true });
    await text.fill('Notes and notes. Plain target.');
    await text.press('ControlOrMeta+Home');
    for (let i = 0; i < 5; i++) await text.press('Shift+ArrowRight');
    await d.getByRole('toolbar', { name: 'Formatting', exact: true }).getByRole('button', { name: /^Bold/ }).click();
    await d.getByRole('menuitem', { name: 'Format', exact: true }).click();
    await d.getByRole('menuitem', { name: 'Copy text formatting', exact: true }).click();
    await d.getByRole('menuitem', { name: 'Edit', exact: true }).click();
    await d.getByRole('menuitem', { name: /^Find and replace…/ }).click();
    const panel = d.getByRole('dialog', { name: 'Find and replace', exact: true });
    const find = panel.getByRole('textbox', { name: 'Find', exact: true });
    await find.fill('Plain target');
    await see(d, '.document-find-navigation:has-text("1 of 1 matches")', 'the formatting target match');
    await panel.getByRole('button', { name: 'Close find and replace', exact: true }).click();
    await d.getByRole('menuitem', { name: 'Format', exact: true }).click();
    await d.getByRole('menuitem', { name: 'Apply text formatting', exact: true }).click();
    await see(d, '.ProseMirror strong:has-text("Plain target")', 'the copied bold formatting');
    await text.press('ControlOrMeta+f');
    await find.fill('notes');
    await see(d, '.document-find-navigation:has-text("1 of 2 matches")', 'case-insensitive matches');
    await panel.getByRole('checkbox', { name: 'Match case', exact: true }).check();
    await see(d, '.document-find-navigation:has-text("1 of 1 matches")', 'case-sensitive matching');
    await panel.getByRole('checkbox', { name: 'Match case', exact: true }).uncheck();
    await panel.getByRole('textbox', { name: 'Replace with', exact: true }).fill('$&');
    await panel.getByRole('button', { name: 'Replace all', exact: true }).click();
    await see(d, '.ProseMirror:has-text("$& and $&. Plain target.")', 'literal replacement text');
    await panel.getByRole('button', { name: 'Close find and replace', exact: true }).click();
    await d.getByRole('menuitem', { name: 'Edit', exact: true }).click();
    await d.getByRole('menuitem', { name: /^Undo/ }).click();
    await see(d, '.ProseMirror:has-text("Notes and notes. Plain target.")', 'one-step replace-all undo');
    await d.reload();
    await see(d, '.ProseMirror strong:has-text("Plain target")', 'the saved copied formatting');
    await axe(d, 'Document editing tools', A11Y_FOUND);
    return s;
  },
  'Document font size, page setup and zoom': async (b) => {
    const s = await session(b);
    const d = await newFile(s, 'Collab document');
    await see(d, '.pg-paper', 'a paged document');
    const text = d.getByRole('textbox', { name: 'Document text', exact: true });
    await text.fill('Teaching notes');
    await text.press('ControlOrMeta+a');
    const size = d.getByRole('toolbar', { name: 'Formatting', exact: true }).getByRole('textbox', { name: 'Font size', exact: true });
    await size.fill('18');
    await size.press('Enter');
    await d.getByRole('toolbar', { name: 'Formatting', exact: true }).getByRole('button', { name: 'Increase font size', exact: true }).click();
    await see(d, '[data-font][style*="19pt"]', 'the selected text at 19 pt');
    await d.getByRole('menuitem', { name: 'File', exact: true }).click();
    await d.getByRole('menuitem', { name: 'Page setup…', exact: true }).click();
    const setup = d.getByRole('dialog', { name: 'Page setup' });
    await setup.getByRole('radio', { name: 'Landscape', exact: true }).check();
    await setup.getByText('Text, header and footer').click();
    await chooseSelect(d, setup.getByRole('button', { name: 'Line spacing', exact: true }), '2');
    await setup.getByRole('button', { name: 'Apply page setup', exact: true }).click();
    await text.click();
    await d.getByRole('slider', { name: 'Zoom slider', exact: true }).fill('75');
    const state = await d.locator('.pg-paper').evaluate((el) => ({ width: el.style.width, zoom: getComputedStyle(el).zoom, spacing: el.style.getPropertyValue('--pg-line-height') }));
    if (state.width !== '1123px' || Number(state.zoom) !== 0.75 || state.spacing !== '2') throw new Error('Page setup or zoom did not apply: ' + JSON.stringify(state));
    // The shared provider batches changes for 120 ms; allow its autosave to complete.
    await d.waitForTimeout(250);
    await d.reload();
    await see(d, '[data-font][style*="19pt"]', 'the saved font size');
    const saved = await d.locator('.pg-paper').evaluate((el) => ({ width: el.style.width, spacing: el.style.getPropertyValue('--pg-line-height') }));
    if (saved.width !== '1123px' || saved.spacing !== '2') throw new Error('Page settings did not survive reload.');
    const zoom = d.getByRole('button', { name: 'Zoom percentage', exact: true });
    for (const mode of ['Fill width', 'Fit page']) {
      await zoom.click();
      await d.getByRole('option', { name: mode, exact: true }).click();
      const bounds = await d.locator('.pg-paper').evaluate((el) => {
        const rect = el.getBoundingClientRect();
        const desk = el.closest('.pg-desk').getBoundingClientRect();
        return { width: rect.width, height: rect.height, available: desk.width - 48, visibleHeight: innerHeight - Math.max(0, desk.top) - 112 };
      });
      if (bounds.width > bounds.available + 1 || (mode === 'Fit page' && bounds.height > bounds.visibleHeight + 1)) throw new Error(mode + ' exceeds the available viewing area: ' + JSON.stringify(bounds));
    }
    const contrast = await d.locator('.pg-paper').evaluate((el) => getComputedStyle(el.querySelector('.pg-sheet')).backgroundColor !== getComputedStyle(el.closest('.pg-desk')).backgroundColor);
    if (!contrast) throw new Error('The sheet blends into the document canvas.');
    await axe(d, 'Document page tools', A11Y_FOUND);
    return s;
  },
  'Document footnotes, contents and sub-menus': async (b) => {
    const s = await session(b);
    const d = await newFile(s, 'Collab document');
    const text = d.getByRole('textbox', { name: 'Document text', exact: true });
    await text.click();
    await d.keyboard.type('Reading notes');
    await d.keyboard.press('Enter');
    await d.keyboard.type('learners compare two cafés.');
    await d.keyboard.press('ArrowUp');
    await menuPick(d, 'Format', 'Paragraph styles', 'Heading 1');
    if (!await d.locator('.ProseMirror h1').count()) throw new Error('Format › Paragraph styles › Heading 1 made no heading.');
    await d.keyboard.press('ArrowDown'); await d.keyboard.press('End');
    await d.keyboard.press('ControlOrMeta+Alt+f');
    await d.waitForSelector('.doc-fn-pop textarea'); await d.waitForFunction(() => document.activeElement?.tagName === 'TEXTAREA');
    await d.keyboard.type('Adapted for B1 learners.');
    await d.getByRole('button', { name: 'Done', exact: true }).click();
    if (await d.locator('.ProseMirror .doc-fn').count() !== 1) throw new Error('The footnote was not added.');
    if ((await d.locator('.ProseMirror p').last().innerText()).includes('Adapted')) throw new Error('The footnote text went into the document.');
    await d.keyboard.press('ControlOrMeta+Home');
    await menuPick(d, 'Insert', 'Table of contents');
    await d.waitForSelector('.doc-toc');
    const toc = await d.locator('.doc-toc').innerText();
    if (!toc.includes('Reading notes') || toc.includes('Adapted')) throw new Error('The contents do not list the headings: ' + toc);
    await d.getByRole('menuitem', { name: 'File', exact: true }).click();
    await d.locator('.document-menu-popup').last().getByRole('menuitem', { name: 'Download', exact: true }).click();
    await d.locator('.document-submenu').getByRole('menuitem', { name: 'PDF', exact: true }).waitFor();
    await d.keyboard.press('Escape'); await d.keyboard.press('Escape');
    await d.locator('.ProseMirror p').last().click({ button: 'right' });
    await d.locator('.editor-ctx').waitFor(); await d.keyboard.press('Escape');
    await d.locator('.ProseMirror p').last().click({ clickCount: 3 });
    await menuPick(d, 'Format', 'Change case', 'UPPERCASE');
    await d.waitForTimeout(300);
    const after = await d.locator('.ProseMirror').innerText();
    if (!after.includes('CAFÉS')) throw new Error('Change case › UPPERCASE did nothing: ' + after);
    return s;
  },
  'Document menus, page appearance and citations': async (b) => {
    const s = await session(b);
    await s.p.goto(BASE + '/dev.html?as=teacher&friday');
    await s.p.waitForFunction(() => !!window.__mockReady);
    await s.p.waitForFunction(()=>{if (!window.__mockDone) return false;return true;},null,{timeout:180000});await s.p.waitForLoadState('networkidle');
    await s.p.goto(BASE + '/');
    await see(s.p, '.hm-hello', 'the fixture session');
    const d = await newFile(s, 'Collab document');
    await see(d, '.pg-paper', 'pages by default');
    await d.getByRole('menuitem', { name: 'Insert', exact: true }).click();
    await d.getByRole('menuitem', { name: 'Picture…', exact: true }).hover();
    // The highlight is the soft pill behind a row (no inset bar since the one menu highlight).
    const highlight = await d.locator('.document-menu-popup .ctx-item').evaluateAll((rows) => rows.filter((el) => !/^(transparent|rgba\(0, 0, 0, 0\))$/.test(getComputedStyle(el).backgroundColor)).map((el) => el.textContent));
    if (highlight.length !== 1 || !highlight[0].includes('Picture')) throw new Error('The pointer and keyboard highlight different menu rows.');
    await d.keyboard.press('ArrowDown');
    const keyboardHighlight = await d.locator('.document-menu-popup .ctx-item').evaluateAll((rows) => rows.filter((el) => !/^(transparent|rgba\(0, 0, 0, 0\))$/.test(getComputedStyle(el).backgroundColor)).length);
    if (keyboardHighlight !== 1) throw new Error('The menu shows more than one selection highlight.');
    await d.keyboard.press('Escape');
    await d.setViewportSize({ width: 390, height: 600 });
    // On a phone the menus open from one button, in a sheet from the bottom edge.
    await d.getByRole('button', { name: 'Menu', exact: true }).click(); await d.getByRole('menuitem', { name: 'Format', exact: true }).click();
    const formatMenu = d.locator('.ctx-sheet'); await formatMenu.getByRole('menuitem', { name: 'All menus' }).waitFor(); await d.waitForTimeout(350);
    const menuFits = await formatMenu.evaluate(el => { const r = el.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 8 && r.bottom <= innerHeight + 1; });
    if (!menuFits) throw new Error('The document Format menu leaves the phone viewport');
    await formatMenu.getByRole('menuitem').last().scrollIntoViewIfNeeded();
    const lastFits = await formatMenu.getByRole('menuitem').last().evaluate(el => { const r = el.getBoundingClientRect(); return r.top >= 8 && r.bottom <= innerHeight - 8; });
    if (!lastFits) throw new Error('The last document Format action cannot be reached on a phone');
    await d.keyboard.press('Escape');
    await d.setViewportSize({ width: 1280, height: 900 });
    const styleTrigger = d.getByRole('button', { name: 'Paragraph style' });
    await styleTrigger.focus();
    await styleTrigger.press('ArrowDown');
    const styleList = d.getByRole('listbox', { name: 'Paragraph style' });
    await styleList.waitFor();
    await d.waitForFunction(() => document.activeElement?.classList.contains('sm-o'));
    await d.keyboard.press('End');
    const styleFocus = await styleList.getByRole('option', { name: 'Heading 3' }).evaluate(el => ({ right: document.activeElement === el, active: document.activeElement?.outerHTML.slice(0, 250) }));
    if (!styleFocus.right) throw new Error('Paragraph style menu did not support keyboard navigation: ' + styleFocus.active);
    await d.keyboard.press('Escape');
    await styleList.waitFor({ state: 'hidden' });
    await d.getByRole('textbox', { name: 'Document text', exact: true }).fill('Reading notes ');
    await d.getByRole('menuitem', { name: 'Insert', exact: true }).click();
    await d.getByRole('menuitem', { name: 'Cite a source…', exact: true }).click();
    await see(d, '.cite-win .cite-srcs [role=option]', 'the sources in the Reading Journals');
    const under = await d.evaluate(() => { const r = document.querySelector('.cite-win').getBoundingClientRect(); return { over: Math.round(r.top - document.querySelector('.cd-top-back').getBoundingClientRect().bottom), off: Math.round(Math.max(r.bottom - innerHeight, r.right - innerWidth, 0)) }; });
    if (under.over < 0 || under.off) throw new Error('Cite a source is behind the tools or off the screen: ' + JSON.stringify(under));
    await d.getByRole('searchbox', { name: 'Find a source' }).fill('Thornbury');
    await d.locator('.cite-srcs').getByRole('option', { name: /Thornbury.*An A–Z of ELT/ }).click();
    await d.getByRole('textbox', { name: 'Page (optional)', exact: true }).fill('24');
    await d.locator('.cite-win').getByRole('button', { name: 'Cite', exact: true }).click();
    await see(d, '.cite:has-text("Thornbury, 2006, p. 24")', 'the inserted citation');
    // The first citation brings the reference list with it.
    await see(d, '.reflist:has-text("An A–Z of ELT")', 'the reference list, added with the first citation');
    await d.getByRole('button', { name: 'Document mode', exact: true }).click();
    await d.getByRole('option', { name: 'Viewing', exact: true }).click();
    await see(d, '.cd-view .cite:has-text("Thornbury, 2006, p. 24")', 'the citation in viewing mode');
    await see(d, '.cd-view .reflist:has-text("An A–Z of ELT")', 'the reference list in viewing mode');
    await d.getByRole('button', { name: 'Document mode', exact: true }).click();
    await d.getByRole('option', { name: 'Editing', exact: true }).click();
    await d.setViewportSize({ width: 760, height: 850 });
    // Whole groups stay visible and wrap to a second row on narrower screens.
    await d.waitForFunction(() => {
      const el = document.querySelector('[role="toolbar"][aria-label="Formatting"]');
      return el && el.scrollWidth <= el.clientWidth && [...el.querySelectorAll('.overflow-group')].every(group => getComputedStyle(group).visibility !== 'hidden') && el.getBoundingClientRect().height <= 100;
    }, null, { timeout: 5000 }).catch(async e => {
      const detail = await d.locator('[role="toolbar"][aria-label="Formatting"]').evaluate(el => ({ scrollWidth: el.scrollWidth, clientWidth: el.clientWidth, wrap: getComputedStyle(el).flexWrap, html: el.outerHTML.slice(0, 600) })).catch(() => null);
      throw Error(e.message + ' · Formatting toolbar: ' + JSON.stringify(detail));
    });
    for (const [label, expected] of [['white', 'rgb(255, 255, 255)'], ['black', 'rgb(25, 24, 22)']]) {
      await menuPick(d, 'View', 'Page on screen', label === 'black' ? 'Dark' : 'White');
      const actual = await d.locator('.pg-sheet').first().evaluate((el) => getComputedStyle(el).backgroundColor);
      if (actual !== expected) throw new Error('Incorrect page colour: ' + actual);
    }
    await d.reload();
    await see(d, '.pg-paper[data-paper-theme="black"]', 'the saved page appearance');
    await see(d, '.cite:has-text("Thornbury, 2006, p. 24")', 'the saved citation');
    await s.p.goto(BASE + '/dev.html?as=teacher&friday-brand');
    await s.p.waitForFunction(() => !!window.__mockReady);
    await s.p.waitForFunction(()=>{if (!window.__mockDone) return false;return true;},null,{timeout:180000});await s.p.waitForLoadState('networkidle');
    await s.p.goto(BASE + '/');
    await see(s.p, '.hm-hello', 'the organisation-brand fixture');
    await d.reload();
    await see(d, '.dp', 'the document again');
    // An organisation has no colour: each app keeps its own, even where an old one is still stored.
    const brand = await d.locator('.dp').evaluate((el) => getComputedStyle(el).getPropertyValue('--dp').trim());
    if (!brand || brand === '#2f7f6f') throw new Error('An organisation’s old colour changed Collab’s: ' + brand);
    if (await d.evaluate(() => document.documentElement.style.getPropertyValue('--accent') || document.documentElement.style.getPropertyValue('--brand'))) throw new Error('An organisation’s old colour still dresses the app');
    await axe(d, 'Collab menus', A11Y_FOUND);
    return s;
  },
  'Teacher home': async (b) => {
    const s = await session(b);
    await s.p.goto(BASE + '/');
    await see(s.p, '.hm-hello', 'the home dashboard');
    await see(s.p, 'text=Demo class', 'the demo class on the dashboard');
    await axe(s.p, 'Home', A11Y_FOUND);
    await s.p.goto(BASE + '/classes');
    await see(s.p, 'text=Demo class', 'the demo class in Classes');
    await axe(s.p, 'Classes', A11Y_FOUND);
    return s;
  },
  'Home, the desk: the next lesson with its own printed pages, Print, files to carry on with, classes, one column on a phone': async (b) => {
    const s = await session(b);
    await s.p.setViewportSize({ width: 1440, height: 900 });
    // The seeded lesson is tomorrow at 10, and has a worksheet to print.
    const lesson = () => s.p.evaluate(({ classId, itemId }) => {
      const fs = JSON.parse(localStorage.getItem('mockfs')), at = new Date(); at.setDate(at.getDate() + 1); at.setHours(10, 0, 0, 0);
      Object.assign(fs[`classes/${classId}/items/${itemId}`], { schedule: { at: at.getTime() }, mode: 'devices' });
      localStorage.setItem('mockfs', JSON.stringify(fs));
      return fs[`classes/${classId}/items/${itemId}`].title;
    }, s.demo);
    const title = await lesson();
    await s.p.goto(BASE + '/');
    await see(s.p, '.hm-kick:has-text("Next · Tomorrow, 10:00")', 'when the next lesson is');
    if ((await s.p.locator('.hm-desk h2').innerText()) !== title) throw Error('The next lesson is not on the desk');
    // The two sheets are pictures of the lesson's own pages, and they are kept for the next visit.
    const pages = () => s.p.waitForFunction(() => { const i = [...document.querySelectorAll('.hm-pages img')]; return i.length > 0 && i.every((x) => x.complete && x.naturalWidth > 200); }, null, { timeout: 60000 }).catch(() => { throw Error('The lesson’s own pages were not drawn on Home'); });
    await pages();
    await s.p.reload();
    await s.p.locator('.hm-pages img').first().waitFor({ timeout: 15000 });
    const order = await s.p.locator('.hm h2').allInnerTexts();
    if (order.join('|') !== [title, 'Carry on with', 'Your classes'].join('|')) throw Error('Home’s parts: ' + order.join('|'));
    await axe(s.p, 'Home, the desk', A11Y_FOUND);
    // Print opens the lesson with the print window ready.
    await s.p.locator('.hm-acts').getByRole('link', { name: 'Print', exact: true }).click();
    await s.p.getByRole('dialog', { name: 'Worksheet', exact: true }).waitFor({ timeout: 30000 });
    if (new URL(s.p.url()).searchParams.has('print')) throw Error('The address still asks to print, so a reload would open the window again');
    // Make is one menu.
    await s.p.goto(BASE + '/');
    await s.p.locator('.hm-make').click();
    const made = await s.p.getByRole('menuitem').allInnerTexts();
    if (made.map((x) => x.trim()).join('|') !== 'Lesson|Collab document|Flashcards|Reading Journal|Recording|Video|PDF') throw Error('Make: ' + made.join('|'));
    await s.p.keyboard.press('Escape');
    // A phone: one column, nothing wider than the screen.
    await s.p.setViewportSize({ width: 390, height: 844 });
    await s.p.waitForTimeout(200);
    const lefts = await s.p.locator('.hm-desk, .hm-sheet, .hm-cards > *').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().left)));
    if (new Set(lefts).size !== 1) throw Error('On a phone Home should be one column: ' + lefts.join(' '));
    if (await s.p.evaluate(() => document.documentElement.scrollWidth > innerWidth)) throw Error('Home is wider than a phone');
    return s;
  },
  'Classes: a dash in Attendance writes nothing until there is a number, closing a new class asks first, and Discussion and the QR code can be read in the dark': async (b) => {
    const s = await session(b); const p = s.p, C = s.demo.classId; await p.setViewportSize({ width: 1366, height: 860 });
    const uid = await p.evaluate(async (C) => {
      const { doc, setDoc } = await import('/test/mock/firestore.ts');
      const fs = JSON.parse(localStorage.mockfs), who = Object.entries(fs).filter(([k, v]) => k.startsWith(`classes/${C}/learners/`) && v.authUid).map(([k, v]) => ({ id: k.split('/').pop(), ...v })), [a, z] = who, now = Date.now();
      const item = Object.keys(fs).find((k) => new RegExp(`^classes/${C}/items/[^/]+$`).test(k)).split('/').pop();
      await setDoc(doc({}, 'classes', C, 'attendance', `${item}_${a.authUid}`), { itemId: item, learnerId: a.id, uid: a.authUid, name: a.displayName, day: '2026-12-20', firstAt: now - 90e5, lastAt: now - 54e5, minutes: 58 });
      const post = { body: 'Friday or Saturday?', by: 'teacher1', byName: 'Arda', teacher: true, at: now, lastAt: now, replyCount: 0, pinned: false, locked: false, hidden: false, approved: true, link: null, reactions: {}, mentions: [] };
      await setDoc(doc({}, 'classes', C, 'threads', 'pinned'), { ...post, title: 'The class trip', pinned: true }); await setDoc(doc({}, 'classes', C, 'threads', 'waits'), { ...post, title: 'My film', by: z.authUid, byName: z.displayName, teacher: false, approved: false });
      return z.authUid;
    }, C);
    const kept = () => p.evaluate((u) => Object.entries(JSON.parse(localStorage.mockfs)).filter(([k]) => /\/attendance\//.test(k) && k.endsWith('_' + u)).map(([, v]) => v.minutes ?? v.corrected), uid);
    // Attendance: the dash asks, an empty box leaves it alone, a number is kept, and Undo takes it back.
    await p.goto(`${BASE}/class/${C}?tab=reports`); await p.getByRole('button', { name: 'Attendance', exact: true }).or(p.getByRole('tab', { name: 'Attendance', exact: true })).first().click();
    const dash = p.locator('.rp-absent').first(), box = p.locator('.rp-min'); await dash.click(); await box.waitFor();
    if (await box.inputValue()) throw Error('The box for minutes should start empty.');
    await box.press('Enter'); await dash.waitFor(); if ((await p.evaluate(() => Object.keys(JSON.parse(localStorage.mockfs)).filter((k) => /\/attendance\//.test(k)).length)) !== 1) throw Error('Looking at a dash marked someone present.');
    await dash.click(); await box.fill('45'); await box.press('Enter'); await p.getByText(/ marked present\./).waitFor(); await p.getByRole('button', { name: 'Undo', exact: true }).click(); await p.waitForFunction(() => Object.keys(JSON.parse(localStorage.mockfs)).filter((k) => /\/attendance\//.test(k)).length === 1);
    if ((await kept()).length) throw Error('Undo left the attendance there.');
    // In the dark: the labels in Discussion, and the buttons beside the QR code, which is always light.
    await p.evaluate(() => localStorage.setItem('ll.theme', 'dark'));
    const clear = (sel) => p.locator(sel).evaluateAll((els) => {
      const cx = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
      const rgba = (c) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const d = [...cx.getImageData(0, 0, 1, 1).data]; return [d[0], d[1], d[2], d[3] / 255]; };
      const lum = (c) => c.slice(0, 3).map((v) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0);
      return els.map((el) => { let bg = [0, 0, 0, 0]; for (let e = el; e && bg[3] < 1; e = e.parentElement) { const c = rgba(getComputedStyle(e).backgroundColor), left = 1 - bg[3]; bg = [0, 1, 2].map((i) => bg[i] + c[i] * c[3] * left).concat(bg[3] + c[3] * left); } const a = lum(rgba(getComputedStyle(el).color)), z = lum(bg); return { words: el.innerText.trim(), x: (Math.max(a, z) + 0.05) / (Math.min(a, z) + 0.05) }; });
    });
    await p.goto(`${BASE}/class/${C}?tab=discussion`); await p.locator('.disc-tags .cw-note').first().waitFor(); await p.locator('.disc-row.pinned .disc-meta', { hasText: 'Pinned' }).waitFor();
    const labels = await clear('.disc-tags .cw-note, .disc-meta'); if (labels.length < 2 || labels.some((l) => l.x < 4.5)) throw Error('Labels in Discussion are hard to read: ' + JSON.stringify(labels));
    if (await p.locator('.disc-row.pinned .disc-meta').evaluate((el) => { const r = el.getBoundingClientRect(), row = el.closest('.disc-row').getBoundingClientRect(); return r.left < row.left || r.right > row.right || getComputedStyle(el).position === 'absolute'; })) throw Error('Pinned hangs outside its card.');
    await p.locator('.cw-code').click(); await p.getByRole('button', { name: 'Show the QR code' }).click(); await p.locator('.join-projector-qr img').waitFor();
    const buttons = await clear('.join-projector .btn'); if (buttons.length < 2 || buttons.some((l) => l.x < 4.5)) throw Error('The buttons beside the QR code are hard to read: ' + JSON.stringify(buttons));
    // A new class that has been started isn't thrown away by Escape.
    await p.goto(`${BASE}/classes`); await p.getByRole('button', { name: 'Make a class' }).first().click(); const name = p.getByRole('dialog').getByRole('textbox', { name: /name/i }).first(); await name.fill('Monday mornings'); await p.keyboard.press('Escape');
    await p.getByRole('button', { name: 'Keep writing', exact: true }).click();
    if (await name.inputValue() !== 'Monday mornings') throw Error('The name of the new class was lost.');
    return s;
  },
  'Class and learners': async (b) => {
    const s = await session(b);
    await s.p.goto(`${BASE}/class/${s.demo.classId}`);
    await see(s.p, '.page-title, h1', 'the class page');
    await s.ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
    // The class code, the link and the QR code are in one window, Invite learners.
    await s.p.locator('.cw-code').click();
    const classCode = (await s.p.locator('.inv-code strong').innerText()).trim();
    await s.p.getByRole('button', { name: 'Copy the link' }).click();
    const joinLink = await s.p.evaluate(() => navigator.clipboard.readText());
    const joinUrl = new URL(joinLink);
    if (joinUrl.pathname !== '/join' || joinUrl.searchParams.get('code') !== classCode) throw Error('The copied class link does not open learner joining with the class code.');
    await axe(s.p, 'Invite learners', A11Y_FOUND);
    await s.p.keyboard.press('Escape');
    await s.p.click('nav.tabs button:has-text("Learners")');
    await see(s.p, 'text=Mia Chan', 'the learners list');
    await axe(s.p, 'Class', A11Y_FOUND);
    const classPictureFolder = await s.p.evaluate(async classId=>{
      const canvas=document.createElement('canvas');canvas.width=2;canvas.height=2;
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      const {uploadPicture}=await import('/src/editor/PackNode.tsx');
      await uploadPicture(classId,new File([blob],'Class chart.png',{type:'image/png'}));
      const fs=JSON.parse(localStorage.getItem('mockfs'));
      return Object.entries(fs).filter(([key,value])=>key.startsWith('users/teacher1/archive/')&&value.name==='Class chart').map(([,value])=>value.folder);
    },s.demo.classId);
    if(!classPictureFolder.includes('Classes/Demo class'))throw Error('A class picture was not saved in its Resources folder.');
    await s.p.locator('.lr-list li', { hasText: 'Mia Chan' }).getByRole('button', { name: /^More/ }).click();
    const [learnerTab] = await Promise.all([s.ctx.waitForEvent('page'), s.p.getByRole('menuitem', { name: 'See ELT Suite as Mia' }).click()]);
    await see(learnerTab, '.proxy-bar:has-text("Viewing as Mia Chan")', 'the student view in its own tab');
    await see(learnerTab, 'text=Demo class', 'the student class in the view-as tab');
    await learnerTab.goto(`${BASE}/learn/${s.demo.itemId}`);
    await see(learnerTab, 'nav[aria-label="Tasks"] .task-pick', 'the learner task list on a laptop');
    const laptopPanels=await learnerTab.locator('.lesson-layout.learner').evaluate(el=>{const nav=el.querySelector('.task-list').getBoundingClientRect(),center=el.querySelector('.center-col').getBoundingClientRect();return {top:Math.abs(nav.top-center.top),overflow:document.documentElement.scrollWidth>innerWidth+2};});
    if(laptopPanels.top>12||laptopPanels.overflow)throw Error('Learner task list and lesson are misaligned on a laptop.');
    await learnerTab.setViewportSize({width:390,height:844});
    await see(learnerTab, '.mobile-task-toggle', 'the collapsed learner task list on a phone');
    const taskToggle=learnerTab.locator('.mobile-task-toggle');
    if(await taskToggle.getAttribute('aria-expanded')!=='false'||await learnerTab.locator('nav[aria-label="Tasks"]').isVisible())throw Error('Learner tasks should start collapsed on a phone.');
    const compact=await taskToggle.evaluate(el=>({height:el.getBoundingClientRect().height,overflow:document.documentElement.scrollWidth>innerWidth+2}));
    if(compact.height>60||compact.overflow)throw Error('The mobile task control is too tall or overflows the phone screen.');
    await taskToggle.click();
    await see(learnerTab, 'nav[aria-label="Tasks"] .task-pick', 'the expanded learner task list on a phone');
    if(await taskToggle.getAttribute('aria-expanded')!=='true')throw Error('The mobile task list did not expand.');
    await learnerTab.close();
    await s.p.evaluate(() => { sessionStorage.removeItem('mockuid'); localStorage.removeItem('mockuid'); });
    await s.p.goto(joinLink);
    await see(s.p, 'h1:has-text("Hello. Who are you?")', 'learner joining from the copied link');
    if (!(await s.p.locator('.jn-step').innerText()).includes(classCode)) throw Error('The class code was not filled in for the learner.');
    await s.p.getByRole('textbox', { name: 'Your name' }).fill('Mia Chan');
    const mia = s.demo.pins.find((entry) => entry.name === 'Mia Chan');
    if (!mia?.pin) throw Error('The demo learner PIN was not available.');
    await s.p.getByLabel('PIN digit 1').fill(mia.pin);
    await s.p.getByRole('button', { name: 'Join', exact: true }).click();
    await see(s.p, 'text=Demo class', 'the class after the learner joins');
    return s;
  },
  'Joining: teachers are told to add names first, and the join form shows every box and says what is missing': async (b) => {
    const s = await session(b);
    // A class with no learners yet.
    await s.p.evaluate((id) => {
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      const { classCode, ...rest } = fs[`classes/${id}`];
      fs['classes/empty-class'] = { ...rest, name: 'Empty class', classCode: 'EMP-101', learnerCount: 0 };
      fs['classCodes/EMP-101'] = { classId: 'empty-class', className: 'Empty class', teacherId: 'teacher1', roster: [] };
      localStorage.setItem('mockfs', JSON.stringify(fs));
    }, s.demo.classId);
    await s.p.goto(`${BASE}/`);
    const step = s.p.locator('.gs-step', { hasText: 'Add your learners' });
    await s.p.getByRole('button', { name: 'All steps', exact: true }).click({ timeout: 30000 });
    await step.waitFor({ timeout: 30000 });
    if (await s.p.getByText('They join with the class code').count()) throw Error('Get started still says learners join with only the class code.');
    await step.click();
    await s.p.waitForURL(/\/class\/empty-class\?tab=learners&add=1/);
    const box = s.p.getByRole('dialog', { name: 'Add learners', exact: true }).locator('textarea');
    await box.waitFor();
    await s.p.waitForFunction(() => document.activeElement?.matches('#lr-add textarea'), null, { timeout: 5000 });
    await s.p.goto(`${BASE}/class/empty-class`);
    // An empty class says what to do first: names, then a lesson. Invite learners says names come first too.
    const firstSteps = s.p.getByRole('region', { name: 'What to do first' });
    await firstSteps.getByText('Add your learners’ names and each one gets a PIN.', { exact: false }).waitFor();
    await firstSteps.getByRole('button', { name: 'Make a lesson', exact: true }).waitFor();
    await s.p.locator('.cw-code').click();
    await s.p.getByRole('dialog', { name: 'Invite learners', exact: true }).getByText('Add your learners’ names first', { exact: false }).waitFor();
    await s.p.getByRole('button', { name: 'Show the QR code' }).click();
    const projector = s.p.getByRole('dialog', { name: 'Invite learners to Empty class' });
    await projector.getByText('Add your learners’ names', { exact: false }).waitFor();
    // Shown to the room: the address in full for anyone who can’t scan, and it reads in the dark theme too.
    await projector.getByText(`Or go to ${BASE.replace(/^https?:\/\//, '')}/join and type this code`).waitFor();
    await s.p.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
    const faint = await projector.evaluate((box) => [...box.querySelectorAll('button, p, h1, strong')].filter((el) => { const n = (c) => (c.match(/[\d.]+/g) ?? []).map(Number), lum = ([r, g, b]) => [r, g, b].map((v) => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((t, v, i) => t + v * [0.2126, 0.7152, 0.0722][i], 0); let bg = el; while (bg.parentElement && n(getComputedStyle(bg).backgroundColor)[3] === 0) bg = bg.parentElement; const [a, b] = [lum(n(getComputedStyle(el).color)), lum(n(getComputedStyle(bg).backgroundColor))].sort((x, y) => y - x); return (a + 0.05) / (b + 0.05) < 4.5; }).map((el) => el.innerText));
    if (faint.length) throw Error('The big Code screen can’t be read in the dark theme: ' + faint.join(' | '));
    await s.p.evaluate(() => { delete document.documentElement.dataset.theme; });
    await projector.getByRole('button', { name: 'Close learner invitation' }).click();
    await firstSteps.getByRole('button', { name: 'Add learners', exact: true }).click();
    await box.waitFor();
    await axe(s.p, 'Class with no learners', A11Y_FOUND);
    // The learner's side.
    await s.p.evaluate(() => { sessionStorage.removeItem('mockuid'); localStorage.removeItem('mockuid'); });
    await s.p.setViewportSize({ width: 390, height: 844 });
    await s.p.goto(`${BASE}/join`);
    // The code first, then who you are: each step says what is missing.
    const join = s.p.getByRole('button', { name: 'Join', exact: true }), codeBox = s.p.getByLabel('Your code');
    await codeBox.waitFor({ timeout: 30000 });
    if (!await codeBox.evaluate((el) => el === document.activeElement)) throw Error('The code should be ready to type in.');
    await s.p.getByRole('button', { name: 'Next', exact: true }).click();
    await s.p.getByText('Type the code first.', { exact: true }).waitFor();
    await axe(s.p, 'Joining, the code', A11Y_FOUND);
    await codeBox.fill('ZZZ-999');
    for (const label of ['Your name', 'PIN digit 1', 'PIN digit 4']) { await s.p.getByLabel(label).waitFor(); if (!await s.p.getByLabel(label).isVisible()) throw Error(`The join form hides “${label}” at the start.`); }
    await join.click();
    for (const words of ['Type your name.', 'Type the 4 numbers of your PIN.']) await s.p.getByText(words, { exact: true }).waitFor();
    if (!await s.p.getByLabel('Your name').evaluate((el) => el === document.activeElement)) throw Error('The first missing box should be ready to type in.');
    await axe(s.p, 'Join form, missing boxes', A11Y_FOUND);
    // A wrong code, a wrong name and a wrong PIN all get the same words.
    const code = await s.p.evaluate((id) => JSON.parse(localStorage.getItem('mockfs'))[`classes/${id}`].classCode, s.demo.classId);
    const said = [];
    for (const [c, name, pin] of [['ZZZ-999', 'Mia Chan', '1234'], [code, 'Nobody Here', '1234'], [code, 'Mia Chan', '0000']]) {
      await s.p.goto(`${BASE}/join`);
      await codeBox.fill(c);
      await s.p.getByLabel('Your name').fill(name);
      await s.p.getByLabel('PIN digit 1').fill(pin);
      await join.click();
      said.push(await s.p.getByRole('alert').innerText());
    }
    if (new Set(said).size !== 1 || !said[0].includes('Your teacher needs to add your name first')) throw Error('The join form should say the same thing whichever part is wrong: ' + said.join(' | '));
    // Six numbers join a live lesson or a game: a code that is there says its own reason, and only a code that isn't says so.
    await s.p.goto(`${BASE}/join`);
    await codeBox.fill('482193');
    await s.p.getByLabel('Your name').fill('Mo');
    await join.click();
    await s.p.getByRole('alert').getByText('We couldn’t find that code.', { exact: false }).waitFor();
    await s.p.evaluate(async () => { const f = await import('/test/mock/firestore.ts'); await f.setDoc(f.doc({}, 'quizCodes/482193'), { runId: 'full-game' }); await f.setDoc(f.doc({}, 'quizRuns/full-game'), { status: 'lobby', guests: true, code: '482193', players: 100000 }); });
    await join.click();
    await s.p.getByRole('alert').getByText('This game is full.', { exact: true }).waitFor();
    return s;
  },
  'Live bar on a phone: it never covers a control or the task, on any task, and the start page keeps its bar clear': async (b) => {
    const s = await session(b);
    await s.p.evaluate(({ classId, itemId }) => {
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      fs[`classes/${classId}/live/state`] = { teaching: true, itemId, taskId: '', teacherName: 'Arda', timer: { endsAt: Date.now() + 600000, total: 600000 }, picked: null };
      localStorage.setItem('mockfs', JSON.stringify(fs));
    }, s.demo);
    await s.p.goto(`${BASE}/dev.html?as=Mia`);
    await s.p.waitForFunction(() => { if (!window.__mockDone) return false; return !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')); });
    await s.p.setViewportSize({ width: 390, height: 844 });
    await s.p.goto(`${BASE}/`);
    await see(s.p, '.lh-hero', 'the learner’s start page', 30000);
    await s.p.keyboard.press('Escape');
    const start = await s.p.evaluate(() => {
      const card = document.querySelector('.lh-hero').getBoundingClientRect();
      const over = [...document.querySelectorAll('.topbar :is(a, button)')].filter((el) => el.getClientRects().length && el.getBoundingClientRect().bottom > card.top).map((el) => el.outerHTML.slice(0, 80));
      const unnamed = [...document.querySelectorAll('.topbar a')].filter((el) => el.getClientRects().length && !(el.getAttribute('aria-label') || el.innerText.trim())).length;
      return { over, unnamed };
    });
    if (start.over.length || start.unnamed) throw Error('The start page’s bar lies on the class card, or a link has no name: ' + JSON.stringify(start));
    // The greeting and the class’s name are on the card under its picture, never cut off by it.
    const hello = await s.p.evaluate(() => { const card = document.querySelector('.lh-hero').getBoundingClientRect(), words = document.querySelector('.lh-hello').getBoundingClientRect(); return { card: Math.round(card.bottom), words: Math.round(words.bottom), high: Math.round(words.height) }; });
    if (hello.high < 40 || hello.words > hello.card + 1) throw Error('The class card cuts off the greeting on a phone: ' + JSON.stringify(hello));
    // Settings, for a learner: their picture (with Sign out) is on the screen, and Messages is there once.
    await s.p.goto(`${BASE}/settings`); await see(s.p, '.stg-place', 'the learner’s settings', 30000);
    const bar = await s.p.evaluate(() => { const shown = (el) => el.getClientRects().length > 0; return { me: Math.round(document.querySelector('.topbar .account-anchor').getBoundingClientRect().right), messages: [...document.querySelectorAll('.topbar :is(a, button)')].filter((el) => shown(el) && /^Messages/.test(el.getAttribute('aria-label') ?? '')).length }; });
    if (bar.me > 390 || bar.messages !== 1) throw Error('The bar of a learner’s Settings doesn’t fit a phone: ' + JSON.stringify(bar));
    // Spelling is a learner's own (their group Writing). Nothing else from the teachers' group Teaching is here.
    if (await s.p.locator('.set-sec[data-group="teaching"]:not([data-title="Spelling"])').count()) throw Error('A learner’s Settings has a setting for teaching');
    // Every kind of activity, each a task of one lesson.
    await s.p.evaluate(async ({ classId, itemId }) => {
      const { ACTIVITY_KINDS } = await import('/src/communicative/model.ts'), { newCommunicativeActivity: newActivity } = await import('/src/communicative/ActivityEditor.tsx');
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      fs[`classes/${classId}/items/all-activities`] = { ...fs[`classes/${classId}/items/${itemId}`], title: 'Every activity', taskCount: ACTIVITY_KINDS.length };
      ACTIVITY_KINDS.forEach((kind, order) => { fs[`classes/${classId}/items/all-activities/tasks/act-${kind}`] = { kind: 'task', title: `Activity ${kind}`, instructions: '', hidden: false, locked: false, order, content: { type: 'doc', content: [newActivity(kind)] } }; });
      localStorage.setItem('mockfs', JSON.stringify(fs));
    }, s.demo);
    for (const id of [s.demo.itemId, s.demo.packId, 'all-activities']) {
      await s.p.evaluate(({ classId, id }) => {
        const fs = JSON.parse(localStorage.getItem('mockfs'));
        fs[`classes/${classId}/live/state`].itemId = id;
        localStorage.setItem('mockfs', JSON.stringify(fs));
      }, { classId: s.demo.classId, id });
      await s.p.goto(`${BASE}/learn/${id}`);
      await see(s.p, '.live-float .signal-bar', 'the live bar', 30000);
      for (let i = 0; i < 60; i++) {
        await see(s.p, '.frame-foot', 'the task’s bottom row');
        const wrong = await s.p.evaluate(async () => {
          const bar = document.querySelector('.live-float'), foot = document.querySelector('.frame-foot'), out = [];
          const scroller = document.scrollingElement;
          // A picture that comes in late makes the page longer: measure once the page has kept its height for a while.
          for (let high = -1, same = 0, tries = 0; same < 4 && tries < 60; tries++) {
            const loading = [...document.querySelectorAll('.frame-body img')].some((x) => !x.complete);
            same = !loading && scroller.scrollHeight === high ? same + 1 : 0; high = scroller.scrollHeight;
            await new Promise((r) => setTimeout(r, 50));
          }
          const meet = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
          for (const at of [0, 1e6]) {
            for (const el of [scroller, document.body]) el.scrollTop = at;
            await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
            const r = bar.getBoundingClientRect();
            if (r.bottom > innerHeight + 1 || r.top < 0) out.push('the live bar is off the screen');
            if (meet(r, foot.getBoundingClientRect())) out.push('the live bar covers the bottom row');
          }
          // Scrolled to the end, everything in the task is clear of both rows.
          const r = bar.getBoundingClientRect(), f = foot.getBoundingClientRect();
          for (const el of document.querySelectorAll('.frame-body :is(button, input, textarea, a, p)')) {
            const x = el.getBoundingClientRect();
            if (x.width > 2 && x.height > 2 && getComputedStyle(el).position !== 'absolute' && (meet(x, r) || meet(x, f))) { out.push('covered: ' + el.outerHTML.slice(0, 90)); break; }
          }
          return out;
        });
        const title = await s.p.locator('.task-title').innerText();
        if (wrong.length) throw Error(`“${title}”: ${wrong.join('; ')}`);
        const next = s.p.locator('.foot-next');
        if (!await next.count() || await next.isDisabled()) break;
        await next.click();
        await s.p.waitForFunction((t) => { const h = document.querySelector('.task-title'); return h && h.textContent !== t; }, title);
      }
    }
    // With the keyboard open both rows stop floating.
    const open = await s.p.evaluate(() => { document.documentElement.toggleAttribute('data-keyboard', true); const out = ['.live-float', '.frame-foot'].map((q) => getComputedStyle(document.querySelector(q)).position); document.documentElement.toggleAttribute('data-keyboard', false); return out; });
    if (open.some((x) => x !== 'static')) throw Error('With the keyboard open the bottom rows should not float: ' + open);
    await axe(s.p, 'Live lesson on a phone', A11Y_FOUND);
    return s;
  },
  'The end of a lesson: Finish shows what is done and still to do, waits for saving, and stays away while the teacher leads': async (b) => {
    const s = await session(b, { as: 'Mia' });
    const text = (t) => ({ type: 'paragraph', content: [{ type: 'text', text: t }] });
    const gap = (id) => ({ type: 'paragraph', content: [{ type: 'text', text: 'She ' }, { type: 'gap', attrs: { id } }, { type: 'text', text: ' here.' }] });
    await s.p.evaluate(({ classId, itemId, tasks }) => {
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      const base = fs[`classes/${classId}/items/${itemId}`];
      const add = (id, item, list) => {
        fs[`classes/${classId}/items/${id}`] = { ...base, title: 'Ending check', hidden: false, locked: false, taskCount: list.length, ...item };
        list.forEach((t, order) => {
          fs[`classes/${classId}/items/${id}/tasks/${id}-${t.id}`] = { kind: 'task', instructions: '', hidden: false, locked: false, order, ...t, id: undefined };
          fs[`classes/${classId}/items/${id}/tasks/${id}-${t.id}/private/key`] = { [t.id]: { kind: 'gap', answers: ['lives'] } };
        });
      };
      add('end-lesson', { type: 'lesson' }, tasks);
      add('end-one', { type: 'homework' }, [tasks[1]]);
      add('end-exam', { type: 'exam', exam: { minutes: null } }, [tasks[1]]);
      localStorage.setItem('mockfs', JSON.stringify(fs));
    }, { ...s.demo, tasks: [{ id: 'read', title: 'Just read', content: { type: 'doc', content: [text('Read this.')] } }, { id: 'g1', title: 'First gap', content: { type: 'doc', content: [gap('g1')] } }, { id: 'g2', title: 'Second gap', content: { type: 'doc', content: [gap('g2')] } }] });
    const finish = s.p.getByRole('button', { name: 'Finish', exact: true });
    await s.p.goto(`${BASE}/learn/end-lesson`);
    await see(s.p, '.task-title:has-text("Just read")', 'the first task', 30000);
    if (await finish.count()) throw Error('Finish belongs on the last task only.');
    await s.p.goto(`${BASE}/learn/end-lesson?task=end-lesson-g2`);
    await see(s.p, '.task-title:has-text("Second gap")', 'the last task', 30000);
    await s.p.locator('.frame-body input').first().fill('lives');
    // No connection: it must not say the lesson is done.
    await s.ctx.setOffline(true);
    await s.p.locator('.frame-body input').first().fill('lives ');
    await finish.click();
    await s.p.getByRole('heading', { name: 'Your last answers aren’t saved yet' }).waitFor();
    await s.ctx.setOffline(false);
    await s.p.getByRole('heading', { name: 'You’ve reached the end, Mia' }).waitFor({ timeout: 15000 });
    await s.p.getByText('0 of 2 tasks are done.', { exact: false }).waitFor();
    const todo = s.p.locator('.le-todo');
    if (await todo.getByText('Just read').count()) throw Error('A task with nothing to answer is not missing work.');
    if (await todo.getByRole('link').count() !== 2 || !await todo.getByRole('link', { name: /Second gap.*Ready to check/ }).count() || !await todo.getByRole('link', { name: /First gap.*Not started/ }).count()) throw Error('The end screen lists the wrong tasks: ' + await todo.innerText());
    await axe(s.p, 'End of a lesson', A11Y_FOUND);
    await todo.getByRole('link', { name: /First gap/ }).click();
    await see(s.p, '.task-title:has-text("First gap")', 'the task opened from the end screen');
    if (!await s.p.locator('.frame-body input').first().isEnabled()) throw Error('Finishing must not lock a task.');
    // Everything checked.
    await s.p.evaluate((d) => {
      const fs = JSON.parse(localStorage.getItem('mockfs')), uid = sessionStorage.getItem('mockuid');
      for (const g of ['g1', 'g2']) fs[`classes/${d.classId}/answers/end-lesson-${g}_${uid}`] = { learnerUid: uid, learnerId: fs['users/' + uid].learnerId, itemId: 'end-lesson', taskId: 'end-lesson-' + g, responses: { [g]: 'lives' }, checked: true };
      localStorage.setItem('mockfs', JSON.stringify(fs));
    }, s.demo);
    await s.p.goto(`${BASE}/learn/end-lesson?task=end-lesson-g2`);
    await finish.click({ timeout: 30000 });
    await s.p.getByRole('heading', { name: 'Well done, Mia' }).waitFor();
    await s.p.getByText('All 2 tasks are done.', { exact: false }).waitFor();
    // A teacher who is leading: no Finish, and the end screen gives way to the lesson.
    const live = (patch) => s.p.evaluate(({ classId, patch }) => { const fs = JSON.parse(localStorage.getItem('mockfs')); fs[`classes/${classId}/live/state`] = { itemId: 'end-lesson', taskId: 'end-lesson-g2', teacherName: 'Arda', ...patch }; localStorage.setItem('mockfs', JSON.stringify(fs)); }, { classId: s.demo.classId, patch });
    await live({ teaching: true, sync: true });
    await s.p.goto(`${BASE}/learn/end-lesson?end=1`);
    await see(s.p, '.sync-banner', 'the lesson the teacher is leading', 30000);
    if (await finish.count() || await s.p.locator('.le').count()) throw Error('Finish must stay away while the teacher is leading.');
    await live({ teaching: false, sync: false });
    await s.p.reload();
    await s.p.goto(`${BASE}/learn/end-lesson?task=end-lesson-g2`);
    await finish.waitFor({ timeout: 30000 });
    // Self-practice (homework set before) with one task, then an exam made before, which has its own hand-in.
    await s.p.goto(`${BASE}/learn/end-one`);
    await finish.click({ timeout: 30000 });
    await s.p.getByText('Your task isn’t done yet.', { exact: false }).waitFor();
    await s.p.getByRole('link', { name: 'Back to my class' }).click();
    await see(s.p, '.lh', 'the class after Back to my class');
    await s.p.goto(`${BASE}/learn/end-exam`);
    await see(s.p, '.exam-start', 'the exam', 30000);
    if (await finish.count()) throw Error('An exam keeps its own hand-in.');
    return s;
  },
  'Locked task title stays visible without its content': async (b) => {
    const s = await session(b);
    await s.p.evaluate(({ classId, itemId }) => {
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      const root = `classes/${classId}/items/${itemId}`;
      fs[`${root}/tasks/locked-activity`] = {
        kind: 'task', title: 'Coming up next', instructions: 'Private teacher material',
        content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Not yet released' }] }] },
        order: 1, hidden: false, locked: false,
      };
      localStorage.setItem('mockfs', JSON.stringify(fs));
    }, s.demo);
    await s.p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);
    const row = s.p.locator('.task-list .task-row').filter({ hasText: 'Coming up next' });
    await row.hover();
    await row.locator('button[aria-label="Lock"]').click();
    await s.p.waitForFunction(({ classId, itemId }) => JSON.parse(localStorage.getItem('mockfs'))[`classes/${classId}/items/${itemId}`]?.lockedTaskOutlines?.some(t => t.id === 'locked-activity'), s.demo);
    await s.p.goto(`${BASE}/class/${s.demo.classId}`);
    await s.p.click('nav.tabs button:has-text("Learners")');
    await s.p.locator('.lr-list li', { hasText: 'Mia Chan' }).getByRole('button', { name: /^More/ }).click();
    const [learnerTab] = await Promise.all([s.ctx.waitForEvent('page'), s.p.getByRole('menuitem', { name: 'See ELT Suite as Mia' }).click()]);
    await see(learnerTab, 'text=Demo class', 'the learner session');
    await learnerTab.goto(`${BASE}/learn/${s.demo.itemId}`);
    await see(learnerTab, 'nav[aria-label="Tasks"] .task-pick.is-locked:has-text("Coming up next")', 'the locked task title');
    if (await learnerTab.getByText('Not yet released').count()) throw Error('Locked task content leaked into the learner lesson.');
    if (!(await learnerTab.locator('nav[aria-label="Tasks"] .task-pick.is-locked').isDisabled())) throw Error('The locked task can be opened.');
    await learnerTab.close();
    return s;
  },
  'Lesson: diagram with a gap stays': async (b) => {
    const s = await session(b);
    // Isolate diagram editing from the demo's nested card editors.
    await s.p.evaluate(({classId,itemId})=>{const fs=JSON.parse(localStorage.getItem('mockfs'));const root='classes/'+classId+'/items/'+itemId+'/tasks/';for(const path of Object.keys(fs))if(path.startsWith(root))delete fs[path];fs[root+'diagram-fixture']={kind:'task',title:'Diagram practice',instructions:'Complete the diagram.',content:{type:'doc',content:[{type:'paragraph'}]},order:0,hidden:false,locked:false};localStorage.setItem('mockfs',JSON.stringify(fs));},s.demo);
    await s.p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);
    const editor = s.p.locator('.task-editor .ProseMirror').first();
    await see(s.p, '.task-editor .ProseMirror', 'the lesson editor');
    // A save veil briefly dims the toolbar; sample contrast only once the
    // ordinary editable screen is visible to the teacher.
    await s.p.locator('.frame-veil').waitFor({ state: 'hidden' });
    await axe(s.p, 'Lesson editor', A11Y_FOUND);
    await s.p.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
    await axe(s.p, 'Lesson editor dark', A11Y_FOUND);
    await s.p.evaluate(() => { document.documentElement.dataset.theme = 'light'; });
    // The demo contains editable draw-cards. Ctrl+End does not leave a card on macOS:
    // use the browser platform's document-end shortcut so this is a top-level diagram.
    const endKey = await s.p.evaluate(() => navigator.platform.startsWith('Mac') ? 'Meta+ArrowDown' : 'Control+End');
    await editor.click();
    await editor.press(endKey);
    await slash(s.p, 'Flow chart');
    if (!(await count(s.p, '.dg-node'))) {
      await editor.click();
      await editor.press(endKey);
      await slash(s.p, 'Flow chart');
    }
    await see(s.p, '.dg-node', 'the diagram in the editor');
    const diagramId = await editor.evaluate(el => el.editor.getJSON().content.find(n => n.type === 'diagram')?.attrs.id);
    if (!diagramId) throw new Error('The diagram was not inserted at the task’s top level');
    await s.p.locator('.dg-node .dg-cell-body p').nth(1).click();
    await s.p.keyboard.press('End');
    await s.p.keyboard.type(' and ');
    await slash(s.p, 'Gap fill');
    const answers = s.p.getByRole('textbox', { name: 'Right answers, separated by |', exact: true });
    await answers.fill('coffee');
    await answers.press('Enter');
    const original = await editor.evaluate((el, id) => el.editor.getJSON().content.find(n => n.attrs?.id === id), diagramId);
    const gaps = [];
    const visit = n => { if (n.type === 'gap') gaps.push(n); (n.content ?? []).forEach(visit); };
    visit(original);
    if (gaps.length !== 1 || gaps[0].attrs.answers[0] !== 'coffee') throw new Error('The accepted answer is not saved inside the diagram');
    const gapId = gaps[0].attrs.id;
    await s.p.waitForFunction(({ diagramId, gapId }) => {
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      return Object.entries(fs).some(([path, value]) => value.content?.content?.some(n => n.type === 'diagram' && n.attrs.id === diagramId) && fs[path + '/private/key']?.[gapId]?.answers?.includes('coffee'));
    }, { diagramId, gapId });
    await s.p.reload();
    await see(s.p, '.dg-node', 'the diagram after reloading');
    await s.p.waitForFunction(({ diagramId, original }) => {
      const editor = document.querySelector('.task-editor .ProseMirror')?.editor;
      return JSON.stringify(editor?.getJSON().content.find(n => n.attrs?.id === diagramId)) === original;
    }, { diagramId, original: JSON.stringify(original) });
    await s.p.keyboard.press('Control+Shift+P');
    const gap = s.p.locator(`.dg [data-qid="${gapId}"] input`);
    await gap.waitFor({ state: 'visible' });
    await gap.fill('coffee');
    for (const style of ['young', 'adult']) {
      await s.p.evaluate(async ({ classId, style }) => {
        const { getClass, updateClass } = await import('/src/lib/classes.ts');
        await updateClass(await getClass(classId), { lessonStyle: style });
      }, { classId: s.demo.classId, style });
      await see(s.p, `.task-frame[data-lesson-style="${style}"] .dg [data-qid="${gapId}"] input`, 'the nested gap after changing lesson style');
      if (await gap.inputValue() !== 'coffee') throw new Error('Changing lesson style reset the nested answer');
    }
    await s.p.getByRole('button', { name: 'Check answers', exact: true }).click();
    await see(s.p, '.dg .gap-result .ans.right:has-text("coffee")', 'the nested answer scored correctly in learner preview');
    return s;
  },
  'Files: every kind opens': async (b) => {
    const s = await session(b);
    for (const [label, sel] of [['Collab document', '.ProseMirror'], ['Flashcards', 'text=No cards yet. Add your first words.'], ['Reading Journal', 'text=CITATION STYLE']]) {
      const tab = await newFile(s, label);
      await see(tab, sel, `a new ${label}`);
      await tab.close();
    }
    // My Files opens on Home; the files themselves are ?show=files (old /archive links keep their options).
    await s.p.goto(`${BASE}/archive?show=files`);
    await see(s.p, '.ma-card', 'the files in Files');
    await axe(s.p, 'Files', A11Y_FOUND);
    // Opening a file again, with a double click, in this tab.
    await s.p.locator('.ma-files .ma-card:has-text("flashcards")').first().dblclick();
    await see(s.p, 'text=No cards yet. Add your first words.', 'flashcards opened from Files');
    return s;
  },
  'Flashcards in Classes and lessons: the teacher chooses the ways and who, and sees each learner': async (b) => {
    const s = await session(b);
    const f = await newFile(s, 'Flashcards');
    await f.getByRole('button', { name: /^Paste a list/ }).click();
    await f.getByLabel('Cards to import').fill('take off\tleave the ground\nlook after\ttake care of\nput off\tdelay\ngive up\tstop trying');
    await f.waitForTimeout(300);
    await f.getByRole('button', { name: 'Add 4 cards', exact: true }).click();
    await see(f, '.fl-row[data-card] >> nth=3', 'the cards in the set');
    await f.close();
    // Classes: a flashcard set is self-practice.
    await s.p.goto(`${BASE}/class/${s.demo.classId}`);
    await s.p.getByRole('button', { name: 'Add', exact: true }).click();
    await s.p.getByRole('menuitem', { name: 'Self-practice', exact: true }).click();
    await s.p.getByRole('radio', { name: /^Flashcards/ }).click();
    await see(s.p, '.deck-pick-b', 'the teacher’s flashcard sets');
    await s.p.locator('.deck-pick-b').first().click();
    await see(s.p, '.deck-head:has-text("4 cards")', 'the set brought in');
    const matchWay = s.p.getByRole('button', { name: 'Match', exact: true }); if (await matchWay.getAttribute('aria-pressed') !== 'true') throw Error('Match should be on to start with.'); await matchWay.click(); await s.p.getByRole('button', { name: 'Learn', exact: true }).click();
    await s.p.getByRole('button', { name: /^Play with/ }).click(); await s.p.getByRole('option', { name: 'Pairs or groups', exact: true }).click();
    await axe(s.p, 'Add flashcards to a class', A11Y_FOUND);
    if (process.env.DECK_SHOTS) await s.p.screenshot({ path: process.env.DECK_SHOTS + '/add.png', fullPage: true });
    await s.p.getByRole('button', { name: 'Add self-practice', exact: true }).click();
    await s.p.locator('.cw-row .title', { hasText: 'Untitled flashcards' }).first().click();
    // Pairs and groups share a device and aren't saved to any learner (SOW-003), so the progress view
    // says so instead of waiting for learners to appear.
    await see(s.p, 'text=Pairs and groups aren’t shown here', 'the teacher’s progress view');
    const itemId = new URL(s.p.url()).pathname.split('/').at(-1);
    const item = await s.p.evaluate(({ c, i }) => JSON.parse(localStorage.getItem('mockfs'))[`classes/${c}/items/${i}`], { c: s.demo.classId, i: itemId });
    if (item?.type !== 'flashcards' || item.deck?.cards?.length !== 4 || item.deckUse?.who !== 'groups' || item.deckUse.ways.join() !== 'flashcards') throw Error('The flashcard item did not keep the set and the teacher’s choices: ' + JSON.stringify(item?.deckUse));
    await axe(s.p, 'Flashcard item, teacher', A11Y_FOUND);
    if (process.env.DECK_SHOTS) await s.p.screenshot({ path: process.env.DECK_SHOTS + '/teacher.png' });
    // A learner gets only the way the teacher chose, with the group instruction. A pair or group
    // shares one device, so their practice is not saved to the learner signed in on it (SOW-003).
    const asMia = async () => {
      const page = await s.ctx.newPage();
      await page.goto(`${BASE}/dev.html?as=Mia`);
      await page.waitForFunction(() => !!window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')));
      await page.goto(`${BASE}/learn/${itemId}`);
      return page;
    };
    const sortAll = async (page) => {
      for (let n = 0; n < 4; n++) {
        await page.getByRole('button', { name: n % 2 ? /Still learning/ : /I know it/ }).click();
        // The card leaves, then the next one comes up: wait for it (or the end), not a fixed time.
        await page.waitForFunction((n) => !document.querySelector('.st-sort') || document.querySelector('.st-sort .fs-pos')?.textContent?.startsWith(`${n + 2} /`), n);
      }
      await see(page, 'text=You went through every card', 'the end of the cards');
    };
    const savedOf = (page) => page.evaluate(({ c, i }) => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).find(([k]) => k.startsWith(`classes/${c}/deckProgress/i_${i}_`))?.[1], { c: s.demo.classId, i: itemId });
    const asTeacher = async () => {
      await s.p.goto(`${BASE}/dev.html?as=teacher`);
      await s.p.waitForFunction(() => !!window.__mockDone && sessionStorage.getItem('mockuid') === 'teacher1');
      await s.p.goto(`${BASE}/class/${s.demo.classId}/lesson/${itemId}`);
    };
    let learner = await asMia();
    await see(learner, 'text=Work with your partner or group on one device', 'the group instruction');
    await see(learner, '.st-sort-b.know', 'the flashcards straight away, as the only way chosen');
    await axe(learner, 'Flashcard item, learner', A11Y_FOUND);
    if (process.env.DECK_SHOTS) await learner.screenshot({ path: process.env.DECK_SHOTS + '/learner.png' });
    await sortAll(learner);
    if (Object.keys((await savedOf(learner))?.cards ?? {}).length) throw Error('A pair’s practice was saved to the learner signed in on the device.');
    await learner.close();
    // The teacher sets the cards for individual learners: now each learner's own progress is saved in the class.
    await asTeacher();
    // How it's used is in the pane at the right, and each change is kept as it is made.
    await s.p.getByRole('button', { name: /^Play with/ }).click(); await s.p.getByRole('option', { name: 'Individual learners', exact: true }).click();
    await s.p.waitForFunction(({ c, i }) => JSON.parse(localStorage.getItem('mockfs'))[`classes/${c}/items/${i}`].deckUse.who === 'individual', { c: s.demo.classId, i: itemId });
    learner = await asMia();
    await sortAll(learner);
    const saved = await savedOf(learner);
    if (!saved || saved.deckKey !== 'i_' + itemId || Object.keys(saved.cards ?? {}).length !== 4) throw Error('The learner’s progress was not saved in the class.');
    if (!saved.firstAt || !saved.lastAt || !saved.modes?.flashcards) throw Error('When the learner opened the set, and the way they used, were not saved: ' + JSON.stringify({ firstAt: saved.firstAt, lastAt: saved.lastAt, modes: saved.modes }));
    await learner.close();
    await asTeacher();
    // The teacher sees who opened it, how many cards each knows, how they answered, the ways used, and
    // who hasn't started. Two “I know it” taps are what Mia said she knows, not cards known (SOW-003:
    // a card is known when it is answered right twice).
    const mia = s.p.locator('.deck-table tbody tr', { hasText: 'Mia' });
    await mia.waitFor().catch(async () => { throw Error("No row for Mia: " + await s.p.locator(".deck-results").first().innerText().catch(() => "nothing")); });
    if (!(await mia.first().innerText()).includes('0 of 4')) throw Error('Mia’s row does not show 0 of 4 known: ' + await mia.first().innerText());
    // A press on her row shows the rest: what she said she knows, and the ways she used.
    await mia.first().getByRole('button', { name: /^More about Mia/ }).click();
    const facts = s.p.locator('.deck-facts'), fact = async (k) => (await facts.locator('div', { has: s.p.locator(`dt:text-is("${k}")`) }).locator('dd').innerText()).trim();
    if (await fact('Said they know') !== '2 cards' || !(await fact('Ways used')).includes('Flashcards')) throw Error('Mia’s details do not show 2 cards she said she knows and Flashcards: ' + await facts.innerText());
    await see(s.p, '.deck-bar-t:has-text("has opened it")', 'how many have opened the set');
    await see(s.p, '.deck-row-none:has-text("Not opened yet")', 'who hasn’t started');
    if (await s.p.locator('.deck-row-none', { hasText: 'Mia' }).count()) throw Error('Mia is listed as not started');
    await axe(s.p, 'Flashcard progress, teacher', A11Y_FOUND);
    if (process.env.DECK_SHOTS) await s.p.screenshot({ path: process.env.DECK_SHOTS + '/progress.png' });
    // A lesson: the same set as an element, with the same choices.
    await s.p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);
    const editor = s.p.locator('.task-editor .ProseMirror').first();
    await see(s.p, '.task-editor .ProseMirror', 'the lesson editor');
    await s.p.locator('.frame-veil').waitFor({ state: 'hidden' });
    const endKey = await s.p.evaluate(() => navigator.platform.startsWith('Mac') ? 'Meta+ArrowDown' : 'Control+End');
    await editor.click();
    await editor.press(endKey);
    await slash(s.p, 'Flashcards');
    await see(s.p, '.deck-node .deck-pick-b', 'the set picker in the lesson');
    // A new set can be made right here: it is saved in Files and brought in.
    await s.p.locator('.deck-node').getByRole('radio', { name: 'Make a new set', exact: true }).click();
    await s.p.locator('.deck-node').getByLabel('Name of the set').fill('Weather words');
    await s.p.locator('.deck-node').getByLabel(/^Cards/).fill('sunny - lots of sun\nwindy, lots of wind\nfoggy\thard to see\nstormy = thunder and rain');
    if (process.env.DECK_SHOTS) await s.p.locator('.deck-node').screenshot({ path: process.env.DECK_SHOTS + '/make.png' });
    await s.p.locator('.deck-node').getByRole('button', { name: 'Make the set and bring it in', exact: true }).click();
    // With a set, its setup is in the edit window and the element shows what learners get.
    await elementSettings(s.p);
    await see(s.p, '.el-win .deck-head:has-text("Weather words"):has-text("4 cards")', 'the new set in the lesson');
    const made = await s.p.evaluate(() => { const fs = JSON.parse(localStorage.getItem('mockfs')); const set = Object.entries(fs).find(([k, v]) => /^sharedDocs\/[^/]+$/.test(k) && v.kind === 'flash' && v.title === 'Weather words'); return set ? Object.keys(fs).filter(k => k.startsWith(set[0] + '/cards/')).map(k => fs[k].f) : null; });
    if (!made || made.length !== 4 || !made.some(f => f.word === 'windy' && f.meaning === 'lots of wind') || !made.some(f => f.word === 'stormy' && f.meaning === 'thunder and rain')) throw Error('The new set was not saved in Files with its cards: ' + JSON.stringify(made));
    await s.p.locator('.el-win').getByRole('button', { name: /^Play with/ }).click(); await s.p.getByRole('option', { name: 'Whole class', exact: true }).click();
    const testWay = s.p.locator('.el-win').getByRole('button', { name: 'Test', exact: true }); if (await testWay.getAttribute('aria-pressed') !== 'true') await testWay.click();
    if (process.env.DECK_SHOTS) await s.p.locator('.deck-node').screenshot({ path: process.env.DECK_SHOTS + '/node.png' });
    const node = await editor.evaluate(el => el.editor.getJSON().content.find(n => n.type === 'flashDeck')?.attrs);
    if (node?.deck?.cards?.length !== 4 || node.deck.title !== 'Weather words' || node.use?.who !== 'class' || !node.use.ways.includes('test')) throw Error('The lesson element did not keep the set and choices: ' + JSON.stringify(node?.use));
    if (await s.p.locator('.el-win').getByRole('button', { name: 'As a learner', exact: true }).count()) throw Error('The flashcards’ window still has a preview button.');
    await see(s.p, '.deck-node .deck-grid .fc', 'the learner’s view of whole-class cards in the editor');
    await axe(s.p, 'Flashcards in a lesson', A11Y_FOUND);
    return s;
  },
  'New flashcards: Enter after the very first word leaves the cursor in the next row': async b => {
    const s = await session(b);
    const f = await newFile(s, 'Flashcards');
    await f.getByLabel('Type a word').click();
    for (const w of ['drought', 'humid', 'breeze']) { await f.keyboard.type(w, { delay: 60 }); await f.keyboard.press('Enter'); await f.waitForTimeout(400); }
    await see(f, '.fl-row[data-card] >> nth=2', 'three cards');
    for (const w of ['drought', 'humid', 'breeze']) await see(f, `.fl-row[data-card]:has-text("${w}")`, w);
    return s;
  },
  'A deleted task comes back: from the notice, with Ctrl+Z and from the Edit menu; a moved one goes back': async b => {
    const s = await session(b);
    const p = s.p;
    await p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);
    const picks = p.locator('.task-pick');
    await picks.nth(1).waitFor();
    const list = () => p.evaluate(() => JSON.stringify([...document.querySelectorAll('.task-pick')].map((x) => x.textContent)));
    const saved = () => p.evaluate(({ classId, itemId }) => { const at = `classes/${classId}/items/${itemId}/tasks/`, all = JSON.parse(localStorage.getItem('mockfs')); return JSON.stringify(Object.keys(all).filter((k) => k.startsWith(at)).sort().map((k) => [k, all[k]])); }, s.demo);
    // On its name: a row's buttons come up over its middle while it is pointed at.
    const NAME = { x: 40, y: 12 };
    const remove = async () => {
      await picks.nth(1).click({ position: NAME });
      await p.locator('.frame-inner .ProseMirror').first().waitFor();
      await picks.nth(1).focus();
      await p.keyboard.press('Delete');
      const d = p.getByRole('dialog').filter({ hasText: 'You can bring it back with Undo' });
      await d.waitFor();
      await d.getByRole('button', { name: 'Delete', exact: true }).click();
      await p.waitForFunction((n) => document.querySelectorAll('.task-pick').length < n, count);
    };
    const back = async (how) => { await p.waitForFunction((n) => document.querySelectorAll('.task-pick').length === n, count, { timeout: 10000 }).catch(() => { throw Error(`The task should come back ${how}.`); }); if (await list() !== before) throw Error(`The task came back ${how}, but not as it was.`); };
    await picks.nth(1).click({ position: NAME }); await p.waitForTimeout(500);
    const count = await picks.count(), before = await list(), docs = await saved();
    if (docs === '[]') throw Error('The test found no saved tasks to compare.');
    await remove();
    await p.getByRole('status').filter({ hasText: 'Deleted' }).getByRole('button', { name: 'Undo' }).click();
    await back('from the notice');
    if (await saved() !== docs) throw Error('The task, its answers and its notes should be saved again exactly as they were.');
    await remove(); await p.keyboard.press('Control+z'); await back('with Ctrl+Z');
    await remove();
    await p.getByRole('menubar', { name: 'Lesson menus' }).getByRole('menuitem', { name: 'Edit' }).click();
    await p.getByRole('menuitem', { name: /^Bring back “/ }).click();
    await back('from the Edit menu');
    // A task moved goes back too.
    await p.locator('.task-pick').nth(1).dragTo(p.locator('.task-pick').nth(0), { sourcePosition: NAME, targetPosition: { x: 40, y: 2 } });
    await p.waitForFunction((was) => JSON.stringify([...document.querySelectorAll('.task-pick')].map((x) => x.textContent)) !== was, before).catch(() => { throw Error('Dragging a task should move it.'); });
    await p.keyboard.press('Control+z');
    await p.waitForFunction((was) => JSON.stringify([...document.querySelectorAll('.task-pick')].map((x) => x.textContent)) === was, before, { timeout: 10000 }).catch(() => { throw Error('Ctrl+Z should move the task back.'); });
    return s;
  },
  'Flashcards: import, study modes and progress': async (b) => {
    const s = await session(b);
    const f = await newFile(s, 'Flashcards');
    await see(f, 'text=No cards yet. Add your first words.', 'a new flashcard set with ways to start');
    await f.getByRole('button', { name: /Bring a Quizlet set/ }).click();
    await see(f, 'h2:text-is("Bring a Quizlet set")', 'the Quizlet steps');
    await f.getByLabel('Cards to import').fill('take off\tleave the ground\nlook after\ttake care of\nput off\tmake something happen later\ngive up\tstop trying');
    await see(f, '.fi-table tbody tr >> nth=3', 'the import preview');
    await f.waitForTimeout(300); // the Add button fades in from disabled
    await axe(f, 'Import cards', A11Y_FOUND);
    await f.getByRole('button', { name: 'Add 4 cards', exact: true }).click();
    await see(f, '.fl-row[data-card] >> nth=3', 'the imported cards');
    // One list: each word with its meaning, a star, its sound and how well it is known. The card is on the right.
    await see(f, '.fl-row:has-text("look after"):has-text("take care of")', 'the words as rows');
    await f.getByRole('button', { name: 'Star look after', exact: true }).click();
    await see(f, '.fl-row:has-text("look after") .st-star.on', 'the starred word');
    // Type into a row; Enter goes to the next word, and the last row takes a new one.
    const boxed = await f.locator('.fl-row').first().boundingBox();
    await f.locator('.fl-row:has-text("take off") .is-word').click();
    await see(f, '.fl-row.on .ProseMirror-focused', 'the word ready to type in');
    if (Math.abs((await f.locator('.fl-row').first().boundingBox()).height - boxed.height) > 0.5) throw Error('Choosing a row changed its height');
    await see(f, '.fl-live .fc:has-text("take off")', 'the card as a learner sees it');
    // Suggestions are light until they are taken, and Tab takes them.
    await see(f, '.fl-row.on .fl-sug:has-text("PV")', 'the suggested word class');
    await f.keyboard.press('Tab');
    await see(f, '.fl-row.on .fl-kind:not(.fl-sug):has-text("PV")', 'the word class kept');
    await f.getByLabel('Type a word').fill('set off');
    await f.keyboard.press('Enter');
    await see(f, '.fl-row[data-card] >> nth=4', 'the new word');
    await f.locator('.fl-row:has-text("set off") .is-word').click();
    await f.getByRole('menuitem', { name: 'Edit', exact: true }).click();
    await f.getByRole('menuitem', { name: 'Delete card' }).click();
    await f.locator('.fl-row[data-card] >> nth=4').waitFor({ state: 'detached' });
    await axe(f, 'Flashcard set page', A11Y_FOUND);
    await f.getByRole('tab', { name: 'Every card', exact: true }).click();
    await see(f, 'text=What each card holds', 'what every card holds and looks like');
    // Show in class: the wall turns a card with a click, and Escape closes it.
    await f.getByRole('button', { name: 'Show in class', exact: true }).first().click();
    await f.getByRole('button', { name: 'look after. Turn it over', exact: true }).click();
    await see(f, '.fl-wc.on:has-text("take care of")', 'the turned card');
    await axe(f, 'Show in class', A11Y_FOUND);
    await f.keyboard.press('Escape');
    // Write, from the ways to practise: the meaning is shown and the word is written; a wrong word comes back at the end.
    await f.getByRole('tab', { name: 'Practise', exact: true }).click();
    if (await f.locator('.fl-way').count() !== 6) throw Error('The set should offer six ways to practise');
    await f.locator('.fl-way:has-text("Write")').click();
    for (let n = 0; n < 4; n++) {
      const meaning = (await f.locator('.fl-hint-m').innerText()).trim();
      const word = { 'leave the ground': 'take off', 'take care of': 'look after', 'make something happen later': 'put off', 'stop trying': 'give up' }[meaning];
      if (!word) throw Error('Write should show a meaning, got: ' + meaning);
      await f.getByLabel('Your answer').fill(n === 0 ? 'wrong word' : word.toUpperCase());
      await f.getByRole('button', { name: 'Check', exact: true }).click();
      await f.getByRole('button', { name: 'Continue', exact: true }).click();
    }
    const again = (await f.locator('.fl-hint-m').innerText()).trim();
    const againWord = { 'leave the ground': 'take off', 'take care of': 'look after', 'make something happen later': 'put off', 'stop trying': 'give up' }[again];
    if (!againWord) throw Error('The word written wrong should come back at the end');
    await f.getByLabel('Your answer').fill(againWord);
    await f.getByRole('button', { name: 'Check', exact: true }).click();
    await f.getByRole('button', { name: 'Continue', exact: true }).click();
    await see(f, 'text=3 of 4 right first time', 'the end of Write');
    await f.locator('.fl-sum-a').getByRole('button', { name: 'Finish', exact: true }).click();
    await see(f, '.fl-way:has-text("Learn")', 'the set, with its ways to practise');
    await axe(f, 'Study', A11Y_FOUND);
    // Flashcards: sort every card into know and still learning.
    await f.locator('.fl-way:has-text("Flashcards")').click();
    for (let n = 0; n < 4; n++) {
      await f.getByRole('button', { name: n % 2 ? /I know it/ : /Still learning/ }).click();
      // The card leaves before the next one comes up: wait for it (or the end), not a fixed time.
      await f.waitForFunction((n) => !document.querySelector('.st-sort') || document.querySelector('.st-sort .fs-pos')?.textContent?.startsWith(`${n + 2} /`), n);
    }
    await see(f, 'text=You went through every card', 'the end of the flashcards');
    await f.getByRole('button', { name: /Keep going with 2 still learning/ }).waitFor();
    await f.getByRole('button', { name: 'All ways to study' }).click();
    // “I know it” is what the learner says, not a card known: a card is known when it is answered right
    // twice (SOW-003). Each card has been written right once, so none is known yet.
    await see(f, '.st-legend:has-text("0 known")', 'progress after sorting');
    await see(f, '.st-said:has-text("You said you know 2 cards")', 'the cards the learner said they know');
    // Learn: a choice first, then written.
    await f.locator('.st-mode:has(strong:text-is("Learn"))').click();
    await see(f, '.st-opt', 'a multiple-choice question');
    await f.locator('.st-opt').first().click();
    await see(f, '.fl-said', 'feedback after choosing');
    await f.getByRole('dialog', { name: 'Learn', exact: true }).getByRole('button', { name: 'Close', exact: true }).click();
    // Test: set up and check.
    await f.locator('.st-mode:has(strong:text-is("Test"))').click();
    await f.getByRole('button', { name: 'Start the test', exact: true }).click();
    await see(f, '.st-tq', 'the test questions');
    await f.getByRole('button', { name: 'Check my answers', exact: true }).click();
    await see(f, '.st-score-n', 'the test score');
    await see(f, '.st-review-g h3:has-text("To practise")', 'the words to practise after the test');
    await f.keyboard.press('?');
    await see(f, 'h3:text-is("Studying flashcards")', 'the flashcard keys in the shortcuts');
    await f.keyboard.press('Escape');
    await f.getByRole('button', { name: 'All ways to study' }).click();
    // Match: pair the tiles.
    await f.locator('.st-mode:has(strong:text-is("Match"))').click();
    await f.getByRole('button', { name: 'Start', exact: true }).click();
    await see(f, '.st-tile', 'the match tiles');
    const pairs = { 'take off': 'leave the ground', 'look after': 'take care of', 'put off': 'make something happen later', 'give up': 'stop trying' };
    for (const [a, z] of Object.entries(pairs)) {
      await f.locator('.st-tile', { hasText: new RegExp(`^${a}$`) }).click();
      await f.locator('.st-tile', { hasText: new RegExp(`^${z}$`) }).click();
    }
    await see(f, 'text=That’s your best time.', 'the match result');
    const firstTime = await f.locator('.st-done h3').innerText();
    // Best times are kept for each person on the device (SOW-003).
    await f.waitForFunction(display => {
      const saved = localStorage.getItem('ll.matchBest.' + location.pathname.split('/').at(-1) + '::u:teacher1');
      return saved !== null && display === Number(saved).toFixed(1) + ' seconds';
    }, firstTime);
    await f.getByRole('button', { name: 'All ways to study' }).click();
    // Review: rate a card.
    await f.locator('.st-mode:has(strong:text-is("Review"))').click();
    await f.getByRole('button', { name: 'Show the answer', exact: true }).click();
    await f.locator('.st-rate-b.good').click();
    // Progress is saved for the person.
    const saved = await f.evaluate(() => { const id = location.pathname.split('/').at(-1); const k = Object.keys(JSON.parse(localStorage.getItem('mockfs') || '{}')).find((x) => x.startsWith(`sharedDocs/${id}/study/`)); return !!k; });
    if (!saved) throw Error('Study progress was not saved');
    return s;
  },
  'Flashcards: one Practise mixes the questions and ends with the words learnt': async (b) => {
    const s = await session(b);
    const f = await newFile(s, 'Flashcards');
    await f.getByRole('button', { name: /^Paste a list/ }).click();
    await f.getByLabel('Cards to import').fill('take off\tleave the ground\nlook after\ttake care of\nput off\tmake something happen later\ngive up\tstop trying');
    await f.waitForTimeout(300);
    await f.getByRole('button', { name: 'Add 4 cards', exact: true }).click();
    await see(f, '.fl-row[data-card] >> nth=3', 'the cards in the set');
    // Practise: one button, a few kinds of question, and a summary of the words.
    await f.getByRole('button', { name: 'Practise', exact: true }).first().click();
    await see(f, '.fl-q', 'the first question');
    await axe(f, 'Practise', A11Y_FOUND);
    for (let n = 0; n < 60 && !(await f.locator('.fl-sum').count()); n++) {
      const kind = /k-(\w+)/.exec(await f.locator('.fl-q').getAttribute('class'))?.[1];
      if (kind === 'flip') { await f.getByRole('button', { name: 'Turn it over', exact: true }).click(); await f.getByRole('button', { name: 'I know it', exact: true }).click(); }
      else if (kind === 'choose') { const t = (await f.locator('.fl-ask').innerText()).trim(); const right = { 'take off': 'leave the ground', 'look after': 'take care of', 'put off': 'make something happen later', 'give up': 'stop trying' }[t]; await f.locator('.st-opt', { hasText: right }).click(); await f.getByRole('button', { name: 'Continue', exact: true }).click(); }
      else {
        const t = (await f.locator('.fl-hint-m').innerText()).trim();
        await f.getByLabel('Your answer').fill({ 'leave the ground': 'take off', 'take care of': 'look after', 'make something happen later': 'put off', 'stop trying': 'give up' }[t] ?? 'unknown');
        await f.getByRole('button', { name: 'Check', exact: true }).click();
        await f.getByRole('button', { name: 'Continue', exact: true }).click();
      }
      await f.waitForTimeout(60);
    }
    await see(f, '.fl-sum:has-text("got every one right"):has-text("Learnt today")', 'the summary');
    await axe(f, 'Practise summary', A11Y_FOUND);
    await f.getByRole('button', { name: 'Finish', exact: true }).click();
    const saved = await f.evaluate(() => { const id = location.pathname.split('/').at(-1); const fs = JSON.parse(localStorage.getItem('mockfs') || '{}'); return Object.keys(fs[`sharedDocs/${id}/study/teacher1`]?.cards ?? {}).length; });
    if (saved !== 4) throw Error(`Practise should save progress for all 4 words, saved ${saved}`);
    return s;
  },
  'Collab restores an edit after a rejected write': async b => {
    const s = await session(b);
    const d = await newFile(s, 'Collab document');
    await see(d, '.ProseMirror', 'the document');
    const docKey = await d.evaluate(() => {
      const id = location.pathname.split('/').at(-1);
      return JSON.parse(localStorage.getItem('mockfs'))[`sharedDocs/${id}`]?.docKey;
    });
    if (!docKey) throw Error('Could not find the document key for the recovery check');
    await d.evaluate(key => sessionStorage.setItem('mockrtdb-faults', JSON.stringify([{ path: `collab/${key}/u/`, count: 5, code: 'unavailable' }])), docKey);
    await d.click('.ProseMirror');
    await d.keyboard.type('Keep this sentence after a failed save.');
    await see(d, '.cd-save-status.error', 'visible Collab save failure');
    const pending = await d.evaluate(key => localStorage.getItem(`ll.collabDraft:${key}:teacher1`), docKey);
    if (!pending) throw Error('Failed Collab update was not kept on this device');
    await d.evaluate(() => sessionStorage.removeItem('mockrtdb-faults'));
    await d.reload();
    await see(d, 'text=Keep this sentence after a failed save.', 'Collab draft after reload');
    await d.locator('.cd-save-status').waitFor({ state: 'hidden' });
    await d.reload();
    await see(d, 'text=Keep this sentence after a failed save.', 'Collab edit after server recovery');
    s.errors.length = 0; // The injected write failure is expected.
    return s;
  },
  'Collab view-only access never attempts a document save': async b => {
    const s = await session(b);
    const d = await newFile(s, 'Collab document');
    await see(d, '.ProseMirror', 'the document');
    await d.locator('.ProseMirror').click();
    await d.keyboard.type('A sentence the owner saved.');
    // Nothing says “Saved”, so wait for the state itself, with the sentence written.
    await d.waitForFunction(() => document.querySelector('.save-state')?.dataset.state === 'saved' && Object.values(JSON.parse(localStorage.getItem('mockrtdb') || '{}').collab ?? {}).some((c) => Object.keys(c.u ?? {}).length));
    await d.locator('.cd-save-status').waitFor({ state: 'hidden' });
    const baseline = await d.evaluate(() => {
      const id = location.pathname.split('/').at(-1);
      const files = JSON.parse(localStorage.getItem('mockfs') || '{}');
      const file = files[`sharedDocs/${id}`];
      const key = file.docKey;
      file.owner = 'another-teacher';
      file.members = { teacher1: { role: 'view', name: 'Arda', kind: 'teacher' } };
      file.memberIds = ['teacher1'];
      localStorage.setItem('mockfs', JSON.stringify(files));
      sessionStorage.setItem('mockrtdb-faults', JSON.stringify([{ path: `collab/${key}/u/`, count: 10, code: 'permission_denied' }]));
      return { key, updates: Object.keys(JSON.parse(localStorage.getItem('mockrtdb') || '{}').collab?.[key]?.u || {}).length };
    });
    await d.reload();
    await see(d, 'text=can view', 'view-only access');
    await see(d, 'text=A sentence the owner saved.', 'saved content in view-only mode');
    await d.waitForTimeout(800);
    const after = await d.evaluate(key => ({
      updates: Object.keys(JSON.parse(localStorage.getItem('mockrtdb') || '{}').collab?.[key]?.u || {}).length,
      faults: JSON.parse(sessionStorage.getItem('mockrtdb-faults') || '[]')[0]?.count,
    }), baseline.key);
    if (await d.locator('.cd-save-status').count()) throw Error(`A viewer was shown a document save warning (${JSON.stringify({baseline, after})})`);
    if (after.updates !== baseline.updates || after.faults !== 10) throw Error(`A viewer attempted to write a document update (${JSON.stringify({baseline, after})})`);
    return s;
  },
  'Collab document keeps a diagram': async (b) => {
    const s = await session(b);
    const d = await newFile(s, 'Collab document');
    await see(d, '.ProseMirror', 'the document');
    await d.click('.ProseMirror');
    await d.keyboard.type('Plan for Monday');
    await d.keyboard.press('Enter');
    await slash(d, 'Mind map');
    await see(d, '.dg-node', 'the mind map');
    await d.waitForTimeout(3000);
    await d.reload();
    await see(d, '.dg-node', 'the mind map after reloading');
    await see(d, 'text=Plan for Monday', 'the text after reloading');
    await axe(d, 'Collab document', A11Y_FOUND);
    return s;
  },
  'Collab professional reading keeps its reference': async (b) => {
    const s = await session(b);
    const d = await newFile(s, 'Collab document');
    await see(d, '.ProseMirror', 'the document');
    await d.click('.ProseMirror');
    await slash(d, 'Professional reading');
    await see(d, '.studio-form[data-studio-kind="reading"]', 'the inline reading form');
    await d.getByRole('button', { name: 'Add reference' }).click();
    await d.getByRole('region', { name: 'Reading reference' }).getByRole('textbox', { name: 'Title', exact: true }).fill('Teaching Vocabulary');
    await d.getByRole('region', { name: 'Reading reference' }).getByRole('textbox', { name: 'Authors 1, surname' }).fill('Doe');
    await d.getByRole('button', { name: 'Save the source' }).click();
    await see(d, '.studio-reading-reference:has-text("Teaching Vocabulary")', 'the saved source reference');
    await d.waitForTimeout(2000);
    await d.reload();
    await see(d, '.studio-reading-reference:has-text("Teaching Vocabulary")', 'the reference after reopening');
    return s;
  },
  'Messages': async (b) => {
    const s = await session(b);
    await s.p.goto(`${BASE}/messages`);
    await see(s.p, 'main, .msg, [class*=msg]', 'Messages');
    await s.p.getByRole('searchbox', { name: 'Find a person, group or message' }).fill('Mia');
    await s.p.getByRole('option', { name: /Mia Chan/ }).click();
    await see(s.p, '[aria-label="Message history"]', 'a conversation started from the main search');
    if (await s.p.getByText(/Companion/).count()) throw Error('Teacher’s Companion is still in Messages.');
    await axe(s.p, 'Messages', A11Y_FOUND);
    return s;
  },
  'Message settings choices work inside their menu on a phone': async (b) => {
    const s = await session(b);
    await s.p.setViewportSize({ width: 320, height: 720 });
    await s.p.evaluate(() => {
      localStorage.setItem('ll.theme', 'dark');
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      fs['users/teacher1'] = { ...fs['users/teacher1'], msgPrefs: { email: true, after: 60, receipts: true } };
      localStorage.setItem('mockfs', JSON.stringify(fs));
    });
    await s.p.goto(`${BASE}/messages`);
    await s.p.getByRole('button', { name: 'Message settings' }).click();
    const delay = s.p.getByRole('button', { name: 'When they stay unread for' });
    await delay.click();
    await s.p.getByRole('option', { name: '15 minutes' }).click();
    await s.p.waitForFunction(() => {
      const prefs = JSON.parse(localStorage.getItem('mockfs'))['users/teacher1']?.msgPrefs;
      return prefs?.after === 15;
    });
    if (!await s.p.getByRole('menu').filter({ hasText: 'When they stay unread for' }).isVisible()) throw Error('Choosing a delay closed Message settings');
    if (!await delay.getByText('15 minutes').isVisible()) throw Error('The selected delay did not update');
    await s.p.reload();
    await s.p.getByRole('button', { name: 'Message settings' }).click();
    await s.p.getByRole('button', { name: 'When they stay unread for' }).getByText('15 minutes').waitFor();
    return s;
  },
  'Message document preview fits phone': async (b) => {
    const s = await session(b);
    await s.p.setViewportSize({ width: 390, height: 844 });
    await s.p.evaluate(() => localStorage.setItem('ll.theme', 'dark'));
    await s.p.goto(`${BASE}/messages`);
    await s.p.getByRole('searchbox', { name: 'Find a person, group or message' }).fill('Mia');
    await s.p.getByRole('option', { name: /Mia Chan/ }).click();
    await see(s.p, '[aria-label="Message history"]', 'the conversation');
    const chatId = new URL(s.p.url()).searchParams.get('c');
    if (!chatId) throw Error('The message conversation has no ID');
    const title = 'Verification · sharing and revocation · 8 November · a long document name that should remain readable';
    await s.p.evaluate(async ({ chatId, title }) => {
      const { doc, setDoc } = await import('/test/mock/firestore.ts');
      await setDoc(doc({}, 'chats', chatId, 'msgs', 'file-preview-overflow'), {
        by: 'teacher1', name: 'Arda Nurioğlu', role: 'teacher', at: Date.now(), text: `I shared ${title} with you.`,
        file: { id: 'sd-preview-test', title, kind: 'doc', ownerName: 'Arda Nurioğlu' },
      });
    }, { chatId, title });
    const card = s.p.locator('#m-file-preview-overflow .msg-file');
    await card.waitFor();
    const fit = await card.evaluate((el, title) => {
      const bubble = el.closest('.bub-box');
      const row = el.closest('.bub');
      const label = el.querySelector('.msg-file-t b');
      const card = el.getBoundingClientRect();
      const outer = bubble.getBoundingClientRect();
      return {
        cardWithinBubble: card.left >= outer.left - 1 && card.right <= outer.right + 1,
        cardWithinPhone: card.left >= -1 && card.right <= innerWidth + 1,
        bubbleWithinPhone: row.getBoundingClientRect().right <= innerWidth + 1,
        noHorizontalScroll: document.documentElement.scrollWidth <= innerWidth + 1,
        fullTitle: label.textContent === title && getComputedStyle(label).whiteSpace !== 'nowrap' && label.scrollWidth <= label.clientWidth + 1,
      };
    }, title);
    if (Object.values(fit).some(v => !v)) throw Error('Document preview overflows or clips on phone: ' + JSON.stringify(fit));
    mkdirSync('outputs', { recursive: true });
    await s.p.screenshot({ path: 'outputs/message-document-preview-dark-phone.png' });
    await axe(s.p, 'Document preview in dark messages on phone', A11Y_FOUND);
    return s;
  },
  'Message composer keeps focus after Enter': async (b) => {
    const s = await session(b);
    await s.p.goto(`${BASE}/messages`);
    await s.p.getByRole('searchbox', { name: 'Find a person, group or message' }).fill('Mia');
    await s.p.getByRole('option', { name: /Mia Chan/ }).click();
    const editor = s.p.locator('.chat-box .ProseMirror');
    await editor.click();
    await s.p.keyboard.type('First message');
    await s.p.keyboard.press('Enter');
    await s.p.locator('.bub-doc').filter({ hasText: 'First message' }).waitFor();
    if (!await editor.evaluate(el => document.activeElement === el)) throw Error('Sending with Enter moved focus out of the message box: ' + await s.p.evaluate(() => `${document.activeElement?.tagName}.${document.activeElement?.className} (editor count ${document.querySelectorAll('.chat-box .ProseMirror').length})`));
    await s.p.keyboard.type('Second message');
    await s.p.keyboard.press('Enter');
    await s.p.locator('.bub-doc').filter({ hasText: 'Second message' }).waitFor();
    if (!await editor.evaluate(el => document.activeElement === el)) throw Error('The message box lost focus after the second send');
    return s;
  },
  'Windows keep one size: tabs, searches and folds in a lesson and a class': async (b) => {
    const s = await session(b), { p, demo } = s;
    await p.setViewportSize({ width: 1280, height: 800 });
    await keepsSize({ p, B: BASE, demo, names: ['Add to task', 'Add pictures', 'Sound or video', 'Import a task', 'Label', 'Special characters (lesson)', 'Link to', 'Class settings', 'Invite learners', 'Copy to another class', 'Lesson recap', 'Share with colleagues (lesson)', 'Make a class', 'Worksheet'] });
    // A message about what was done goes beside the window. Where there is no room, it goes on the window's
    // title row, clear of Close, and never on its page or buttons.
    for (const [width, beside] of [[1720, true], [1280, false]]) {
      await p.setViewportSize({ width, height: 800 });
      const over = await p.evaluate(async () => {
        const { showUndo } = await import('/src/components/UndoToast.tsx'); showUndo('This is a face-to-face lesson now, and its tasks go on paper.', () => {});
        await new Promise((r) => setTimeout(r, 400));
        const w = document.querySelector('.ws-dialog'), t = [...document.querySelectorAll('.undo-toast, .toasts > *')].filter((e) => e.getClientRects().length).map((e) => e.getBoundingClientRect());
        const on = (e) => { const b = e?.getBoundingClientRect(); return !!b && t.some((r) => r.right > b.left + 1 && r.left < b.right - 1 && r.bottom > b.top + 1 && r.top < b.bottom - 1); };
        return { shown: t.length, window: on(w), page: on(w.querySelector('.wn-body')), foot: on(w.querySelector('.wn-foot')), close: on(w.querySelector('.win-acts')) };
      });
      if (!over.shown || over.page || over.foot || over.close || (beside && over.window)) throw Error(`A message covers the Worksheet window at ${width}, or none showed: ` + JSON.stringify(over));
    }
    // Keyboard shortcuts opens on the window itself: no ring round its page until the keyboard goes there.
    const shortcuts = await openers({ p, B: BASE, demo, menu: async (top, item) => { await p.getByRole('menuitem', { name: top, exact: true }).click(); await p.locator('.document-menu-popup').getByRole('menuitem', { name: item }).first().click(); } })['Keyboard shortcuts']();
    const ring = () => p.evaluate(() => ({ on: document.activeElement?.className ?? '', line: getComputedStyle(document.querySelector('.sc-cols')).outlineStyle, w: getComputedStyle(document.activeElement).outlineStyle }));
    const first = await ring();
    if (!/\bwn\b/.test(first.on) || first.line !== 'none' || first.w !== 'none') throw Error('Keyboard shortcuts opens with a ring round its page: ' + JSON.stringify(first));
    await shortcuts.waitFor();
    return s;
  },
  'Windows keep one size: files, messages, the calendar, Resource Hub and phones': async (b) => {
    const s = await session(b), { p, demo } = s;
    await p.setViewportSize({ width: 1280, height: 800 });
    await keepsSize({ p, B: BASE, demo, names: ['Special characters (Collab)', 'Find and replace', 'Version history (Collab)', 'Share (Collab)', 'Search the menus', 'Calendar: add', 'Calendar: time zone list', 'New chat', 'New group', 'Templates', 'Move to a folder', 'Share (My Files)', 'Search everything (Ctrl+K)', 'Discover', 'Make a song', 'Make a dialogue', 'Resource Hub: add to a class', 'Resource Hub: adapt', 'Resource Hub: PDF', 'Flashcards: import', 'Flashcards: share with a class'] });
    await p.setViewportSize({ width: 390, height: 800 });
    await keepsSize({ p, B: BASE, demo, max: 8, names: ['Make a class', 'Lesson recap', 'Move to a folder', 'New chat', 'Search everything (Ctrl+K)', 'Flashcards: import'] });
    return s;
  },
  'GIF picker: GIPHY search and a sent picture in dark mode': async (b) => {
    const s = await session(b);
    await s.p.evaluate(async () => {
      const { doc, setDoc } = await import('/test/mock/firestore.ts');
      await setDoc(doc({}, 'admin', 'gif'), { giphyKey: 'test-giphy-web-sdk-key' });
      localStorage.setItem('ll.theme', 'dark');
    });
    const calls = [];
    let slow = 0;
    await s.p.route('https://api.giphy.com/**', async route => {
      if (slow) await new Promise(r => setTimeout(r, slow));
      const url = new URL(route.request().url());
      calls.push(url.pathname + url.search);
      if (url.searchParams.get('rating') !== 'g') throw Error('GIF search did not request G-rated results');
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [{ id: 'cat-one', title: 'Happy cat', alt_text: 'Happy cat', images: { downsized: { url: 'https://media.giphy.com/media/cat-one/giphy.gif' }, fixed_width: { url: 'https://media.giphy.com/media/cat-one/200.gif', width: 200, height: 150 } } }], meta: { status: 200, msg: 'OK', response_id: 'test' }, pagination: { count: 1, total_count: 1, offset: 0 } }) });
    });
    await s.p.route('https://media.giphy.com/**', route => route.fulfill({ status: 200, contentType: 'image/gif', body: Buffer.from('R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=', 'base64') }));
    await s.p.setViewportSize({ width: 390, height: 844 });
    await s.p.goto(`${BASE}/messages`);
    await s.p.getByRole('searchbox', { name: 'Find a person, group or message' }).fill('Mia');
    await s.p.getByRole('option', { name: /Mia Chan/ }).click();
    await s.p.getByRole('button', { name: 'GIF', exact: true }).click();
    const picker = s.p.getByRole('dialog', { name: 'GIFs' });
    await picker.getByRole('button', { name: 'Happy cat' }).waitFor();
    await picker.getByText('Powered by GIPHY').waitFor();
    await picker.getByRole('searchbox', { name: 'Search for a GIF' }).fill('cat');
    await s.p.waitForFunction(() => document.querySelector('.gif-q')?.value === 'cat');
    await picker.getByRole('button', { name: 'Happy cat' }).waitFor();
    for (let i = 0; i < 50 && !calls.some(url => url.includes('q=cat')); i++) await s.p.waitForTimeout(100);
    if (!calls.some(url => url.includes('/search') && url.includes('q=cat'))) throw Error('GIPHY did not receive the search term');
    // The window keeps its size, and the GIFs from before stay, while a search runs.
    slow = 900;
    const sizes = picker.evaluate(el => new Promise(done => { const seen = []; const t0 = performance.now(); const look = () => { seen.push([Math.round(el.getBoundingClientRect().height), el.querySelectorAll('.gif-i').length]); performance.now() - t0 < 1600 ? requestAnimationFrame(look) : done(seen); }; look(); }));
    await picker.getByRole('button', { name: 'Well done' }).click();
    const seen = await sizes;
    if (new Set(seen.map(x => x[0])).size !== 1 || seen.some(x => !x[1])) throw Error('The GIF window changed size, or emptied, while it searched: ' + JSON.stringify([...new Set(seen.map(String))]));
    slow = 0;
    await picker.getByRole('button', { name: 'Happy cat' }).waitFor();
    const gridFits = await picker.locator('.gif-grid').evaluate(el => el.scrollWidth <= el.clientWidth + 1 && el.getBoundingClientRect().right <= innerWidth + 1);
    if (!gridFits) throw Error('The GIF picker scrolls horizontally or extends past the phone');
    await axe(s.p, 'GIPHY picker in dark mode on phone', A11Y_FOUND);
    mkdirSync('outputs', { recursive: true });
    await s.p.screenshot({ path: 'outputs/giphy-picker-dark-phone.png' });
    await picker.getByRole('button', { name: 'Happy cat' }).click();
    await s.p.waitForFunction(() => Object.values(JSON.parse(localStorage.getItem('mockfs'))).some(m => m?.text === 'GIF' && JSON.stringify(m.content).includes('media.giphy.com/media/cat-one/giphy.gif')));
    // A reaction sits clear of the message's time.
    const sent = s.p.locator('.bub.mine').last();
    await sent.getByRole('button', { name: 'React', exact: true, includeHidden: true }).dispatchEvent('click'); await sent.locator('.bub-emo button').first().dispatchEvent('click');
    await sent.locator('.bub-reacts').waitFor();
    if (await sent.evaluate(el => el.querySelector('.bub-reacts').getBoundingClientRect().top < el.querySelector('.bub-meta').getBoundingClientRect().bottom)) throw Error('A reaction covers the time of the message.');
    return s;
  },
  'Timetable: a class added, its video rooms and calls': async (b) => {
    const s = await session(b);
    await s.p.goto(`${BASE}/timetable`);
    await see(s.p, '.ttb-grid, .ttb-sched', 'the timetable');
    // Nothing is wider than the window, so nothing brought into view can push the page sideways.
    const wide = await s.p.evaluate(() => { const e = document.querySelector('.shell'); return e.scrollWidth - e.clientWidth; }); if (wide > 1) throw Error(`The page is ${wide}px wider than the window.`);
    // The full form, from New.
    await s.p.click('.ttb-new');
    await see(s.p, '.ttb-dialog', 'the new session dialog');
    await s.p.fill('.ttb-dialog input[placeholder^="The lesson"], .ttb-dialog .field input:not([type])', 'Speaking club');
    await s.p.click('.ttb-dialog button[type=submit]');
    await s.p.keyboard.press('a');
    await see(s.p, '.ttb-srow:has-text("Speaking club")', 'the session in the schedule');
    // Changing a repeating one asks first: this one, or every time?
    await s.p.evaluate(async () => { const { addSession } = await import('/src/lib/sessions.ts'); await addSession({ owner: 'teacher1', ownerName: 'Arda', kind: 'meeting', title: 'Every week', start: new Date().setHours(23, 0, 0, 0), mins: 30, repeat: { freq: 'week', every: 1, end: 'count', count: 3 }, online: true, live: null }); });
    await s.p.locator('.ttb-srow', { hasText: 'Every week' }).nth(1).click();
    await s.p.locator('.ttb-card').getByRole('button', { name: 'Edit', exact: true }).click();
    const ask = s.p.locator('.ttb-scope'); await ask.getByRole('radio', { name: /Only this one/ }).waitFor(); await ask.getByRole('button', { name: 'Change', exact: true }).click();
    await s.p.locator('.ttb-dialog input[type=time]').fill('22:00'); await s.p.locator('.ttb-dialog').getByRole('button', { name: 'Save', exact: true }).click();
    await s.p.locator('.ttb-dialog').waitFor({ state: 'detached' });
    const weekly = (await s.p.locator('.ttb-srow', { hasText: 'Every week' }).allInnerTexts()).map((x) => x.match(/\d\d:\d\d/)?.[0]).join();
    if (weekly !== '23:00,22:00,23:00') throw Error('Only the second time should have moved: ' + weekly);
    // Dragging across the hours of a day adds one there, with the quick card.
    await s.p.keyboard.press('d');
    await see(s.p, '.ttb-col', 'the day view');
    // An hour clear of the session above, which starts at the next hour from now.
    const hr = await s.p.evaluate(() => (new Date().getHours() < 12 ? 15 : 6));
    // The new-session reveal can still be smoothly scrolling when Day view opens.
    // Let it settle, then place the test hour explicitly before dragging.
    await s.p.waitForTimeout(550);
    // On a slow machine the scroll to the session just saved can come later still: place the hour again until it stays.
    let box, hit, still = 0;
    for (let n = 0; n < 60 && still < 3; n++) {
      await s.p.locator('.ttb-scroll').evaluate((el, h) => el.scrollTo({ top: (h - 1) * 48, behavior: 'instant' }), hr);
      await s.p.waitForTimeout(100);
      box = await s.p.locator('.ttb-col').first().boundingBox();
      hit = await s.p.evaluate(({x,y}) => document.elementFromPoint(x,y)?.className, {x:box.x+60,y:box.y+hr*48+4});
      still = typeof hit === 'string' && hit.includes('ttb-col') ? still + 1 : 0;
    }
    if (typeof hit !== 'string' || !hit.includes('ttb-col')) throw Error('The target hour is obscured before dragging: ' + String(hit) + ' ' + JSON.stringify({ hr, box }) + ' ' + await s.p.evaluate(() => { const r = (e) => { const b = e?.getBoundingClientRect(); return b && [b.x, b.y, b.width, b.height].map(Math.round); }, up = []; for (let e = document.querySelector('.ttb-scroll'); e; e = e.parentElement) up.push([String(e.className).slice(0, 40), Math.round(e.scrollTop), r(e)]); return JSON.stringify({ win: [innerWidth, innerHeight], up, over: [...document.querySelectorAll('.ttb-dialog, .ttb-card, .ttb-pop-quick, .ttb-scope, .toast')].map((e) => e.className), now: new Date().toString() }); }));
    await s.p.mouse.move(box.x + 60, box.y + hr * 48 + 4);
    await s.p.mouse.down();
    await s.p.mouse.move(box.x + 60, box.y + hr * 48 + 30, { steps: 3 });
    await s.p.mouse.move(box.x + 60, box.y + (hr + 1) * 48 + 20, { steps: 5 });
    await s.p.mouse.up();
    await see(s.p, '.ttb-quick', 'the quick card after a drag');
    await s.p.keyboard.type('Reading group');
    await s.p.keyboard.press('Enter');
    await see(s.p, '.ttb-ev:has-text("Reading group")', 'the dragged session in the day');
    await s.p.waitForTimeout(700); // the cards and the note fade in: check the colours once they are in
    await axe(s.p, 'Timetable', A11Y_FOUND);
    await s.p.click('.ttb-ev:has-text("Reading group")');
    await see(s.p, '.ttb-card', 'the session card');
    await s.p.waitForTimeout(700);
    await axe(s.p, 'Timetable card', A11Y_FOUND);
    await s.p.keyboard.press('Escape');
    await s.p.goto(`${BASE}/rooms`);
    await s.p.waitForURL('**/timetable');
    await see(s.p, '.ttb-side h2:has-text("Video rooms")', 'the video rooms beside the week');
    await s.p.getByRole('button', { name: 'Call a colleague or learner' }).click();
    const call = s.p.getByRole('dialog', { name: 'Call a person' });
    await call.getByRole('searchbox').fill('Mia');
    await call.getByRole('button', { name: /^Video call with Mia/ }).waitFor();
    await s.p.waitForTimeout(500);
    await axe(s.p, 'Call a person', A11Y_FOUND);
    await call.getByRole('link', { name: 'Call history' }).click();
    await s.p.waitForURL('**/timetable?history');
    await see(s.p, 'h1:has-text("Call history")', 'the call history');
    await axe(s.p, 'Call history', A11Y_FOUND);
    return s;
  },
  'Timetable video rooms: who is waiting, Start teaching with video only online, a call with a link, and old Rooms links': async (b) => {
    const s = await session(b);
    const { demo } = s;
    // An online lesson on now with a learner waiting; the same class in the classroom tomorrow.
    await s.p.evaluate(async ({ classId, itemId }) => {
      const { doc, setDoc, getDoc, Timestamp } = await import('/test/mock/firestore.ts');
      const c = await getDoc(doc({}, 'classes', classId));
      const owner = c.data().teacherId, at = Date.now() - 5 * 60000;
      const base = { owner, ownerName: 'Arda', kind: 'class', classId, title: c.data().name, mins: 60, weeks: 1, live: null, at: 1 };
      await setDoc(doc({}, 'classes', classId), { video: { url: 'mock:class?n=1', room: 'c-demo' } }, { merge: true });
      await setDoc(doc({}, 'sessions', 'on-now'), { ...base, itemId, start: at, online: true });
      await setDoc(doc({}, 'sessions', 'in-room'), { ...base, itemId, start: at + 864e5, online: false, place: 'Room 4' });
      await setDoc(doc({}, 'classes', classId, 'presence', 'mia'), { name: 'Mia Chan', learnerId: 'mia', itemId: '', taskId: '', at: Timestamp.fromMillis(Date.now() + 36e5), video: true });
      await setDoc(doc({}, 'classes', classId, 'presence', 'leo'), { name: 'Leo Wong', learnerId: 'leo', itemId: '', taskId: '', at: Timestamp.fromMillis(Date.now() + 36e5) });
    }, demo);
    await s.p.goto(`${BASE}/rooms?view=old#now`);
    await s.p.waitForURL((u) => u.pathname === '/timetable' && u.search === '?view=old' && u.hash === '#now');
    await s.p.locator('.ttb-room', { hasText: '1 waiting' }).getByRole('button', { name: /^Open / }).waitFor();
    if (!(await s.p.title()).includes('Calendar')) throw Error('Old Rooms links should open the Calendar.');
    // Its card: the lesson, the groups, who is waiting. A learner only in the lesson is not waiting.
    await s.p.keyboard.press('a');
    await s.p.locator('.ttb-srow').first().click();
    const card = s.p.locator('.ttb-card');
    await card.getByText('1 learner is waiting in the room').waitFor();
    await card.getByText('Mia', { exact: true }).waitFor();
    await card.getByRole('button', { name: /^(Make|Change)( the)? groups$/ }).click();
    await s.p.getByRole('dialog', { name: 'Groups', exact: true }).waitFor();
    await s.p.keyboard.press('Escape');
    await card.waitFor();
    await s.p.waitForTimeout(400);
    await axe(s.p, 'Class card in the timetable', A11Y_FOUND);
    await card.getByRole('button', { name: 'Start teaching' }).click();
    await s.p.waitForURL(`**/class/${demo.classId}/lesson/${demo.itemId}?teach=1`);
    if (!(await s.p.evaluate(async () => !!(await import('/src/lib/calls.ts')).openCallNow()))) throw Error('An online lesson should open its video.');
    // Face to face: teaching, no video. The online lesson is over first: while it is on, going live in
    // this lesson opens its video, as it should.
    const onNow = await s.p.evaluate(async () => { const { doc, getDoc, deleteDoc } = await import('/test/mock/firestore.ts'); const d = doc({}, 'sessions', 'on-now'); const was = (await getDoc(d)).data(); await deleteDoc(d); return was; });
    await s.p.goto(`${BASE}/timetable`);
    await s.p.locator('.ttb-room').first().waitFor();
    await s.p.keyboard.press('a');
    await s.p.locator('.ttb-srow', { hasText: 'Room 4' }).first().click();
    await card.getByText('Face to face, so there’s no video').waitFor();
    if (await card.getByText(/waiting/).count()) throw Error('A face-to-face lesson should say nothing about a video room.');
    await card.getByRole('button', { name: 'Start teaching' }).click();
    await s.p.waitForURL(`**/class/${demo.classId}/lesson/${demo.itemId}?teach=1`);
    await s.p.waitForTimeout(500);
    if (await s.p.evaluate(async () => !!(await import('/src/lib/calls.ts')).openCallNow())) throw Error('A face-to-face lesson should open no video.');
    await s.p.evaluate(async (was) => { const { doc, setDoc } = await import('/test/mock/firestore.ts'); await setDoc(doc({}, 'sessions', 'on-now'), was); }, onNow);
    // 32 px at the sides, 16 px from 1024 px down, and no widest size: the week and Call history alike.
    for (const [path, inner] of [['/timetable', '.ttb-main'], ['/timetable?history', '.ttc-head']]) {
      await s.p.goto(BASE + path); await s.p.locator(inner).first().waitFor();
      for (const [width, side] of [[1920, 32], [1440, 32], [1024, 16], [390, 16]]) {
        await s.p.setViewportSize({ width, height: 900 });
        await s.p.waitForFunction(([inner, side]) => { const r = document.querySelector(inner).getBoundingClientRect(); const page = document.querySelector('.shell').getBoundingClientRect(); return page.width >= innerWidth - 16 && Math.abs(page.right - r.right - side) <= 1; }, [inner, side], { timeout: 5000 }).catch(() => { throw Error(`${path} should end ${side} px from the edge at ${width} px.`); });
      }
    }
    // On a phone: what is on now sits above the days, the rest is in the drawer.
    await s.p.setViewportSize({ width: 390, height: 844 });
    await s.p.goto(`${BASE}/timetable`);
    await s.p.locator('.ttb-onnow', { hasText: '1 waiting' }).waitFor();
    if (await s.p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) throw Error('The timetable scrolls sideways on a phone.');
    await axe(s.p, 'Timetable with a room open on a phone', A11Y_FOUND);
    // Rooms is gone from the apps, and its words still find the Timetable.
    await s.p.setViewportSize({ width: 1440, height: 900 });
    for (const words of ['rooms', 'video call']) {
      await s.p.keyboard.press('Control+k');
      const find = s.p.getByRole('combobox').or(s.p.locator('.sp-input, .sp input')).first();
      await find.fill(words);
      await s.p.getByRole('option', { name: /^Calendar/ }).first().waitFor();
      await s.p.keyboard.press('Escape');
    }
    // A call anyone can join with its link.
    await s.p.evaluate(async () => { const { doc, setDoc } = await import('/test/mock/firestore.ts'); await setDoc(doc({}, 'callRooms', 'r-smoke'), { state: 'free', url: 'mock:instant?n=1' }); });
    await s.p.getByRole('button', { name: 'Call a colleague or learner' }).click();
    await s.p.getByRole('button', { name: 'Start a call with a link' }).click();
    await s.p.locator('.ttb-calllink code').waitFor();
    return s;
  },
  'Recording a lesson: off until it is turned on, everyone is told, and learners see it only once it is shared': async (b) => {
    const s = await session(b);
    const { demo } = s;
    const T = s.p;
    await T.setViewportSize({ width: 1440, height: 900 });
    const put = (path, data) => T.evaluate(async ([path, data]) => { const { doc, setDoc } = await import('/test/mock/firestore.ts'); await setDoc(doc({}, path), data, { merge: true }); }, [path, data]);
    const get = (path) => T.evaluate(async (path) => { const { doc, getDoc } = await import('/test/mock/firestore.ts'); return (await getDoc(doc({}, path))).data(); }, path);
    const room = { url: 'mock:class?n=4', title: 'B1 Evening', sub: 'Class video room', kind: 'video', classId: demo.classId };
    const openRoom = async (p, call = room) => { await p.waitForFunction(() => !!window.__openCall); await p.evaluate((c) => window.__openCall(c), call); };
    const me = await T.evaluate(() => sessionStorage.getItem('mockuid') || 'teacher1');
    await put(`classes/${demo.classId}`, { video: { url: room.url, room: 'c-demo' } });
    await put('orgs/rec-org', { name: 'Harbour School', plan: 'school', limitGb: 50, adminEmails: ['teacher@example.com'], teachers: { [me]: { name: 'Arda', email: 'teacher@example.com' } }, policy: {} });
    await put(`accounts/${me}`, { org: 'rec-org' });
    // First with the earlier call window; the call inside the lesson comes at the end.
    await put('publicSettings/rooms', { lessonScreen: false });
    const teach = `${BASE}/class/${demo.classId}/lesson/${demo.itemId}?teach=1`;
    await T.goto(teach);
    await T.waitForFunction((c) => JSON.parse(localStorage.mockfs)[`classes/${c}/live/state`]?.teaching === true, demo.classId);
    await openRoom(T);
    await T.locator('.ks .ks-leave').waitFor();
    // Off: no button, and asking the server directly starts nothing.
    const askServer = () => T.evaluate(async (classId) => { try { await (await import('/src/lib/recordings.ts')).askRecording({ action: 'start', classId, id: 'sneaky' }); return 'started'; } catch (e) { return e.message; } }, demo.classId);
    const record = T.getByRole('button', { name: 'Record the lesson' });
    for (const [on, rule] of [[false, true], [true, false]]) {
      await put('admin/recording', { on }); await put('orgs/rec-org', { policy: { recordLessons: rule } });
      await T.waitForTimeout(300);
      if (await record.count()) throw Error('Recording should not be offered while it is off.');
      const said = await askServer();
      if (!/Recording is off for your organisation/.test(said)) throw Error('Recording started while it was off: ' + said);
    }
    if (await get('lessonRecordings/sneaky') || await T.evaluate(() => localStorage.getItem('mockDaily'))) throw Error('Nothing should reach Daily while recording is off.');
    // On: a group room never offers it; the main room does, and says what will happen first.
    await put('orgs/rec-org', { policy: { recordLessons: true } });
    await record.waitFor();
    await openRoom(T, { ...room, url: 'mock:/r-abc?n=3', title: 'Group 1' });
    await record.waitFor({ state: 'detached' });
    await openRoom(T);
    await record.click();
    const sure = T.getByRole('dialog', { name: 'Record this lesson?' });
    await sure.getByText(/anyone who joins later/).waitFor();
    await sure.getByText(/30 days/).waitFor();
    await axe(T, 'The question before recording', A11Y_FOUND);
    await sure.getByRole('button', { name: 'Start recording' }).click();
    const stop = T.getByRole('button', { name: 'Stop recording' });
    await stop.waitFor();
    await T.locator('.lrec-notice', { hasText: 'This lesson is being recorded' }).waitFor();
    await axe(T, 'A call being recorded', A11Y_FOUND);
    // A learner who joins now, on a phone, is told; and can see no recording.
    const L = await s.ctx.newPage();
    await L.setViewportSize({ width: 390, height: 844 });
    await L.goto(`${BASE}/dev.html?as=Mia`);
    await L.waitForFunction(() => window.__mockDone && sessionStorage.getItem('mockuid') !== 'teacher1');
    await L.goto(`${BASE}/learn/${demo.itemId}`);
    await openRoom(L);
    await L.locator('.lrec-notice', { hasText: 'This lesson is being recorded' }).waitFor();
    if (await L.getByRole('button', { name: /Stop recording|Record the lesson/ }).count()) throw Error('A learner should have no recording controls.');
    if (await L.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) throw Error('The call scrolls sideways on a phone.');
    await axe(L, 'A learner’s call being recorded on a phone', A11Y_FOUND);
    await openRoom(L, { ...room, url: 'mock:/r-abc?n=3', title: 'Group 1' });
    await L.locator('.lrec-notice', { hasText: 'This room isn’t' }).waitFor();
    // Leaving the call stops it, and the notice comes down for everyone.
    await openRoom(T); await T.locator('.ks .ks-leave').click();
    const over = () => T.waitForFunction((c) => JSON.parse(localStorage.mockfs)[`classes/${c}/live/recording`]?.on === false, demo.classId);
    await over();
    await openRoom(L); await L.locator('.ks .ks-leave').waitFor(); await L.waitForTimeout(300);
    if (await L.locator('.lrec-notice').count()) throw Error('The notice should come down when recording stops.');
    await L.locator('.ks .ks-leave').click();
    // The lesson and the class list it. Learners have nothing until it is shared.
    await L.goto(`${BASE}/`);
    await L.getByText('Present perfect: experiences').first().waitFor(); await L.getByRole('dialog', { name: 'Choose a profile picture' }).getByRole('button', { name: 'Later' }).click();
    if (await L.getByText('Lesson recordings').count()) throw Error('A learner should not see a recording that isn’t shared.');
    await T.goto(`${BASE}/class/${demo.classId}?tab=reports`);
    const panel = T.locator('.lrec-panel');
    await panel.getByRole('button', { name: /^Watch / }).waitFor();
    await panel.getByText(/^Will be deleted on /).waitFor();
    await axe(T, 'A class’s recordings', A11Y_FOUND);
    await panel.getByRole('button', { name: /^Watch / }).click();
    await T.locator('.lrec-watch video').waitFor();
    await T.locator('.lrec-watch').getByRole('button', { name: 'Close' }).click();
    await panel.getByRole('switch', { name: 'Shared with the class' }).click();
    await T.getByRole('button', { name: 'Share', exact: true }).last().click();
    await L.getByRole('heading', { name: 'Lesson recordings' }).waitFor();
    await L.locator('.lrec-open').click();
    await L.locator('.lrec-watch video').waitFor();
    await axe(L, 'A learner watching a shared recording on a phone', A11Y_FOUND);
    if (await L.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) throw Error('The recording scrolls sideways on a phone.');
    await L.locator('.lrec-watch').getByRole('button', { name: 'Close' }).click();
    // On the teacher’s phone, then deleted for everyone.
    await T.setViewportSize({ width: 390, height: 844 });
    await panel.scrollIntoViewIfNeeded();
    if (await T.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) throw Error('The recordings scroll sideways on a phone.');
    await panel.getByRole('button', { name: 'Delete the recording' }).click();
    await T.getByText(/You can’t undo this/).waitFor();
    await T.getByRole('button', { name: 'Delete recording', exact: true }).click();
    await panel.getByText(/No recordings yet/).waitFor();
    await L.getByRole('heading', { name: 'Lesson recordings' }).waitFor({ state: 'detached' });
    const calls = await T.evaluate(() => JSON.parse(localStorage.getItem('mockDaily')));
    if (calls.filter((c) => c.endsWith('/recordings/start')).length !== 1 || !calls.some((c) => c.startsWith('DELETE /recordings/')) || calls.some((c) => c.includes('/rooms/r-'))) throw Error('What reached Daily was not right: ' + calls.join(', '));
    // The call inside the lesson: the same button in its controls, and the notice at the top for everyone.
    await put('publicSettings/rooms', { lessonScreen: true });
    await T.setViewportSize({ width: 1440, height: 900 });
    await T.goto(teach);
    await openRoom(T);
    const pane = T.locator('.rm-pane');
    await pane.getByRole('button', { name: 'Record the lesson' }).click();
    await sure.getByRole('button', { name: 'Start recording' }).click();
    await pane.locator('.lrec-notice', { hasText: 'This lesson is being recorded' }).waitFor();
    await pane.getByRole('button', { name: 'Stop recording' }).waitFor();
    await axe(T, 'Recording inside the lesson', A11Y_FOUND);
    await L.goto(`${BASE}/learn/${demo.itemId}`);
    await openRoom(L);
    for (const [width, height] of [[390, 844], [1440, 900]]) {
      await L.setViewportSize({ width, height });
      await L.locator('.rm-strip .lrec-notice', { hasText: 'This lesson is being recorded' }).waitFor();
      if (await L.getByRole('button', { name: /Stop recording|Record the lesson/ }).count()) throw Error('A learner should have no recording controls.');
      if (await L.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) throw Error(`The call scrolls sideways at ${width}.`);
      await axe(L, `A learner in a recorded lesson at ${width}`, A11Y_FOUND);
    }
    // The teacher’s phone: the notice and Stop are in the strip.
    await openRoom(T);
    await T.setViewportSize({ width: 390, height: 844 });
    await T.locator('.rm-strip.teacher .lrec-notice').waitFor();
    await T.locator('.rm-strip.teacher').getByRole('button', { name: 'Stop recording' }).click();
    await over();
    await T.locator('.lrec-notice').waitFor({ state: 'detached' });
    // The switches: the organisation’s rule, there only once ELT Suite has turned recording on.
    await T.setViewportSize({ width: 1440, height: 900 });
    await T.goto(`${BASE}/org-admin?org=rec-org&tab=rules`);
    const rule = T.getByRole('switch', { name: 'Teachers can record online lessons' });
    await rule.waitFor();
    if (await rule.getAttribute('aria-checked') === 'false') throw Error('The organisation’s rule should be on.');
    await put('admin/recording', { on: false });
    await rule.waitFor({ state: 'detached' });
    return s;
  },
  'Account deletion confirmation': async (b) => {
    const s = await session(b);
    await s.p.goto(`${BASE}/settings#set-sign-in-and-security`);
    await s.p.getByRole('button',{name:'Delete…',exact:true}).click();
    const dialog=s.p.getByRole('dialog',{name:'Delete account',exact:true});
    const action=dialog.getByRole('button',{name:'Delete my account',exact:true});
    if(await action.isEnabled())throw Error('Blank confirmation enables deletion');
    await dialog.getByText('Your classes, your learners’ accounts and work, and your files go for good.').waitFor();
    if(await dialog.getByText(/super admin|only admin/).count())throw Error('A teacher who runs nothing is told about admins');
    await dialog.getByText('The teachers you share a class of yours with lose it too.').waitFor();
    await dialog.getByRole('textbox').fill('DELETE');
    await s.p.evaluate(()=>localStorage.setItem('mockDeleteError','Sign out and sign in again before deleting an account. Nothing has been deleted.'));
    await action.click();
    await dialog.getByRole('alert').waitFor();
    if(await s.p.evaluate(()=>!!localStorage.getItem('mockDeleteRequest')))throw Error('Rejected deletion was accepted');
    await s.p.evaluate(()=>localStorage.removeItem('mockDeleteError'));
    await action.click();
    await s.p.waitForFunction(()=>JSON.parse(localStorage.getItem('mockDeleteRequest')||'{}').uid==='teacher1');
    await s.p.getByRole('heading',{name:'You need to sign in to see this.',exact:true}).waitFor();
    await s.p.getByText('Your account, your classes and your files are being deleted.').waitFor();
    return s;
  },
  'A paused account: one page over everything, and its own words when it is being deleted': async (b) => {
    const s = await session(b); const p = s.p;
    const account = (v) => p.evaluate(async (v) => { const f = await import('/test/mock/firestore.ts'); await f.setDoc(f.doc({}, 'accounts/teacher1'), v, { merge: true }); }, v);
    await p.goto(`${BASE}/class/${s.demo.classId}`);
    await see(p, 'text=Demo class', 'a class');
    await account({ suspended: true });
    await p.getByRole('heading', { name: 'Your account is paused' }).waitFor();
    await p.getByText('If you were changing something when it was paused, the last change may not be saved.').waitFor();
    // Nothing else is left on the page to write in: no search, chats or bar.
    await p.keyboard.press('Control+k');
    await p.waitForTimeout(400);
    if (await p.locator('[role=dialog], input, textarea, [contenteditable=true]').count()) throw Error('Something can still be written in while the account is paused');
    await account({ suspended: true, deletionRequested: true });
    await p.getByRole('heading', { name: 'Your account is being deleted' }).waitFor();
    if (await p.getByText('are kept').count()) throw Error('An account being deleted is told that its work is kept');
    await account({ suspended: false, deletionRequested: false });
    await see(p, 'text=Demo class', 'the class again');
    return s;
  },
  'Sign in as: a teacher’s own visits, status and time zone stay theirs, and Sign out goes back to the super admin': async (b) => {
    const s = await session(b, { owner: true });
    await s.p.evaluate(() => {
      const a = JSON.parse(localStorage.mockauth); a.zed = { uid: 'zed', email: 'zed@example.com', displayName: 'Zed Moss' }; localStorage.mockauth = JSON.stringify(a);
      const fs = JSON.parse(localStorage.getItem('mockfs')); fs['users/zed'] = { role: 'teacher', displayName: 'Zed Moss', email: 'zed@example.com', onboarding: 'done', tz: 'Asia/Tokyo' }; fs['zones/zed'] = { tz: 'Asia/Tokyo', at: 1 }; localStorage.setItem('mockfs', JSON.stringify(fs));
    });
    const openZed = async () => {
      await s.p.goto(`${BASE}/admin?tab=teachers&t=zed`);
      const go = s.p.getByRole('button', { name: 'Sign in as Zed' });
      await go.waitFor({ timeout: 30000 });
      const [tab] = await Promise.all([s.ctx.waitForEvent('page'), go.click()]);
      await see(tab, '.proxy-bar:has-text("Viewing as Zed Moss")', 'the teacher’s view', 30000);
      return tab;
    };
    const tab = await openZed();
    await tab.goto(`${BASE}/`);
    await see(tab, '.proxy-bar:has-text("Viewing as Zed Moss")', 'the teacher’s view after a reload', 30000);
    await tab.goto(`${BASE}/timetable`);
    await see(tab, '.proxy-bar', 'the teacher’s timetable', 30000);
    await tab.waitForTimeout(2500);
    const left = await tab.evaluate(async () => {
      const fs = JSON.parse(localStorage.getItem('mockfs')), d = await import('/test/mock/database.ts');
      return { zone: fs['zones/zed'].tz, tz: fs['users/zed'].tz, visits: Object.keys(fs).filter((k) => k.startsWith('usage/zed')).length, status: (await d.get(d.ref({}, 'presence/zed'))).val() };
    });
    if (left.zone !== 'Asia/Tokyo' || left.tz !== 'Asia/Tokyo') throw Error('Looking as a teacher changed their time zone: ' + JSON.stringify(left));
    if (left.visits || left.status) throw Error('Looking as a teacher counts as their visit, or shows them online: ' + JSON.stringify(left));
    // Sign out inside the view ends it: the tab closes, or starts again as the super admin.
    await tab.getByRole('button', { name: /^Account/ }).click();
    await tab.getByRole('menuitem', { name: 'Sign out' }).click();
    if (!tab.isClosed()) await Promise.race([tab.waitForEvent('close', { timeout: 20000 }), tab.waitForFunction(() => !sessionStorage.getItem('ll.proxy') && !document.querySelector('.proxy-bar') && !/view…/.test(document.body.innerText), null, { timeout: 20000 })]);
    await s.p.reload();
    await s.p.getByRole('button', { name: 'Sign in as Zed' }).waitFor({ timeout: 30000 });
    return s;
  },
  'Admin account deletion confirmation': async (b) => {
    const s=await session(b,{owner:true});
    await s.p.goto(`${BASE}/admin`);
    await s.p.click('.hq-nav-i:has-text("Teachers")');
    await s.p.click('.hq-table tbody tr >> nth=0');
    await s.p.locator('.hq-foot-more button').click();
    await s.p.getByRole('menuitem',{name:'Delete the account…',exact:true}).click();
    const dialog=s.p.getByRole('dialog',{name:'Delete account',exact:true});
    await dialog.getByText('Type DELETE to confirm').waitFor();
    await dialog.getByRole('button',{name:'Cancel',exact:true}).click();
    if(await s.p.evaluate(()=>!!localStorage.getItem('mockDeleteRequest')))throw Error('Cancel submitted deletion');
    return s;
  },
  'Admin: jump to a page by name': async (b) => {
    const s = await session(b, { owner: true });
    await s.p.goto(`${BASE}/admin`);
    const jump = s.p.getByRole('textbox', { name: 'Jump to a page in Super Admin' });
    await jump.fill('models');
    await see(s.p, '.hq-nav-i:has-text("AI models")', 'a page found by what it does');
    if (await s.p.locator('.hq-nav-i').count() !== 1) throw new Error('Jump to should list only the matching pages.');
    await jump.press('Enter');
    await see(s.p, 'h1:has-text("AI models")', 'the page, opened with Enter');
    await see(s.p, '.hq-nav-i.on:has-text("AI models")', 'the page marked in the menu');
    if (await s.p.locator('.hq-nav-i').count() < 10) throw new Error('The whole menu should come back after jumping.');
    return s;
  },
  'Document right-click: one line for highlight, one for colour': async (b) => {
    const s = await session(b, { owner: true });
    const d = await newFile(s, 'Collab document');
    const text = d.getByRole('textbox', { name: 'Document text', exact: true });
    await text.click(); await d.keyboard.type('learners compare two cafés and choose one');
    await d.keyboard.press('ControlOrMeta+a');
    await d.locator('.ProseMirror p').first().click({ button: 'right' });
    const menu = d.locator('.editor-ctx'); await menu.waitFor();
    const hl = menu.getByRole('group', { name: 'Highlight', exact: true }), tc = menu.getByRole('group', { name: 'Colour', exact: true });
    for (const line of [hl, tc]) {
      const dots = await line.locator('button, label').evaluateAll(els => els.map(e => Math.round(e.getBoundingClientRect().top)));
      if (new Set(dots).size !== 1) throw new Error('Each colour line should keep its swatches on one line.');
    }
    if (process.env.SHOT) await d.screenshot({ path: process.env.SHOT });
    await hl.getByRole('radio', { name: 'Blue' }).click();
    if (!await d.locator('.ProseMirror mark').count()) throw new Error('Picking a highlight should mark the text.');
    await d.locator('.ProseMirror p').first().click({ button: 'right' }); await menu.waitFor();
    if (await tc.getByRole('radio').count() > 6) throw new Error('The right-click menu should keep to a few text colours.');
    await tc.getByRole('radio', { name: 'Green' }).click();
    return s;
  },
  'Dark mode: no light patches, readable text and dark hover states': async (b) => {
    const s = await session(b, { owner: true });
    const { scan, sweep } = await import('./dark.mjs');
    await s.p.evaluate(() => localStorage.setItem('ll.theme', 'dark'));
    const found = [];
    for (const r of ['/', '/classes', '/my-files', '/resource-hub', '/settings', '/admin', '/timetable', '/collab', '/linguistics']) {
      await s.p.goto(BASE + r); await s.p.waitForTimeout(1200);
      found.push(...await scan(s.p, r), ...await sweep(s.p, r + ' hover', 'main button:visible, nav a:visible, nav button:visible', 20));
    }
    const d = await newFile(s, 'Collab document');
    await d.getByRole('menuitem', { name: 'Format', exact: true }).click();
    found.push(...await scan(d, 'Collab'), ...await sweep(d, 'Collab menu hover', '.document-menu-popup [role^=menuitem]', 12));
    // Pictures, covers and the today chip are meant to keep their colours.
    const real = found.filter(f => !/rh-cover|rh-activity-art|today|SVG|svg|CANVAS|IMG/.test(f.el));
    if (real.length) throw new Error('Dark mode problems: ' + real.slice(0, 6).map(f => `${f.where} ${f.kind} ${f.el.slice(-60)} “${f.text ?? ''}”`).join(' · '));
    return s;
  },
  'Settings': async (b) => {
    const s = await session(b);
    await s.p.goto(`${BASE}/settings`);
    await see(s.p, 'nav[aria-label="Settings"] .stg-place', 'Settings').catch(async e => { throw Error(e.message + ' at ' + s.p.url() + ' · ' + (await s.p.locator('body').innerText()).slice(0, 900)); });
    await axe(s.p, 'Settings', A11Y_FOUND);
    return s;
  },
  'Settings: messages, notifications and read receipts are together, text size has its own part, and the chosen group can be read': async (b) => {
    const s = await session(b, { as: 'Mia' }); const p = s.p;
    const reads = () => p.locator('.stg-place.on:not(.is-you) span, .stg-place.is-you.on b').first().evaluate((el) => {
      const lum = (c) => { const [r, g, bl] = c.map((v) => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * bl; };
      const px = (c) => { const x = document.createElement('canvas').getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data].slice(0, 3); };
      const a = lum(px(getComputedStyle(el).color)), c = lum(px(getComputedStyle(el.closest('a')).backgroundColor)); return (Math.max(a, c) + 0.05) / (Math.min(a, c) + 0.05);
    });
    await p.goto(BASE + '/settings'); await p.locator('.stg-place.on').waitFor();
    if (await reads() < 4.5) throw Error('A learner can’t read the group they chose in Settings.');
    for (const name of ['Spelling', 'Messages']) { await p.locator('.stg-side').getByRole('link', { name, exact: true }).click(); await p.locator(`.set-sec[data-title="${name}"]`).waitFor(); }
    await p.goto(`${BASE}/dev.html?as=teacher`); await p.waitForFunction(() => window.__mockDone && sessionStorage.getItem('mockuid') === 'teacher1');
    await p.goto(BASE + '/settings#set-messages'); const part = p.locator('#set-messages'); await part.getByText('Notifications on this device', { exact: true }).waitFor();
    await part.getByRole('switch', { name: 'Read receipts' }).click();
    await p.waitForFunction(() => JSON.parse(localStorage.mockfs)['users/teacher1'].msgPrefs?.receipts === false);
    if (await reads() < 4.5) throw Error('A teacher can’t read the group they chose in Settings.');
    // From your menu: the four sizes, and the rest in Settings, also when Settings is already open.
    await p.locator('.suite-topbar .avatar').click(); await p.getByRole('menuitem', { name: 'Text size and reading' }).click(); await p.getByRole('menuitem', { name: 'More in Settings' }).click();
    const reading = p.locator('#set-text-size-and-reading'); await reading.getByRole('switch', { name: 'High contrast' }).click(); await p.locator('html.rd-contrast').waitFor(); await reading.getByRole('switch', { name: 'High contrast' }).click();
    await axe(p, 'Settings: look and feel', A11Y_FOUND);
    return s;
  },
  'Search: a learner finds their lessons and discussions, a teacher finds help, and the window keeps to its width': async (b) => {
    const s = await session(b); const p = s.p; const box = p.locator('.sp-input');
    const open = async () => { await p.keyboard.press('Control+k'); await box.waitFor(); };
    const found = (group, title) => p.locator(`.sp-group[aria-label="${group}"] .sp-row`, { hasText: title }).first();
    await p.evaluate((d) => {
      const fs = JSON.parse(localStorage.mockfs), at = `classes/${d.classId}/threads/`, t = { author: { uid: 'teacher1', name: 'Arda', role: 'teacher' }, createdAt: Date.now(), lastAt: Date.now(), taskId: null, replyCount: 0, text: '', body: '' };
      fs[at + 'seen'] = { ...t, title: 'Where do penguins live', approved: true, hidden: false }; fs[at + 'unseen'] = { ...t, title: 'Hidden penguins', approved: true, hidden: true };
      localStorage.mockfs = JSON.stringify(fs);
    }, s.demo);
    await p.goto(BASE + '/'); await p.locator('.suite-topbar .sp-pill').waitFor(); await open();
    const w = await p.locator('.sp-back > .sp').boundingBox(); if (w.width > 760) throw Error(`The search window should be 760 px wide, not ${w.width}.`);
    await box.fill('How do I print a worksheet?'); await found('Help', 'Print or export a worksheet').click();
    await p.locator('.help-panel').getByRole('heading', { name: 'Print or export a worksheet' }).waitFor(); await p.keyboard.press('Escape');
    await open(); await box.fill('zebra quartz'); await p.getByRole('button', { name: 'Ask Help: “zebra quartz”' }).waitFor();
    for (const [q, row] of [['read receipts', 'Read receipts'], ['text size', 'Text size and reading']]) { await box.fill(q); await found('Settings', row).waitFor(); }
    await p.keyboard.press('Escape');
    await p.goto(`${BASE}/dev.html?as=Mia`); await p.waitForFunction(() => window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')));
    await p.goto(BASE + '/messages'); await p.locator('.learner-top').waitFor(); await open();
    const filters = (await p.locator('.sp-filters button').allInnerTexts()).join('|'); if (filters !== 'Everything|Lessons|Messages|Notebook') throw Error('A learner is offered teachers’ places to search: ' + filters);
    await box.fill('penguins'); await found('Discussions', 'Where do penguins live').waitFor(); if (await found('Discussions', 'Hidden').count()) throw Error('Search shows a learner a hidden discussion.');
    await box.fill('Pack'); await axe(p, 'Learner’s search', A11Y_FOUND); await found('Lessons', 'Pack test').click(); await p.waitForURL(/\/learn\//);
    return s;
  },
  'Settings name change retries a failed profile sync before claiming success': async b => {
    const s = await session(b);
    await s.p.goto(BASE + '/settings');
    await s.p.getByRole('button', { name: 'Change name' }).click();
    await s.p.getByRole('textbox', { name: 'Your name' }).fill('Arda Test Name');
    await s.p.evaluate(() => sessionStorage.setItem('mockfs-faults', JSON.stringify([{ op: 'update', path: 'users/teacher1', count: 1, code: 'unavailable' }])));
    await s.p.getByRole('button', { name: 'Save', exact: true }).click();
    await see(s.p, '[role="alert"]:has-text("colleagues may still see your old name")', 'partial failure explains the name mismatch');
    const partial = await s.p.evaluate(async () => ({ auth: (await import('/src/lib/firebase.ts')).auth.currentUser?.displayName, profile: JSON.parse(localStorage.getItem('mockfs'))['users/teacher1']?.displayName }));
    if (partial.auth !== 'Arda Test Name' || partial.profile === 'Arda Test Name') throw Error('The injected partial update did not leave Auth and Firestore names distinct');
    if (await s.p.getByRole('status').filter({ hasText: 'Your name is changed' }).count()) throw Error('A partial name change was announced as complete');
    await s.p.evaluate(() => sessionStorage.removeItem('mockfs-faults'));
    await s.p.getByRole('button', { name: 'Save', exact: true }).click();
    await see(s.p, '[role="status"]:has-text("Your name is changed")', 'success appears only after profile sync');
    const saved = await s.p.evaluate(() => JSON.parse(localStorage.getItem('mockfs'))['users/teacher1']?.displayName);
    if (saved !== 'Arda Test Name') throw Error('Retry did not update the shared profile');
    await s.p.reload();
    await see(s.p, '.set-name:has-text("Arda Test Name")', 'the name persists after reload');
    return s;
  },
  'Colleagues': async (b) => {
    const s = await session(b);
    // No colleagues yet: how to invite one. The old address opens the same thing in People.
    await s.p.goto(`${BASE}/colleagues`);
    await see(s.p, '.pp-chips button.on:has-text("Colleagues")', 'Colleagues in People').catch(async e => { throw Error(e.message + ' at ' + s.p.url() + ' · ' + (await s.p.locator('body').innerText()).slice(0, 900)); });
    await see(s.p, '.pp-side:has-text("No colleagues yet")', 'what to do when there are no colleagues');
    await s.p.getByRole('button', { name: 'New', exact: true }).click();
    await s.p.getByRole('menuitem', { name: 'Invite a colleague…' }).click();
    await see(s.p, 'button:has-text("Make an invitation link")', 'the invitation when there are no colleagues');
    await axe(s.p, 'People: inviting a colleague', A11Y_FOUND);
    // With an organisation and colleagues (test/mock/colleagues.ts).
    await s.p.goto(`${BASE}/dev.html?seed&colleagues&as=teacher`);
    await s.p.waitForFunction(() => !!localStorage.getItem('mockcolleagues'), null, { timeout: 30000 });
    await s.p.goto(`${BASE}/colleagues`);
    const group = (name) => s.p.getByRole('group', { name });
    await group(/^Harbour School · 6$/).waitFor();
    await group('Around now').getByRole('option', { name: /Lena Park/ }).waitFor();
    await group(/^Elsewhere · 2$/).getByRole('option', { name: /Yuki Tanaka/ }).waitFor();
    await axe(s.p, 'Colleagues', A11Y_FOUND);
    await s.p.getByRole('option', { name: /Lena Park/ }).click();
    await see(s.p, 'h3:has-text("About Lena")', 'her profile');
    await see(s.p, '.pp-thing:has-text("Speaking rubric")', 'what she shared');
    await see(s.p, '.pp-thing:has-text("B2 Evening")', 'the class you teach together');
    await see(s.p, '.chat-head button[aria-label="Video call"]', 'the call buttons');
    await axe(s.p, 'Colleague', A11Y_FOUND);
    // Everything shared, each way, and a way to stop sharing what is yours.
    await s.p.getByRole('button', { name: /^See all/ }).click();
    await s.p.locator('.pp-thing', { hasText: 'Present perfect: experiences' }).getByRole('button', { name: /Stop sharing/ }).waitFor();
    await s.p.getByRole('searchbox', { name: 'Find a person, group or message' }).fill('spanish');
    await see(s.p, '.pp-row:has-text("Tomás Rivera") .pp-mark', 'a search by language');
    await s.p.click('.pp-row:has-text("Tomás Rivera")');
    // Writing opens the chat with them in the same place.
    await s.p.getByRole('button', { name: 'Write to Tomás' }).click();
    await see(s.p, '[aria-label="Message history"]', 'the chat with him');
    if (!new URL(s.p.url()).pathname.startsWith('/people')) throw new Error('Writing left People');
    return s;
  },
  'People: home': async (b) => {
    const s = await session(b); const d = await seedPeople(s.p, BASE);
    await s.p.goto(`${BASE}/people`);
    await s.p.getByRole('heading', { level: 1, name: 'People' }).waitFor();
    await see(s.p, '.pp-home h2:has-text(", Arda")', 'the greeting');
    await see(s.p, '.pp-home header p:has-text("Two people are waiting for you")', 'who is waiting');
    await see(s.p, '.pp-card:has-text("Lena Park"):has-text("Online")', 'who is around');
    await see(s.p, '.pp-box:has-text("Speaking rubric, B2")', 'what was shared lately');
    await see(s.p, '.pp-box:has-text("Teachers’ team")', 'your groups');
    const wait = s.p.getByRole('group', { name: 'Waiting for you' });
    await wait.getByRole('option', { name: /Lena Park.*2 new/ }).waitFor();
    if (await wait.getByRole('option').count() !== 2) throw Error('Only unread chats belong under Waiting for you');
    await s.p.getByRole('group', { name: 'Recent' }).getByRole('option', { name: /Demo class/ }).waitFor();
    await axe(s.p, 'People: home', A11Y_FOUND);
    await s.p.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
    await axe(s.p, 'People: home, dark', A11Y_FOUND);
    // The filters, words inside messages, and the keys.
    await s.p.getByRole('button', { name: 'Groups', exact: true }).click();
    if (await s.p.getByRole('option', { name: /Mia Chan/ }).count()) throw Error('Groups shows a learner');
    await s.p.getByRole('button', { name: 'Learners', exact: true }).click();
    await s.p.getByRole('option', { name: /Mia Chan/ }).waitFor();
    await s.p.locator('body').press('/');
    await s.p.keyboard.type('two turns');
    await s.p.getByRole('group', { name: 'Messages' }).getByRole('option', { name: /turns/ }).waitFor();
    await s.p.keyboard.press('ArrowDown'); await s.p.keyboard.press('Enter');
    await s.p.waitForURL((u) => u.searchParams.get('c') === d.lenaChat && !!u.searchParams.get('m'));
    await see(s.p, '.bub-doc:has-text("nobody waits more than two turns")', 'the message that was found');
    // One People in the apps list, and neither of the two it took over.
    await s.p.locator('.apps-grid-anchor button').first().click();
    const apps = await s.p.getByRole('group', { name: 'Apps', exact: true }).innerText();
    if (!/People/.test(apps) || /Messages|Colleagues/.test(apps)) throw Error('The apps should have one People: ' + apps.replace(/\s+/g, ' '));
    return s;
  },
  'People: a colleague’s chat': async (b) => {
    const s = await session(b); const d = await seedPeople(s.p, BASE);
    await s.p.setViewportSize({ width: 1440, height: 900 });
    await s.p.goto(`${BASE}/people`);
    await s.p.getByRole('option', { name: /Lena Park/ }).click();
    await s.p.waitForURL((u) => u.pathname === '/people' && u.searchParams.get('c') === d.lenaChat);
    const pane = s.p.getByRole('complementary', { name: 'About Lena' });
    await pane.getByText('Speaking rubric, B2').waitFor();
    await pane.getByText('B2 Evening').waitFor();
    await pane.getByText('Head of English').waitFor();
    await see(s.p, '.chat-head:has-text("Online")', 'whether she is around');
    if (!await s.p.getByRole('group', { name: 'Waiting for you' }).getByRole('option', { name: /Lena Park/ }).count()) throw Error('The open chat jumped down the list');
    await axe(s.p, 'People: a colleague’s chat', A11Y_FOUND);
    const box = s.p.locator('.chat-box .ProseMirror');
    await box.click(); await s.p.keyboard.type('I’ll read it tonight.'); await s.p.keyboard.press('Enter');
    await see(s.p, '.bub.mine .bub-doc:has-text("I’ll read it tonight.")', 'the message');
    // Deleting takes one press, and the usual notice brings the message back.
    const sent = s.p.locator('.bub.mine').last();
    await sent.hover(); await sent.getByRole('button', { name: 'More', exact: true }).click(); await s.p.getByRole('menuitem', { name: 'Delete', exact: true }).click();
    await sent.getByText('Message deleted', { exact: true }).waitFor();
    await s.p.getByText('Message deleted.', { exact: true }).waitFor();
    await s.p.getByRole('button', { name: 'Undo', exact: true }).click();
    await see(s.p, '.bub.mine .bub-doc:has-text("I’ll read it tonight.")', 'the message again');
    // Cancel on a reply, or on changing an older message, leaves what was being written.
    const menuOn = async (name) => { await sent.hover(); await sent.getByRole('button', { name: 'More', exact: true }).click(); await s.p.getByRole('menuitem', { name, exact: true }).click(); };
    const cancel = async () => { await s.p.locator('.chat-replying').getByRole('button', { name: 'Cancel', exact: true }).click(); await s.p.locator('.chat-replying').waitFor({ state: 'detached' }); };
    const half = async (when) => { await s.p.waitForTimeout(200); if ((await box.innerText()).trim() !== 'Half a thought') throw Error(`${when} threw away what was being written: ${await box.innerText()}`); };
    await box.click(); await s.p.keyboard.type('Half a thought');
    await sent.hover(); await sent.getByRole('button', { name: 'Reply', exact: true }).click(); await cancel(); await half('Cancel on a reply');
    await menuOn('Edit'); await s.p.waitForFunction(() => document.querySelector('.chat-box .ProseMirror')?.textContent.includes('tonight')); await cancel(); await half('Cancel on an edit');
    await box.click(); await s.p.keyboard.press('Control+a'); await s.p.keyboard.press('Delete');
    // Read receipts off: opening the chat and Mark as read tell nobody. A forwarded message is someone else’s words.
    await s.p.evaluate(async (id) => {
      const { saveMsgPrefs, sendMsg } = await import('/src/lib/chat.ts'), { doc, getDoc, updateDoc } = await import('/test/mock/firestore.ts');
      await saveMsgPrefs('teacher1', { receipts: false }); await updateDoc(doc({}, 'chats', id), { read: {} });
      const c = { id, ...(await getDoc(doc({}, 'chats', id))).data() }, say = (key, name, text, more) => sendMsg(c, { key, name, role: 'teacher' }, { text, content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] }, blocks: 0, mentions: [], ...more });
      await say('teacher1', 'Arda', 'Passed on', { fwd: { name: 'Mia Chan', at: Date.now() } }); await say('t-lena', 'Lena Park', 'Did you see it?');
    }, d.lenaChat);
    await s.p.locator('.bub.theirs', { hasText: 'Did you see it?' }).waitFor(); await s.p.reload();
    await s.p.locator('.bub.theirs', { hasText: 'Did you see it?' }).waitFor(); await s.p.waitForTimeout(400);
    const now = await s.p.evaluate((id) => JSON.parse(localStorage.mockfs)['chats/' + id], d.lenaChat);
    if (!(now.seen.teacher1 >= now.lastAt)) throw Error('Opening the chat did not mark it read');
    if (now.read?.teacher1) throw Error('With read receipts off, the others were still told');
    const passed = s.p.locator('.bub.mine', { hasText: 'Passed on' }).last(); await passed.hover(); await passed.getByRole('button', { name: 'More', exact: true }).click();
    await s.p.getByRole('menuitem', { name: 'Delete', exact: true }).waitFor();
    if (await s.p.getByRole('menuitem', { name: 'Edit', exact: true }).count()) throw Error('A forwarded message can be edited, under the name of whoever wrote it');
    await s.p.keyboard.press('Escape');
    await s.p.getByRole('button', { name: 'Add', exact: true }).click();
    for (const name of ['File from My Files…', 'Record together…']) await s.p.getByRole('menuitem', { name }).waitFor();
    await s.p.locator('[role^=menuitem]', { hasText: 'Show formatting' }).click();
    await see(s.p, '.chat-editor:not(.plain) .toolbar', 'the formatting tools');
    // Narrower: the person opens from a button, and Escape closes it and gives focus back.
    await s.p.setViewportSize({ width: 1024, height: 768 });
    if (await pane.isVisible()) throw Error('Two panes should not leave room for the person');
    await s.p.getByRole('button', { name: 'About Lena' }).click();
    await pane.waitFor();
    await axe(s.p, 'People: the person over the chat', A11Y_FOUND);
    await s.p.keyboard.press('Escape'); await pane.waitFor({ state: 'hidden' });
    if (!await s.p.getByRole('button', { name: 'About Lena' }).evaluate((el) => el === document.activeElement)) throw Error('Focus did not go back to About Lena');
    return s;
  },
  'People: writing without a connection': async (b) => {
    const s = await session(b); const d = await seedPeople(s.p, BASE);
    await s.p.goto(`${BASE}/people?c=${d.lenaChat}`);
    const box = s.p.locator('.chat-box .ProseMirror'), mine = (words) => s.p.locator('.bub.mine', { hasText: words });
    const send = async (words) => { await box.click(); await s.p.keyboard.type(words); await s.p.keyboard.press('Enter'); await mine(words).waitFor(); };
    await box.waitFor();
    await s.p.evaluate(() => sessionStorage.setItem('mockfs-queue', '1'));
    await s.ctx.setOffline(true);
    // One message after another goes in, and each says it is waiting. Deleting one can still be undone.
    await send('First, on the train'); await send('Second, in the tunnel'); await send('A slip');
    for (const words of ['First, on the train', 'Second, in the tunnel']) await mine(words).getByRole('img', { name: 'Waiting to send', exact: true }).waitFor();
    await mine('A slip').hover(); await mine('A slip').getByRole('button', { name: 'More', exact: true }).click(); await s.p.getByRole('menuitem', { name: 'Delete', exact: true }).click();
    await s.p.getByRole('button', { name: 'Undo', exact: true }).click(); await mine('A slip').waitFor();
    await axe(s.p, 'Messages waiting for a connection', A11Y_FOUND);
    await s.ctx.setOffline(false);
    await s.p.getByRole('img', { name: 'Waiting to send', exact: true }).first().waitFor({ state: 'detached' });
    // Turned down once the connection is back: the words return to the box, above what was written since.
    await s.p.evaluate(() => sessionStorage.setItem('mockfs-queue', 'refuse'));
    await s.ctx.setOffline(true); await send('Not wanted'); await box.click(); await s.p.keyboard.type('Something else');
    await s.ctx.setOffline(false);
    await s.p.getByText('Your words are back in the chat’s writing box.', { exact: false }).waitFor();
    if (!/Not wanted\s+Something else/.test(await box.innerText())) throw Error(`The words of a refused message were lost: ${await box.innerText()}`);
    refusedOnly(s, /permission-denied/);
    return s;
  },
  'People: a learner’s answers that couldn’t be sent': async (b) => {
    const s = await session(b); const d = await seedPeople(s.p, BASE);
    await s.p.evaluate(async (id) => {
      const { sendMsg } = await import('/src/lib/chat.ts'), { doc, getDoc } = await import('/test/mock/firestore.ts');
      const c = { id, ...(await getDoc(doc({}, 'chats', id))).data() };
      await sendMsg(c, { key: 'teacher1', name: 'Arda', role: 'teacher' }, { text: 'She to work', content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'She ' }, { type: 'gap', attrs: { id: 'q1' } }, { type: 'text', text: ' to work.' }] }] }, key: { q1: { kind: 'gap', answers: ['goes'] } }, blocks: 1, mentions: [] });
    }, d.miaChat);
    await s.p.goto(`${BASE}/dev.html?as=Mia`);
    await s.p.waitForFunction(() => !!window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')), null, { timeout: 30000 });
    await s.p.goto(`${BASE}/people?c=${d.miaChat}`);
    const bub = s.p.locator('.bub', { hasText: 'to work.' }).last(), go = bub.getByRole('button', { name: 'Send my answers', exact: true });
    await bub.locator('input').first().click(); await s.p.keyboard.type('goes');
    await s.p.evaluate((id) => sessionStorage.setItem('mockfs-faults', JSON.stringify([{ op: 'set', path: `chats/${id}/msgs/`, count: 1, code: 'unavailable' }])), d.miaChat);
    await go.click();
    const notice = s.p.getByRole('alertdialog').or(s.p.getByRole('dialog')).filter({ hasText: 'We couldn’t send your answers just now.' }).filter({ hasText: 'Check your connection and try again. Your answers are still here.' });
    await notice.waitFor(); if (process.env.SMOKE_SHOT) await s.p.screenshot({ path: process.env.SMOKE_SHOT }); await axe(s.p, 'Answers that couldn’t be sent', A11Y_FOUND);
    await notice.getByRole('button').last().click();
    if (await bub.locator('input').first().inputValue() !== 'goes' || await bub.getByText('1 of 1').count()) throw Error('Answers that weren’t sent must stay in the box, with no marks yet');
    await go.click(); await bub.getByText('1 of 1', { exact: true }).waitFor();
    refusedOnly(s, /unavailable/);
    return s;
  },
  'Joining and signing in: a lost connection is never called a wrong code or PIN': async (b) => {
    const s = await session(b);
    const l = await s.p.evaluate(async (id) => {
      const { addLearners } = await import('/src/lib/learners.ts'), fs = JSON.parse(localStorage.mockfs), c = { id, ...fs['classes/' + id] };
      const [a] = await addLearners(c, ['Zoe Diaz']);
      const now = JSON.parse(localStorage.mockfs); now['inviteCodes/GOOD-2345'] = { maxUses: 1, uses: 0, usedBy: {}, expires: 0, by: 'teacher1', byName: 'Arda', at: Date.now() }; localStorage.mockfs = JSON.stringify(now);
      sessionStorage.removeItem('mockuid'); localStorage.removeItem('mockuid');
      return { ...a, code: c.classCode };
    }, s.demo.classId);
    const drop = (op, path) => s.p.evaluate(([op, path]) => sessionStorage.setItem('mockfs-faults', JSON.stringify([{ op, path, count: 1, code: 'unavailable' }])), [op, path]);
    await s.p.goto(BASE + '/signin?invite');
    await s.p.getByLabel('Invitation code').fill('good 2345'); await drop('get', 'inviteCodes/');
    await s.p.getByRole('button', { name: 'Continue', exact: true }).click();
    await s.p.getByText('No connection. Check your internet and try again.', { exact: true }).waitFor();
    await s.p.getByRole('button', { name: 'Continue', exact: true }).click(); await s.p.getByRole('button', { name: 'Create my account' }).waitFor();
    // A learner signs in, then chooses a PIN of their own.
    await s.p.goto(`${BASE}/join?code=${l.code}`);
    await s.p.getByLabel('Your name').fill('zoe diaz'); await s.p.getByLabel('PIN digit 1').click(); await s.p.keyboard.type(l.pin); await s.p.keyboard.press('Enter');
    await s.p.getByRole('button', { name: 'Later', exact: true }).click();
    await s.p.getByRole('button', { name: 'Account', exact: true }).click(); await s.p.getByRole('menuitem', { name: 'Change my PIN or password', exact: true }).click();
    const win = s.p.getByRole('dialog', { name: 'Change how I sign in' });
    const change = async (now) => { await win.getByLabel('Your current PIN or password').fill(now); await win.getByLabel('New PIN (4 numbers)').fill('4321'); await win.getByLabel('Type it again').fill('4321'); await win.getByRole('button', { name: 'Save', exact: true }).click(); };
    await change('0000'); await win.getByText('That’s not your current PIN or password.', { exact: true }).waitFor();
    await drop('set', 'classes/'); await change(l.pin); await win.getByText('We couldn’t save that just now. Check your internet and try again. Your PIN or password hasn’t changed.', { exact: true }).waitFor();
    await change(l.pin); await win.getByText('Done. Next time, sign in with your new PIN.', { exact: false }).waitFor();
    return s;
  },
  'People: a group someone has left': async (b) => {
    const s = await session(b); await seedPeople(s.p, BASE);
    const write = (patch) => s.p.evaluate(async (patch) => { const { db } = await import('/src/lib/firebase.ts'), { doc, updateDoc } = await import('/test/mock/firestore.ts'); await updateDoc(doc(db, 'chats', 'g-team'), patch); }, patch);
    // The group is looked after beside the chat; with no room for that, from the chat's menu.
    const pane = s.p.getByRole('complementary', { name: 'About this group' });
    await write({ members: ['teacher1', 't-tomas', 't-amira'] }); // Kofi has left, and is still among the names
    await s.p.goto(`${BASE}/people?c=g-team`);
    await pane.getByRole('button', { name: 'Leave the group', exact: true }).waitFor(); await pane.getByRole('button', { name: 'Add people', exact: true }).click();
    const add = s.p.getByRole('dialog', { name: 'Add people' });
    await add.getByRole('option', { name: /Lena Park/ }).or(add.locator('button, label', { hasText: 'Lena Park' })).first().click();
    await add.getByRole('button', { name: 'Add', exact: true }).click();
    const group = () => s.p.evaluate(() => JSON.parse(localStorage.mockfs)['chats/g-team']);
    await s.p.waitForFunction(() => JSON.parse(localStorage.mockfs)['chats/g-team'].members.includes('t-lena'));
    const g = await group(), in_ = [...g.members].sort().join();
    if (Object.keys(g.names).sort().join() !== in_ || Object.keys(g.roles).sort().join() !== in_) throw Error(`The group’s names and roles must be of the people in it: ${JSON.stringify(g)}.`);
    // Somebody else’s group: they say who is in it, so Add people isn’t offered.
    await write({ createdBy: 't-tomas' });
    await add.waitFor({ state: 'detached' });
    await pane.getByRole('button', { name: 'Add people', exact: true }).waitFor({ state: 'detached' });
    if (!await pane.getByRole('button', { name: 'Leave the group', exact: true }).count()) throw Error('Anyone in a group can leave it, and only the teacher who started it adds people.');
    return s;
  },
  'People: a learner’s chat': async (b) => {
    const s = await session(b); const d = await seedPeople(s.p, BASE);
    await s.p.setViewportSize({ width: 1440, height: 900 });
    await s.p.goto(`${BASE}/people?c=${d.miaChat}`);
    await see(s.p, '.chat-head:has-text("Learner in Demo class")', 'the learner’s class');
    const pane = s.p.getByRole('complementary', { name: 'About Mia' });
    await pane.getByRole('heading', { name: 'Mia’s work' }).waitFor();
    await pane.locator('.pp-thing', { hasText: '7 of 8' }).waitFor();
    await pane.locator('.pp-thing', { hasText: 'Due tomorrow' }).or(pane.locator('.pp-thing', { hasText: 'Due on' })).waitFor();
    await axe(s.p, 'People: a learner’s chat', A11Y_FOUND);
    await pane.getByRole('link', { name: 'Open Mia in Demo class' }).click();
    await s.p.waitForURL((u) => u.pathname === `/class/${d.classId}` && u.searchParams.get('learner') === d.mia);
    return s;
  },
  'People: the old addresses': async (b) => {
    const s = await session(b); const d = await seedPeople(s.p, BASE);
    const at = async (from, want) => {
      await s.p.goto(BASE + from);
      await s.p.waitForURL((u) => u.pathname === '/people' && Object.entries(want).every(([k, v]) => u.searchParams.get(k) === v)).catch(() => { throw Error(`${from} led to ${s.p.url()}`); });
    };
    await at(`/messages?c=${d.lenaChat}&m=${d.lenaChat}-2`, { c: d.lenaChat, m: d.lenaChat + '-2' });
    await see(s.p, '[aria-label="Message history"]', 'the chat from an old link');
    await at('/messages', {}); await see(s.p, '.pp-home', 'People’s home');
    await at('/colleagues', { show: 'colleagues' });
    await at('/colleagues?p=t-lena', { show: 'colleagues', p: 't-lena' }); await see(s.p, '.chat-head:has-text("Lena Park")', 'the person from an old link');
    await at('/colleagues?invite', { invite: '' }); await see(s.p, 'h2:has-text("Invite a colleague")', 'the invitation from an old link');
    // The list in the top bar opens the whole chat in People.
    await s.p.goto(BASE + '/');
    await s.p.locator('.suite-topbar').getByRole('button', { name: /^Messages/ }).click();
    await s.p.getByRole('link', { name: 'Open in People' }).first().click();
    await s.p.waitForURL((u) => u.pathname === '/people');
    return s;
  },
  'People: what a learner sees': async (b) => {
    const s = await session(b); const d = await seedPeople(s.p, BASE);
    await s.p.goto(`${BASE}/dev.html?as=Mia`);
    await s.p.waitForFunction(() => !!window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')), null, { timeout: 30000 });
    await s.p.goto(`${BASE}/messages`);
    await s.p.getByRole('heading', { level: 1, name: 'Messages' }).waitFor();
    await s.p.getByRole('option', { name: /Arda/ }).click();
    await s.p.waitForURL((u) => u.pathname === '/people' && u.searchParams.get('c') === d.miaChat);
    await see(s.p, '.bub-doc:has-text("Your survey questions are clear")', 'the teacher’s message');
    if (await s.p.locator('.pp-chips, .pp-pan, .chat-about, .pp-home').count()) throw Error('A learner sees the teacher’s parts');
    if (/colleague/i.test(await s.p.locator('.pp-shell').innerText())) throw Error('A learner reads about colleagues');
    await axe(s.p, 'Messages for a learner', A11Y_FOUND);
    await s.p.getByRole('button', { name: 'New', exact: true }).click();
    if (await s.p.getByRole('menuitem', { name: /Invite/ }).count()) throw Error('A learner can invite a colleague');
    return s;
  },
  'People: on a phone': async (b) => {
    const s = await session(b); const d = await seedPeople(s.p, BASE);
    await s.p.setViewportSize({ width: 390, height: 844 });
    await s.p.goto(`${BASE}/people`);
    const one = async (what) => {
      const shown = await s.p.evaluate(() => ['.pp-side', '.pp-main', '.pp-pan'].filter((q) => { const el = document.querySelector(q); return el && el.getClientRects().length > 0; }));
      if (shown.length !== 1 && !(shown.length === 2 && shown[1] === '.pp-pan')) throw Error(`${what}: one pane at a time, not ${shown.join(', ')}`);
      if (await s.p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) throw Error(`${what} scrolls sideways`);
    };
    await s.p.getByRole('option', { name: /Mia Chan/ }).waitFor(); await one('The list');
    await axe(s.p, 'People: the list on a phone', A11Y_FOUND);
    await s.p.getByRole('option', { name: /Mia Chan/ }).click();
    await see(s.p, '[aria-label="Message history"]', 'the chat'); await one('The chat');
    await s.p.getByRole('button', { name: 'About Mia' }).click();
    const pane = s.p.getByRole('complementary', { name: 'About Mia' });
    await pane.getByRole('link', { name: 'Open Mia in Demo class' }).waitFor(); await one('The person');
    await axe(s.p, 'People: a person on a phone', A11Y_FOUND);
    await pane.getByRole('button', { name: /^Close/ }).click(); await pane.waitFor({ state: 'hidden' });
    await s.p.getByRole('button', { name: 'All chats' }).click();
    await s.p.getByRole('option', { name: /Lena Park/ }).waitFor(); await one('The list again');
    await s.p.getByRole('button', { name: /Who’s around/ }).click();
    await see(s.p, '.pp-home h2', 'the home on a phone'); await one('The home');
    await s.p.getByRole('button', { name: 'People', exact: true }).click();
    await s.p.getByRole('option', { name: /Lena Park/ }).waitFor();
    return s;
  },
  'Shared menu stays usable in a short phone viewport': async (b) => {
    const s = await session(b);
    await s.p.goto(BASE + '/');
    await see(s.p, '.hm-hello', 'the home page');
    await s.p.setViewportSize({ width: 390, height: 180 });
    await s.p.waitForTimeout(150); // The resize closes an open menu; wait for it to settle before right-clicking.
    await s.p.evaluate(() => document.body.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 380, clientY: 160 })));
    const menu = s.p.getByRole('menu');
    await menu.waitFor();
    const bounds = await menu.evaluate(el => { const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: innerWidth, height: innerHeight, scrollY }; });
    if (bounds.left < 8 || bounds.right > bounds.width - 8 || bounds.top < 8 || bounds.bottom > bounds.height - 8) throw new Error('Shared menu leaves a short phone viewport: ' + JSON.stringify(bounds));
    const last = menu.getByRole('menuitem').last();
    await last.scrollIntoViewIfNeeded();
    const lastFits = await last.evaluate(el => { const r = el.getBoundingClientRect(); return r.top >= 8 && r.bottom <= innerHeight - 8; });
    if (!lastFits) throw new Error('Last shared-menu action cannot be reached on a short phone viewport');
    await s.p.keyboard.press('Escape');
    await menu.waitFor({ state: 'hidden' });
    return s;
  },
  'Super Admin and an organisation': async (b) => {
    const s = await session(b, { owner: true });
    await s.p.goto(`${BASE}/admin`);
    await see(s.p, '.hq-nav-i:has-text("Organisations")', 'Super Admin');
    await axe(s.p, 'Super Admin', A11Y_FOUND);
    await s.p.click('.hq-nav-i:has-text("Teachers")');
    await see(s.p, '.hq-table', 'every teacher');
    await s.p.click('.hq-table tbody tr >> nth=0');
    await see(s.p, '.hq-drawer', 'one teacher, in the side panel');
    await axe(s.p, 'Super Admin: a teacher', A11Y_FOUND);
    await s.p.keyboard.press('Escape');
    await s.p.click('.hq-nav-i:has-text("Organisations")');
    await s.p.click('button:has-text("New organisation")');
    await s.p.fill('.hq-sheet input', 'Test School');
    await s.p.click('.hq-sheet button:has-text("Make the organisation")');
    await see(s.p, 'h1:has-text("Admins")', 'the new organisation, at its admins');
    for (const t of ['Activity', 'Teachers', 'Invitations', 'Classes', 'Library', 'Rules', 'Branding', 'Plan and limits', 'Overview']) {
      await s.p.click(`.hq-nav-i:has-text("${t}")`);
      await see(s.p, `h1:has-text("${t}")`, `the ${t} page`);
    }
    await axe(s.p, 'Organisation', A11Y_FOUND);
    await s.p.click('.hq-nav-i:has-text("Invitations")');
    await s.p.click('.hq-head button:has-text("Invite teachers")');
    await see(s.p, '.hq-sheet:has-text("Invite teachers")', 'the invitation form');
    return s;
  },
  'Organisation admin: deleting a library folder, a list pasted from an email, space and taking a teacher out': async (b) => {
    const s = await session(b);
    await s.p.evaluate(() => {
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      const GB = 1024 ** 3;
      fs['superAdmins/teacher@example.com'] = { email: 'teacher@example.com' };
      fs['users/teacher2'] = { role: 'teacher', displayName: 'Sofia Rossi', email: 'sofia@school.example' };
      fs['accounts/teacher2'] = { org: 'o1', usedBytes: 4 * GB };
      fs['accounts/teacher1'] = { ...(fs['accounts/teacher1'] ?? {}), org: 'o1' };
      fs['orgs/o1'] = { name: 'Harbour School', plan: 'school', limitGb: 50, perTeacherGb: 5, adminEmails: ['teacher@example.com'], limits: { teachers: 2 }, teachers: { teacher1: { name: 'Arda', email: 'teacher@example.com' }, teacher2: { name: 'Sofia Rossi', email: 'sofia@school.example' } }, drives: { main: { name: 'General', quotaGb: 5 }, d2: { name: 'Exams', quotaGb: 2 } } };
      fs['classes/sofias'] = { name: 'B2 Evening', level: 'B2', teacherId: 'teacher2', org: 'o1', status: 'active', learnerCount: 6, classCode: 'SOFIA1' };
      const folder = (name, owner, drive) => ({ name, owner, ownerName: 'Harbour School', org: 'o1', drive, access: { all: 'view' }, members: {}, memberIds: ['teacher1', 'teacher2'] });
      fs['sharedFolders/mine'] = folder('Old papers', 'teacher1', 'd2');
      fs['sharedFolders/hers'] = folder('Sofia’s papers', 'teacher2', 'main');
      fs['sharedDocs/paper'] = { title: 'Paper 1', kind: 'lesson', owner: 'teacher1', folder: 'mine', members: { teacher2: 'view' }, memberIds: ['teacher2'], size: 100 };
      localStorage.setItem('mockfs', JSON.stringify(fs));
    });
    const db = () => s.p.evaluate(() => JSON.parse(localStorage.getItem('mockfs')));
    await s.p.goto(`${BASE}/admin?org=o1&tab=library`);
    // A folder another admin made: its files are in that admin's space, so the page says who can delete it.
    await s.p.getByRole('button', { name: 'More for Sofia’s papers' }).click();
    await s.p.getByRole('menuitem', { name: 'Delete', exact: true }).click();
    await s.p.getByText(/^Sofia Rossi made “Sofia’s papers”, so only they can delete it/).waitFor();
    await s.p.getByRole('button', { name: 'Got it' }).click();
    if (await s.p.getByRole('button', { name: 'More for General' }).count()) throw Error('The library’s first section can be deleted');
    // A section, with its folder and its file.
    await s.p.getByRole('button', { name: 'More for Exams' }).click();
    await s.p.getByRole('menuitem', { name: 'Delete', exact: true }).click();
    await s.p.getByText('Delete the section “Exams” and its 1 folder?').waitFor();
    await s.p.getByText(/Its 1 file goes to the recycle bin in your My Files for 30 days/).waitFor();
    await s.p.getByRole('button', { name: 'Delete section' }).click();
    await s.p.getByRole('button', { name: 'More for Exams' }).waitFor({ state: 'detached' });
    const after = await db();
    if (after['sharedFolders/mine'] || after['orgs/o1'].drives.d2) throw Error('The section or its folder is still there');
    const paper = after['sharedDocs/paper'];
    if (!paper?.deletedAt || paper.folder || paper.memberIds?.length) throw Error(`The file isn’t in its owner’s recycle bin: ${JSON.stringify(paper)}`);
    // Full, so the words are for the person who can raise the limit; names pasted from an email are read.
    await s.p.goto(`${BASE}/admin?org=o1&tab=invites&new=1`);
    await s.p.getByText(/Harbour School has 2 teachers and its limit is 2\. Raise the limit in Plan and limits\./).waitFor();
    await s.p.getByRole('radio', { name: 'From a list' }).click();
    await s.p.getByLabel('Teachers to invite, one a line').fill('Ayşe Kaya <ayse@school.example>\nTom Reed tom@school.example');
    await s.p.getByText('2 teachers ready').waitFor();
    await s.p.keyboard.press('Escape');
    await s.p.getByText('Close without inviting them?').waitFor();
    await s.p.getByRole('button', { name: 'Keep writing' }).click();
    if (!(await s.p.getByLabel('Teachers to invite, one a line').inputValue()).includes('Ayşe')) throw Error('The pasted names went');
    // Less space for each teacher: what it means for those who already use more.
    await s.p.goto(`${BASE}/admin?org=o1&tab=space`);
    await s.p.locator('.hq-spaceline', { hasText: '4.0 GB used of 50 GB' }).waitFor();
    const each = s.p.getByLabel('Space for each teacher in GB');
    await each.fill('3');
    await each.press('Tab');
    await s.p.getByText('1 teacher uses more than 3 GB. They keep their files but can’t add more.').waitFor();
    // Taking a teacher out says what goes with them.
    await s.p.goto(`${BASE}/admin?org=o1&tab=teachers&t=teacher2`);
    await s.p.getByRole('button', { name: 'Take out of Harbour School' }).click();
    await s.p.getByText('Take Sofia Rossi out of Harbour School?').waitFor();
    const said = await s.p.getByText(/They keep their account, their files and their 1 class with 6 learners\./).innerText();
    for (const words of ['free plan, with 1 GB', 'They use 4.0 GB, so they can’t add files until they make room', 'They can’t open Harbour School Files any more']) if (!said.includes(words)) throw Error(`The question doesn’t say “${words}”: ${said}`);
    await s.p.getByRole('button', { name: 'Take out', exact: true }).click();
    await s.p.waitForFunction(() => !JSON.parse(localStorage.getItem('mockfs'))['orgs/o1'].teachers.teacher2);
    if ((await db())['classes/sofias'].teacherId !== 'teacher2') throw Error('Taking a teacher out changed their class');
    return s;
  },
  'Organisation admin: teachers, invitations and classes': async (b) => {
    const s = await session(b);
    await s.p.evaluate(() => {
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      const now = Date.now();
      fs['users/teacher2'] = { role: 'teacher', displayName: 'Sofia Rossi', email: 'sofia@school.org', createdAt: { __ts: now - 9e8 } };
      fs['accounts/teacher2'] = { org: 'o1', usedBytes: 4.8 * 1024 ** 3 };
      fs['accounts/teacher1'] = { ...(fs['accounts/teacher1'] ?? {}), org: 'o1' };
      fs['orgs/o1'] = { name: 'Harbour School', plan: 'school', limitGb: 50, perTeacherGb: 5, adminEmails: ['teacher@example.com'], teachers: { teacher1: { name: 'Arda', email: 'teacher@example.com' }, teacher2: { name: 'Sofia Rossi', email: 'sofia@school.org', title: 'Senior teacher' } }, tags: { t1: { name: 'Exams team' } }, brand: { color: '#2f6f8f' }, allow: { trainers: true }, policy: { profiles: true } };
      fs['orgInvites/i1'] = { org: 'o1', orgName: 'Harbour School', email: 'tom@school.org', name: 'Tom Becker', by: 'teacher1', byName: 'Arda', at: now - 10 * 864e5, status: 'pending', mailed: now - 10 * 864e5 };
      localStorage.setItem('mockfs', JSON.stringify(fs));
    });
    await s.p.goto(`${BASE}/org-admin`);
    await see(s.p, '.hq-ledger:has-text("invitation waiting more than a week")', 'what needs a look');
    await see(s.p, '.hq-ledger:has-text("nearly out of space")', 'a teacher nearly out of space');
    await axe(s.p, 'Organisation admin: overview', A11Y_FOUND);
    await s.p.click('.hq-nav-i:has-text("Rules")');
    await see(s.p, 'h1:has-text("Rules")', 'organisation rules');
    const profilesSwitch = s.p.getByRole('switch', { name: 'Ask teachers for a profile' });
    if (await profilesSwitch.getAttribute('aria-checked') === 'false') await profilesSwitch.click();
    await s.p.setViewportSize({ width: 390, height: 600 });
    await s.p.getByRole('button', { name: 'Open it anyway' }).click();
    const iconTrigger = s.p.getByRole('button', { name: /^Icon for / }).last();
    await iconTrigger.scrollIntoViewIfNeeded();
    await iconTrigger.click();
    const iconMenu = s.p.getByRole('listbox', { name: 'Icons' });
    const iconsFit = await iconMenu.evaluate(el => { const r = el.getBoundingClientRect(); return r.left >= 8 && r.right <= innerWidth - 8 && r.top >= 8 && r.bottom <= innerHeight - 8; });
    if (!iconsFit) throw new Error('Organisation icon picker leaves the phone viewport');
    await iconMenu.getByRole('option', { name: 'flag' }).click();
    await iconMenu.waitFor({ state: 'hidden' });
    await s.p.setViewportSize({ width: 1280, height: 900 });
    await s.p.click('.hq-nav-i:has-text("Teachers")');
    await s.p.click('.hq-table tbody tr:has-text("Sofia Rossi") .hq-check');
    await see(s.p, '.hq-bulk:has-text("1 teacher selected")', 'the bar for the selected teachers');
    await s.p.click('.hq-table tbody tr:has-text("Sofia Rossi") .hq-row-open');
    await see(s.p, '.hq-drawer:has-text("Senior teacher"), .hq-drawer input[value="Senior teacher"]', 'Sofia in the side panel');
    await axe(s.p, 'Organisation admin: a teacher', A11Y_FOUND);
    // Only ELT Suite can take a teacher out: the button that asks starts the email, with the names in it.
    const asks = decodeURIComponent(await s.p.locator('.hq-drawer').getByRole('link', { name: 'Ask ELT Suite', exact: true }).getAttribute('href') ?? '');
    if (!asks.startsWith('mailto:') || !asks.includes('Sofia Rossi (sofia@school.org)') || !asks.includes('Harbour School')) throw Error(`The email that asks to take Sofia out doesn’t name her and the organisation: ${asks}`);
    const tags = s.p.getByRole('button', { name: 'Tags for Sofia Rossi' });
    await tags.focus();
    await s.p.keyboard.press('ArrowDown');
    await see(s.p, '[role="listbox"][aria-label="Tags for Sofia Rossi"]', 'teacher tags menu opens by keyboard');
    await s.p.waitForFunction(() => document.activeElement?.getAttribute('role') === 'option');
    await s.p.keyboard.press('Tab');
    if (!(await s.p.getByRole('switch', { name: 'Sofia Rossi is a teacher trainer' }).evaluate(el => document.activeElement === el))) throw new Error('Tab in the open tags menu did not move to the next field');
    await s.p.getByRole('listbox', { name: 'Tags for Sofia Rossi' }).waitFor({ state: 'hidden' });
    await tags.focus();
    await s.p.keyboard.press('ArrowDown');
    await s.p.waitForFunction(() => document.activeElement?.getAttribute('role') === 'option');
    await s.p.keyboard.press('Shift+Tab');
    if (!(await s.p.getByRole('textbox', { name: 'Job title' }).evaluate(el => document.activeElement === el))) throw new Error('Shift+Tab in the open tags menu did not move to the previous field');
    await s.p.getByRole('listbox', { name: 'Tags for Sofia Rossi' }).waitFor({ state: 'hidden' });
    await s.p.setViewportSize({ width: 390, height: 760 });
    await s.p.evaluate(() => { localStorage.setItem('ll.theme', 'dark'); document.documentElement.dataset.theme = 'dark'; });
    await tags.scrollIntoViewIfNeeded();
    await tags.click();
    const tagMenu = s.p.getByRole('listbox', { name: 'Tags for Sofia Rossi' });
    await tagMenu.waitFor();
    const menuFits = await tagMenu.evaluate(el => { const r = el.closest('.sel-list').getBoundingClientRect(); return r.left >= 8 && r.right <= innerWidth - 8 && r.top >= 8 && r.bottom <= innerHeight - 8; });
    if (!menuFits) throw new Error('The dark tags menu leaves a short phone viewport');
    await axe(s.p, 'Organisation tags menu in dark mode on a phone', A11Y_FOUND);
    if (process.env.ELT_DROPDOWN_PHONE_SCREENSHOT) await s.p.screenshot({ path: process.env.ELT_DROPDOWN_PHONE_SCREENSHOT });
    await s.p.keyboard.press('Escape');
    await tagMenu.waitFor({ state: 'hidden' });
    await s.p.evaluate(() => { localStorage.setItem('ll.theme', 'light'); document.documentElement.dataset.theme = 'light'; });
    await s.p.setViewportSize({ width: 1280, height: 900 });
    await s.p.keyboard.press('Escape');
    await s.p.click('.hq-nav-i:has-text("Invitations")');
    await s.p.click('.hq-head button:has-text("Invite teachers")');
    await s.p.click('.hq-sheet button:has-text("From a list")');
    await s.p.fill('.hq-sheet textarea', 'Priya Nair, priya@school.org\nSofia Rossi, sofia@school.org\nTom Becker, tom@school.org');
    await see(s.p, '.hq-inv-check:has-text("1 teacher ready, 2 left out")', 'the list checked before sending');
    await s.p.click('.hq-sheet button:has-text("Invite")');
    await see(s.p, '.hq-table:has-text("priya@school.org")', 'the new invitation');
    await axe(s.p, 'Organisation admin: invitations', A11Y_FOUND);
    await s.p.click('.hq-nav-i:has-text("Classes")');
    await s.p.click('.hq-head button:has-text("Make a class")');
    await s.p.fill('.hq-sheet input[placeholder^="For example"]', 'Saturday FCE');
    await s.p.click('.hq-sheet .field:has-text("Teacher") .sel');
    await s.p.click('.sel-list .sel-o:has-text("Sofia Rossi")');
    await s.p.click('.hq-sheet button:has-text("Make the class")');
    await see(s.p, 'h1:has-text("Saturday FCE")', 'the new class, with its learners');
    await axe(s.p, 'Organisation admin: a class', A11Y_FOUND);
    await s.p.click('.hq-nav-i:has-text("Activity")');
    await see(s.p, '.hq-ev:has-text("invited Priya Nair")', 'the invitation in Activity');
    // Another organisation's address says it isn't yours, and never opens Super Admin's pages.
    await s.p.evaluate(() => { const fs = JSON.parse(localStorage.getItem('mockfs')); fs['orgs/o9'] = { name: 'Riverside', plan: 'school', limitGb: 50, adminEmails: [], teachers: {} }; localStorage.setItem('mockfs', JSON.stringify(fs)); });
    await s.p.goto(`${BASE}/org-admin?org=o9&tab=teachers`);
    await s.p.getByText('You’re not an admin of this organisation').waitFor({ timeout: 30000 });
    if (await s.p.locator('.hq-nav').count()) throw Error('An organisation that isn’t yours opens an admin’s pages');
    return s;
  },
  'Organisation library: a lesson copied to a class': async (b) => {
    const s = await session(b);
    await s.p.evaluate(() => {
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      fs['orgs/o1'] = { name: 'Harbour School', plan: 'school', limitGb: 50, adminEmails: ['teacher@example.com'], teachers: { teacher1: { name: 'Arda', email: 'teacher@example.com' } }, brand: { color: '#2f6f8f' }, drives: {} };
      fs['accounts/teacher1'] = { ...(fs['accounts/teacher1'] ?? {}), org: 'o1' };
      fs['sharedFolders/f1'] = { owner: 'teacher1', ownerName: 'Harbour School', name: 'Level 1 lessons', org: 'o1', drive: 'main', access: { all: 'view', tags: {}, people: {} }, own: false, members: {}, memberIds: [] };
      localStorage.setItem('mockfs', JSON.stringify(fs));
    });
    await s.p.goto(`${BASE}/library`);
    await see(s.p, 'text=Level 1 lessons', 'the library folder');
    await s.p.click('button:has-text("+ New")');
    await s.p.click('[role=menuitem]:has-text("Self-practice")');
    const t = await toItsOwnTab(s, /\/doc\//);
    await t.locator('.task-insert summary[aria-label="Add a task at the end"]').waitFor();
    await t.locator('.task-insert summary[aria-label="Add a task at the end"]').click();
    await t.getByRole('dialog', { name: 'Add a task' }).getByRole('button', { name: 'New task', exact: true }).click();
    await t.waitForTimeout(800);
    await t.setViewportSize({ width: 1280, height: 800 });
    const lessonWidth = await t.locator('.lesson-file-shell').evaluate(el => ({ width: el.getBoundingClientRect().width, viewport: innerWidth }));
    if (lessonWidth.width < lessonWidth.viewport - 64) throw Error(`The standalone lesson leaves unused side margins: ${lessonWidth.width}px in ${lessonWidth.viewport}px`);
    await t.screenshot({ path: 'outputs/standalone-lesson-desktop.png' });
    await t.setViewportSize({ width: 390, height: 780 });
    if (await t.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) throw Error('The standalone lesson overflows a phone screen');
    await t.screenshot({ path: 'outputs/standalone-lesson-phone.png' });
    await t.close();
    await see(s.p, '.ma-card', 'the self-practice in the library');
    await axe(s.p, 'Organisation library', A11Y_FOUND);
    await s.p.click('.ma-card', { button: 'right' });
    await s.p.getByRole('menuitem', { name: 'Copy to a class…' }).click();
    // Choose the class, then the window's button adds the lesson to it.
    const addWin = s.p.getByRole('dialog', { name: /to a class/ });
    await addWin.getByRole('radio', { name: /Demo/ }).click();
    await addWin.getByRole('button', { name: /^Add to Demo/ }).click();
    // The library stays where it was: a notice says where the lesson went and opens it.
    await s.p.getByText('Added to Demo class.').waitFor({ timeout: 15000 });
    const [c] = await Promise.all([s.ctx.waitForEvent('page', { timeout: 15000 }), s.p.getByRole('button', { name: 'Open it', exact: true }).click()]);
    await c.locator('.wysiwyg, .ProseMirror').first().waitFor();
    if (!c.url().includes('/class/')) throw Error('The copy did not open in the class: ' + c.url());
    if (await lessonTypeNow(c) !== 'Self-practice') throw Error('The copy in the class is not self-practice.');
    return s;
  },
  'Super admins: one made by another opens Super Admin': async (b) => {
    const s = await session(b);
    await s.p.evaluate(() => {
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      fs['superAdmins/teacher@example.com'] = { name: 'Arda', by: 'x', byName: 'The owner', at: Date.now() };
      localStorage.setItem('mockfs', JSON.stringify(fs));
    });
    await s.p.goto(`${BASE}/admin`);
    await see(s.p, '.hq-nav-i:has-text("Super admins")', 'Super Admin, for a super admin');
    // Sounds for everyone: a sound they add is for every teacher, and what only the owner can change has no buttons.
    await s.p.goto(`${BASE}/admin?tab=defaults`);
    await s.p.getByRole('textbox', { name: 'Name of the sound for everyone', exact: true }).fill('Classroom applause');
    const [file] = await Promise.all([s.p.waitForEvent('filechooser'), s.p.getByRole('button', { name: 'Add a sound for everyone', exact: true }).click()]);
    const wav = Buffer.alloc(44 + 8000); wav.write('RIFF', 0); wav.writeUInt32LE(36 + 8000, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(8000, 28); wav.writeUInt16LE(1, 32); wav.writeUInt16LE(8, 34); wav.write('data', 36); wav.writeUInt32LE(8000, 40); wav.fill(128, 44);
    await file.setFiles({ name: 'applause.wav', mimeType: 'audio/wav', buffer: wav });
    await s.p.waitForFunction(() => Object.entries(JSON.parse(localStorage.mockfs)).some(([k, v]) => k.startsWith('teacherSfx/') && v.everyone === true && v.label === 'Classroom applause'), null, { timeout: 8000 }).catch(() => { throw Error('A super admin’s sound was not added for everyone'); });
    await s.p.getByRole('button', { name: 'Show the sounds', exact: true }).click();
    await s.p.getByText('Only the owner of ELT Suite can change these.').waitFor();
    if (await s.p.locator('.snd-row').getByRole('button', { name: 'Record', exact: true }).count()) throw Error('A super admin who isn’t the owner is offered Record for the set only the owner can change');
    return s;
  },
  'An app turned off is closed, a page already open stays, and a lesson being taught still opens': async (b) => {
    const s = await session(b), { p } = s, { classId, itemId } = s.demo;
    const turn = (on) => p.evaluate(async (on) => { const { setFeature } = await import('/src/lib/admin.ts'); await setFeature('classes', on); }, on);
    const closed = p.getByRole('heading', { level: 1, name: 'Classes is off for now' });
    // Turned off while a teacher has the class open: the page stays, so nothing half written goes.
    await p.goto(`${BASE}/class/${classId}`);
    await p.getByRole('heading', { name: 'Demo class' }).first().waitFor();
    await turn(false);
    await p.waitForTimeout(600);
    if (await closed.count()) throw Error('The class closed while the teacher was in it');
    for (const at of ['/classes', `/class/${classId}`, `/class/${classId}/lesson/${itemId}`]) { await p.goto(BASE + at); await closed.waitFor(); }
    await axe(p, 'An app that is off', A11Y_FOUND);
    await p.getByRole('link', { name: 'Go to Home', exact: true }).click();
    await p.locator('.hm-sheet').waitFor();
    if (await p.locator('.hm-cards, a[href^="/class"]').count()) throw Error('Home still leads to Classes');
    // Its learners are in the lesson now: it opens again, and Home leads back to it.
    await p.evaluate(({ classId, itemId }) => { const fs = JSON.parse(localStorage.mockfs); fs[`classes/${classId}/live/state`] = { teaching: true, itemId, taskId: '', teacherName: 'Arda', teacherUid: 'teacher1' }; localStorage.mockfs = JSON.stringify(fs); }, { classId, itemId });
    await p.goto(BASE + '/');
    await p.getByRole('link', { name: 'Go to the lesson', exact: true }).click();
    await p.getByRole('button', { name: 'End the lesson' }).first().waitFor();
    await turn(true);
    await p.goto(`${BASE}/classes`);
    await p.getByRole('button', { name: 'Make a class', exact: true }).first().waitFor();
    return s;
  },
  'Super Admin: a teacher out of an organisation goes back to the free plan and its space, whether taken out or the organisation is deleted': async (b) => {
    const s = await session(b, { owner: true }), { p } = s;
    await p.evaluate(() => {
      const fs = JSON.parse(localStorage.mockfs), people = { teacher2: { name: 'Sofia Rossi', email: 'sofia@school.org' }, teacher3: { name: 'Tom Becker', email: 'tom@school.org' } };
      for (const [id, t] of Object.entries(people)) { fs['users/' + id] = { role: 'teacher', displayName: t.name, email: t.email, createdAt: { __ts: Date.now() } }; fs['accounts/' + id] = { org: 'o9', plan: 'school', limitGb: 50, usedBytes: 4 * 1024 ** 3 }; }
      fs['orgs/o9'] = { name: 'Hill School', plan: 'school', limitGb: 50, adminEmails: [], teachers: people };
      localStorage.mockfs = JSON.stringify(fs);
    });
    const free = async (id) => { const a = await p.evaluate((id) => JSON.parse(localStorage.mockfs)['accounts/' + id], id); if (a.org || a.plan !== 'free' || 'limitGb' in a) throw Error(`${id} is not on the free plan: ${JSON.stringify(a)}`); };
    await p.goto(`${BASE}/admin?tab=teachers&t=teacher2`);
    await p.locator('.hq-drawer').getByRole('button', { name: 'Organisation', exact: true }).click();
    await p.getByRole('option', { name: /None: on their own/ }).click();
    await p.getByRole('dialog').getByRole('button', { name: 'Take out', exact: true }).click();
    await p.locator('.hq-drawer').getByRole('button', { name: 'Plan', exact: true }).waitFor();
    await free('teacher2');
    await p.goto(`${BASE}/admin?org=o9&tab=space`);
    await p.locator('.hq-danger button').click();
    await p.getByRole('dialog').getByRole('button', { name: 'Delete organisation', exact: true }).click();
    await p.waitForFunction(() => !JSON.parse(localStorage.mockfs)['orgs/o9']);
    await free('teacher3');
    return s;
  },
  'Super Admin: a teacher’s app switches show what they have and why, and one set for them can go back to the usual setting': async (b) => {
    const s = await session(b, { owner: true }), { p } = s;
    await p.evaluate(() => {
      const fs = JSON.parse(localStorage.mockfs);
      fs['users/teacher2'] = { role: 'teacher', displayName: 'Sofia Rossi', email: 'sofia@school.org', createdAt: { __ts: Date.now() } };
      fs['accounts/teacher2'] = { org: 'o9' };
      fs['orgs/o9'] = { name: 'Hill School', plan: 'school', limitGb: 50, adminEmails: [], teachers: { teacher2: { name: 'Sofia Rossi', email: 'sofia@school.org' } }, policy: { apps: { lessons: false } } };
      fs['admin/features'] = { apps: { classes: false } };
      localStorage.mockfs = JSON.stringify(fs);
    });
    await p.goto(`${BASE}/admin?tab=teachers&t=teacher2`);
    await p.locator('.hq-drawer summary', { hasText: /^Apps/ }).click();
    const row = (name) => p.locator('.hq-drawer .hq-set').filter({ has: p.getByRole('switch', { name: `${name} for Sofia Rossi`, exact: true }) });
    const is = async (name, on, why) => { await row(name).filter({ hasText: why }).waitFor({ timeout: 5000 }).catch(async () => { throw Error(`${name} should say “${why}”: ${await row(name).innerText()}`); }); if (await row(name).getByRole('switch').getAttribute('aria-checked') !== String(on)) throw Error(`${name} should show ${on ? 'on' : 'off'}`); };
    await is('Classes', false, 'Off for everyone');
    await is('Lessons', false, 'Off in Hill School');
    await row('Classes').getByRole('switch').click();
    await is('Classes', true, 'Set for this teacher');
    await row('Classes').getByRole('button', { name: 'Use the usual setting for Classes' }).click();
    await is('Classes', false, 'Off for everyone');
    const own = await p.evaluate(() => JSON.parse(localStorage.mockfs)['accounts/teacher2'].features ?? {});
    if ('classes' in own) throw Error('The teacher’s own switch was kept: ' + JSON.stringify(own));
    await axe(p, 'Super Admin: a teacher’s apps', A11Y_FOUND);
    // Turning an app off for everyone asks first, and says how many teachers it touches.
    await p.goto(`${BASE}/admin?tab=apps`);
    const files = p.getByRole('switch', { name: 'My Files for everyone', exact: true }), off = () => p.evaluate(() => JSON.parse(localStorage.mockfs)['admin/features'].apps.files === false);
    await files.click();
    await p.getByRole('dialog').getByText(/^They can’t open it until you turn it on again\. Nothing is deleted/).waitFor();
    await p.getByRole('dialog', { name: /^Turn My Files off for \d+ teachers?\?$/ }).waitFor();
    await p.getByRole('dialog').getByRole('button', { name: 'Cancel', exact: true }).click();
    if (await off()) throw Error('Cancel turned the app off');
    await files.click();
    await p.getByRole('dialog').getByRole('button', { name: 'Turn My Files off', exact: true }).click();
    await p.waitForFunction(() => JSON.parse(localStorage.mockfs)['admin/features'].apps.files === false, null, { timeout: 5000 });
    return s;
  },
  'Super Admin AI routing saves model choices and manages keys safely': async (b) => {
    const s = await session(b);
    const p = s.p;
    const routingOptions = async trigger => {
      await trigger.click();
      const choices = p.locator('.sel-list:visible [role="option"]');
      await choices.first().waitFor();
      const values = await choices.evaluateAll(nodes => nodes.map(node => node.getAttribute('data-value')));
      await trigger.press('Escape');
      return values;
    };
    // Nothing to save means no bar at all.
    const saving = p.locator('.routing-savebar').getByRole('button', { name: 'Save', exact: true }), blocked = async () => !await saving.count() || await saving.isDisabled();
    const kindOfJob = (v) => chooseSelect(p, p.locator('.routing-models-head button.sel'), v);
    const showsModel = async (trigger, id) => (await trigger.innerText()).includes(ALL_MODELS[id].label);
    const inlineCheck = async (id, heading, message) => {
      const result = p.locator('.routing-check-result[data-check-id="' + id + '"]:visible').first();
      await result.locator('strong').filter({ hasText: new RegExp('^' + heading + '$') }).waitFor();
      if (message) await result.getByText(message, { exact: false }).waitFor();
      const timestamp = result.locator('time');
      await timestamp.waitFor();
      if (!Number.isFinite(Date.parse(await timestamp.getAttribute('datetime'))) || !(await timestamp.innerText()).trim()) throw Error(id + ' check result must show a meaningful timestamp');
      return result;
    };
    const effortLabel = value => ({ none:'Off', minimal:'Minimal', low:'Low', medium:'Medium', high:'High', xhigh:'Extra high', max:'Maximum' }[value] || value);
    await p.evaluate(() => {
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      fs['superAdmins/teacher@example.com'] = { name: 'Arda', by: 'x', byName: 'The owner', at: Date.now() };
      localStorage.setItem('mockfs', JSON.stringify(fs));
    });
    await p.goto(`${BASE}/admin`);
    await p.locator('.hq-nav-i:has-text("AI models")').click();
    await see(p, '#routing-model-outline', 'the live model selectors');
    await see(p, '.hq-nav-i:has-text("Super admins")', 'the preserved Super Admin navigation');
    if (await p.locator('button[id^="routing-model-"]').count() !== AI_ACTIONS.length || await p.locator('.routing-provider-field button.sel').count() !== AI_ACTIONS.length) throw Error('Every live action needs provider and model selectors');
    if (await p.locator('.routing-lab select').count()) throw Error('Routing controls must use the suite’s styled dropdowns');
    for (const action of AI_ACTIONS) {
      if (!await showsModel(p.locator('#routing-model-' + action.id), action.defaultModel)) throw Error('Initial model is not the actual default: ' + action.id);
      if (!(await p.locator('#routing-provider-select-' + action.id).innerText()).includes(ALL_MODELS[action.defaultModel].provider)) throw Error('Initial provider is not the actual default: ' + action.id);
      const model = ALL_MODELS[action.defaultModel], allowed = model.reasoningEfforts || [];
      if (allowed.length) {
        const initialEffort = allowed.includes(action.defaultReasoningEffort) ? action.defaultReasoningEffort : model.defaultReasoningEffort;
        if ((await p.locator('#routing-thinking-' + action.id).innerText()).trim() !== effortLabel(initialEffort)) throw Error('Initial thinking effort is not the actual default: ' + action.id);
      }
    }
    for (const [id, name] of [['openai','OpenAI'],['googleAIStudio','Google AI Studio / Gemini API'],['runway','Runway']]) {
      const card = p.locator('.routing-key-card').filter({ has: p.getByRole('heading', { name, exact: true }) });
      await card.getByText('Key saved', { exact: true }).waitFor();
      if (await card.locator('input[type="password"]').count()) throw Error(name + ' must recognize its existing saved key without displaying it');
      if ((await card.innerText()).includes('Configured')) throw Error(name + ' must use real credential metadata rather than an assumed status');
      await card.getByRole('button', { name: 'Edit', exact: true }).click();
      if (await p.locator('#routing-key-' + id).inputValue()) throw Error(name + ' replacement key must be blank');
      await card.getByRole('button', { name: 'Cancel', exact: true }).click();
    }
    if (await p.locator('.routing-cloud-card input[type="password"]').count()) throw Error('Google Cloud must use its service account rather than an API key field');
    await inlineCheck('provider:elevenlabs', 'Check incomplete', 'Permission needed');
    const openaiChecks = p.locator('.routing-key-card').filter({ has: p.getByRole('heading', { name: 'OpenAI', exact: true }) });
    await openaiChecks.locator('.routing-provider-models summary').click();
    await p.evaluate(() => localStorage.setItem('mockModelCheckFailure', 'gpt-6.1-sol'));
    await openaiChecks.getByRole('button', { name: 'Check GPT 6.1 Sol', exact: true }).click();
    await see(p, '.routing-notice:has-text("could not complete this sample")', 'an optional baseline check failure reported honestly');
    await inlineCheck('model:gpt-6.1-sol', 'Check failed', 'could not complete this sample');
    if ((await p.locator('.routing-notice').innerText()).includes('verified')) throw Error('Legacy readiness must not turn a failed check into a success message');
    if (!await showsModel(p.locator('#routing-model-outline'), 'gpt-6.1-sol')) throw Error('Checking a baseline model must preserve the live choice');
    await openaiChecks.getByRole('button', { name: 'Check connection', exact: true }).click();
    await inlineCheck('provider:openai', 'Check passed');
    await inlineCheck('model:gpt-6.1-sol', 'Check failed', 'could not complete this sample');
    await p.reload();
    await see(p, '#routing-model-outline', 'check results after reload');
    await openaiChecks.locator('.routing-provider-models summary').click();
    await inlineCheck('model:gpt-6.1-sol', 'Check failed', 'could not complete this sample');
    await inlineCheck('provider:openai', 'Check passed');
    await p.evaluate(() => localStorage.removeItem('mockModelCheckFailure'));
    await openaiChecks.getByRole('button', { name: 'Check GPT 6.1 Sol', exact: true }).click();
    await see(p, '.routing-notice:has-text("verified and ready to save")', 'a successful baseline model check');
    await inlineCheck('model:gpt-6.1-sol', 'Check passed');
    await p.evaluate(() => localStorage.setItem('mockModelCheckError', 'gpt-6.1-sol'));
    await openaiChecks.getByRole('button', { name: 'Check GPT 6.1 Sol', exact: true }).click();
    await inlineCheck('model:gpt-6.1-sol', 'Check failed', 'Another check is already running');
    await p.evaluate(() => localStorage.removeItem('mockModelCheckError'));
    await openaiChecks.getByRole('button', { name: 'Check GPT 6.1 Sol', exact: true }).click();
    await inlineCheck('model:gpt-6.1-sol', 'Check passed');
    const checkedState = await p.evaluate(() => localStorage.getItem('mockAiRouting'));
    await p.evaluate(() => { const state = JSON.parse(localStorage.getItem('mockAiRouting')); state.credentials.openai = { stored: false, connected: false, status: 'missing' }; localStorage.setItem('mockAiRouting', JSON.stringify(state)); });
    const musicChecks = p.locator('.routing-key-card').filter({ has: p.getByRole('heading', { name: 'Google AI Studio / Gemini API', exact: true }) });
    const musicModel = AI_ACTIONS.find(action => action.id === 'song_music_clip').defaultModel;
    await musicChecks.locator('.routing-provider-models summary').click();
    await musicChecks.getByRole('button', { name: 'Check ' + ALL_MODELS[musicModel].label, exact: true }).click();
    await inlineCheck('model:' + musicModel, 'Check passed');
    await see(p, '#routing-key-openai', 'an externally removed key reflected by another model check');
    if (await p.locator('.routing-check-result[data-check-id="model:gpt-6.1-sol"].is-success, .routing-check-result[data-check-id="provider:openai"].is-success').count()) throw Error('A removed provider key must invalidate cached success results');
    await p.evaluate(saved => { const state = JSON.parse(saved); state.modelCheckedAt['gpt-6.1-sol'] = 'not-a-date'; state.credentials.openai.checkedAt = 1e30; localStorage.setItem('mockAiRouting', JSON.stringify(state)); }, checkedState);
    await p.reload();
    await see(p, '#routing-model-outline', 'invalid check timestamps handled without a page crash');
    await openaiChecks.locator('.routing-provider-models summary').click();
    if (await p.locator('button[id^="routing-model-"]').count() !== AI_ACTIONS.length || await p.locator('.routing-check-result[data-check-id="model:gpt-6.1-sol"] time, .routing-check-result[data-check-id="provider:openai"] time').count()) throw Error('Malformed check timestamps must not crash routing or render invalid time values');
    await p.evaluate(saved => localStorage.setItem('mockAiRouting', saved), checkedState);
    await p.reload();
    await see(p, '#routing-model-outline', 'valid check metadata restored');
    await see(p, '#routing-model-lesson_image', 'image generation routing');
    await see(p, '#routing-model-recording_speech', 'voice generation routing');
    await kindOfJob('music');
    await see(p, '#routing-model-song_lyrics', 'song lyric text routing');
    await see(p, '#routing-model-song_music_clip', 'short song generation routing');
    await see(p, '#routing-model-song_music_full', 'full song generation routing');
    await kindOfJob('all');
    if (await p.locator('#routing-key-elevenlabs').count()) throw Error('A saved key must not show a textbox');
    if (await p.locator('#routing-key-deepseek').inputValue()) throw Error('New key fields must be blank');
    const outline = p.locator('#routing-model-outline');
    const outlineProvider = p.locator('#routing-provider-select-outline');
    if (!(await routingOptions(outlineProvider)).includes('Google Cloud')) throw Error('Compatible cloud providers must be visible before checks');
    await chooseSelect(p, outlineProvider, 'Google Cloud');
    if (!await blocked() || await p.getByRole('button', { name: 'Discard', exact: true }).count()) throw Error('Browsing a provider must not create a route change');
    await see(p, '#routing-state-outline:has-text("Now: GPT 6.1 Sol")', 'the unchanged live route while browsing');
    const cloudModels = AI_ACTIONS.find(action => action.id === 'outline').models.filter(id => ALL_MODELS[id].provider === 'Google Cloud');
    const visibleCloudModels = await routingOptions(outline);
    if (cloudModels.some(id => !visibleCloudModels.includes(id))) throw Error('Unchecked compatible models must remain visible');
    await chooseSelect(p, outline, 'gemini-3-flash-preview');
    if (!await blocked()) throw Error('Unchecked model draft must not be saved');
    await see(p, '#routing-state-outline:has-text("needs a check first")', 'the model check requirement');
    const saveChecks = p.getByRole('region', { name: 'Before you can save' });
    await saveChecks.getByText(ALL_MODELS['gemini-3-flash-preview'].label, { exact: true }).waitFor();
    await saveChecks.getByText('Lesson outline', { exact: true }).waitFor();
    await p.evaluate(() => localStorage.setItem('mockModelCheckFailure', 'gemini-3-flash-preview'));
    await saveChecks.getByRole('button', { name: 'Check selected ' + ALL_MODELS['gemini-3-flash-preview'].label, exact: true }).click();
    await inlineCheck('model:gemini-3-flash-preview', 'Check failed');
    if (!await blocked()) throw Error('A failed selected-model check must keep saving blocked');
    await p.evaluate(() => localStorage.removeItem('mockModelCheckFailure'));
    await saveChecks.getByRole('button', { name: 'Check selected ' + ALL_MODELS['gemini-3-flash-preview'].label, exact: true }).click();
    await inlineCheck('model:gemini-3-flash-preview', 'Check passed');
    if (!await showsModel(outline, 'gemini-3-flash-preview') || await blocked()) throw Error('Checking from the save area must preserve the draft and enable saving');
    await p.getByRole('button', { name: 'Discard', exact: true }).click();
    if (!await showsModel(outline, 'gpt-6.1-sol')) throw Error('Discard after provider browsing must retain the live model');
    await chooseSelect(p, outlineProvider, 'Anthropic');
    const claudeModels = AI_ACTIONS.find(action => action.id === 'outline').models.filter(id => ALL_MODELS[id].provider === 'Anthropic');
    const visibleClaudeModels = await routingOptions(outline);
    if (!claudeModels.length || claudeModels.some(id => !visibleClaudeModels.includes(id))) throw Error('A provider without a key must still show its compatible models');
    await chooseSelect(p, outline, claudeModels[0]);
    await see(p, '#routing-state-outline:has-text("needs a key first")', 'the key requirement on an unavailable draft');
    if (!await blocked()) throw Error('A model without a key must not be saved');
    await saveChecks.getByRole('button', { name: 'Add Claude / Anthropic key', exact: true }).click();
    if (!await p.locator('#routing-key-anthropic').evaluate(node => node === document.activeElement)) throw Error('The missing-key shortcut must focus the correct provider field');
    if (!await showsModel(outline, claudeModels[0])) throw Error('Adding a key must not discard a draft route');
    await p.getByRole('button', { name: 'Discard', exact: true }).click();
    await see(p, 'h3:has-text("Claude / Anthropic")', 'the direct Anthropic key connection');
    if (await p.locator('#routing-key-anthropic').inputValue()) throw Error('An unsaved Anthropic key must not be prefilled');
    await kindOfJob('tools');
    if (await p.locator('button[id^="routing-model-"]').count() !== AI_ACTIONS.filter(action => action.group === 'tools').length) throw Error('Category filters must show their actions');
    await kindOfJob('all');
    if ((await p.locator('.routing-search').boundingBox()).height > 40) throw Error('Action search must stay compact');
    for (const query of ['ElevenLabs', 'Gemini']) {
      await p.getByRole('searchbox', { name: 'Search AI jobs' }).fill(query);
      const expected = AI_ACTIONS.filter(action => action.models.some(id => [id, ALL_MODELS[id].label, ALL_MODELS[id].provider === 'Google AI Studio' ? 'Google AI Studio / Gemini API' : ALL_MODELS[id].provider].join(' ').toLowerCase().includes(query.toLowerCase())));
      if (await p.locator('button[id^="routing-model-"]').count() !== expected.length) throw Error('Search must find every action compatible with ' + query);
      for (const action of expected) if (!await p.locator('#routing-model-' + action.id).count()) throw Error('Search omitted compatible action ' + action.id);
    }
    await p.getByRole('searchbox', { name: 'Search AI jobs' }).fill('Lesson outline');
    if (await p.locator('button[id^="routing-model-"]').count() !== 1) throw Error('Search did not narrow the actions');
    await chooseSelect(p, outline, 'gpt-6.1-terra');
    await see(p, '.routing-savebar:has-text("1 job changed")', 'the pending choice');
    await p.locator('.hq-nav-i:has-text("Overview")').click();
    await p.getByRole('dialog').filter({ hasText: 'Leave AI routing?' }).getByRole('button', { name: 'Keep editing', exact: true }).click();
    await see(p, '#routing-model-outline', 'unsaved choices protected when leaving');
    await p.getByRole('button', { name: 'Discard', exact: true }).click();
    if (!await showsModel(outline, 'gpt-6.1-sol')) throw Error('Discard did not restore the saved route');
    await chooseSelect(p, outline, 'gpt-6.1-terra');
    await saving.click();
    await see(p, '.routing-notice:has-text("Model choices saved")', 'the saved route confirmation');
    await see(p, '.routing-notice:has-text("next new request")', 'when saved settings take effect');
    await p.reload();
    await see(p, '#routing-model-outline', 'settings after reload');
    if (!await showsModel(outline, 'gpt-6.1-terra')) throw Error('The saved model did not persist');
    if (!await showsModel(p.locator('#routing-model-plan'), 'gpt-6.1-sol')) throw Error('Partial saves lost unchanged defaults');
    await chooseSelect(p, p.locator('#routing-thinking-outline'), 'high');
    await see(p, '.routing-savebar:has-text("1 job changed")', 'an effort-only change');
    await saving.click();
    await see(p, '.routing-notice:has-text("Model choices saved")', 'the saved thinking effort');
    await p.reload();
    await see(p, '#routing-thinking-outline', 'thinking effort after reload');
    if ((await p.locator('#routing-thinking-outline').innerText()).trim() !== 'High' || !await showsModel(outline, 'gpt-6.1-terra')) throw Error('Saving thinking effort must persist it without changing the model');
    await chooseSelect(p, p.locator('#routing-thinking-outline'), 'low');
    await p.getByRole('button', { name: 'Discard', exact: true }).click();
    if ((await p.locator('#routing-thinking-outline').innerText()).trim() !== 'High') throw Error('Discard must restore the saved thinking effort');
    await p.getByRole('button', { name: 'Check text models', exact: true }).click();
    await see(p, '.routing-notice:has-text("verified and ready")', 'verified cloud models');
    await inlineCheck('google', 'Check passed');
    if (!(await routingOptions(outlineProvider)).includes('Google Cloud')) throw Error('Verified cloud models must become selectable');
    await chooseSelect(p, outlineProvider, 'Google Cloud');
    if ((await routingOptions(outline)).filter(id => id.endsWith('-maas')).length < 2) throw Error('Google Cloud should expose multiple DeepSeek versions');
    await chooseSelect(p, outline, 'gemini-3-flash-preview');
    await saving.click();
    await see(p, '.routing-notice:has-text("Model choices saved")', 'saved Google model route');
    await inlineCheck('google', 'Check passed');
    // A later failed cloud check must not block an unrelated OpenAI change.
    await p.evaluate(() => { const state = JSON.parse(localStorage.getItem('mockAiRouting')); state.cloudReady = false; localStorage.setItem('mockAiRouting', JSON.stringify(state)); });
    await p.reload();
    await see(p, '#routing-model-plan', 'settings after cloud readiness changes');
    await chooseSelect(p, p.locator('#routing-model-plan'), 'gpt-6.1-terra');
    await saving.click();
    await see(p, '.routing-notice:has-text("Model choices saved")', 'an unrelated route saved independently');
    // Concurrent changes must prompt a reload rather than silently overwrite.
    await chooseSelect(p, p.locator('#routing-model-plan'), 'gpt-6.1-sol');
    await p.evaluate(() => { const state = JSON.parse(localStorage.getItem('mockAiRouting')); state.version++; localStorage.setItem('mockAiRouting', JSON.stringify(state)); });
    await saving.click();
    await see(p, '.routing-error:has-text("another session")', 'conflicting settings detected');
    if (!await blocked()) throw Error('Conflicted choices must not be saved');
    await p.getByRole('button', { name: 'Reload latest settings', exact: true }).click();
    await p.getByRole('dialog').filter({ hasText: 'Reload the latest settings?' }).getByRole('button', { name: 'Reload settings', exact: true }).click();
    await p.locator('.routing-savebar').waitFor({ state: 'detached' });
    const eleven = p.locator('.routing-key-card').filter({ has: p.getByRole('heading', { name: 'ElevenLabs', exact: true }) });
    await eleven.getByRole('button', { name: 'Check connection' }).click();
    await see(p, '.routing-provider-error:has-text("permission to access voices")', 'precise ElevenLabs permission error');
    await inlineCheck('provider:elevenlabs', 'Check failed', 'permission to access voices');
    await eleven.getByRole('button', { name: 'Edit', exact: true }).click();
    if (await p.locator('#routing-key-elevenlabs').inputValue()) throw Error('Editing must never reveal the old key');
    await p.locator('#routing-key-elevenlabs').fill('invalid-fixture-key');
    await eleven.getByRole('button', { name: 'Save replacement' }).click();
    await see(p, '.routing-provider-error:has-text("previously saved key is unchanged")', 'a rejected replacement preserves the saved key');
    await eleven.getByRole('button', { name: 'Cancel', exact: true }).click();
    await eleven.getByRole('button', { name: 'Edit', exact: true }).click();
    if (await p.locator('#routing-key-elevenlabs').inputValue()) throw Error('Cancelled input must be cleared');
    await p.locator('#routing-key-elevenlabs').fill('fixture-only-not-a-real-key');
    await eleven.getByRole('button', { name: 'Save replacement' }).click();
    await eleven.getByRole('button', { name: 'Edit', exact: true }).waitFor();
    if (await p.locator('#routing-key-elevenlabs').count()) throw Error('Saved credentials must hide the key input');
    if (await p.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }).includes('fixture-only-not-a-real-key'))) throw Error('A key was stored in the browser');
    // Every compatible voice provider can be inspected without changing the saved route.
    const voiceProvider = p.locator('#routing-provider-select-recording_speech');
    const voiceModel = p.locator('#routing-model-recording_speech');
    const voiceAction = AI_ACTIONS.find(action => action.id === 'recording_speech');
    const voiceProviders = [...new Set(voiceAction.models.map(id => ALL_MODELS[id].provider))];
    const visibleVoiceProviders = await routingOptions(voiceProvider);
    if (voiceProviders.some(provider => !visibleVoiceProviders.includes(provider))) throw Error('A compatible voice provider is hidden before setup');
    await chooseSelect(p, voiceProvider, 'ElevenLabs');
    if (await p.getByRole('button', { name: 'Discard', exact: true }).count()) throw Error('Browsing a voice provider must not change the saved route');
    await see(p, '#routing-state-recording_speech:has-text("Now: GPT Realtime")', 'the original voice route while browsing ElevenLabs');
    const availableVoices = await routingOptions(voiceModel);
    if (voiceAction.models.filter(id => ALL_MODELS[id].provider === 'ElevenLabs').some(id => !availableVoices.includes(id))) throw Error('Unchecked ElevenLabs versions must remain visible');
    await chooseSelect(p, voiceModel, 'eleven_multilingual_v2');
    if (!await blocked()) throw Error('An unchecked voice draft must not be saved');
    await eleven.locator('.routing-provider-models summary').click();
    await eleven.getByRole('button', { name: 'Check Eleven Multilingual v2', exact: true }).click();
    await see(p, '.routing-notice:has-text("ready to save")', 'the audio model check');
    await inlineCheck('model:eleven_multilingual_v2', 'Check passed');
    if (!await showsModel(voiceModel, 'eleven_multilingual_v2') || await blocked()) throw Error('A successful check must preserve the draft and enable saving');
    await p.getByRole('button', { name: 'Discard', exact: true }).click();
    await eleven.getByRole('button', { name: 'Delete', exact: true }).click();
    await eleven.getByRole('button', { name: 'Cancel', exact: true }).click();
    await eleven.getByRole('button', { name: 'Delete', exact: true }).click();
    await eleven.getByRole('button', { name: 'Remove key', exact: true }).click();
    await see(p, '#routing-key-elevenlabs', 'a deleted credential can be replaced');
    if (await p.locator('#routing-key-elevenlabs').inputValue()) throw Error('Deleting a key must not recover old input');
    for (const [id, name] of [['openai','OpenAI'],['googleAIStudio','Google AI Studio / Gemini API'],['runway','Runway'],['deepseek','DeepSeek'],['anthropic','Claude / Anthropic']]) {
      const card = p.locator('.routing-key-card').filter({ has: p.getByRole('heading', { name, exact: true }) });
      if (await card.locator('input[type="password"]').count()) {
        await p.locator('#routing-key-' + id).fill('fixture-provider-' + id);
        await card.getByRole('button', { name: 'Save key', exact: true }).click();
        await card.getByRole('button', { name: 'Edit', exact: true }).waitFor();
      }
      await card.getByRole('button', { name: 'Check connection' }).click();
      await see(p, '.routing-notice:has-text("connection verified")', name + ' connection checked');
      await inlineCheck('provider:' + id, 'Check passed');
      await card.getByRole('button', { name: 'Edit', exact: true }).click();
      await p.locator('#routing-key-' + id).fill('fixture-provider-' + id);
      await card.getByRole('button', { name: 'Save replacement' }).click();
      await card.getByRole('button', { name: 'Edit', exact: true }).waitFor();
      await card.getByRole('button', { name: 'Delete', exact: true }).click();
      await card.getByRole('button', { name: 'Remove key', exact: true }).click();
      await see(p, '#routing-key-' + id, name + ' removed key');
      if (await p.locator('#routing-key-' + id).inputValue()) throw Error(name + ' deleted key field must be blank');
      if (id === 'openai' && !await showsModel(p.locator('#routing-model-plan'), 'gpt-6.1-terra')) throw Error('Removing an API key must not silently change a saved model choice');
      await p.locator('#routing-key-' + id).fill('fixture-provider-' + id);
      await card.getByRole('button', { name: 'Save key', exact: true }).click();
      await card.getByRole('button', { name: 'Edit', exact: true }).waitFor();
      if (await card.locator('input[type="password"]').count()) throw Error(name + ' must hide the key after saving');
    }
    if (await p.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }).includes('fixture-provider-'))) throw Error('An API key was persisted in browser storage');
    await kindOfJob('tools');
    await p.evaluate(() => window.scrollTo(0, 0));
    mkdirSync('outputs/ai-routing-lab', { recursive: true });
    await p.screenshot({ path: 'outputs/ai-routing-lab/desktop.png', fullPage: true });
    const overflow = await p.evaluate(() => ({ width: document.documentElement.scrollWidth, viewport: innerWidth }));
    if (overflow.width > overflow.viewport + 2) throw Error('Routing overflows horizontally: ' + JSON.stringify(overflow));
    await axe(p, 'AI routing', A11Y_FOUND);
    await p.setViewportSize({ width: 390, height: 844 });
    await p.getByRole('button', { name: 'Open it anyway' }).click();
    const mobile = await p.evaluate(() => ({ width: document.documentElement.scrollWidth, viewport: innerWidth }));
    if (mobile.width > mobile.viewport + 2) throw Error('Routing overflows a phone screen: ' + JSON.stringify(mobile));
    await axe(p, 'AI routing on phone', A11Y_FOUND);
    await p.screenshot({ path: 'outputs/ai-routing-lab/phone.png', fullPage: true });
    return s;
  },
  'Super Admin Stock keys: check and save, change, remove, and only for super admins': async (b) => {
    // The mock callable (test/mock/functions.ts) accepts keys starting "fixture-good", can't reach
    // the service for "fixture-offline" and refuses anything else. No real service is called.
    const GOOD = 'fixture-good-pexels-key-0000-7f2c', CHANGED = 'fixture-good-pexels-new-0000-9a9a', OTHER = 'fixture-good-pixabay-key-0000-ab12';
    const s = await session(b);
    const p = s.p;
    await p.evaluate(() => {
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      fs['superAdmins/teacher@example.com'] = { name: 'Arda', by: 'x', byName: 'The owner', at: Date.now() };
      localStorage.setItem('mockfs', JSON.stringify(fs));
      localStorage.setItem('mockStockStatusFails', 'yes');
    });
    // Found from the jump-to list by a service's name.
    await p.goto(`${BASE}/admin`);
    await p.getByRole('textbox', { name: 'Jump to a page in Super Admin' }).fill('pixabay');
    await see(p, '.hq-nav-i:has-text("Keys")', 'the Keys page found by a service’s name');
    await p.getByRole('textbox', { name: 'Jump to a page in Super Admin' }).press('Enter');
    await see(p, 'h1:has-text("Keys")', 'the Keys page');
    // The key that works now is first: GIF search. Stock is folded away until teachers can use it.
    const gif = p.locator('.hq-stock-row[data-service="gif"]');
    await gif.getByText('No key yet. Until there is one, people can only send a GIF from their device.').waitFor();
    await gif.getByRole('button', { name: 'Check and save', exact: true }).click();
    await gif.getByRole('alert').filter({ hasText: 'Paste the key first.' }).waitFor();
    if (await p.locator('.hq-stock-row').count() !== 1) throw Error('The stock keys show before the stock part is opened');
    await p.locator('.hq-stock-fold > summary').click();
    // Status can't load: say so and offer Try again.
    await p.getByRole('alert').filter({ hasText: 'We couldn’t load the stock keys just now. Check your connection and try again.' }).waitFor();
    await p.evaluate(() => { localStorage.removeItem('mockStockStatusFails'); localStorage.setItem('mockStockStatusDelay', '1500'); });
    await p.getByRole('button', { name: 'Try again', exact: true }).click();
    // Loading says so.
    await p.locator('.hq-stock-wait[role="status"]', { hasText: /^One moment…$/ }).waitFor();
    await p.evaluate(() => localStorage.removeItem('mockStockStatusDelay'));
    const row = (id) => p.locator(`.hq-stock-row[data-service="${id}"]`);
    await row('pexels').waitFor();
    await see(p, 'text=Each service needs its own key. Teachers see stock only for the services with a key.', 'the line under the heading');
    await see(p, 'text=Stock search isn’t switched on for teachers yet. Keys you save here will be ready when it is.', 'the honest line about teachers');
    await see(p, 'text=Safe search is on for every teacher.', 'the safe search line');
    await see(p, 'text=Sound effects come from our own library and music from Make song. They need no key.', 'the sounds and music row');
    if (await p.locator('.hq-stock [role="switch"], .hq-stock input[type="checkbox"]').count()) throw Error('Safe search must not have a switch');
    for (const [id, gives, href] of [['pexels', 'Pictures and videos', 'https://www.pexels.com/api/'], ['pixabay', 'Pictures, illustrations and videos', 'https://pixabay.com/api/docs/']]) {
      await row(id).getByText(gives, { exact: true }).waitFor();
      await row(id).getByText('No key yet', { exact: true }).waitFor();
      const link = row(id).getByRole('link');
      if (await link.getAttribute('href') !== href || await link.getAttribute('target') !== '_blank') throw Error(id + ' needs a plain link to get a key, in a new tab');
      const field = row(id).getByLabel(id === 'pexels' ? 'Pexels key' : 'Pixabay key', { exact: true });
      if (await field.getAttribute('type') !== 'password' || await field.getAttribute('autocomplete') !== 'off' || await field.inputValue() !== '' || await field.getAttribute('placeholder') !== 'Paste the key') throw Error(id + ' key field must be an empty password field with autocomplete off');
    }
    await axe(p, 'Super Admin: stock keys, no keys', A11Y_FOUND);
    const pexels = row('pexels'), field = pexels.getByLabel('Pexels key', { exact: true });
    const focused = () => p.evaluate(() => document.activeElement?.getAttribute('aria-label') || document.activeElement?.getAttribute('placeholder') || document.activeElement?.textContent?.trim() || document.activeElement?.tagName);
    // Check and save with nothing pasted: say so, and keep focus in the field.
    await pexels.getByRole('button', { name: 'Check and save', exact: true }).click();
    await pexels.getByRole('alert').filter({ hasText: /^Paste the key first\.$/ }).waitFor();
    if (await focused() !== 'Paste the key') throw Error('With nothing pasted, focus should go to the field: ' + await focused());
    // Show and hide the key.
    await field.fill('fixture-refused-key-0000-zzzz');
    await pexels.getByRole('button', { name: 'Show the Pexels key' }).click();
    if (await field.getAttribute('type') !== 'text') throw Error('Show did not show the key');
    await pexels.getByRole('button', { name: 'Hide the Pexels key' }).click();
    if (await field.getAttribute('type') !== 'password') throw Error('Hide did not hide the key');
    // A refused key: Checking… then the message, and nothing saved.
    await pexels.getByRole('button', { name: 'Check and save', exact: true }).click();
    await pexels.getByRole('button', { name: 'Checking…', exact: true }).waitFor();
    if (await focused() !== 'Checking…') throw Error('While the key is checked, focus should stay on the button: ' + await focused());
    await pexels.getByRole('alert').filter({ hasText: 'This key couldn’t search the stock library. Check it and try again.' }).waitFor();
    // Focus goes back to the field, ready to paste again.
    await p.waitForFunction(() => document.activeElement?.getAttribute('placeholder') === 'Paste the key');
    await pexels.getByText('No key yet', { exact: true }).waitFor({ state: 'hidden' });
    await axe(p, 'Super Admin: stock keys, refused key', A11Y_FOUND);
    // The service can't be reached: a different message.
    await field.fill('fixture-offline-key-0000-0000');
    await field.press('Enter');
    await pexels.getByRole('alert').filter({ hasText: 'We couldn’t reach Pexels to check this key, so nothing was saved. Try again in a few minutes.' }).waitFor();
    await p.waitForFunction(() => document.activeElement?.getAttribute('placeholder') === 'Paste the key');
    // Too short to be a whole key.
    await field.fill('fixture-short');
    await field.press('Enter');
    await pexels.getByRole('alert').filter({ hasText: 'That doesn’t look like a whole key. Copy it again and paste all of it.' }).waitFor();
    await p.waitForFunction(() => document.activeElement?.getAttribute('placeholder') === 'Paste the key');
    if (await p.evaluate(() => JSON.parse(localStorage.getItem('mockfs'))['admin/stock']?.services?.pexels?.set)) throw Error('A key that was not checked must not be saved');
    // A good key, with the keyboard alone: type it and press Enter.
    await field.fill(GOOD);
    await field.press('Enter');
    await pexels.locator('.hq-stock-dots code', { hasText: '7f2c' }).waitFor();
    const today = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
    await pexels.getByText('Checked on ' + today, { exact: true }).waitFor();
    await p.locator('.hq-toast[role="status"]', { hasText: 'The Pexels key works and is saved.' }).waitFor();
    if (await pexels.getByLabel('Pexels key', { exact: true }).count()) throw Error('The field should go once the key is saved');
    if (!(await pexels.locator('.hq-stock-dots').innerText()).includes('••••')) throw Error('A saved key shows as dots');
    if (await p.evaluate(() => document.activeElement?.getAttribute('aria-label')) !== 'Change the Pexels key') throw Error('After saving, focus should rest on Change');
    const stored = await p.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }));
    if (stored.includes(GOOD) || stored.includes(GOOD.slice(0, -4))) throw Error('A key reached browser storage');
    const facts = await p.evaluate(() => JSON.parse(localStorage.getItem('mockfs'))['admin/stock']);
    if (JSON.stringify(facts).includes('fixture') || facts.services.pexels.last4 !== '7f2c' || facts.services.pexels.set !== true) throw Error('admin/stock must hold only set, last four and checked: ' + JSON.stringify(facts));
    await axe(p, 'Super Admin: stock keys, one saved', A11Y_FOUND);
    // Change: the field comes back empty and focused; Escape keeps the old key.
    await pexels.getByRole('button', { name: 'Change the Pexels key' }).click();
    if (await p.evaluate(() => document.activeElement?.getAttribute('placeholder')) !== 'Paste the key') throw Error('Change should put focus in the empty field');
    await p.keyboard.press('Escape');
    await pexels.locator('.hq-stock-dots code', { hasText: '7f2c' }).waitFor();
    await pexels.getByRole('button', { name: 'Change the Pexels key' }).click();
    await pexels.getByLabel('Pexels key', { exact: true }).fill(CHANGED);
    await pexels.getByRole('button', { name: 'Check and save', exact: true }).click();
    await pexels.locator('.hq-stock-dots code', { hasText: '9a9a' }).waitFor();
    // The other service too.
    await row('pixabay').getByLabel('Pixabay key', { exact: true }).fill(OTHER);
    await row('pixabay').getByRole('button', { name: 'Check and save', exact: true }).click();
    await row('pixabay').locator('.hq-stock-dots code', { hasText: 'ab12' }).waitFor();
    await p.reload();
    await row('pixabay').locator('.hq-stock-dots code', { hasText: 'ab12' }).waitFor();
    await row('pexels').locator('.hq-stock-dots code', { hasText: '9a9a' }).waitFor();
    // Remove asks first, with the app's own confirmation.
    await row('pexels').getByRole('button', { name: 'Remove the Pexels key' }).click();
    const confirm = p.getByRole('dialog', { name: 'Remove this key?' });
    await confirm.locator('.ask-head', { hasText: /^Remove this key\?$/ }).waitFor();
    await confirm.getByText('Teachers won’t find stock from this service until a key is added again. What they’ve already used stays. You can’t undo this.', { exact: true }).waitFor();
    await axe(p, 'Super Admin: stock keys, remove confirmation', A11Y_FOUND);
    await confirm.getByRole('button', { name: 'Cancel' }).click();
    await row('pexels').locator('.hq-stock-dots code', { hasText: '9a9a' }).waitFor();
    await row('pexels').getByRole('button', { name: 'Remove the Pexels key' }).click();
    await confirm.getByRole('button', { name: 'Remove key', exact: true }).click();
    await row('pexels').getByText('No key yet', { exact: true }).waitFor();
    await p.locator('.hq-toast[role="status"]', { hasText: 'The Pexels key is removed.' }).waitFor();
    if (await p.evaluate(() => JSON.parse(localStorage.getItem('mockfs'))['admin/stock'].services.pexels.set) !== false) throw Error('admin/stock should say Pexels has no key');
    // Found through Search everything.
    await p.getByRole('button', { name: 'Search ELT Suite' }).click(); // the start page's Search pill
    const q = p.getByRole('combobox', { name: 'Search ELT Suite' });
    await q.fill('pexels key');
    const hit = p.locator('.sp-row', { hasText: 'Keys' }).filter({ hasText: 'Super Admin' });
    await hit.first().waitFor();
    await q.press('Escape');
    // A remove that fails keeps the key shown, and focus on Remove.
    await p.evaluate(() => localStorage.setItem('mockStockRemoveFails', 'yes'));
    await row('pixabay').getByRole('button', { name: 'Remove the Pixabay key' }).click();
    await confirm.getByRole('button', { name: 'Remove key', exact: true }).click();
    await row('pixabay').getByRole('alert').filter({ hasText: /^We couldn’t remove this key just now\. Try again in a few minutes\.$/ }).waitFor();
    await row('pixabay').locator('.hq-stock-dots code', { hasText: 'ab12' }).waitFor();
    if (await focused() !== 'Remove the Pixabay key') throw Error('After a failed remove, focus should stay on Remove: ' + await focused());
    await p.evaluate(() => localStorage.removeItem('mockStockRemoveFails'));
    // Saving keys isn't set up on the server yet: one plain message in a row, and nothing saved.
    await p.evaluate(() => localStorage.setItem('mockStockStore', 'unavailable'));
    await p.reload();
    const notReady = 'Saving keys isn’t set up on the server yet. Run “Deploy to Firebase” on GitHub again to set it up. If it has just run, wait a few minutes, then reload this page.';
    await row('pexels').locator('.hq-stock-warn', { hasText: notReady }).waitFor();
    await axe(p, 'Super Admin: stock keys, saving not set up yet', A11Y_FOUND);
    await row('pexels').getByLabel('Pexels key', { exact: true }).fill(GOOD);
    await row('pexels').getByRole('button', { name: 'Check and save', exact: true }).click();
    await row('pexels').getByRole('alert').filter({ hasText: 'Saving keys isn’t set up on the server yet, so nothing was saved. Run “Deploy to Firebase” on GitHub again to set it up, then try once more. If it has just run, wait a few minutes first.' }).waitFor();
    if (await row('pexels').locator('.hq-stock-warn').count()) throw Error('A row shows one message at a time');
    if (await p.evaluate(() => JSON.parse(localStorage.getItem('mockfs'))['admin/stock'].services.pexels.set) !== false) throw Error('Nothing may be saved while the key store isn’t ready');
    // The key store didn't answer just now: a different note, and a save that can't promise either way.
    await p.evaluate(() => localStorage.setItem('mockStockStore', 'unreachable'));
    await p.reload();
    await row('pexels').locator('.hq-stock-warn', { hasText: 'We couldn’t reach the server’s key store just now, so this row may be out of date. Reload the page in a few minutes.' }).waitFor();
    await row('pexels').getByLabel('Pexels key', { exact: true }).fill(GOOD);
    await row('pexels').getByRole('button', { name: 'Check and save', exact: true }).click();
    await row('pexels').getByRole('alert').filter({ hasText: 'We couldn’t reach the server’s key store just now, so the key may not be saved. Try again in a few minutes.' }).waitFor();
    if ((await p.locator('.hq-stock').innerText()).includes('nothing was saved')) throw Error('An unsure save must not say nothing was saved');
    await p.evaluate(() => localStorage.removeItem('mockStockStore'));
    // A key put in the key store outside this page: saved, not checked here.
    await p.evaluate(() => localStorage.setItem('mockStockByHand', 'pexels'));
    await p.reload();
    await row('pexels').getByText('A key is saved', { exact: true }).waitFor();
    await row('pexels').getByText('Not checked here yet. Choose Change and paste it again to check it.', { exact: true }).waitFor();
    await row('pexels').getByRole('button', { name: 'Remove the Pexels key' }).click();
    await confirm.getByRole('button', { name: 'Remove key', exact: true }).click();
    await row('pexels').getByText('No key yet', { exact: true }).waitFor();
    // Signed in on someone's behalf: the server refuses, and the page says why instead of blaming the connection.
    await p.evaluate(() => localStorage.setItem('mockStockProxy', 'yes'));
    await p.reload();
    await p.getByRole('alert').filter({ hasText: 'Only super admins signed in to their own account, with a confirmed email address, can see the stock keys. Sign out, then sign in again as yourself.' }).waitFor();
    if (await p.getByRole('button', { name: 'Try again', exact: true }).count()) throw Error('Trying again can’t help a refused sign-in');
    await p.evaluate(() => localStorage.removeItem('mockStockProxy'));
    // A phone: nothing runs off the side.
    await p.setViewportSize({ width: 390, height: 844 });
    await p.reload();
    await p.getByRole('button', { name: 'Open it anyway' }).click();
    await row('pixabay').locator('.hq-stock-dots code', { hasText: 'ab12' }).waitFor();
    const wide = await p.evaluate(() => ({ width: document.documentElement.scrollWidth, viewport: innerWidth }));
    if (wide.width > wide.viewport + 2) throw Error('The Stock page overflows a phone screen: ' + JSON.stringify(wide));
    await axe(p, 'Super Admin: stock keys on a phone', A11Y_FOUND);
    // A teacher who isn't a super admin can't open the page, and the callable refuses them.
    const t = await session(b);
    await t.p.goto(`${BASE}/admin?tab=stock`);
    await see(t.p, 'text=Super Admin is only for the super admins of ELT Suite', 'the page closed to a teacher');
    if (await t.p.locator('.hq-stock').count()) throw Error('A teacher must not see the Stock page');
    const refused = await t.p.evaluate(async () => {
      const { httpsCallable } = await import('/test/mock/functions.ts');
      try { await httpsCallable({}, 'adminStockKeys')({ action: 'status' }); return 'answered'; } catch (e) { return e.code; }
    });
    if (refused !== 'functions/permission-denied') throw Error('The stock keys callable must refuse a teacher: ' + refused);
    if (t.errors.length) s.errors.push(...t.errors);
    await t.ctx.close();
    return s;
  },
  'Invitation codes: a super admin makes one': async (b) => {
    const s = await session(b);
    await s.p.evaluate(() => {
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      fs['superAdmins/teacher@example.com'] = { name: 'Arda', by: 'x', byName: 'The owner', at: Date.now() };
      localStorage.setItem('mockfs', JSON.stringify(fs));
    });
    await s.p.goto(`${BASE}/admin?tab=codes`);
    await see(s.p, 'h1:has-text("Invitations")', 'the invitation codes page');
    await s.p.getByRole('button', { name: 'Make a code', exact: true }).first().click();
    const win = s.p.getByRole('dialog', { name: 'Make a code', exact: true });
    await win.getByRole('button', { name: 'Make the code', exact: true }).click();
    const ready = s.p.getByRole('dialog', { name: 'Your code is ready', exact: true }), code = (await ready.locator('.ic-new code').innerText()).trim();
    await ready.getByRole('button', { name: 'Copy the link', exact: true }).waitFor();
    await s.p.keyboard.press('Escape'); await ready.waitFor({ state: 'detached' });
    // A row like the other lists: the code, who it’s for, and its link one press away.
    const row = s.p.locator('.ic-table tbody tr', { hasText: code });
    await row.getByText('Anyone with the code').waitFor(); await row.getByText('0 of 1').waitFor();
    await row.getByRole('button', { name: 'Copy link', exact: true }).waitFor();
    await axe(s.p, 'Super Admin: invitation codes', A11Y_FOUND);
    return s;
  },
  'Open sign-up: a super admin turns it on, the public pages say Sign up free and anyone can make a teacher account': async (b) => {
    const s = await session(b);
    await s.p.evaluate(() => {
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      fs['superAdmins/teacher@example.com'] = { name: 'Arda', by: 'x', byName: 'The owner', at: Date.now() };
      localStorage.setItem('mockfs', JSON.stringify(fs));
    });
    await s.p.goto(`${BASE}/admin?tab=codes`);
    const sw = s.p.getByRole('switch', { name: 'Let anyone sign up', exact: true });
    await sw.waitFor();
    if (await sw.getAttribute('aria-checked') !== 'false') throw Error('Open sign-up should start off');
    await see(s.p, 'text=Off. New teachers need an invitation.', 'the switch says sign-up is by invitation');
    await sw.click();
    await s.p.getByRole('button', { name: 'Open sign-up', exact: true }).click();
    await see(s.p, 'text=Sign-up is open', 'the note that sign-up is open');
    await s.p.waitForFunction(() => JSON.parse(localStorage.getItem('mockfs'))['publicSettings/signup']?.open === true, null, { timeout: 5000 }).catch(() => { throw Error('Open sign-up was not saved'); });
    if (await sw.getAttribute('aria-checked') !== 'true') throw Error('Open sign-up did not turn on');
    await see(s.p, 'text=Anyone can make a teacher account without an invitation', 'the switch says sign-up is open');
    await axe(s.p, 'Super Admin: open sign-up', A11Y_FOUND);
    // Someone signed out sees "Sign up free" and makes an account without a code.
    const p = await s.ctx.newPage();
    await p.addInitScript(() => sessionStorage.setItem('mockuid', ''));
    await p.goto(`${BASE}/pricing`);
    const main = p.locator('.pub-header .pub-header-main');
    await main.waitFor();
    // The setting comes from the database a moment after the page.
    await p.waitForFunction(() => document.querySelector('.pub-header .pub-header-main')?.innerText === 'Sign up free', null, { timeout: 10000 }).catch(() => {});
    if ((await main.innerText()) !== 'Sign up free') throw Error('The main button should say Sign up free once sign-up is open');
    await main.click();
    await p.waitForURL(/\/signin/);
    await p.getByRole('button', { name: 'Make an account', exact: true }).click();
    await p.getByRole('heading', { name: 'Make your teacher account' }).waitFor();
    if (await p.locator('text=Teachers join by invitation for now').count()) throw Error('The form still says teachers join by invitation');
    await p.getByLabel('Your name').fill('Open Teacher');
    await p.getByLabel('Email').fill('open.teacher@example.org');
    await p.getByLabel('Password').fill('a-long-password');
    await p.getByRole('button', { name: 'Create my account', exact: true }).click();
    await p.waitForFunction(() => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).some(([k, v]) => k.startsWith('users/') && v.email === 'open.teacher@example.org' && v.role === 'teacher' && !v.code), null, { timeout: 15000 }).catch(() => { throw Error('No teacher account was made without a code'); });
    // Off again: the button asks for an invitation. (Close the new teacher's tab first: two mock tabs
    // writing at once can overwrite each other's changes.)
    await p.close();
    await s.p.bringToFront();
    await sw.click();
    await see(s.p, 'text=Sign-up is by invitation again', 'the note that sign-up is closed');
    if (await sw.getAttribute('aria-checked') !== 'false') throw Error('Open sign-up did not turn off');
    const q = await s.ctx.newPage();
    await q.addInitScript(() => sessionStorage.setItem('mockuid', ''));
    await q.goto(`${BASE}/pricing`);
    await q.locator('.pub-header .pub-header-main', { hasText: 'Ask for an invitation' }).waitFor();
    await q.close();
    return s;
  },
  'AI usage: admin configures per-user allowances, saves and recovers errors': async (b) => {
    const s = await session(b, { owner: true });
    await s.p.evaluate(() => {const fs=JSON.parse(localStorage.getItem('mockfs')||'{}');fs['users/allowance-user']={role:'learner',displayName:'Allowance learner',email:'allowance@example.test'};localStorage.setItem('mockfs',JSON.stringify(fs));});
    await s.p.goto(BASE+'/admin?tab=ai');
    await chooseSelect(s.p, s.p.getByRole('button',{name:'Songs release state',exact:true}), 'testing');
    // Each choice counts as it is made, and Off asks first.
    const states=()=>s.p.evaluate(()=>JSON.parse(localStorage.mockfs)['aiFeatureReleases/settings']?.states??{});
    const release=s.p.getByRole('button',{name:'Songs release state',exact:true}),shows=(w)=>release.filter({hasText:w}).waitFor({timeout:8000});
    await shows('Testing');
    if(await s.p.getByRole('button',{name:'Save feature states',exact:true}).count())throw Error('A release state still needs a Save button');
    const definitions=s.p.getByRole('button',{name:'Teaching definitions release state',exact:true});
    await chooseSelect(s.p,definitions,'off');
    await s.p.getByRole('dialog').getByRole('button',{name:'Cancel',exact:true}).click();
    await definitions.filter({hasText:'Live'}).waitFor();
    await chooseSelect(s.p,definitions,'off');
    await s.p.getByRole('dialog').getByRole('button',{name:'Turn Teaching definitions off',exact:true}).click();
    await definitions.filter({hasText:'Off'}).waitFor();
    await chooseSelect(s.p,definitions,'live');
    await definitions.filter({hasText:'Live'}).waitFor();
    await s.p.getByRole('button',{name:'AI allowances for a teacher',exact:true}).click({timeout:15000}).catch(async e=>{throw Error(e.message+'\n'+s.errors.join('\n')+'\n'+await s.p.locator('body').innerText());});
    await s.p.getByRole('option').filter({hasText:'Allowance learner'}).click();
    await see(s.p,'.ai-usage-row','per-feature allowances');
    if(await s.p.locator('.ai-usage-row').count()!==AI_FEATURES.length)throw Error('Missing AI features');
    await s.p.getByRole('checkbox',{name:'Songs testing access',exact:true}).check();
    await s.p.getByRole('button',{name:'Teaching definitions allowance',exact:true}).waitFor();
    await s.p.getByRole('button',{name:'Songs allowance',exact:true}).click();
    await s.p.getByRole('option',{name:'Custom daily limit',exact:true}).click();
    await s.p.getByRole('spinbutton',{name:'Songs uses per day',exact:true}).fill('0');
    await s.p.getByRole('button',{name:'Save AI allowances',exact:true}).click();
    await see(s.p,'text=These allowances count from the next request.','saved confirmation');
    await s.p.reload();
    await s.p.getByRole('button',{name:'AI allowances for a teacher',exact:true}).click();
    await s.p.getByRole('option').filter({hasText:'Allowance learner'}).click();
    await s.p.getByRole('spinbutton',{name:'Songs uses per day',exact:true}).waitFor();
    if(await s.p.getByRole('spinbutton',{name:'Songs uses per day',exact:true}).inputValue()!=='0')throw Error('Saved zero limit missing');
    if(!await s.p.getByRole('checkbox',{name:'Songs testing access',exact:true}).isChecked())throw Error('Saved testing access missing');
    if(!(await s.p.getByRole('button',{name:'Songs release state',exact:true}).textContent())?.includes('Testing'))throw Error('Saved release state missing');
    await s.p.getByRole('spinbutton',{name:'Songs uses per day',exact:true}).fill('999');
    await s.p.getByRole('button',{name:'Save AI allowances',exact:true}).click();
    await see(s.p,'[role=alert]:has-text("Test save unavailable")','visible save failure');
    await s.p.getByRole('button',{name:'Songs allowance',exact:true}).click();await s.p.getByRole('option',{name:'Unlimited',exact:true}).click();
    await s.p.getByRole('button',{name:'Save AI allowances',exact:true}).click();
    await see(s.p,'text=These allowances count from the next request.','unlimited saved');
    await s.p.setViewportSize({width:390,height:844});
    await s.p.getByRole('button',{name:'Open it anyway',exact:true}).click();
    await s.p.getByRole('button',{name:'AI allowances for a teacher',exact:true}).click();
    await s.p.getByRole('option').filter({hasText:'Allowance learner'}).click();
    await see(s.p,'.ai-usage-row','phone allowance controls');
    if(await s.p.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth))throw Error('AI allowance page overflows phone');
    await axe(s.p,'Super Admin: per-user AI allowances',A11Y_FOUND);
    await s.p.getByRole('button',{name:'AI allowances for a teacher',exact:true}).click();
    await s.p.getByRole('option').filter({hasText:'teacher@example.com'}).click();
    await see(s.p,'text=This teacher is a super admin.','unlimited super admin');
    if(await s.p.locator('.ai-usage-number').count())throw Error('Super admin should not have editable caps');
    return s;
  },
  'Super Admin is the owner’s alone': async (b) => {
    const s = await session(b);
    await s.p.goto(`${BASE}/admin`);
    await see(s.p, 'text=only for the super admins', 'the closed Super Admin');
    return s;
  },
  'Learner submission records attempts before feedback and preserves retry history': async b => {
    const s=await session(b,{as:'Mia'});
    await s.p.evaluate(({classId,itemId})=>{
      const fs=JSON.parse(localStorage.getItem('mockfs'));
      const root='classes/'+classId+'/items/'+itemId+'/tasks/';
      for(const k of Object.keys(fs))if(k.startsWith(root))delete fs[k];
      fs[root+'submit-check']={kind:'task',title:'Yesterday',instructions:'Complete with the past form of go.',order:0,hidden:false,locked:false,afterCheck:'retry',content:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Yesterday I '},{type:'gap',attrs:{id:'submit-gap',answers:[]}},{type:'text',text:' home.'}]}]}};
      fs[root+'submit-check/private/key']={'submit-gap':{kind:'gap',answers:['went']}};
      localStorage.setItem('mockfs',JSON.stringify(fs));
    },s.demo);
    await s.p.goto(BASE+'/learn/'+s.demo.itemId);
    await s.p.getByRole('textbox',{name:'Question 1',exact:true}).fill('go');
    await s.p.getByRole('button',{name:'Check answers',exact:true}).click();
    await s.p.waitForFunction(()=>Object.values(JSON.parse(localStorage.getItem('mockfs'))).some(d=>d.taskId==='submit-check'&&d.checked&&d.attempts===1&&d.submittedAt));
    await s.p.getByRole('button',{name:'Try the wrong ones again',exact:true}).click();
    await s.p.getByRole('textbox',{name:'Question 1',exact:true}).fill('went');
    await s.p.getByRole('button',{name:'Check answers',exact:true}).click();
    await s.p.waitForFunction(()=>Object.values(JSON.parse(localStorage.getItem('mockfs'))).some(d=>d.taskId==='submit-check'&&d.checked&&d.attempts===2&&d.score===1));
    await s.p.reload();
    await see(s.p,'text=1 of 1 correct','saved second attempt score');
    return s;
  },
  'Mobile task list collapses and each sub-task checks separately': async b => {
    const s = await session(b, { as: 'Mia' });
    await s.p.setViewportSize({ width: 390, height: 844 });
    await s.p.evaluate(({ classId, itemId }) => {
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      const root = `classes/${classId}/items/${itemId}/tasks/`;
      for (const k of Object.keys(fs)) if (k.startsWith(root)) delete fs[k];
      fs[root + 'parts-check'] = { kind: 'task', title: 'Two-part practice', instructions: 'Do one part at a time.', order: 0, hidden: false, locked: false, content: { type: 'doc', content: [
        { type: 'subTask', attrs: { id: 'part-a', instr: 'First sentence' }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'I ' }, { type: 'gap', attrs: { id: 'part-gap-a' } }, { type: 'text', text: ' home.' }] }] },
        { type: 'subTask', attrs: { id: 'part-b', instr: 'Second sentence' }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'She ' }, { type: 'gap', attrs: { id: 'part-gap-b' } }, { type: 'text', text: ' school.' }] }] },
        { type: 'subTask', attrs: { id: 'part-c', instr: 'Discuss with a partner' }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Explain your choices.' }] }] },
      ] } };
      fs[root + 'parts-check/private/key'] = { 'part-gap-a': { kind: 'gap', answers: ['went'] }, 'part-gap-b': { kind: 'gap', answers: ['visited'] } };
      fs[root + 'later-task'] = { kind: 'task', title: 'Later task', instructions: '', order: 1, hidden: false, locked: false, content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Later' }] }] } };
      localStorage.setItem('mockfs', JSON.stringify(fs));
    }, s.demo);
    await s.p.goto(BASE + '/learn/' + s.demo.itemId);
    const toggle = s.p.getByRole('button', { name: /Tasks Two-part practice/ });
    await toggle.waitFor();
    if (await toggle.getAttribute('aria-expanded') !== 'false') throw Error('Mobile tasks should start collapsed.');
    if (await s.p.locator('#learner-task-list').isVisible()) throw Error('Task list is visible before expanding.');
    await toggle.click();
    if (!await s.p.getByRole('navigation', { name: 'Tasks' }).getByRole('button', { name: 'Later task' }).isVisible()) throw Error('Expanded task list does not show tasks.');
    await s.p.getByRole('navigation', { name: 'Tasks' }).getByRole('button', { name: 'Two-part practice' }).click();
    if (await toggle.getAttribute('aria-expanded') !== 'false') throw Error('Task list did not close after selection.');
    await s.p.getByRole('textbox', { name: 'Question 1' }).fill('went');
    await s.p.getByRole('button', { name: 'Check part a' }).click();
    await see(s.p, 'text=Part a checked', 'first part feedback');
    if (await s.p.getByText('Part b checked').count()) throw Error('Checking part a also revealed part b.');
    const savedFirst = await s.p.evaluate(({ classId }) => JSON.parse(localStorage.getItem('mockfs'))[`classes/${classId}/answers/parts-check_${sessionStorage.getItem('mockuid')}`], s.demo);
    if (savedFirst?.checked || savedFirst?.checkedParts?.join() !== 'part-a') throw Error('Checking part a submitted the whole task.');
    const firstKey = await s.p.evaluate(() => JSON.parse(localStorage.getItem('lastSubtaskKey')));
    if (firstKey['part-gap-b']) throw Error('Checking part a revealed the key for part b.');
    await s.p.reload();
    await see(s.p, 'text=Part a checked', 'saved first part feedback');
    await s.p.getByRole('button', { name: 'Next: part b' }).click();
    const second = s.p.getByRole('textbox', { name: 'Question 2' });
    if (!await second.isEnabled()) throw Error('Part b was locked when only part a was checked.');
    await second.fill('visited');
    await s.p.getByRole('button', { name: 'Check part b' }).click();
    await see(s.p, 'text=Part b checked', 'second part feedback');
    await s.p.waitForFunction(({ classId }) => { const d=JSON.parse(localStorage.getItem('mockfs'))[`classes/${classId}/answers/parts-check_${sessionStorage.getItem('mockuid')}`]; return d?.checked && d.score === 2 && d.total === 2; }, { classId: s.demo.classId });
    await s.p.reload();
    await see(s.p, 'text=Part a checked', 'saved first part feedback');
    await see(s.p, 'text=Part b checked', 'saved second part feedback');
    await s.p.evaluate(({classId}) => {
      const fs=JSON.parse(localStorage.getItem('mockfs'));
      delete fs[`classes/${classId}/answers/parts-check_${sessionStorage.getItem('mockuid')}`].checkedParts;
      localStorage.setItem('mockfs',JSON.stringify(fs));
    },{classId:s.demo.classId});
    await s.p.reload();
    await see(s.p,'text=Part a checked','legacy checked part feedback');
    await see(s.p,'text=Part b checked','legacy checked second part feedback');
    if(await s.p.getByRole('button',{name:'Check part a'}).count())throw Error('An already-checked task offered to check its first part again.');
    return s;
  },
  'Opening a fresh task does not inherit delayed feedback from the last task': async b => {
    const s = await session(b, { as: 'Mia' });
    await s.p.evaluate(({ classId, itemId }) => {
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      const root = `classes/${classId}/items/${itemId}/tasks/`;
      for (const k of Object.keys(fs)) if (k.startsWith(root)) delete fs[k];
      fs[root + 'old-check'] = { kind: 'task', title: 'Checked activity', order: 0, hidden: false, locked: false, content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'gap', attrs: { id: 'old-gap' } }] }] } };
      fs[root + 'old-check/private/key'] = { 'old-gap': { kind: 'gap', answers: ['old answer'] } };
      fs[root + 'fresh-check'] = { kind: 'task', title: 'Fresh copy', order: 1, hidden: false, locked: false, content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'gap', attrs: { id: 'fresh-gap' } }] }] } };
      fs[`classes/${classId}/answers/old-check_${sessionStorage.getItem('mockuid')}`] = { learnerUid: sessionStorage.getItem('mockuid'), learnerId: 'l1', itemId, taskId: 'old-check', responses: { 'old-gap': 'old answer' }, checked: true };
      localStorage.setItem('mockfs', JSON.stringify(fs));
      sessionStorage.setItem('mockfs-faults', JSON.stringify([{ op: 'get', path: `${root}old-check/private/key`, count: 1, delay: 1500 }]));
    }, s.demo);
    await s.p.goto(BASE + '/learn/' + s.demo.itemId);
    const taskNav = s.p.getByRole('navigation', { name: 'Tasks' });
    // Pick the checked activity explicitly. A learner's previous task choice can
    // otherwise leave the fresh activity selected, so no old feedback request starts.
    await taskNav.getByRole('button', { name: 'Checked activity' }).click();
    await s.p.getByRole('heading', { name: 'Checked activity' }).waitFor();
    await s.p.waitForFunction(() => JSON.parse(sessionStorage.getItem('mockfs-faults') || '[]')[0]?.count === 0);
    await taskNav.getByRole('button', { name: 'Fresh copy' }).click();
    await s.p.getByRole('heading', { name: 'Fresh copy' }).waitFor();
    await s.p.waitForTimeout(1800);
    await s.p.getByRole('textbox', { name: 'Question 1' }).fill('new answer');
    if (await s.p.getByText('old answer', { exact: true }).count()) throw Error('The previous task answer appeared in the fresh task.');
    return s;
  },
  'Learner creation and PIN reset undo partial failures': async b => {
    const s = await session(b);
    const result = await s.p.evaluate(async ({ classId }) => {
      const { addLearners, resetPin, removeLearner, learnerPassword } = await import('/src/lib/learners.ts');
      const c = { id: classId, ...JSON.parse(localStorage.getItem('mockfs'))[`classes/${classId}`] };
      const before = Object.keys(JSON.parse(localStorage.getItem('mockauth'))).length;
      sessionStorage.setItem('mockfs-faults', JSON.stringify([{ op: 'transaction', path: '', count: 1, code: 'unavailable' }]));
      let creationFailed = false;
      try { await addLearners(c, ['Recovery Learner']); } catch { creationFailed = true; }
      const afterFailure = Object.keys(JSON.parse(localStorage.getItem('mockauth'))).length;
      sessionStorage.removeItem('mockfs-faults');
      const [created] = await addLearners(c, ['Recovery Learner']);
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      const l = { id: created.id, ...fs[`classes/${classId}/learners/${created.id}`] };
      const oldPassword = learnerPassword(c.classCode, created.pin);
      sessionStorage.setItem('mockfs-faults', JSON.stringify([{ op: 'set', path: `classes/${classId}/secrets/${created.id}`, count: 1, code: 'unavailable' }]));
      let pinFailed = false;
      try { await resetPin(c, l, created.pin); } catch { pinFailed = true; }
      const restoredPassword = JSON.parse(localStorage.getItem('mockauth'))[l.authUid]?.password;
      sessionStorage.removeItem('mockfs-faults');
      const newPin = await resetPin(c, l, created.pin);
      const updated = JSON.parse(localStorage.getItem('mockauth'))[l.authUid]?.password === learnerPassword(c.classCode, newPin)
        && JSON.parse(localStorage.getItem('mockfs'))[`classes/${classId}/secrets/${created.id}`]?.pin === newPin;
      sessionStorage.setItem('mockfs-faults', JSON.stringify([{ op: 'batch', path: `classes/${classId}/learners/${created.id}`, count: 1, code: 'unavailable' }]));
      let removalFailed = false;
      try { await removeLearner(c, l, newPin); } catch { removalFailed = true; }
      const remained = !!JSON.parse(localStorage.getItem('mockfs'))[`classes/${classId}/learners/${created.id}`];
      sessionStorage.removeItem('mockfs-faults');
      await removeLearner(c, l, newPin);
      const removed = !JSON.parse(localStorage.getItem('mockfs'))[`classes/${classId}/learners/${created.id}`];
      return { creationFailed, before, afterFailure, pinFailed, restoredPassword, oldPassword, updated, removalFailed, remained, removed };
    }, s.demo);
    if (!result.creationFailed || result.before !== result.afterFailure || !result.pinFailed || result.restoredPassword !== result.oldPassword || !result.updated || !result.removalFailed || !result.remained || !result.removed)
      throw Error('Partial learner operation was not recovered: ' + JSON.stringify(result));
    return s;
  },
  'Class deletion stops on a failed step and succeeds on retry': async b => {
    const s = await session(b);
    const result = await s.p.evaluate(async () => {
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      const c = { id: 'delete-check', teacherId: 'teacher1', name: 'Deletion check', level: 'B1', themeColor: 'flame', classCode: 'DELETECHK', status: 'deleted' };
      fs['classes/delete-check'] = c;
      fs['classCodes/DELETECHK'] = { classId: c.id, roster: [] };
      fs['classes/delete-check/myNotes/n1'] = { uid: 'someone', kind: 'flash' };
      localStorage.setItem('mockfs', JSON.stringify(fs));
      sessionStorage.setItem('mockfs-faults', JSON.stringify([{ op: 'delete', path: 'classCodes/DELETECHK', count: 1, code: 'unavailable' }]));
      const { purgeClass } = await import('/src/lib/deletion.ts');
      let failed = false;
      try { await purgeClass(c); } catch { failed = true; }
      const remained = !!JSON.parse(localStorage.getItem('mockfs'))['classes/delete-check'];
      sessionStorage.removeItem('mockfs-faults');
      await purgeClass(c);
      return { failed, remained, removed: !Object.keys(JSON.parse(localStorage.getItem('mockfs'))).some((k) => k.startsWith('classes/delete-check')) };
    });
    if (!result.failed || !result.remained || !result.removed) throw Error('Class deletion did not stop and recover: ' + JSON.stringify(result));
    return s;
  },
  'Recently deleted classes wait behind a quiet link, and go for good': async b => {
    const s = await session(b);
    await s.p.evaluate(() => {
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      const day = 86400000;
      const put = (id, name, ago) => { fs['classes/' + id] = { teacherId: 'teacher1', name, level: 'B1', themeColor: 'flame', classCode: id.toUpperCase(), status: 'deleted', deletedAt: { __ts: Date.now() - ago * day }, createdAt: { __ts: Date.now() - 60 * day } }; fs['classCodes/' + id.toUpperCase()] = { classId: id, roster: [] }; fs[`classes/${id}/surveyDone/a`] = { uid: 'x' }; };
      put('bin-old', 'Old class', 40); put('bin-a', 'Autumn class', 3); put('bin-b', 'Spring class', 12);
      localStorage.setItem('mockfs', JSON.stringify(fs));
    });
    await s.p.goto(BASE + '/classes', { waitUntil: 'load' });
    const has = (id) => s.p.evaluate((id) => Object.keys(JSON.parse(localStorage.getItem('mockfs'))).some((k) => k.startsWith('classes/' + id)), id);
    // The class past its 30 days goes by itself; the others are out of sight until asked for.
    const more = s.p.getByRole('button', { name: 'More for Classes', exact: true }), link = s.p.getByRole('menuitem', { name: 'Recently deleted (2)' });
    await more.click(); await link.waitFor();
    if (await has('bin-old')) throw Error('A class past its 30 days was left behind.');
    if (await s.p.getByText('Autumn class').count()) throw Error('Deleted classes show on the Classes page.');
    await link.click();
    const w = s.p.getByRole('dialog', { name: 'Recently deleted' });
    await w.getByText('Goes for good in 27 days').waitFor();
    await w.getByRole('button', { name: 'Restore Autumn class' }).click();
    await s.p.locator('.ch-card', { hasText: 'Autumn class' }).waitFor();
    await w.getByRole('button', { name: 'Delete Spring class for good' }).click();
    await s.p.getByRole('alertdialog').or(s.p.getByRole('dialog', { name: /Delete Spring class for good/ })).getByRole('button', { name: /^Delete/ }).last().click();
    await w.getByText('No deleted classes.').waitFor();
    if (await has('bin-b')) throw Error('“Delete for good” left some of the class behind.');
    await w.getByRole('button', { name: 'Close' }).click();
    if (await more.count()) { await more.click(); if (await s.p.getByRole('menuitem', { name: /Recently deleted/ }).count()) throw Error('An empty Recently deleted still shows.'); }
    return s;
  },
  'Lesson editor blocks task switching after a failed save and restores the draft': async b => {
    const s = await session(b);
    await s.p.evaluate(({ classId, itemId }) => {
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      const root = `classes/${classId}/items/${itemId}/tasks/`;
      for (const path of Object.keys(fs)) if (path.startsWith(root)) delete fs[path];
      fs[root + 'first'] = { kind: 'task', title: 'First task', instructions: 'First instructions', content: { type: 'doc', content: [{ type: 'paragraph' }] }, order: 0, hidden: false, locked: false };
      fs[root + 'second'] = { kind: 'task', title: 'Second task', instructions: 'Second instructions', content: { type: 'doc', content: [{ type: 'paragraph' }] }, order: 1, hidden: false, locked: false };
      localStorage.setItem('mockfs', JSON.stringify(fs));
      // Saving also happens when the teacher clicks outside the task, so keep enough failures for after the reload.
      sessionStorage.setItem('mockfs-faults', JSON.stringify([{ op: 'batch', path: root + 'first', count: 12, code: 'unavailable' }]));
    }, s.demo);
    await s.p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);
    await s.p.locator('.task-title').fill('First task, edited');
    await see(s.p, '.save-state.error', 'failed task save');
    await s.p.locator('.task-row .task-pick').filter({ hasText: 'Second task' }).click();
    if (await s.p.locator('.task-title').inputValue() !== 'First task, edited') throw Error('Task switch discarded unsaved edits');
    await s.p.reload();
    if (await s.p.locator('.task-title').inputValue() !== 'First task, edited') throw Error('Reload did not restore the local teacher draft');
    await s.p.evaluate(() => sessionStorage.removeItem('mockfs-faults'));
    await s.p.getByRole('button', { name: 'Retry save' }).click();
    await s.p.locator('.save-state.saved').waitFor({ state: 'attached' });
    await s.p.locator('.task-row .task-pick').filter({ hasText: 'Second task' }).click();
    await s.p.waitForFunction(() => document.querySelector('.task-title')?.value === 'Second task');
    const stored = await s.p.evaluate(({ classId, itemId }) => JSON.parse(localStorage.getItem('mockfs'))[`classes/${classId}/items/${itemId}/tasks/first`].title, s.demo);
    if (stored !== 'First task, edited') throw Error('Recovered task title never reached storage');
    s.errors.length = 0; // The injected write failures are expected in this journey.
    return s;
  },
  'Game host stays put when ending the game fails': async b => {
    const s = await session(b);
    await s.p.evaluate(() => {
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      fs['quizRuns/audit-run'] = { owner: 'teacher1', title: 'Recovery game', code: '123456', status: 'podium', slide: 0, slides: 1, classId: null, mode: 'live', source: { kind: 'doc', id: 'fixture' } };
      fs['quizRuns/audit-run/players/guest'] = { name: 'UAT guest', score: 0, got: 0, max: 1, kicked: false, slides: { 0: { pts: 0, frac: 0, answered: true } } };
      localStorage.setItem('mockfs', JSON.stringify(fs));
      localStorage.setItem('mockrtdb', JSON.stringify({ quizLive: { 'audit-run': { title: 'Recovery game', code: '123456', total: 1, mode: 'live', phase: 'podium', slide: 0, players: {} } } }));
      sessionStorage.setItem('mockQuizEndFailure', '1');
      sessionStorage.setItem('mockfs-faults', JSON.stringify([{ op: 'query', path: 'quizRuns/audit-run/players', count: 1, delay: 1500 }]));
    });
    await s.p.goto(BASE + '/game-host/audit-run');
    await see(s.p, 'button:has-text("End and see results")', 'game end action');
    await s.p.getByRole('button', { name: 'End and see results' }).click();
    await see(s.p, 'text=The game could not be ended. Please try again.', 'game end error');
    if (!s.p.url().includes('/game-host/audit-run')) throw Error('Host navigated away after a failed end request');
    await s.p.getByRole('button', { name: 'End and see results' }).click();
    await s.p.waitForURL('**/game-results/audit-run');
    if (await s.p.getByText('Nobody played this game.').count()) throw Error('Results reported zero players before the player list loaded');
    await s.p.getByRole('cell', { name: /UAT guest/ }).waitFor();
    if (await s.p.getByText('Nobody played this game.').count()) throw Error('Results lost the player after loading');
    return s;
  },
  'Exam hand-in waits for saved answers and restores a failed write': async b => {
    const s = await session(b, { as: 'Mia' });
    await s.p.evaluate(({ classId, itemId }) => {
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      const itemPath = `classes/${classId}/items/${itemId}`;
      fs[itemPath] = { ...fs[itemPath], type: 'exam', exam: { minutes: null }, examReleased: false };
      const root = itemPath + '/tasks/';
      for (const path of Object.keys(fs)) if (path.startsWith(root)) delete fs[path];
      fs[root + 'exam-save'] = { kind: 'task', title: 'Final answer', instructions: 'Complete the sentence.', order: 0, hidden: false, locked: false, content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Yesterday I ' }, { type: 'gap', attrs: { id: 'exam-gap', answers: [] } }, { type: 'text', text: ' home.' }] }] } };
      fs[root + 'exam-save/private/key'] = { 'exam-gap': { kind: 'gap', answers: ['went'] } };
      localStorage.setItem('mockfs', JSON.stringify(fs));
      sessionStorage.setItem('mockfs-faults', JSON.stringify([{ op: 'set', path: `classes/${classId}/answers/exam-save_`, count: 9, code: 'unavailable' }]));
    }, s.demo);
    await s.p.goto(BASE + '/learn/' + s.demo.itemId);
    await s.p.getByRole('button', { name: 'Start the exam' }).click();
    await s.p.getByRole('textbox', { name: 'Question 1', exact: true }).fill('went');
    await see(s.p, '.frame-foot .save-dot button:has-text("Retry save")', 'failed answer save');
    await s.p.getByRole('button', { name: 'Hand in the exam' }).click();
    await s.p.getByRole('button', { name: 'Hand in', exact: true }).last().click();
    await see(s.p, '[role="alert"]:has-text("not handed in")', 'blocked exam hand-in');
    const submitted = await s.p.evaluate(({ classId, itemId }) => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).some(([path, value]) => path.startsWith(`classes/${classId}/examRuns/i_${itemId}_`) && value.submittedMs), s.demo);
    if (submitted) throw Error('Exam was submitted despite an unsaved final answer');
    await s.p.evaluate(() => sessionStorage.removeItem('mockfs-faults'));
    await s.p.reload();
    if (await s.p.getByRole('textbox', { name: 'Question 1', exact: true }).inputValue() !== 'went') throw Error('Failed answer disappeared after reload');
    await s.p.waitForFunction((c) => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).some(([k, v]) => k.startsWith(`classes/${c}/answers/exam-save_`) && Object.values(v.responses ?? {}).includes('went')), s.demo.classId);
    if (await s.p.locator('.frame-foot .save-dot').count()) throw Error('Nothing should be left to say once the answer is saved.');
    await s.p.getByRole('button', { name: 'Hand in the exam' }).click();
    await s.p.getByRole('button', { name: 'Hand in', exact: true }).last().click();
    await s.p.waitForFunction(({ classId, itemId }) => {
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      return Object.entries(fs).some(([path, value]) => path.startsWith(`classes/${classId}/examRuns/i_${itemId}_`) && value.submittedMs)
        && Object.entries(fs).some(([path, value]) => path.startsWith(`classes/${classId}/answers/exam-save_`) && value.responses?.['exam-gap'] === 'went')
        && Object.entries(fs).some(([path, value]) => path.startsWith(`classes/${classId}/answers/__exam_${itemId}_`) && value.examSubmittedMs && !value.checked);
    }, s.demo);
    await s.p.goto(BASE + '/');
    await see(s.p, '.todo-item .rp-status:has-text("Handed in")', 'submitted exam on learner home');
    return s;
  },
  'An exam with a time limit goes by the server’s clock, and a new time limit counts once it is typed': async (b) => {
    const s = await session(b); const p = s.p, { classId, itemId } = s.demo;
    const until = async (look, what) => { for (let n = 0; n < 100; n++) { if (await look()) return; await p.waitForTimeout(100); } throw Error('Not there: ' + what); };
    const inStore = (fn, arg) => p.evaluate(`(${fn})(JSON.parse(localStorage.getItem('mockfs')), ${JSON.stringify(arg ?? null)})`);
    await p.evaluate(({ classId, itemId }) => {
      const fs = JSON.parse(localStorage.getItem('mockfs')), path = `classes/${classId}/items/timed`;
      fs[path] = { ...fs[`classes/${classId}/items/${itemId}`], type: 'exam', title: 'Older exam', exam: { minutes: 60 }, examReleased: false, hidden: false, locked: false, schedule: null, due: null, taskCount: 1, mode: undefined };
      fs[path + '/tasks/timed-t'] = { kind: 'task', title: 'Finish', instructions: 'Write one word.', order: 0, hidden: false, locked: false, content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Yesterday I ' }, { type: 'gap', attrs: { id: 'g' } }, { type: 'text', text: ' home.' }] }] } };
      fs[path + '/tasks/timed-t/private/key'] = { g: { kind: 'gap', answers: ['went'] } };
      localStorage.setItem('mockfs', JSON.stringify(fs));
    }, { classId, itemId });
    await p.goto(`${BASE}/class/${classId}/lesson/timed`);
    const box = p.locator('.exam-set input[inputmode="numeric"]');
    await box.waitFor({ timeout: 30000 });
    const limit = () => inStore((fs, path) => fs[path].exam.minutes, `classes/${classId}/items/timed`);
    await box.fill('9'); await p.waitForTimeout(400);
    if (await limit() !== 60) throw Error('A time limit half typed closes the exam for learners who have written longer.');
    await box.fill('90'); await box.press('Enter');
    await until(async () => await limit() === 90, 'the new time limit');
    await p.goto(`${BASE}/dev.html?as=Mia`);
    await p.waitForFunction(() => !!window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')));
    await p.goto(`${BASE}/learn/timed`);
    await p.getByRole('button', { name: 'Start the exam' }).click({ timeout: 30000 });
    // The time shows at once, with no reload.
    await p.locator('.exam-clock').filter({ hasText: /^1:(30:00|29:\d\d) left/ }).waitFor({ timeout: 15000 });
    // Now this device's clock is 100 minutes ahead of the server's: 90 minutes have not gone.
    await p.evaluate((c) => {
      const fs = JSON.parse(localStorage.getItem('mockfs')), ahead = 100 * 60000;
      for (const [k, v] of Object.entries(fs)) if (k.startsWith(`classes/${c}/examRuns/i_timed_`)) v.startMs -= ahead;
      localStorage.setItem('mockfs', JSON.stringify(fs)); sessionStorage.setItem('mockServerSkew', String(-ahead));
    }, classId);
    await p.reload();
    await p.locator('.exam-clock').filter({ hasText: /^1:(30:00|29:\d\d) left/ }).waitFor({ timeout: 30000 });
    await p.waitForTimeout(2000);
    if (await inStore((fs, c) => Object.entries(fs).some(([k, v]) => k.startsWith(`classes/${c}/examRuns/i_timed_`) && v.submittedMs), classId)) throw Error('A device whose clock is fast handed the exam in.');
    return s;
  },
  'Two teachers mark the same work: a comment keeps the other’s mark, and two different marks are asked about': async (b) => {
    const s = await session(b); const p = s.p, { classId, itemId } = s.demo;
    const until = async (look, what) => { for (let n = 0; n < 100; n++) { if (await look()) return; await p.waitForTimeout(100); } throw Error('Not there: ' + what); };
    const path = await p.evaluate(({ classId, itemId }) => {
      const fs = JSON.parse(localStorage.getItem('mockfs')), L = Object.entries(fs).find(([k, v]) => k.startsWith(`classes/${classId}/learners/`) && v.displayName.startsWith('Mia'));
      const uid = (L[1].authUid ??= 'mia-marked'), item = `classes/${classId}/items/two`, root = item + '/tasks/two-w', a = `classes/${classId}/answers/two-w_${uid}`;
      fs[item] = { ...fs[`classes/${classId}/items/${itemId}`], title: 'A letter', hidden: false, locked: false, schedule: null, taskCount: 1 };
      fs[root] = { kind: 'task', title: 'A letter', instructions: 'Write a letter.', order: 90, hidden: false, locked: false, content: { type: 'doc', content: [{ type: 'writing', attrs: { id: 'w', points: 10, rubric: 'none', criteria: [], prompt: '' } }] } };
      fs[a] = { learnerUid: uid, learnerId: L[0].split('/').pop(), itemId: 'two', taskId: 'two-w', responses: { w: 'Dear Anna, thank you for your letter.' }, checked: true, waiting: true, toMark: ['w'], score: 0, total: 0 };
      localStorage.setItem('mockfs', JSON.stringify(fs));
      return a;
    }, { classId, itemId });
    const mark = () => p.evaluate((a) => JSON.parse(localStorage.getItem('mockfs'))[a].marks?.w, path);
    const other = (m) => p.evaluate(async ([a, m]) => { const { doc, getFirestore, updateDoc } = await import('/test/mock/firestore.ts'); await updateDoc(doc(getFirestore(), a), { 'marks.w': m }); }, [path, m]);
    const open = async () => { await p.goto(`${BASE}/class/${classId}?tab=reports`); await p.getByRole('tab', { name: /^To mark/ }).click({ timeout: 30000 }); await p.locator('.rp-marks button', { hasText: 'A letter' }).first().click(); await p.locator('.mark-box').waitFor(); };
    const box = p.getByLabel(/^Mark, out of/), comment = p.getByLabel('A comment for the learner');
    await open();
    await comment.fill('Lovely ending.');
    await other({ score: 9, max: 10, comment: '' });
    await until(async () => (await mark())?.score === 9, 'the other teacher’s mark');
    await p.keyboard.press('Escape');
    await until(async () => (await mark())?.comment === 'Lovely ending.', 'the comment');
    if ((await mark()).score !== 9) throw Error('A comment took the other teacher’s mark away.');
    // Two different marks: nothing is saved over the other until this teacher has chosen.
    await p.evaluate((a) => { const fs = JSON.parse(localStorage.getItem('mockfs')); delete fs[a].marks; fs[a].waiting = true; localStorage.setItem('mockfs', JSON.stringify(fs)); }, path);
    await open();
    await box.fill('5');
    await other({ score: 8, max: 10, comment: 'Good range.' });
    await p.keyboard.press('Escape');
    const asked = p.locator('.ask', { hasText: 'Another teacher marked' });
    await asked.waitFor({ timeout: 15000 });
    const text = await asked.innerText();
    if (!text.includes('Theirs: 8 out of 10, “Good range.”. Yours: 5 out of 10.')) throw Error('Both marks should be shown: ' + text);
    if ((await mark()).score !== 8) throw Error('The other teacher’s mark went before anyone chose.');
    await axe(p, 'Two marks to choose from', A11Y_FOUND);
    await asked.getByRole('button', { name: 'Use mine' }).click();
    await until(async () => (await mark())?.score === 5, 'the mark chosen');
    if ((await mark()).comment !== 'Good range.') throw Error('The comment only the other teacher wrote should stay.');
    return s;
  },
  'Learner signs in and opens the lesson': async (b) => {
    const s = await session(b, { as: 'Mia' });
    await s.p.goto(BASE + '/');
    // A slow machine can show the sign-in before the learner's account is ready: once more.
    if (!(await s.p.locator('text=Present perfect').first().waitFor({ state: 'visible', timeout: 8000 }).then(() => true, () => false))) {
      await s.p.goto(`${BASE}/dev.html?as=Mia`);
      await s.p.waitForTimeout(1500);
      await s.p.goto(BASE + '/');
    }
    await see(s.p, 'text=Present perfect', 'the lesson on the learner home page');
    await axe(s.p, 'Learner home', A11Y_FOUND);
    // Saved mistakes can be practised from here, also with no word in any notebook.
    await s.p.evaluate(({ classId }) => {
      const fs = JSON.parse(localStorage.mockfs), uid = sessionStorage.getItem('mockuid'), C = `classes/${classId}/`;
      for (const k of Object.keys(fs)) if (k.startsWith(C + 'notebook/') || k.startsWith(C + 'myNotes/')) delete fs[k];
      fs[C + 'mistakes/one'] = { learnerUid: uid, itemId: 'i', taskId: 't', qid: 'q', type: 'gap', prompt: 'She ____ home.', answer: 'went', wrong: 'goed', wrongCount: 1, rightDays: [], nextAt: Date.now() - 1000, done: false };
      localStorage.mockfs = JSON.stringify(fs);
    }, s.demo);
    await s.p.goto(BASE + '/');
    const mistakes = s.p.getByRole('button', { name: 'Practise mistakes', exact: true });
    await mistakes.waitFor({ timeout: 15000 });
    await s.p.keyboard.press('Escape');
    await mistakes.click();
    await see(s.p, '.rv-prompt:has-text("She ____ home.")', 'the learner’s mistake to practise');
    return s;
  },
  'An unavailable learner lesson link ends loading and offers recovery': async (b) => {
    const s = await session(b, { as: 'Mia' });
    await s.p.evaluate(async () => {
      const { doc, getFirestore, onSnapshot } = await import('/test/mock/firestore.ts');
      sessionStorage.setItem('mockfs-faults', JSON.stringify([
        { op: 'listen', path: 'tests/cancelled-listener', count: 1, code: 'permission-denied' },
      ]));
      const stop = onSnapshot(doc(getFirestore(), 'tests', 'cancelled-listener'), () => {});
      stop();
      await new Promise((resolve) => setTimeout(resolve, 25));
      const [fault] = JSON.parse(sessionStorage.getItem('mockfs-faults'));
      if (fault.count !== 1) throw Error('An unsubscribed listener consumed the next active listener’s fault');
      sessionStorage.removeItem('mockfs-faults');
    });
    await s.p.goto(`${BASE}/learn/${s.demo.itemId}`);
    await see(s.p, '.task-frame .task-title', 'a shared lesson opens normally');

    await s.p.goto(`${BASE}/learn/no-longer-shared`);
    await see(s.p, '.task-frame h1:has-text("You can’t open this lesson now")', 'a removed lesson explains why it cannot open');
    await see(s.p, '.task-frame:has-text("Ask your teacher.")', 'removed lesson guidance');
    if (await s.p.locator('.frame-loading:has-text("Loading tasks")').count()) throw Error('A missing lesson remained on the loading screen');
    await s.p.getByRole('link', { name: 'Go to my class' }).click();
    await s.p.waitForURL(BASE + '/');
    await see(s.p, 'text=Present perfect', 'the learner can return to class home');

    await s.p.evaluate(({ classId, itemId }) => sessionStorage.setItem('mockfs-faults', JSON.stringify([
      // Keep the read unavailable through any transient StrictMode subscriptions.
      { op: 'listen', path: `classes/${classId}/items/${itemId}`, count: 100, code: 'permission-denied' },
    ])), s.demo);
    await s.p.goto(`${BASE}/learn/${s.demo.itemId}`);
    await see(s.p, '.task-frame h1:has-text("We couldn’t open this lesson")', 'a failed item read offers recovery');
    await see(s.p, '.task-frame:has-text("Check your internet")', 'read failure guidance');
    await s.p.evaluate(() => sessionStorage.removeItem('mockfs-faults'));
    await s.p.getByRole('button', { name: 'Try again' }).click();
    await see(s.p, '.task-frame .task-title', 'retry reopens the lesson');
    return s;
  },
  'Slow teacher profile setup recovers without opening an unfinished account': async b => {
    const s = await session(b);
    await s.p.evaluate(() => {
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      fs['inviteCodes/SLOW-AB23'] = { uses: 0, maxUses: 1, usedBy: {}, by: 'teacher1', at: Date.now(), expires: 0 };
      localStorage.setItem('mockfs', JSON.stringify(fs));
      sessionStorage.removeItem('mockuid'); localStorage.removeItem('mockuid');
      // The app times out after 15 seconds. Leave a clear observation window even
      // when a busy browser renders the retry screen late, before the real load finishes.
      sessionStorage.setItem('mockfs-faults', JSON.stringify([{ op: 'transaction', path: '', count: 1, delay: 25000 }]));
    });
    await s.p.goto(BASE + '/?code=SLOW-AB23');
    await see(s.p, 'h1:has-text("Make your teacher account")', 'the signup form').catch(async e => { throw Error(e.message + ' ' + (await s.p.locator('body').innerText()).slice(0, 1000)); });
    await s.p.getByRole('textbox', { name: 'Your name', exact: true }).fill('Slow Teacher');
    await s.p.getByRole('textbox', { name: 'Email', exact: true }).fill('slow-teacher@example.com');
    await s.p.locator('input[type="password"]').fill('test-password-123');
    await s.p.getByRole('button', { name: 'Create my account', exact: true }).click();
    await see(s.p, 'button:has-text("Try again")', 'slow setup recovery', 25000);
    if (await s.p.locator('.hm').count()) throw Error('A slow setup opened teacher content before its profile existed');
    await s.p.getByRole('button', { name: 'Try again' }).click();
    await see(s.p, '.hm', 'slow setup completed',60000).catch(async e=>{throw Error(e.message+' · '+(await s.p.locator('body').innerText()).slice(0,1200)+' · '+s.errors.slice(0,3).join('; '));});
    const uses = await s.p.evaluate(() => JSON.parse(localStorage.getItem('mockfs'))['inviteCodes/SLOW-AB23'].uses);
    if (uses !== 1) throw Error('Retry spent the invitation more than once');
    return s;
  },
  'Fatal Firestore cache failure offers a temporary connection without deleting saved work': async b => {
    const s = await session(b);
    await s.p.goto(BASE + '/');
    await see(s.p, '.hm', 'teacher home before cache failure');
    const detectsPrecursor = await s.p.evaluate(async () => {
      const { isFatalFirestoreError } = await import('/src/lib/firestoreRecovery.ts');
      return isFatalFirestoreError({ message: "Cannot read properties of null (reading 'Pe')", stack: 'at getTargetData' });
    });
    if (!detectsPrecursor) throw Error('The fatal Firestore getTargetData precursor was missed');
    await s.p.evaluate(() => {
      localStorage.setItem('recovery-work-sentinel', 'saved on device');
      window.dispatchEvent(new ErrorEvent('error', { message: 'FirebaseError: unavailable' }));
    });
    if (await s.p.getByRole('alertdialog').count()) throw Error('A normal connection error triggered cache recovery');
    await s.p.evaluate(async () => {
      const { emitFirebaseLog } = await import('/test/mock/app.ts');
      emitFirebaseLog({ level: 'error', type: '@firebase/auth', message: 'FIRESTORE (11.10.0) INTERNAL ASSERTION FAILED: Unexpected state (ID: b815)' });
      emitFirebaseLog({ level: 'warn', type: '@firebase/firestore', message: 'FIRESTORE (11.10.0) INTERNAL ASSERTION FAILED: Unexpected state (ID: b815)' });
    });
    if (await s.p.getByRole('alertdialog').count()) throw Error('A non-Firestore log triggered cache recovery');
    await s.p.evaluate(async () => {
      const { emitFirebaseLog } = await import('/test/mock/app.ts');
      // The SDK has caught the throw: only its logged assertion reaches the app.
      emitFirebaseLog({ level: 'error', type: '@firebase/firestore', message: 'Firestore (11.10.0): FIRESTORE (11.10.0) INTERNAL ASSERTION FAILED: Unexpected state (ID: b815)' });
    });
    const recovery = s.p.getByRole('alertdialog', { name: 'We couldn’t open your work' });
    await recovery.waitFor();
    await see(s.p, '#firestore-recovery-description:has-text("Nothing is lost")', 'clear device-work message');
    await axe(s.p, 'Firestore cache recovery', A11Y_FOUND);
    if (process.env.ELT_RECOVERY_SCREENSHOT) await s.p.screenshot({ path: process.env.ELT_RECOVERY_SCREENSHOT });
    await s.p.setViewportSize({ width: 390, height: 760 });
    await s.p.evaluate(() => { localStorage.setItem('ll.theme', 'dark'); document.documentElement.dataset.theme = 'dark'; });
    const fitsPhone = await recovery.evaluate(el => { const r = el.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 8 && r.bottom <= innerHeight; }); // A sheet from the bottom, as every window is on a phone.
    if (!fitsPhone) throw Error('Cache recovery dialog does not fit a phone');
    await axe(s.p, 'Firestore cache recovery on a dark phone', A11Y_FOUND);
    if (process.env.ELT_RECOVERY_PHONE_SCREENSHOT) await s.p.screenshot({ path: process.env.ELT_RECOVERY_PHONE_SCREENSHOT });
    await recovery.getByRole('button', { name: 'Continue online' }).click();
    await see(s.p, '.hm', 'teacher home after temporary restart');
    await see(s.p, '.firestore-temporary:has-text("You’re working online only")', 'temporary connection reminder');
    await axe(s.p, 'Firestore temporary connection', A11Y_FOUND);
    const preserved = await s.p.evaluate(() => ({ key: sessionStorage.getItem('ll.firestore-memory-recovery'), work: localStorage.getItem('recovery-work-sentinel') }));
    if (preserved.key !== '1' || preserved.work !== 'saved on device') throw Error('Recovery did not preserve the device cache marker');
    await s.p.getByRole('button', { name: 'Go back to normal' }).click();
    await see(s.p, '.hm', 'teacher home after returning to normal cache');
    if (await s.p.locator('.firestore-temporary').count()) throw Error('Temporary connection reminder remained after returning to normal');
    const restored = await s.p.evaluate(() => ({ key: sessionStorage.getItem('ll.firestore-memory-recovery'), work: localStorage.getItem('recovery-work-sentinel') }));
    if (restored.key || restored.work !== 'saved on device') throw Error('Returning to normal cache removed device-only work');
    return s;
  },
  'A stalled profile read offers temporary recovery without discarding saved work': async b => {
    const s = await session(b);
    await s.p.goto(BASE + '/');
    await see(s.p, '.hm', 'teacher account before a stalled profile read');
    await s.p.evaluate(() => {
      localStorage.setItem('recovery-work-sentinel', 'saved on device');
      sessionStorage.setItem('mockfs-faults', JSON.stringify([{ op: 'get', path: 'users/teacher1', count: 1, delay: 30000 }]));
    });
    await s.p.reload();
    await see(s.p, 'button:has-text("Continue online")', 'profile timeout offers temporary recovery', 25000);
    await axe(s.p, 'Profile timeout recovery', A11Y_FOUND);
    await s.p.setViewportSize({ width: 390, height: 760 });
    const phone = await s.p.locator('.signin .card').evaluate(el => {
      const r = el.getBoundingClientRect();
      const action = [...el.querySelectorAll('button')].find(button => button.textContent?.includes('Continue online'));
      const a = action?.getBoundingClientRect();
      return { fitsWidth: r.left >= 8 && r.right <= innerWidth - 8 && document.documentElement.scrollWidth <= innerWidth,
        recoveryVisible: !!a && a.left >= 8 && a.right <= innerWidth - 8 && a.width > 0 };
    });
    if (!phone.fitsWidth || !phone.recoveryVisible) throw Error('Profile recovery does not fit a phone');
    await axe(s.p, 'Profile timeout recovery on a phone', A11Y_FOUND);
    if (process.env.ELT_PROFILE_RECOVERY_SCREENSHOT) await s.p.screenshot({ path: process.env.ELT_PROFILE_RECOVERY_SCREENSHOT });
    await s.p.getByRole('button', { name: 'Continue online' }).click();
    await see(s.p, '.hm', 'real teacher account after temporary restart');
    await see(s.p, '.firestore-temporary:has-text("You’re working online only")', 'temporary connection is identified');
    const state = await s.p.evaluate(() => ({ key: sessionStorage.getItem('ll.firestore-memory-recovery'), work: localStorage.getItem('recovery-work-sentinel') }));
    if (state.key !== '1' || state.work !== 'saved on device') throw Error('Profile recovery discarded saved device work');
    return s;
  },
  'Get started guides teachers and retired welcome redirects home': async (b) => {
    const s = await session(b);
    await s.p.goto(BASE + '/welcome');
    await see(s.p, '.hm', 'welcome route redirects to Home');
    // An old bookmark to the Guide, which is gone, lands on Home too, and its app is in no list.
    await s.p.goto(BASE + '/guide#gu-live');
    await see(s.p, '.hm', 'an old Guide bookmark opens Home');
    if (new URL(s.p.url()).pathname !== '/') throw Error('An old Guide bookmark stayed at ' + s.p.url());
    await s.p.getByRole('button', { name: 'All apps', exact: true }).click();
    await see(s.p, '.menu-apps-list a[role=menuitem]:has-text("People")', 'the apps in the grid');
    if (await s.p.locator('.menu-apps-list a', { hasText: 'Guide' }).count()) throw Error('The Guide is still in the apps');
    await s.p.keyboard.press('Escape');
    await see(s.p, '.gs-line', 'Get started appears on Home');
    await s.p.getByRole('button', { name: 'All steps', exact: true }).click();
    await s.p.getByRole('button', { name: /Write a Collab document/ }).click();
    await s.p.waitForURL('**/collab');
    await see(s.p, 'aside[aria-label="Guide: Write a Collab document"]', 'Collab step guide');
    await s.p.getByRole('button', { name: 'Make the guide smaller' }).click();
    await see(s.p, 'aside.gs-guide.small', 'guide can be made smaller');
    await s.p.getByRole('button', { name: 'Close the guide' }).click();
    await s.p.goto(BASE);
    await s.p.getByRole('button', { name: 'Hide Get started', exact: true }).click();
    await s.p.getByRole('button', { name: 'Hide the list' }).click();
    await s.p.locator('.gs-line').waitFor({ state: 'hidden' });
    await s.p.reload();
    await see(s.p, '.hm-desk h2', 'Home after a reload');
    if (await s.p.locator('.gs, .gs-line').count()) throw Error('Hidden Get started list returned after reload');
    await axe(s.p, 'Get started teacher home', A11Y_FOUND);
    return s;
  },
  'The addresses of the retired Teacher’s Companion open Home, and nothing links to it': async b => {
    const s = await session(b);
    for (const old of ['/coach', '/coach?s=journal', '/development', '/development?section=research', '/observations']) {
      await s.p.goto(BASE + old);
      await s.p.waitForURL((u) => u.pathname === '/' && !u.search).catch(() => { throw Error(`${old} should open Home, not ${s.p.url()}`); });
      await s.p.locator('.wn-toast-wrap').getByText(/ part of ELT Suite any more\.$/).waitFor();
      await s.p.locator('.suite-topbar .avatar').waitFor();
    }
    if (await s.p.getByText(/Companion/).count()) throw Error('Home still mentions Teacher’s Companion');
    await s.p.getByRole('button',{name:'All apps',exact:true}).click();
    await s.p.getByRole('group',{name:'Apps',exact:true}).getByRole('menuitem',{name:'Resource Hub',exact:true}).waitFor();
    for (const gone of [/Companion/, 'Development Studio', 'Reading Journal']) if (await s.p.getByRole('menuitem',{name:gone,exact:true}).count()) throw Error(`${gone} is in the apps`);
    await s.p.keyboard.press('Escape');
    await s.p.goto(BASE + '/settings');
    await see(s.p, '.set-card', 'Settings');
    if (await s.p.getByText(/Companion/).count()) throw Error('Settings still mentions Teacher’s Companion');
    // A saved link to the chat opens People at its home, with no empty window left behind.
    await s.p.goto(BASE + '/messages?c=teaching-coach');
    await see(s.p, '.pp-home', 'People with no chat open');
    await s.p.locator('.suite-topbar .sp-pill').click();
    await s.p.getByRole('dialog').getByRole('combobox').or(s.p.getByRole('dialog').getByRole('searchbox')).first().fill('Companion');
    await s.p.waitForTimeout(800);
    if (await s.p.getByRole('dialog').getByRole('option', { name: /Companion/ }).count()) throw Error('Search still finds Teacher’s Companion');
    return s;
  },
  'Observation entry points hidden while existing lessons remain usable': async (b) => {
    const s = await session(b);
    await s.p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);
    await openPlanning(s.p);
    if (await s.p.getByRole('link',{name:'Observe this lesson'}).count()) throw Error('Lesson observation is still available');
    await aiJob(s.p,'Edit with AI').waitFor();await s.p.keyboard.press('Escape');
    await s.p.goto(BASE+'/observations');
    await s.p.waitForURL(u=>u.pathname==='/');
    if (await s.p.getByRole('link',{name:'Observations',exact:true}).count()) throw Error('Observation navigation is still visible');
    return s;
  },
  'Lesson editor: every six-dot grip drags (element bar, line handle, task list, Paper view, activity rows)': async b => {
    const s = await session(b);
    const p = s.p;
    // A real mouse drag in small steps, so the browser starts its own drag where a grip uses one.
    const drag = async (grip, to) => {
      const g = await grip.boundingBox();
      await p.mouse.move(g.x + g.width / 2, g.y + g.height / 2);
      await p.mouse.down();
      for (let i = 1; i <= 12; i++) { await p.mouse.move(g.x + g.width / 2 + (to.x - g.x - g.width / 2) * i / 12, g.y + g.height / 2 + (to.y - g.y - g.height / 2) * i / 12); await p.waitForTimeout(30); }
      await p.mouse.up();
      await p.waitForTimeout(500);
    };
    await p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);
    const pm = p.locator('.frame-body .ProseMirror').first();
    await pm.waitFor();
    // The task list: drag a task below the next one.
    const names = () => p.locator('.task-row .task-pick').allInnerTexts().then((l) => l.map((t) => t.replace(/^\d+\s*/, '')));
    const before = await names();
    const from = p.locator('.task-row', { has: p.locator('.task-pick', { hasText: 'Notice the rule' }) });
    const past = await p.locator('.task-row', { has: p.locator('.task-pick', { hasText: 'Practice' }) }).boundingBox();
    await from.hover();
    await drag(from.locator('.drag-handle'), { x: past.x + 40, y: past.y + past.height - 3 });
    const after = await names();
    if (after.indexOf('Notice the rule') <= after.indexOf('Practice')) throw Error(`Dragging a task in the list did not move it: ${before.join(', ')} → ${after.join(', ')}`);
    // The element bar's grip: drag matching above the first line.
    // On its name: the row's buttons are over its middle while it is pointed at.
    await p.locator('.task-pick', { hasText: 'Practice' }).click({ position: { x: 40, y: 12 } });
    await pm.locator('.node-match').waitFor();
    const order = () => pm.evaluate((e) => [...e.children].map((c) => (c.classList.contains('node-match') ? 'match' : c.tagName === 'P' && c.textContent.includes('Which sentence') ? 'choice' : 'other')).filter((k) => k !== 'other').join(','));
    if (await order() !== 'choice,match') throw Error('The practice task should start with its choice, then matching: ' + await order());
    await pm.locator('.node-match').first().click({ position: { x: 60, y: 12 } });
    const grip = p.locator('.el-rail .el-grip');
    await grip.waitFor();
    const top = await pm.locator('> *').first().boundingBox();
    await drag(grip, { x: top.x + 40, y: top.y + 2 });
    if (await order() !== 'match,choice') throw Error('Dragging matching by its six dots in the margin did not move it: ' + await order());
    // A click on the same grip still opens its menu.
    await pm.locator('.node-match').first().click({ position: { x: 60, y: 12 } });
    await grip.click();
    await p.locator('.block-menu').getByRole('menuitem', { name: /^Delete/ }).first().waitFor();
    await p.keyboard.press('Escape');
    // A second Escape finishes with the matching: its edit window closes and the lines are clear again.
    await p.keyboard.press('Escape');
    await p.locator('.el-win').waitFor({ state: 'detached' });
    // The handle beside a line: drag the choice's line back above matching.
    const line = pm.locator('> p', { hasText: 'Which sentence' });
    const lb = await line.boundingBox();
    await p.mouse.move(lb.x + 120, lb.y + 8);
    const handle = p.locator('.block-handle:not(.is-away)');
    await handle.waitFor();
    const first = await pm.locator('> *').first().boundingBox();
    await drag(handle, { x: first.x + 40, y: first.y + 2 });
    if (await order() !== 'choice,match') throw Error('Dragging a line by the handle beside it did not move it: ' + await order());
    // The Paper view: a task's grip moves it down the sheet.
    await p.evaluate(() => window.dispatchEvent(new CustomEvent('elt:lesson-view', { detail: 'paper' })));
    const sheet = () => p.locator('.sh-block').evaluateAll((l) => l.map((e) => e.dataset.b));
    await p.locator('.sh-block .sh-grip').first().waitFor();
    const was = await sheet();
    const moving = p.locator('.sh-block').nth(1);
    await moving.hover();
    const below = await p.locator('.sh-block').nth(3).boundingBox();
    const mb = await moving.locator('.sh-grip').boundingBox();
    await drag(moving.locator('.sh-grip'), { x: mb.x + mb.width / 2, y: below.y + below.height - 5 });
    const now = await sheet();
    if (now.indexOf(was[1]) <= now.indexOf(was[2])) throw Error('Dragging a task by its grip in the Paper view did not move it.');
    await p.evaluate(() => window.dispatchEvent(new CustomEvent('elt:lesson-view', { detail: 'screen' })));
    // An activity's table: drag a row by its grip.
    await p.locator('.task-pick', { hasText: 'Your experiences' }).click();
    await p.locator('.task-editor .ProseMirror').first().focus();
    await p.locator('.lesson-tools-row .tb-add').first().click();
    const add = p.getByRole('dialog', { name: 'Add to task' });
    await add.getByRole('searchbox', { name: 'Search what you can add' }).fill('find someone who');
    await add.getByRole('option', { name: 'Add find someone who', exact: true }).click();
    // The activity is its own look now; its table is “See all … as a list” in the edit window beside it.
    const look = p.locator('.ca-editor-node').last();
    await look.locator('.ca-typing-look').waitFor();
    if (!(await p.locator('.el-win .ca-panel-list').isVisible().catch(() => false))) await look.locator('.ca-typing').click({ position: { x: 4, y: 4 } });
    // The list opens in its own window, from the tab.
    await p.locator('.el-win .ca-panel-list .el-more-toggle').click();
    const ca = p.locator('.ca-list-win');
    await ca.locator('.ig').waitFor();
    // Its rows start as examples: write over them.
    for (let i = 0; i < 3; i++) { await ca.locator(`.ig [data-cell="${i}:0"]`).click(); await p.keyboard.press('Control+a'); await p.keyboard.type('Row ' + (i + 1)); }
    const rows = ca.locator('.ig-row:not(.ig-head):not(.ig-ghost)');
    const cells = () => rows.evaluateAll((l) => l.slice(0, 3).map((r) => r.querySelector('[data-cell]')?.textContent || r.querySelector('[data-cell]')?.value));
    const third = await rows.nth(2).boundingBox();
    await drag(rows.nth(0).locator('.ig-n'), { x: third.x + 20, y: third.y + third.height - 4 });
    const moved = await cells();
    if (moved.join(',') !== 'Row 2,Row 3,Row 1') throw Error('Dragging a row by its grip in the activity table did not move it: ' + moved.join(', '));
    return s;
  },
  'Matching: Tab goes from word to word and on to a new pair, and a removed pair can be put back': async (b) => {
    const s = await session(b);
    const { p } = s;
    await p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);
    await p.locator('.frame-body .ProseMirror').first().waitFor();
    const pairs = () => p.evaluate(() => {
      const e = [...document.querySelectorAll('.frame-body .ProseMirror')].map((x) => x.editor).find((x) => x?.schema.nodes.match);
      let out = []; e.state.doc.descendants((n) => { if (n.type.name === 'match') out = n.attrs.pairs.map((x) => x.left + '=' + x.right); }); return out.join(' ');
    });
    await p.evaluate(() => {
      const e = [...document.querySelectorAll('.frame-body .ProseMirror')].map((x) => x.editor).find((x) => x?.schema.nodes.match);
      e.commands.setContent({ type: 'doc', content: [{ type: 'paragraph' }, { type: 'match', attrs: { id: 'tabs', pairs: [{ left: '', right: '' }, { left: '', right: '' }], extras: [] } }, { type: 'paragraph' }] });
    });
    const node = p.locator('.frame-body .node-match, .frame-body .match-node').last();
    if (!await p.locator('.frame-body .match-in [contenteditable=true]').first().isVisible()) await node.click();
    await p.locator('.frame-body .match-in [contenteditable=true]').first().focus();
    for (const [i, w] of ['cat', 'kitten', 'dog', 'puppy', 'cow', 'calf', 'sheep', 'lamb'].entries()) {
      if (i) {
        await p.keyboard.press('Tab');
        await p.waitForFunction((n) => { const l = [...document.querySelectorAll('.frame-body .match-in [contenteditable=true]')]; return l.indexOf(document.activeElement) === n; }, i, { timeout: 4000 })
          .catch(async () => { throw Error(`Tab ${i} should go to the next word, it is on “${await p.evaluate(() => document.activeElement.getAttribute('aria-label') || document.activeElement.textContent)}”.`); });
      }
      await p.keyboard.type(w);
    }
    if (await pairs() !== 'cat=kitten dog=puppy cow=calf sheep=lamb') throw Error('Typing pairs with Tab lost words: ' + await pairs());
    // The row's × is reached with the right arrow, and comes back to the words with the left one.
    await p.keyboard.press('ArrowRight');
    if (!await p.evaluate(() => document.activeElement.matches('[data-row-remove]'))) throw Error('The right arrow after the last word should go to Remove pair.');
    await p.keyboard.press('Enter');
    await see(p, '.undo-toast:has-text("Pair removed.")', 'the message that a pair is gone');
    if (await pairs() !== 'cat=kitten dog=puppy cow=calf') throw Error('Remove pair should take away that pair only: ' + await pairs());
    await p.locator('.undo-toast-btn').click();
    await p.waitForTimeout(300);
    if (await pairs() !== 'cat=kitten dog=puppy cow=calf sheep=lamb') throw Error('Undo should put the pair back: ' + await pairs());
    return s;
  },
  'Select a word, then add a gap: the word becomes the answer, from Questions, Add, “/” and right-click': async (b) => {
    const s = await session(b);
    const { p } = s;
    await p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);
    await p.locator('.frame-body .ProseMirror').first().waitFor();
    // The task again, with “goes” selected.
    const start = () => p.evaluate(() => {
      const e = [...document.querySelectorAll('.frame-body .ProseMirror')].map((x) => x.editor).find((x) => x?.schema.nodes.gap);
      e.commands.setContent({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'She goes home early.' }] }, { type: 'paragraph' }] });
      e.chain().focus().setTextSelection({ from: 5, to: 9 }).run();
    });
    const now = () => p.evaluate(() => {
      const e = [...document.querySelectorAll('.frame-body .ProseMirror')].map((x) => x.editor).find((x) => x?.schema.nodes.gap);
      const say = (n) => n.isText ? n.text : n.type.name === 'paragraph' ? n.content.content.map(say).join('') + '|' : `[${n.type.name} ${n.attrs.answers ?? n.attrs.options ?? ''}]`;
      return e.state.doc.content.content.map(say).join('').replace(/\|+$/, '');
    });
    const pick = async (words) => {
      const d = p.getByRole('dialog', { name: /^Add/ }).last();
      await d.getByRole('searchbox').fill(words);
      await d.getByRole('option').first().waitFor();
      await p.keyboard.press('Enter');
    };
    const ways = {
      'Questions in the Add window': async () => { await p.locator('.lesson-tools-row .tb-add').first().click(); const d = p.getByRole('dialog', { name: /^Add/ }).last(); await d.getByRole('tab', { name: 'Questions', exact: true }).click(); await d.getByRole('button', { name: /^Add gap/i }).or(d.locator('.gallery-card')).first().click(); await p.waitForTimeout(400); if (await d.isVisible()) await pick('gap'); },
      'the Add button': async () => { await p.locator('.lesson-tools-row .tb-add').first().click(); await pick('gap'); },
      'the “/” menu': async () => { await p.keyboard.type('/gap', { delay: 30 }); await see(p, '.slash-float', 'the “/” menu'); await p.waitForTimeout(400); await p.keyboard.press('Enter'); },
    };
    for (const [way, add] of Object.entries(ways)) {
      await start();
      await add();
      await p.waitForTimeout(500);
      if (await now() !== 'She [gap goes] home early.') throw Error(`A gap from ${way} should take the selected word as its answer: ${await now()}`);
    }
    // A question that can't be made from a word goes after it: the words stay.
    await start();
    await p.locator('.lesson-tools-row .tb-add').first().click();
    await pick('matching');
    await p.waitForTimeout(500);
    if (!(await now()).startsWith('She goes home early.|[match')) throw Error('Adding matching should leave the selected words alone: ' + await now());
    // “/” and then Escape gives the words back, still selected.
    await start();
    await p.keyboard.type('/ga', { delay: 30 });
    await see(p, '.slash-float', 'the “/” menu');
    await p.keyboard.press('Escape');
    await p.waitForTimeout(300);
    if (await now() !== 'She goes home early.' || await p.evaluate(() => getSelection().toString()) !== 'goes') throw Error('Escape from “/” should leave the words as they were: ' + await now());
    return s;
  },
  'As a learner stays open from task to task until the teacher leaves it': async (b) => {
    const s = await session(b);
    const { p } = s;
    await p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);
    await p.locator('.frame-body .ProseMirror').first().waitFor();
    const eye = p.locator('.suite-topbar, .topbar').first().getByRole('button', { name: 'As a learner', exact: true });
    const editing = () => p.locator('.frame-body .ProseMirror[contenteditable=true]').count();
    await eye.click();
    await p.locator('.frame-body .task-body').first().waitFor();
    for (const task of ['Practice', 'Your experiences', 'Notice the rule']) {
      await p.locator('.task-pick', { hasText: task }).click();
      await p.waitForFunction((t) => document.querySelector('main.task-frame')?.textContent.includes(t), task);
      await p.waitForTimeout(400);
      if (await editing()) throw Error(`“${task}” opened for editing: As a learner should stay open.`);
      if (await eye.getAttribute('aria-pressed') !== 'true') throw Error('The As a learner button should stay on.');
    }
    await p.keyboard.press('Escape');
    await p.locator('.frame-body .ProseMirror[contenteditable=true]').first().waitFor({ timeout: 6000 }).catch(() => { throw Error('Escape should leave As a learner.'); });
    await eye.click();
    await p.waitForFunction(() => !document.querySelector('.frame-body .ProseMirror[contenteditable=true]'));
    await eye.click();
    await p.locator('.frame-body .ProseMirror[contenteditable=true]').first().waitFor({ timeout: 6000 }).catch(() => { throw Error('The same button should leave As a learner.'); });
    return s;
  },
  'Teach live starts teaching in one press, and the arrow beside it has the choices': async (b) => {
    const s = await session(b);
    const { p } = s;
    await p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);
    await p.locator('.frame-body .ProseMirror').first().waitFor();
    await p.getByRole('button', { name: 'Other ways to use this lesson' }).click();
    await see(p, '.mode-list [role=menuitemradio]:has-text("As a learner")', 'the choices beside Teach live');
    await p.keyboard.press('Escape');
    await p.getByRole('button', { name: 'Teach live', exact: true }).click();
    const bar = p.locator('.suite-topbar'), end = bar.getByRole('button', { name: 'End the lesson' });
    await end.waitFor({ timeout: 10000 }).catch(() => { throw Error('Pressing Teach live should start teaching, with nothing else to choose.'); });
    if (await p.locator('.mode-list').count()) throw Error('Pressing Teach live should not open the menu.');
    // Back to editing while the class stays live, and one press returns to teaching.
    const pane = p.locator('.live-panel');
    await pane.getByRole('tab', { name: 'Tools', exact: true }).click();
    await pane.getByRole('button', { name: /^Edit the lesson/ }).click();
    await p.getByRole('button', { name: 'Back to teaching live' }).click();
    await pane.waitFor();
    if (await p.getByRole('switch', { name: /End|Live/ }).count()) throw Error('Ending the lesson has its own button, not a switch.');
    await end.click();
    await end.waitFor({ state: 'detached', timeout: 10000 });
    await p.getByRole('button', { name: 'Teach live', exact: true }).waitFor();
    return s;
  },
  'Paper view is in every lesson’s View menu, with its keys, and changes only what you see': async (b) => {
    const s = await session(b);
    const { p } = s;
    const { classId, itemId } = s.demo;
    await p.goto(`${BASE}/class/${classId}/lesson/${itemId}`);
    await p.locator('.frame-body .ProseMirror').first().waitFor();
    const mode = () => p.evaluate(([c, i]) => { const x = JSON.parse(localStorage.getItem('mockfs'))[`classes/${c}/items/${i}`]; return JSON.stringify([x.mode, x.lessonMode]); }, [classId, itemId]);
    const was = await mode();
    if (await lessonTypeNow(p) !== 'Online lesson') throw Error('The lesson should start as an online lesson.');
    await menuPick(p, 'View', 'Paper view');
    await p.locator('.sh-sheet').first().waitFor();
    if (await lessonTypeNow(p) !== 'Online lesson') throw Error('Looking at the paper changed the lesson type.');
    if (await mode() !== was) throw Error('Looking at a lesson on paper changed the lesson: ' + await mode());
    await p.keyboard.press('Control+Alt+KeyP');
    await p.waitForFunction(() => !document.querySelector('.sh-sheet'), null, { timeout: 6000 });
    await p.keyboard.press('Control+Alt+KeyP');
    await p.locator('.sh-sheet').first().waitFor();
    // From As a learner, too.
    await p.keyboard.press('Control+Alt+KeyP');
    await p.keyboard.press('Control+Shift+KeyP');
    await p.locator('.frame-body .task-body').first().waitFor();
    await menuPick(p, 'View', 'Paper view');
    await p.locator('.sh-sheet').first().waitFor();
    return s;
  },
  'Printed worksheets: a board starts in the lesson and can have a page of its own, a survey stays in its task, and the lesson says which worksheet to take': async (b) => {
    const s = await session(b);
    const { p } = s;
    const made = (paper, boardStyle, place) => p.evaluate(async ({ paper, boardStyle, place }) => {
      const { communicativeFixture } = await import('/test/communicative-fixtures.ts');
      const { flattenTask } = await import('/src/lib/worksheet.ts');
      const { worksheetHtml } = await import('/src/lib/worksheetHtml.ts');
      const line = (text) => ({ type: 'paragraph', content: [{ type: 'text', text }] });
      const task = (title, content, place) => ({ kind: 'task', task: flattenTask({ id: title, title, instructions: `${title}.`, print: { place }, content: { type: 'doc', content } }) });
      const board = communicativeFixture('board'), first = board.content;
      board.attrs.settings = { ...board.attrs.settings, boardStyle };
      board.content = Array.from({ length: 24 }, (_, i) => { const it = structuredClone(first[i % first.length]); it.attrs.activityItemId = 'sq' + i; it.attrs.special = i === 0 ? 'start' : i === 23 ? 'finish' : null; it.attrs.title = i % 2 ? 'Talk about your best friend' : 'Describe a place you visited last year'; return it; });
      const items = [task('Warm up', [line('She goes home early.')]), task('Tell the story', [communicativeFixture('strips')]), task('Ask your class', [communicativeFixture('survey')]), task('Play the game', [board], place), task('Write', [line('It was cold.')])];
      return worksheetHtml('Board', items, { header: true, key: true, paper, density: 'dense', columns: 2, accent: '#5b8881', className: 'B1', level: 'B1', origin: location.origin });
    }, { paper, boardStyle, place });
    // Until the teacher moves it, the board is in its task, on an upright page, whole.
    for (const boardStyle of ['snake', 'ring', 'ladders']) {
      const out = await b.newPage({ viewport: { width: 1300, height: 1200 } });
      await out.setContent(await made('A4', boardStyle), { waitUntil: 'domcontentloaded' });
      await out.waitForFunction(() => window.__laidOut, null, { timeout: 40000 });
      const at = await out.evaluate(() => { const board = document.querySelector('.page .pa-board'), page = board.closest('.page'), r = board.getBoundingClientRect(), pr = page.getBoundingClientRect(), foot = page.querySelector('.foot').getBoundingClientRect(); return { lesson: !page.matches('.ws-sheet'), upright: pr.height > pr.width, inside: r.left >= pr.left && r.right <= pr.right && r.bottom <= foot.top + 1, half: r.height / pr.height, sheets: document.querySelectorAll('.page.ws-sheet').length }; });
      if (!at.lesson || !at.upright || !at.inside || at.half > 0.62 || at.sheets !== 1) throw Error(`A ${boardStyle} board does not start in the lesson, whole and compact: ` + JSON.stringify(at));
      await out.close();
    }
    for (const [paper, boardStyle] of [['A4', 'snake'], ['A4', 'track'], ['A5', 'spiral'], ['Letter', 'ladders'], ['A4', 'circles'], ['A4', 'ring'], ['A4', 'border']]) {
      const out = await b.newPage({ viewport: { width: 1300, height: 1200 } }); // its own page: a used one still says it is laid out
      await out.setContent(await made(paper, boardStyle, 'sheet'), { waitUntil: 'domcontentloaded' });
      await out.waitForFunction(() => window.__laidOut, null, { timeout: 40000 });
      const saw = await out.evaluate(() => {
        const pages = [...document.querySelectorAll('.page')], lesson = pages.filter((x) => !x.matches('.ws-sheet, .key-page')), sheets = pages.filter((x) => x.matches('.ws-sheet'));
        const board = document.querySelector('.page .pa-board, .page .pa-free'), page = board.closest('.page'), r = board.getBoundingClientRect(), pr = page.getBoundingClientRect(), foot = page.querySelector('.foot').getBoundingClientRect(), band = page.querySelector('.band').getBoundingClientRect();
        const survey = document.querySelector('.page .pa-ask').getBoundingClientRect(), on = document.querySelector('.page .pa-ask').closest('.page');
        return {
          land: pr.width > pr.height && getComputedStyle(page).page === 'land', inside: r.left >= pr.left && r.right <= pr.right && r.top >= band.bottom && r.bottom <= foot.top + 1, upright: r.width > r.height,
          heads: lesson.flatMap((x) => [...x.querySelectorAll('.ex-n')].map((e) => e.textContent)), shown: lesson.map((x) => x.querySelector('.pn').textContent.replace(/\s/g, '')),
          refs: lesson.flatMap((x) => [...x.querySelectorAll('.ws-ref')].map((e) => e.textContent)), sheets: sheets.map((x) => x.querySelector('.ws-band .band-title')?.innerText.replace(/\s+/g, ' ').trim()),
          boardInLesson: lesson.some((x) => x.querySelector('.pa-board, .pa-free, .cut-card')), surveyInLesson: lesson.includes(on), surveyWide: survey.width / on.getBoundingClientRect().width,
          sameBand: new Set(pages.filter((x) => x.querySelector('.band')).map((x) => Math.round(x.querySelector('.band').getBoundingClientRect().height))).size, spill: [...document.querySelectorAll('.page .col')].some((c) => c.scrollHeight > c.clientHeight + 2),
        };
      });
      const at = `${boardStyle} on ${paper}: ${JSON.stringify(saw)}`;
      // Snakes and ladders stand upright; the other boards have a landscape page.
      if (saw.land !== (boardStyle !== 'ladders')) throw Error('The board’s page is turned the wrong way, ' + at);
      if (!saw.inside || saw.upright !== (boardStyle !== 'ladders') || saw.spill) throw Error('Something is cut or turned, ' + at);
      if (saw.heads.join() !== '1,2,3,4,5') throw Error('The task numbers have a gap, ' + at);
      if (saw.refs.join('|') !== 'Worksheet 1One set for your group|Worksheet 2One for your group') throw Error('The tasks do not say which worksheet to take, ' + at);
      if (saw.sheets.length !== 2 || !/^Worksheet 1 Task 2 · One set for each group.* Tell the story$/.test(saw.sheets[0]) || !/^Worksheet 2 Task 4 · One for each group Play the game$/.test(saw.sheets[1])) throw Error('The worksheets do not follow the lesson with their number and title in the header band, ' + at);
      if (saw.boardInLesson || !saw.surveyInLesson || saw.surveyWide < 0.8) throw Error('Only what is cut out or shared has a sheet of its own; a survey stays in its task, across the page, ' + at);
      if (saw.sameBand !== 1) throw Error('A worksheet has another header band, ' + at);
      if (!saw.shown.length || saw.shown.some((x, i) => x !== `${i + 1}/${saw.shown.length}`)) throw Error('The pages are counted wrongly, ' + at);
      await out.close();
    }
    return s;
  },
  'Paper view after a long task that goes on over the page: a page break is kept, and a board stands under the end of the task, as in the print': async (b) => {
    const s = await session(b);
    const { p } = s, { classId } = s.demo;
    await p.setViewportSize({ width: 1440, height: 900 });
    for (const [density, lines] of [['cozy', 60], ['dense', 108]]) {
      const itemId = 'longtask' + density;
      const print = await p.evaluate(async ({ classId, itemId, density, lines }) => {
        const { doc, setDoc } = await import('/test/mock/firestore.ts');
        const { communicativeFixture } = await import('/test/communicative-fixtures.ts');
        const { flattenTask } = await import('/src/lib/worksheet.ts');
        const { worksheetHtml } = await import('/src/lib/worksheetHtml.ts');
        const line = (text) => ({ type: 'paragraph', content: [{ type: 'text', text }] });
        const board = communicativeFixture('board'), first = board.content;
        board.attrs.settings = { ...board.attrs.settings, boardStyle: 'snake' };
        board.content = Array.from({ length: 12 }, (_, i) => { const it = structuredClone(first[i % first.length]); it.attrs.activityItemId = 'lb' + i; it.attrs.special = i === 0 ? 'start' : i === 11 ? 'finish' : null; it.attrs.title = 'Talk about a friend'; return it; });
        const tasks = [
          { id: 'long', title: 'Long', instructions: 'Read the long text.', content: [...Array.from({ length: lines }, (_, i) => line(`Line ${i + 1}. She went home.`)), line('The very last line.')] },
          density === 'cozy' ? { id: 'next', title: 'Next', instructions: 'Write about it.', print: { breakBefore: 'page' }, content: [line('It was cold.')] } : { id: 'next', title: 'Next', instructions: 'Play the game.', content: [board] },
        ];
        await setDoc(doc({}, 'classes', classId, 'items', itemId), { type: 'lesson', title: 'Long and short', order: 501, hidden: false, locked: false, mode: 'f2f', density, createdAt: Date.now() });
        for (const [n, t] of tasks.entries()) await setDoc(doc({}, 'classes', classId, 'items', itemId, 'tasks', t.id), { order: n + 1, title: t.title, instructions: t.instructions, kind: 'task', hidden: false, locked: false, content: { type: 'doc', content: t.content }, ...(t.print ? { print: t.print } : {}) });
        return worksheetHtml('Long and short', tasks.map((t) => ({ kind: 'task', task: flattenTask({ ...t, content: { type: 'doc', content: t.content } }) })), { header: true, key: false, paper: 'A4', density, columns: density === 'dense' ? 2 : 1, accent: '#5b8881', className: 'Demo class', level: 'B1', origin: location.origin });
      }, { classId, itemId, density, lines });
      const out = await b.newPage({ viewport: { width: 1300, height: 1200 } });
      await out.setContent(print, { waitUntil: 'domcontentloaded' });
      await out.waitForFunction(() => window.__laidOut, null, { timeout: 40000 });
      const paper = await out.evaluate(() => { const on = (words) => [...document.querySelectorAll('.page')].findIndex((x) => x.textContent.includes(words)) + 1; return { end: on('The very last line.'), next: on(document.body.textContent.includes('Play the game.') ? 'Play the game.' : 'Write about it.') }; });
      await out.close();
      if (paper.end < 2) throw Error(`The long ${density} task should go on over the page: ` + JSON.stringify(paper));
      await p.goto(`${BASE}/class/${classId}/lesson/${itemId}`);
      await p.locator('.task-row').first().waitFor();
      await p.evaluate(() => (localStorage.setItem('ll.sheetView', '1'), window.dispatchEvent(new CustomEvent('elt:lesson-view', { detail: 'paper' }))));
      const measure = () => p.evaluate(() => {
        // The end of the long task is drawn by its own block, or by a copy of it in a later column.
        const task = document.querySelector('.sh-block[data-b="long"]'), next = document.querySelector('.sh-block[data-b="next"]');
        const sheets = [...document.querySelectorAll('.sh-sheet')].map((x) => x.getBoundingClientRect()), pageOf = (y) => sheets.findIndex((x) => y >= x.top - 1 && y < x.bottom + 1) + 1;
        const last = (root) => [...(root?.querySelectorAll('p') ?? [])].find((x) => x.textContent.includes('The very last line.'))?.getBoundingClientRect();
        const ghosts = [...document.querySelectorAll('.sh-ghost')], end = last(ghosts.length ? ghosts.at(-1).shadowRoot : task.querySelector(':scope > .sh-hit > div').shadowRoot), top = next.getBoundingClientRect().top;
        return { end: pageOf(end.top), next: pageOf(top + 4), under: top - end.bottom };
      });
      await p.waitForFunction(() => document.querySelectorAll('.sh-block').length === 2 && document.querySelectorAll('.sh-sheet').length > 1, null, { timeout: 20000 });
      let saw = await measure();
      for (let i = 0; i < 20 && (saw.end !== paper.end || saw.next !== paper.next); i++) (await p.waitForTimeout(250), saw = await measure());
      if (saw.end !== paper.end || saw.next !== paper.next) throw Error(`The Paper view puts the task after a long one on another page than the print (${density}): ` + JSON.stringify({ paper, saw }));
      if (density === 'cozy' && await p.locator('.sh-break[title^="Nothing comes before it"]').count()) throw Error('A page break after a task that goes on over the page is not one with nothing before it.');
      if (saw.end === saw.next && saw.under < 0) throw Error('The board is drawn over the end of the long task: ' + JSON.stringify(saw));
      if (density === 'dense' && saw.end !== saw.next) throw Error('This check needs the board on the page where the long task ends: ' + JSON.stringify(saw));
    }
    return s;
  },
  'Where an activity prints: the teacher moves it to a worksheet and back, in the task’s paper settings or with a right-click in the Paper view': async (b) => {
    const s = await session(b);
    const { p } = s, { classId } = s.demo;
    await p.setViewportSize({ width: 1440, height: 900 });
    const itemId = await p.evaluate(async (c) => (await import('/test/paper-lesson-seed.ts')).seedPaperLesson(c), classId);
    const saved = () => p.evaluate(({ c, i }) => JSON.parse(localStorage.getItem('mockfs'))[`classes/${c}/items/${i}/tasks/pl2`].print?.place, { c: classId, i: itemId });
    const until = (place) => p.waitForFunction(({ c, i, place }) => JSON.parse(localStorage.getItem('mockfs'))[`classes/${c}/items/${i}/tasks/pl2`].print?.place === place, { c: classId, i: itemId, place }, { timeout: 10000 }).catch(async () => { throw Error(`The board should be kept in the ${place}, got ${await saved()}`); });
    const sheets = (n) => p.waitForFunction((n) => (document.querySelector('.sh-worksheets')?.shadowRoot?.querySelectorAll('.ws-sheet').length ?? 0) === n, n, { timeout: 20000 }).catch(() => { throw Error(`The Paper view should have ${n} worksheets`); });
    await p.goto(`${BASE}/class/${classId}/lesson/${itemId}`);
    await p.locator('.task-row').first().waitFor();
    await p.evaluate(() => (localStorage.setItem('ll.sheetView', '1'), window.dispatchEvent(new CustomEvent('elt:lesson-view', { detail: 'paper' }))));
    await sheets(2);
    const task = (words) => p.locator('.sh-hit').filter({ hasText: words }).first();
    await p.locator('.task-row').filter({ hasText: 'Weekend talk' }).first().click();
    const place = p.locator('.task-side [data-setting="paper"]'), where = place.getByRole('button', { name: /^Where the activity prints:/ });
    const prints = async (name) => { await where.click(); await place.page().getByRole('listbox', { name: 'Where the activity prints' }).getByRole('option', { name: new RegExp('^' + name) }).click(); };
    await prints('In the lesson');
    await until('lesson');
    // One step back with Undo, and again.
    await p.locator('.undo-toast').getByRole('button', { name: /^Undo/ }).click();
    await until('sheet');
    await prints('In the lesson');
    await until('lesson');
    await where.click(); await p.getByRole('listbox', { name: 'Where the activity prints' }).getByText('This board has more room on a worksheet.').waitFor(); await p.keyboard.press('Escape');
    await sheets(1);
    await axe(p, 'Where an activity prints', A11Y_FOUND);
    await task('Play in groups of three or four').click({ button: 'right' });
    await p.getByRole('menuitem', { name: 'Move to a worksheet', exact: true }).click();
    await until('sheet');
    await sheets(2);
    // What is cut out has no choice, and says why.
    await p.locator('.task-row').filter({ hasText: 'The late train' }).first().click();
    await place.getByText('It is cut out, so it has a page of its own.').waitFor();
    if (await where.count()) throw Error('Strips to cut out should not offer to print in the lesson');
    // A task with no activity says nothing about it.
    await p.locator('.task-row').filter({ hasText: 'What did they do?' }).first().click();
    await where.waitFor({ state: 'hidden' });
    if (s.errors.length) throw Error(s.errors.join('; '));
    return s;
  },
  'A reveal box prints with the answers, never open on the learners’ page, until the teacher chooses it': async (b) => {
    const s = await session(b);
    const { p } = s, { classId } = s.demo;
    await p.setViewportSize({ width: 1440, height: 900 });
    await p.evaluate(async (c) => {
      const f = await import('/test/mock/firestore.ts'), at = `classes/${c}/items/reveal-paper`;
      await f.setDoc(f.doc({}, at), { title: 'Reveal on paper', topic: '', type: 'lesson', order: 88, status: 'draft', style: 'inherit', session: null });
      await f.setDoc(f.doc({}, `${at}/tasks/r1`), { title: 'The end of the story', order: 0, kind: 'text', visible: true, content: { type: 'doc', content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'Say what you would do.' }] },
        { type: 'reveal', attrs: { label: 'What really happened' }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'She slept at the station.' }] }] },
      ] } });
    }, classId);
    // Printed the way the print window prints it: the learners' pages, and the pages with the answers.
    const sheet = () => p.evaluate(async (c) => {
      const { gatherLesson } = await import('/src/lib/transfer.ts'), { flattenWithSections } = await import('/src/lib/worksheet.ts'), { worksheetHtml } = await import('/src/lib/worksheetHtml.ts');
      const { title, tasks } = await gatherLesson(c, 'reveal-paper');
      const html = (key) => worksheetHtml(title, flattenWithSections(tasks), { header: true, key, notes: false, paper: 'A4', columns: 1, accent: '#d98f63', className: 'Demo class', level: 'B1' }).includes('She slept at the station.');
      return { learners: html(false), withKey: html(true) };
    }, classId);
    const first = await sheet();
    if (first.learners || !first.withKey) throw Error('A reveal box should print with the answers only: ' + JSON.stringify(first));
    await p.goto(`${BASE}/class/${classId}/lesson/reveal-paper`);
    await p.locator('.ProseMirror').getByText('She slept at the station.').click();
    const paper = p.locator('.el-tab-host').getByRole('button', { name: 'On paper', exact: true });
    await paper.waitFor();
    if (!(await paper.innerText()).includes('With the answers')) throw Error('“On paper” should start as “With the answers”.');
    await paper.click();
    await p.getByRole('option', { name: 'On the learners’ page', exact: true }).click();
    await p.waitForFunction((c) => JSON.stringify(JSON.parse(localStorage.getItem('mockfs'))[`classes/${c}/items/reveal-paper/tasks/r1`].content).includes('"paper":"page"'), classId, { timeout: 15000 });
    if (!(await sheet()).learners) throw Error('A reveal box set to print on the learners’ page does not print there');
    await axe(p, 'Reveal box settings', A11Y_FOUND);
    return s;
  },
  'Printing a lesson: everything learners can see prints, a whole lesson for each version ticked, and one QR code opens every sound and video on a phone': async (b) => {
    const s = await session(b);
    const { p } = s, { classId } = s.demo;
    await p.setViewportSize({ width: 1440, height: 900 });
    const itemId = await p.evaluate(async (c) => (await import('/test/paper-lesson-seed.ts')).seedPaperLesson(c), classId);
    await p.goto(`${BASE}/class/${classId}/lesson/${itemId}`);
    await p.locator('.task-row').first().waitFor();
    await p.evaluate(() => (localStorage.setItem('ll.sheetView', '1'), window.dispatchEvent(new CustomEvent('elt:lesson-view', { detail: 'paper' }))));
    // The Paper view: the same numbers in the tasks, and the worksheets after the lesson, the board right way round.
    await p.waitForFunction(() => document.querySelector('.sh-worksheets')?.shadowRoot?.querySelectorAll('.ws-sheet').length === 2, null, { timeout: 20000 });
    // The tasks are drawn one after another: read the page when the last worksheet is named in its task.
    await p.waitForFunction(() => [...document.querySelectorAll('.sh-hit > div')].some((e) => e.shadowRoot?.textContent.includes('Worksheet 2')), null, { timeout: 20000 }).catch(() => {});
    const view = await p.evaluate(() => {
      const lesson = [...document.querySelectorAll('.sh-hit > div')].map((e) => e.shadowRoot?.textContent ?? '').join(' '), root = document.querySelector('.sh-worksheets').shadowRoot, land = root.querySelector('.page.land').getBoundingClientRect(), sheet = document.querySelector('.sh-sheet').getBoundingClientRect();
      return { lesson, land: land.width > land.height, asWide: Math.abs(land.width - sheet.width) < 3, codes: document.querySelectorAll('.sh-sheet').length };
    });
    for (const word of ['Listening 1', 'Listening 2', 'Video 1', 'Worksheet 1', 'Worksheet 2']) if (!view.lesson.includes(word)) throw Error(`The Paper view does not say “${word}”: ${view.lesson}`);
    if (!view.land || !view.asWide) throw Error('The Paper view does not show the board on a landscape page: ' + JSON.stringify(view));
    await p.getByRole('menubar', { name: 'Lesson menus' }).getByRole('menuitem', { name: 'File', exact: true }).click();
    await p.getByRole('menu', { name: 'File', exact: true }).getByRole('menuitem', { name: 'Print', exact: true }).click();
    await p.getByRole('menu', { name: 'Print', exact: true }).getByRole('menuitem', { name: /^Worksheet/ }).click();
    const ws = p.getByRole('dialog', { name: 'Worksheet' });
    await ws.waitFor();
    await ws.getByText(/^Teacher’s notes/).click();
    // Nothing asks what to print. The pages on the right are the ones that print, and going through them works.
    const ticks = await ws.locator('.ws-set input[type=checkbox]').evaluateAll((all) => all.map((x) => x.getAttribute('aria-label') ?? x.parentElement.querySelector('span').firstChild.textContent));
    if (ticks.join('|') !== 'Version A|Version B|Clearer font|Name box in the header|Answer key on a separate page|Teacher’s notes|QR code for sound and video') throw Error('The print window asks other things: ' + ticks.join('|'));
    await ws.getByText('Page 1 of 8', { exact: true }).waitFor({ timeout: 40000 });
    await ws.getByRole('button', { name: 'Next page', exact: true }).click();
    await ws.getByText('Page 2 of 8', { exact: true }).waitFor();
    // Two quick presses are two pages, there and back.
    for (const [way, at] of [['Next page', 4], ['Previous page', 2]]) { await ws.getByRole('button', { name: way, exact: true }).evaluate((x) => { x.click(); x.click(); }); await ws.getByText(`Page ${at} of 8`, { exact: true }).waitFor(); await p.waitForTimeout(700); await ws.getByText(`Page ${at} of 8`, { exact: true }).waitFor(); }
    await ws.getByRole('button', { name: 'Zoom in', exact: true }).click();
    await ws.getByText('Page 2 of 8', { exact: true }).waitFor();
    await ws.getByRole('button', { name: 'Whole page', exact: true }).click();
    if (await p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('mockfs'))).some((k) => k.startsWith('lessonCodes/')))) throw Error('Only looking at the pages made a public code');
    await axe(p, 'Print window', A11Y_FOUND);
    await p.evaluate(() => { window.open = () => ({ document: { write(h) { window.__printed = h; }, close() {} }, focus() {} }); });
    const print = async () => {
      await p.evaluate(() => { window.__printed = ''; });
      await ws.getByRole('button', { name: 'Print', exact: true }).click();
      await p.waitForFunction(() => window.__printed, null, { timeout: 60000 });
      const out = await b.newPage({ viewport: { width: 1300, height: 1200 } });
      await out.setContent(await p.evaluate(() => window.__printed), { waitUntil: 'domcontentloaded' });
      await out.waitForFunction(() => window.__laidOut, null, { timeout: 40000 });
      return out;
    };
    const look = (page) => page.evaluate(() => {
      const pages = [...document.querySelectorAll('.page')], halves = document.querySelector('.page.halves'), box = halves?.getBoundingClientRect(), cut = halves?.querySelector('.ws-cut').getBoundingClientRect();
      const [a, c] = [...(halves?.querySelectorAll('.ws-half') ?? [])].map((x) => x.innerText.replace(/\s+/g, ' '));
      const code = document.querySelector('.code-end'), lesson = pages.filter((x) => x.querySelector('.code-end')), tile = code?.querySelector('.qr-code').getBoundingClientRect();
      const svg = code?.querySelector('svg').getBoundingClientRect(), page = pages[0].getBoundingClientRect();
      return {
        order: pages.map((x) => (x.matches('.key-page') ? 'teacher' : x.matches('.land') ? 'landscape' : x.matches('.halves') ? 'halves' : x.matches('.cut-page') ? 'cards' : 'lesson')).join(),
        middle: cut && Math.abs(cut.top + cut.height / 2 - (box.top + box.height / 2)), edge: cut && cut.width / box.width, a, c, fours: pages.map((x) => x.textContent),
        words: pages.map((x) => (/umbrella/.test(x.textContent) ? x.className : '')).filter(Boolean),
        codes: document.querySelectorAll('.page .qr-code').length, closes: lesson.every((x) => [...x.querySelectorAll('.unit')].at(-1) === x.querySelector('.code-end')) && !document.querySelector('.band-qr'), list: [...(code?.querySelectorAll('li') ?? [])].map((x) => x.textContent).join('|'), size: tile ? (tile.width / page.width) * 210 : 0, address: code?.querySelector('.ce-u').innerText.replace(/\s/g, ''), svg: svg && { x: svg.x, y: svg.y, width: svg.width, height: svg.height },
        media: [...pages[0].querySelectorAll('.qr-plain')].map((x) => x.innerText.replace(/\s+/g, ' ').trim()), key: pages.at(-1).innerText.toLowerCase(),
        onLine: [...pages[0].querySelectorAll('.qr-plain')].every((x) => x.closest('.ex-head')), // named on the line of the instruction
      };
    });
    // One lesson with its versions together, as the Resource Hub prints it: Learner A and B half a page each.
    const together = await p.evaluate(async ({ classId, itemId }) => {
      const { gatherLesson } = await import('/src/lib/transfer.ts'), { flattenWithSections } = await import('/src/lib/worksheet.ts'), { worksheetHtml } = await import('/src/lib/worksheetHtml.ts');
      const { title, tasks } = await gatherLesson(classId, itemId);
      return worksheetHtml(title, flattenWithSections(tasks), { header: true, key: true, notes: true, paper: 'A4', columns: 1, accent: '#d98f63', className: 'Demo class', level: 'B1' });
    }, { classId, itemId });
    const one = await b.newPage({ viewport: { width: 1300, height: 1200 } });
    await one.setContent(together, { waitUntil: 'domcontentloaded' });
    await one.waitForFunction(() => window.__laidOut, null, { timeout: 40000 });
    const half = await look(one);
    await one.close();
    if (half.order !== 'lesson,landscape,halves,cards,teacher') throw Error('One lesson with its versions together prints in another order: ' + half.order);
    const out = await print();
    const saw = await look(out);
    // A whole lesson for Version A, then one for Version B, each with its own words.
    if (saw.order !== 'lesson,landscape,cards,teacher,lesson,landscape,cards,teacher') throw Error('The pages come in another order: ' + saw.order);
    if (!/from platform 4/.test(saw.fours[0]) || /7\.20/.test(saw.fours[0]) || !/7\.20/.test(saw.fours[4]) || /from platform 4/.test(saw.fours[4])) throw Error('Each version should print its own words: ' + saw.fours[0] + ' | ' + saw.fours[4]);
    if (half.middle > 1 || half.edge < 0.99) throw Error('The cut line is not across the exact middle of the page: ' + JSON.stringify(half));
    if (!/Learner A/.test(half.a) || !/from platform 4/.test(half.a) || /Learner B|7\.20|Garden Street/.test(half.a)) throw Error('Learner A’s half shows the wrong words: ' + half.a);
    if (!/Learner B/.test(half.c) || !/7\.20/.test(half.c) || /Learner A|platform 4|10\.55/.test(half.c)) throw Error('Learner B’s half shows the wrong words: ' + half.c);
    if (saw.words.length !== 2 || !saw.words.every((x) => x.includes('key-page'))) throw Error('The words to explain are not only on the teacher’s page: ' + saw.words);
    if (saw.codes !== 2 || !saw.closes || Math.abs(saw.size - 20) > 1 || saw.list !== 'Listening 1 Weekend plans|Listening 2 At the airport|Video 1 Street interviews') throw Error('There should be one 20 mm code in each version, after the last task, with what it plays: ' + JSON.stringify([saw.codes, saw.closes, saw.size, saw.list]));
    if (saw.media.join('|') !== 'Listening 1|Listening 2|Video 1|Listening 1' || !saw.onLine) throw Error('The tasks number the recordings and videos wrongly: ' + saw.media.join('|'));
    for (const word of ['listening 1 · audioscript', 'listening 2 · audioscript', 'video 1 · video script', 'give each team two minutes']) if (!saw.key.includes(word)) throw Error(`The teacher’s page does not have “${word}”: ${saw.key}`);
    // Read the code off the drawn page, square by square, against the address printed under it.
    const { PNG } = require('pngjs'), QR = require('qrcode');
    const [, code] = /\/p\/([a-z0-9]{12})$/.exec(saw.address) ?? [];
    if (!code) throw Error('The address under the code is not a short one: ' + saw.address);
    const want = QR.create(`${BASE}/p/${code}`, { errorCorrectionLevel: 'M' }).modules, shot = PNG.sync.read(await out.screenshot({ clip: saw.svg }));
    let wrong = 0;
    for (let y = 0; y < want.size; y++) for (let x = 0; x < want.size; x++) { const at = (Math.floor(((y + 0.5) / want.size) * shot.height) * shot.width + Math.floor(((x + 0.5) / want.size) * shot.width)) * 4; if (shot.data[at] < 128 !== !!want.get(y, x)) wrong++; }
    if (wrong) throw Error(`The code on the page does not read as ${saw.address}: ${wrong} squares differ`);
    // A real print mixes the directions: only the board's page is landscape.
    const sizes = async (bytes) => p.evaluate(async (d) => { const pdf = await (await import('/src/pdf/pdfData.ts')).openPdf(new Uint8Array(d)); const all = []; for (let n = 1; n <= pdf.numPages; n++) { const v = (await pdf.getPage(n)).getViewport({ scale: 1 }); all.push(v.width > v.height ? 'L' : 'P'); } return all.join(''); }, [...bytes]);
    const printed = await sizes(await out.pdf({ preferCSSPageSize: true, printBackground: true }));
    if (printed !== 'PLPPPLPP') throw Error('The browser’s own print has other page directions: ' + printed);
    await out.close();
    // The app's PDF has the same pages.
    await ws.getByRole('button', { name: 'PDF', exact: true }).click();
    const pv = p.locator('.pv');
    await pv.waitFor({ timeout: 90000 });
    const [dl] = await Promise.all([p.waitForEvent('download'), pv.getByRole('button', { name: 'Download', exact: true }).click()]);
    const file = await sizes(readFileSync(await dl.path()));
    if (file !== 'PLPPPLPP') throw Error('The PDF has other page directions: ' + file);
    await pv.getByRole('button', { name: 'Close', exact: true }).click();
    await pv.waitFor({ state: 'hidden' });
    // Only Version A, for learners: no answer key and no notes.
    await ws.getByRole('checkbox', { name: 'Version B', exact: true }).uncheck();
    await ws.getByRole('checkbox', { name: 'Answer key on a separate page', exact: true }).uncheck();
    await ws.getByRole('checkbox', { name: /^Teacher’s notes/ }).uncheck();
    await ws.getByText(/^Page \d of 3$/).waitFor({ timeout: 40000 });
    const alone1 = await print();
    const only = await alone1.locator('.page').evaluateAll((all) => all.map((x) => x.innerText.replace(/\s+/g, ' ')));
    if (only.length !== 3 || !/Present perfect A/.test(only[0]) || only.some((x) => /7\.20|Answer key/.test(x))) throw Error('Ticking only Version A prints something else: ' + only.map((x) => x.slice(0, 80)).join(' | '));
    await alone1.close();
    // The same list printed again has the same code.
    const saved = await p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('mockfs'))).filter((k) => k.startsWith('lessonCodes/')));
    if (saved.join() !== `lessonCodes/${code}`) throw Error('Printing again made another code: ' + saved);

    // The page it opens, on a phone, for someone who isn't signed in.
    const phone = await s.ctx.newPage();
    await phone.setViewportSize({ width: 390, height: 844 });
    await phone.addInitScript(() => sessionStorage.setItem('mockuid', ''));
    await phone.goto(`${BASE}/p/${code}`);
    const rows = phone.locator('.pl-list > li');
    await rows.nth(2).waitFor();
    const list = await phone.evaluate(() => ({ title: document.querySelector('h1').textContent, items: [...document.querySelectorAll('.pl-t')].map((x) => [...x.children].map((e) => e.textContent).join(' ')), text: document.body.innerText, wide: document.documentElement.scrollWidth, players: document.querySelectorAll('.mp').length }));
    if (list.title !== 'Present perfect' || list.items.join('|') !== 'Listening 1 Weekend plans|Listening 2 At the airport|Video 1 Street interviews' || list.players) throw Error('The phone page lists other things: ' + JSON.stringify(list));
    if (/Demo class|Mia|Journey plans|missed a flight/.test(list.text)) throw Error('The phone page shows more than the names of the sounds and videos: ' + list.text);
    // The note at the foot of the worksheet is here too.
    if (!/Prepared by Teacher One · Made with ELT Suite\s+The content of this material is the work of Teacher One\. ELT Suite provides the tools/.test(list.text)) throw Error('The page does not say whose work it is: ' + list.text);
    if (list.wide > 390) throw Error('The phone page is wider than a phone: ' + list.wide);
    await axe(phone, 'Listen and watch page', A11Y_FOUND);
    // Choose one, play it, go back, choose the next: with the button here and the phone's own Back. Nothing plays by itself.
    await rows.nth(0).getByRole('button').click();
    await phone.getByRole('heading', { name: 'Weekend plans', exact: true }).waitFor();
    await phone.getByRole('button', { name: 'Play', exact: true }).click();
    await phone.getByRole('button', { name: 'Pause', exact: true }).waitFor();
    await axe(phone, 'Listen and watch player', A11Y_FOUND);
    await phone.getByRole('button', { name: 'Back to the list', exact: true }).click();
    await rows.nth(1).getByRole('button').click();
    await phone.getByRole('heading', { name: 'At the airport', exact: true }).waitFor();
    await phone.getByRole('button', { name: 'Play', exact: true }).waitFor();
    if (await phone.locator('.mp').count() !== 1) throw Error('One player at a time.');
    await phone.goBack();
    await rows.nth(2).waitFor();
    // A locked task and a deleted recording say so, and keep their numbers. An address nobody has says so too.
    await p.evaluate(async ({ classId, itemId }) => {
      const { doc, updateDoc, deleteDoc } = await import('/test/mock/firestore.ts');
      await updateDoc(doc({}, 'classes', classId, 'items', itemId, 'tasks', 'pl5'), { locked: true });
      await deleteDoc(doc({}, 'classes', classId, 'media', 'mPlans'));
    }, { classId, itemId });
    await phone.reload();
    await phone.getByText('Your teacher hasn’t opened this yet.').first().waitFor();
    const after = await rows.allInnerTexts();
    if (after.length !== 3 || !/^Listening 1[\s\S]*This isn’t here any more\. Ask your teacher\./.test(after[0]) || !/^Listening 2\s*Your teacher hasn’t opened this yet\.$/.test(after[1].trim()) || await rows.getByRole('button').count()) throw Error('Locked and removed items do not say so: ' + JSON.stringify(after));
    // With one thing to play there is no list: its player opens, and waits for Play.
    const alone = await p.evaluate(async (from) => {
      const { doc, getDoc, setDoc, updateDoc } = await import('/test/mock/firestore.ts');
      const x = (await getDoc(doc({}, 'lessonCodes', from))).data();
      await updateDoc(doc({}, 'classes', x.classId, 'items', x.itemId, 'tasks', 'pl5'), { locked: false });
      await setDoc(doc({}, 'lessonCodes', 'bbbbbbbbbbbb'), { ...x, key: 'one', entries: [{ ...x.entries[1], label: 'Listening 1' }] });
      return 'bbbbbbbbbbbb';
    }, code);
    await phone.goto(`${BASE}/p/${alone}`);
    await phone.getByRole('heading', { name: 'At the airport', exact: true }).waitFor();
    await phone.getByRole('button', { name: 'Play', exact: true }).waitFor();
    if (await phone.locator('.pl-list, .pl-back').count()) throw Error('One recording should open its player, with no list.');
    await phone.goto(`${BASE}/p/aaaaaaaaaaaa`);
    await phone.getByRole('heading', { name: 'This page isn’t here any more' }).waitFor();
    return s;
  },
  'A class with nothing in it: make a lesson without a topic, and it opens': async (b) => {
    const s = await session(b);
    const { p } = s;
    const { classId } = s.demo;
    await p.evaluate(async (c) => {
      const { collection, getDocs, deleteDoc } = await import('/test/mock/firestore.ts');
      for (const kind of ['items', 'topics']) for (const d of (await getDocs(collection({}, 'classes', c, kind))).docs) await deleteDoc(d.ref);
    }, classId);
    await p.goto(`${BASE}/class/${classId}`);
    await see(p, 'text=Make your first lesson', 'how to start in an empty class');
    await p.getByRole('button', { name: 'Make a lesson', exact: true }).click();
    await p.getByRole('menuitem', { name: 'Online lesson', exact: true }).click();
    await p.getByRole('dialog', { name: 'Online lesson', exact: true }).getByLabel('Name', { exact: true }).fill('My first lesson');
    await p.keyboard.press('Enter');
    await p.waitForURL(/\/class\/[^/]+\/lesson\/[^/]+/);
    await p.getByRole('textbox', { name: 'Task title', exact: true }).waitFor();
    return s;
  },
  'New task: a later empty task has the same ways to start, and typing names it': async (b) => {
    const s = await session(b);
    const { p } = s;
    await p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);
    await p.locator('.frame-body .ProseMirror').first().waitFor();
    if (await p.locator('.lesson-start').count()) throw Error('A task with something in it shows ways to start');
    await p.locator('.task-insert').last().locator('summary').click();
    await p.getByRole('dialog', { name: 'Add a task' }).getByRole('button', { name: 'New task', exact: true }).click();
    const start = p.getByRole('group', { name: 'Ways to start this task' });
    await start.waitFor();
    await p.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Task title');
    await p.waitForTimeout(500);
    await p.keyboard.type('Match the words');
    if (await p.getByRole('textbox', { name: 'Task title', exact: true }).inputValue() !== 'Match the words') throw Error('Typing did not name the new task');
    // A name alone leaves the task empty, so the ways to start stay until it has something in it.
    await p.waitForTimeout(800);
    if (!await start.isVisible()) throw Error('Naming the task took the ways to start away');
    await start.getByRole('button', { name: 'Matching', exact: true }).click();
    await start.waitFor({ state: 'detached' });
    return s;
  },
  ...roomsJourneys({ session, axe, BASE, out: A11Y_FOUND }),
  ...lessonLiveJourneys({ session, axe, BASE, out: A11Y_FOUND }),
  ...goFishJourneys({ session, axe, BASE, found: A11Y_FOUND }),
  ...gridJourneys({ session, axe, BASE, found: A11Y_FOUND }),
  'An invitation that is gone': async (b) => {
    const s = await session(b);
    await s.p.goto(`${BASE}/invite/nothing-here`);
    await see(s.p, 'text=isn’t there any more', 'the gone invitation');
    return s;
  },
};

// ------------------------------------------------------------------ run
const vite = (LIVE_PUBLIC || process.env.SMOKE_EXTERNAL_SERVER) ? null : await up();
const browser = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH || undefined });
// A first visit, so the server has prepared every page before the journeys start.
// Never seed users, mock records or authenticated flows against production.
if(!LIVE_PUBLIC && ONLY !== 'Public homepage') {
  const c = await browser.newContext();
  const p = await c.newPage();
  await p.goto(`${BASE}/dev.html?seed&as=teacher`, { timeout: 180000 });
  await p.waitForFunction(() => !!window.__mockReady, null, { timeout: 180000 });
  await p.waitForFunction(()=>{if (!window.__mockDone) return false;return true;},null,{timeout:180000});
  await p.waitForFunction(() => !!localStorage.getItem('mockdemo'), null, { timeout: 180000 });
  for (const u of ['/archive', '/admin', '/people', '/settings']) await p.goto(BASE + u, { timeout: 120000 }).catch(() => {});
  await p.waitForTimeout(1500);
  await c.close();
}
const results = [];
try {
  for (const [i, [name, run]] of Object.entries(J).entries()) {
    if (LANE && i % LANE[1] !== LANE[0] - 1) continue;
    if (ONLY && !name.toLowerCase().includes(ONLY.toLowerCase())) continue;
    const t = Date.now();
    let s;
    activeSession=undefined;
    let err = '';
    try {
      s = await run(browser);
      if (s.errors.length) err = s.errors.slice(0, 3).join('\n   ');
    } catch (e) {
      s??=activeSession;
      if(s){mkdirSync('outputs/cohesion',{recursive:true});const stem='outputs/cohesion/failure-'+name.replace(/[^a-z0-9]/gi,'_').slice(0,120);await s.p.screenshot({path:stem+'.jpg'}).catch(()=>{});for(const [i,pg] of s.ctx.pages().entries())if(pg!==s.p)await pg.screenshot({path:`${stem}-tab${i}.jpg`}).catch(()=>{});}
      err = e.message.slice(0, 3500) + (s?.errors?.length ? '\n   ' + s.errors.slice(0, 2).join('\n   ') : '');
    }
    await s?.ctx.close().catch(() => {});
    results.push({ name, ok: !err, err, ms: Date.now() - t });
    console.log(`${err ? '✗' : '✓'} ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)${err ? '\n   ' + err : ''}`);
  }
} finally {
  await browser.close();
  try {
    if (vite) process.kill(-vite.pid);
  } catch {
    vite?.kill();
  }
}
if (A11Y) {
  const serious = A11Y_FOUND.filter((v) => v.impact === 'critical' || v.impact === 'serious');
  console.log(`\nAccessibility: ${A11Y_FOUND.length} problems, ${serious.length} serious or critical`);
  for (const v of A11Y_FOUND) console.log(`  [${v.impact}] ${v.page}: ${v.help} (${v.id}, ${v.n}) ${v.where.join(' | ')}\n    ${(v.details ?? []).filter(Boolean).join('\n    ')}`);
}
const bad = results.filter((r) => !r.ok);
console.log(`\n${results.length - bad.length} of ${results.length} journeys passed`);
const a11yBad = A11Y ? A11Y_FOUND.filter((v) => v.impact === 'critical' || v.impact === 'serious').length : 0;
if (a11yBad) console.log(`${a11yBad} serious accessibility problems: fix them before deploying.`);
process.exit(bad.length || a11yBad ? 1 : 0);

