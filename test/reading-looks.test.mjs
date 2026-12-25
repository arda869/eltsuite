// The ten reading looks (src/editor/readingLooks.ts): changing a box's look never loses a word, a menu's
// prices, the words Word gets, and the plain-text format.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { LOOKS, OLD_SPEECH } from './reading-looks-fixture.mjs';

const { outputFiles } = await build({
  stdin: { contents: "export * from './src/editor/readingLooks.ts'; export { exportLesson, importLesson } from './src/lib/textformat.ts';", resolveDir: new URL('..', import.meta.url).pathname, loader: 'ts' },
  bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'silent',
  // The text format makes ids with tasks.ts, which reaches the whole app: a plain counter is enough here.
  plugins: [{ name: 'ids', setup(b) { b.onResolve({ filter: /\/tasks$/ }, () => ({ path: 'ids', namespace: 'ids' })); b.onLoad({ filter: /.*/, namespace: 'ids' }, () => ({ contents: 'let n = 0; export const newId = () => "id" + n++;' })); } }],
});
const L = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'));
const words = (n) => L.plainWords(n).replace(/[^\p{L}\p{N}]/gu, '');
const every = (n, f) => { f(n); (n.content ?? []).forEach((c) => every(c, f)); };

test('every look is in the fixture, and its pieces are its own', () => {
  assert.deepEqual(Object.keys(LOOKS), Object.keys(L.READING));
  for (const [style, box] of Object.entries(LOOKS)) assert.equal(box.content.some((n) => n.type === 'textBoxPart'), !!L.READING[style].part, style);
});

test('changing the look keeps every word, from any look to any other and back to a plain box', () => {
  for (const [from, box] of Object.entries(LOOKS)) for (const to of [...Object.keys(L.READING), 'box', 'paper', 'email']) {
    const next = L.boxInStyle(box, to);
    assert.equal(next.attrs.style, to);
    for (const p of box.content) for (const n of p.type === 'textBoxPart' ? p.content : [p]) assert.ok(words({ content: next.content }).includes(words(n)), `${from} to ${to} lost “${L.plainWords(n)}”`);
    const parts = next.content.filter((n) => n.type === 'textBoxPart');
    assert.equal(parts.length > 0, !!L.READING[to]?.part, `${from} to ${to}`);
    if (!L.READING[to]?.part) every(next, (n) => assert.ok(!['textBoxPart', 'boxLine'].includes(n.type), `${from} to ${to} left a ${n.type}`));
    // Small ads have no title of their own, and not every look has a photo: there they are in the text.
    if (to !== 'ads') assert.ok(next.attrs.label.includes(box.attrs.label));
    const photos = [next.attrs.src]; every(next, (n) => n.type === 'picture' && photos.push(n.attrs.src));
    if (box.attrs.src) assert.ok(photos.includes(box.attrs.src), `${from} to ${to} hid the photo`);
  }
});

