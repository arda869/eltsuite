// A PDF learners answer on screen: the teacher puts boxes on its gaps, each learner writes on their own copy and
// hands it in, and the teacher sees who wrote what. Used by test/smoke.mjs.
import assert from 'node:assert/strict';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { known, openDoc, records, seedPdf, tool } from './pdf-edit-journey.mjs';

export const shot = async (p, n) => { if (process.env.SHOT_DIR) await p.screenshot({ path: `${process.env.SHOT_DIR}/${n}.png` }); };
/** A one-page worksheet with four sentences to complete, and a part to write in. `spots`: its gaps, in fractions of the page. */
export async function sheet() {
  const pdf = await PDFDocument.create(), page = pdf.addPage([595, 842]), sans = await pdf.embedFont(StandardFonts.HelveticaBold), serif = await pdf.embedFont(StandardFonts.TimesRoman), spots = [];
  const say = (t, x, y, size = 13, font = serif, ink = rgb(.14, .13, .12)) => { page.drawText(t, { x, y: 842 - y, size, font, color: ink }); return x + font.widthOfTextAtSize(t, size); };
  say('Unit 4', 48, 60, 9); say('Things I have done', 48, 84, 20, sans);
  page.drawLine({ start: { x: 48, y: 842 - 98 }, end: { x: 547, y: 842 - 98 }, thickness: 1, color: rgb(.5, .5, .5) });
  say('A   Complete the sentences. Use the present perfect.', 48, 130, 12, sans);
  const rows = [['I ', 0, ' never ', 1, ' sushi.   (eat)'], ['My brother ', 0, ' to Rome twice.   (go)'], ['We ', 1, ' our homework.   (finish)'], ['They ', 0, ' that film.   (see)']];
  rows.forEach((row, i) => {
    const y = 160 + i * 32; let x = say(String(i + 1), 48, y, 12, sans) + 16;
    for (const part of row) if (typeof part === 'string') x = say(part, x, y); else {
      const from = x, to = x + 100;
      // Lines and underscores: both are found.
      if (part) say('_'.repeat(Math.round(100 / serif.widthOfTextAtSize('_', 13))), from, y); else page.drawLine({ start: { x: from, y: 842 - y - 2 }, end: { x: to, y: 842 - y - 2 }, thickness: .8, color: rgb(.2, .2, .2) });
      spots.push({ x: (from + 50) / 595, y: (y - 4) / 842, w: 100 / 595 }); x = to + 2;
    }
  });
  say('B   Write about one thing you have done. When was it? Who were you with?', 48, 310, 12, sans);
  return { bytes: await pdf.save(), spots };
}
export const RIGHT = [['have'], ['eaten'], ['has been', 'has gone'], ['have finished'], ['have seen']];
/** The worksheet in the demo lesson, with or without its boxes. */
export async function seedSheet(p, demo, boxes = true) {
  const { bytes, spots } = await sheet();
  return p.evaluate(async ({ b64, spots, demo, boxes, RIGHT }) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), { saveClassPdf } = await import('/src/pdf/pdfData.ts'), { addTask } = await import('/src/lib/tasks.ts');
    const pages = [{ w: 595, h: 842 }], src = 'media:' + (await saveClassPdf(demo.classId, bytes, pages, 'Things I have done'));
    const gap = (i) => ({ type: 'pdfBox', attrs: { page: 0, x: spots[i].x - spots[i].w / 2, y: spots[i].y - .016, w: spots[i].w, h: .027, fs: 13 }, content: [{ type: 'paragraph', content: [{ type: 'gap', attrs: { id: 'pg' + i, answers: RIGHT[i] } }] }] });
    const content = !boxes ? [] : [...RIGHT.map((_, i) => gap(i)),
      { type: 'pdfBox', attrs: { page: 0, x: .08, y: .39, w: .84, h: .16, fs: 13 }, content: [{ type: 'writing', attrs: { id: 'pw', rich: false, model: 'ZEBRA model answer' } }] },
      { type: 'pdfBox', attrs: { page: 0, x: .6, y: .03, w: .3, fs: 11, key: true }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'GIRAFFE only for teachers' }] }] }];
    return addTask(demo.classId, demo.itemId, 1.5, 'task', { title: 'Things I have done', instructions: 'Complete the worksheet.', content: { type: 'doc', content: [{ type: 'pdfBlock', attrs: { src, pages, title: 'Things I have done', inLesson: true }, content }, { type: 'paragraph' }] } });
  }, { b64: Buffer.from(bytes).toString('base64'), spots, demo, boxes, RIGHT });
}

