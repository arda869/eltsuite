// The Resource Hub's worksheet pictures and teacher's notes are the print itself, in the mock app: every small
// picture (the Hub, search, the signed-out shelf and activity page, and the ones publishing saves) is compared,
// point by point, with page 1 of the PDF. The notes on screen are the same document as the printed notes, fit
// a phone, and never reach learners.
//   node test/hub-pages-ui.mjs                                       starts its own mock app
//   BASE=http://127.0.0.1:5305 SHOTS=dir node test/hub-pages-ui.mjs  uses a running one and saves pictures
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';

const port = Number(process.env.HUB_PAGES_PORT || 5296);
const base = process.env.BASE || `http://127.0.0.1:${port}`;
const shots = process.env.SHOTS || '';
const server = process.env.BASE ? null : spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { stdio: 'ignore' });
const axeSource = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const errors = [];
let browser, checks = 0;
const pass = name => { checks++; console.log('PASS', name); };
const axe = async (page, selector, what) => {
  if (!(await page.evaluate(() => !!window.axe))) await page.addScriptTag({ content: axeSource });
  const violations = await page.evaluate(async scope => (await window.axe.run(scope, { runOnly: ['wcag2a', 'wcag2aa'] })).violations.map(v => ({ id: v.id, targets: v.nodes.slice(0, 3).map(n => n.target) })), selector);
  assert.deepEqual(violations, [], `${what}: accessibility`);
};
/** How far two pictures of a page are apart, in the page: the share of points that are clearly different. */
const apart = (page, one, two) => page.evaluate(async ([one, two]) => {
  // A little soft, so sharpness doesn’t count but a line half a millimetre away does.
  const W = 794, H = 1123;
  const points = async src => {
    const image = new Image(); image.src = src; await image.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H }), c = canvas.getContext('2d');
    c.imageSmoothingQuality = 'high'; c.fillStyle = '#fff'; c.fillRect(0, 0, W, H); c.filter = 'blur(2px)'; c.drawImage(image, 0, 0, W, H);
    const d = c.getImageData(0, 0, W, H).data;
    return { d, ratio: image.naturalHeight / image.naturalWidth };
  };
  const [a, b] = await Promise.all([points(one), points(two)]);
  let far = 0;
  for (let i = 0; i < a.d.length; i += 4) if (Math.max(Math.abs(a.d[i] - b.d[i]), Math.abs(a.d[i + 1] - b.d[i + 1]), Math.abs(a.d[i + 2] - b.d[i + 2])) > 25) far++;
  return { far: far / (W * H), ratio: Math.abs(a.ratio - b.ratio) };
}, [one, two]);
const SAME = 0.003; // the same page is about 0.0001; one whose lines moved by half a millimetre is about 0.03
const same = async (page, picture, printed, what) => {
  const { far, ratio } = await apart(page, picture, printed);
  if (process.env.VERBOSE) console.log(what, far.toFixed(5), ratio.toFixed(4));
  if (shots) for (const [name, src] of [['picture', picture], ['printed', printed]]) await writeFile(`${shots}/${what.replace(/[^a-z]+/gi, '-')}.${name}`, Buffer.from(src.split(',')[1], 'base64'));
  assert.ok(far < SAME && ratio < 0.01, `${what}: the picture is not the printed page (${(far * 100).toFixed(2)}% of it differs)`);
};
const text = html => html.replace(/\s+/g, ' ');

