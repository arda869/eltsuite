// Designer PDFs are searchable (SOW-002, 3.17): the words on each page go in as hidden text over the
// picture of the page, also in the cut-out cards. A cover still hides what is under it, and the
// learner's copy of numbered labels has lines, not the words.
// Run: node test/designer-pdf-text.mjs (STYLE_BASE=http://localhost:5302 to use a running Vite).
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const port = process.env.DESIGNER_PDF_PORT || '5284';
const base = process.env.STYLE_BASE || `http://127.0.0.1:${port}`;
const server = process.env.STYLE_BASE ? null : spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', port, '--strictPort', '--host', '127.0.0.1'], { stdio: 'inherit' });
let browser;
const words = async (path) => {
  const pdf = await getDocument({ data: new Uint8Array(readFileSync(path)), useSystemFonts: true }).promise;
  try {
    const out = [];
    for (let n = 1; n <= pdf.numPages; n++) out.push((await (await pdf.getPage(n)).getTextContent()).items.map((i) => i.str).join(' ').replace(/\s+/g, ' '));
    return out;
  } finally { await pdf.destroy(); }
};
try {
  if (server) {
    let ready = false;
    for (let i = 0; i < 120; i++) {
      if (await fetch(base).then((r) => r.ok, () => false)) { ready = true; break; }
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    assert(ready, 'The test page did not start');
  }
  browser = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH || undefined });
  const ctx = await browser.newContext({ acceptDownloads: true });
  const page = await ctx.newPage();
  await page.goto(`${base}/test/lesson-style-check.html`);
  await page.waitForFunction(() => !!window.worksheetHtml, null, { timeout: 120000 });
  await page.evaluate(async () => {
    const tools = await import('/src/design/tools.ts');
    const pages = [{ id: 'p1', order: 0, w: 794, h: 1123, bg: '#ffffff' }];
    const els = [
      { id: 't1', page: 'p1', t: 'text', z: 1, x: 60, y: 80, w: 600, h: 60, text: 'Harbour market words', size: 34 },
      { id: 't2', page: 'p1', t: 'text', z: 2, x: 60, y: 700, w: 500, h: 50, text: 'The secret answer is lighthouse', size: 26 },
      { id: 'c1', page: 'p1', t: 'cover', z: 3, x: 40, y: 680, w: 620, h: 100, mode: 'solid' },
      { id: 't3', page: 'p1', t: 'text', z: 4, x: 200, y: 400, w: 400, h: 50, text: 'A turned sentence about boats', size: 24, rot: 20 },
    ];
    window.__design = { pages, els, env: { imgs: new Map(), view: 'all', accent: '#c8764a' } };
    window.__tools = tools;
  });
  const save = async (run, name) => {
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.evaluate(run)]);
    const path = `outputs/${name}`;
    await dl.saveAs(path);
    return path;
  };
  const pdfPath = await save(() => { const d = window.__design; return window.__tools.downloadPdf(d.pages, d.els, d.env, 'Harbour poster', [{ view: 'all', learner: false, label: '' }]); }, 'designer-text.pdf');
  const [text] = await words(pdfPath);
  assert.match(text, /Harbour\s*market\s*words/, 'The words on a Designer page can be searched: ' + text);
  assert.match(text, /A\s*turned\s*sentence\s*about\s*boats/, 'Turned text can be searched too');
  assert.doesNotMatch(text, /lighthouse/, 'Words under a cover stay hidden in the PDF');
  console.log('PASS a Designer PDF has searchable text, turned text included, and covered words stay hidden');

  const cardsPath = await save(() => { const d = window.__design; return window.__tools.downloadCards(d.pages, d.els, d.env, 'Harbour cards', 2, 2, false); }, 'designer-cards.pdf');
  const cards = (await words(cardsPath)).join(' ');
  assert.match(cards, /Harbour\s*market\s*words/, 'Cut-out cards can be searched: ' + cards);
  assert.doesNotMatch(cards, /lighthouse/, 'Words under a cover stay hidden in the cards');
  console.log('PASS Designer cut-out cards have searchable text');
} finally { await browser?.close(); server?.kill('SIGTERM'); }