const editorBoxes = (p) => p.evaluate(() => [...document.querySelectorAll('.ProseMirror')].find((x) => x.querySelector('.pdf-box'))?.editor.getJSON().content[0].content.filter((b) => b.type === 'pdfBox') ?? []);
const stored = (p, demo, task) => p.evaluate(({ demo, task }) => { const f = JSON.parse(localStorage.getItem('mockfs')), at = `classes/${demo.classId}/items/${demo.itemId}/tasks/${task}`; return { task: f[at], key: f[at + '/private/key'], nodes: f[at + '/private/activities'] }; }, { demo, task });
const until = async (what, say) => { for (let i = 0; i < 60; i++) { if (await what()) return; await new Promise((r) => setTimeout(r, 250)); } assert.fail(say); };
const openTask = async (p, base, demo, task) => { await p.goto(`${base}/class/${demo.classId}/lesson/${demo.itemId}?task=${task}`); await p.locator('.pdf-page[data-drawn="1"]').first().waitFor({ timeout: 60000 }); };
const inside = async (outer, inner) => { const [a, b] = [await outer.boundingBox(), await inner.boundingBox()]; return b.x >= a.x - 1 && b.y >= a.y - 1 && b.x + b.width <= a.x + a.width + 1 && b.y + b.height <= a.y + a.height + 1; };

/** The teacher clicks a printed gap and it gets a box that fits it; dragging makes a tall box to write in. */
export async function boxesOnGaps(s, base) {
  const { p, demo } = s;
  await p.setViewportSize({ width: 1366, height: 1300 });
  const task = await seedSheet(p, demo, false), { spots } = await sheet();
  await openTask(p, base, demo, task);
  const page = p.locator('.pdf-pagewrap').first(), r = await page.boundingBox();
  const ask = async (name) => { await p.locator('.pdf-tb.q').click(); await p.getByRole('menuitem', { name }).first().click(); };
  for (const [i, word] of [[0, 'have'], [1, 'eaten']]) {
    await ask(/^Gap/); await p.mouse.click(r.x + spots[i].x * r.width, r.y + spots[i].y * r.height);
    await until(async () => (await editorBoxes(p)).length === i + 1, 'a box is on the page');
    await p.keyboard.type(word); await p.keyboard.press('Enter');
  }
  await ask(/writing|long/i);
  await p.mouse.move(r.x + .08 * r.width, r.y + .39 * r.height); await p.mouse.down(); await p.mouse.move(r.x + .5 * r.width, r.y + .5 * r.height, { steps: 4 }); await p.mouse.move(r.x + .92 * r.width, r.y + .55 * r.height, { steps: 4 }); await p.mouse.up();
  await until(async () => (await editorBoxes(p)).length === 3, 'the drawn box is on the page');
  const [one, two, tall] = (await editorBoxes(p)).map((b) => b.attrs);
  for (const [i, a] of [one, two].entries()) assert.ok(Math.abs(a.x + a.w / 2 - spots[i].x) < .02 && Math.abs(a.w - spots[i].w) < .03 && a.h < .035, `box ${i + 1} fits its gap: ${JSON.stringify(a)}`);
  assert.ok(Math.abs(tall.w - .84) < .02 && Math.abs(tall.h - .16) < .02, JSON.stringify(tall));
  await until(async () => JSON.stringify((await stored(p, demo, task)).key ?? {}).includes('eaten'), 'saved');
  assert.doesNotMatch(JSON.stringify((await stored(p, demo, task)).task), /eaten/, 'the answers are not in what learners are sent');
  await shot(p, 'pdf-answers-made');
  // The same share of the page at any width.
  const share = async () => { const [g, b] = [await page.boundingBox(), await p.locator('.pdf-box.is-answer').first().boundingBox()]; return b.height / g.height; }, wide = await share();
  await p.setViewportSize({ width: 1100, height: 1000 }); await p.waitForTimeout(500);
  assert.ok(Math.abs(await share() - wide) < .003, `the box keeps its share of the page: ${wide}, ${await share()}`);
  return s;
}

