// The rules Balloon pop, Fruit catch and Speed sort add: the groups, how things move, and what fits in the frame.
// Run with: node --test test/minigames-more.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

const bundle = await build({ stdin: { contents: "export * from './src/minigames/more.ts'; export * from './src/minigames/model.ts';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'silent' });
const m = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const items = (...list) => list.map((x) => { const [w, c] = x.split('|'); return { w, c }; });

test('the three games are in the list after the first three, and Speed sort names its columns', () => {
  assert.deepEqual(m.MINI_GAMES.map((g) => g.k), ['bridge', 'popup', 'maze', 'balloon', 'fruit', 'sort']);
  assert.deepEqual(m.MINI_GAMES.find((g) => g.k === 'sort').labels, { w: 'Word', c: 'Group' });
  assert.equal(m.MINI_GAMES.find((g) => g.k === 'balloon').labels, undefined);
  for (const g of m.MINI_GAMES) assert.ok(g.line.endsWith('.') && g.min >= 1, g.k);
});

test('groups keep the teacher’s spelling and order, whatever the spaces and capitals of the rest', () => {
  const list = items('chair|Noun', 'run|Verb', 'table| noun ', 'eat|VERB', 'café|Noun', '|Adjective', 'blue|');
  assert.deepEqual(m.groupsOf(list), ['Noun', 'Verb']);
  assert.equal(m.groupAt(['Noun', 'Verb'], ' verb'), 1);
  assert.equal(m.groupAt(['Noun', 'Verb'], 'Adverb'), -1);
  assert.deepEqual(m.groupsOf(items('a|In  the box', 'b|in the box', 'c|E\u0301te\u0301', 'd|Été')), ['In the box', 'Été']);
});

test('too few or too many groups is said plainly, and two to four are fine', () => {
  assert.equal(m.sortProblem([]), '');
  assert.match(m.sortProblem(items('a|Noun', 'b|noun')), /at least two groups/);
  assert.equal(m.sortProblem(items('a|1', 'b|2')), '');
  assert.equal(m.sortProblem(items('a|1', 'b|2', 'c|3', 'd|4')), '');
  assert.match(m.sortProblem(items('a|1', 'b|2', 'c|3', 'd|4', 'e|5')), /There are 5 groups/);
});

test('the belt speeds up gently, never past five seconds, and gives long words longer', () => {
  let last = Infinity;
  for (let i = 0; i < 40; i++) { const s = m.beltSeconds(i, 'chair'); assert.ok(s <= last && last - s < 0.5 || i === 0); assert.ok(s >= 5); last = s; }
  assert.equal(last, 5);
  assert.ok(m.beltSeconds(3, 'environmentally friendly') > m.beltSeconds(3, 'chair'));
  // It comes in from the left, all of it can be read for most of the way, and it comes round again.
  const far = (m.FIELD.w + 6.2) / 2 + 0.4, xs = Array.from({ length: 101 }, (_, i) => m.beltX(i / 10, 10, far));
  assert.ok(xs[0] < -2 && xs[0] > -far); assert.ok(Math.abs(m.beltX(10, 10, far) - xs[0]) < 1e-9);
  assert.ok(xs.filter((x) => Math.abs(x) <= m.FIELD.w * (0.5 - m.EDGE) - 3.1).length >= 55, 'readable for more than half of the way');
});

test('every balloon comes up within seven seconds, and two in a column are always half the way apart', () => {
  for (let i = 0; i < m.PICKS; i++) {
    const first = Array.from({ length: 200 }, (_, n) => n / 10).find((t) => { const k = m.riseAt(t, i); return k !== null && k > 0.385 && k < 0.9; });
    assert.ok(first <= 7, `balloon ${i}: ${first}`);
  }
  for (let t = 5; t < 60; t += 0.37) for (const [a, b] of [[0, 2], [1, 3]]) { const d = Math.abs(m.riseAt(t, a) - m.riseAt(t, b)); assert.ok(Math.min(d, 1 - d) > 0.49, `${t}`); }
});

// A sign as it is seen: leaning, larger when it is nearer. The camera stands 15.39 from the middle of the frame.
const seen = (p) => { const near = 15.39 / (15.39 - p.z - 0.1), c = Math.abs(Math.cos(p.lean)), s = Math.abs(Math.sin(p.lean)), w = (m.SIGN.w * c + m.SIGN.h * s) * p.size * near / 2, h = (m.SIGN.w * s + m.SIGN.h * c) * p.size * near / 2; return { l: p.x * near - w, r: p.x * near + w, b: p.y * near - h, t: p.y * near + h }; };
const cover = (a, b) => a.l < b.r && b.l < a.r && a.b < b.t && b.b < a.t;
const side = m.FIELD.w * (0.5 - m.EDGE), foot = m.FIELD.h * (0.5 - m.EDGE);
const WORLDS = { balloon: { at: m.balloonAt, gone: m.balloonGone, won: m.dropAt }, fruit: { at: m.fruitAt, gone: m.fruitGone, won: m.catchAt } };
const seeded = (n) => () => { n = (n + 0x6d2b79f5) | 0; let t = Math.imul(n ^ (n >>> 15), 1 | n); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

test('no sign comes near the edge of the frame or covers another, for whole words played from many seeds', () => {
  for (const [name, world] of Object.entries(WORLDS)) for (const calm of [false, true]) for (let seed = 1; seed <= 150; seed++) {
    const rnd = seeded(seed), order = [0, 1, 2, 3].sort(() => rnd() - 0.5), right = order[0], wrongs = order.slice(1, 1 + Math.floor(rnd() * 3));
    // When each is pressed: some wrong ones first, then the right one, each while it can be seen.
    const visible = (i, t) => { const p = world.at(t, i, calm); return p && Math.abs(p.y) < 4.4; };
    let t0 = rnd() * 30; const begin = Math.max(0, t0 - 3), pressed = new Map();
    for (const i of [...wrongs, right]) { t0 += 0.2 + rnd() * 2; while (!visible(i, t0)) t0 += 0.05; pressed.set(i, t0); }
    const end = pressed.get(right);
    for (let t = begin; t < end + 2; t += 1 / 30) {
      const signs = [];
      for (let i = 0; i < m.PICKS; i++) {
        const own = pressed.get(i), went = i === right ? Infinity : Math.min(own ?? Infinity, end);
        let p, free = false;
        if (i === right && t > end) p = world.won(world.at(end, i, calm), t - end, calm);
        else if (t > went) { const q = t - went; free = true; p = q < 1.2 ? world.at(went, i, calm) : null; if (p) p = calm ? { ...p, size: Math.max(0.001, 1 - q * 2.5) } : world.gone(p, q); } else p = world.at(t, i, calm);
        if (!p) continue;
        const b = seen(p); if (b.t < -5 || b.b > 5) continue;
        const where = () => `${name}${calm ? ' calm' : ''}, seed ${seed}, sign ${i}, ${t.toFixed(2)} s: ${JSON.stringify(b)}`;
        if (!free && (b.l < -side || b.r > side)) assert.fail(`near a side: ${where()}`);
        if (calm && !free && (b.b < -foot || b.t > foot)) assert.fail(`near the top or foot: ${where()}`);
        for (const o of signs) if (cover(b, o.b)) assert.fail(`covers sign ${o.i} (${JSON.stringify(o.b)}): ${where()}`);
        signs.push({ i, b });
      }
    }
  }
});

test('a balloon is never over the word of another one', () => {
  for (const calm of [false, true]) for (let t = 0; t < 40; t += 0.05) for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const a = m.balloonAt(t, i, calm), b = m.balloonAt(t, j, calm); if (i === j || !a || !b) continue;
    const high = calm ? 3.1 : 5.55, half = calm ? 0.95 : 1.7, bag = { l: a.x - half, r: a.x + half, b: a.y, t: a.y + high };
    assert.ok(!cover(bag, seen(b)), `${calm} ${t} ${i} ${j}`);
  }
});

test('one fruit at a time flies in each column, every one of them comes, and it lingers at the top', () => {
  const seen = new Set();
  for (let t = 0; t < 40; t += 0.05) {
    for (const col of [[0, 2], [1, 3]]) assert.ok(col.filter((i) => m.flightAt(t, i) !== null).length <= 1, `${t}`);
    if (t < 8) for (let i = 0; i < m.PICKS; i++) if (m.flightAt(t, i) !== null) seen.add(i);
  }
  assert.equal(seen.size, m.PICKS);
  assert.deepEqual([m.arcAt(0).h, m.arcAt(0.5).h, m.arcAt(1).h], [0, 1, 0]);
  assert.ok(m.arcAt(0.25).h > 0.85, 'half of the flight is near the top');
});

const rulesBundle = await build({ stdin: { contents: "export * from './src/minigames/rules.ts'; export { kindOf } from './src/minigames/kinds.ts';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'silent' });
const r = await import('data:text/javascript;base64,' + Buffer.from(rulesBundle.outputFiles[0].text).toString('base64'));
const game = (kind, list, settings = {}) => ({ game: kind, title: '', items: items(...list), settings: { time: 0, lives: 3, shuffle: false, sound: true, ...settings } });

test('Speed sort asks the word and is answered with its group, and the teacher sees both', () => {
  const g = game('sort', ['chair|Noun', 'run|Verb', 'eat|Verb', 'table|Noun', 'blue|Adjective']);
  assert.equal(r.kindOf('sort').ask(g.items[0]), 'chair');
  assert.equal(r.kindOf('sort').answer(g.items[0]), 'Noun');
  for (let i = 0; i < 5; i++) assert.deepEqual(r.choicesFor(g, i, 4, 'k').sort(), ['Adjective', 'Noun', 'Verb'], `word ${i} has every group, once`);
  let p = r.newPlay('k', 0);
  p = r.answerWrong(g, p, 0, 'Verb', 2, 'mia'); p = r.answerRight(g, p, 0, 4, 'leo');
  const row = r.rowsOf(g, p)[0];
  assert.deepEqual([row.word, row.clue, row.state, row.tries, row.said, row.saidBy, row.by], ['chair', 'Noun', 'right', 2, ['Verb'], ['mia'], 'leo']);
  assert.equal(r.kindOf('sort').problem(g.items), '');
  assert.notEqual(r.kindOf('sort').problem(g.items.slice(1, 3)), '');
});

test('Balloon pop and Fruit catch give up to four words, the right one always, never a second right one', () => {
  for (const kind of ['balloon', 'fruit']) {
    const g = game(kind, ['big|Not small', 'large|not small', 'cold|Not hot', 'fast|Not slow', 'old|Not new', 'thin|Not thick']);
    for (let i = 0; i < 6; i++) for (const seed of ['a', 'b', 'c']) {
      const c = r.choicesFor(g, i, m.PICKS, seed);
      assert.equal(c.length, 4); assert.ok(c.includes(g.items[i].w)); assert.equal(new Set(c).size, 4);
      if (i < 2) assert.ok(!(c.includes('big') && c.includes('large')), 'two right answers');
    }
  }
});
