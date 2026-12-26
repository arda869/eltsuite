// Pairs and groups made while teaching live are made from the learners who are here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const stub = { name: 'stub', setup(b) { b.onLoad({ filter: /[\\/]src[\\/]lib[\\/]firebase\.ts$/ }, () => ({ contents: 'export const db={},app={},rtdb={},auth={},storage={};' })); } };
const out = await build({ stdin: { contents: "export { hereOr, pairsForNow } from './src/lib/groups.ts'; export { newWordsOf } from './src/notebook/read.ts';", resolveDir: process.cwd() }, bundle: true, write: false, format: 'esm', platform: 'node', plugins: [stub], loader: { '.css': 'empty', '.webp': 'empty', '.png': 'empty', '.svg': 'empty', '.woff2': 'empty' }, define: { 'import.meta.env': '{}', __BUILD__: '""' }, logLevel: 'error', banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(process.cwd() + '/');" } });
const { hereOr, pairsForNow, newWordsOf } = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
const pair = (n, ...members) => ({ id: 'p' + n, name: `Pair ${n}`, members });

test('groups are made from who is here, and from everyone when fewer than two are', () => {
  assert.deepEqual(hereOr(['mia', 'ken', 'stranger'], ['ana', 'ken', 'mia']), ['ken', 'mia']);
  for (const here of [undefined, [], ['mia']]) assert.deepEqual(hereOr(here, ['ana', 'mia']), ['ana', 'mia']);
});
test('the app’s own pairs fit the next lesson: a pair that is here stays, and nobody here is left out', () => {
  const next = pairsForNow([pair(1, 'mia', 'ken'), pair(2, 'ana', 'tom')], ['mia', 'ken', 'ana', 'leo']);
  assert.deepEqual(next[0], pair(1, 'mia', 'ken'));
  assert.deepEqual([...next[1].members].sort(), ['ana', 'leo']); assert.equal(next.length, 2);
  const odd = pairsForNow([pair(1, 'mia', 'ken')], ['mia', 'ken', 'leo']);
  assert.deepEqual(odd, [{ id: 'p1', name: 'Group 1', members: ['mia', 'ken', 'leo'] }]);
});
test('a line tagged “New word” is a word and its meaning', () => {
  const line = (text, nbTag) => ({ type: 'paragraph', attrs: { nbTag }, content: [{ type: 'text', text }] });
  const say = (text) => newWordsOf({ type: 'doc', content: [line(text, 'word'), line('not this', 'homework')] })[0];
  assert.deepEqual(say('achievement - something you did well'), { word: 'achievement', meaning: 'something you did well' });
  assert.deepEqual(say('jet lag: tired after a flight'), { word: 'jet lag', meaning: 'tired after a flight' });
  assert.deepEqual(say('well-known'), { word: 'well-known', meaning: '' });
  assert.deepEqual(newWordsOf({ type: 'doc', content: [{ type: 'bulletList', content: [{ type: 'listItem', content: [line('luggage', 'word')] }] }, line('', 'word')] }), [{ word: 'luggage', meaning: '' }]);
});
test('a “New word” with a meaning in the Definition window has that meaning first, then the words after it', () => {
  const t = (text, data) => ({ type: 'text', text, ...(data ? { marks: [{ type: 'bold' }, { type: 'definition', attrs: { data } }] } : {}) });
  const say = (...content) => newWordsOf({ type: 'doc', content: [{ type: 'paragraph', attrs: { nbTag: 'word' }, content }] })[0];
  assert.deepEqual(say(t('commute', { meaning: 'travel to work' })), { word: 'commute', meaning: 'travel to work' });
  assert.deepEqual(say(t('commute', { meaning: 'travel to work' }), t(' - go to the office')), { word: 'commute', meaning: 'travel to work' }, 'both: the definition');
  assert.deepEqual(say(t('commute')), { word: 'commute', meaning: '' }, 'neither');
  assert.deepEqual(say(t('commute', { example: 'I commute by bus.', meaning: ' ' }), t(' - go to the office')), { word: 'commute', meaning: 'go to the office' }, 'a definition with no meaning');
  assert.deepEqual(say(t('commute - travel to your '), t('office', { meaning: 'a place of work' })), { word: 'commute', meaning: 'travel to your office' }, 'a definition in the meaning is not the word’s');
  assert.deepEqual(say(t('  give '), t('up', { meaning: 'stop trying' })), { word: 'give up', meaning: 'stop trying' });
});
