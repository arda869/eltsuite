// Minigames with pictures and formatting on slides: what is on paper is on the slide, with its pictures.
import test from 'node:test';
import assert from 'node:assert/strict';
import { deckOf, task } from './lesson-slides-kit.mjs';

const bold = (text) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text, marks: [{ type: 'bold' }] }] }] });
const game = (id, mini) => task(id, [{ type: 'miniGame', attrs: { id: 'g-' + id, mini: { title: '', settings: { time: 0, lives: 3, shuffle: true, sound: true }, ...mini } } }]);
const all = async (t) => (await deckOf([t])).slides.flatMap((s) => s.els), texts = (els) => JSON.stringify(els.filter((e) => e.k === 'text').map((e) => e.paras));

test('a question with a picture and a formatted answer has both on its slide', async () => {
  const items = [{ w: 'went', c: 'She … home.', cp: ['media:home'], about: { c0: { alt: 'A house' } }, rich: { w: bold('went') } }, { w: 'saw', c: 'We … it.', rich: { w: bold('saw') } }];
  const els = await all(game('a', { game: 'track', items })); assert.ok(els.some((e) => e.k === 'pic' && e.alt === 'A house')); assert.match(texts(els), /"bold":true[^{}]*"t":"went"|"t":"went"[^{}]*"bold":true/);
});
test('a board of pictures is drawn whole, and one of words stays a table', async () => {
  const words = Array.from({ length: 9 }, (_, i) => ({ w: `What is it? ${i}`, c: 'cat' })), kinds = async (items) => (await all(game('b', { game: 'noughts', items }))).map((e) => e.k);
  assert.ok((await kinds(words)).includes('table')); const drawn = await kinds(words.map((x) => ({ ...x, p: ['media:cat'] }))); assert.ok(drawn.includes('pic') && !drawn.includes('table'));
});
