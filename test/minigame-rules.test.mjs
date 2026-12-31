// The rules of the minigames: words, letters, turns taken together, lives, time, the maze and what is saved.
// Run with: node --test test/minigame-rules.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

const noFirebase = { name: 'no-firebase', setup(b) {
  b.onResolve({ filter: /\/firebase$/ }, () => ({ path: 'firebase', namespace: 'none' }));
  b.onLoad({ filter: /.*/, namespace: 'none' }, () => ({ contents: 'export const app = {}, db = {}, rtdb = {}, auth = {}, storage = {};' }));
} };
const bundle = await build({ stdin: { contents: "export * from './src/minigames/rules.ts'; export * from './src/minigames/kinds.ts'; export * from './src/minigames/model.ts'; export { mergeAnswer } from './src/lib/copies.ts';", resolveDir: new URL('..', import.meta.url).pathname, loader: 'ts' },
  bundle: true, write: false, outdir: 'unused', format: 'esm', platform: 'browser', logLevel: 'error', loader: { '.css': 'empty', '.webp': 'empty', '.svg': 'empty' }, define: { 'import.meta.env': '{}' }, plugins: [noFirebase] });
const m = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const WORDS = [['airport', 'A place where planes land.'], ['ticket', 'You need it to travel.'], ['suitcase', 'You carry your clothes in it.'], ['passport', 'You show it at the border.']];
const gameOf = (game, settings = {}, words = WORDS) => ({ game, title: '', items: words.map(([w, c]) => ({ w, c })), settings: { time: 0, lives: 3, shuffle: false, sound: false, rush: false, ...settings } });
const start = () => m.newPlay('k', 1000);