/** Two learners write on their own copies, one hands in, and the teacher sees who wrote what. */
export async function learnersOnPdf(s, base) {
  const { p, ctx, demo } = s;
  // Saved by an older page: the box only teachers see is still in the learners' copy, and moves when a teacher opens the lesson.
  const task = await seedSheet(p, demo);
  await p.evaluate(({ demo, task }) => { const f = JSON.parse(localStorage.getItem('mockfs')), at = `classes/${demo.classId}/items/${demo.itemId}/tasks/${task}`, nodes = f[at + '/private/activities'].nodes, go = (n) => { if (n.attrs?.sealed && nodes[n.attrs.sealed]) return nodes[n.attrs.sealed]; return n.content ? { ...n, content: n.content.map(go) } : n; }; f[at].content = go(f[at].content); f[at + '/private/activities'].nodes = {}; localStorage.setItem('mockfs', JSON.stringify(f)); }, { demo, task });
  assert.match(JSON.stringify((await stored(p, demo, task)).task), /GIRAFFE/);
  await openTask(p, base, demo, task);
  await until(async () => !/GIRAFFE/.test(JSON.stringify((await stored(p, demo, task)).task)), 'the box moved');
  const now = await stored(p, demo, task);
  assert.doesNotMatch(JSON.stringify(now.task), /GIRAFFE|ZEBRA|has gone/); assert.doesNotMatch(JSON.stringify(now.key), /GIRAFFE/); assert.match(JSON.stringify(now.nodes), /GIRAFFE/);
  await p.locator('.pdf-box', { hasText: 'GIRAFFE' }).waitFor();
  const learner = async (name) => {
    const q = await ctx.newPage(); await q.setViewportSize({ width: 1366, height: 1300 });
    await q.goto(`${base}/dev.html?as=${name}`); await q.waitForFunction(() => window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')), null, { timeout: 60000 });
    await q.goto(`${base}/learn/${demo.itemId}?task=${task}`); await q.locator('.pdf-ans-in').nth(5).waitFor({ timeout: 60000 });
    return q;
  };
  const seen = (q) => q.evaluate(() => document.body.innerText + [...document.querySelectorAll('input, textarea')].map((e) => e.value).join(' '));
  const mia = await learner('Mia'), f = mia.locator('.pdf-ans-in');
  assert.doesNotMatch(await seen(mia), /GIRAFFE|ZEBRA|has gone|have finished/);
  // With the keyboard alone, in the order of the page.
  await f.first().focus();
  for (const v of ['have', 'ate', 'has been', 'have finished', 'have seen']) { await mia.keyboard.type(v); await mia.keyboard.press('Tab'); }
  const long = 'I have been to Istanbul. It was last summer. '; await mia.keyboard.type(long);
  await mia.getByText('6 of 6 answered').waitFor();
  assert.equal(await mia.getByRole('button', { name: 'Hand in', exact: true }).count(), 1); assert.equal(await mia.getByRole('button', { name: 'Check answers' }).count(), 0);
  // Longer than its box: smaller first, then it scrolls. Nothing is outside the box.
  const size = () => f.nth(2).evaluate((e) => parseFloat(getComputedStyle(e).fontSize)), was = await size();
  await f.nth(2).fill('has been to that very old city with his family'); assert.ok(await size() < was && await size() > was * .7, 'a little smaller');
  assert.ok(await inside(mia.locator('.pdf-box.is-answer').nth(2), f.nth(2)));
  // Too long even for that: it is shown whole over the page, and goes back when it fits again.
  const whole = (at) => at.evaluate((e) => e.scrollWidth <= e.clientWidth + 1 && e.scrollHeight <= e.clientHeight + 1);
  await f.nth(2).fill('has been to that very old city with his family and two friends'); assert.ok(await whole(f.nth(2)), 'a long answer is never cut off'); await shot(mia, 'pdf-answers-long');
  await f.nth(2).fill('has been'); assert.ok(await inside(mia.locator('.pdf-box.is-answer').nth(2), f.nth(2)), 'a short one is in its box again');
  await shot(mia, 'pdf-answers-learner');
  // On a phone the page fits the lesson, a box that is pressed is large enough to write in, and the screen itself doesn't move sideways.
  await mia.setViewportSize({ width: 390, height: 800 }); await mia.waitForTimeout(600);
  assert.ok(await mia.locator('.pdf-box').evaluateAll((l) => l.every((b) => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; })), 'every box is on the screen');
  await f.first().click(); await until(async () => (await f.first().boundingBox()).height >= 17 && await f.first().evaluate((x) => parseFloat(getComputedStyle(x).fontSize) * x.getBoundingClientRect().width / x.offsetWidth >= 15.9), 'a box that is pressed is large enough'); assert.ok(await mia.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)); await shot(mia, 'pdf-answers-phone');
  await mia.setViewportSize({ width: 1366, height: 1300 });
  // Saved while she types: it is there when she comes back. Leo's copy is his own.
  await mia.waitForTimeout(2500); await mia.reload(); await f.nth(5).waitFor({ timeout: 60000 }); await until(async () => (await f.nth(5).inputValue()) === long, 'her writing is there again');
  const leo = await learner('Leo'); assert.doesNotMatch(await seen(leo), /Istanbul/); await leo.locator('.pdf-ans-in').first().fill('has'); await leo.waitForTimeout(2500);
  await mia.bringToFront(); await mia.getByRole('button', { name: 'Hand in', exact: true }).click();
  await mia.getByText('your teacher has your writing').waitFor({ timeout: 30000 });
  assert.equal(await mia.locator('.pdf-ans-said .tick').count(), 4); await mia.locator('.pdf-ans-said .ans.wrong', { hasText: 'ate' }).waitFor(); assert.match(await seen(mia), /eaten/);
  assert.doesNotMatch(await seen(mia), /GIRAFFE/); await shot(mia, 'pdf-answers-handed-in');
  // The teacher: the two learners in the list, and Mia's own page.
  await p.bringToFront(); await p.setViewportSize({ width: 1366, height: 1000 }); await openTask(p, base, demo, task);
  await p.getByRole('button', { name: /Teach live/ }).first().click();
  await p.getByText('To mark').first().waitFor({ timeout: 30000 });
  await p.locator('.task-list').getByText('Mia', { exact: true }).first().click();
  await p.locator('.pdf-box', { hasText: 'Istanbul' }).or(p.locator('textarea.pdf-ans-in').filter({ visible: true })).first().waitFor();
  await until(async () => /Istanbul/.test(await seen(p)), 'the teacher reads her writing on the page'); await shot(p, 'pdf-answers-teacher');
  await p.locator('.task-list').getByText('Leo', { exact: true }).first().click(); await until(async () => !/Istanbul/.test(await seen(p)), 'and Leo’s page is his');
  // A long wrong answer, marked: his words and the right ones are both read in full.
  await leo.bringToFront(); const g = leo.locator('.pdf-ans-in');
  for (const [i, v] of ['have', 'been eating too much of it lately', 'has been', 'have finished', 'have seen', 'I have been to Rome.'].entries()) await g.nth(i).fill(v);
  await leo.getByRole('button', { name: 'Hand in', exact: true }).click(); await leo.getByText('your teacher has your writing').waitFor({ timeout: 30000 });
  const said = leo.locator('.pdf-ans-said', { hasText: 'lately' }); await said.waitFor(); await shot(leo, 'pdf-answers-long-marked');
  assert.ok(await said.evaluate((e) => { const b = e.getBoundingClientRect(); return [...e.children].every((c) => { const r = c.getBoundingClientRect(); return c.scrollWidth <= c.clientWidth + 1 && r.left >= b.left - 1 && r.right <= b.right + 1 && r.bottom <= b.bottom + 1; }); }), 'a marked answer is whole');
  return s;
}

