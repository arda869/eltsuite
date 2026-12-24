// File › Download › PowerPoint…: the window shows the slides, its choices change them, and the file it makes holds
// what the window shows. For a class lesson, an online lesson and a lesson file of the teacher's own.
// Start test/vite.config.ts (npm run smoke:server) and set BASE_URL. SHOTS=<folder> also saves pictures.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { strFromU8, unzipSync } from 'fflate';

const base = process.env.BASE_URL ?? 'http://localhost:5197', shots = process.env.SHOTS;
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1280, height: 860 }, acceptDownloads: true, reducedMotion: 'reduce' });
const page = await context.newPage(), errors = [], out = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('request', (r) => { if (!/^(data|blob|about):/.test(r.url()) && !r.url().startsWith(base)) out.push(r.url()); });
const say = (line) => console.log('ok ' + line);
const win = page.locator('dialog, [role=dialog]').filter({ has: page.getByRole('heading', { name: 'PowerPoint' }) }).last();
const shot = async (name) => { if (shots) await page.screenshot({ path: `${shots}/${name}.png` }); };

async function openWindow(address) {
  await page.goto(base + address);
  await page.getByRole('menuitem', { name: 'File', exact: true }).click();
  await page.locator('.document-menu-popup').getByRole('menuitem', { name: 'Download' }).first().click();
  await page.getByRole('menuitem', { name: 'PowerPoint…' }).click();
  await page.locator('.sld').first().waitFor({ timeout: 60000 });
}
async function download() {
  const [file] = await Promise.all([page.waitForEvent('download'), win.getByRole('button', { name: 'Download' }).click()]);
  const zip = unzipSync(new Uint8Array(readFileSync(await file.path()))), names = Object.keys(zip);
  const said = (kind) => names.filter((n) => new RegExp(`^ppt/${kind}/[a-zA-Z]+\\d+\\.xml$`).test(n)).sort((a, b) => parseInt(a.replace(/\D/g, '')) - parseInt(b.replace(/\D/g, ''))).map((n) => [...strFromU8(zip[n]).matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => m[1]).join(' ').replace(/\u00a0/g, ' '));
  return { name: file.suggestedFilename(), names, zip, slides: said('slides'), notes: said('notesSlides') };
}
const shown = () => page.locator('.sld').count();

