// Start pages (src/startPages): every template reads without a mistake, is made of what the editors have,
// follows the house copy rules, and the preview and the file come from the same record.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite/package.json'))('esbuild');
// Everything is bundled but Firebase, which these tests never call: any name from it does nothing.
const nothing = new Proxy(function () {}, { get: (_t, k) => (k === '__esModule' ? true : k === 'prototype' ? {} : k === Symbol.toPrimitive ? () => '' : k === 'then' ? undefined : nothing), apply: () => nothing, construct: () => nothing });
const load = async (f) => {
  const { outputFiles } = await build({ entryPoints: [f], bundle: true, write: false, format: 'cjs', platform: 'node', external: ['firebase/*'], loader: { '.css': 'empty' }, define: { 'import.meta.env': '{}', 'import.meta.url': '""' }, logLevel: 'error' });
  const module = { exports: {} };
  new Function('require', 'module', 'exports', outputFiles[0].text)((id) => (id.startsWith('firebase/') ? nothing : require(id)), module, module.exports);
  return module.exports;
};
const { TEMPLATES, groupsOf, cardsThatFit } = await load('src/startPages/catalogue.ts');
const { docHtml } = await load('src/startPages/docHtml.ts');
const { importLesson } = await load('src/lib/textformat.ts');
const { readPrefs } = await load('src/startPages/prefs.ts');
const { pagePdf } = await load('src/startPages/pagePdf.ts');
const all = Object.values(TEMPLATES).flat();

const words = (v) => (typeof v === 'string' ? [v] : Array.isArray(v) ? v.flatMap(words) : v && typeof v === 'object' ? Object.entries(v).flatMap(([k, x]) => (['type', 'id', 'kind', 'layout', 'draw'].includes(k) ? [] : words(x))) : []);

test('every template has a name, one short line and a group, and its id is its own', () => {
  for (const [app, list] of Object.entries(TEMPLATES)) {
    assert.equal(new Set(list.map((t) => t.id)).size, list.length, `${app}: two templates share an id`);
    for (const t of list) {
      assert.equal(t.app, app);
      assert.ok(t.name && t.group, t.id);
      assert.ok(t.about.length <= 40 && !/[.!]$/.test(t.about), `${t.id}: the line under a card is short and has no full stop`);
    }
  }
});

test('every lesson template reads without a mistake and has a title, sections and notes', () => {
  for (const t of TEMPLATES.lessons) {
    const r = importLesson(t.text);
    assert.deepEqual(r.errors, [], t.id);
    assert.equal(r.title, { first: 'First lesson with a class', exam: 'Exam practice', task: 'Task and report' }[t.id] ?? t.name);
    const tasks = r.tasks.filter((x) => x.kind !== 'section');
    assert.ok(tasks.length >= 4, `${t.id} has ${tasks.length} tasks`);
    for (const k of tasks) {
      assert.ok(k.title && k.instructions, `${t.id}: “${k.title}” needs its instruction`);
      assert.ok(k.content?.content?.length, `${t.id}: “${k.title}” is empty`);
      // Nothing of the text format is left showing, and every row of a table has the same number of cells.
      (function look(n) {
        if (n.text) assert.doesNotMatch(n.text, /\{\{|\}\}|\[\[|\]\]|\*\*/, `${t.id}: “${k.title}” shows its markup: ${n.text}`);
        if (n.type === 'table') assert.equal(new Set(n.content.map((r) => r.content.length)).size, 1, `${t.id}: “${k.title}” has an uneven table`);
        n.content?.forEach(look);
      })(k.content);
    }
    assert.ok(tasks.some((k) => k.notes), `${t.id} has no notes for the teacher`);
  }
});

test('the short test adds up to the 20 marks it says', () => {
  const r = importLesson(TEMPLATES.lessons.find((t) => t.id === 'test').text);
  let marks = 0;
  const walk = (n) => {
    if (['gap', 'choice', 'dropdown', 'inlineChoice', 'gapSelect'].includes(n.type)) marks += 1;
    if (n.type === 'longText' || n.type === 'long' || n.attrs?.points === 8) marks += Number(n.attrs?.points ?? 0);
    (n.content ?? []).forEach(walk);
  };
  r.tasks.forEach((t) => t.content && walk(t.content));
  assert.equal(marks, 20);
});

