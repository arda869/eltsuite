// A flashcard set as a game's words: each card becomes what that game asks for, and one that doesn't fit is named with the reason.
// The game in a lesson copied again from its file keeps the order learners' answers are kept by.
//   node --test test/minigame-from-cards.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const load = async (contents) => { const out = await build({ stdin: { contents, resolveDir: 'src/minigames', loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(" + JSON.stringify(import.meta.url) + ');' } }); return import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64')); };
const G = await load("export { fromCards, outSays, takesCards, noCards } from './fromCards'; export { inOrderOf } from './sameOrder'; export { MINI_GAMES, miniName } from './model'; export { cardsMark, markedCards } from '../things/gamePaste'; export { interactionWhat } from '../lib/interaction';");
const cfg = { fields: [{ id: 'word', name: 'Word', type: 'text' }, { id: 'pic', name: 'Picture', type: 'image' }, { id: 'meaning', name: 'Meaning', type: 'text' }, { id: 'example', name: 'Example', type: 'rich' }, { id: 'tags', name: 'Topic', type: 'tag' }], front: ['word', 'pic'], back: ['meaning', 'example'], look: {} };
const card = (word, meaning = '', example = '', more = {}) => ({ id: word || 'x', order: 0, f: { word, meaning, example, ...more } });
const from = (game, ...cards) => G.fromCards({ cfg, cards }, game), lines = (r) => r.items.map((i) => [i.w, i.c]);
const DELAY = card('delay', 'when something is late', 'There was a long delay at the airport.'), LUGGAGE = card('luggage', 'bags and suitcases', 'Put your luggage here.', { tags: 'things, travel' });

test('word games take the word and its meaning, and the example where there is no meaning', () => {
  for (const k of ['bridge', 'popup', 'maze', 'balloon', 'fruit']) assert.deepEqual(lines(from(k, DELAY, card('map', '', 'I looked at the map.'))), [['delay', 'when something is late'], ['map', 'I looked at the ….']], k);
});
test('a game of questions asks with the sentence, the word left out', () => {
  for (const k of ['ladder', 'double', 'track']) assert.deepEqual(lines(from(k, DELAY, card('map', 'It shows the streets.'))), [['delay', 'There was a long … at the airport.'], ['map', 'It shows the streets.']], k);
  assert.deepEqual(lines(from('noughts', DELAY)), [['There was a long … at the airport.', 'delay']], 'here the question is first');
});
test('sentences, groups and things', () => {
  assert.deepEqual(lines(from('train', DELAY)), [['There was a long delay at the airport.', 'when something is late']]);
  assert.deepEqual(lines(from('bugs', DELAY)), [['There was a long delay at the airport.', '']]);
  assert.deepEqual(lines(from('sort', LUGGAGE)), [['luggage', 'things']]);
  assert.deepEqual(lines(from('missing', LUGGAGE)), [['luggage', '']]);
  assert.deepEqual(lines(from('potato', LUGGAGE)), [['luggage', '']]);
});
test('the strong syllable marked on a card is the rhythm of its word', () => {
  const marked = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'stress', attrs: { syllables: ['pho', 'to', 'gra', 'pher'], stressed: 1 } }] }] };
  assert.deepEqual(lines(from('drums', card(marked, 'takes pictures'), DELAY)), [['photographer', 'pho-TO-gra-pher'], ['delay', '']]);
});
test('a picture is the clue when there is no other, and keeps its credit', () => {
  const r = from('balloon', { ...card('beach', '', '', { pic: 'media:b' }), credit: 'Ann, CC BY' });
  assert.deepEqual([r.items[0].w, r.items[0].c, r.items[0].cp, r.items[0].about.c0.credit], ['beach', '', ['media:b'], 'Ann, CC BY']);
  const t = from('missing', card('beach', '', '', { pic: 'media:b' })); assert.deepEqual([t.items[0].p, t.items[0].about.w0.alt], [['media:b'], 'beach']);
});
test('a card that doesn’t fit is named with the reason, never cut', () => {
  const long = 'the person who shows visitors round a castle', r = from('balloon', DELAY, card('map'), card('gate'), card(long, 'a guide'), card('', 'no word here'), card('', ''), card('trip', 'x'.repeat(161)));
  assert.deepEqual(lines(r), [['delay', 'when something is late']]);
  assert.deepEqual(G.outSays(r.out), ['“map” and “gate” have no meaning, example or picture.', '“the person who shows visitors round a ca…” is longer than 40 letters.', '“no word here” has no word.', '“trip” has a clue longer than 160 letters.']);
  assert.deepEqual(lines(from('balloon', card('trip', 'x'.repeat(161), 'We had a good trip.'))), [['trip', 'We had a good ….']], 'the example does when the meaning is too long');
  assert.deepEqual(G.outSays(from('sort', DELAY).out), ['“delay” has no tag to say its group.']);
  assert.deepEqual(G.outSays(from('train', ...'abcdef'.split('').map((w) => card(w, 'm'))).out), ['“a”, “b”, “c”, “d” and 2 more have no example sentence.']);
});
test('every game takes cards, or says why not', () => {
  for (const { k } of G.MINI_GAMES) if (G.takesCards(k)) assert.equal(from(k, { ...LUGGAGE }).items.length, 1, k); else assert.match(G.noCards(k), new RegExp(`^${G.miniName(k)} needs sets`));
});
test('cards chosen in a set say which they are when they are copied', () => {
  assert.deepEqual(G.markedCards(`<table ${G.cardsMark('set-1', ['a b', 'c"'])}><tr></tr></table>`), { setId: 'set-1', ids: ['a b', 'c"'] });
  assert.equal(G.markedCards('<table><tr><td>delay</td></tr></table>'), null);
});

test('copied again, a game’s lines keep their places', () => {
  const l = (...all) => all.map(([w, c]) => ({ w, c })), was = l(['luggage', 'Bags'], ['dealy', 'It is late.'], ['map', 'Streets'], ['old', 'gone']);
  const now = G.inOrderOf(was, l(['map', 'Streets'], ['gate', 'You board here.'], ['delay', 'It is late.'], ['luggage', 'Bags you take'], ['ticket', 'You buy it.']));
  assert.deepEqual(now.map((i) => i.w), ['luggage', 'delay', 'map', 'gate', 'ticket']);
  assert.deepEqual(G.inOrderOf(was, l(['map', 'Streets'])).map((i) => i.w), ['map']); assert.deepEqual(G.inOrderOf([], l(['a', 'b'])), l(['a', 'b']));
});

test('what each way of playing means, in a game’s own words', () => {
  const task = (...c) => ({ type: 'doc', content: c }), mini = (game) => ({ type: 'miniGame', attrs: { id: 'm1', mini: { game, items: [] } } });
  assert.equal(G.interactionWhat(task(mini('noughts')), 'class'), 'The class plays one game, in two teams.');
  assert.match(G.interactionWhat(task(mini('noughts')), 'groups', true), /Two learners play each other/);
  assert.equal(G.interactionWhat(task(mini('ladder')), 'class'), 'The whole class plays one game together.');
  assert.match(G.interactionWhat(task({ type: 'paragraph' }), 'class'), /^Everyone shares one copy/);
});
