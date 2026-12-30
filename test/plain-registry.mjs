// Every entry in the Add window, in the real editor: what it makes goes to plain text (src/lib/plain) and back
// unchanged, and fits the editor's schema. The older text form of the same elements still reads.
//   node test/plain-registry.mjs           starts its own app, or uses the one at STYLE_BASE
//                                          (--write brings test/fixtures/add-contents.json up to date)
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { app } from './plain-app.mjs';

const { base, stop } = await app(5184), file = new URL('./fixtures/add-contents.json', import.meta.url);
const saved = JSON.parse(readFileSync(file, 'utf8'));
const browser = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH || undefined });
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(60_000);
  await page.goto(`${base}/test/lesson-style-check.html`);
  await page.waitForFunction(() => window.COMMANDS && window.SUITE_TYPES && window.plain && document.querySelector('.ProseMirror')?.editor);
  const result = await page.evaluate(async (saved) => {
    const editor = document.querySelector('.ProseMirror').editor, P = window.plain, labels = window.SUITE_TYPES;
    const empty = { type: 'doc', content: [{ type: 'paragraph' }] }, issues = [], nothing = [], contents = {}, stale = [];
    // A new AI conversation gets one of its partners by chance, so who it is doesn't count.
    const anyone = (nodes) => nodes.map((n) => n.type === 'speakingPractice' && n.attrs.partner ? { ...n, attrs: { ...n.attrs, partner: 'curls' } } : n);
    for (const command of window.COMMANDS) {
      editor.commands.setContent(empty); editor.commands.focus('start');
      command.run(editor);
      await new Promise((done) => setTimeout(done, 0));
      const { content } = editor.getJSON();
      if (JSON.stringify(content) === JSON.stringify(empty.content)) { nothing.push(command.key); continue; }
      contents[command.key] = { label: command.label, content };
      if (!saved[command.key] || saved[command.key].label !== command.label || !P.sameContent(anyone(saved[command.key].content), anyone(content))) stale.push(command.key);
      const text = P.writeBlocks(content), back = P.readBlocks(text);
      if (/kept:/.test(text)) issues.push(`${command.key}: its words don’t say it all\n${text}`);
      if (back.notes.length) issues.push(`${command.key}: ${back.notes.map((n) => n.text).join(' ')}\n${text}`);
      if (!P.sameContent(content, back.content)) issues.push(`${command.key}: changed\n${text}`);
      const real = P.fitContent(editor.schema, back.content);
      if (real.notes.length) issues.push(`${command.key}: doesn’t fit the editor\n${text}`);
      if (!P.sameContent(content, real.content)) issues.push(`${command.key}: the editor changes it\n${text}`);
      // The older form.
      const old = window.parseSuiteScript(window.toSuiteScript(content, labels), labels);
      if (old.errors.length || !P.sameContent(content, old.content)) issues.push(`${command.key}: the older text form reads differently. ${old.errors.join(' ')}`);
    }
    // Every example in the guide fits the editor too.
    for (const f of P.guideForms()) {
      const read = P.readTasks(f.eg), content = read.tasks.flatMap((t) => [...t.content, ...t.notes]), fit = P.fitContent(editor.schema, content);
      if (fit.notes.length) issues.push(`guide: ${f.eg}: ${fit.notes[0].text}`);
    }
    // A chat answer copied off the page keeps its headings, lists and bold.
    const html = '<h1>Food</h1><p>Choose the <strong>right</strong> word.</p><ul><li>We ate {choose: a / *an} apple.</li></ul>';
    return { menu: window.COMMANDS.length, issues, nothing, contents, stale, formatted: P.withFormatting('Food\nChoose the right word.\nWe ate {choose: a / *an} apple.', html) };
  }, saved);
  if (process.argv.includes('--write')) {
    writeFileSync(file, `{\n${Object.entries(result.contents).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n}\n`);
    result.stale = [];
  }
  assert.deepEqual(result.issues, []);
  assert.deepEqual(result.nothing.sort(), ['image', 'pdf', 'tt-org'], 'these open a picker; everything else adds something');
  assert.deepEqual(result.stale, [], 'test/fixtures/add-contents.json is out of date: run this with --write');
  assert.equal(result.formatted, '# Food\n\nChoose the **right** word.\n\n- We ate {choose: a / *an} apple.');
  console.log(`${result.menu - result.nothing.length} of ${result.menu} Add entries go to text and back unchanged`);
} finally { await browser.close(); stop(); }
