import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';
// The rules of the sound games: Sound safari, Stress drums and Hot potato.
const b = await build({ entryPoints: ['src/minigames/soundRules.ts'], bundle: true, write: false, format: 'esm', logLevel: 'error' });
const r = await import('data:text/javascript;base64,' + Buffer.from(b.outputFiles[0].text).toString('base64'));
const p2 = await build({ stdin: { contents: "export * from './src/minigames/rules.ts'; export { kindOf } from './src/minigames/kinds.ts'; export { lookOf, newMini, playable, MINI_GAMES } from './src/minigames/model.ts';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', logLevel: 'error' });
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
test('safari: pairs that some British or American speakers say the same are pointed out', () => {
  assert.deepEqual(r.saidAlike({ w: 'cot', c: 'caught, cut' }), ['caught']);
  assert.deepEqual(r.saidAlike({ w: 'Caught', c: 'court' }), ['court']);
  for (const it of [{ w: 'ship', c: 'sheep, chip' }, { w: 'bed', c: 'bad, bird' }, { w: 'cup', c: 'cap' }, { w: 'full', c: 'fool' }]) assert.deepEqual(r.saidAlike(it), []);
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
test('drums: a word that British and American speakers stress differently is right both ways', () => {
  const said = (c, t) => r.judge(r.beatsOf(c), t.split(' ').map((x, i) => ({ big: x === 'B', t: 10 + i * 0.4 })), 12).state;
  for (const c of ['AD-dress', 'ad-DRESS', 'AD-ult', 'a-DULT', 'GAR-age', 'gar-AGE', 'CAF-é', 'ca-FÉ', 'BAL-let']) { assert.equal(said(c, 'B s'), 'right', c); assert.equal(said(c, 's B'), 'right', c); assert.equal(said(c, 'B B'), 'wrong', c); assert.equal(said(c, 's s'), 'wrong', c); }
  assert.equal(said('ad-ver-TISE-ment', 's B s s'), 'right'); assert.equal(said('ad-VER-tise-ment', 's s B s'), 'right'); assert.equal(said('ad-VER-tise-ment', 'B s s s'), 'wrong');
  assert.equal(said('mag-a-ZINE', 'B s s'), 'right');
  // Only those words: in any other, the stress is what the teacher wrote.
  assert.equal(said('TA-ble', 's B'), 'wrong'); assert.equal(said('a-BOUT', 'B s'), 'wrong');
});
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
  const more = [...people, ...['Max', 'Ida', 'Oluwaseun', 'Bo', 'Eve', 'Jin'].map((name) => ({ id: 'u-' + name, name }))];
  for (let n = 1; n <= more.length; n++) {
    const there = more.slice(0, n), at = r.holder(there, 's', 0), s = r.seats(there, 's', at);
    assert.equal(s.find((x) => x.place === 0).p.id, at);
    assert.equal(new Set(s.map((x) => x.p.id)).size, s.length); assert.equal(s.length, Math.min(8, n));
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
  const end = (k, items) => { const g = gameOf(k, items), p = m.answerRight(g, m.newPlay('s', 0), 0, 5); return [6.2, 6.9, 9.4, 9.8].map((t) => m.momentOf(g, p, t).ended); };
  assert.deepEqual(end('drums', [{ w: 'cat', c: 'cat' }, { w: 'about', c: 'a-BOUT' }]), [true, true, true, false]);
  assert.deepEqual(end('safari', words), [true, false, false, false]);
});

// Where things stand in the picture (places.ts), on the screens people have.
const p3 = await build({ stdin: { contents: "export * from './src/minigames/places.ts'; export { shapeOf } from './src/minigames/shape.ts'; export { playShape } from './src/minigames/playPlan.ts';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', logLevel: 'error' });
const w = await import('data:text/javascript;base64,' + Buffer.from(p3.outputFiles[0].text).toString('base64'));
const SCREENS = [[390, 844], [844, 390], [1440, 900], [320, 568], [667, 375], [768, 1024]];
const meet = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b, inside = (a) => a.l >= 0 && a.r <= 1 && a.t >= 0 && a.b <= 1;
const boxOf = (h) => ({ l: h.x - h.w / 2, r: h.x + h.w / 2, t: h.y - h.h / 2, b: h.y + h.h / 2 }), near = (a) => a.l >= -1e-9 && a.r <= 1 + 1e-9 && a.t >= -1e-9 && a.b <= 1 + 1e-9;
const shapeFor = (game, [x, y]) => { const s = w.playShape(game, x, y, { top: 0, right: 0, bottom: 0, left: 0 }, { pic: false }); return { ...s, how: s.zones.how, tall: s.zones.how === 'tall' }; };
/** Whether all of a part of the picture is on the screen: the picture can be larger than its place, and only scenery passes the edge. */
const shown = (a, f, [W, H], by = 2) => f.x + a.l * f.w >= -by && f.x + a.r * f.w <= W + by && f.y + a.t * f.h >= -by && f.y + a.b * f.h <= H + by;
test('the scene and what is pressed stand on the screen, under the clue or beside it', () => {
  for (const game of ['safari', 'drums', 'potato']) for (const size of SCREENS) {
    const s = shapeFor(game, size), f = s.frame, c = s.play.clue, where = `${game} ${size}`; assert.equal(s.tall, size[1] > size[0] && size[0] < 620, where);
    for (const [k, z] of Object.entries({ field: s.zones.field, tray: s.zones.tray })) {
      const b = { l: f.x + z.x * f.w, t: f.y + z.y * f.h, r: f.x + (z.x + z.w) * f.w, b: f.y + (z.y + z.h) * f.h }; assert.ok(b.l >= -2 && b.t >= -2 && b.r <= size[0] + 2 && b.b <= size[1] + 2, `${where}: the ${k} is on the screen`);
      assert.ok(b.t >= c.y + c.h - 1 || (s.how === 'side' && b.l >= c.x + c.w - 1), `${where}: the ${k} is clear of the clue`);
    }
    if (s.tall) assert.ok(f.w >= size[0] - 1, `${where}: the picture is as wide as the phone`);
  }
});
test('potato: every name can be read, for 2 to 8 people, whoever has the potato', () => {
  const names = ['Ana', 'Ken', 'Leo', 'Mia', 'Zoe', 'Maximilian', 'Oluwaseun', 'Ida'];
  for (const size of SCREENS) {
    const { tall, how, frame: f } = shapeFor('potato', size);
    for (let seed = 0; seed < 60; seed++) for (let n = 2; n <= 8; n++) {
      const there = names.slice(0, n).map((name) => ({ id: `u-${seed}-${name}`, name })), spots = w.picnic(n, how); assert.equal(spots.length, n);
      for (const has of there) {
        const list = r.seats(there, `s${seed}`, has.id).map((x) => ({ who: x.p.name, z: w.seatAt(spots[x.place], tall).at[2], ...w.seatBoxes(spots[x.place], tall) })), where = `${size}, ${n} people, ${has.name} has it`;
        assert.equal(new Set(list.map((x) => x.who)).size, n, where);
        for (const a of list) {
          assert.ok(shown(a.name, f, size), `${where}: ${a.who} is cut off`); assert.ok(shown(a.body, f, size, 14), `${where}: ${a.who} is not all in the picture`);
          assert.ok((a.name.r - a.name.l) * f.w >= 66 && (a.name.b - a.name.t) * f.h >= 22, `${where}: the name ${a.who} is ${(a.name.r - a.name.l) * f.w} by ${(a.name.b - a.name.t) * f.h}`);
          for (const b of list) if (a !== b) {
            assert.ok(!meet(a.name, b.name), `${where}: ${a.who} and ${b.who}`);
            if (b.z > a.z) assert.ok(!meet(a.name, b.body), `${where}: ${b.who} hides the name ${a.who}`);
          }
        }
      }
    }
  }
});
test('café: the grown-up look has every name where the picnic has it, and the potato hides none', () => {
  for (const how of ['wide', 'tall', 'side']) for (let n = 2; n <= 8; n++) {
    const tall = how === 'tall', all = w.picnic(n, how).map((q) => ({ z: w.cafeAt(q, tall).at[2], was: w.seatBoxes(q, tall).name, ...w.cafeBoxes(q, tall) })), where = `${n} people, ${how}`;
    all.forEach((a, i) => {
      for (const k of ['l', 'r', 't', 'b']) assert.ok(Math.abs(a.name[k] - a.was[k]) < 0.022, `${where}: name ${i}, ${k}: ${a.name[k]}, not ${a.was[k]}`);
      assert.ok(a.plate.b <= a.name.t + 0.04, `${where}: plate ${i} is behind its card`);
      all.forEach((b, j) => { if (i !== j) assert.ok(!meet(a.name, b.name), `${where}: names ${i} and ${j}`); });
    });
    // Plates lie flat, so they can't stand in front of a card. The potato on its dish is the one high thing.
    const { at: [x, y, z], size, wide } = w.cafeAt(w.picnic(n, how)[0], tall), back = z + w.plateBack(wide) * size, cam = w.CAFE.cam(tall), pts = [-0.5, 0.5].flatMap((i) => [[0, -0.5], [0, 0.5], [0.53, -0.2], [0.53, 0.2]].map(([up, k]) => w.seenAt(cam, [x + i * size, y + up * size, back + k * size])));
    const dish = { l: Math.min(...pts.map((q) => q.x)), r: Math.max(...pts.map((q) => q.x)), t: Math.min(...pts.map((q) => q.y)), b: Math.max(...pts.map((q) => q.y)) };
    all.slice(1).forEach((a, i) => assert.ok(!meet(a.name, dish), `${where}: the potato covers name ${i + 1}`));
  }
});
test('the look comes from the class, unless the teacher chooses one', () => {
  for (const game of ['safari', 'drums', 'potato']) {
    assert.equal(m.lookOf({ game }, 'young'), 'young'); assert.equal(m.lookOf({ game }, 'adult'), 'adult');
    assert.equal(m.lookOf({ game, look: 'young' }, 'adult'), 'young'); assert.equal(m.lookOf({ game, look: 'adult' }, 'young'), 'adult'); assert.equal(m.lookOf({ game, look: 'simple' }, 'young'), 'simple');
  }
});
test('safari: signs stand in the frame, apart, and long enough to read; what is pressed never leaves the frame', () => {
  for (const size of SCREENS) {
    const { tall, frame: f, zones } = shapeFor('safari', size), past = w.pastEdge(zones);
    for (let seed = 0; seed < 40; seed++) for (let i = 0; i < words.length; i++) {
      const { signs, to } = r.herd(words, i, seed % 3, `s${seed}`), whole = signs.map(() => 0), where = `${size}, seed ${seed}, word ${i}`;
      for (let s = 0; s < r.walkTime(signs.length); s += 0.1) {
        const x = signs.map((_, k) => w.strollAt(k, s, to, tall, signs.length)), boards = x.map((v, k) => w.signAt(k, v, tall)), from = w.safariPlan(tall).from;
        boards.forEach((a, k) => {
          if (a.r <= 0 || a.l >= 1) return;
          assert.ok(f.y + a.t * f.h >= -2 && f.y + a.b * f.h <= size[1] + 2, where); if (shown(a, f, size)) whole[k] += 0.1;
          boards.forEach((b, j) => { if (j > k && b.r > 0 && b.l < 1) assert.ok(!meet(a, b), `${where}: the signs ${signs[k]} and ${signs[j]} at ${s}`); });
          if (x[k] <= from + past || x[k] >= 1 - from - past) return;
          const h = w.beastHit(k, x[k], tall, past); assert.ok(near(boxOf(h)), where); assert.ok(h.w * f.w >= 44 && h.h * f.h >= 44, `${where}: ${h.w * f.w} by ${h.h * f.h}`);
        });
      }
      whole.forEach((t, k) => assert.ok(t > 3.5, `${where}: ${signs[k]} is whole for ${t} seconds`));
    }
  }
  // On a phone held upright they are large, though the screen is narrow.
  for (const n of [0, 1]) { const { frame: f } = shapeFor('safari', [390, 844]), b = w.signAt(n, 0.5, true); assert.ok((b.r - b.l) * f.w > 110, `sign ${n}: ${(b.r - b.l) * f.w} px`); }
});
test('safari: in a wide frame a sign that is up is never behind the clue beside it', () => {
  for (const n of [0, 1, 2, 3]) for (let x = -0.2; x <= 1.2; x += 0.005) {
    const up = w.signUp(n, x, false), a = w.signAt(n, x, false), half = ((a.r - a.l) / 2) * w.signSize(up), mid = (a.l + a.r) / 2;
    if (up > 0.02) assert.ok(mid - half >= -0.004 && mid + half <= 1.004, `animal ${n} at ${x}: ${mid - half} to ${mid + half}`);
  }
  assert.equal(w.signUp(0, 0.5, false), 1); assert.equal(w.signUp(0, 0.5, true), 1);
});
test('drums: both in the frame, side by side, and across the width of a phone held upright', () => {
  for (const size of SCREENS) {
    const { tall, frame: f } = shapeFor('drums', size), a = boxOf(w.drumHit(false, tall)), b = boxOf(w.drumHit(true, tall));
    assert.ok(near(a) && near(b) && !meet(a, b), String(size)); for (const x of [a, b]) assert.ok((x.r - x.l) * f.w >= 88 && (x.b - x.t) * f.h >= 88, String(size));
    if (tall) assert.ok(b.r - a.l > 0.94, `${size}: ${b.r - a.l}`);
  }
});
test('beside a low screen a long word is made smaller, never broken in two', () => {
  for (const [x, y] of [[844, 390], [667, 375], [568, 320]]) { const s = w.shapeOf(x, y, 24, undefined, { word: 12 }); assert.equal(s.how, 'side'); assert.ok(12 * 0.62 * s.text <= s.plate.w - 34 || s.text === 14, `${x}×${y}: ${s.text}px in ${s.plate.w}px`); }
  assert.ok(w.shapeOf(844, 390, 24, undefined, { word: 5 }).text > w.shapeOf(844, 390, 24, undefined, { word: 12 }).text, 'short words stay large');
});

test('a sentence with other right orders keeps its recording on the share link', async () => {
  const { forGuest } = await import('../functions/minigames/play.js');
  const game = { game: 'train', items: [{ w: 'Often he is late. / He is often late.', c: '' }], settings: {}, sounds: [{ say: 'Often he is late.', audioId: 'abc123', by: 'own' }, { say: 'Something else', audioId: 'abc124', by: 'own' }] };
  assert.deepEqual((forGuest(game, 'Trains').sounds ?? []).map((s) => s.audioId), ['abc123']);
});
test('potato: a long name is cut short on its card, and no two people have the same card', () => {
  const at = (names, tall) => names.map((n) => r.cardName(n, names, tall));
  assert.deepEqual(at(['Bartholomew', 'Mia'], true), ['Barthol…', 'Mia']); assert.deepEqual(at(['Bartholomew', 'Mia'], false), ['Bartholomew', 'Mia']);
  for (const names of [['Christina', 'Christian', 'Christopher'], ['Bartholomew Smith', 'Bartholomew Brown', 'Bartholomew'], ['Alexandra', 'Alexandria', 'Alexander', 'Alexandrina'], ['Maria Fernanda Lopez', 'Maria Fernanda Lopes', 'Maria Fernanda Ruiz']]) for (const tall of [true, false]) {
    const cards = at(names, tall); assert.equal(new Set(cards).size, names.length, cards.join(' | ')); assert.ok(cards.every((c) => [...c].length <= 20));
  }
});
const p4 = await build({ stdin: { contents: "export * from './src/minigames/characters.ts'; export { mergePlays, newPlay, tidy } from './src/minigames/rules.ts'; export { newMini } from './src/minigames/model.ts';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'error' });
const wear = await import('data:text/javascript;base64,' + Buffer.from(p4.outputFiles[0].text).toString('base64'));
test('potato: everybody looks different, the same on every screen and until the game ends', () => {
  const who = (n, avatar = () => undefined) => Array.from({ length: n }, (_, i) => ({ id: `u${(i * 7919) % 1000}`, name: 'P' + i, ...(avatar(i) ? { avatar: avatar(i) } : {}) }));
  const apart = (play, people, what) => { const all = people.map((p) => wear.wornBy(play, people, p.id)); assert.equal(new Set(all.map((x) => x.k)).size, all.length, `${what}: two the same picture`); assert.equal(new Set(all.map((x) => x.n)).size, all.length, `${what}: two the same character`); };
  const play = wear.newPlay('k', 0);
  for (let n = 2; n <= wear.CHARACTERS; n++) for (const avatar of [undefined, () => 'frog', (i) => (i % 2 ? wear.SPARE[i] : undefined), (i) => ['rocket', 'owl', 'owl', undefined][i % 4]]) {
    const people = who(n, avatar), one = wear.dressed(play, people); apart(one, people, `${n} people`);
    // Whatever order a screen has them in.
    assert.deepEqual(wear.dressed(play, [...people].reverse()).f, one.f); assert.equal(wear.dressed(one, people), one, 'nothing left to choose');
    // Their own picture stays with one of those who have it.
    for (const k of new Set(people.flatMap((p) => p.avatar ?? []))) assert.equal(people.filter((p) => p.avatar === k && one.f[p.id].k === k).length, 1, k);
  }
  // People come and go: whoever is there keeps their look, even when somebody new has the same picture.
  const [a, b, c, d] = [{ id: 'm', name: 'Mia', avatar: 'frog' }, { id: 'n', name: 'Leo' }, { id: 'a', name: 'Ana', avatar: 'frog' }, { id: 'b', name: 'Ben' }];
  let now = wear.dressed(play, [a, b]); const mia = now.f.m, leo = now.f.n; assert.equal(mia.k, 'frog');
  now = wear.dressed(now, [a, b, c]); assert.deepEqual([now.f.m, now.f.n], [mia, leo]); assert.notEqual(now.f.a.k, 'frog'); apart(now, [a, b, c], 'one more');
  now = wear.dressed(now, [b, c, d]); assert.deepEqual(now.f.n, leo); apart(now, [b, c, d], 'one gone, one more'); now = wear.dressed(now, [a, b, c, d]); assert.deepEqual(now.f.m, mia, 'back again, the same');
  // Two screens at the same moment: what is saved stays, and the other gets another look.
  const x = wear.dressed(play, [a, d]), y = wear.dressed(play, [a, c]), both = wear.mergePlays(play, y, x); assert.deepEqual(both.f.m, x.f.m); assert.deepEqual(both.f.b, x.f.b); apart(wear.dressed(both, [a, c, d]), [a, c, d], 'at the same moment');
  // The friends on one screen for the whole room.
  const friends = r.FRIENDS.map((p) => wear.wornBy(null, [], p.id)); assert.equal(new Set(friends.map((x) => x.k)).size, friends.length); assert.equal(new Set(friends.map((x) => x.n)).size, friends.length);
  // It is kept in the play as the game goes on, and when it is played again.
  const game = { ...wear.newMini('potato'), game: 'potato', items: [{ w: 'Name a fruit.', c: '' }] }, kept = wear.tidy(game, play, 0.1, 'm', [a, b]); assert.deepEqual(kept.f, wear.dressed(play, [a, b]).f); assert.deepEqual(wear.newPlay('k', 9, kept).f, kept.f);
});

test('safari: on a phone nothing to press and no sign that is up reaches past the screen', () => {
  for (const size of SCREENS) { const { tall, frame: f, zones } = shapeFor('safari', size), past = w.pastEdge(zones); let up = 0;
    for (let n = 0; n < 4; n++) for (let x = -0.5; x < 1.5; x += 0.005) {
      const at = (v) => f.x + v * f.w, sign = w.signAt(n, x, tall), h = w.beastHit(n, x, tall, past);
      if (w.signUp(n, x, tall, past) >= 1) { up++; assert.ok(at(sign.l) >= -1 && at(sign.r) <= size[0] + 1, `${size}: the sign of ${n} at ${x} is cut off`); }
      if (w.inSight(n, x, tall, past)) assert.ok(at(h.x - h.w / 2) >= -1 && at(h.x + h.w / 2) <= size[0] + 1, `${size}: ${n} at ${x} is pressed past the edge`);
    }
    assert.ok(up, `${size}: no sign ever comes up`);
  }
});
