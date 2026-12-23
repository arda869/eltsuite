import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';
// The rules of the sound games: Sound safari, Stress drums and Hot potato.
const b = await build({ entryPoints: ['src/minigames/soundRules.ts'], bundle: true, write: false, format: 'esm', logLevel: 'error' });
const r = await import('data:text/javascript;base64,' + Buffer.from(b.outputFiles[0].text).toString('base64'));
const p2 = await build({ stdin: { contents: "export * from './src/minigames/rules.ts'; export { kindOf } from './src/minigames/kinds.ts'; export { newMini, playable, MINI_GAMES } from './src/minigames/model.ts';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', logLevel: 'error' });
const m = await import('data:text/javascript;base64,' + Buffer.from(p2.outputFiles[0].text).toString('base64'));
const words = [{ w: 'ship', c: 'sheep, chip' }, { w: 'cup', c: 'cap' }, { w: 'bed', c: 'bad; bird, BAD, bed' }, { w: 'live', c: 'leave' }];

test('safari: the words a word is mixed up with, each once and never itself', () => {
  assert.deepEqual(r.mixedUpWith(words[0]), ['sheep', 'chip']);
  assert.deepEqual(r.mixedUpWith(words[2]), ['bad', 'bird']);
  assert.deepEqual(r.mixedUpWith({ w: 'cup', c: ' , ' }), []);
});
test('safari: the same walk on every screen, always with the word that is heard', () => {
  for (let i = 0; i < words.length; i++) for (let k = 0; k < 6; k++) {
    const a = r.herd(words, i, k, 'seed'), again = r.herd(words, i, k, 'seed');
    assert.deepEqual(a, again);
    assert.ok(a.signs.includes(words[i].w)); assert.equal(new Set(a.signs.map((s) => s.toLowerCase())).size, a.signs.length);
    assert.ok(a.signs.length >= 3 && a.signs.length <= r.WALK.most);
  }
  const orders = new Set(Array.from({ length: 12 }, (_, k) => r.herd(words, 0, k, 'seed').signs.join()));
  assert.ok(orders.size > 2, 'the animals come in another order');
});
test('safari: animals cross the whole frame, never touching, and each can be caught for a good while', () => {
  const n = 3, end = r.walkTime(n);
  for (const to of [1, -1]) {
    assert.ok(to === 1 ? r.walkAt(0, 0, to) < 0 : r.walkAt(0, 0, to) > 1);
    assert.ok(to === 1 ? r.walkAt(n - 1, end, to) > 1 : r.walkAt(n - 1, end, to) < 0);
    assert.ok(Math.abs(r.walkAt(0, 5, to) - r.walkAt(1, 5, to)) >= r.WALK.wide);
  }
  let seen = 0; for (let s = 0; s < end; s += 0.1) { const x = r.walkAt(1, s, 1); if (x > 0.1 && x < 0.9) seen += 0.1; }
  assert.ok(seen > 7, `${seen.toFixed(1)} s`);
});

const say = (c) => r.beatsOf(c).map((x) => (x.strong ? 'BIG' : x.either ? 'any' : 'small')).join(' ');
test('drums: which beat is the strong one', () => {
  assert.equal(say('pho-TO-gra-pher'), 'small BIG small small');
  assert.equal(say('PHO·to·graph'), 'BIG small small');
  assert.equal(say('cat'), 'BIG'); assert.equal(say('CAT'), 'BIG');
  assert.equal(say('A-ble'), 'BIG small');
  // Another stress in the same word: either drum will do there.
  assert.equal(say('IN-for-MA-tion'), 'any small BIG small');
  assert.equal(say('banana'), 'BIG'); assert.equal(say('ba-na-na'), '');
  assert.equal(say(''), '');
});
test('drums: what a teacher should put right', () => {
  assert.equal(r.beatsProblem({ w: 'banana', c: 'ba-NA-na' }), '');
  assert.match(r.beatsProblem({ w: 'banana', c: 'ba-na-na' }), /capitals/);
  assert.match(r.beatsProblem({ w: 'banana', c: 'BA-NA-na' }), /only the strongest/);
  assert.match(r.beatsProblem({ w: 'banana', c: 'ba-NA-no' }), /don’t spell/);
  assert.equal(r.beatsProblem({ w: 'cat', c: 'cat' }), '');
  assert.equal(r.beatsProblem({ w: 'ice cream', c: 'ICE-cream' }), '');
});
const taps = (s, gap = 0.4) => s.split(' ').map((x, i) => ({ big: x === 'B', t: 10 + i * gap }));
test('drums: the order decides, a pause ends it, and the speed never makes it wrong', () => {
  const beats = r.beatsOf('pho-TO-gra-pher'), end = (t) => t[t.length - 1].t;
  const good = taps('s B s s'), slow = taps('s B s s', 1.8), short = taps('s B');
  assert.deepEqual(r.judge(beats, good, end(good)), { state: 'right' });
  assert.deepEqual(r.judge(beats, slow, end(slow)), { state: 'right', slow: true });
  assert.deepEqual(r.judge(beats, taps('B s s s'), 12), { state: 'wrong', why: 'strong' });
  assert.deepEqual(r.judge(beats, short, end(short) + 1), { state: 'going' });
  assert.deepEqual(r.judge(beats, short, end(short) + r.PAUSE), { state: 'wrong', why: 'few' });
  assert.deepEqual(r.judge(beats, taps('s B s s s'), 12), { state: 'wrong', why: 'many' });
  assert.deepEqual(r.judge(beats, [], 99), { state: 'going' });
  assert.deepEqual(r.judge(r.beatsOf('IN-for-MA-tion'), taps('B s B s'), 12), { state: 'right' });
  assert.equal(r.tapsSaid(good), 'small BIG small small');
});
test('drums: the strong beat is held longer when it is played back', () => {
  const x = r.rhythm(r.beatsOf('ba-NA-na'));
  assert.ok(x.at[2] - x.at[1] > x.at[1] - x.at[0]);
});
test('drums: syllables suggested from how a word is said', () => {
  const said = (w) => JSON.parse(readFileSync(`public/words/${w[0]}.json`, 'utf8'))[w].split(' ')[0], from = (w) => r.beatsFrom(w, said(w));
  for (const [w, c] of Object.entries({ banana: 'ba-NA-na', photographer: 'pho-TO-gra-pher', photograph: 'PHO-to-graph', education: 'e-du-CA-tion', create: 'cre-ATE', piano: 'pi-A-no', walked: 'WALKED', table: 'TA-ble', understand: 'un-der-STAND', cat: 'CAT', language: 'LAN-guage' })) assert.equal(from(w), c);
  // A word of the list always comes back with its own letters.
  const all = JSON.parse(readFileSync('public/words/p.json', 'utf8'));
  let none = 0; for (const [w, v] of Object.entries(all)) { const x = r.beatsFrom(w, v.split(' ')[0]); if (!x) none++; else assert.equal(x.replace(/-/g, '').toLowerCase(), w); }
  assert.ok(none / Object.keys(all).length < 0.02, `${none} without a suggestion`);
  assert.equal(r.beatsFrom('two words', 'tuː wɜːdz'), '');
});

const people = ['Ana', 'Ken', 'Leo', 'Mia', 'Zoe'].map((name) => ({ id: 'u-' + name, name }));
test('potato: it goes round everyone and comes back, in the same order on every screen', () => {
  const round = r.circle(people, 's').map((p) => p.id);
  assert.deepEqual(r.circle([...people].reverse(), 's').map((p) => p.id), round);
  let at = r.holder(people, 's', 0); const seen = [];
  for (let i = 0; i < 5; i++) { seen.push(at); at = r.nextHolder(people, 's', at); }
  assert.equal(new Set(seen).size, 5); assert.equal(at, seen[0]);
});
test('potato: somebody who leaves is skipped, and somebody who comes in joins the circle', () => {
  const round = r.circle(people, 's').map((p) => p.id), gone = round[2], left = people.filter((p) => p.id !== gone);
  assert.equal(r.nextHolder(left, 's', round[1]), round[3]);
  assert.equal(r.holder(left, 's', 0, gone), round[3]);
  assert.equal(r.holder(left, 's', 0, round[4]), round[4]);
  assert.equal(r.holder(people.filter((p) => p.id !== round[4]), 's', 0, round[4]), round[0]);
  assert.equal(r.holder([], 's', 0, round[4]), '');
});
test('potato: alone it comes back to the same person', () => {
  assert.equal(r.nextHolder([people[0]], 's', 'u-Ana'), 'u-Ana');
  assert.deepEqual(r.seats([people[0]], 's', 'u-Ana').map((x) => x.place), [0]);
});
test('potato: it goes off at its own time in each round, the same for everyone', () => {
  const all = Array.from({ length: 40 }, (_, i) => r.fuse('s', i));
  assert.deepEqual(all, Array.from({ length: 40 }, (_, i) => r.fuse('s', i)));
  assert.ok(Math.min(...all) >= 16 && Math.max(...all) <= 42 && Math.max(...all) - Math.min(...all) > 12);
});
test('potato: the holder sits in the middle, and nobody sits twice', () => {
  for (let n = 1; n <= 5; n++) {
    const there = people.slice(0, n), at = r.holder(there, 's', 0), s = r.seats(there, 's', at);
    assert.equal(s.find((x) => x.place === 0).p.id, at);
    assert.equal(new Set(s.map((x) => x.p.id)).size, s.length); assert.equal(s.length, n);
    if (n > 1) assert.equal(s.find((x) => x.place === 1).p.id, r.nextHolder(there, 's', at));
  }
});

const gameOf = (game, items, settings = {}) => ({ ...m.newMini(game), items, settings: { time: 0, lives: 3, shuffle: false, sound: true, ...settings } });
test('drums: one person taps a try at a time, and says what came of it', () => {
  const beats = r.beatsOf('ba-NA-na'), by = (u, v) => ({ t: 0, u, v });
  const one = r.tapOnto(null, 'mia', 0, beats, false, 1), two = r.tapOnto(by('mia', one), 'mia', 0, beats, true, 1.4);
  assert.deepEqual(two, { k: 0, taps: [{ big: false, t: 1 }, { big: true, t: 1.4 }] });
  assert.equal(r.tapOnto(by('mia', two), 'ken', 0, beats, false, 1.8), null, 'somebody else is tapping');
  const three = r.tapOnto(by('mia', two), 'mia', 0, beats, false, 1.9), all = by('mia', three);
  assert.equal(r.tapOnto(all, 'mia', 0, beats, false, 2.1), null, 'the beats are all in');
  assert.equal(r.verdict(all, 'mia', 0, beats, 2).state, 'right');
  assert.equal(r.verdict(all, 'ken', 0, beats, 2).state, 'going');
  assert.equal(r.verdict(all, 'ken', 0, beats, 6).state, 'right', 'the one who tapped has gone');
  assert.deepEqual(r.tapsIn(all, 1), [], 'the next try starts empty');
  assert.deepEqual(r.tapsIn(by('mia', { k: 0, taps: 'x' }), 0), []);
});
test('drums: a word that says no strong syllable can’t be played', () => {
  assert.deepEqual(m.playable([{ w: 'banana', c: 'ba-na-na' }, { w: 'cat', c: 'cat' }, { w: 'about', c: 'a-BOUT' }], 'drums').map((x) => x.w), ['cat', 'about']);
});
test('potato: a topic needs no example, and its other games still need a clue', () => {
  const items = [{ w: 'Things in a kitchen', c: '' }];
  assert.equal(m.playable(items, 'potato').length, 1); assert.equal(m.playable(items, 'bridge').length, 0); assert.equal(m.playable(items).length, 0);
});
test('potato: a round ends at the same second on every screen, with nobody named', () => {
  const g = gameOf('potato', [{ w: 'Fruit', c: '' }, { w: 'Jobs', c: 'a cook' }]), play = m.newPlay('s', 0), at = r.fuse(m.seedOf(play), 0);
  assert.equal(m.tidy(g, play, at - 0.1), play);
  const a = m.tidy(g, m.lettersPlaced(play, 0, 7, 5), at + 0.05), b = m.tidy(g, m.lettersPlaced(play, 0, 7, 5), at + 3);
  assert.deepEqual(a.a, b.a); assert.equal(a.a[0].r, 1); assert.equal(a.a[0].p, 7); assert.equal(a.a[0].u, undefined);
  assert.deepEqual(m.rowsOf(g, a).map((x) => [x.state, x.placed]), [['right', 7], ['now', 0]]);
  // Two passes said at once count up, never down.
  assert.equal(m.mergePlays(play, m.lettersPlaced(play, 0, 2, 3), m.lettersPlaced(play, 0, 1, 3)).a[0].p, 2);
});
test('safari: the plain version offers what the animals carry', () => {
  const g = gameOf('safari', words), c = m.choicesFor(g, 0, 4, 'x:1:0');
  assert.deepEqual([...c].sort(), ['chip', 'sheep', 'ship']);
  assert.ok(!m.kindOf('safari').ask(words[0]).includes('ship'), 'the word is not on the plate');
});
test('the end of a word stays longer where it is played back', () => {
  const end = (k, items) => { const g = gameOf(k, items), p = m.answerRight(g, m.newPlay('s', 0), 0, 5); return [6.9, 9.4, 9.8].map((t) => m.momentOf(g, p, t).ended); };
  assert.deepEqual(end('drums', [{ w: 'cat', c: 'cat' }, { w: 'about', c: 'a-BOUT' }]), [true, true, false]);
  assert.deepEqual(end('safari', words), [true, false, false]);
});
