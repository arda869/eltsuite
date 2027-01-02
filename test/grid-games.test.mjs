// Battleships and Secret picture: the sentences of a grid, what counts as saying one, hiding the ships, firing and
// answering, telling and marking, guessing, the computer player, and what a learner's device is sent.
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
const at = './src/communicative/gridgame/';
const bundle = await build({ stdin: { contents: `export * from './src/communicative/engine.ts'; ${['game', 'play', 'ships', 'secret', 'sentences', 'hear', 'pictures', 'gridPrint', 'layout', 'three/view'].map((f) => `export * from '${at}${f}.ts';`).join(' ')} export { activityResult } from './src/communicative/results.ts'; export { newCommunicativeActivity } from './src/communicative/newActivity.ts'; export { configFromNode, validateActivity } from './src/communicative/model.ts';`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', loader: { '.webp': 'empty', '.css': 'empty' } });
const m = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));

const teacher = { id: 'teacher', teacher: true }, as = (id) => ({ id, teacher: false }), rng = (seed = 11) => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
const people = (n) => ['Mia Kaya', 'Leo Wong', 'Ana Silva', 'Ken Ho'].slice(0, n).map((name, i) => ({ id: 'p' + (i + 1), name }));
const game = (kind, set, more = {}) => { const x = m.GRID_SETS.find((s) => s.id === set); return { id: 'g', kind, instruction: '', items: m.setCards(x).map((i, n) => ({ id: 'i' + n, ...i })), settings: { mode: 'groups', ...m.setSettings(x), ...more } }; };
const start = (c, n, random = rng()) => m.transition(c, m.initialActivity(c, people(n), random), { type: 'start' }, teacher, 1000, random);
const act = (c, s, a, who, now = 2000, random = rng(5)) => m.transition(c, s, a, who, now, random);
const text = (c, id) => m.sentenceAt(m.gridWords(c), ...m.cellAt(id)), words = (set) => m.gridWords(game('secretPicture', set));

test('every ready set makes a real sentence for every square, and each one is heard as itself', () => {
  for (const x of m.GRID_SETS) {
    const w = words(x.id), all = new Set();
    w.side.forEach((_, r) => w.top.forEach((_, k) => {
      if (w.not.includes(m.cellId(r, k))) return;
      const s = m.sentenceAt(w, r, k); assert.ok(s && !/undefined|  /.test(s), `${x.id}: ${s}`); assert.ok(!all.has(s), `${x.id}: “${s}” twice`); all.add(s);
      assert.ok(m.judge([s], w, r, k).ok, `${x.id}: “${s}” is right`); assert.equal(m.hearSquare([s], w).sure, m.cellId(r, k), `${x.id}: “${s}” is its own square`);
    }));
  }
});

test('irregular verbs, he and she, questions, negatives, comparatives and prepositions come out right', () => {
  const says = (set, r, k, more = {}) => m.sentenceAt({ ...words(set), ...more }, r, k);
  assert.equal(says('present', 3, 0), 'She plays tennis.'); assert.equal(says('present', 0, 0), 'I play tennis.'); assert.equal(says('present', 6, 5), 'Mia studies English.');
  assert.equal(says('present-not', 2, 0), 'He doesn’t eat meat.'); assert.equal(says('present-ask', 2, 1), 'Does she cook dinner?'); assert.equal(says('past', 3, 0), 'She went to the beach.'); assert.equal(says('past-ask', 1, 2), 'Did he have breakfast?');
  assert.equal(says('perfect', 2, 1), 'He has eaten sushi.'); assert.equal(says('perfect', 3, 3), 'She has lost her phone.'); assert.equal(says('going', 0, 3), 'I am going to buy a dog.'); assert.equal(says('now', 3, 3), 'She is writing an email.');
  assert.equal(says('compare', 0, 0), 'A plane is faster than a train.'); assert.equal(says('compare', 0, 2), 'A plane is more comfortable than a train.'); assert.equal(says('compare-places', 0, 2), 'The city is better than the country.'); assert.equal(says('place', 1, 1), 'The keys are under the bed.');
  assert.equal(says('a-m', 11, 5), '6 L'); assert.equal(says('verbs-nouns', 0, 1), 'Can you wash the car, please?');
  assert.equal(says('present', 3, 0, { own: { '3:0': 'She loves tennis.' } }), 'She loves tennis.', 'the teacher’s own sentence takes its place');
});

test('contractions, full forms and small listening differences count; a real slip gets a hint about what to look at', () => {
  const ok = (set, id, ...said) => m.judge(said, words(set), ...m.cellAt(id));
  for (const [set, id, ...said] of [['present', '3:0', 'she plays tennis'], ['present', '3:0', 'She plays tenis'], ['present-not', '2:0', 'he does not eat meat'], ['now', '3:1', 'she’s having a shower'], ['perfect', '3:1', 'she’s eaten sushi'], ['meals', '0:6', 'let us have a coffee'], ['present', '3:0', 'she place tennis', 'she plays tennis']]) assert.ok(ok(set, id, ...said).ok, said.join(' / '));
  for (const [set, id, said, why] of [['present', '3:0', 'she play tennis', 'ending'], ['present', '3:0', 'he plays tennis', 'other'], ['present-ask', '1:0', 'he plays tennis', 'question']]) { const j = ok(set, id, said); assert.equal(j.ok, false, said); assert.equal(j.why, why, said); assert.ok(m.slipText({ ...j }).length > 8); assert.ok(!m.slipText({ ...j }).includes(m.sentenceAt(words(set), ...m.cellAt(id))), 'a hint never gives the answer away'); }
  const l = words('a-m'); for (const said of ['six L', '6 l', '6l', 'six elle']) assert.equal(m.hearSquare([said], l).sure, '11:5', said);
});

const place = (c, s) => { for (const id of m.SIDES) if (!s.grid.ships.ready[id]) s = act(c, s, { type: 'gridPlace', ships: m.randomFleet(c, rng(id === 'a' ? 3 : 8)) }, as(s.grid.sides[id].who[0])); return s; };
/** One whole turn: the sentence, then the true answer. */
const shoot = (c, s, cell, said = text(c, cell)) => { s = act(c, s, { type: 'gridSay', cell, said: [said] }, as(m.speakerOf(s.grid, s.grid.turn))); if (s.grid.step === 'answer') s = act(c, s, { type: 'gridAnswer', is: m.shotAt(c, s.grid.ships, m.across(s.grid.turn), cell).is }, as(m.speakerOf(s.grid, m.across(s.grid.turn)))); return s; };

test('ships: they always fit, never cross, never lie on a square nobody can say, and are only placed once', () => {
  for (const size of [5, 6, 7, 8]) for (let ships = 2; ships <= m.mostShips(size); ships++) { const c = game('ships', 'present', { gridSquares: size, gridShips: ships }); assert.deepEqual(m.validateGrid(c), []); const f = m.randomFleet(c, rng(size * ships)); assert.ok(f && f.length === ships); assert.equal(m.badFleet(c, f), null); }
  const c = game('ships', 'meals'), f = m.randomFleet(c, rng(4)), long = (x) => m.fleetOf(c).find((k) => k.id === x.id).long, all = f.flatMap((x) => m.shipCells(x, long(x))); assert.ok(all.every((x) => !m.gridWords(c).not.includes(x))); assert.equal(new Set(all).size, all.length);
  assert.match(m.badFleet(c, f.map((x) => ({ ...x, cell: '0:0' }))), /ship/); assert.match(m.badFleet(c, f.slice(1)), /all your ships/);
  let s = start(c, 2); assert.equal(s.grid.step, 'place'); s = act(c, s, { type: 'gridPlace', ships: f }, as('p1')); assert.throws(() => act(c, s, { type: 'gridPlace', ships: f }, as('p1')), /already/); s = act(c, s, { type: 'gridPlace', ships: f }, as('p2')); assert.equal(s.grid.step, 'fire');
});

test('a shot never leaves without the English: one slip gets a hint, a second shows the sentence and passes the turn', () => {
  const c = game('ships', 'present'); let s = place(c, start(c, 2)); const me = m.speakerOf(s.grid, s.grid.turn), other = me === 'p1' ? 'p2' : 'p1', by = s.grid.turn;
  assert.throws(() => act(c, s, { type: 'gridSay', cell: '3:0', said: [text(c, '3:0')] }, as(other)), /Wait for your turn/);
  s = act(c, s, { type: 'gridSay', cell: '3:0', said: ['she play tennis'] }, as(me)); assert.equal(s.grid.step, 'fire'); assert.equal(s.grid.slip.why, 'ending'); assert.deepEqual(s.grid.ships.shots, { a: {}, b: {} });
  assert.equal(m.stateForLearner(c, s, other).grid.slip, null, 'the hint is quiet: the other side isn’t told');
  const right = act(c, s, { type: 'gridSay', cell: '3:0', said: ['She plays tennis'] }, as(me)); assert.equal(right.grid.step, 'answer'); assert.deepEqual(right.grid.log.map((x) => [x.ok, x.first]), [[false, true], [true, false]]);
  s = act(c, s, { type: 'gridSay', cell: '3:0', said: ['she play tennis'] }, as(me)); assert.equal(s.grid.turn, m.across(by)); assert.deepEqual(s.grid.shown && [s.grid.shown.by, s.grid.shown.cell], [by, '3:0']); assert.deepEqual(s.grid.ships.shots, { a: {}, b: {} });
});

test('the answer is always the truth, in question mode a real short answer, and sinking every ship wins', () => {
  for (const [set, more] of [['present', {}], ['present-ask', { gridSquares: 5 }], ['compare', { gridAgain: true }]]) {
    const c = game('ships', set, more); let s = place(c, start(c, 2)), n = 0;
    while (s.grid.step !== 'won' && n++ < 300) {
      const g = s.grid, at2 = m.across(g.turn), w = m.gridWords(c), free = w.side.flatMap((_, r) => w.top.map((_, k) => m.cellId(r, k))).find((x) => !g.ships.shots[at2][x] && !w.not.includes(x));
      s = act(c, s, { type: 'gridSay', cell: free, said: [text(c, free)] }, as(m.speakerOf(g, g.turn)));
      const is = m.shotAt(c, s.grid.ships, at2, free).is, who = as(m.speakerOf(s.grid, at2));
      assert.throws(() => act(c, s, { type: 'gridAnswer', is: is === 'miss' ? 'hit' : 'miss' }, who), /Look at your sea again/);
      if (set === 'present-ask') assert.match(m.answerFor(w, free, is), is === 'miss' ? /^No, .*(n’t|’m not)\.$/ : /^Yes, /);
      const turn = s.grid.turn; s = act(c, s, { type: 'gridAnswer', is }, who);
      if (s.grid.step !== 'won') assert.equal(s.grid.turn, more.gridAgain && is !== 'miss' ? turn : m.across(turn));
    }
    assert.equal(s.grid.step, 'won'); const lost = m.across(s.grid.winner); assert.equal(s.grid.ships.sunk[lost].length, m.fleetOf(c).length); assert.equal(s.grid.wins[s.grid.winner], 1);
    const next = act(c, s, { type: 'gridNext' }, as('p1')); assert.equal(next.grid.step, 'place'); assert.equal(next.grid.wins[s.grid.winner], 1); assert.notEqual(next.grid.turn, s.grid.round % 2 ? 'a' : 'b');
  }
});

test('a device is never sent the other side’s ships until they sink or the game ends; the teacher has both', () => {
  const c = game('ships', 'present'); let s = place(c, start(c, 2)), n = 0;
  while (s.grid.step !== 'won' && n++ < 300) {
    for (const id of ['p1', 'p2']) {
      const mine = m.sideOf(s.grid, id), theirs = m.across(mine), v = m.stateForLearner(c, s, id); assert.deepEqual(v.grid.ships.fleet[mine], s.grid.ships.fleet[mine]);
      assert.deepEqual(v.grid.ships.fleet[theirs].map((x) => x.id).sort(), [...s.grid.ships.sunk[theirs]].sort()); assert.ok(v.grid.log.every((x) => x.who === id));
    }
    assert.deepEqual(m.stateForLearner(c, s, 'someone-else').grid.ships.fleet, { a: s.grid.ships.fleet.a.filter((x) => s.grid.ships.sunk.a.includes(x.id)), b: s.grid.ships.fleet.b.filter((x) => s.grid.ships.sunk.b.includes(x.id)) });
    const at2 = m.across(s.grid.turn), w = m.gridWords(c); s = shoot(c, s, w.side.flatMap((_, r) => w.top.map((_, k) => m.cellId(r, k))).find((x) => !s.grid.ships.shots[at2][x]));
  }
  assert.deepEqual(m.stateForLearner(c, s, 'p1').grid.ships.fleet, s.grid.ships.fleet, 'at the end both seas are open');
});

test('turn and time limits end the game for whoever has hit more; nobody waits for somebody who has gone', () => {
  const c = game('ships', 'present', { gridTurns: 5 }); let s = place(c, start(c, 2)); for (let i = 0; i < 10; i++) { const at2 = m.across(s.grid.turn), w = m.gridWords(c); s = shoot(c, s, w.side.flatMap((_, r) => w.top.map((_, k) => m.cellId(r, k))).find((x) => !s.grid.ships.shots[at2][x])); }
  assert.equal(s.grid.step, 'won');
  const t = game('ships', 'present', { gridMinutes: 5 }); s = place(t, start(t, 2)); assert.equal(s.grid.ends, 2000 + 300_000); s = act(t, s, { type: 'gridTime' }, as('p1'), s.grid.ends + 1); assert.equal(s.grid.step, 'won');
  let w = place(c, start(c, 2)); const turn = w.grid.turn; w = act(c, w, { type: 'gridHelp', n: w.grid.n }, { id: 't', teacher: true }, 3000); assert.equal(w.grid.turn, m.across(turn), 'the teacher moves it on by one step, at once'); assert.ok(!m.SIDES.some((x) => w.grid.sides[x].computer));
});

test('a partner has gone: one wait, and then the computer plays for them until they are back', () => {
  const c = game('ships', 'present'); let s = place(c, start(c, 2)), now = 2000;
  const gone = s.grid.sides[s.grid.turn].who[0], stays = s.grid.sides[m.across(s.grid.turn)].who[0], side = m.sideOf(s.grid, gone), other = m.across(side), do_ = (a, who) => { s = act(c, s, a, as(who), now); };
  assert.throws(() => act(c, s, { type: 'gridHelp', n: s.grid.n }, as(stays), now + 1000), /little longer/); assert.throws(() => act(c, s, { type: 'gridHelp', n: s.grid.n }, as(gone), now + m.GRID_WAIT), /your turn/);
  now += m.GRID_WAIT; do_({ type: 'gridHelp', n: s.grid.n }, stays);
  assert.deepEqual([s.grid.turn, s.grid.sides[side].computer, s.grid.sides[side].gone, s.grid.sides[side].who], [side, true, [gone], [gone]]);
  // Five rounds with no more waiting: every step is the computer's, or the one who stayed.
  for (let i = 0; i < 20 && s.grid.step !== 'won'; i++) {
    const g = s.grid, mover = m.moverOf(g); if (mover === side) { do_({ type: 'gridComputer', n: g.n }, stays); continue; }
    if (g.step === 'answer') { do_({ type: 'gridAnswer', is: m.shotAt(c, g.ships, other, g.ships.pending.cell).is }, stays); continue; }
    const w = m.gridWords(c), cell = w.side.flatMap((_, r) => w.top.map((_, k) => m.cellId(r, k))).find((x) => !g.ships.shots[side][x]); do_({ type: 'gridSay', cell, said: [text(c, cell)] }, stays);
  }
  assert.ok(Object.keys(s.grid.ships.shots.a).length >= 4 && Object.keys(s.grid.ships.shots.b).length >= 4); assert.equal(m.saidBy(s.grid, gone).said, 0, 'what the computer says is never put down as hers');
  // Back: the ships and the shots are as they were, and it is a game for two again. Saying it twice changes nothing.
  const was = structuredClone(s.grid.ships); do_({ type: 'gridBack' }, gone); assert.ok(!s.grid.sides[side].computer && !s.grid.sides[side].gone); assert.deepEqual(s.grid.ships, was); const { n } = s.grid; do_({ type: 'gridBack' }, gone); assert.equal(s.grid.n, n);
});

test('gone while the ships are put out, still gone in the next game, and a newcomer takes the place without starting again', () => {
  const c = game('ships', 'present'), now = 2000 + m.GRID_WAIT; let s = act(c, start(c, 2), { type: 'gridPlace', ships: m.randomFleet(c, rng(1)) }, as('p1'), 2000); s = act(c, s, { type: 'gridHelp', n: s.grid.n }, as('p1'), now);
  assert.equal(s.grid.step, 'fire'); assert.ok(s.grid.sides.b.computer && !s.grid.sides.a.gone);
  s.grid.step = 'won'; s = act(c, s, { type: 'gridNext' }, as('p1'), now); assert.ok(s.grid.sides.b.computer && s.grid.ships.ready.b && !s.grid.ships.ready.a);
  s = act(c, s, { type: 'gridPlace', ships: m.randomFleet(c, rng(2)) }, as('p1'), now); s.grid.ships.shots.b['0:0'] = 'miss';
  m.joinGrid(c, s, { id: 'p3', name: 'P3' }, now); assert.deepEqual(s.grid.sides.b.who, ['p2', 'p3']); assert.ok(!s.grid.sides.b.computer); assert.equal(m.speakerOf(s.grid, 'b'), 'p3'); assert.equal(s.grid.ships.shots.b['0:0'], 'miss');
});

test('in a team a team-mate speaks for the one who has gone; in Secret picture whoever listens can carry on too', () => {
  const c = game('ships', 'present'), now = 2000 + m.GRID_WAIT; let s = place(c, start(c, 4)); const side = s.grid.turn, who = m.speakerOf(s.grid, side), mate = s.grid.sides[side].who.find((x) => x !== who);
  s = act(c, s, { type: 'gridHelp', n: s.grid.n }, as(mate), now); assert.equal(s.grid.turn, side); assert.equal(m.speakerOf(s.grid, side), mate); assert.ok(!s.grid.sides[side].computer);
  const p = game('secretPicture', 'present'); let t = start(p, 2); assert.equal(t.grid.step, 'tell'); const talks = m.speakerOf(t.grid, t.grid.turn), hears = m.speakerOf(t.grid, m.across(t.grid.turn));
  t = act(p, t, { type: 'gridHelp', n: t.grid.n }, as(hears), now); assert.ok(t.grid.sides[m.sideOf(t.grid, talks)].computer); t = act(p, t, { type: 'gridComputer', n: t.grid.n }, as(hears), now); assert.ok(t.grid.secret.told); t = act(p, t, { type: 'gridMark', cell: t.grid.secret.told.cell }, as(hears), now); assert.equal(t.grid.secret.marks[m.sideOf(t.grid, talks)].length, 1);
});

test('teams take turns to speak, and only the person whose turn it is speaks', () => {
  const c = game('ships', 'present'); let s = place(c, start(c, 4)); assert.deepEqual([s.grid.sides.a.who, s.grid.sides.b.who], [['p1', 'p2'], ['p3', 'p4']]);
  const spoke = []; for (let i = 0; i < 4; i++) { const who = m.speakerOf(s.grid, s.grid.turn), mate = s.grid.sides[s.grid.turn].who.find((x) => x !== who); spoke.push(who); const at2 = m.across(s.grid.turn), cell = ['0:0', '1:1', '2:2', '4:4'].find((x) => !s.grid.ships.shots[at2][x]); assert.throws(() => act(c, s, { type: 'gridSay', cell, said: [text(c, cell)] }, as(mate)), /somebody else’s turn/); s = shoot(c, s, cell); }
  assert.equal(new Set(spoke).size, 4, 'everybody has spoken');
});

test('on your own the computer plays: it says its own sentence, answers truly, and can be beaten', () => {
  const c = game('ships', 'present', { mode: 'individual' }); let won = 0; const games = 60;
  for (let i = 0; i < games; i++) {
    const random = rng(i + 1); let s = start(c, 1, random), n = 0; assert.ok(s.grid.sides.b.computer && s.grid.ships.ready.b); s = act(c, s, { type: 'gridPlace', ships: m.randomFleet(c, random) }, as('p1'), 2000, random);
    while (s.grid.step !== 'won' && n++ < 400) {
      const g = s.grid; if (g.sides[m.moverOf(g)].computer) { s = act(c, s, { type: 'gridComputer', n: g.n }, as('p1'), 2000, random); continue; }
      if (g.step === 'answer') { s = act(c, s, { type: 'gridAnswer', is: m.shotAt(c, g.ships, 'a', g.ships.pending.cell).is }, as('p1'), 2000, random); continue; }
      // An ordinary learner: usually next to a hit that hasn't sunk a ship yet, and otherwise anywhere.
      const w = m.gridWords(c), shots = g.ships.shots.b, free = w.side.flatMap((_, r) => w.top.map((_, k) => m.cellId(r, k))).filter((x) => !shots[x]), down = g.ships.fleet.b.filter((x) => g.ships.sunk.b.includes(x.id)).flatMap((x) => m.shipCells(x, m.fleetOf(c).find((y) => y.id === x.id).long)), near = free.filter((x) => { const [r, k] = m.cellAt(x); return [[0, 1], [1, 0], [0, -1], [-1, 0]].map(([a, b]) => m.cellId(r + a, k + b)).some((y) => shots[y] === 'hit' && !down.includes(y)); }), from = near.length && random() < 0.7 ? near : free, cell = from[Math.floor(random() * from.length)];
      s = act(c, s, { type: 'gridSay', cell, said: [text(c, cell)] }, as('p1'), 2000, random);
    }
    if (s.grid.winner === 'a') won++;
  }
  console.log('# learner won', won, 'of', games); assert.ok(won > games * 0.3 && won < games * 0.85, `the learner won ${won} of ${games}`);
});

test('secret pictures are our own, fit their grid, and the two sides always get different ones', () => {
  assert.ok(m.LINE_PICTURES.length >= 36); for (const level of [1, 2, 3]) assert.ok(m.LINE_PICTURES.filter((p) => p.level === level).length >= 10);
  for (const set of m.GRID_SETS) for (const gridLevel of [1, 2, 3]) { const c = game('secretPicture', set.id, { gridLevel }), w = m.gridWords(c), all = m.picturesFor(c); assert.ok(all.length >= 2, set.id); for (const p of all) assert.ok(p.cells.every((x) => { const [r, k] = m.cellAt(x); return r < w.side.length && k < w.top.length; }), `${set.id}: ${p.name}`); for (let i = 0; i < 5; i++) { const s = start(c, 2, rng(i + 3)); assert.notEqual(s.grid.secret.pictures.a.name, s.grid.secret.pictures.b.name); } }
  const mine = game('secretPicture', 'a-m', { gridMine: [{ id: 'x', name: 'my school', line: '0,0 0,4 4,4 4,0 0,0' }, { id: 'y', name: 'a sail', line: '0,0 3,5 3,0 0,0' }] }); assert.deepEqual(new Set(Object.values(start(mine, 2).grid.secret.pictures).map((p) => p.name)), new Set(['my school', 'a sail'])); assert.equal(m.configForLearner(mine, start(mine, 2), 'p1').settings.gridMine, undefined, 'the teacher’s own pictures stay with the teacher');
});

test('secret picture: the listener marks what they hear; a wrong point is told quietly, and the line only grows when it is right', () => {
  const c = game('secretPicture', 'a-m'); let s = start(c, 2); assert.equal(s.grid.step, 'tell'); const by = s.grid.turn, teller = m.speakerOf(s.grid, by), listener = m.speakerOf(s.grid, m.across(by)), want = m.nextPoint(s.grid.secret, by), wrong = want === '1:1' ? '2:2' : '1:1';
  assert.throws(() => act(c, s, { type: 'gridMark', cell: want }, as(teller)), /Wait/); s = act(c, s, { type: 'gridMark', cell: wrong }, as(listener)); assert.equal(s.grid.secret.wrong, wrong); assert.deepEqual(s.grid.secret.marks[by], []); assert.equal(s.grid.turn, by);
  assert.ok(!JSON.stringify(m.stateForLearner(c, s, listener).grid).includes(`"${want}"`), 'the right point isn’t sent to the one who is listening');
  s = act(c, s, { type: 'gridMark', cell: want }, as(listener)); assert.deepEqual(s.grid.secret.marks[by], [want]); assert.equal(s.grid.turn, m.across(by));
});

test('a device is never sent the other side’s picture, its name or its next point, until the end', () => {
  for (const more of [{}, { gridWhole: true }]) {
    const c = game('secretPicture', 'n-z', more); let s = start(c, 2, rng(21)), n = 0;
    while (s.grid.step !== 'won' && n++ < 200) {
      for (const id of ['p1', 'p2']) { const mine = m.sideOf(s.grid, id), theirs = m.across(mine), v = m.stateForLearner(c, s, id).grid; assert.equal(v.secret.pictures[theirs], null); assert.deepEqual(v.secret.pictures[mine], s.grid.secret.pictures[mine]); assert.deepEqual(v.secret.used, []); assert.ok(!JSON.stringify(v).includes(s.grid.secret.pictures[theirs].name) || s.grid.secret.pictures[mine].name.includes(s.grid.secret.pictures[theirs].name)); }
      const g = s.grid; s = act(c, s, { type: 'gridMark', cell: m.nextPoint(g.secret, g.turn) }, as(m.speakerOf(g, m.across(g.turn))));
    }
    assert.equal(s.grid.step, 'won'); const v = m.stateForLearner(c, s, 'p1').grid.secret.pictures; assert.ok(v.a && v.b, 'both pictures side by side at the end');
  }
});

test('guessing: right early earns more stars, wrong costs a turn, and saying it a little differently still counts', () => {
  const c = game('secretPicture', 'a-m'), base = start(c, 2, rng(9)); let s = base; for (let i = 0; i < 4; i++) { const g = s.grid; s = act(c, s, { type: 'gridMark', cell: m.nextPoint(g.secret, g.turn) }, as(m.speakerOf(g, m.across(g.turn)))); }
  const theirs = s.grid.secret.pictures.b, won = act(c, s, { type: 'gridGuess', said: [`Is it ${theirs.name}?`] }, as('p1')); assert.equal(won.grid.winner, 'a'); assert.equal(won.grid.secret.stars.a, 3);
  const miss = act(c, s, { type: 'gridGuess', said: ['Is it a wheelbarrow?'] }, as('p1')); assert.equal(miss.grid.step, 'tell'); assert.equal(miss.grid.secret.guess.right, false); assert.ok(miss.grid.secret.waits.a); assert.throws(() => act(c, miss, { type: 'gridGuess', said: ['a house'] }, as('p1')), /next point/);
  for (const p of m.LINE_PICTURES) for (const name of p.names) assert.ok(m.isGuess([`is it ${name}`], { names: p.names, name: p.names[0] }), name);
});

test('against the computer it marks exactly what it hears, so a wrong letter shows and can be put right', () => {
  const c = game('secretPicture', 'a-m', { mode: 'individual' }); let s = start(c, 1, rng(4)), n = 0, wrong = 0, heard = 0; const me = as('p1');
  while (s.grid.step !== 'won' && n++ < 200) {
    const g = s.grid, mover = m.moverOf(g); if (g.sides[mover].computer) { s = act(c, s, { type: 'gridComputer', n: g.n }, me, 2000, rng(n)); continue; }
    if (g.turn === 'b') { assert.ok(g.secret.told); heard++; s = act(c, s, { type: 'gridMark', cell: g.secret.told.cell }, me); continue; }
    const want = m.nextPoint(g.secret, 'a'); if (!wrong++) { s = act(c, s, { type: 'gridSay', said: [want === '1:1' ? '3 C' : '2 B'] }, me); assert.ok(s.grid.secret.wrong); assert.equal(s.grid.turn, 'a'); continue; }
    s = act(c, s, { type: 'gridSay', said: [text(c, want)] }, me);
  }
  assert.equal(s.grid.step, 'won'); assert.ok(heard);
});

test('learners draw their own, and a drawing that can’t be said is turned away', () => {
  const c = game('secretPicture', 'a-m', { gridDraw: true }); let s = start(c, 2); assert.equal(s.grid.step, 'place');
  for (const [cells, name, why] of [[['0:0', '0:1'], 'a line', /at least/], [['0:0', '0:1', '0:1', '1:1'], 'a box', /new place/], [['0:0', '0:3', '3:3', '40:0'], 'a box', /on the grid/], [['0:0', '0:3', '3:3', '3:0'], ' ', /what your picture is/]]) assert.throws(() => act(c, s, { type: 'gridDraw', name, cells }, as('p1')), why);
  s = act(c, s, { type: 'gridDraw', name: 'a box', cells: ['0:0', '0:3', '3:3', '3:0', '0:0'] }, as('p1')); assert.equal(m.stateForLearner(c, s, 'p2').grid.secret.pictures.a, null); s = act(c, s, { type: 'gridDraw', name: 'a tent', cells: ['0:0', '3:2', '0:4', '0:0'] }, as('p2')); assert.equal(s.grid.step, 'tell');
});

test('the teacher’s pane: sentences said, right first time, hits, and what to practise again; never a mark', () => {
  const c = game('ships', 'present'); let s = place(c, start(c, 2)); const me = m.speakerOf(s.grid, s.grid.turn), hit = m.shipCells(s.grid.ships.fleet[m.across(s.grid.turn)][0], 2)[0], [r] = m.cellAt(hit);
  s = act(c, s, { type: 'gridSay', cell: hit, said: ['something about the weather today'] }, as(me)); s = act(c, s, { type: 'gridSay', cell: hit, said: [text(c, hit).replace(/^\S+/, r === 0 ? 'He' : 'I')] }, as(me)); s = shoot(c, s, hit);
  const x = m.activityResult(c, s, me), d = Object.fromEntries(x.details.map((y) => [y.label, y.value])); assert.equal(x.correct, null); assert.equal(d['Sentences said'], '1'); assert.equal(d.Hits, '1'); assert.match(d['To practise again'], new RegExp(text(c, hit).slice(0, 6)));
  assert.equal(m.activityResult(c, s, me === 'p1' ? 'p2' : 'p1').details[0].value, '0', 'answering is not a sentence');
});

test('new ones are ready to start, and a grid that isn’t ready says what is missing', () => {
  for (const kind of ['ships', 'secretPicture']) { const c = m.configFromNode(m.newCommunicativeActivity(kind)); assert.deepEqual(m.validateActivity(c), [], kind); assert.equal(m.configForLearner(c, start(c, 1), 'p1').items.length, c.items.length); }
  const c = game('ships', 'present'); assert.match(m.validateActivity({ ...c, items: c.items.slice(0, 4) }).map((x) => x.message).join(' '), /6 headings down the side/); assert.match(m.validateActivity({ ...c, items: c.items.map((i, n) => (n === 1 ? { ...i, title: 'I' } : i)) }).map((x) => x.message).join(' '), /the same/);
});

test('everything has a place on every screen, nothing over anything else, and nothing outside', () => {
  const over = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 1 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 1;
  for (const [w, h] of [[304, 540], [320, 568], [374, 810], [390, 844], [651, 361], [828, 376], [820, 1180], [1024, 700], [1280, 800], [1920, 1080]]) for (const set of ['present', 'place', 'a-m', 'ordinals']) for (const size of [5, 6, 8]) {
    const letters = set === 'a-m' || set === 'ordinals', c = game(letters ? 'secretPicture' : 'ships', set, { gridSquares: size }), g = m.gridWords(c), l = m.gridLayout(w, h, g.side.length, g.top.length, g.side, g.top, letters), what = `${w}×${h} ${set} ${size}`;
    for (const k of ['big', 'small', 'side', 'top', 'plate', 'acts', 'tools', 'turn']) assert.ok(l[k].x >= -1 && l[k].y >= -1 && l[k].x + l[k].w <= w + 1 && l[k].y + l[k].h <= h + 1 && l[k].w > 0 && l[k].h > 0, `${what}: ${k}`);
    const all = ['big', 'small', 'side', 'top', 'plate', 'acts', 'tools', 'turn'], beside = (a, b) => l.how === 'low' && a === 'small' && b === 'acts' && l.small.y + l.small.h < l.acts.y + l.acts.h * 0.55; for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) assert.ok(!over(l[all[i]], l[all[j]]) || beside(all[i], all[j]) /* On a phone on its side the note stands beside the small board. */, `${what}: ${all[i]} over ${all[j]}`);
  }
});

