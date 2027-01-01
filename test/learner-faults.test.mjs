// What the learner's screens say, on its own: work sent back, what a flashcard wants, and the cards to review.
// Run: node --test test/learner-faults.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { readdirSync, readFileSync } from 'node:fs';

const built = await build({ stdin: { contents: "export * from './src/lib/toCorrect.ts'; export * from './src/flash/sides.ts'; export * from './src/flash/review.ts';", resolveDir: process.cwd() }, bundle: true, platform: 'node', format: 'esm', write: false });
const F = await import('data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].text).toString('base64'));

test('corrections asked for wait until they are sent, and the work isn’t done before', () => {
  const open = { status: 'open', before: 'we go', at: 1 }, a = { checked: true, corrections: { w1: open, w2: { ...open, status: 'resubmitted' }, w3: { ...open, status: 'approved' }, say: { status: 'open', at: 1 } } };
  assert.deepEqual(F.toCorrect(a), ['w1']); assert.deepEqual(F.toCorrect({ ...a, checked: false }), []); assert.deepEqual([F.toCorrect({ checked: true }), F.toCorrect(null)], [[], []]);
  const sent = { checked: true, corrections: { w1: { ...open, status: 'resubmitted' } } }; assert.deepEqual(F.allSent([a, sent]), [sent]);
});

test('each side of a card says what it is: the word, the meaning or neither', () => {
  const fields = [{ id: 'a', name: 'Word', type: 'text' }, { id: 'b', name: 'Meaning', type: 'text' }, { id: 'c', name: 'Example', type: 'text' }], cfg = { fields, front: ['a'], back: ['b'] };
  assert.deepEqual(['a', 'b', 'c', undefined].map((f) => F.fieldIs(cfg, f)), ['word', 'meaning', 'answer', 'answer']);
  // The teacher's own choice of which field is the word, on the other side.
  const turned = { ...cfg, roles: { target: 'b', meaning: 'a' } }; assert.deepEqual(['a', 'b'].map((f) => F.fieldIs(turned, f)), ['meaning', 'word']);
  const card = { id: 'x', f: { a: 'coast', b: 'the land by the sea' } }, sides = F.sidesOf(cfg, card);
  assert.equal(F.fieldIs(cfg, F.promptOf(sides, 'back').backField), 'meaning'); assert.equal(F.fieldIs(cfg, F.promptOf(sides, 'front').backField), 'word');
});

test('a set says how many cards are back today, or when the next ones are', () => {
  const now = Date.UTC(2027, 0, 1, 10), DAY = 864e5;
  assert.equal(F.reviewSays({ due: 4, next: null }, now), '4 cards to review today.'); assert.equal(F.reviewSays({ due: 1, next: now + DAY }, now), '1 card to review today.');
  assert.equal(F.reviewSays({ due: 0, next: now + 3 * DAY }, now), 'Your next review is in 3 days.'); assert.equal(F.reviewSays({ due: 0, next: null }, now), '');
});

// A short class name in two stylesheets: whichever loads last dresses both. The class chat and the front page broke that way.
test('.pp is the chat’s and .hp the front page’s alone', () => {
  const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : e.name.endsWith('.css') ? [`${dir}/${e.name}`] : []));
  const own = (name) => walk('src').filter((f) => new RegExp(`(^|[},])\\s*\\.${name}\\s*[{,]`, 'm').test(readFileSync(f, 'utf8')));
  assert.deepEqual(own('pp').filter((f) => !f.startsWith('src/pages/people/') && !/src\/(messages|components)\//.test(f)), []); assert.deepEqual(own('hp'), ['src/public/home-page.css']);
});
