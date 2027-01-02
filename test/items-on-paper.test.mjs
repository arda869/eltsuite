// Items on paper and on a small or dark screen: lists in table cells, pictures side by side, the teacher's next
// column, big mind maps, and Ctrl+Z after a button. Run: node --test test/items-on-paper.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile, writeFile, unlink } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { build } from 'esbuild';
import { withoutDesk } from '../scripts/device-layer.mjs';
import JSZip from 'jszip';

// Two files may differ only in the case of their first letter (PageExtras.tsx, pageExtras.ts): each import gets its own.
const exact = { name: 'exact', setup(b) { b.onResolve({ filter: /^\.\.?\// }, (a) => { const at = resolve(a.resolveDir, a.path); const path = ['.ts', '.tsx'].map((x) => at + x).find(existsSync); return path && { path }; }); } };

const built = await build({ stdin: { contents: "export { flattenTask, lessonDocx } from './src/lib/worksheet.ts'; export { lessonSurveyForm } from './src/lib/surveyPaper.ts'; export { inlineWorksheetHtml, worksheetHtml, allVersionsHtml } from './src/lib/worksheetHtml.ts'; export { undoesItself, undoKeyOf } from './src/editor/undoKey.ts';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, platform: 'node', format: 'esm', packages: 'external', write: false, jsx: 'automatic', loader: { '.css': 'text', '.svg': 'text', '.png': 'dataurl', '.jpg': 'dataurl', '.webp': 'dataurl' }, define: { 'import.meta.env': '{}' }, plugins: [withoutDesk(), exact], logLevel: 'error' });
const target = new URL('./.items-on-paper.mjs', import.meta.url);
await writeFile(target, built.outputFiles[0].text);
const M = await import(target.href).finally(() => unlink(target));

const T = (text) => ({ type: 'text', text }), P = (...c) => ({ type: 'paragraph', content: c.map((x) => (typeof x === 'string' ? T(x) : x)) });
const G = (id, answer) => ({ type: 'gap', attrs: { id, answers: [answer] } }), li = (...c) => ({ type: 'listItem', content: [P(...c)] });
const task = (...content) => ({ id: 't', title: '', instructions: 'Try this.', content: { type: 'doc', content } });
const table = (...cells) => ({ type: 'table', attrs: {}, content: [{ type: 'tableRow', content: cells.map((content) => ({ type: 'tableCell', content })) }] });
const print = (t, o = {}) => M.worksheetHtml('Lesson', [{ kind: 'task', task: M.flattenTask(t, o.lessonStyle) }], { header: true, key: true, ...o });

test('a list in a table cell keeps a line, and its bullet or number, for each of its items', () => {
  const t = task(table([{ type: 'bulletList', content: [li('apples'), li('pears')] }], [{ type: 'orderedList', attrs: { start: 3 }, content: [li('one ', G('q1', 'first')), li('two')] }], [P('plain'), P('lines')]));
  const flat = M.flattenTask(t), html = M.inlineWorksheetHtml(flat, {}), one = flat.blocks[0];
  assert.match(html, /<p class="li bullet"[^>]*>.*?apples.*?<\/p><p class="li bullet"[^>]*>.*?pears/s);
  assert.match(html, /3\.<\/span><span>.*?one.*?4\.<\/span><span>.*?two/s);
  assert.deepEqual(one.rows[0], ['• apples\n• pears', '3. one \n4. two', 'plainlines']);
  assert.equal(one.cellBlocks[0][2], null, 'lines of text print as before');
  assert.deepEqual(flat.answers.map((a) => a.text), ['first']);
  assert.equal(flat.marks, 1, 'a question in the list counts once');
});

test('pictures side by side keep the widths they were given', () => {
  const pic = (attrs) => ({ type: 'picture', attrs: { src: 'data:image/png;base64,AA', alt: '', size: 'm', ...attrs } });
  const html = M.inlineWorksheetHtml(M.flattenTask(task(P(pic({ print: { mm: 90, hmm: 20 } }), pic()), P(pic({ w: 200 }), pic({ w: 200 })), P(pic(), ' and ', pic()))), {});
  assert.deepEqual([...html.matchAll(/class="pics" style="grid-template-columns:([^"]+)"/g)].map((m) => m[1]), ['minmax(0,90mm) minmax(0,46mm)', 'minmax(0,30.7mm) minmax(0,30.7mm)']);
});

test('Next column puts the two parts side by side on paper, as on screen', () => {
  const t = task(P('Read this.'), { type: 'columnBreak' }, P('Now ', G('q1', 'write'), '.'));
  const two = /<div class="ws-two"><div><p[^>]*>Read this\.<\/p><\/div><div><p/;
  assert.match(print(t), two);
  assert.match(print(t), /<div class="unit task" data-wide="1"/, 'it goes across the page');
  assert.match(print(t, { density: 'dense' }), two);
  assert.match(print({ ...t, layout: 'two-wide' }), /class="ws-two wide"/);
  // Under one another where they are on screen, and when there is nothing for one side or a page break in the task.
  assert.doesNotMatch(print(t, { lessonStyle: 'young' }), /<div class="ws-two/);
  assert.doesNotMatch(print(task({ type: 'columnBreak' }, P('Only this.'))), /<div class="ws-two/);
  assert.doesNotMatch(print(task(P('a'), { type: 'docPageBreak' }, P('b'), { type: 'columnBreak' }, P('c'))), /<div class="ws-two/);
  assert.deepEqual(M.flattenTask(t).answers.map((a) => a.text), ['write']);
});

test('the words of a pyramid keep inside each band’s narrowest line on paper', () => {
  const cell = { type: 'diagramCell', attrs: {}, content: [P('A long line of words')] };
  const html = M.inlineWorksheetHtml(M.flattenTask(task({ type: 'diagram', attrs: { id: 'd', kind: 'pyramid', title: '', labels: [] }, content: [cell, cell, cell] })), {});
  const bands = [...html.matchAll(/style="width:([\d.]+)%;padding-inline:calc\(([\d.]+)% \+ 1mm\);clip-path:polygon\(([\d.]+)% 0/g)].map((m) => m.slice(1).map(Number));
  assert.equal(bands.length, 3);
  for (const [w, pad, cut] of bands) assert.ok(Math.abs(pad - (cut * w) / 100) < 0.2, `${pad}% each side for a cut of ${cut}% of ${w}%`);
});

test('Ctrl+Z after a button undoes in the task; a text field undoes its own typing', () => {
  const at = (tagName, type, inText = false) => ({ tagName, type, closest: () => (inText ? {} : null) });
  for (const x of [null, at('BODY'), at('BUTTON', 'button'), at('INPUT', 'checkbox'), at('INPUT', 'range'), at('SELECT')]) assert.equal(M.undoesItself(x), false, x?.tagName);
  for (const x of [at('INPUT', 'text'), at('INPUT', 'number'), at('INPUT', undefined), at('TEXTAREA'), at('SPAN', undefined, true)]) assert.equal(M.undoesItself(x), true, x.tagName);
  const key = (k, o = {}) => M.undoKeyOf({ key: k, ctrlKey: true, metaKey: false, shiftKey: false, altKey: false, ...o });
  assert.deepEqual([key('z'), key('Z', { shiftKey: true }), key('y'), key('z', { ctrlKey: false }), key('z', { altKey: true }), key('a')], ['undo', 'redo', 'redo', null, null, null]);
});

test('on a phone and in the dark, nothing of an item is lost', async () => {
  const css = await readFile('src/styles.css', 'utf8'), panels = await readFile('src/editor/picture-panels.css', 'utf8');
  const phone = [...css.matchAll(/@media \(max-width: 640px\) \{\n([\s\S]*?)\n\}/g)].map((m) => m[1]).find((x) => x.includes('.dg-axis'));
  assert.doesNotMatch(phone, /\.dg-axis[^{]*\{[^}]*display: none/, 'Four squares keeps all four names');
  assert.match(phone, /\.k-cline \.dg-cells \{ grid-template-columns: minmax\(0, 1fr\)/, 'a cline has one box to a line');
  assert.match(/\.pp-bubble \{[^}]*\}/.exec(panels)[0], /background: var\(--paper\); color: var\(--ink\)/, 'a bubble’s words and paper change together');
});

test('a diagram too wide for its column goes down it, with every box in it', () => {
  const cell = (words, attrs = {}) => ({ type: 'diagramCell', attrs, content: [P(words)] }), words = ['sightseeing', 'reservation', 'restaurant', 'timetable', 'aeroplane', 'passport', 'suitcase', 'souvenir', 'museum'];
  const page = (kind, columns, list) => print(task({ type: 'diagram', attrs: { id: 'd', kind, title: '', labels: ['Hot', 'Cold'] }, content: list }), { columns }).split('<body')[1];
  const has = (html, name) => { assert.match(html, new RegExp(`<[^>]+class="[^"]*${name}`)); for (const w of words) assert.match(html, new RegExp(w)); };
  const mind = [cell('Travel'), ...words.map((w) => cell(w))];
  has(page('mind', 1, mind), 'dgw-mid');
  has(page('mind', 2, mind), 'dgw-out');
  has(page('tree', 2, mind), 'dgw-out');
  const cline = ['freezing', 'lukewarm', 'scorching', 'warm', 'hot'].map((w) => cell(w));
  assert.match(page('cline', 2, cline), /class="dgw-fall"/);
  assert.match(page('cline', 1, cline), /class="dgw-cols"/);
});

test('questions in table cells print whole, with their answers in the key and in Word', async () => {
  const pq = (kind, data) => ({ type: 'pq', attrs: { id: kind, kind, data } });
  const t = task(table(
    [P('She ', G('g', 'went'), ' home.')],
    [pq('crossword', { words: [{ word: 'cat', clue: 'a small pet' }, { word: 'tea', clue: 'a hot drink' }] })],
    [{ type: 'clock', attrs: { id: 'ck', mode: 'set', prompt: 'Half past seven', answer: '7:30' } }],
    [{ type: 'calendar', attrs: { id: 'cal', title: 'My week', mode: 'slots', view: 'week', days: 5, from: 9, to: 12, step: 60, slots: [{ id: 's1', day: 0, time: '09:00', text: 'Swimming' }, { id: 's2', day: 1, time: '10:00', text: '', blank: true, answers: ['dentist'] }] } }],
  ));
  const html = print(t), key = html.lastIndexOf('went'), learner = html.slice(html.indexOf('<body'), key);
  for (const said of ['a small pet', 'a hot drink', 'Half past seven', 'My week', 'Swimming']) assert.match(learner, new RegExp(said));
  assert.match(learner, /<td[^>]*>(?:(?!<\/td>).)*<table class="[^"]*puzzle/s, 'the crossword has its grid, in the cell');
  assert.match(learner, /<td[^>]*>(?:(?!<\/td>).)*<svg/s, 'the clock is drawn, in the cell');
  assert.match(learner, /data-wide="1"/, 'it goes across the page');
  assert.doesNotMatch(learner, /dentist|7:30/, 'no answer on the learners’ page');
  const young = print(t, { lessonStyle: 'young' });
  assert.match(young, /\.unit table:not\(\.tbl-set, \.puzzle, \.cal-p \*\) > \* > tr > :is\(td, th\)/, 'Young learner’s table colours leave a crossword’s squares and a calendar alone');
  const answers = M.flattenTask(t).answers.map((a) => a.text).join(' ');
  for (const a of ['went', 'CAT', 'dentist']) assert.match(answers, new RegExp(a, 'i'));
  assert.match(answers, /7:30|half past seven/i);
  const zip = await JSZip.loadAsync(await (await M.lessonDocx('Lesson', [{ kind: 'task', task: M.flattenTask(t) }], { header: true, key: true })).arrayBuffer());
  const word = await zip.file('word/document.xml').async('string');
  for (const said of ['a small pet', 'Half past seven', 'Swimming']) assert.match(word, new RegExp(said));
});

test('a question in a closed reveal box prints in its place with its number; the rest of the box stays with the answers', () => {
  const box = (...content) => ({ type: 'reveal', attrs: { id: 'r', label: 'Need help?', open: false }, content });
  const t = task(box(P('Hint: think of the past.'), P('Yesterday I ', G('a', 'went'), ' home.')), P('She ', G('b', 'saw'), ' him.'));
  const flat = M.flattenTask(t), page = M.inlineWorksheetHtml(flat, {}), sheet = print(t);
  assert.match(page, /Yesterday I/); assert.ok(page.indexOf('Yesterday I') < page.indexOf('She '));
  assert.doesNotMatch(page, /Hint|went|saw/, 'nothing hidden is on the learners’ page');
  assert.deepEqual(flat.answers.filter((x) => x.n).map((x) => [x.n, x.text]), [[1, 'went'], [2, 'saw']]);
  assert.equal(flat.answers.find((x) => x.label === 'Need help?')?.text, 'Hint: think of the past.');
  assert.match(sheet, /went/);
  const keyed = M.flattenTask({ ...t, keyed: true });
  assert.deepEqual(keyed.answers.filter((x) => x.n).map((x) => x.n), [1, 2]);
  const ending = M.flattenTask(task(box(P('The driver was his brother.')), P('She ', G('b', 'saw'), ' him.')));
  assert.doesNotMatch(M.inlineWorksheetHtml(ending, {}), /brother/);
});

test('faces and thumbs on paper are the ones on screen: five in a survey, four in a reflection, three thumbs', () => {
  const one = (type, attrs) => (M.inlineWorksheetHtml(M.flattenTask(task({ type, attrs })), {}).match(/<div class="fi-faces">(.*?)<\/div>/)[1].match(/<svg/g)).length;
  const q = (type) => ({ id: 'q', type, prompt: 'How was it?' });
  assert.equal(one('survey', { id: 's', questions: [q('emoji')] }), 5);
  assert.equal(one('survey', { id: 's', questions: [q('thumbs')] }), 3);
  assert.equal(one('reflect', { id: 's', items: [q('faces')] }), 4);
});

test('shapes, pictures and codes on a PDF page print with it, and the answer key does not', () => {
  const box = (attrs, words = '') => ({ type: 'pdfBox', attrs: { page: 0, x: 0.1, y: 0.1, w: 0.3, ...attrs }, content: [P(words || ' ')] });
  const flat = M.flattenTask(task({ type: 'pdfBlock', attrs: { src: 'media:one', pages: [{ w: 595, h: 842 }], title: 'Map' }, content: [
    { type: 'pdfShape', attrs: { page: 0, kind: 'tick', x1: 0.1, y1: 0.1, x2: 0.2, y2: 0.2, color: 'ink' } },
    box({ art: { kind: 'qr', url: 'https://example.org/a', title: 'Listen', video: false } }),
    box({ key: true, art: { kind: 'pic', src: 'data:image/png;base64,KEY', alt: 'key', ar: 1 } }),
    box({ key: true }, 'the answers')] }));
  const { key } = flat.blocks.flatMap((b) => b.runs ?? []).find((r) => r.pic).pic, drawn = JSON.parse(key.slice(key.indexOf('#') + 1));
  assert.deepEqual(drawn.map((d) => [d.type, d.kind ?? d.art.title]), [['pdfShape', 'tick'], ['pdfBox', 'Listen']]);
  assert.doesNotMatch(JSON.stringify(flat), /the answers|KEY/);
});

test('pages taken from a PDF keep their numbers on paper, whether the lesson has only those pages or the whole PDF', () => {
  const pics = (attrs) => M.flattenTask(task({ type: 'pdfBlock', attrs: { src: 'media:one', pages: [{ w: 595, h: 842 }, { w: 595, h: 842 }], title: 'Map', ...attrs }, content: [] })).blocks.flatMap((b) => b.runs ?? []).flatMap((r) => (r.pic ? [[r.pic.src, r.pic.alt]] : []));
  assert.deepEqual(pics({ first: 0, begins: 4 }), [['pdf-page:1:media:one', 'Page 5'], ['pdf-page:2:media:one', 'Page 6']]);
  assert.deepEqual(pics({ first: 4 }), [['pdf-page:5:media:one', 'Page 5'], ['pdf-page:6:media:one', 'Page 6']]);
});

test('the key leaves out questions without an answer: a task with none says so once, or nothing when no task has any', () => {
  const open = (id) => ({ type: 'gap', attrs: { id, answers: [] } }), row = (n, ...c) => ({ type: 'tableRow', content: [String(n), ...c].map((x) => ({ type: 'tableCell', content: [P(x)] })) });
  const own = { ...task({ type: 'table', attrs: {}, content: [row(1, open('a'), open('b')), row(2, open('c'), open('d'))] }), id: 'own' }, right = { ...task(P('She ', G('e', 'has'), ' gone and ', open('f'), '.')), id: 'right' };
  const key = (tasks, o) => M.worksheetHtml('Lesson', tasks.map((t) => ({ kind: 'task', task: M.flattenTask(t) })), { header: true, key: true, ...o });
  for (const o of [{}, { notes: true, guide: { facts: [] } }]) {
    const both = key([own, right], o), units = [...both.matchAll(/<div class="unit key[^]*?<\/div><\/div>/g)].map((m) => m[0]).join('');
    assert.equal(both.match(/Learners’ own answers\./g)?.length, 1);
    assert.doesNotMatch(units, /<\/b>[\s,;]*<\/p>/, 'no number or comma stands alone'); assert.match(units, /has/);
    assert.doesNotMatch(key([own], o), /Learners’ own answers/);
  }
});

test('a box to tick prints as a box, with no number and no answer', () => {
  const tick = (id, text) => ({ type: 'choice', attrs: { id, options: [text, ''], correct: [], multi: true, display: 'radio' } });
  const flat = M.flattenTask(task(P(tick('t1', 'dance')), P(tick('t2', 'sing')), P('I ', G('g1', 'can'), ' and ', G('g2', 'will'), '.')));
  assert.match(M.inlineWorksheetHtml(flat, {}), /☐ dance.*☐ sing/s);
  assert.deepEqual(flat.answers.map((a) => [a.n, a.text]), [[1, 'can'], [2, 'will']]);
});

test('the answers to matching have each question’s number once, with no range in front', () => {
  const match = (id, n) => ({ type: 'match', attrs: { id, pairs: Array.from({ length: n }, (_, i) => ({ left: `left ${i}`, right: `right ${i}` })) } });
  const key = (html) => (html.split('id="keys')[1] ?? html).replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const html = key(print(task(P('One ', G('q1', 'first')), match('q2', 3))));
  assert.match(html, /2 [a-c], 3 [a-c], 4 [a-c]/);
  assert.doesNotMatch(html, /2–4/);
  // The statements of a question pack too, with the numbers they have on the page.
  const pack = { type: 'pq', attrs: { id: 'q2', kind: 'matching', data: { options: ['A', 'B'], names: ['', ''], statements: [{ text: 'He is tall.', answer: 1 }, { text: 'She is short.', answer: 0 }] } } };
  const two = key(print(task(P('One ', G('q1', 'first')), pack)));
  assert.match(two, /2 [AB] · 3 [AB]/); assert.doesNotMatch(two, /2–3|1 [AB] ·/);
});

test('a survey from Surveys prints in a lesson with its questions, and an anonymous one doesn’t', () => {
  const q = (id, type, more = {}) => ({ id, type, prompt: `Question ${id}?`, ...more });
  const form = { sections: [{ questions: [q('a', 'single', { options: ['Yes', 'No'], other: true }), q('b', 'grid', { prompt: 'What do you think?', rows: ['It was clear', 'It was fun'], options: ['Agree', 'Disagree'] })] }, { questions: [q('c', 'nps'), q('d', 'text'), q('e', 'yesno')] }] };
  const items = M.lessonSurveyForm({ form, when: { d: 'Only if question 1 is “No”.' } });
  assert.deepEqual(items.map((x) => [x.type, x.prompt]), [['choice', 'Question a?'], ['choice', 'What do you think? It was clear'], ['choice', 'What do you think? It was fun'], ['choice', 'Question c?'], ['text', 'Question d? (Only if question 1 is “No”.)'], ['choice', 'Question e?']]);
  assert.deepEqual(items[0].options, ['Yes', 'No', 'Other: ____________']); assert.equal(items[3].options.length, 11); assert.equal(items[5].options.length, 2);
  const paper = (attrs) => M.inlineWorksheetHtml(M.flattenTask({ title: 'T', content: { type: 'doc', content: [{ type: 'askSurvey', attrs: { survey: 'x', title: 'Our course', form, when: {}, ...attrs } }] } }));
  assert.match(paper({ anonymous: false }), /It was fun/); assert.doesNotMatch(paper({ anonymous: true }), /It was fun/); assert.match(paper({ anonymous: true }), /on your phone or computer/);
});

test('what a lesson keeps of a survey has no points, and names questions by their numbers on paper', async () => {
  // Nothing here is asked of Firebase, so its modules are left out.
  const none = { name: 'no-firebase', setup(b) { b.onResolve({ filter: /^firebase\/|\/firebase$/ }, () => ({ path: 'none', namespace: 'none' })); b.onLoad({ filter: /.*/, namespace: 'none' }, () => ({ contents: 'module.exports = {};', loader: 'js' })); } };
  const out = await build({ stdin: { contents: "export { forLesson } from './src/surveys/inLesson.ts';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, platform: 'node', format: 'esm', packages: 'external', write: false, jsx: 'automatic', loader: { '.css': 'empty', '.svg': 'text', '.png': 'dataurl', '.webp': 'dataurl' }, define: { 'import.meta.env': '{}' }, plugins: [none, withoutDesk(), exact], logLevel: 'error' });
  const at = new URL('./.survey-in-lesson.mjs', import.meta.url); await writeFile(at, out.outputFiles[0].text);
  const { forLesson } = await import(at.href).finally(() => unlink(at));
  const q = (id, type, more = {}) => ({ id, type, prompt: `About ${id}?`, ...more }), rule = (id, a) => ({ rules: [{ q: id, is: 'is', a }] });
  const kept = forLesson({ id: 'f1', title: 'Our course', owner: 't1', ownerName: 'Ana', survey: { sections: [
    { id: 's1', title: '', text: '', questions: [q('g', 'grid', { rows: ['Clear', 'Fun', 'Fast'], options: ['No', 'Yes'] }), q('a', 'single', { options: ['Yes', 'No'], points: [7, 0] })], next: [{ when: rule('a', 1), to: 's3' }] },
    { id: 's2', title: 'More', text: '', questions: [q('b', 'text', { showIf: rule('a', 0) })] },
    { id: 's3', title: 'Last', text: '', questions: [q('c', 'text')] }] } });
  assert.doesNotMatch(JSON.stringify(kept), /points|7/);
  // The three statements are 1 to 3 on paper, so the next question is 4, and the last section starts at 6.
  assert.match(kept.when.a, /^If question 4 is “No”, go to question 6\.$/); assert.match(kept.when.b, /^Only if question 4 is “Yes”\.$/);
  const items = M.lessonSurveyForm(kept); assert.equal(items[3].prompt.startsWith('About a?'), true); assert.equal(items[5].prompt, 'About c?');
});

test('cards to cut out that are the same in every version print once, and both versions say which worksheet they are', () => {
  const bingo = { id: 'same', title: 'Food bingo', content: { type: 'doc', content: [{ type: 'communicativeActivity', attrs: { id: 'b', kind: 'bingo', instruction: '', settings: { printCards: 2, gridSize: 3 } }, content: Array.from({ length: 12 }, (_, i) => ({ type: 'activityItem', attrs: { id: 'w' + i, title: 'word' + i }, content: [{ type: 'paragraph' }] })) }] } };
  const own = (letter) => ({ id: 'read' + letter, family: 'read', variant: letter, title: 'Read', content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Text ' + letter }] }] } });
  const version = (letter) => ({ letter, items: [own(letter), bingo].map((t) => ({ kind: 'task', task: M.flattenTask(t) })) });
  const sheets = (html) => (html.match(/class="ws-src"[^>]*data-form="cards"/g) ?? []).length, o = { header: true, key: false };
  assert.equal(sheets(M.worksheetHtml('Lesson', version('B').items, o)), 1, 'one version on its own has them');
  assert.equal(sheets(M.allVersionsHtml('Lesson', [version('A'), version('B')], o)), 1);
});