test('on paper: two seas for each learner, and two different halves with an example of their own', () => {
  const ships = m.printShips(game('ships', 'present'), true); assert.equal(ships.match(/<svg/g).length, 2); for (const x of ['My ships', 'Their ships', 'cargo ship', 'play tennis', 'Miss.']) assert.ok(ships.includes(x), x);
  const c = game('secretPicture', 'a-m'), [a, b] = m.paperPictures(c, rng(2)); assert.notEqual(a.name, b.name); const half = m.printSecret(c, a, 'A'); assert.ok(half.includes(a.name) && !half.includes(b.name)); assert.equal(half.match(/<polyline/g).length, 1);
});

test('At the end of Secret picture both pictures stand side by side, the same size, except on an upright phone', () => {
  const side = [...'ABCDEFGHIJKLM'], top = Array.from({ length: 10 }, (_, i) => String(i + 1));
  for (const [w, h] of [[1280, 800], [1000, 700], [844, 390], [667, 375]]) {
    const l = m.gridLayout(w, h, 13, 10, side, top, true, true), was = m.gridLayout(w, h, 13, 10, side, top, true);
    assert.equal(l.small.cell, l.big.cell); assert.equal(l.small.y, l.big.y); assert.ok(was.small.cell < was.big.cell);
    assert.ok(l.side.x >= 0 && l.big.x + l.big.w < l.small.x && (l.small.x + l.small.w <= l.acts.x + 1 || l.small.y + l.small.h <= l.acts.y + 1), `${w}: the pictures don’t meet, or cover the buttons`); assert.ok(l.top.y + l.top.h <= h, `${w}: the numbers fit`);
  }
  assert.ok(m.gridLayout(390, 844, 13, 10, side, top, true, true).small.cell < m.gridLayout(390, 844, 13, 10, side, top, true, true).big.cell);
});

