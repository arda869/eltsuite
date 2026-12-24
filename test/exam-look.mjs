// How Exam Prep looks: the same part line, numbers and options on screen (light, dark, phone) and on
// paper (Cozy and Dense). Start Vite with test/vite.config.ts first, then: EXAM_BASE=http://localhost:5184 node test/exam-look.mjs
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { TASKS, seedExam } from './exam-lesson.mjs';

const BASE = process.env.EXAM_BASE || 'http://localhost:5184';
const browser = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH || undefined });
const errors = [];
const ok = (name) => console.log('PASS', name);
const ready = (p) => p.waitForFunction(() => window.__mockDone, null, { timeout: 180000 });

// Put in the page: the contrast of an element's words with what is behind them, and where things are.
const helpers = () => {
  const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgb = (c) => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); return [...cv.getImageData(0, 0, 1, 1).data]; };
  const lum = ([r, g, b]) => [r, g, b].map((v) => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0);
  window.contrast = (el) => {
    let bg = el, back = rgb(getComputedStyle(el).backgroundColor);
    while (back[3] < 255 && bg.parentElement) back = rgb(getComputedStyle(bg = bg.parentElement).backgroundColor);
    const [a, b] = [lum(rgb(getComputedStyle(el).color)), lum(back)].sort((x, y) => y - x);
    return (a + .05) / (b + .05);
  };
  window.at = (el) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
};

async function learner(viewport, dark) {
  const ctx = await browser.newContext({ viewport, colorScheme: 'light' });
  const t = await ctx.newPage(); t.on('pageerror', (e) => errors.push(e.message));
  await t.goto(BASE + '/dev.html?seed&as=teacher'); await ready(t);
  await t.waitForFunction(() => localStorage.getItem('mockdemo'));
  const id = await seedExam(t, await t.evaluate(() => JSON.parse(localStorage.mockdemo)), { exam: true });
  const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(BASE + '/dev.html?as=Mia'); await ready(p); await p.waitForFunction(() => sessionStorage.getItem('mockuid') !== 'teacher1');
  const go = async (n) => {
    await p.goto(`${BASE}/learn/${id}?task=x${n}`); await p.locator('.task-frame .task-title').waitFor({ timeout: 90000 });
    if (dark) await p.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
    await p.evaluate(helpers);
  };
  await go(1); await p.getByRole('button', { name: 'Start the exam' }).click({ timeout: 90000 }); await p.locator('.x-clock').waitFor({ timeout: 60000 });
  return { ctx, p, go };
}

