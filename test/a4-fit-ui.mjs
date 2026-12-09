import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';

const port = 5296, base = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { stdio: 'pipe' });
let browser;
try {
  let ready = false;
  for (let attempt = 0; attempt < 120; attempt++) { if (await fetch(base).then(response => response.ok, () => false)) { ready = true; break; } await new Promise(resolve => setTimeout(resolve, 250)); }
  assert(ready, 'A4 test server must start');
  browser = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH || undefined });
  const page = await browser.newPage();
  await page.goto(`${base}/test/worksheet-picture-width.html`, { waitUntil: 'domcontentloaded' });
  await page.locator('main[data-ready="true"]').waitFor({ timeout: 60000 });
  const documents = await page.evaluate(async () => {
    const { worksheetHtml } = await import('/src/lib/worksheetHtml.ts');
    const { flattenWithSections } = await import('/src/lib/worksheet.ts');
    const source = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#eee"/><circle cx="200" cy="150" r="80" fill="#32665c"/></svg>');
    const picture = { type: 'picture', attrs: { src: source, alt: 'A circle', paperComponentId: 'scene-a', placement: { widthMm: 84, heightMm: 63, xMm: 13, yMm: 180, page: 1, fit: 'contain', lockAspect: true, clearanceMm: 2 } } };
    const rows = flattenWithSections([{ id: 'task-a', title: 'Talk about the picture', instructions: 'Compare your pictures.', notes: 'Do not show the partner’s page.', content: { type: 'doc', content: [{ type: 'paragraph', content: [picture] }, { type: 'paragraph', content: [{ type: 'text', text: 'Describe what you see and ask your partner for more detail.' }] }] } }]);
    const make = (mono, overflow = false) => {
      const copy = structuredClone(rows);
      if (overflow) copy[0].task.blocks[0].runs[0].pic.placement.xMm = 180;
      return worksheetHtml('Plans for the weekend', copy, { header: true, key: true, notes: true, paper: 'A4', columns: 1, level: 'A2/B1', collectionName: 'Uncontrolled Practice', mono, fitReportId: mono ? 'mono' : overflow ? 'overflow' : 'colour', origin: location.origin }).replace('<script>\n(function ()', '<script>addEventListener("message", function(e){if(e.data?.type === "eltsuite-worksheet-measure") window.fitReport=e.data;});\n(function ()');
    };
    return { colour: make(false), mono: make(true), overflow: make(false, true) };
  });
  for (const [kind, html] of Object.entries(documents)) {
    const sheet = await browser.newPage();
    await sheet.goto(`${base}/test/worksheet-picture-width.html`);
    await sheet.setContent(html);
    await sheet.waitForFunction(() => window.__laidOut === true && window.fitReport?.pages?.length, { timeout: 60000 });
    const result = await sheet.evaluate(() => {
      const band = document.querySelector('.band'), page = document.querySelector('.page');
      return { report: window.fitReport, height: band.getBoundingClientRect().height / (page.getBoundingClientRect().width / 210), background: getComputedStyle(band).backgroundColor, filter: getComputedStyle(band).filter, title: band.textContent, image: document.querySelector('.ws-positioned')?.getBoundingClientRect().width / (page.getBoundingClientRect().width / 210), content: document.querySelector('#pages').textContent };
    });
    assert(Math.abs(result.height - 30) < .1, `${kind} header must remain 30 mm`);
    assert(Math.abs(result.image - 84) < .2, `${kind} image must retain its actual millimetre width`);
    assert(result.report.fontsReady, 'Fit requires the actual worksheet fonts to load');
    assert(result.title.includes('Uncontrolled Practice') && result.title.includes('A2/B1'));
    assert(result.content.includes('Describe what you see'), 'Placement must retain learning content');
    assert(result.report.pages.some(item => item.audience === 'teacher'), 'Private notes must be on a separate teacher page');
    const picture = result.report.pages.flatMap(item => item.components).find(item => item.id === 'scene-a' && item.kind === 'image');
    assert(picture, 'The measured image must keep its component ID');
    assert(Math.abs(picture.width - 84) < .2);
    if (kind === 'overflow') assert(picture.overflowMm > 60, 'A picture beyond the right margin must report measured overflow');
    else assert(picture.overflowMm < .5, 'A picture within the body must fit');
    if (kind === 'mono') { assert.equal(result.background, 'rgb(236, 235, 231)'); assert.equal(result.filter, 'grayscale(1)'); }
    await sheet.close();
  }
  console.log('A4 renderer: real dimensions, overflow, component IDs, 30 mm colour/mono headers and private teacher pages verified.');
} finally { await browser?.close(); server.kill('SIGTERM'); }
