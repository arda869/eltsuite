// Changing game: each line becomes what the next game asks for, what has no meaning there is kept, and changing back loses nothing.
// Pasted lists: how they are cut, and which lines are left out of the game.
//   node --test test/minigame-change.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const load = async (contents) => { const out = await build({ stdin: { contents, resolveDir: 'src/minigames', loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(" + JSON.stringify(import.meta.url) + ');' } }); return import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64')); };
const G = await load("export { changeGame, changeSays, meant } from './change'; export { pastedRows } from './pasted'; export { MINI_GAMES, MINI_SETTINGS, playable } from './model'; export { MINI_SETS, setGame } from './sets'; export { keptDoc, richLine, unfair } from './dress'; export { answerOf } from './classicRules';");
const game = (game, ...items) => ({ game, title: '', items: items.map(([w, c, more]) => ({ w, c, ...more })), settings: { ...G.MINI_SETTINGS } });
const to = (g, ...all) => all.reduce(G.changeGame, g);
const lines = (g) => g.items.filter((i) => i.w || i.c).map((i) => [i.w, i.c]);
const WORDS = [['ticket', 'You buy it to travel.'], ['platform', 'You wait for the train on it.'], ['luggage', 'Bags and suitcases.'], ['driver', 'She drives the bus.'], ['station', 'Trains stop here.'], ['map', 'It shows you where to go.']];
const ALL = G.MINI_GAMES.map((g) => g.k);