try {
  if (server) for (let i = 0; i < 120; i++) { if (await fetch(base + '/dev.html').then(r => r.ok, () => false)) break; await new Promise(done => setTimeout(done, 500)); }
  browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 950 }, deviceScaleFactor: 2 });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(`${base}/dev.html?seed&as=teacher`);
  await page.waitForFunction(() => window.__mockDone && !!localStorage.mockdemo, null, { timeout: 180000 });
  await page.waitForLoadState('networkidle');
  await page.evaluate(async () => (await import('/test/hub-pages-seed.ts')).seedPreparedHub());

  // Page 1 of each activity's PDF, and the pictures publishing saves, made with the app's own code.
  const TITLES = ['What would you do?', 'Have you ever? Snakes and ladders', 'When can we meet?', 'Expressing opinions'];
  const editions = await page.evaluate(async titles => {
    const [{ publishedResourceToActivity }, { makeResourceLessonPdf, learnerSheetHtml, teacherSheetHtml }, { collectionFor }, { savePagePictures }, { openPdf }] = await Promise.all([
      import('/src/resourceHub/usePublishedHubResources.ts'), import('/src/resourceHub/ResourceLessonPdf.ts'), import('/src/resourceHub/catalog.ts'), import('/src/resourceHub/hubPages.ts'), import('/src/pdf/pdfData.ts')]);
    const store = JSON.parse(localStorage.mockfs), out = [];
    for (const title of titles) {
      const edition = Object.entries(store).filter(([path]) => /^resourceHubPublished\/[^/]+$/.test(path)).map(([, data]) => data).find(data => data.title === title);
      const activity = publishedResourceToActivity(edition), collection = collectionFor(edition.collectionId);
      const learners = edition.sections.filter(section => section.audience === 'learner').map(section => section.id), teachers = edition.sections.filter(section => section.audience === 'teacher').map(section => section.id);
      const pdf = await openPdf(await makeResourceLessonPdf({ activity, collection, learnerIds: learners, teacherIds: [], copies: 1, paper: 'a4', colour: 'colour' }));
      let words = '';
      for (let n = 1; n <= pdf.numPages; n++) words += (await (await pdf.getPage(n)).getTextContent()).items.map(item => item.str).join(' ') + ' ';
      const first = await pdf.getPage(1), viewport = first.getViewport({ scale: 1.6 });
      const canvas = Object.assign(document.createElement('canvas'), { width: Math.ceil(viewport.width), height: Math.ceil(viewport.height) });
      await first.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
      await savePagePictures(activity, collection, edition.id, edition.edition);
      out.push({ id: edition.id, title, number: activity.id, printed: canvas.toDataURL('image/png'), words, learner: await learnerSheetHtml(activity, collection), notes: await teacherSheetHtml(activity, collection), teachers: teachers.length });
    }
    return out;
  }, TITLES);
  const saved = await page.evaluate(() => { const store = JSON.parse(localStorage.mockfs); return Object.fromEntries(Object.entries(store).filter(([path]) => /^resourceHub(Public)?Previews\//.test(path))); });
  for (const edition of editions) {
    await same(page, saved[`resourceHubPreviews/${edition.id}`].pages[0], edition.printed, `${edition.title}, saved for teachers`);
    await same(page, saved[`resourceHubPublicPreviews/${edition.id}`].page, edition.printed, `${edition.title}, saved for visitors`);
  }
  pass('the pictures that publishing saves are page 1 of the PDF');
  for (const other of editions.slice(1)) assert.ok((await apart(page, editions[0].printed, other.printed)).far > SAME * 4, 'another worksheet is told apart');
  assert.ok((await page.evaluate(async src => { // the same page, one line lower
    const image = new Image(); image.src = src; await image.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: image.naturalWidth, height: image.naturalHeight }), c = canvas.getContext('2d');
    c.drawImage(image, 0, 0); c.drawImage(image, 0, image.naturalHeight * .2, image.naturalWidth, image.naturalHeight * .7, 0, image.naturalHeight * .206, image.naturalWidth, image.naturalHeight * .7);
    return canvas.toDataURL('image/png');
  }, editions[3].printed).then(moved => apart(page, editions[3].printed, moved))).far > SAME * 3, 'a page whose lines moved is told apart');
  pass('the comparison tells pages apart');

  // Learners never get the notes: not in their pages, not in their PDF, not in the pictures' document.
  for (const { title, words, learner } of editions) {
    for (const html of [learner, words]) assert.doesNotMatch(html, /Teacher’s notes<|With the answers|class="tn-/, `${title}: notes in the learner pages`);
    assert.doesNotMatch(text(words), /Monitor and help|Put learners in pairs|Get feedback|Lead in|learners complete the phrases/i, `${title}: notes in the learner PDF`);
  }
  pass('the learner pages and PDF hold no teacher’s notes');

  // Two stories are two sets of cards to cut out, each under its own name, with no page about them (test/hub-learner-sheets.mjs has the lines that name a worksheet).
  const lines = editions[0].learner.split('<div class="unit task"').slice(1).map(unit => [...unit.matchAll(/class="ws-ref"[^>]*><b>(Worksheet \d)/g)].map(match => match[1]).join());
  assert.deepEqual(lines.filter(Boolean), []);
  for (const story of ['Stranded overnight', 'The wrong house']) assert.match(text(editions[0].learner), new RegExp(story), `${story} has its cards`);

  // In the Hub: the cards use the saved pictures; one in an older look is drawn again on the spot.
  const cardPicture = title => page.locator('.hb-pic').filter({ has: page.locator('img') }).and(page.locator(`xpath=//*[contains(., ${JSON.stringify(title)}) and (self::article or self::li or self::button or self::a or contains(@class,"hb-"))]//*[contains(@class,"hb-pic")]`)).first();
  const inHub = async (which, what) => {
    await page.goto(`${base}/resource-hub?q=${encodeURIComponent(which.title.replace(/[?]/g, ''))}`);
    const picture = cardPicture(which.title).locator('.hb-paper.is-first img, .hb-paper img').last();
    await picture.waitFor({ timeout: 60000 });
    const sources = await cardPicture(which.title).locator('img').evaluateAll(all => all.map(image => image.src));
    const distances = []; for (const src of sources) distances.push((await apart(page, src, which.printed)).far);
    assert.ok(Math.min(...distances) < SAME, `${which.title}: ${what} (${distances.map(d => d.toFixed(4))})`);
  };
  for (const edition of editions) await inHub(edition, 'the picture on its card in the Hub is not the printed page');
  await page.evaluate(id => { const store = JSON.parse(localStorage.mockfs); store[`resourceHubPreviews/${id}`] = { ...store[`resourceHubPreviews/${id}`], look: 'older', pages: ['data:image/gif;base64,R0lGODlhAQABAAAAACw='] }; localStorage.mockfs = JSON.stringify(store); }, editions[2].id);
  await inHub(editions[2], 'a saved picture in an older look was still used');
  pass('the Hub’s cards show the printed page, and never an out-of-date picture');

  // The Preview window: the notes are the printed document, in order, with nothing re-drawn for the screen.
  for (const edition of editions) {
    await page.goto(`${base}/resource-hub?activity=${edition.number}`);
    await page.locator('img.hb-pv-page').first().waitFor({ timeout: 60000 });
    await same(page, await page.locator('img.hb-pv-page').first().getAttribute('src'), edition.printed, `${edition.title}, in the Preview window`);
    if (!edition.teachers) continue;
    await page.getByRole('tab', { name: 'Teacher’s notes' }).click();
    await page.locator('.printed-sheet[aria-busy=false]').waitFor({ timeout: 60000 });
    const frame = page.locator('.printed-sheet iframe');
    assert.equal(text(await frame.getAttribute('srcdoc')), text(edition.notes), `${edition.title}: the notes on screen are not the printed document`);
    const inside = frame.contentFrame();
    assert.ok(await inside.locator('.page').count() >= 1); assert.equal(await inside.getByText('Teacher’s notes', { exact: true }).count() >= 1, true);
    // Nothing is cut off, whatever its length: every page holds all of its lines.
    assert.deepEqual(await inside.locator('.page').evaluateAll(pages => pages.map(p => p.scrollWidth - p.clientWidth > 1)).then(all => all.filter(Boolean)), [], `${edition.title}: notes run off the page`);
    await axe(page, '.wn', `${edition.title}, teacher’s notes`);
    if (shots) await page.screenshot({ path: `${shots}/notes-${edition.number}.png` });
  }
  pass('the notes on screen are the printed notes');

  // On a phone the same notes run in one column, at a size to read, inside the window.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${base}/resource-hub?activity=${editions[2].number}`);
  await page.getByRole('tab', { name: 'Teacher’s notes' }).click();
  await page.locator('.printed-sheet.is-reader[aria-busy=false]').waitFor({ timeout: 60000 });
  const phone = await page.evaluate(() => {
    const frame = document.querySelector('.printed-sheet iframe'), inside = frame.contentDocument, box = frame.getBoundingClientRect();
    const size = Math.min(...[...inside.querySelectorAll('.unit li, .unit p')].map(node => parseFloat(getComputedStyle(node).fontSize)));
    return { left: box.left, right: box.right, wide: inside.documentElement.scrollWidth - inside.documentElement.clientWidth, page: document.documentElement.scrollWidth, size };
  });
  assert.ok(phone.left >= 0 && phone.right <= 390 && phone.wide <= 1 && phone.page <= 390, JSON.stringify(phone));
  assert.ok(phone.size >= 14, `the notes are ${phone.size}px on a phone`);
  await axe(page, '.wn', 'teacher’s notes on a phone');
  if (shots) await page.screenshot({ path: `${shots}/notes-phone.png` });
  // Dark mode: the desk is dark, the page stays paper.
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
  await page.locator('.printed-sheet:not(.is-reader)[aria-busy=false]').waitFor();
  await axe(page, '.wn', 'teacher’s notes in the dark');
  pass('the notes fit a phone and dark mode');

  // Signed out: the shelf and a locked activity show the saved page, and one not saved yet is drawn the same way.
  await page.evaluate(id => { document.documentElement.dataset.theme = ''; const store = JSON.parse(localStorage.mockfs); delete store[`resourceHubPublicPreviews/${id}`]; localStorage.mockfs = JSON.stringify(store); }, editions[3].id);
  await page.goto(`${base}/classes`);
  await page.getByRole('button', { name: 'Account', exact: true }).click(); await page.getByRole('menuitem', { name: 'Sign out', exact: true }).click();
  await page.locator('.pub-design-home').waitFor();
  await page.goto(`${base}/resources`);
  for (const edition of editions) {
    const card = page.locator('.pubhub-card').filter({ has: page.locator('strong', { hasText: edition.title }) }).first();
    await card.scrollIntoViewIfNeeded();
    const height = (await card.locator('.ph-page').boundingBox()).height;
    await card.locator('.ph-page img').waitFor({ timeout: 60000 });
    assert.ok(Math.abs((await card.locator('.ph-page').boundingBox()).height - height) < 1, 'a picture arriving moves the page');
    await same(page, await card.locator('.ph-page img').getAttribute('src'), edition.printed, `${edition.title}, on the signed-out shelf`);
  }
  await page.goto(`${base}/resources/${editions[0].id}`);
  await page.locator('.ph-page.big img').waitFor();
  await same(page, await page.locator('.ph-page.big img').getAttribute('src'), editions[0].printed, 'a locked activity’s page');
  await page.goto(`${base}/resources/${editions[3].id}`);
  await page.locator('.pa-pages img.hb-pv-page').first().waitFor({ timeout: 60000 });
  await same(page, await page.locator('.pa-pages img.hb-pv-page').first().getAttribute('src'), editions[3].printed, 'an open activity’s first page');
  await axe(page, '#public-main', 'an open activity');
  await page.getByRole('tab', { name: 'Teacher’s notes' }).click();
  await page.locator('.printed-sheet[aria-busy=false]').waitFor({ timeout: 60000 });
  await axe(page, '#public-main', 'an open activity’s notes');
  pass('visitors see the printed page too');

  assert.deepEqual(errors, []);
  console.log(`${checks} checks passed.`);
} finally { await browser?.close(); server?.kill(); }