try {
  await page.goto(base + '/dev.html?seed&as=teacher', { timeout: 120000 });
  await page.waitForFunction(() => window.__mockDone && localStorage.mockdemo, null, { timeout: 180000 });
  const { classId } = await page.evaluate(() => JSON.parse(localStorage.mockdemo));
  // One more task that only works in a live lesson, to be named in the window.
  const item = await page.evaluate(async (c) => (await import('/test/lesson-slides-seed.ts')).seedSlidesLesson(c, 'class', [{ id: 'rl9', kind: 'task', title: 'Your ideas', instructions: 'Post one idea.', content: { type: 'doc', content: [{ type: 'board', attrs: { id: 'bd1', prompt: 'What would you sell?' } }] } }]), classId);
  await openWindow(`/class/${classId}/lesson/${item}?as=teacher`);

  // The window: the first choices, one size whatever is chosen, and what it says is left out.
  assert.equal(await win.getByRole('radio', { name: /On their own slide/ }).isChecked(), true);
  assert.equal(await win.getByRole('checkbox', { name: /Teacher’s notes/ }).isChecked(), true);
  assert.match(await win.locator('.sld-left').innerText(), /Message board, in “Your ideas”/);
  const size = async () => { const b = await win.boundingBox(); return [Math.round(b.width), Math.round(b.height)]; };
  const before = await size(), all = await shown();
  await shot('window');
  assert.match(await page.locator('.prv-at').innerText(), new RegExp(`Slide 1 of ${all}`));
  await page.getByRole('button', { name: 'Next slide' }).click();
  await page.waitForFunction(() => /Slide 2 of/.test(document.querySelector('.prv-at').textContent));
  say('the window shows every slide and says what is left out');

  const first = await download();
  assert.equal(first.name, 'The street that wakes up at nine.pptx');
  assert.equal(first.slides.length, all);
  assert.match(first.slides[0], /The street that\s*wakes up at nine/);
  // The slides are the lesson's card: its page and card, the task's title and its instruction in the class colour.
  const card = await page.evaluate(() => { const s = document.querySelectorAll('.sld')[2], words = [...s.querySelectorAll('text')], fill = (t) => words.find((e) => e.textContent === t)?.getAttribute('fill'); return { boxes: s.querySelectorAll('rect').length, title: words.map((e) => e.textContent).join(' ').startsWith('The picture'), instr: fill('Look') }; });
  assert.ok(card.boxes >= 2 && card.title, 'a card with the task’s title');
  assert.equal(card.instr, '#975f40', 'the instruction is in the class colour');
  assert.match(first.slides.join('\n'), /have you known/);
  assert.match(first.notes.join('\n'), /Two minutes in pairs/);
  assert.match(first.notes.join('\n'), /Two bowls of soup/);
  assert.ok(first.names.some((n) => /media.*\.wav$/.test(n) && first.zip[n].length > 1000), 'the recording is inside, whole');
  assert.ok(first.names.filter((n) => /media.*\.png$/.test(n)).length >= 3, 'the cover, the picture and the board are inside');
  say('the file holds the slides, the notes, the recording and the pictures');

  await win.getByRole('radio', { name: /In the speaker notes/ }).check();
  await page.waitForFunction((n) => document.querySelectorAll('.sld').length < n, all);
  const fewer = await shown(), notes = await download();
  assert.equal(notes.slides.length, fewer);
  assert.ok(!/have you known/.test(notes.slides.join('\n')) && /have you known/.test(notes.notes.join('\n')));
  await win.getByRole('radio', { name: 'Leave out' }).check();
  await win.getByRole('checkbox', { name: /Teacher’s notes/ }).uncheck();
  await win.getByRole('radio', { name: 'B', exact: true }).or(win.getByRole('button', { name: 'B', exact: true })).first().click();
  await page.waitForFunction((n) => document.querySelectorAll('.sld').length === n, fewer - 1);
  const none = await download();
  assert.ok(!/have you known/.test([...none.slides, ...none.notes].join('\n')));
  assert.ok(!/Two minutes in pairs/.test(none.notes.join('\n')));
  assert.ok(/The market opens at nine/.test(none.slides.join('\n')) && !/The last bus leaves at 11\.40/.test(none.slides.join('\n')));
  assert.deepEqual(await size(), before, 'the window keeps its size');
  say('answers, notes and versions are as chosen');

  // An online lesson has the same row.
  await page.evaluate(async ([c, i]) => { const { doc, updateDoc } = await import('/test/mock/firestore.ts'); await updateDoc(doc({}, 'classes', c, 'items', i), { mode: 'online' }); }, [classId, item]);
  await openWindow(`/class/${classId}/lesson/${item}?as=teacher`);
  assert.equal(await shown(), all);
  say('an online lesson too');

  const file = await page.evaluate(async (c) => (await import('/test/lesson-slides-seed.ts')).seedSlidesLesson(c, 'file'), classId);
  await openWindow(`/doc/${file}?as=teacher`);
  const own = await download();
  assert.equal(own.name, 'The street that wakes up at nine.pptx');
  assert.match(own.slides.join('\n'), /What happens to Mill Lane/);
  say('a lesson file of your own');

  // A lesson with nothing in it says how to fill it.
  await page.evaluate(async (c) => { const { doc, setDoc } = await import('/test/mock/firestore.ts'); await setDoc(doc({}, 'classes', c, 'items', 'emptyone'), { type: 'lesson', title: 'Nothing yet', order: 520, hidden: false, locked: false, mode: 'f2f', createdAt: Date.now() }); }, classId);
  await page.goto(`${base}/class/${classId}/lesson/emptyone?as=teacher`);
  await page.getByRole('menuitem', { name: 'File', exact: true }).click();
  await page.locator('.document-menu-popup').getByRole('menuitem', { name: 'Download' }).first().click();
  await page.getByRole('menuitem', { name: 'PowerPoint…' }).click();
  await page.getByText('This lesson has no tasks yet.').waitFor();
  say('an empty lesson says what to do');

  assert.deepEqual(out.filter((u) => !/fonts\.g|firebase|googleapis|localhost/.test(u)), [], 'nothing is sent anywhere');
  assert.deepEqual(errors, []);
  console.log('All good.');
} catch (e) {
  await shot('failed');
  console.error(e);
  process.exitCode = 1;
} finally {
  await browser.close();
}
