// Run with Vite's test fixture: npx vite --config test/vite.config.ts --port 5184
// This exercises the actual TaskEditor insertion menu and its Tiptap schema.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const base = process.env.STYLE_BASE || 'http://localhost:5184';
const catalog = JSON.parse(await readFile(new URL('../src/editor/suiteScriptStarterCatalog.json', import.meta.url), 'utf8'));
for (const key of ['pq-snake', 'activity-guessChart', 'dg-steps', 'cuecards', 'panels', 'panels-bubbles']) {
  assert.ok(catalog.some(entry => entry.key === key), 'Missing starter: ' + key);
}
// The activity starters are written from what Add inserts (scripts/sync-suitescript-starters.mjs); a stale file fails here.
{
  const { spawnSync } = await import('node:child_process');
  const sync = spawnSync(process.execPath, [new URL('../scripts/sync-suitescript-starters.mjs', import.meta.url).pathname, '--check'], { encoding: 'utf8' });
  assert.equal(sync.status, 0, 'SuiteScript activity starters are out of date:\n' + sync.stderr);
}
const questionCatalog = JSON.parse(await readFile(new URL('../src/editor/suiteScriptQuestionCatalog.json', import.meta.url), 'utf8'));
const browser = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH || undefined });
const page = await browser.newPage();
page.setDefaultTimeout(60000);
try {
  await page.goto(`${base}/test/lesson-style-check.html`);
  await page.waitForFunction(() => window.COMMANDS && window.SUITE_TYPES && document.querySelector('.ProseMirror')?.editor);
  const result = await page.evaluate((catalog) => {
    const editor = document.querySelector('.ProseMirror').editor;
    const empty = { type: 'doc', content: [{ type: 'paragraph' }] };
    const labels = window.SUITE_TYPES;
    const issues = [];
    const tested = [];
    const unsupported = [];
    const serializedByKey = {};
    const keys = window.COMMANDS.map(command => command.key);
    const duplicates = keys.filter((key, index) => keys.indexOf(key) !== index);
    if (duplicates.length) issues.push(`Duplicate menu keys: ${duplicates.join(', ')}`);
    const external = {
      image: 'opens the picture picker',
      pdf: 'opens the PDF picker',
      'tt-org': 'requires organisation-defined forms',
    };
    const canonical = value => Array.isArray(value) ? value.map(canonical) : value && typeof value === 'object'
      ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])])) : value;
    const same = (a, b) => JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));
    const withoutGeneratedIds = (value) => {
      const ids = new Map();
      const collect = item => {
        if (Array.isArray(item)) item.forEach(collect);
        else if (item && typeof item === 'object') Object.entries(item).forEach(([key, child]) => { if (['id', 'activityItemId', 'docKey'].includes(key) && typeof child === 'string' && child && !ids.has(child)) ids.set(child, `generated-${ids.size}`); collect(child); });
      };
      collect(value);
      const normalise = item => Array.isArray(item) ? item.map(normalise) : item && typeof item === 'object' ? Object.fromEntries(Object.entries(item).filter(([key]) => !['id', 'activityItemId', 'docKey'].includes(key)).map(([key, child]) => [key, normalise(child)])) : typeof item === 'string' && ids.has(item) ? ids.get(item) : item;
      return normalise(value);
    };
    const withoutTrailingLine = (content) => content.filter((node, index) => index !== content.length - 1 || node.type !== 'paragraph' || node.content?.length);
    const roundTrip = (name, content, required = true) => {
      try {
        const text = window.toSuiteScript(content, labels);
        serializedByKey[name] = text;
        if (!text.startsWith('SuiteScript v1\n')) throw Error('missing plain-text header');
        const parsed = window.parseSuiteScript(String(text), labels); // plain-text-only intermediary
        if (parsed.errors.length) throw Error(parsed.errors.join('; '));
        const compare = ['timeline', 'chart', 'map', 'calendar', 'calendar-q', 'calendar-pair'].includes(name) ? withoutGeneratedIds : value => value;
        if (!same(compare(content), compare(parsed.content))) throw Error(`changed JSON; original=${JSON.stringify(content).slice(0, 260)}; parsed=${JSON.stringify(parsed.content).slice(0, 260)}; source=${text.slice(0, 220)}`);
        const valid = editor.schema.nodeFromJSON({ type: 'doc', content: parsed.content });
        valid.check();
        tested.push(name);
      } catch (error) {
        (required ? issues : unsupported).push(`${name}: ${String(error)}`);
      }
    };
    for (const command of window.COMMANDS) {
      if (external[command.key]) { unsupported.push(`${command.key}: ${external[command.key]}`); continue; }
      editor.commands.setContent(empty);
      try { command.run(editor); }
      catch (error) { issues.push(`${command.key}: insertion threw ${String(error)}`); continue; }
      const doc = editor.getJSON();
      if (same(doc, empty)) { unsupported.push(`${command.key}: no node inserted in the blank editor`); continue; }
      roundTrip(command.key, doc.content);
    }
    // Every registered SuiteScript label must come from a real insertion command,
    // and each native question/communicative type must retain its labelled form.
    const nativeTypes = Object.entries(labels);
    const unlabelled = [];
    for (const [key, label] of nativeTypes) {
      if (!window.COMMANDS.some(command => command.label === label)) issues.push(`${key}: label ${label} is absent from the menu`);
      else if (!Object.entries(serializedByKey).some(([commandKey, source]) => window.COMMANDS.find(command => command.key === commandKey)?.label === label && source.replace(/@question\(\s+type:/g, '@question(type:').includes(`@question(type: ${JSON.stringify(label)}`))) unlabelled.push(`${key}: ${label}`);
    }
    // These marks and paired/native nodes are important even where no one-click
    // insertion command creates them with representative content.
    const cases = {
      marks: [{ type: 'paragraph', content: [
        { type: 'text', text: 'bold', marks: [{ type: 'bold' }] },
        { type: 'text', text: 'italic', marks: [{ type: 'italic' }] },
        { type: 'text', text: 'under', marks: [{ type: 'underline' }] },
        { type: 'text', text: 'strike', marks: [{ type: 'strike' }] },
        { type: 'text', text: 'link', marks: [{ type: 'link', attrs: { href: 'https://example.org' } }] },
        { type: 'hardBreak' },
        { type: 'text', text: '@speaker' },
      ] }],
      'choice:radio': [{ type: 'paragraph', content: [{ type: 'choice', attrs: { id: 'matrix-choice', display: 'radio', options: ['one', 'two'], correct: 1 } }] }],
      'gap:letters': [{ type: 'paragraph', content: [{ type: 'gap', attrs: { id: 'matrix-gap', answer: 'hello', letters: true } }] }],
    };
    for (const [name, content] of Object.entries(cases)) roundTrip(name, content);
    const gallery = { passed: [], skipped: [], issues: [] };
    for (const item of catalog) {
      const command = window.COMMANDS.find(entry => entry.key === item.key);
      if (!command) { gallery.skipped.push(`${item.key}: picker-only entry`); continue; }
      if (command.label !== item.label) gallery.issues.push(`${item.key}: Add label ${item.label} differs from editor label ${command.label}`);
      if (!item.body) { gallery.skipped.push(`${item.key}: requires a file or organisation picker`); continue; }
      try {
        const parsed = window.parseSuiteScript(`SuiteScript v1\n${item.body}`, labels);
        if (parsed.errors.length) throw Error(parsed.errors.join('; '));
        editor.schema.nodeFromJSON({ type: 'doc', content: parsed.content }).check();
        editor.commands.setContent(empty);
        command.run(editor);
        const actual = withoutGeneratedIds(withoutTrailingLine(editor.getJSON().content));
        // Apply the real editor schema defaults to older authored starters.
        const starter = withoutGeneratedIds(withoutTrailingLine(editor.schema.nodeFromJSON({ type: 'doc', content: parsed.content }).toJSON().content));
        // Every activity's starter is its Add example, field for field (checked below with the rest).
        if (item.key === 'activity-guessChart' && !starter[0].content.every(card => card.attrs.title.trim())) throw Error('missing chart prompt');
        // The word snake's starter has its own classroom example.
        if (item.key === 'pq-snake') {
          if (!same(actual.map(n => [n.type, n.attrs.kind]), starter.map(n => [n.type, n.attrs.kind]))) throw Error('wrong native starter type');
          if (!starter[0].attrs.data.words.length) throw Error('missing snake words');
          gallery.passed.push(item.key);
          continue;
        }
        if (!same(actual, starter)) throw Error('starter fields differ from the element inserted by the real Add command');
        gallery.passed.push(item.key);
      } catch (error) { gallery.issues.push(`${item.key}: ${String(error)}`); }
    }
    return { menuCount: keys.length, labels: nativeTypes.length, tested, unsupported, unlabelled, issues, gallery };
  }, catalog);
  console.log(JSON.stringify({ menuCount: result.menuCount, nativeLabels: result.labels, passed: result.tested.length, unsupported: result.unsupported, unlabelled: result.unlabelled, issues: result.issues, gallery: { total: catalog.length, passed: result.gallery.passed.length, skipped: result.gallery.skipped, issues: result.gallery.issues } }, null, 2));
  assert.deepEqual(result.unsupported, [
    'pdf: opens the PDF picker',
    'tt-org: requires organisation-defined forms',
    'image: opens the picture picker',
  ]);
  assert.equal(result.tested.length, result.menuCount - result.unsupported.length + 3, 'each instantiable menu command and three native fixtures must round-trip');
  assert.equal(result.labels, 65, 'native type registry changed; review the labelled matrix');
  assert.deepEqual(result.unlabelled, [], 'every registered native type must serialize with its menu label');
  assert.deepEqual(result.issues, []);
  assert.equal(catalog.length, 139, 'review changes to the Add catalogue');
  assert.equal(result.gallery.passed.length, 130, 'every static Add starter must fit the real task schema');
  assert.deepEqual(result.gallery.issues, []);
  assert.equal(questionCatalog.length, 72, 'review changes to the question picker');
  for (const item of questionCatalog) {
    const add = catalog.find(entry => entry.key === item.key);
    assert.ok(add, `${item.key} is not in Add`);
    assert.equal(item.label, add.label, `${item.key} has a stale label`);
    assert.equal(item.body, add.body, `${item.key} has a stale native starter`);
  }
} finally {
  await browser.close();
}