try {
  for (const dark of [false, true]) {
    const { ctx, p, go } = await learner({ width: 1280, height: 900 }, dark), where = dark ? 'in dark mode' : 'on screen';
    await go(1); await p.locator('.x-clock').waitFor();
    const one = await p.evaluate(() => {
      const $ = (s) => document.querySelector(`.task-frame ${s}`), style = (s) => getComputedStyle($(s)), frame = at($('.frame-head')), clock = at($('.x-clock'));
      return {
        part: $('.x-part').innerText.replace(/\s+/g, ' ').trim(), label: contrast($('.x-part-n')), solid: style('.x-part-n').backgroundColor === style('.q-num').color,
        instruction: getComputedStyle($('.task-instr p') ?? $('.task-instr')).fontStyle, number: +style('.q-num').fontWeight, numberContrast: contrast($('.q-num')),
        rows: [...document.querySelectorAll('.stacked-choice')].map((c) => new Set([...c.querySelectorAll('.opt')].map((o) => Math.round(at(o).y))).size),
        passage: style('.tbox.s-paper p').fontFamily, questions: style('.stacked-choice .opt').fontFamily,
        clockRight: frame.r - clock.r, clockTop: clock.y - frame.y, listBelow: at($('.x-qlist')).y > at($('.frame-body')).y, listed: document.querySelectorAll('.x-q').length,
      };
    });
    assert.match(one.part, /^part 1 questions 1–8$/i); assert(one.solid, 'the label is a solid block of the class colour');
    assert(one.label >= 4.5 && one.numberContrast >= 4.5, `label ${one.label}, number ${one.numberContrast}`);
    assert.equal(one.instruction, 'italic'); assert(one.number >= 700, `question numbers are bold (${one.number})`);
    assert.deepEqual(one.rows, [1, 1, 1, 1], 'True, False, Not given stand in one row');
    assert.match(one.passage, /Fraunces/); assert.doesNotMatch(one.questions, /Fraunces/);
    assert(one.clockRight >= 0 && one.clockRight < 60 && one.clockTop < 60, 'the timer is top right'); assert(one.listBelow); assert.equal(one.listed, 8);
    ok(`The part line, bold numbers, one-row options, timer and question list ${where}`);

    await go(3); await p.locator('.pq-mm-opt').nth(1).click(); await p.locator('.mcq-q .opt').nth(1).click();
    const three = await p.evaluate(() => ({ match: contrast(document.querySelector('.pq-mm-opt.on')), letter: contrast(document.querySelector('.mcq-q .opt.on .letter')), done: [...document.querySelectorAll('.x-q.done')].map(contrast) }));
    assert(three.done.length >= 2); for (const c of [three.match, three.letter, ...three.done]) assert(c >= 4.5, `the chosen answer reads ${where}: ${JSON.stringify(three)}`);
    ok(`Chosen answers can be read ${where}`);

    await go(6);
    const card = await p.evaluate(() => { const c = document.querySelector('.cue-card'); return { words: [...c.querySelectorAll('p, li')].map(contrast), tilt: getComputedStyle(c).transform }; });
    assert(card.words.length > 4 && card.words.every((c) => c >= 4.5), `cue card ${card.words}`); assert.equal(card.tilt, 'none');
    ok(`The cue card can be read ${where}`);

    // Any class colour, light or dark: white (or, in the dark, ink) on it and the numbers in it still read.
    await go(1);
    for (const colour of ['#2f5fa8', '#7a4a86', '#1f3a2e', '#d9a13a', '#8fbf9a']) {
      const c = await p.evaluate(async (accent) => {
        const { strongAccent } = await import('/src/lib/lessonStyle.ts');
        for (const el of document.querySelectorAll('.lesson-shell')) { el.style.setProperty('--accent', accent); el.style.setProperty('--accent-strong', strongAccent(accent)); }
        return [contrast(document.querySelector('.x-part-n')), contrast(document.querySelector('.task-frame .q-num'))];
      }, colour);
      assert(c.every((v) => v >= 4.5), `${colour} ${where}: ${c}`);
    }
    ok(`Every class colour reads ${where}`);
    await ctx.close();
  }

  {
    const { ctx, p, go } = await learner({ width: 390, height: 844 });
    await go(1); const hand = p.getByRole('button', { name: 'Hand in the exam' }); await hand.waitFor();
    const f = await hand.evaluate((b) => ({ cut: b.scrollWidth > b.clientWidth + 1, one: at(b).h < 60, inside: at(b).r <= innerWidth && at(b).x >= 0, under: at(b).y >= at(document.querySelector('.x-qlist')).b - 6, listed: [...document.querySelectorAll('.x-q')].every((q) => at(q).r <= innerWidth) }));
    assert.deepEqual(f, { cut: false, one: true, inside: true, under: true, listed: true });
    await p.setViewportSize({ width: 844, height: 390 }); await go(4); await p.locator('.x-clock').waitFor();
    const side = await p.evaluate(() => { const c = at(document.querySelector('.x-clock')); return ['.x-part-qs', '.task-title', '.task-instr'].map((s) => at(document.querySelector('.task-frame ' + s))).every((r) => r.r <= c.x || r.y >= c.b || r.b <= c.y); });
    assert(side, 'nothing runs under the timer on a phone held sideways');
    ok('Phone, upright and sideways: the buttons are whole and nothing runs under the timer');
    await ctx.close();
  }

  const t = await browser.newPage(); await t.goto(BASE + '/dev.html?as=teacher'); await ready(t);
  for (const density of ['cozy', 'dense']) {
    const html = await t.evaluate(async ({ tasks, density }) => {
      const { flattenTask } = await import('/src/lib/worksheet.ts'), { worksheetHtml } = await import('/src/lib/worksheetHtml.ts');
      const words = (n) => n?.text ?? (n?.content ?? []).map(words).join('');
      return worksheetHtml('Gardens in the sky', tasks.map((x) => ({ kind: 'task', task: flattenTask({ ...x, instructions: x.instructions ?? words(x.instrDoc), content: { type: 'doc', content: x.content } }) })), { header: true, key: false, notes: false, marks: false, qr: false, density, lessonStyle: 'exam', paper: 'A4', accent: '#d98a5f', columns: density === 'dense' ? 2 : 1, media: {}, className: 'Demo class', level: 'B2', origin: location.origin });
    }, { tasks: TASKS, density });
    const p = await browser.newPage({ viewport: { width: 900, height: 1200 } }); await p.goto(BASE + '/dev.html'); await p.setContent(html); await p.waitForFunction(() => window.__laidOut, null, { timeout: 60000 }); await p.evaluate(helpers);
    const s = await p.evaluate(() => {
      const all = (q, from = document) => [...from.querySelectorAll(q)], live = all('.page .ex-n');
      return {
        parts: live.map((n) => n.textContent.trim()), label: live.map(contrast), number: all('.page .qn').map((n) => +getComputedStyle(n).fontWeight), columns: Math.max(...all('.page').map((x) => x.querySelectorAll('.col').length)),
        rows: all('.page .stack').filter((x) => x.children.length === 3).map((x) => new Set([...x.children].map((o) => Math.round(at(o).y))).size),
        over: all('.page').flatMap((page) => { const foot = at(page.querySelector('.foot')).y; return all('.unit', page).filter((u) => at(u).b > foot + 1 || at(u).r > at(page).r).map((u) => u.textContent.slice(0, 40)); }),
        list: all('.page .match .m-r').map((r) => getComputedStyle(r).borderLeftStyle), passage: getComputedStyle(all('.page .tbox.s-paper .tbox-body')[0]).columnCount,
      };
    });
    assert.deepEqual(s.parts, TASKS.map((_, i) => `Part ${i + 1}`), 'each part once, with the number it has on screen');
    assert(s.label.every((c) => c >= 4.5) && s.number.every((w) => w >= 700)); assert.equal(s.columns, 1, 'Exam Prep is one column, in Dense too');
    assert.deepEqual(s.rows, [1, 1, 1, 1]); assert.deepEqual(s.over, [], 'nothing runs into the foot or off the page');
    assert(s.list.length === 7 && s.list.every((b) => b === 'solid'), 'what to choose from is in a box'); assert.equal(s.passage, '2');
    ok(`On paper, ${density}: the same parts and numbers, one-row options, nothing split`); await p.close();
  }

  // Matching to people prints who the letters are, in every style; letters in the key as on the page;
  // black and white has no colour; three long options are a list, three short ones a row.
  const print = async (lessonStyle, more = {}) => {
    const html = await t.evaluate(async ({ lessonStyle, more }) => {
      const { flattenTask } = await import('/src/lib/worksheet.ts'), { worksheetHtml } = await import('/src/lib/worksheetHtml.ts');
      const mcq = (id, options) => ({ type: 'mcq', attrs: { id, prompt: 'What happened next?', options, correct: 1 } });
      const pq = (id, names) => ({ type: 'pq', attrs: { id, kind: 'matching', data: { options: ['A', 'B', 'C'], names, statements: [{ text: 'New homes will cost more.', answer: 1 }] } } });
      const content = [
        { type: 'match', attrs: { id: 'm', pairs: [{ left: 'a cliff', right: 'high rock beside the sea' }, { left: 'a flask', right: 'it keeps drinks hot' }], extras: [] } },
        mcq('long', ['She got a new job in another town.', 'She was invited to three different things.', 'She moved house again in the spring.']), mcq('short', ['one', 'two', 'three']),
        pq('names', ['a council officer', 'a builder', 'an engineer']), pq('letters', ['', '', '']) ];
      const task = flattenTask({ id: 'x', title: 'Roofs', instructions: 'Answer the questions.', content: { type: 'doc', content } }, lessonStyle);
      return worksheetHtml('Roofs', [{ kind: 'task', task }], { header: true, key: true, notes: false, marks: false, qr: false, density: 'cozy', lessonStyle, paper: 'A4', accent: '#d98a5f', columns: 1, media: {}, className: 'Demo class', level: 'B2', origin: location.origin, ...more });
    }, { lessonStyle, more });
    const p = await browser.newPage({ viewport: { width: 900, height: 1200 } }); await p.goto(BASE + '/dev.html'); await p.setContent(html); await p.waitForFunction(() => window.__laidOut, null, { timeout: 60000 }); await p.evaluate(helpers);
    const out = await p.evaluate(() => {
      const all = (q) => [...document.querySelectorAll('.page ' + q)], grey = (c) => { const [r, g, b] = c.match(/[\d.]+/g).map(Number); return Math.max(r, g, b) - Math.min(r, g, b) < 14; };
      const box = all('.callout.names')[0], [one] = all('.unit.task');
      return {
        names: all('.callout.names').map((b) => [...b.querySelectorAll('p')].map((l) => { const n = l.querySelector('.ml').textContent; return `${n} ${l.textContent.slice(n.length).trim()}`; })), line: box && getComputedStyle(box).borderTopStyle, plain: /Options:\s+A\s+B\s+C/.test(one.innerText),
        rows: all('.stack').filter((x) => x.children.length === 3).map((x) => new Set([...x.children].map((o) => Math.round(at(o).y))).size),
        page: all('.unit.task .match .ml').map((l) => l.innerText).join(''), key: all('.unit.key')[0].innerText.match(/1 (\w), 2 (\w)/)?.slice(1).sort().join(''),
        coloured: all('.unit *, .page .pn').filter((e) => { const c = getComputedStyle(e); return !grey(c.color) || (!/, 0\)$/.test(c.backgroundColor) && !grey(c.backgroundColor)); }).map((e) => e.className),
      };
    });
    await p.close(); return out;
  };
  for (const style of ['adult', 'young', 'exam']) {
    const s = await print(style);
    assert.deepEqual(s.names, [['A a council officer', 'B a builder', 'C an engineer']], style); assert.equal(s.line, 'solid', style); assert(s.plain, `${style}: letters with no names stay one line`);
    assert.equal(s.key, s.page, `${style}: the key writes the letters as the page does`); assert.equal(s.page, style === 'exam' ? 'AB' : 'ab');
    if (style === 'exam') assert.deepEqual(s.rows, [3, 1], 'three long options are a list, three short ones a row');
  }
  ok('On paper, matching names who the letters are, and the key’s letters are the page’s');
  assert.notEqual((await print('exam')).coloured.length, 0); assert.deepEqual((await print('exam', { mono: true })).coloured, []);
  ok('Black and white leaves no class colour in Exam Prep');

  assert.deepEqual(errors, []);
  console.log('All Exam Prep checks passed');
} finally { await browser.close(); }
