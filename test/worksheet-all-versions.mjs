// All versions in one PDF (SOW-002, 3.17): Worksheet A, then B, then C, each starting on a new page
// with its letter, its own page numbers and its own answer key. Worksheet PDFs, and the Resource Hub
// print packs made from them, carry the words as hidden text, so they can be searched and copied
// (pdfText.ts). So do Resource Hub kits made of page pictures (read on the device) and Collab documents.
// Run: node test/worksheet-all-versions.mjs (STYLE_BASE=http://localhost:5302 to use a running Vite).
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const port = process.env.ALL_VERSIONS_PORT || '5283';
const base = process.env.STYLE_BASE || `http://127.0.0.1:${port}`;
const server = process.env.STYLE_BASE ? null : spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', port, '--strictPort', '--host', '127.0.0.1'], { stdio: 'inherit' });
let browser;
const textOf = async (pdf, n) => (await (await pdf.getPage(n)).getTextContent()).items.map((i) => i.str).join(' ').replace(/\s+/g, ' ');
try {
  if (server) {
    let ready = false;
    for (let i = 0; i < 120; i++) {
      if (await fetch(base).then((r) => r.ok, () => false)) { ready = true; break; }
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    assert(ready, 'The worksheet test page did not start');
  }
  browser = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH || undefined });
  const page = await browser.newPage();
  await page.goto(`${base}/test/lesson-style-check.html`);
  await page.waitForFunction(() => !!window.allVersionsHtml && !!window.worksheetPdf && !!window.flattenTask, null, { timeout: 120000 });

  // Three versions of a two-task lesson. B and C change the first task; the second task has no
  // versions, so every worksheet prints it.
  const { html, single } = await page.evaluate(() => {
    const p = (text) => ({ type: 'paragraph', content: [{ type: 'text', text }] });
    const task = (title, instructions, text, extra = {}) => window.flattenTask({ title, instructions, content: { type: 'doc', content: [p(text), { type: 'paragraph', content: [{ type: 'text', text: 'I have ' }, { type: 'gap', attrs: { id: 'g-' + title, answers: ['been'] } }, { type: 'text', text: ' to Rome.' }] }] }, ...extra }, 'adult');
    const shared = { kind: 'task', task: task('Shared task', 'Answer the questions.', 'Everybody reads this shared paragraph.') };
    const version = (L) => ({ letter: L, items: [{ kind: 'section', title: 'Reading' }, { kind: 'task', task: task('Travel ' + L, 'Read the text.', `Only learner ${L} reads the harbour story.`, { variant: L }) }, shared] });
    const opts = { lessonStyle: 'adult', header: true, key: true, notes: false, paper: 'A4', columns: 1, accent: '#2f6f9f', className: 'Evening B1', level: 'B1', origin: location.origin };
    return {
      html: window.allVersionsHtml('Travel plans', ['A', 'B', 'C'].map(version), opts),
      single: window.worksheetHtml('Travel plans', version('A').items, opts),
    };
  });

  // Laid out: three groups of pages, each starting with its own header band and numbered 1 / n.
  const laid = await browser.newPage();
  await laid.goto(`${base}/test/lesson-style-check.html`);
  await laid.setContent(html);
  await laid.waitForFunction(() => window.__laidOut === true, null, { timeout: 60000 });
  const parts = await laid.$$eval('.ws-part', (ps) => ps.map((p) => {
    const pages = [...p.querySelectorAll('.page')];
    return {
      version: p.getAttribute('data-version'),
      first: pages[0]?.querySelector('.band h1')?.textContent ?? '',
      firstIsLearner: !pages[0]?.classList.contains('key-page') && !pages[0]?.classList.contains('cut-page'),
      numbers: pages.filter((x) => !x.classList.contains('key-page') && !x.classList.contains('cut-page')).map((x) => x.querySelector('.pn')?.textContent),
      keys: pages.filter((x) => x.classList.contains('key-page')).map((x) => x.querySelector('.band h1')?.textContent),
      text: p.textContent,
    };
  }));
  assert.deepEqual(parts.map((p) => p.version), ['A', 'B', 'C'], 'Every version, in order');
  for (const p of parts) {
    assert.equal(p.first, `Travel plans · Worksheet ${p.version}`, 'Each version starts with its own header band and letter');
    assert(p.firstIsLearner, 'Each version starts with a learner page');
    assert.equal(p.numbers[0], `1 / ${p.numbers.length}`, 'Each version has its own page numbers');
    assert.deepEqual(p.keys, [`Travel plans · Worksheet ${p.version} · Answer key`], 'Each version has its own answer key');
    assert(p.text.includes(`Only learner ${p.version} reads the harbour story.`), `Worksheet ${p.version} has its own version of the task`);
    for (const other of ['A', 'B', 'C'].filter((L) => L !== p.version)) assert(!p.text.includes(`Only learner ${other} reads`), `Worksheet ${p.version} does not hold version ${other}`);
    assert(p.text.includes('Everybody reads this shared paragraph.'), 'A task without versions is in every worksheet');
  }
  assert.match(await laid.textContent('#status'), /^3 versions · /);
  const breaks = await laid.$$eval('.page', (pages) => pages.map((p) => getComputedStyle(p).breakAfter));
  assert.equal(breaks.at(-1), 'auto', 'Nothing breaks after the very last page');
  assert(breaks.slice(0, -1).every((b) => b === 'page'), 'Every other page, including the last page of each version, ends with a page break');
  await laid.close();

  // One PDF: every version's pages in order, and every word searchable.
  const data = await page.evaluate(async (h) => Array.from(await window.worksheetPdf(h, 'A4')), html);
  const pdf = await getDocument({ data: new Uint8Array(data), useSystemFonts: true }).promise;
  try {
    const pages = [];
    for (let n = 1; n <= pdf.numPages; n++) pages.push(await textOf(pdf, n));
    const startOf = (L) => pages.findIndex((t) => t.includes(`Worksheet ${L}`) && !t.includes('Answer key'));
    const starts = ['A', 'B', 'C'].map(startOf);
    assert(starts.every((s) => s >= 0), 'Every version has a page in the PDF: ' + JSON.stringify(starts));
    assert(starts[0] < starts[1] && starts[1] < starts[2], 'Worksheet A, then B, then C');
    for (const [i, L] of ['A', 'B', 'C'].entries()) assert(pages[starts[i]].includes(`Only learner ${L} reads the harbour story.`), `The PDF text of Worksheet ${L} is searchable`);
    console.log(`PASS: one PDF of ${pdf.numPages} pages holds Worksheet A, B and C, each from a new page, with searchable text`);
  } finally { await pdf.destroy(); }

  // A single worksheet's PDF is searchable too.
  const one = await page.evaluate(async (h) => Array.from(await window.worksheetPdf(h, 'A4')), single);
  const onePdf = await getDocument({ data: new Uint8Array(one), useSystemFonts: true }).promise;
  try {
    const first = await textOf(onePdf, 1);
    assert(first.includes('Only learner A reads the harbour story.') && first.includes('Travel plans'), 'A worksheet PDF has its words as text: ' + first.slice(0, 200));
    console.log('PASS: a single worksheet PDF has selectable, searchable text');
  } finally { await onePdf.destroy(); }

  // A Resource Hub print pack redraws each page as a picture (black and white too): the words go along.
  for (const mono of [false, true]) {
    const merged = await page.evaluate(async ({ bytes, mono }) => {
      const { mergePrintPdfs } = await import('/src/resourceHub/printDeskMerge.ts');
      return Array.from((await mergePrintPdfs([{ bytes: new Uint8Array(bytes), repeat: 2 }], 'a4', mono)).bytes);
    }, { bytes: one, mono });
    const pack = await getDocument({ data: new Uint8Array(merged), useSystemFonts: true }).promise;
    try {
      const texts = [];
      for (let n = 1; n <= pack.numPages; n++) texts.push(await textOf(pack, n));
      const learner = texts.filter((t) => t.includes('Only learner A reads the harbour story.'));
      assert(learner.length >= 2, `A ${mono ? 'black and white ' : ''}print pack keeps the words of every copy searchable: ` + texts.map((t) => t.slice(0, 80)).join(' | '));
    } finally { await pack.destroy(); }
  }
  console.log('PASS: Resource Hub print packs, in colour and in black and white, keep searchable text');

  // A Resource Hub kit is made of pictures of its pages. Their words are read on this computer as the
  // pack is made (the same text recognition as scanned PDFs) and go along as hidden text.
  const kit = await page.evaluate(async () => {
    const { makeResourcePdf } = await import('/src/resourceHub/ResourcePrint.tsx');
    const { readyActivities } = await import('/src/resourceHub/catalog.ts');
    const activity = readyActivities.find((a) => a.pages.length);
    const steps = [];
    const bytes = await makeResourcePdf({ learnerPages: activity.pages.filter((p) => p.audience === 'learner'), teacherPages: [], copies: 2, paper: 'a4', colour: 'mono', twoUp: false, onReading: (k, n) => steps.push(`${k}/${n}`) });
    return { bytes: Array.from(bytes), steps, learner: activity.pages.filter((p) => p.audience === 'learner').length };
  });
  const kitPdf = await getDocument({ data: new Uint8Array(kit.bytes), useSystemFonts: true }).promise;
  try {
    assert.equal(kitPdf.numPages, kit.learner * 2, 'the kit pack holds two copies of each learner page');
    const texts = [];
    for (let n = 1; n <= kitPdf.numPages; n++) texts.push(await textOf(kitPdf, n));
    assert(texts.filter((t) => /Complete the questions with the past participle/.test(t)).length === 2, 'Each copy of a kit page drawn as a picture can be searched: ' + texts.map((t) => t.slice(0, 80)).join(' | '));
    assert(texts.every((t) => /Have you ever/i.test(t)), 'Every page of the kit pack has its words as hidden text: ' + texts.map((t) => t.slice(0, 80)).join(' | '));
    assert.deepEqual(kit.steps, Array.from({ length: kit.learner }, (_, i) => `${i + 1}/${kit.learner}`), 'each page is read once, however many copies, and the reading is reported as it goes');
  } finally { await kitPdf.destroy(); }
  console.log('PASS: a Resource Hub kit made of page pictures has its words read and kept as searchable text');

  // A Collab document's PDF is a picture of each page too: every page keeps its own words.
  const collab = await page.evaluate(async () => {
    const { htmlToPdf } = await import('/src/lib/folderExport.ts');
    const lines = Array.from({ length: 60 }, (_, i) => `<p>Line ${i + 1} of the long reading about the lighthouse keeper.</p>`).join('');
    return Array.from(await htmlToPdf('<h1>Harbour walk</h1><p>The ferry leaves the old harbour at nine.</p>' + lines, null, undefined, 'Harbour walk'));
  });
  const collabPdf = await getDocument({ data: new Uint8Array(collab), useSystemFonts: true }).promise;
  try {
    assert(collabPdf.numPages >= 2, 'the long Collab document runs over more than one page');
    const texts = [];
    for (let n = 1; n <= collabPdf.numPages; n++) texts.push(await textOf(collabPdf, n));
    assert(/The ferry leaves the old harbour at nine\./.test(texts[0]), 'A Collab PDF can be searched: ' + texts[0].slice(0, 120));
    assert(texts.every((t) => /of the long reading about the lighthouse keeper/.test(t)), 'Every page of a Collab PDF keeps its words');
    for (const n of [1, 30, 60]) assert.equal(texts.filter((t) => new RegExp(`Line ${n} of the long`).test(t)).length, 1, `line ${n} is in the Collab PDF once, on its own page`);
  } finally { await collabPdf.destroy(); }
  console.log('PASS: a Collab document PDF has selectable, searchable text on every page');
} finally { await browser?.close(); server?.kill('SIGTERM'); }