// The words of a box anyone can see: its text, and the lines of the frame its look draws.
const seen = (box) => {
  const a = box.attrs, w = L.boxWords(a), drawn = L.isReading(a.style) ? [...w.before, ...w.after].map((x) => x.t) : [a.label, a.style === 'email' ? a.meta : ''];
  return words({ content: [{ text: drawn.join(' ') }, ...box.content] });
};
test('changing the look never hides a line of the frame, and going back puts each in its place', () => {
  for (const [from, box] of Object.entries(LOOKS)) for (const to of [...Object.keys(L.READING), 'box', 'paper', 'email', 'browser']) {
    const next = L.boxInStyle(box, to), m = box.attrs.more ?? {};
    for (const t of [box.attrs.label, m.intro, m.byline, m.paper, m.price, m.verdict, m.address, m.caption]) if (t) assert.ok(seen(next).includes(words({ text: t })), `${from} to ${to} hid “${t}”`);
    const back = L.boxInStyle(next, from);
    assert.deepEqual({ ...back.attrs, more: back.attrs.more ?? {} }, { ...box.attrs, more: m }, `${from} to ${to} and back`);
    if (!L.READING[from].part) assert.deepEqual(back.content.filter((n) => !L.isBlank(n)).map(words), box.content.map(words), `${from} to ${to} and back`);
  }
});
test('a date or a town is never shown as who an email is from, and the sender is never a headline’s date', () => {
  assert.equal(L.boxInStyle(LOOKS.cutting, 'email').attrs.meta, '');
  assert.equal(L.boxInStyle(LOOKS.guide, 'browser').attrs.label, '48 hours in Lisbon');
  const mail = { type: 'textBox', attrs: { style: 'email', label: 'Hello', meta: 'Sara' }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Hi.' }] }] };
  const cut = L.boxInStyle(mail, 'cutting');
  assert.equal(cut.attrs.meta, '');
  assert.ok(words({ content: cut.content }).includes('Sara'));
  assert.deepEqual([L.boxInStyle(L.boxInStyle(cut, 'box'), 'email').attrs.meta, L.boxInStyle(cut, 'message').attrs.meta], ['Sara', '']);
});
test('words from the frame the teacher has changed in the text stay as they are', () => {
  const next = L.boxInStyle(LOOKS.feature, 'box'), at = next.content.findIndex((n) => words(n).startsWith('Foroneweek'));
  next.content[at] = { type: 'paragraph', content: [{ type: 'text', text: 'For two weeks.' }] };
  const back = L.boxInStyle(next, 'feature');
  assert.equal(back.attrs.more.intro, undefined);
  assert.ok(back.content.some((n) => L.plainWords(n) === 'For two weeks.'));
  assert.equal(back.attrs.more.byline, 'Words by Ella Moss');
});
test('a photo of a person is a picture in a look without people, and theirs again after', () => {
  const ads = L.boxInStyle(LOOKS.profiles, 'ads');
  assert.ok(ads.content.filter((n) => n.type === 'textBoxPart').every((n) => !n.attrs.src && n.content.some((c) => c.content?.[0]?.type === 'picture')));
  assert.deepEqual(L.boxInStyle(ads, 'profiles').content.map((n) => n.attrs), LOOKS.profiles.content.map((n) => n.attrs));
});
test('a list becomes the answers of a quiz with every word in it', () => {
  const para = (t) => ({ type: 'paragraph', content: [{ type: 'text', text: t }] }), li = (...content) => ({ type: 'listItem', content });
  const list = { type: 'bulletList', content: [li(para('one'), para('more')), li(para('two'), { type: 'bulletList', content: [li(para('inner')), li(para('last'))] }), li(para('three'), { type: 'table', content: [{ type: 'tableRow', content: [{ type: 'tableCell', content: [para('cell')] }] }] })] };
  const quiz = L.boxInStyle({ type: 'textBox', attrs: { style: 'box', label: '', meta: '' }, content: [para('What do you do?'), list] }, 'quiz');
  for (const w of ['one', 'more', 'two', 'inner', 'last', 'three', 'cell']) assert.ok(words({ content: quiz.content }).includes(w), w);
  assert.equal(quiz.content[0].content.filter((n) => n.attrs?.as === 'option').length, 3);
});

test('photos of people come along to a look without people', () => {
  const pictures = []; every(L.boxInStyle(LOOKS.profiles, 'box'), (n) => n.type === 'picture' && pictures.push(n.attrs.src));
  assert.equal(pictures.length, 3);
});

test('a new look starts empty, with places to type', () => {
  for (const style of Object.keys(L.READING)) {
    const c = L.startContent(style);
    assert.ok(c.length && c.every(L.isBlank), style);
    assert.equal(L.boxInStyle({ type: 'textBox', attrs: { style: 'box', label: '', meta: '', tone: 'grey' }, content: [{ type: 'paragraph' }] }, style).attrs.tone, L.READING[style].tone);
  }
});

test('a gap in a line is not an empty line', () => assert.equal(L.isBlank(L.line('option', [{ type: 'gap', attrs: { id: 'g' } }])), false));

test('a menu’s prices get its sign only when they are typed as numbers', () => {
  assert.equal(L.pricePrefix('4.50', {}), '£');
  assert.equal(L.pricePrefix('4.50', { currency: '€' }), '€');
  assert.equal(L.pricePrefix('4.50', { currency: '' }), '');
  assert.equal(L.pricePrefix('from £3', {}), '');
});

test('Word gets the headline, the introduction and the rating as text', () => {
  const at = (s) => { const w = L.boxWords(LOOKS[s].attrs); return [...w.before, ...w.after].map((x) => x.t).join('\n'); };
  assert.ok(at('feature').includes('The town that switched off') && at('feature').includes('For one week'));
  assert.ok(at('review').includes('★★★★☆') && at('review').includes('Verdict: A slow start'));
  assert.ok(at('postcard').includes('14 Park Road'));
  assert.ok(at('guide').startsWith('City breaks\n48 hours in Lisbon'));
});

test('the text format keeps every look whole, and an old speech bubble', () => {
  for (const box of [...Object.values(LOOKS), OLD_SPEECH, L.boxInStyle(LOOKS.cutting, 'feature')]) {
    const back = L.importLesson(L.exportLesson('Looks', [{ title: 'Read', kind: 'task', content: { type: 'doc', content: [box] } }]));
    assert.deepEqual(back.errors, []);
    const found = back.tasks[0].content.content.find((n) => n.type === 'textBox');
    assert.equal(found.attrs.style, box.attrs.style);
    assert.equal(words(found), words(box));
    if (box !== OLD_SPEECH) assert.deepEqual(found, box);
  }
});
