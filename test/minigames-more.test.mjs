// The rules Balloon pop, Fruit catch and Speed sort add: the groups, how things move, and what fits in the frame.
// Run with: node --test test/minigames-more.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

const bundle = await build({ stdin: { contents: "export * from './src/minigames/more.ts'; export { playShape } from './src/minigames/playPlan.ts'; export * from './src/minigames/model.ts';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'silent' });
const m = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const items = (...list) => list.map((x) => { const [w, c] = x.split('|'); return { w, c }; });

test('the three games are in the list after the first three, and Speed sort names its columns', () => {
  assert.deepEqual(m.MINI_GAMES.map((g) => g.k).slice(0, 6), ['bridge', 'popup', 'maze', 'balloon', 'fruit', 'sort']);
  assert.deepEqual(m.miniLabels('sort'), ['Word', 'Group']);
  assert.deepEqual(m.miniLabels('balloon'), ['Word', 'Clue']);
  for (const g of m.MINI_GAMES) assert.ok(g.line.endsWith('.') && g.about?.endsWith('.') && g.min >= 1, g.k);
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
const seen = (p, f) => { const near = 15.39 / (15.39 - p.z - 0.1), c = Math.abs(Math.cos(p.lean)), s = Math.abs(Math.sin(p.lean)), w = (f.sign.w * c + f.sign.h * s) * p.size * near / 2, h = (f.sign.w * s + f.sign.h * c) * p.size * near / 2; return { l: p.x * near - w, r: p.x * near + w, b: p.y * near - h, t: p.y * near + h }; };
const cover = (a, b) => a.l < b.r && b.l < a.r && a.b < b.t && b.b < a.t;
// The part of the picture under the clue, on the screens people have (playPlan.ts).
const SCREENS = { laptop: [1024, 768], 'class board': [1920, 1080], tablet: [820, 1180], phone: [390, 844], 'small phone': [320, 568], 'phone on its side': [844, 390] };
const FIELDS = Object.entries(SCREENS).map(([name, [w, h]]) => { const { zones: z } = m.playShape('balloon', w, h, { top: 0, right: 0, bottom: 0, left: 0 }, { pic: false }); return { name, ...m.pickField(z), side: (z.field.w * m.FIELD.w) / 2 }; });
const WORLDS = { balloon: { at: m.balloonAt, gone: m.balloonGone, won: m.dropAt }, fruit: { at: m.fruitAt, gone: m.fruitGone, won: m.catchAt } };
const seeded = (n) => () => { n = (n + 0x6d2b79f5) | 0; let t = Math.imul(n ^ (n >>> 15), 1 | n); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

test('no sign comes near the edge of the frame or covers another, for whole words played from many seeds', () => {
  for (const [name, world] of Object.entries(WORLDS)) for (const f of FIELDS) for (const calm of [false, true]) for (let seed = 1; seed <= 60; seed++) {
    const rnd = seeded(seed), order = [0, 1, 2, 3].sort(() => rnd() - 0.5), right = order[0], wrongs = order.slice(1, 1 + Math.floor(rnd() * 3));
    // When each is pressed: some wrong ones first, then the right one, each while it can be seen.
    const visible = (i, t) => { const p = world.at(t, i, calm, f); return p && p.y > -4 && p.y < f.top - 0.6; };
    let t0 = rnd() * 30; const begin = Math.max(0, t0 - 3), pressed = new Map();
    for (const i of [...wrongs, right]) { t0 += 0.2 + rnd() * 2; while (!visible(i, t0)) t0 += 0.05; pressed.set(i, t0); }
    const end = pressed.get(right);
    for (let t = begin; t < end + 2; t += 1 / 30) {
      const signs = [];
      for (let i = 0; i < m.PICKS; i++) {
        const own = pressed.get(i), went = i === right ? Infinity : Math.min(own ?? Infinity, end);
        let p, free = false;
        if (i === right && t > end) p = world.won(world.at(end, i, calm, f), t - end, calm, f.top);
        else if (t > went) { const q = t - went; free = true; p = q < 1.2 ? world.at(went, i, calm, f) : null; if (p) p = calm ? { ...p, size: Math.max(0.001, 1 - q * 2.5) } : world.gone(p, q, f); } else p = world.at(t, i, calm, f);
        if (!p) continue;
        const b = seen(p, f); if (b.t < -5 || b.b > f.top) continue;
        const where = () => `${name}${calm ? ' calm' : ''}, ${f.name}, seed ${seed}, sign ${i}, ${t.toFixed(2)} s: ${JSON.stringify(b)}`;
        if (!free && (b.l < -f.side || b.r > f.side)) assert.fail(`near a side: ${where()}`);
        if (calm && !free && (b.b < -5 || b.t > f.top)) assert.fail(`near the top or foot: ${where()}`);
        for (const o of signs) if (cover(b, o.b)) assert.fail(`covers sign ${o.i} (${JSON.stringify(o.b)}): ${where()}`);
        signs.push({ i, b });
      }
    }
  }
});

test('a balloon is never over the word of another one', () => {
  for (const f of FIELDS) for (const calm of [false, true]) for (let t = 0; t < 40; t += 0.05) for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const a = m.balloonAt(t, i, calm, f), b = m.balloonAt(t, j, calm, f); if (i === j || !a || !b) continue;
    const high = calm ? 3.1 : 5.55, half = calm ? 0.95 : 1.7, bag = { l: a.x - half, r: a.x + half, b: a.y, t: a.y + high };
    assert.ok(!cover(bag, seen(b, f)), `${f.name} ${calm} ${t} ${i} ${j}`);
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
test('Balloon pop and Fruit catch: on every screen a word can be pressed at the same moments, and stands at the same place of its own part', () => {
  const usual = FIELDS.find((f) => f.name === 'laptop'), way = (p, f, game, i) => { const { foot, clue } = m.wayOf(f), top = game === 'fruit' ? m.topOf(f) - (i < 2 ? 0 : 0.8) : clue; return [p.x / f.lane, (p.y - foot) / (top - foot), p.y >= foot && p.y <= clue]; };
  for (const [game, at, round] of [['balloon', m.balloonAt, m.RISE], ['fruit', m.fruitAt, (m.FLIGHT + 0.35) * 2]]) for (const f of FIELDS) for (let i = 0; i < 4; i++) {
    let open = 0; for (let n = 0; n < round * 100; n++) {
      const t = 30 + n / 100, a = at(t, i, false, usual), b = at(t, i, false, f), where = `${game}, ${f.name}, word ${i}, ${t} s`; assert.equal(!a, !b, where); if (!a) continue;
      const [x, y, can] = way(a, usual, game, i), [X, Y, could] = way(b, f, game, i); assert.ok(Math.abs(x - X) < 1e-6 && Math.abs(y - Y) < 1e-6, `${where}: ${[x, y, X, Y]}`); if (could) open += 0.01; if (can !== could) assert.ok(Math.min(Math.abs(y), Math.abs(y - 1)) < 1e-6, where);
    }
    // As long as it always was: its speed on a laptop hasn't changed.
    assert.ok(Math.abs(open - (game === 'balloon' ? 6.09 : i < 2 ? 3.79 : 3.71)) < 0.03, `${game}, ${f.name}, word ${i}: ${open} s`);
  }
});

test('Balloon pop and Fruit catch: nothing to press reaches past the screen, on a phone upright or on its side', () => {
  for (const [w, h] of [[390, 844], [360, 640], [844, 390], [667, 375], [1000, 750]]) for (const [game, at] of [['balloon', m.balloonAt], ['fruit', m.fruitAt]]) {
    const s = m.playShape(game, w, h, { top: 0, right: 0, bottom: 0, left: 0 }, { pic: false }), f = m.pickField(s.zones), H = f.sign.h / m.FIELD.h, z = s.zones.field;
    for (let i = 0; i < 4; i++) for (let t = 20; t < 45; t += 0.05) { const p = at(t, i, false, f); if (!p) continue; const y = 0.5 - p.y / m.FIELD.h; if (y - H / 2 < z.y - H * 0.12 || y + H / 2 > z.y + z.h + H * 0.12) continue; const b = m.within(y - H / 2, y + H / 2, z), top = s.frame.y + (b.y - b.h / 2) * s.frame.h, foot = s.frame.y + (b.y + b.h / 2) * s.frame.h; assert.ok(top >= -0.5 && foot <= h + 0.5, `${game} at ${w} by ${h}: ${top} to ${foot}`); }
  }
});

const pickBundle = await build({ stdin: { contents: "export { hitOf } from './src/minigames/three/pick.ts'; export { Vector3 } from 'three';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'silent' });
const { hitOf, Vector3 } = await import('data:text/javascript;base64,' + Buffer.from(pickBundle.outputFiles[0].text).toString('base64'));
test('a parcel that comes in or goes out can be pressed only where it is in the picture, and not at all with part of its word outside', () => {
  for (const field of [{ x: 0, y: 0, w: 1, h: 1 }, { x: 0.05, y: 0.2, w: 0.9, h: 0.75 }]) {
    const stage = { api: { zones: () => ({ field }) }, place: (v) => ({ x: 0.5 + v.x / m.FIELD.w, y: 0.5 - v.y / m.FIELD.h }) }, W = 6.2, w = W / m.FIELD.w; let shown = 0, cut = 0, gone = 0;
    for (let x = -10; x <= 10; x += 0.01) {
      const h = hitOf(stage, new Vector3(x, 0, 0), W, 1.84), l = 0.5 + x / m.FIELD.w - w / 2, over = Math.max(field.x - l, l + w - field.x - field.w);
      if (!h) { assert.ok(over > w * 0.039, `at ${x} it can't be pressed though all of its word is in the picture`); gone++; continue; }
      assert.ok(h.x - h.w / 2 >= field.x - 1e-9 && h.x + h.w / 2 <= field.x + field.w + 1e-9, `at ${x} it can be pressed past the edge`);
      assert.ok(over <= w * 0.041, `at ${x} part of the word is outside`); assert.ok(h.w > w * 0.95); if (over > 0) cut++; else assert.ok(Math.abs(h.w - w) < 1e-9); shown++;
    }
    assert.ok(shown && cut && gone);
  }
});
