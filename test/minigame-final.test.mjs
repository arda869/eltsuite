// The final scores of a minigame: the order, equal scores, groups, who is in them and when they come by themselves.
// Run with: node --test test/minigame-final.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

const bundle = await build({ stdin: { contents: "export * from './src/minigames/final.ts'; export { newPlay } from './src/minigames/rules.ts';", resolveDir: new URL('..', import.meta.url).pathname, loader: 'ts' },
  bundle: true, write: false, outdir: 'unused', format: 'esm', platform: 'browser', logLevel: 'error', loader: { '.css': 'empty', '.webp': 'empty', '.svg': 'empty' }, define: { 'import.meta.env': '{}' } });
const m = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const game = { game: 'bridge' };
/** A play with this many words right at once, finished or not. */
const play = (right, done = true, more = {}) => ({ k: 'k', go: 1, s: 0, e: 9, a: { ...Object.fromEntries(Array.from({ length: right }, (_, i) => [i, { r: 1 }])), 99: { x: 1, n: 3 } }, ...(done ? { d: 1 } : {}), ...more });
const who = (name, p, here = true, more = {}) => ({ copy: 'l-' + name, name, answer: p && { mini: p }, here, ...more });
const lines = (...all) => m.finalLines(game, all);
const brief = (all) => all.map(({ line }) => `${line.n} ${line.s}${line.still ? ' still' : ''}`);

test('best first, everyone, and names in order where the score is the same', () => {
  assert.deepEqual(brief(lines(who('Mia', play(1)), who('Leo', play(3)), who('Zoe', play(2)), who('Ana', play(2)), who('Tom', play(0)))), ['Leo 60', 'Ana 40', 'Zoe 40', 'Mia 20', 'Tom 0']);
  const many = lines(...Array.from({ length: 40 }, (_, i) => who('L' + i, play(i % 7))));
  assert.equal(many.length, 40, 'somebody is left out');
});
test('the same score is the same place, and the next place counts them', () => {
  const { rows } = m.placed(lines(who('A', play(3)), who('B', play(2)), who('C', play(2)), who('D', play(1))).map((l) => l.line));
  assert.deepEqual(rows.map((r) => r.place), [1, 2, 2, 4]);
});
test('those who have not started are left out; those still playing come after the places', () => {
  const all = lines(who('Mia', play(1)), who('Leo', play(4, false)), who('Zoe', null), who('Ana', { k: 'k', go: 1, a: {}, s: 0, e: 0 }));
  assert.deepEqual(brief(all), ['Mia 20', 'Leo 80 still']);
  const { rows, still } = m.placed(all.map((l) => l.line));
  assert.deepEqual([rows.map((r) => r.n), still.map((r) => r.n)], [['Mia'], ['Leo']], 'somebody still playing has a place');
});
test('a group is one line with its learners', () => {
  const [a, b] = lines({ copy: 'g-1', name: 'Group 1', who: ['Mia', 'Leo'], answer: { mini: play(1) }, here: true }, { copy: 'g-2', name: 'Group 2', who: ['Ana'], answer: { mini: play(2) }, here: true });
  assert.deepEqual([a.line, b.line], [{ n: 'Group 2', s: 40, w: ['Ana'] }, { n: 'Group 1', s: 20, w: ['Mia', 'Leo'] }]);
});
test('playing again never takes a score away, and a better one counts', () => {
  const again = m.newPlay('k', 0, play(3));
  assert.equal(again.bs, 60);
  assert.deepEqual(brief(lines(who('Mia', again))), ['Mia 60']);
  assert.deepEqual(brief(lines(who('Mia', { ...play(1), go: 2, bs: 60 }))), ['Mia 60']);
  assert.deepEqual(brief(lines(who('Mia', { ...play(4), go: 2, bs: 60 }))), ['Mia 80']);
  assert.equal(m.newPlay('k', 0, play(3, false)).bs, undefined, 'a play that was never finished counts');
});
test('it comes by itself when everyone here has finished, and again only after everyone has played again', () => {
  const due = (all, waiting = 0, last) => m.allDone(all, m.finalLines(game, all), waiting, last);
  const mia = who('Mia', play(1)), leo = who('Leo', play(2));
  assert.equal(due([mia, leo]), true);
  assert.equal(due([]), false);
  assert.equal(due([mia, who('Leo', play(2, false))]), false, 'Leo is still playing');
  assert.equal(due([mia, who('Leo', play(2, false), false)]), true, 'somebody who has left holds the class up');
  assert.equal(due([mia, who('Leo', null)]), false, 'Leo is here and has not begun');
  assert.equal(due([mia], 1), false, 'a learner in the lesson has not come to the task yet');
  const hidden = { up: 0, t: 5, r: 1 }, second = (n) => who(n, { ...play(1), go: 2, bs: 20 });
  assert.equal(due([mia, leo], 0, hidden), false, 'it comes back after the teacher took it away');
  assert.equal(due([second('Mia'), leo], 0, hidden), false);
  assert.equal(due([second('Mia'), second('Leo')], 0, hidden), true);
});
test('the steps never split equal scores, and never leave one learner alone under them', () => {
  const steps = (...places) => m.onSteps(places.map((place) => ({ place })));
  assert.equal(steps(1), 1); assert.equal(steps(1, 2, 3), 3); assert.equal(steps(1, 2, 3, 4), 4);
  assert.equal(steps(1, 2, 3, 4, 5, 6), 3); assert.equal(steps(1, 2, 3, 3, 5), 4); assert.equal(steps(1, 2, 3, 3, 3, 6), 2);
  assert.equal(steps(1, 1, 1, 1, 1, 6), 0);
});
test('a score says its unit from one place', () => {
  const u = m.unitOf(game);
  assert.deepEqual([u.show(40), u.say(40), u.say(1), u.say(0)], ['40', '40 points', '1 point', '0 points']);
  assert.deepEqual([1, 2, 3, 4, 11, 12, 21, 22].map(m.ordinal), ['1st', '2nd', '3rd', '4th', '11th', '12th', '21st', '22nd']);
});
test('Top prize and Double or nothing are compared by their coins, also after playing again', () => {
  const items = ['a', 'b', 'c', 'd', 'e'].map((w) => ({ w: `${w}|x|y|z`, c: `Question ${w}` })), g = { game: 'ladder', title: '', items, settings: { shuffle: false } };
  const u = m.unitOf(g); assert.deepEqual([u.show(1000), u.say(1), u.say(50000)], ['1,000', '1 coin', '50,000 coins']);
  const won = { k: 'k', go: 1, s: 0, e: 9, d: 1, a: Object.fromEntries(items.map((_, i) => [i, { r: 1 }])) };
  assert.equal(m.finalLines(g, [who('Mia', won)])[0].line.s, 1000000);
  const again = m.newPlay('k', 0, won, g); again.a = { 0: { r: 1 } };
  assert.equal(m.finalLines(g, [who('Mia', again)])[0].line.s, 1000000, 'playing again takes the best score away');
});