test('letters: capitals, accents, spaces, hyphens and repeated letters', () => {
  assert.deepEqual(m.lettersOf('café'), ['c', 'a', 'f', 'é']);
  assert.deepEqual(m.lettersOf('cafe\u0301'), ['c', 'a', 'f', 'é'], 'an accent typed apart is the same letter');
  assert.deepEqual(m.slotsOf("Ice  cream-man's").filter((s) => s.given).map((s) => s.ch), [' ', '-', "'"], 'a space, a hyphen and an apostrophe are there from the start');
  const slots = m.slotsOf('banana'), tray = m.trayOf('banana', 's');
  assert.deepEqual([...tray].sort(), ['a', 'a', 'a', 'b', 'n', 'n']);
  assert.notEqual(tray.join(''), 'banana', 'the letters are never in order already');
  assert.equal(m.usedTiles(tray, slots, 3).size, 3, 'each letter used is a tile of its own');
  const accents = m.trayOf('éclair', 's'), used = new Set();
  assert.equal(accents[m.tileForKey(accents, used, 'é', 'e')], 'é', 'an accent need not be typed');
  assert.equal(m.tileForKey(tray, used, 'b', 'z'), -1);
});
test('a long phrase brings its letters a part at a time, and its rows break at spaces', () => {
  const trays = m.traysOf('international departures', 's');
  assert.ok(trays.length > 1 && trays.every((t) => t.length <= m.TRAY_MOST));
  assert.equal(trays.flat().length, 23);
  const slots = m.slotsOf('boarding pass');
  assert.deepEqual(m.rowsOfSlots(slots, 9).map((r) => r.map((i) => slots[i].ch).join('')), ['boarding', 'pass']);
});
test('a right word, a word with wrong tries, and the score', () => {
  const g = gameOf('popup');
  let p = start();
  assert.equal(m.currentWord(g, p), 0);
  p = m.answerRight(g, p, 0, 4, 'mia');
  assert.equal(m.scoreOf(p), 20);
  assert.equal(m.answerRight(g, p, 0, 5, 'leo'), p, 'a word that is over changes no more');
  p = m.answerWrong(g, p, 1, 'airport', 8, 'leo'); p = m.answerRight(g, p, 1, 9, 'mia');
  assert.equal(m.scoreOf(p), 30, 'ten when it took more tries');
  assert.deepEqual(m.missedWords(g, p).map((x) => x.w), ['ticket'], 'only what was really asked');
  const [, second] = m.rowsOf(g, p);
  assert.deepEqual([second.state, second.tries, second.said, second.saidBy, second.by], ['right', 2, ['airport'], ['leo'], 'mia'], 'the teacher sees what was chosen, and by whom');
});
test('hearts are for one word in every game, whatever an older game says, and never end it', () => {
  const lose = (g) => { let p = start(); for (let n = 0; n < 3; n++) p = m.answerWrong(g, p, 0, 'x', n + 1); return p; };
  for (const g of [gameOf('popup'), gameOf('bridge'), gameOf('popup', { lives: 1 }), gameOf('popup', { lives: 0 })]) {
    const p = lose(g); assert.equal(p.d, undefined); assert.equal(p.a[0].x, 1); assert.equal(m.livesLeft(g, p, 0), 0); assert.equal(m.currentWord(g, p), 1); assert.equal(m.livesLeft(g, p, 1), 3, 'full again for the next word');
  }
});
test('the time runs out once, stands still while the game is paused, and goes on for someone who comes back', () => {
  const g = gameOf('popup', { time: 60 });
  let p = start();
  assert.equal(m.timeUp(g, p, 59.9), p); assert.equal(m.timeUp(g, p, 60).d, 1);
  p = m.pausePlay(p, 11000);
  assert.equal(m.gameTime(p, 99000), 10);
  p = m.goOn(p, 31000);
  assert.equal(m.gameTime(p, 32000), 11);
  const back = m.pickUp({ ...p, e: 11 }, 900000);
  assert.equal(m.gameTime(back, 950000), 11, 'the time they were away does not count');
});
test('the bridge crumbles gently: later for long words, and never when the teacher turns it off', () => {
  const short = { w: 'ticket', c: 'Travel.' }, long = { w: 'accommodation', c: 'Travel.' };
  assert.ok(m.crumbleStart(short) >= 14); assert.ok(m.crumbleStart(long) > m.crumbleStart(short) + 5);
  assert.ok(m.bridgeEnds(short, 3) > m.bridgeEnds(short, 0), 'every letter in gives more time');
  const on = gameOf('bridge', { rush: true }), off = gameOf('bridge');
  const lost = m.tidy(on, start(), m.bridgeEnds(on.items[0], 0) + 0.1);
  assert.equal(lost.a[0].o, 1); assert.equal(lost.a[0].x, 1);
  assert.deepEqual(m.tidy(off, start(), 500).a, {});
});
test('two people at the same moment: what came first counts, once', () => {
  const g = gameOf('popup'), base = start();
  const mia = m.answerRight(g, base, 0, 5, 'mia'), leo = m.answerRight(g, base, 0, 5.2, 'leo');
  const both = m.mergePlays(base, leo, mia);
  assert.equal(both.a[0].u, 'mia'); assert.equal(m.scoreOf(both), 20);
  const wrongs = m.mergePlays(base, m.answerWrong(g, base, 0, 'ticket', 5, 'leo'), m.answerWrong(g, base, 0, 'suitcase', 5, 'mia'));
  assert.equal(wrongs.a[0].n, 2); assert.deepEqual(wrongs.a[0].y, ['mia', 'leo']);
  const mixed = m.mergePlays(base, m.answerRight(g, base, 0, 5, 'leo'), m.answerWrong(g, base, 0, 'suitcase', 5, 'mia'));
  assert.equal(mixed.a[0].r, 1); assert.equal(mixed.a[0].n, 1);
  const again = m.newPlay('k', 9000, mia);
  assert.equal(m.mergePlays(mia, m.answerRight(g, mia, 1, 7, 'leo'), again).go, 2, 'Play again is for everyone: an answer to the old game is let go');
  assert.equal(m.mergeAnswer(m.asAnswer(base), m.asAnswer(leo), m.asAnswer(mia)).mini.a[0].u, 'mia', 'a copy puts them together the same way');
});
test('every screen shows the same word at the same second', () => {
  const g = gameOf('popup'), p = m.answerRight(g, start(), 0, 5);
  assert.deepEqual(m.momentOf(g, p, 6), { i: 0, from: 0, ended: true });
  assert.deepEqual(m.momentOf(g, p, 7.5), { i: 1, from: 7, ended: false });
  const s = gameOf('popup', { shuffle: true });
  assert.deepEqual(m.orderOf(s, start()), m.orderOf(s, start()));
  assert.deepEqual([...m.orderOf(s, start())].sort(), [0, 1, 2, 3]);
});
test('the answers to choose from: the right one, no word twice, and never another that is right too', () => {
  const g = gameOf('popup', {}, [['big', 'Not small.'], ['large', 'Not small.'], ['tiny', 'Very small.'], ['Tiny', 'Very, very small.'], ['tall', 'Not short.']]);
  const list = m.choicesFor(g, 0, 8, 's');
  assert.ok(list.includes('big')); assert.ok(!list.includes('large')); assert.equal(list.filter((w) => /tiny/i.test(w)).length, 1);
});
test('the maze: every door can be reached, a door is not passed through, and a chaser never waits at the start', () => {
  for (const d of m.DOORS) assert.ok(m.pathTo(m.START, d).length > 0);
  assert.deepEqual(m.pathTo(m.START, m.DOORS[1], [1]), [], 'a door tried already is shut');
  const way = m.pathTo(m.START, m.DOORS[3]);
  assert.ok(way.slice(0, -1).every((c) => !m.DOORS.some((d) => m.sameCell(c, d))));
  const run = m.runFrom([m.START, ...way]);
  assert.ok(m.runner(run, 60).there);
  const turned = m.runTo(run, 0.5, m.DOORS[0]);
  const before = m.runner(run, 0.5), after = m.runner(turned, 0);
  assert.ok(Math.hypot(before.x - after.x, before.y - after.y) < 0.01, 'sent somewhere else, the runner does not jump');
  for (const flip of [true, false]) assert.ok(m.chasers(0, flip).every((c) => !m.touching(c, m.START)));
  assert.deepEqual(m.chasers(12.34, true), m.chasers(12.34, true));
});
test('what is saved can be read back, and nothing in it is undefined', () => {
  const g = gameOf('bridge'); let p = m.lettersPlaced(start(), 0, 3, 4);
  p = m.answerWrong(g, p, 0, 'z', 5); p = m.answerRight(g, p, 0, 9, 'mia');
  const saved = m.asAnswer(p);
  assert.deepEqual(m.playFrom(JSON.parse(JSON.stringify(saved))), saved.mini);
  assert.ok(m.hasPlayed(saved)); assert.ok(!m.hasPlayed(m.asAnswer(start())));
  for (const bad of [null, 'x', [], {}, { mini: 3 }]) assert.equal(m.playFrom(bad), null);
});
test('a game of every kind has its name, line, fewest words and rules', () => {
  for (const g of m.MINI_GAMES) { assert.ok(g.name && g.line && g.min > 0, g.k); const k = m.kindOf(g.k); assert.ok(k.touch && k.keys, g.k); assert.equal(m.newMini(g.k).game, g.k); }
});
test('the look follows the class until the teacher chooses, and changes only what is seen', () => {
  for (const kind of ['bridge', 'popup', 'maze']) {
    const young = { ...gameOf(kind), look: 'young' }, adult = { ...gameOf(kind), look: 'adult' };
    assert.equal(m.lookOf(gameOf(kind), 'young'), 'young'); assert.equal(m.lookOf(gameOf(kind), 'adult'), 'adult');
    assert.equal(m.lookOf(young, 'adult'), 'young', 'the teacher’s choice wins'); assert.equal(m.lookOf(adult, 'young'), 'adult');
    // The same words to choose from, in the same order.
    if (kind !== 'bridge') assert.deepEqual(m.choicesFor(young, 0, 3, 's'), m.choicesFor(adult, 0, 3, 's'));
    assert.deepEqual(m.wordsOf(young), m.wordsOf(adult));
  }
});
