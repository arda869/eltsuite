// The rules behind the flashcard list: which column a field belongs to, what is suggested for a word,
// and which answers the teacher is asked to check. Run: node --test test/flash-list.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import { writeFile, unlink } from 'node:fs/promises';

const built = await build({ stdin: { contents: "export * from './src/flash/places.ts'; export { noteFrom } from './src/flash/suggest.ts'; export { answersToCheck } from './src/flash/scoring.ts'; export { sidesOf } from './src/flash/sides.ts';", resolveDir: process.cwd() }, bundle: true, platform: 'node', format: 'esm', packages: 'external', write: false });
const target = new URL(`./.flash-list-${process.pid}.mjs`, import.meta.url);
await writeFile(target, built.outputFiles[0].text);
const F = await import(target.href);
await unlink(target);

const words = {};
const find = (w) => { const l = w[0]; words[l] ??= JSON.parse(readFileSync(new URL(`../public/words/${l}.json`, import.meta.url))); return Object.hasOwn(words[l], w) ? words[l][w] : undefined; };
const OLD = { fields: [{ id: 'word', name: 'Word', type: 'text' }, { id: 'meaning', name: 'Meaning', type: 'text' }, { id: 'turkish', name: 'Translation', type: 'text' }], front: ['word'], back: ['meaning', 'turkish'], look: {} };

test('a word gets its pronunciation and word class from our own files', () => {
  assert.deepEqual(F.noteFrom('customs', find).kind, 'noun');
  assert.ok(F.noteFrom('customs', find).ipa);
  assert.equal(F.noteFrom('take off', find).kind, 'phrasal verb');
  assert.match(F.noteFrom('take off', find).ipa, /^ˌ\S+ ˈ/, 'a phrasal verb is strong on its second word');
  assert.equal(F.noteFrom('boarding pass', find).kind, 'noun');
  assert.match(F.noteFrom('hand luggage', find).ipa, /^ˈ/, 'two nouns together are strong on the first');
  assert.equal(F.noteFrom('to land', find).ipa, F.noteFrom('land', find).ipa, '“to” is not part of the word');
});

test('a word that isn’t in the files gets no suggestion', () => {
  assert.deepEqual(F.noteFrom('zzyqx', find), {});
  assert.deepEqual(F.noteFrom('', find), {});
  assert.deepEqual(F.noteFrom('constructor', (w) => (w === 'constructor' ? undefined : find(w))), {});
  assert.deepEqual(F.noteFrom('one two three four five six', find), {});
});

test('an older set keeps its fields, and a new place is added only when it is used', () => {
  assert.equal(F.placeOf(OLD, 'word'), 'word');
  assert.equal(F.placeOf(OLD, 'meaning'), 'meaning');
  assert.equal(F.placeOf(OLD, 'pic'), undefined);
  assert.ok(F.extraFields(OLD).some((f) => f.id === 'turkish'), 'the translation stays, on the right');
  const got = F.withPlace(OLD, 'ipa');
  assert.deepEqual(got.cfg.fields.slice(0, 3), OLD.fields);
  assert.deepEqual(got.cfg.front, ['word', 'ipa']);
  assert.deepEqual(got.cfg.back, OLD.back);
  assert.equal(F.withPlace(got.cfg, 'ipa').cfg, got.cfg, 'a place is made once');
  assert.equal(OLD.fields.length, 3, 'the set given is not changed');
});

test('the word class is a label, never the answer', () => {
  const { cfg, id } = F.withPlace(OLD, 'class');
  const first = { ...cfg, back: [id, 'meaning', 'turkish'] };
  const s = F.sidesOf(first, { id: 'c', order: 0, f: { word: 'land', meaning: 'come down', [id]: 'verb' } });
  assert.match(s.back, /^come down/);
});

test('the teacher is asked about answers with parts, not about commas in an example', () => {
  const cfg = { ...OLD, fields: [...OLD.fields, { id: 'example', name: 'Example', type: 'text' }], back: ['meaning', 'example'] };
  const cards = [{ id: 'a', f: { word: 'big / large', meaning: 'not small', example: 'It was big, old and cold.' } }];
  const asked = F.answersToCheck(cfg, cards);
  assert.equal(asked.length, 1);
  assert.equal(asked[0].field, 'word');
});
