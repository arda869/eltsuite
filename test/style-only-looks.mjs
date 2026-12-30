// A class's lesson style is only how the task looks. The same lesson in Adult, Young learner and Exam Prep:
// everything outside the task card is the same picture, the card has the same controls with the same names in
// the same order, and answering, checking and handing in do and save the same things.
// It starts its own server; STYLE_BASE uses one that is running. SHOTS=folder also saves the screens.
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { seedDense } from './dense-lesson.mjs';
import { seedExam } from './exam-lesson.mjs';

const BASE = process.env.STYLE_BASE || 'http://127.0.0.1:5294', SHOTS = process.env.SHOTS;
const server = process.env.STYLE_BASE ? null : spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', '5294', '--strictPort', '--host', '127.0.0.1'], { stdio: 'inherit' });
for (let i = 0; server && i < 120 && !(await fetch(BASE).then((r) => r.ok, () => false)); i++) await new Promise((r) => setTimeout(r, 500));
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH || undefined });
const STYLES = ['adult', 'young', 'exam'], TASKS = ['d1', 'd2', 'd3', 'd6', 'd7'], errors = [];
const ok = (name) => console.log('PASS', name);
const rest = (ms) => new Promise((r) => setTimeout(r, ms));
// Nothing that moves by itself, and no blinking caret, so two pictures of the same screen are the same.
const STILL = '*, *::before, *::after { animation: none !important; transition: none !important; caret-color: transparent !important; } .dock-bar, .dock-wins, .feature-discovery, .fd-tip { display: none !important; }';
const ready = (p) => p.waitForFunction(() => window.__mockDone, null, { timeout: 180000 });