/** The teacher's gaps in a PDF's words: in a lesson they are boxes to write in, and the words are nowhere in its file. */
export async function gapsToLesson(s, base) {
  const { p, demo } = s;
  await p.setViewportSize({ width: 1440, height: 900 });
  const id = await seedPdf(p, 'worksheet', 'My worksheet');
  await openDoc(p, base, id); await tool(p, 'Make gaps').click();
  await tool(p, 'Make a gap: station').first().click({ timeout: 60000 });
  await until(async () => (await records(p, id)).some((e) => e.gaps?.length), 'the gap is saved');
  await tool(p, 'Copies for learners').click(); await p.locator('.cps canvas[data-drawn]').nth(1).waitFor({ timeout: 60000 });
  await p.locator('.pds-side').getByRole('button', { name: 'Add to a class' }).click();
  const win = p.getByRole('dialog', { name: 'Add to a class' }); await win.getByRole('radio', { name: 'In a lesson' }).click(); assert.equal(await win.getByLabel('Task title').inputValue(), 'My worksheet');
  await win.getByRole('button', { name: 'Class', exact: true }).click(); await p.getByRole('option').filter({ hasText: 'Demo class' }).click();
  await win.getByRole('radio', { name: /^Present perfect: experiences/ }).click(); await win.getByRole('button', { name: 'Add to lesson', exact: true }).click();
  await p.getByText('Added to “Present perfect: experiences”.').waitFor({ timeout: 60000 });
  const task = await p.evaluate(({ classId }) => Object.entries(JSON.parse(localStorage.mockfs)).find(([k, v]) => k.startsWith(`classes/${classId}/items/`) && k.includes('/tasks/') && v.title === 'My worksheet')[0].split('/').pop(), demo);
  await openTask(p, base, demo, task);
  const boxes = await editorBoxes(p); assert.equal(boxes.length, 1); assert.deepEqual(boxes[0].content[0].content[0].attrs.answers, ['station']); assert.ok(boxes[0].attrs.h > 0);
  assert.doesNotMatch(JSON.stringify((await stored(p, demo, task)).task), /station/);
  await shot(p, 'pdf-answers-from-gaps');
  return known(s);
}