test('Dates and years are read the right way up where they fit, and never run into each other', () => {
  const side = [...'AEIGJBVMNR'], years = ['1066', '1492', '1805', '1918', '1966', '1984', '1999', '2000', '2008', '2012'], at = (w, h, top) => m.gridLayout(w, h, 10, 10, side, top, true);
  const wide = (x) => [...x].length * 0.6;
  for (const [w, h] of [[320, 568], [390, 844], [844, 390], [1280, 800]]) { const l = at(w, h, years); assert.ok(l.topFs >= (w < 360 ? 10 : 11), `${w}: ${l.topFs}`); for (const [i, a] of l.heads.entries()) for (const [k, b] of l.heads.entries()) if (k > i && a.level === b.level) assert.ok(a.x + a.w / 2 + (wide(years[i]) * l.topFs) / 2 < b.x + b.w / 2 - (wide(years[k]) * l.topFs) / 2, `${w}: ${years[i]} and ${years[k]}`); }
});

test('Only the picture turns: every ship and shot stays on its own square of the game', () => {
  const side = ['I', 'you', 'he'], top = ['play tennis', 'go swimming', 'read books'];
  assert.ok(m.turnsOver(side, top)); assert.ok(!m.turnsOver(top, side), 'the long ones are down the side already');
  const sea = { ships: [{ id: 'yacht', long: 3, cell: '0:2', down: true, sunk: false }], shots: { '1:0': 'miss', '2:2': 'hit' }, shut: ['0:1'], air: '1:2' }, v = { rows: 5, cols: 6, foot: false, big: 'theirs', pick: '1:3', turn: 'mine', news: { key: 'a', on: 'mine', is: 'hit', cell: '2:1' }, seas: { mine: sea, theirs: { ships: [], shots: {}, shut: [], air: null } } };
  const t = m.turnView(v); assert.deepEqual([t.rows, t.cols, t.pick, t.news.cell], [6, 5, '3:1', '1:2']); assert.deepEqual(t.seas.mine, { ships: [{ id: 'yacht', long: 3, cell: '2:0', down: false, sunk: false }], shots: { '0:1': 'miss', '2:2': 'hit' }, shut: ['1:0'], air: '2:1' });
  assert.deepEqual(m.turnView(t), v);
});

test('on a phone held upright, the whole frame round the board is on the screen', () => {
  const side = ['play tennis', 'cook dinner', 'read a book', 'go swimming', 'watch a film', 'have lunch'], top = ['I', 'you', 'she', 'we', 'they', 'my brother'];
  for (const [w, h] of [[390, 844], [360, 740], [320, 568], [430, 932], [820, 1180]]) {
    const { big, side: words } = m.gridLayout(w, h, 6, 6, side, top);
    // The brass of the frame stands 0.35 of a square outside the squares (three/sea.ts), and nearer the eye at the foot.
    assert.ok(big.x + big.w + big.cell * 0.4 <= w, `${w}: the frame ends at ${big.x + big.w + big.cell * 0.4}`); assert.ok(words.x >= 0, `${w}: the words start at ${words.x}`);
  }
});
