// A lesson's picture credits: gathered once, at its end (src/lib/pictureCredits.ts). Run: node --test test/picture-credits.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { writeFile, unlink } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { build } from 'esbuild';
import { withoutDesk } from '../scripts/device-layer.mjs';

// Two files may differ only in the case of their first letter (PageExtras.tsx, pageExtras.ts): each import gets its own.
const exact = { name: 'exact', setup(b) { b.onResolve({ filter: /^\.\.?\// }, (a) => { const at = resolve(a.resolveDir, a.path); const path = ['.ts', '.tsx'].map((x) => at + x).find(existsSync); return path && { path }; }); } };
const built = await build({ stdin: { contents: "export * from './src/lib/pictureCredits.ts'; export { flattenTask } from './src/lib/worksheet.ts'; export { worksheetHtml, sheetParts } from './src/lib/worksheetHtml.ts'", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, platform: 'node', format: 'esm', packages: 'external', write: false, jsx: 'automatic', loader: { '.css': 'text', '.svg': 'text', '.png': 'dataurl', '.jpg': 'dataurl', '.webp': 'dataurl' }, define: { 'import.meta.env': '{}' }, plugins: [withoutDesk(), exact], logLevel: 'error' });
const target = new URL('./.picture-credits.mjs', import.meta.url);
await writeFile(target, built.outputFiles[0].text);
const { creditsIn, creditLines, creditText, shortAddress, besidePhoto, flattenTask, worksheetHtml, sheetParts } = await import(target.href).finally(() => unlink(target));

const commons = (name, who, id, licence = 'CC BY 4.0') => `“${name}”${who ? ` by ${who}` : ''}, ${licence}, via Wikimedia Commons. Source: https://commons.wikimedia.org/?curid=${id}. Licence: https://creativecommons.org/licenses/by/4.0`;
const pic = (credit, alt = 'A cat', src = 'data:image/png;base64,CAT') => ({ type: 'paragraph', content: [{ type: 'picture', attrs: { src, size: 's', alt, credit } }] });
const p = (text) => ({ type: 'paragraph', content: [{ type: 'text', text }] });
const doc = (...content) => ({ type: 'doc', content });
const said = (...content) => creditLines(creditsIn(doc(...content))).map(creditText);
const flat = (id, content, more = {}) => ({ kind: 'task', task: flattenTask({ id, title: 'Task ' + id, instructions: 'Do it.', content: doc(...content), ...more }) });
const part = (html, id) => html.match(new RegExp(`<template id="${id}">([\\s\\S]*?)</template>`))?.[1] ?? '';

test('a credit is short: the name, the maker, the licence and where it came from', () => {
  assert.deepEqual(said(pic(commons('Cat asleep.jpg', 'Ann Lee', 7))), ['“Cat asleep” by Ann Lee, CC BY 4.0, Wikimedia Commons, commons.wikimedia.org/?curid=7']);
  const [line] = creditLines(creditsIn(doc(pic(commons('Cat', 'Ann Lee', 7)))));
  assert.deepEqual(line.filter((x) => x.url).map((x) => x.url), ['https://creativecommons.org/licenses/by/4.0', 'https://commons.wikimedia.org/?curid=7']);
  assert.equal(shortAddress('https://www.example.org/a/'), 'example.org/a');
});

test('pictures from Pixabay and Pexels are credited the same way, once for each maker', () => {
  // The form functions/stock writes: the same as Wikimedia Commons'.
  const stock = (name, who, licence, via, at) => pic(`“${name}” by ${who}, ${licence}, via ${via}. Source: ${at}`, 'Rain');
  assert.deepEqual(said(
    stock('rain, window, weather', 'Test Maker', 'Pixabay Content License', 'Pixabay', 'https://pixabay.com/photos/rain-1/'),
    stock('rain, window, weather', 'Test Maker', 'Pixabay Content License', 'Pixabay', 'https://pixabay.com/photos/rain-1/'),
    stock('Rain on a window', 'Other Maker', 'Pexels License', 'Pexels', 'https://www.pexels.com/photo/7/'),
  ), [
    '“rain, window, weather” by Test Maker, Pixabay Content License, Pixabay, pixabay.com/photos/rain-1',
    '“Rain on a window” by Other Maker, Pexels License, Pexels, pexels.com/photo/7',
  ]);
});

test('each source once, and two pictures by one maker share a line', () => {
  const cat = commons('Cat', 'Ann, Lee', 7);
  assert.deepEqual(said(pic(cat), pic(cat), pic(commons('Dog', 'Ann, Lee', 8)), pic(commons('Map', '', 9, 'Public domain'))), [
    '“Cat” (commons.wikimedia.org/?curid=7) and “Dog” (commons.wikimedia.org/?curid=8) by Ann, Lee, CC BY 4.0, Wikimedia Commons',
    '“Map”, Public domain, Wikimedia Commons, commons.wikimedia.org/?curid=9',
  ]);
  assert.deepEqual(said(pic(cat), pic(commons('Dog', 'Ann, Lee', 8, 'CC0'))), ['“Cat” (CC BY 4.0, commons.wikimedia.org/?curid=7) and “Dog” (CC0, commons.wikimedia.org/?curid=8) by Ann, Lee, Wikimedia Commons']);
});

test('a credit in the teacher’s own words is kept, with the name of its picture', () => {
  assert.deepEqual(said(pic('Photo by Sam', 'A red bus'), pic('Photo by Sam', 'A tram'), pic('Bridge by Jo, https://www.example.org/b.', 'Bridge')), ['A red bus and A tram: Photo by Sam', 'Bridge by Jo, example.org/b.']);
  assert.deepEqual(said(pic(''), pic(null), pic('Gone', 'x', '')), []);
});

test('a reading’s typed credit stays beside its photo, and one from a library goes to the end', () => {
  const box = (credit) => ({ type: 'textBox', attrs: { style: 'feature', src: 'media:1', more: { alt: 'A town', credit } }, content: [p('Words')] });
  assert.deepEqual(said(box('Photo: Ann Lee')), []); assert.equal(besidePhoto('Photo: Ann Lee'), 'Photo: Ann Lee');
  assert.equal(said(box(commons('Town', 'Ann', 3))).length, 1); assert.equal(besidePhoto(commons('Town', 'Ann', 3)), '');
});

test('a game’s pictures and an imported task’s line count too', () => {
  const mini = { type: 'miniGame', attrs: { mini: { game: 'track', items: [{ w: 'cat', c: '', p: ['media:c'], about: { w0: { alt: 'A cat', credit: 'By Jo' } } }, { w: 'dog', c: '', about: { w0: { credit: 'Its picture has gone' } } }] } } };
  assert.deepEqual(said(mini), ['A cat: By Jo']);
  assert.deepEqual(creditsIn(doc(mini), { games: false }), []);
  const line = p('Photo: Cat.jpg — Ann Lee. CC BY 4.0 (https://creativecommons.org/licenses/by/4.0). https://commons.wikimedia.org/wiki/File:Cat.jpg');
  assert.deepEqual(said(line), ['“Cat” by Ann Lee, CC BY 4.0, Wikimedia Commons, commons.wikimedia.org/wiki/File:Cat.jpg']);
  assert.deepEqual(creditsIn(doc(line), { lines: false }), []);
  assert.deepEqual(said(p('Photo: ask Ann about https://example.org/x')), []);
});

test('on paper they are once, after the last task and before the answer key, and never by the picture', () => {
  const items = [flat('a', [pic(commons('Cat', 'Ann', 7)), p('After the cat')]), flat('b', [pic(commons('Dog', 'Jo', 8)), { type: 'paragraph', content: [{ type: 'gap', attrs: { id: 'g', answer: 'word' } }] }])];
  for (const density of ['cozy', 'dense']) for (const lessonStyle of ['adult', 'young', 'exam']) {
    const html = worksheetHtml('L', items, { header: true, key: true, density, lessonStyle }), page = part(html, 'u-main');
    assert.equal(html.split('Picture credits').length, 2, 'one part');
    assert.ok(page.indexOf('Picture credits') > page.lastIndexOf('unit task'), 'after the last task');
    assert.ok(page.indexOf('“Cat”') > page.indexOf('Picture credits') && page.includes('“Dog”'));
    assert.ok(!part(html, 'u-key').includes('Commons'));
  }
  const paper = sheetParts('L', items, { header: true, key: false });
  assert.equal(paper.credits.length, 1); assert.ok(!paper.pieces.join('').includes('Commons')); assert.equal(paper.code, '');
  assert.equal(sheetParts('L', [flat('a', [p('No pictures')])], { header: true, key: false }).credits.length, 0);
});

test('a long list goes on in pieces, under one title', () => {
  const items = [flat('a', Array.from({ length: 20 }, (_, i) => pic(commons('Picture ' + i, 'Maker ' + i, i + 1))))];
  const { credits } = sheetParts('L', items, { header: true, key: false });
  assert.equal(credits.length, 3); assert.equal(credits.join('').split('Picture credits').length, 2); assert.equal(credits.join('').split('<span>').length, 21);
});
