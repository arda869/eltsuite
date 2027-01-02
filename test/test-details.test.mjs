// The small words about a test: its time limit on paper, a time as it is typed, and what a practice task is for.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { build } from 'esbuild';
import { withoutDesk } from '../scripts/device-layer.mjs';
import { writeFile, unlink } from 'node:fs/promises';

// Two files may differ only in the case of their first letter: each import gets its own (items-on-paper.test.mjs).
const exact = { name: 'exact', setup(b) { b.onResolve({ filter: /^\.\.?\// }, (a) => { const at = resolve(a.resolveDir, a.path), path = ['.ts', '.tsx'].map((x) => at + x).find(existsSync); return path && { path }; }); } };
const built = await build({ stdin: { contents: "export { worksheetHtml } from './src/lib/worksheetHtml.ts'; export { flattenTask } from './src/lib/worksheet.ts'; export { readTime } from './src/components/TimeField.tsx'; export { toPractise } from './src/lib/practiseAgain.ts';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, platform: 'node', format: 'esm', packages: 'external', write: false, jsx: 'automatic', loader: { '.css': 'text', '.svg': 'empty', '.png': 'empty', '.jpg': 'empty', '.webp': 'empty' }, define: { 'import.meta.env': '{}' }, plugins: [withoutDesk(), exact], logLevel: 'silent' });
const file = new URL('./.test-details-test-bundle.mjs', import.meta.url); await writeFile(file, built.outputFiles[0].text);
const { worksheetHtml, flattenTask, readTime, toPractise } = await import(file.href).finally(() => unlink(file));

const task = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'The hotel was ' }, { type: 'gap', attrs: { id: 'g', answers: ['dear'] } }] }] };
const paper = (o) => worksheetHtml('Unit 4 test', [{ kind: 'task', task: flattenTask({ id: 't', title: 'Hotels', instructions: '', content: task }) }], { header: true, key: true, origin: '', ...o });
const band = (html, id) => html.match(new RegExp(`<template id="band-${id}">([\\s\\S]*?)</template>`))?.[1] ?? assert.fail('no band ' + id);

test('a test’s time limit stands in its printed header, and not in the answer key’s', () => {
  assert.match(band(paper({ minutes: 45 }), 'main'), />Time: 45 minutes</); assert.match(band(paper({ minutes: 1 }), 'main'), />Time: 1 minute</);
  assert.doesNotMatch(band(paper({ minutes: 45 }), 'key'), /Time:/);
  for (const minutes of [null, undefined, 0]) assert.doesNotMatch(band(paper({ minutes }), 'main'), /Time:/);
});
test('a time is read the way teachers type it', () => {
  for (const [typed, time] of [['23:59', '23:59'], ['1830', '18:30'], ['18.30', '18:30'], ['9', '09:00'], ['6:30 pm', '18:30'], ['12 am', '00:00'], ['12 p.m.', '12:00'], ['11:59 PM', '23:59'], ['25:00', null], ['9:75', null], ['13 pm', null], ['soon', null], ['', null]]) assert.equal(readTime(typed), time, typed);
});
test('a practice task says what it is for', () => {
  const q = (question, answer) => ({ from: 'question', question, answer, wrong: [] }), f = (question) => ({ from: 'feedback', question, examples: [] });
  assert.equal(toPractise([q('Plastic in ___', 'bottled water')]), 'To practise: bottled water');
  assert.equal(toPractise([q('He liked it.', 'True'), f('Verb tense')]), 'To practise: He liked it and Verb tense');
  assert.equal(toPractise(['a1', 'b1', 'c1'].map((x) => q('?', x))), 'To practise: a1, b1 and c1');
  assert.equal(toPractise(['a1', 'b1', 'c1', 'd1'].map((x) => q('?', x))), 'To practise: a1, b1 and 2 more');
});