test('a question with its answers is a word and its clue in a word game, and comes back whole', () => {
  const quiz = game('double', ['gets | get | getting | is get', 'He … up at seven.'], ['drink | drinks', 'We … tea.']);
  for (const k of ['bridge', 'popup', 'maze', 'balloon', 'fruit']) assert.deepEqual(lines(to(quiz, k)), [['gets', 'He … up at seven.'], ['drink', 'We … tea.']], k);
  assert.deepEqual(lines(to(quiz, 'noughts')), [['He … up at seven.', 'gets | get | getting | is get'], ['We … tea.', 'drink | drinks']]);
  assert.deepEqual(lines(to(quiz, 'sort')), [['gets', ''], ['drink', '']]);
  assert.deepEqual(lines(to(quiz, 'train')), [['He gets up at seven.', ''], ['We drink tea.', '']]);
  // One corrected on the way, one added: only what was changed is different.
  const g = to(quiz, 'bridge'); g.items[1] = { ...g.items[1], w: 'have' }; g.items.push({ w: 'eat', c: 'Do it with food.' });
  assert.deepEqual(lines(to(g, 'sort', 'ladder')), [['gets | get | getting | is get', 'He … up at seven.'], ['have | drinks', 'We … tea.'], ['eat', 'Do it with food.']]);
});
test('no game loses what was typed for another, whichever way round', () => {
  const sets = Object.fromEntries(G.MINI_SETS.map((s) => [s.game, G.setGame(s)]));
  const from = [game('popup', ...WORDS), ...Object.values(sets), game('bugs', ['She lives in Rome.', 'She live in Rome.']), game('train', ['At home she reads. / She reads at home.', 'What does she do?']), game('potato', ['Things in a kitchen', 'a knife'])];
  for (const g of from) for (const a of ALL) for (const b of ALL) assert.deepEqual(lines(to(g, a, b, g.game)), lines(g), `${g.game} by ${a} and ${b}`);
});
test('a clue is asked, never typed, and never becomes a group, a sound or a syllable', () => {
  const g = game('popup', ...WORDS);
  assert.deepEqual(lines(to(g, 'noughts'))[0], ['You buy it to travel.', 'ticket']);
  for (const k of ['sort', 'safari', 'drums', 'missing', 'potato']) assert.deepEqual(lines(to(g, k)), WORDS.map(([w]) => [w, '']), k);
  assert.match(G.changeSays(g, to(g, 'sort')), /^Speed sort needs a group for each word\. What you typed for Pop-ups is saved/);
  assert.equal(G.changeSays(g, to(g, 'ladder')), '');
  // Clues that are groups already stay.
  const groups = game('popup', ['dog', 'Animal'], ['cat', 'Animal'], ['milk', 'Drink'], ['tea', 'drink']);
  assert.deepEqual(lines(to(groups, 'sort')), lines(groups));
});
test('a set for Odd one out shows no star and no list in any other game', () => {
  const g = game('odd', ['many, few, *much, several', 'It goes with things you can’t count.'], ['apple, pear, *carrot', '']);
  assert.deepEqual(lines(to(g, 'missing')).map(([w]) => w), ['many', 'few', 'much', 'several', 'apple', 'pear', 'carrot']);
  assert.deepEqual(lines(to(g, 'bridge')), [['much', 'It goes with things you can’t count.'], ['carrot', '']]);
  assert.deepEqual(lines(to(g, 'ladder')), [['much | many | few | several', 'It goes with things you can’t count.'], ['carrot | apple | pear', 'Which one doesn’t belong?']]);
  for (const s of G.MINI_SETS.filter((x) => x.game === 'odd')) for (const k of ALL.filter((x) => x !== 'odd')) { const n = to(G.setGame(s), k); assert.ok(!lines(n).flat().some((x) => x.includes('*')), `${s.id} in ${k}`); }
  const train = to(g, 'train'); assert.deepEqual(lines(train), []); assert.match(G.changeSays(g, train), /^Sentence train needs sentences\. What you typed for Odd one out is saved/);
});
test('a mistaken sentence is never a clue', () => {
  const g = game('bugs', ['I live in Birmingham.', 'I lives in Birmingham.']);
  for (const k of ['echo', 'train']) assert.deepEqual(lines(to(g, k)), [['I live in Birmingham.', '']], k);
  assert.deepEqual(lines(to(game('train', ['I like tea.', 'What do you drink?']), 'bugs')), [['I like tea.', '']]);
});
test('what is typed in the meantime is kept too, for its own kind of list', () => {
  let g = to(game('popup', ...WORDS), 'train'); assert.deepEqual(lines(g), []);
  g = { ...g, items: [{ w: 'I like tea.', c: '' }] };
  g = to(g, 'fruit'); assert.deepEqual(lines(g), WORDS); g = to(g, 'echo'); assert.deepEqual(lines(g), [['I like tea.', '']]);
  // Lines made from the others are made again when those have changed.
  let q = to(game('ladder', ['is | are', 'She … late.']), 'train', 'ladder'); q = { ...q, items: [{ w: 'was | were', c: 'She … late.' }] }; assert.deepEqual(lines(to(q, 'train')), [['She was late.', '']]);
});
test('pictures and formatting go with their words, and come back', () => {
  const rich = { w: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'gets', marks: [{ type: 'bold' }] }, { type: 'text', text: ' | get' }] }] } };
  const quiz = game('ladder', ['gets | get', 'He … up.', { p: ['media:a', 'media:b'], cp: ['media:q'], about: { w0: { alt: 'one' }, w1: { alt: 'two' } }, rich }]);
  const w = to(quiz, 'popup').items[0]; assert.deepEqual([w.p, w.cp, w.about], [['media:a'], ['media:q'], { w0: { alt: 'one' } }]); assert.ok(G.keptDoc(w, 'w'), 'the bold is lost'); assert.equal(JSON.stringify(w.rich).includes('get"'), false);
  assert.deepEqual(to(quiz, 'popup', 'noughts', 'sort', 'ladder').items[0], { ...quiz.items[0], kept: to(quiz, 'popup', 'noughts', 'sort', 'ladder').items[0].kept });
  assert.equal(JSON.stringify(to(quiz, 'popup', 'train', 'ladder')).includes('undefined'), false);
});
test('what is kept is never played, and a game saved before is played as it is meant', () => {
  const g = to(game('ladder', ['gets | get', 'He … up.'], ['is | are', 'She … late.'], ['am | is', 'I … tired.']), 'popup');
  assert.deepEqual(G.playable(g.items, 'popup'), [{ w: 'gets', c: 'He … up.' }, { w: 'is', c: 'She … late.' }, { w: 'am', c: 'I … tired.' }]);
  assert.deepEqual(G.playable([{ w: 'gets | get', c: 'He … up.' }], 'balloon'), [{ w: 'gets', c: 'He … up.' }]);
  assert.deepEqual(G.playable([{ w: 'apple, *carrot, pear', c: 'It is a vegetable.' }], 'missing').map((i) => i.w), ['apple', 'carrot', 'pear']);
  const same = [{ w: 'ticket', c: 'You need it.' }]; assert.equal(G.meant(same, 'popup'), same);
});
test('a pasted list is cut where most of its lines are', () => {
  const cut = (...l) => G.pastedRows(l.join('\n'));
  assert.deepEqual(cut('dog - an animal', 'ice-cream – a cold sweet', 'tea — a drink'), [['dog', 'an animal'], ['ice-cream', 'a cold sweet'], ['tea', 'a drink']]);
  assert.deepEqual(cut('lunch: at 12:30', 'dinner: at 19:00'), [['lunch', 'at 12:30'], ['dinner', 'at 19:00']]);
  assert.deepEqual(cut('go = went', 'see=saw', 'be'), [['go', 'went'], ['see', 'saw'], ['be']]);
  assert.deepEqual(cut('10:30', 'well-known', 'ice-cream'), [['10:30'], ['well-known'], ['ice-cream']]);
  assert.deepEqual(cut('She said: come in.', 'We went home.', 'It was late.'), [['She said: come in.'], ['We went home.'], ['It was late.']], 'one line with a sign is not a list with signs');
  assert.deepEqual(cut('a - b\tc - d', 'e'), [['a - b', 'c - d'], ['e']], 'with a tab, only tabs count');
  assert.deepEqual(cut('Tokyo - Osaka'), [['Tokyo - Osaka']], 'one line is no list');
});
test('the report says how far each learner got and which words were hard, and no word that was not reached', async () => {
  const R = await load("export { gameReport } from './report';"), g = { ...game('popup', ...WORDS.slice(0, 3)) }, play = (a, o) => ({ mini: { k: 's', go: 1, a, s: 0, e: 9, ...o } });
  const r = R.gameReport(g, [{ id: 'm', name: 'Mia', response: play({ 0: { r: 1 }, 1: { r: 1, n: 2 }, 2: { r: 1 } }, { d: 1 }) }, { id: 'l', name: 'Leo', response: play({ 1: { x: 1, n: 2 } }) }, { id: 'a', name: 'Ada', response: undefined }]);
  assert.match(r.lines[0].says, /^Finished: 3 of 3 right · 50 points/); assert.match(r.lines[1].says, /^Started: 0 of 3 right/); assert.equal(r.lines[2].says, 'Not played yet');
  assert.deepEqual(r.lines.map((l) => l.missed), [['platform'], ['platform'], []]); assert.deepEqual(r.hard, [{ word: 'platform', n: 2 }]);
});
