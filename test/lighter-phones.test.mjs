// Learners with old phones, paid data and little English: what they type is read fairly, what they wrote is never lost
// without a word, and their pages stay light.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';
import * as server from '../functions/learning/question-core.js';

const load = async (contents) => import('data:text/javascript;base64,' + Buffer.from((await build({ stdin: { contents, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, platform: 'neutral', format: 'esm', write: false, logLevel: 'error' })).outputFiles[0].text).toString('base64'));

test('ı and İ are the i of an English answer, everywhere an answer is compared', async () => {
  const m = await load(`export { scoreQuestion } from './src/lib/questions.ts'; export { check } from './src/flash/scoring.ts'; export { sameWords } from './src/minigames/classicRules.ts';
    export { tileForKey } from './src/minigames/spell.ts'; export { spokenWords } from './src/lib/spokenMatch.ts'; export { sameAccount } from './src/communicative/pairActivities.ts';`);
  const both = (entry, typed) => { const here = m.scoreQuestion(entry, typed); assert.deepEqual(server.scoreQuestion(entry, typed), here, 'the page and the server agree'); return here.got; };
  const gap = (answer, cs = false) => ({ kind: 'gap', answers: [answer], cs });
  for (const typed of ['kıtchen', 'KİTCHEN', 'Ki\u0307tchen', 'KITCHEN']) {
    assert.equal(both(gap('kitchen'), typed), 1, typed);
    assert.equal(m.check(typed, 'kitchen'), 'right', typed);
    assert.ok(m.sameWords(typed, 'kitchen'), typed);
  }
  assert.equal(both(gap('Istanbul', true), 'İstanbul'), 1, 'capitals counted, the dot not');
  assert.equal(both(gap('Istanbul', true), 'istanbul'), 0, 'a small letter is still a small letter');
  assert.equal(both({ kind: 'pack', t: 'dictation', k: { sentence: 'It is his ship.' } }, 'İt ıs hıs shıp'), 4);
  assert.equal(m.tileForKey(['i', 'p'], new Set(), 'i', 'ı'), 0);
  assert.deepEqual(m.spokenWords('İt ıs'), ['it', 'is']);
  assert.ok(m.sameAccount(['It is his', 'İt ıs hıs']));
  // Other letters are still the letters they are.
  for (const typed of ['kétchen', 'kltchen', 'ketchen']) assert.equal(both(gap('kitchen'), typed), 0, typed);
  assert.equal(both(gap('café'), 'cafe'), 0);
  assert.equal(both(gap('sugar'), 'şugar'), 0);
  assert.equal(m.check('dessert', 'desert'), 'close');
});

test('answers not sent are found for the person signing out, and nobody else', async () => {
  const { answersKept } = await load("export { answersKept } from './src/lib/responseSaveQueue.ts'");
  const keys = ['ll.answerDraft:c1:i1:mia:t1', 'll.answerDraft:c1:i1:mia:t2', 'll.answerDraft:c1:i1:leo:t1', 'll.dock2', 'mia'], box = { length: keys.length, key: (i) => keys[i] ?? null };
  assert.equal(answersKept('mia', box), 2); assert.equal(answersKept('leo', box), 1); assert.equal(answersKept('ana', box), 0);
});

test('the last line of a message says where it ends', async () => {
  const { endsFromRight } = await load("export { endsFromRight } from './src/lib/direction.ts'");
  for (const words of ['مرحبا؟', '9 مرحبا', 'Hello\nشكرا', 'שלום!']) assert.equal(endsFromRight(words), true, words);
  for (const words of ['Hello', 'شكرا\nHello', '😀 9?', '', 'The word مكتبة', 'été']) assert.equal(endsFromRight(words), false, words);
});

test('the build number is in the page and not in the code, so code that didn’t change keeps its name', async () => {
  const config = readFileSync('vite.config.ts', 'utf8');
  assert.match(config, /define: \{ __BUILD__: '"page"' \}/); assert.match(config, /name: 'elt-build', content: BUILD/); assert.match(config, /JSON\.stringify\(\{ build: BUILD \}\)/);
  const code = async (is) => (await build({ entryPoints: ['src/lib/build.ts'], bundle: true, format: 'esm', write: false, logLevel: 'error', define: { __BUILD__: JSON.stringify(is) } })).outputFiles[0].text;
  const read = async (is) => { globalThis.document = { querySelector: (q) => (q === 'meta[name="elt-build"]' ? { content: '1767225600000' } : null) }; try { return (await import('data:text/javascript,' + encodeURIComponent(await code(is)))).BUILD_ID; } finally { delete globalThis.document; } };
  assert.equal(await read('page'), '1767225600000'); assert.equal(await read('dev'), 'dev');
});