/** What can be pressed, typed in or chosen in the card, in the order a keyboard or screen reader meets it. */
const controls = (p) => p.locator('.task-frame').first().ariaSnapshot().then((s) => s.split('\n').map((l) => l.trim().replace(/ \[ref=\w+\]/g, '').replace(/ ✓(?=")/, '')) // the tick is a drawing: “correct” is said
  .filter((l) => /^- (button|link|textbox|radio|checkbox|combobox|option|tab|switch|slider|spinbutton|listbox|timer|status|alert|menuitem\w*)\b/.test(l)));
/** Everything on the screen except the task card, as a picture. */
const around = async (p) => {
  await p.mouse.move(2, 2); await p.addStyleTag({ content: STILL }); await rest(600);
  return p.screenshot({ mask: [p.locator('.task-frame')], maskColor: '#ffffff' });
};
/** The biggest difference between two pictures, and where it is. */
const differ = async (p, a, b) => p.evaluate(async ([a, b]) => {
  const px = async (s) => { const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode(); const c = new OffscreenCanvas(i.width, i.height).getContext('2d'); c.drawImage(i, 0, 0); return { w: i.width, h: i.height, d: c.getImageData(0, 0, i.width, i.height).data }; };
  const [x, y] = [await px(a), await px(b)]; if (x.w !== y.w || x.h !== y.h) return 'another size';
  let n = 0, l = 1e9, t = 1e9, r = 0, m = 0;
  for (let i = 0; i < x.d.length; i += 4) if (Math.abs(x.d[i] - y.d[i]) + Math.abs(x.d[i + 1] - y.d[i + 1]) + Math.abs(x.d[i + 2] - y.d[i + 2]) > 12) { const c = (i / 4) % x.w, q = Math.floor(i / 4 / x.w); n++; l = Math.min(l, c); r = Math.max(r, c); t = Math.min(t, q); m = Math.max(m, q); }
  return n ? `${n} pixels between ${l},${t} and ${r},${m}` : '';
}, [a.toString('base64'), b.toString('base64')]);

async function demo(style, seed, viewport = { width: 1440, height: 900 }) {
  const ctx = await browser.newContext({ viewport, colorScheme: 'light', reducedMotion: 'reduce', ...(SHOTS ? { deviceScaleFactor: 2 } : {}) });
  const t = await ctx.newPage(); t.on('pageerror', (e) => errors.push(`${style}: ${e.message}`)); t.setDefaultTimeout(60000);
  await t.goto(`${BASE}/dev.html?seed&as=teacher`); await ready(t); await t.waitForFunction(() => localStorage.getItem('mockdemo'));
  const d = await t.evaluate(() => JSON.parse(localStorage.mockdemo)), id = await seed(t, d, style);
  // The same faces and the same time of day in every run.
  await t.evaluate(() => { const fs = JSON.parse(localStorage.mockfs); for (const v of Object.values(fs)) if (v && typeof v === 'object' && 'avatar' in v) delete v.avatar; localStorage.mockfs = JSON.stringify(fs); });
  // Both tabs share one small store: the teacher's rests while the learner works, so neither writes over the other.
  await t.goto('about:blank');
  const learner = async (task) => {
    const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(`${style}, learner: ${e.message}`)); p.setDefaultTimeout(60000);
    await p.goto(`${BASE}/dev.html?as=Mia`); await ready(p); await p.waitForFunction(() => sessionStorage.getItem('mockuid') !== 'teacher1');
    await p.goto(`${BASE}/learn/${id}?task=${task}`); await p.locator('.task-frame .task-title').or(p.getByRole('button', { name: 'Start the exam' })).first().waitFor();
    return p;
  };
  return { ctx, t, d, id, learner };
}
/** What the learner's answers hold, without times. */
const saved = (p, classId, id) => p.evaluate(([c, id]) => {
  const plain = (v) => Array.isArray(v) ? v.map(plain) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().filter((k) => !/At$|^at$|Ms$|engagement|updated|startedAt|submittedAt|^seq$|deviceId|writeId/i.test(k)).map((k) => [k, plain(v[k])])) : v;
  // The demo class and its learners have new ids each time.
  const all = JSON.parse(localStorage.mockfs), ids = Object.entries(all).flatMap(([k, v]) => (/^(users|classes\/[^/]+\/learners)\/[^/]+$/.test(k) ? [[k.split('/').pop(), v.displayName ?? 'someone']] : [])); ids.push([c, 'class']);
  const named = JSON.parse(ids.reduce((s, [id, name]) => s.replaceAll(id, name.replace(/["\\]/g, '')), JSON.stringify(all))); c = 'class';
  return Object.fromEntries(Object.entries(named).filter(([k]) => k.startsWith(`classes/${c}/answers/`) || k.startsWith(`classes/${c}/exams/`) || k.startsWith(`classes/${c}/items/${id}`)).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, plain(v)]));
}, [classId, id]);
/** The words in the foot of the card, as they are read. */
const foot = (p) => p.locator('.task-frame .frame-foot').innerText().then((s) => s.replace(/\s+/g, ' ').trim());
/** Where the buttons of the foot stand: left to right, then the button that comes last. */
const footOrder = (p) => p.locator('.task-frame .frame-foot').evaluate((f) => [...f.querySelectorAll('button')].map((b) => ({ n: b.textContent.trim() || b.getAttribute('aria-label'), r: b.getBoundingClientRect() })).sort((a, b) => (Math.abs(a.r.top + a.r.height / 2 - b.r.top - b.r.height / 2) > 24 ? a.r.top - b.r.top : a.r.left - b.r.left)).map((b) => b.n));

/** The foot's line, size and buttons: the same places in every style. The numbers in “Look at numbers 2 and 4” are words of a
 *  sentence, so they stand where the letters (and Young learner's owl and star) put them: for them it is the line they stand on. */
const footPlaces = (p) => p.locator('.task-frame .frame-foot').evaluate((f) => { const card = f.closest('.task-frame').getBoundingClientRect(), foot = f.getBoundingClientRect(), n = Math.round, first = f.querySelector('.hint, .score, .exam-clock');
  // On an upright phone the words are in the middle, where a bolder clock starts a little earlier: there their middle is compared.
  const words = () => { if (!first) return 'words from '; const r = first.getBoundingClientRect(); return getComputedStyle(first).textAlign === 'center' ? `words around ${n(r.x + r.width / 2 - foot.x)}` : `words from ${n(r.x - foot.x)}`; };
  return [`foot ${n(foot.x - card.x)} ${n(foot.width)} ${n(foot.height)}, line ${getComputedStyle(f).borderTopWidth}`, words(), ...[...f.querySelectorAll('button')].map((b) => { const r = b.getBoundingClientRect(); if (b.matches('.score .foot-num')) return `${b.textContent.trim()} in the words, ${Math.abs(r.y + r.height / 2 - foot.y - foot.height / 2) <= 6 ? 'on the foot’s line' : `at ${n(r.y - foot.y)}`}`; return `${b.textContent.trim() || b.getAttribute('aria-label')} ${n(r.x - foot.x)} ${n(r.y - foot.y)} ${n(r.width)} ${n(r.height)}`; })]; });

/** One run in one style: everything that must be the same in the others. */
async function lesson(style) {
  const out = { around: {}, controls: {}, foot: {}, order: {}, places: {} };
  const { ctx, t, d, id, learner } = await demo(style, (t, d, s) => seedDense(t, d, { style: s, only: TASKS }));
  // In ordinary use: a learner on their own. Read, answer, flag, check, look at the result and move on.
  const m = await learner('d1');
  await m.locator('.task-frame .opt').first().waitFor(); await rest(1500);
  const seen = async (p, name) => { out.around[name] = await around(p); out.controls[name] = await controls(p); out.places[name] = await footPlaces(p); if (SHOTS) await p.screenshot({ path: `${SHOTS}/${name.replace(/\W+/g, '-')}-${style}.png` }); };
  const say = async (name) => { out.foot[name] = await foot(m); out.order[name] = await footOrder(m); out.places[name] = await footPlaces(m); out.controls[name] = await controls(m); };
  await seen(m, 'learner'); await say('before an answer');
  await m.locator('.task-frame .mcq-q').nth(0).locator('.opt').nth(1).click(); await m.locator('.task-frame .mcq-q').nth(1).locator('.opt').nth(0).click();
  // By keyboard: the arrows move the choice, as everywhere.
  await m.locator('.task-frame .inline-choice .opt, .task-frame .stacked-choice .opt').first().click(); await m.keyboard.press('ArrowRight');
  out.focus = await m.evaluate(() => { const a = document.activeElement; return `${a.tagName} ${a.type ?? ''} ${a.value ?? ''} ${a.checked ?? ''}`; });
  if (await m.locator('.task-frame .flag-btn').count()) await m.locator('.task-frame .flag-btn').nth(2).click();
  await rest(600); await say('answered');
  await m.locator('.frame-foot').getByRole('button', { name: /^Check/ }).click(); await m.locator('.task-frame .opt:is(.right, .missed)').first().waitFor(); await rest(600); await say('checked');
  await m.locator('.frame-foot').getByRole('button', { name: 'Next task' }).click(); await m.locator('.task-frame .gap-input').first().waitFor(); await rest(600);
  for (const [i, v] of ['come', 'meet', 'forget'].entries()) await m.locator('.task-frame .gap-input').nth(i).fill(v);
  await m.keyboard.press('Tab'); await rest(500); await say('gaps written');
  await m.locator('.frame-foot').getByRole('button', { name: /^Check/ }).click(); await m.locator('.task-frame .gap-result').first().waitFor(); await rest(600); await say('gaps checked');
  // A number in the result goes to its question, the same one in every style.
  await m.locator('.frame-foot .foot-num').first().click(); await rest(500); out.controls['a number in the result goes to'] = [await m.evaluate(() => document.activeElement?.dataset.qid ?? 'nothing')];
  // Every other kind of question: the same controls in the same order.
  for (const x of ['d3', 'd6', 'd7']) { await m.goto(`${BASE}/learn/${id}?task=${x}`); await m.locator('.task-frame .task-body').first().waitFor(); await rest(1200); await say(x); }
  await m.goto(`${BASE}/learn/${id}?task=d3`); await m.locator('.task-frame .bank-word').first().waitFor(); await rest(600);
  await m.locator('.task-frame .word-bank .bank-word, .task-frame .bank-word').first().click(); await m.locator('.task-frame .drop-slot').first().click(); await rest(600); await say('a word put in a gap');
  await rest(1500); out.saved = await saved(m, d.classId, id);
  // The foot on a phone, upright and on its side: before answers, and with a score.
  for (const [w, h] of [[390, 844], [844, 390]]) {
    await m.setViewportSize({ width: w, height: h });
    for (const x of ['d1', 'd6']) {
      await m.goto(`${BASE}/learn/${id}?task=${x}`); await m.locator('.task-frame .frame-foot').waitFor(); await rest(1000); out.places[`${x} at ${w}`] = await footPlaces(m); if (SHOTS) await m.screenshot({ path: `${SHOTS}/phone-${x}-${w}-${style}.png` });
      const cut = await m.locator('.task-frame .frame-foot').evaluate((f) => [...f.querySelectorAll('.hint, .score')].some((e) => e.scrollWidth > e.clientWidth + 1)); if (style !== 'adult') assert.equal(cut, false, `${style}: the words in the foot are whole at ${w}`);
    }
  }
  await m.setViewportSize({ width: 1440, height: 900 });

  // Teaching live, with the learner in the class.
  await t.goto(`${BASE}/class/${d.classId}/lesson/${id}?task=d1`); await t.locator('.task-frame .task-title').first().waitFor(); await rest(1500);
  await t.locator('.mode-btn').click(); await t.getByRole('menuitemradio', { name: /Teaching/ }).click(); await t.locator('.live-panel').waitFor(); await rest(2500);
  await seen(t, 'teaching live');
  // The teacher's own tools in the card's corner are the app's, not the task's.
  out.tools = await t.locator('.task-frame .task-tools').evaluate((e) => { const top = e.closest('.task-frame').getBoundingClientRect(); return [...e.querySelectorAll('button')].map((b) => { const c = getComputedStyle(b), r = b.getBoundingClientRect(); return [b.innerText.trim(), Math.round(r.x - top.x), Math.round(r.y - top.y), Math.round(r.width), Math.round(r.height), c.color, c.backgroundColor, c.borderTopColor, c.borderTopWidth, c.borderRadius, c.font].join(' '); }); });
  out.edge = await t.locator('.task-frame').evaluate((e) => { const c = getComputedStyle(e); return [c.borderTopColor, c.borderTopWidth, c.borderRadius, c.boxShadow].join(' '); });
  await m.goto(`${BASE}/learn/${id}?task=d2`); await m.locator('.task-frame .gap-input, .task-frame .gap-result').first().waitFor(); await rest(2500);
  await seen(m, 'learner live');
  // Changing the style again changes nothing that is kept.
  const before = await saved(t, d.classId, id);
  await t.evaluate(async ([c, s]) => { const { getClass, updateClass } = await import('/src/lib/classes.ts'); await updateClass(await getClass(c), { lessonStyle: s }); }, [d.classId, STYLES[(STYLES.indexOf(style) + 1) % 3]]);
  await rest(1500); assert.deepEqual(await saved(t, d.classId, id), before, 'changing the style changes no answers, content or settings');
  await ctx.close(); return out;
}

/** An exam made before exams went: the same start, foot, timer and Hand in in every style. */
async function exam(style) {
  const { ctx, d, id, learner } = await demo(style, (t, d, s) => seedExam(t, d, { style: s, exam: true, only: ['x3', 'x4'] })), out = {};
  const m = await learner('x3'); const start = m.getByRole('button', { name: 'Start the exam' }); await start.waitFor(); out.start = await controls(m); await start.click();
  await m.locator('.task-frame .exam-clock').waitFor(); await rest(800);
  const clock = (s) => s.replace(/\d+(:\d+)+/g, '0:00');
  out.running = (await controls(m)).map(clock); out.order = (await footOrder(m)).map(clock);
  await m.locator('.task-frame .mcq-q .opt').nth(1).click(); await m.locator('.task-frame .pq-mm-opt').nth(1).click(); await rest(600); out.foot = clock(await foot(m));
  out.places = (await footPlaces(m)).map(clock);
  if (SHOTS) await m.screenshot({ path: `${SHOTS}/old-exam-${style}.png` });
  await m.setViewportSize({ width: 390, height: 844 }); await rest(800); out.phone = (await footPlaces(m)).map(clock);
  await m.getByRole('button', { name: 'Next part' }).click(); await m.getByRole('button', { name: 'Hand in the exam' }).waitFor(); await rest(600); out.last = (await footPlaces(m)).map(clock);
  assert.ok(await m.getByRole('button', { name: 'Hand in the exam' }).evaluate((b) => b.scrollWidth <= b.clientWidth + 1), `${style}: “Hand in the exam” is whole on a phone`);
  if (SHOTS) await m.screenshot({ path: `${SHOTS}/old-exam-phone-${style}.png` });
  await m.setViewportSize({ width: 1440, height: 900 }); await rest(600);
  await m.getByRole('button', { name: 'Hand in the exam' }).click(); await rest(600);
  const sure = m.locator('dialog[open], [role=dialog], [role=alertdialog]').getByRole('button', { name: /Hand in/ }); if (await sure.count()) await sure.first().click();
  await m.getByRole('heading', { level: 1, name: /^Your exam is handed in, / }).waitFor(); await rest(800); out.handedIn = (await m.locator('.le').innerText()).replace(/\s+/g, ' '); await m.getByRole('button', { name: 'Look at the tasks again' }).click();
  await m.getByText('Handed in.').first().waitFor(); await rest(800); out.done = await foot(m); out.saved = await saved(m, d.classId, id);
  await ctx.close(); return out;
}

/** Checks one thing in both styles, and keeps going so one run lists every difference. */
const wrong = [];
const same = (what, a, b) => { try { assert.deepEqual(a, b); } catch { const x = [a].flat(), y = [b].flat(); wrong.push(`${what}\n${JSON.stringify(x.filter((v, i) => JSON.stringify(v) !== JSON.stringify(y[i])).slice(0, 6), null, 1).slice(0, 1500)}\n  ordinary style:\n${JSON.stringify(y.filter((v, i) => JSON.stringify(v) !== JSON.stringify(x[i])).slice(0, 6), null, 1).slice(0, 1500)}`); } };
const say = (from, name) => wrong.length === from && ok(name);

try {
  const runs = {}; for (const s of STYLES) runs[s] = await lesson(s);
  const p = await browser.newPage(), A = runs.adult;
  for (const s of ['young', 'exam']) {
    let n = wrong.length;
    for (const k of Object.keys(A.around)) same(`${s}: outside the task card, ${k}`, await differ(p, runs[s].around[k], A.around[k]), '');
    same(`${s}: the teacher’s tools in the card`, runs[s].tools, A.tools); same(`${s}: the card’s edge`, runs[s].edge, A.edge);
    say(n, `${s}: teaching live and learning, everything outside the task card is the same picture`); n = wrong.length;
    for (const k of Object.keys(A.controls)) same(`${s}: the controls in the card, ${k}`, runs[s].controls[k], A.controls[k]);
    say(n, `${s}: the same controls, names and order in the task card`); n = wrong.length;
    for (const k of Object.keys(A.foot)) { same(`${s}: the words in the foot, ${k}`, runs[s].foot[k], A.foot[k]); same(`${s}: the order of the foot, ${k}`, runs[s].order[k], A.order[k]); }
    for (const k of Object.keys(A.places)) same(`${s}: the places in the foot, ${k}`, runs[s].places[k], A.places[k]);
    same(`${s}: where the keyboard is`, runs[s].focus, A.focus); same(`${s}: what is saved`, Object.entries(runs[s].saved), Object.entries(A.saved));
    say(n, `${s}: answering, checking and moving on say and save the same, and the foot’s buttons keep their places`);
  }
  assert.ok(Object.keys(A.saved).some((k) => k.includes('/answers/')), 'answers were saved'); assert.match(A.foot.checked, /of \d+ right/);
  const exams = {}; for (const s of STYLES) exams[s] = await exam(s);
  for (const s of ['young', 'exam']) { const n = wrong.length; for (const k of Object.keys(exams.adult)) same(`${s}: an exam made before, ${k}`, k === 'saved' ? Object.entries(exams[s][k]) : exams[s][k], k === 'saved' ? Object.entries(exams.adult[k]) : exams.adult[k]); say(n, `${s}: an exam made before has the same foot, timer and Hand in`); }
  assert.deepEqual(wrong, [], wrong.join('\n\n')); assert.deepEqual(errors, []); ok('No page errors');
} finally { await browser.close(); server?.kill(); }
