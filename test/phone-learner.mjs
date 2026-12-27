// A learner's phone: what fingers do (src/lib/touch.ts), and small faults put right. Real touches, by CDP.
// Journeys of test/smoke.mjs. PHONE_SHOTS=<folder> keeps pictures.
import assert from 'node:assert/strict';

const until = async (p, what, f, ms = 15000) => { let last; for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(120)) { last = await f().catch((e) => String(e)); if (last === true) return; } assert.fail(`${what}: ${JSON.stringify(last)}`); };
const pic = async (p, name) => { if (process.env.PHONE_SHOTS) { await p.waitForTimeout(350); await p.screenshot({ path: `${process.env.PHONE_SHOTS}/${name}.png` }); } };
const text = (t) => ({ type: 'paragraph', content: [{ type: 'text', text: t }] });
const line = (id, before, after) => ({ type: 'paragraph', content: [{ type: 'text', text: before }, { type: 'gap', attrs: { id, answers: [] } }, { type: 'text', text: after }] });
const hole = (id, before, after) => ({ type: 'paragraph', content: [{ type: 'text', text: before }, { type: 'dropgap', attrs: { id, answer: '' } }, { type: 'text', text: after }] });
const picture = (alt, ar) => ({ type: 'paragraph', content: [{ type: 'picture', attrs: { src: '/test/fixtures/import-shapes.jpg', size: 'm', alt, ...(ar ? { ar, crop: '0 0 1 1' } : {}) }, content: [] }] });
const TASKS = [
  ['gaps', 'Three gaps', [line('g1', 'She ', ' to Rome.'), line('g2', 'They ', ' home.'), line('g3', 'We ', ' tea.')], { g1: { kind: 'gap', answers: ['went'] }, g2: { kind: 'gap', answers: ['walked'] }, g3: { kind: 'gap', answers: ['had'] } }],
  ['pictures', 'Three pictures', [text('Look at these.'), picture('A hill'), picture('A tall tree', 0.4), picture('A lake', 2)]],
  ['words', 'Words to put in', [{ type: 'wordbank', attrs: { words: ['harbour', 'cliff', 'flask'] } }, hole('d1', 'Boats stay in the ', ' at night.'), hole('d2', 'A ', ' keeps tea hot.')], { d1: { kind: 'drop', answer: 'harbour' }, d2: { kind: 'drop', answer: 'flask' } }],
  ['columns', 'Two columns', [{ type: 'pq', attrs: { id: 'c1', kind: 'categorise', data: { cats: ['Land', 'Sea'], items: ['cliff', 'wave', 'field'] } } }], { c1: { kind: 'categorise', map: [0, 1, 0] } }],
  ['match', 'Match them', [{ type: 'match', attrs: { id: 'm1', left: ['put off', 'give up'], right: ['stop trying', 'do it later'] } }], { m1: { kind: 'match', map: [1, 0] } }],
  ['last', 'A long one', [...Array.from({ length: 30 }, (_, i) => text(`Line ${i + 1} of the text.`)), line('g9', 'The end is ', '.')], { g9: { kind: 'gap', answers: ['near'] } }],
];

/** A lesson of these tasks (or an exam of them), and a phone with a learner in it. */
export async function learner(s, BASE, { width = 390, height = 844, style = 'adult', exam = false, live = null, reduce = false, scale = process.env.PHONE_SHOTS ? 3 : 1, seed } = {}) {
  const { p, demo: d } = s, it = exam ? 'phone-exam' : 'phone-lesson';
  await p.evaluate(({ d, it, tasks, style, exam, live }) => {
    const fs = JSON.parse(localStorage.mockfs), at = `classes/${d.classId}/items/${it}`;
    fs[at] = { type: exam ? 'exam' : 'lesson', title: 'By the sea', order: 700, hidden: false, locked: false, mode: 'online', taskCount: tasks.length, createdAt: Date.now(), ...(exam ? { exam: { minutes: 30 } } : {}) };
    tasks.forEach(([id, title, content, key], i) => { fs[`${at}/tasks/${id}`] = { kind: 'task', title, instructions: 'Read and answer.', order: i, hidden: false, locked: false, content: { type: 'doc', content } }; if (key) fs[`${at}/tasks/${id}/private/key`] = key; });
    fs[`classes/${d.classId}`].lessonStyle = style;
    delete fs[`classes/${d.classId}/live/state`];
    if (live) fs[`classes/${d.classId}/live/state`] = { teaching: true, itemId: it, taskId: 'gaps', teacherName: 'Arda', picked: null, ...live };
    localStorage.mockfs = JSON.stringify(fs);
  }, { d, it, tasks: TASKS, style, exam, live });
  if (seed) await p.evaluate(seed);
  const kept = await p.evaluate(() => ({ ...localStorage }));
  const ctx = await s.ctx.browser().newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, reducedMotion: reduce ? 'reduce' : 'no-preference', deviceScaleFactor: scale });
  await ctx.addInitScript((l) => { if (!localStorage.copied) { for (const k in l) localStorage.setItem(k, l[k]); localStorage.copied = '1'; } }, kept);
  const f = await ctx.newPage();
  f.on('pageerror', (e) => s.errors.push('Phone: ' + e.message)); f.setDefaultTimeout(30000);
  await f.goto(`${BASE}/dev.html?as=Mia`); await f.waitForFunction(() => window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')));
  const cdp = await ctx.newCDPSession(f), send = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  /** Fingers, each from one place to another; `mid` before they are lifted. */
  const touch = async (paths, { ms = 160, n = 8, hold = 0, mid } = {}) => {
    const at = (k) => paths.map(([a, b], id) => ({ x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k, id }));
    await send('touchStart', at(0)); if (hold) await f.waitForTimeout(hold);
    for (let i = 1; i <= n; i++) { await send('touchMove', at(i / n)); await f.waitForTimeout(ms / n); }
    if (mid) await mid(); await send('touchEnd', []); await f.waitForTimeout(420);
  };
  const open = async (task) => { await f.goto(`${BASE}/learn/${it}?task=${task}`); await f.locator('.task-frame .task-title').waitFor(); await f.locator('.task-frame .task-body').waitFor(); await f.waitForTimeout(500); };
  const title = () => f.locator('.task-frame .task-title').innerText().then((t) => t.replace(/^\d+\s*/, ''));
  const middle = async (l) => { const b = await l.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  return { f, ctx, touch, open, title, middle, it, tap: (x, y) => f.touchscreen.tap(x, y), on: (what, want) => until(f, what, async () => (await title()) === want || (await title())) };
}
