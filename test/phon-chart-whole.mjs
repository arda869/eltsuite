// The phonemic chart is never cut on paper: whole in Cozy and Dense, on A4, Letter and A5, in every lesson style, in the
// print (and so the PDF) and in the Paper view. Run against the test server: BASE_URL. SHOTS=<folder> keeps pictures.
import { chromium } from 'playwright';
import { demoReady } from './demo-ready.mjs';
const B = process.env.BASE_URL || 'http://127.0.0.1:5199', SHOTS = process.env.SHOTS;
const words = (t) => ({ type: 'paragraph', content: [{ type: 'text', text: t }] });
const long = Array.from({ length: 14 }, () => 'Listen to the sound, say the word and write one more word with the same sound in it.').join(' ');
const chart = (part = 'all', accent = 'RP') => ({ type: 'paragraph', content: [{ type: 'phonChart', attrs: { accent, part, by: '' } }] });
const CASES = { alone: [chart()], 'after words': [words(long), chart(), words('Now say them.')], 'in a line': [{ type: 'paragraph', content: [{ type: 'text', text: 'Look: ' }, ...chart('all', 'GA').content, { type: 'text', text: ' and say.' }] }], parts: [chart('vowels'), chart('diphs'), chart('cons')] };
const COUNT = { alone: [44], 'after words': [44], 'in a line': [40], parts: [12, 8, 24] };
/** Every chart on a sheet: its tiles, whether a row is cut, and whether it and its words stay where they belong. */
const look = () => [...document.querySelectorAll('.page .ph-chart')].map((c) => {
  const r = c.getBoundingClientRect(), col = c.closest('.col').getBoundingClientRect(), tiles = [...c.querySelectorAll('.ph-tile')];
  return { tiles: tiles.length, rows: [...c.querySelectorAll('.ph-row')].map((x) => x.children.length), empty: tiles.filter((t) => !t.textContent.trim()).length, down: Math.round(r.bottom - col.bottom), right: Math.round(Math.max(r.right, ...tiles.map((t) => t.getBoundingClientRect().right)) - col.right),
    tight: tiles.filter((t) => t.querySelector('.ph-ex').scrollWidth > t.clientWidth + 1 || [...t.querySelector('.ph-ex').children].some((x) => x.getBoundingClientRect().right > t.getBoundingClientRect().right + 0.5)).map((t) => t.textContent) };
});
let bad = 0;
/** What a page that never opened is doing: the line it is busy on (asked twice), or what stands on it. */
async function stuck(p, cdp) {
  const at = async () => { const hit = new Promise((r) => cdp.once('Debugger.paused', (e) => r(e.callFrames.slice(0, 12).map((f) => `${f.functionName || '(no name)'} ${f.url.split('/').slice(-2).join('/')}:${f.location.lineNumber + 1}`).join(' < ')))); await cdp.send('Debugger.pause').catch(() => {}); const got = await Promise.race([hit, new Promise((r) => setTimeout(() => r(''), 4000))]); await cdp.send('Debugger.resume').catch(() => {}); return got; };
  const one = await at(); await new Promise((r) => setTimeout(r, 1500)); const two = await at();
  const shown = await Promise.race([p.evaluate(() => `${document.readyState}, ${performance.getEntriesByType('resource').length} files, “${document.body?.innerText.slice(0, 300) ?? 'no page'}”`).catch((e) => e.message.slice(0, 200)), new Promise((r) => setTimeout(() => r('the page doesn’t answer'), 5000))]);
  return `Busy on: ${one || 'nothing'} || then: ${two || 'nothing'}. On the page: ${shown}`;
}
const say = (ok, name, why) => { if (!ok) bad++; if (!ok || process.env.ALL) console.log(ok ? '✓' : '✗', name, ok ? '' : why); };
function watch(p) { const l = []; p.on('pageerror', (e) => l.push(e.message)); p.on('response', (r) => r.status() >= 400 && l.push(`${r.status()} ${r.url()}`)); return l; }
const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 1500, height: 1000 } }), t = await c.newPage(), wrong = watch(t), demo = await demoReady(t, B + '/dev.html?seed&as=teacher');
const cdp = await c.newCDPSession(t); await cdp.send('Debugger.enable');
const sheet = (content, opts) => t.evaluate(async ({ content, opts }) => {
  const { flattenTask } = await import('/src/lib/worksheet.ts'), { worksheetHtml } = await import('/src/lib/worksheetHtml.ts');
  const task = (id, content) => ({ kind: 'task', task: flattenTask({ id, title: '', instructions: 'Say the sounds.', content: { type: 'doc', content } }, opts.lessonStyle) });
  return worksheetHtml('Sounds', [task('a', [{ type: 'paragraph', content: [{ type: 'text', text: 'Look at these words first.' }] }]), task('x', content)], { header: true, key: false, ...opts });
}, { content, opts });
const open = async (html) => { const o = await c.newPage(); await o.setViewportSize({ width: 900, height: 1200 }); await o.setContent(html, { waitUntil: 'domcontentloaded' }); await o.waitForFunction(() => window.__laidOut, null, { timeout: 60000 }); return o; };
const WAYS = [['cozy', 1], ['cozy', 2], ['dense', 2]];
for (const style of ['adult', 'young', 'exam']) for (const paper of ['A4', 'Letter', 'A5']) for (const [density, columns] of WAYS) for (const [name, content] of Object.entries(CASES)) {
  const o = await open(await sheet(content, { paper, density, columns, lessonStyle: style })), got = await o.evaluate(look), at = `${style}, ${paper}, ${density}, ${columns} column${columns > 1 ? 's' : ''}, ${name}`;
  say(got.length === COUNT[name].length && got.every((g, i) => COUNT[name][i] === g.tiles && !g.empty && g.down <= 1 && g.right <= 1 && !g.tight.length), at, JSON.stringify(got));
  // The PDF is these pages: one of its pages for each.
  if (name === 'after words') { const pdf = (await o.pdf({ preferCSSPageSize: true, printBackground: true })).toString('latin1').match(/\/Type\s*\/Page\b(?!s)/g)?.length, pages = await o.locator('.page').count(); say(pdf === pages, at + ', PDF', `${pdf} pages in the PDF, ${pages} on the sheet`); }
  if (SHOTS) await o.screenshot({ path: `${SHOTS}/${style}-${paper}-${density}${columns}-${name.replace(/ /g, '-')}.png`, fullPage: true });
  await o.close();
}
// Taller than a page (the tiles are made so here): it goes on between two rows, and every sound is there once, in order.
for (const [density, columns] of WAYS) for (const name of ['alone', 'in a line']) {
  const o = await open((await sheet(CASES[name], { paper: 'A4', density, columns, lessonStyle: 'adult' })).replace('</head>', '<style>.ph-chart .ph-tile.ph-tile.ph-tile.ph-tile { min-height: 190px !important; }</style></head>')), got = await o.evaluate(look);
  const whole = await o.evaluate(() => [...document.querySelectorAll('.page .ph-tile')].map((x) => x.textContent).join());
  say(got.length > 1 && got.flatMap((g) => g.rows).join() === (name === 'alone' ? '4,4,4,2,3,3,8,8,8' : '4,4,3,1,2,2,8,8,8') && got.every((g) => !g.empty && g.down <= 1 && g.rows.length) && new Set(whole.split(',')).size === got.reduce((n, g) => n + g.tiles, 0), `taller than a page, ${density}, ${columns}, ${name}`, JSON.stringify(got));
  if (SHOTS) await o.screenshot({ path: `${SHOTS}/tall-${density}${columns}-${name.replace(/ /g, '-')}.png`, fullPage: true });
  await o.close();
}
// The Paper view: the chart stands between the top and the foot of one page, whatever stands above it.
for (const style of ['adult', 'young', 'exam']) for (const density of ['cozy', 'dense']) for (const lines of [1, 9, 18]) {
  await t.goto(B + '/dev.html?as=teacher'); await t.waitForFunction(() => window.__mockDone); await t.waitForLoadState('networkidle');
  const id = await t.evaluate(({ cls, style, density, lines, content, long }) => {
    const fs = JSON.parse(localStorage.mockfs), id = 'chart-lesson', root = `classes/${cls}/items/${id}`;
    for (const k of Object.keys(fs)) if (k.startsWith(root)) delete fs[k];
    fs[`classes/${cls}`].lessonStyle = style;
    fs[root] = { type: 'lesson', title: 'Sounds', order: 641, hidden: false, locked: false, mode: 'online', density, taskCount: 2, createdAt: Date.now() };
    const p = (text) => ({ type: 'paragraph', content: [{ type: 'text', text }] }), one = (i, content) => ({ kind: 'task', title: 'Task ' + i, instructions: 'Say the sounds.', order: i, hidden: false, locked: false, content: { type: 'doc', content } });
    fs[root + '/tasks/one'] = one(0, Array.from({ length: lines }, () => p(long.slice(0, 260))));
    fs[root + '/tasks/two'] = one(1, content);
    localStorage.mockfs = JSON.stringify(fs);
    return id;
  }, { cls: demo.classId, style, density, lines, long, content: [words('Say these words.'), chart(), words('Now say them again.')] });
  const at = `${B}/class/${demo.classId}/lesson/${id}`, before = wrong.length;
  await t.goto(at);
  // A busy test server now and then fails to hand over the app's first file; then nothing starts, and the page is asked for again.
  await Promise.race([t.locator('.task-list').first().waitFor({ timeout: 120000 }).catch(() => {}), t.waitForTimeout(15000)]);
  if (wrong.slice(before).some((w) => /Failed to fetch dynamically imported module: \S+\/src\/main\.tsx/.test(w))) await t.goto(at);
  await t.locator('.task-list').first().waitFor({ timeout: 120000 }).catch(async (e) => { throw Error(`${style}, ${density}, ${lines} lines, ${t.url()} never opened. ${wrong.slice(-5).join(' | ')} ${await stuck(t, cdp)}`, { cause: e }); }); // the first lesson is slow to open on a busy machine
  await t.evaluate(() => (localStorage.setItem('ll.sheetView', '1'), window.dispatchEvent(new CustomEvent('elt:lesson-view', { detail: 'paper' }))));
  await t.locator('.sh-block .ph-chart').first().waitFor({ state: 'attached' }); await t.waitForTimeout(1200);
  const got = await t.evaluate(() => {
    const charts = [...document.querySelectorAll('.sh-block .sh-hit > div')].flatMap((x) => [...(x.shadowRoot?.querySelectorAll('.ph-chart') ?? [])]), papers = [...document.querySelectorAll('.sh-sheet')].map((x) => x.getBoundingClientRect());
    return charts.map((c) => { const r = c.getBoundingClientRect(), pg = papers.find((x) => r.top >= x.top && r.top < x.bottom), mm = pg ? pg.height / 297 : 1; return { tiles: c.querySelectorAll('.ph-tile').length, page: pg ? papers.indexOf(pg) + 1 : 0, foot: pg ? Math.round((pg.bottom - r.bottom) / mm) : null, side: pg ? Math.round((pg.right - r.right) / mm) : null }; });
  });
  say(got.length === 1 && got[0].tiles === 44 && got[0].foot >= 13 && got[0].side >= 10, `Paper view, ${style}, ${density}, ${lines} above`, JSON.stringify(got));
  if (SHOTS) await t.screenshot({ path: `${SHOTS}/view-${style}-${density}-${lines}.png` });
}
await b.close();
console.log(bad ? `${bad} phonemic charts are cut or don’t fit on paper.` : 'The phonemic chart stays whole on paper.'); process.exitCode = bad ? 1 : 0;