test('the words follow the house style', () => {
  for (const t of all) {
    const text = [t.name, t.about, t.group, ...(t.app === 'lessons' ? words(importLesson(t.text).tasks) : t.app === 'collab' ? words(t.content()) : [])].join('\n');
    assert.doesNotMatch(text, /\w!/, `${t.id}: no exclamation marks`);
    assert.doesNotMatch(text, /\b(students?|pupils?|customers?|users?)\b/i, `${t.id}: learners`);
    assert.doesNotMatch(text, /\b(color|center|organiz\w*|practicing|favorite)\b/i, `${t.id}: British English`);
    assert.doesNotMatch(text, /\.\.\./, `${t.id}: the ellipsis character`);
    // A lesson's gaps also take answers typed with a straight apostrophe.
    if (t.app !== 'lessons') assert.doesNotMatch(text, /\w'\w/, `${t.id}: curly quotes`);
    assert.doesNotMatch(text, /\p{Extended_Pictographic}/u, `${t.id}: no emoji`);
  }
});

test('a document’s preview and the file it makes are the same HTML', () => {
  for (const t of TEMPLATES.collab) {
    const html = docHtml(t.content());
    assert.ok(html.length > 100, t.id);
    for (const row of html.match(/<tr>.*?<\/tr>/g) ?? []) { const w = [...row.matchAll(/colwidth="(\d+)"/g)].map((m) => +m[1]); assert.ok(Math.abs(w.reduce((a, b) => a + b, 0) - 700) <= 2 && Math.min(...w) >= 90, `${t.id}: a table has room to write in: ${w}`); }
    assert.doesNotMatch(html, new RegExp(`<h[123]>${t.name}</h`), `${t.id}: its name is the document’s title, so it doesn’t start with it again`);
  }
  assert.equal(docHtml([{ type: 'paragraph', content: [{ type: 'text', text: 'a < b & “c”', marks: [{ type: 'bold' }] }] }]), '<p><strong>a &lt; b &amp; “c”</strong></p>');
  assert.match(docHtml([{ type: 'taskList', content: [{ type: 'taskItem', attrs: { checked: false }, content: [{ type: 'paragraph' }] }] }]), /^<ul data-type="taskList"><li data-type="taskItem" data-checked="false"><label>/);
  assert.throws(() => docHtml([{ type: 'chart' }]), /chart/);
});

test('pages to write on are one real A4 page, with everything on it', async () => {
  const { PDFDocument } = require('pdf-lib');
  for (const t of TEMPLATES.pdf) {
    for (const l of t.draw.lines) for (const [x, y] of [[l.x1, l.y1], [l.x2, l.y2]]) assert.ok(x >= 0 && x <= 595.3 && y >= 0 && y <= 841.9, `${t.id}: a line leaves the page`);
    const made = await pagePdf(t.draw);
    const pdf = await PDFDocument.load(made.bytes);
    assert.equal(pdf.getPageCount(), 1);
    assert.deepEqual([pdf.getPage(0).getWidth(), pdf.getPage(0).getHeight()].map(Math.round), [595, 842]);
    assert.ok(made.bytes.length < 60_000, `${t.id} is ${made.bytes.length} bytes`);
  }
});

test('groups keep the order templates are in, and lose none', () => {
  for (const list of Object.values(TEMPLATES)) {
    const g = groupsOf(list);
    assert.equal(g.flatMap((x) => x.items).length, list.length);
    assert.equal(g[0].name, list[0].group);
    assert.ok(g.length >= 2 && g.length <= 5);
  }
});

test('the row shows whole cards, more on a wider page, and at least two', () => {
  assert.equal(cardsThatFit(1342), 6);
  assert.equal(cardsThatFit(200 * 6 + 16 * 5), 6);
  assert.equal(cardsThatFit(200 * 6 + 16 * 5 - 1), 5);
  assert.ok(cardsThatFit(2462) > cardsThatFit(1822));
  assert.equal(cardsThatFit(0), 2);
});

test('whatever was saved about the start pages is safe to read', () => {
  assert.deepEqual(readPrefs(null), { folded: {}, view: 'list' });
  assert.deepEqual(readPrefs({ folded: { lessons: true, collab: false, pdf: 'yes' }, view: 'cards' }), { folded: { lessons: true }, view: 'cards' });
  assert.deepEqual(readPrefs({ folded: ['x'], view: 'tiles' }), { folded: {}, view: 'list' });
});
