// Go fish: the deal, asking and answering, giving a card back, winning, people who are away, the computer players,
// and what a learner's device is sent.
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
const bundle = await build({ stdin: { contents: "export * from './src/communicative/engine.ts'; export * from './src/communicative/goFish.ts'; export * from './src/communicative/computerPlayer.ts'; export * from './src/communicative/examples.ts'; export * from './src/communicative/fishPictures.ts'; export * from './src/communicative/fish3d/layout.ts'; export * from './src/communicative/newActivity.ts'; export * from './src/communicative/results.ts'; export * from './src/communicative/print.ts'; export * from './src/lib/spokenLines.ts';", resolveDir: process.cwd() }, bundle: true, write: false, format: 'esm', platform: 'node' });
const m = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const teacher = { id: 'teacher', teacher: true }, as = id => ({ id, teacher: false });
const people = n => Array.from({ length: n }, (_, i) => ({ id: 'p' + (i + 1), name: ['Mia', 'Leo', 'Ana', 'Sam', 'Ben', 'Eva', 'Tom', 'Zoe', 'Max', 'Lily', 'Finn', 'Ivy', 'Hugo'][i] }));
const rng = (seed = 11) => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
const WORDS = [['orange', 'lemon', 'grapes', 'pears'], ['sandwich', 'nuts', 'chocolate', 'crisps'], ['onion', 'carrots', 'mushrooms', 'potatoes'], ['water', 'milk', 'coffee', 'juice'], ['toast', 'butter', 'jam', 'honey'], ['coat', 'scarf', 'jumper', 'gloves'], ['cat', 'dog', 'rabbit', 'parrot'], ['bed', 'lamp', 'pillow', 'wardrobe']];
const game = (sets = 5, settings = {}) => ({ id: 'gf', kind: 'goFish', instruction: '', settings: { mode: 'groups', ...settings },
  items: Array.from({ length: sets }, (_, s) => WORDS[s].map((title, n) => ({ id: `s${s}c${n}`, title, match: `Family ${s + 1}` }))).flat() });
const start = (c, who, random = rng()) => m.transition(c, m.initialActivity(c, who, random), { type: 'start' }, teacher, 1000, random);
const act = (c, s, a, actor, now = 2000, random = rng(5)) => m.transition(c, s, a, actor, now, random);
/** The hands put out as the test needs them. */
const deal = (s, hands) => { const t = structuredClone(s); t.fish.hands = hands; t.fish.turn = 0; t.fish.step = 'ask'; return t; };
const ids = s => Object.values(s.fish.hands).flat();

test('every card of the families in play is dealt, as evenly as it can be, and nobody starts with a whole family', () => {
  for (let n = 2; n <= 6; n++) for (let sets = 4; sets <= 8; sets++) {
    const c = game(sets), s = start(c, people(n)), f = s.fish, sizes = f.seats.map(x => f.hands[x.id].length);
    assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1, `${n} people, ${sets} families`);
    assert.deepEqual(f.seats.map(x => f.sizes[x.id]), sizes);
    const dealt = ids(s); assert.equal(new Set(dealt).size, dealt.length); assert.equal(dealt.length % 4, 0);
    const count = {}; for (const id of dealt) count[id.slice(0, 2)] = (count[id.slice(0, 2)] ?? 0) + 1;
    assert.ok(Object.values(count).every(x => x === 4), 'only whole families are dealt');
    assert.ok(Object.values(f.hands).every(h => !m.wholeSet(c, h)));
    assert.equal(f.seats.length, Math.min(n, sets, 6));
  }
  const sizes = n => Object.values(start(game(5), people(n)).fish.sizes);
  assert.deepEqual(sizes(4), [5, 5, 5, 5]); assert.deepEqual(sizes(5), [4, 4, 4, 4, 4]); assert.deepEqual(sizes(3).sort(), [6, 7, 7]);
});

test('a deal is never a whole family, even when the shuffle is stuck', () => {
  const s = start(game(4), people(4), () => 0.999); assert.ok(Object.values(s.fish.hands).every(h => !m.wholeSet(game(4), h)));
});

test('two called Ali are told apart in a team’s name', () => {
  const who = [...people(11), { id: 'a1', name: 'Ali Demir' }, { id: 'a2', name: 'Ali Kaya' }], names = start(game(5), who).fish.seats.filter((x) => x.who.length === 2).map((x) => x.name);
  for (const n of names) assert.ok(!/\bAli\b(?! [DK]\.)/.test(n), n);
  const two = m.transition(game(5), m.initialActivity(game(5, { mode: 'class' }), who, rng()), { type: 'start' }, teacher, 1000, rng()).fish.seats.map((x) => x.name).join(' | ');
  assert.ok(two.includes('Ali D.') && two.includes('Ali K.') || !/Ali/.test(two.replace(/Team \d/g, '')), two);
});

test('more learners than hands: they share hands as teams', () => {
  const c = game(5), s = start(c, people(13));
  assert.equal(s.fish.seats.length, 5); assert.equal(s.fish.seats.flatMap(x => x.who).length, 13); assert.equal(s.fish.seats[0].name, 'Team 1');
  const team = s.fish.seats[0], need = m.fishNeeds(c, s.fish.hands[team.id])[0];
  assert.ok(act(c, s, { type: 'fishAsk', to: s.fish.seats[1].id, card: need.id }, as(team.who[1])).fish.ask, 'anyone in the team can ask');
  assert.equal(start(game(5), people(6)).fish.seats[4].name, 'Eva');
});

test('ask for a card, get it, give one back, and the turn passes on; it passes on after a No too', () => {
  const c = game(5); let s = deal(start(c, people(5)), { p1: ['s0c0', 's0c1', 's1c0', 's2c0'], p2: ['s0c2', 's1c1', 's3c0', 's4c0'], p3: ['s0c3', 's1c2', 's2c1', 's3c1'], p4: ['s1c3', 's2c2', 's3c2', 's4c1'], p5: ['s2c3', 's3c3', 's4c2', 's4c3'] });
  assert.throws(() => act(c, s, { type: 'fishAsk', to: 'p3', card: 's0c2' }, as('p2')), /Wait for your turn/);
  assert.throws(() => act(c, s, { type: 'fishAsk', to: 'p2', card: 's0c1' }, as('p1')), /already have/);
  assert.throws(() => act(c, s, { type: 'fishAsk', to: 'p2', card: 's4c0' }, as('p1')), /goes with one of yours/);
  assert.throws(() => act(c, s, { type: 'fishAsk', to: 'p1', card: 's0c2' }, as('p1')), /somebody else/);
  s = act(c, s, { type: 'fishAsk', to: 'p2', card: 's0c2' }, as('p1'));
  assert.equal(s.fish.step, 'answer'); assert.equal(m.currentPerson(s).id, 'p2');
  assert.throws(() => act(c, s, { type: 'fishAnswer' }, as('p3')), /Leo answers/);
  s = act(c, s, { type: 'fishAnswer' }, as('p2'));
  assert.equal(s.fish.last.yes, true); assert.equal(s.fish.step, 'please'); assert.ok(!s.fish.hands.p1.includes('s0c2'), 'not before it is asked for politely');
  assert.throws(() => act(c, s, { type: 'fishPlease' }, as('p2')), /Wait for your turn/);
  s = act(c, s, { type: 'fishPlease' }, as('p1')); assert.equal(s.fish.step, 'give'); assert.ok(s.fish.hands.p1.includes('s0c2'));
  assert.throws(() => act(c, s, { type: 'fishGive', card: 's0c2' }, as('p1')), /Keep the card/);
  s = act(c, s, { type: 'fishGive', card: 's2c0' }, as('p1'));
  assert.ok(s.fish.hands.p2.includes('s2c0')); assert.ok(Object.values(s.fish.hands).every(h => h.length === 4));
  assert.equal(m.currentPerson(s).id, 'p2', 'the next person round, though the last answer was Yes');
  s = act(c, act(c, s, { type: 'fishAsk', to: 'p5', card: 's1c2' }, as('p2')), { type: 'fishAnswer' }, as('p5'));
  assert.equal(s.fish.last.yes, false); assert.equal(m.currentPerson(s).id, 'p3'); assert.equal(s.fish.hands.p5.length, 4);
});

test('a whole family wins the round, by asking or by being given it; then the cards are dealt again', () => {
  const c = game(4), yes = (s, who, to, card) => act(c, act(c, act(c, s, { type: 'fishAsk', to, card }, as(who)), { type: 'fishAnswer' }, as(to)), { type: 'fishPlease' }, as(who));
  let s = deal(start(c, people(4)), { p1: ['s0c0', 's0c1', 's0c2', 's1c0'], p2: ['s0c3', 's1c1', 's2c0', 's3c1'], p3: ['s1c2', 's1c3', 's2c2', 's3c3'], p4: ['s2c1', 's2c3', 's3c0', 's3c2'] });
  s = yes(s, 'p1', 'p2', 's0c3');
  assert.equal(s.fish.step, 'won'); assert.equal(s.fish.winner, 'p1'); assert.deepEqual(s.fish.wins, { p1: 1 });
  assert.equal(m.fishSetOf(m.configForLearner(c, s, 'p3').items, s.fish.set).length, 4, 'everyone sees the four cards');
  assert.throws(() => act(c, s, { type: 'fishAsk', to: 'p2', card: 's1c1' }, as('p1')), /Wait/);
  s = act(c, s, { type: 'fishDeal' }, as('p3'));
  assert.equal(s.fish.round, 2); assert.equal(s.fish.step, 'ask'); assert.equal(s.fish.wins.p1, 1); assert.equal(m.fishMover(s.fish).id, 'p2', 'somebody else starts');
  let g = deal(start(c, people(4)), { p1: ['s0c0', 's1c0', 's1c1', 's2c0'], p2: ['s0c1', 's0c2', 's0c3', 's1c2'], p3: ['s1c3', 's2c1', 's3c2', 's2c3'], p4: ['s2c2', 's3c0', 's3c1', 's3c3'] });
  g = act(c, yes(g, 'p1', 'p2', 's1c2'), { type: 'fishGive', card: 's0c0' }, as('p1')); assert.equal(g.fish.winner, 'p2');
});

test('a look at the pictures first, when the teacher wants it', () => {
  const c = game(5, { fishLook: true }); let s = start(c, people(4));
  assert.equal(s.fish.step, 'look'); assert.equal(m.fishMover(s.fish), undefined); assert.equal(m.configForLearner(c, s, 'p1').items.length, 20);
  s = act(c, s, { type: 'fishDeal' }, as('p2')); assert.equal(s.fish.step, 'ask'); assert.equal(m.configForLearner(c, s, 'p1').items.length < 20 || new Set(s.fish.hands.p1.map(x => x.slice(0, 2))).size === 5, true);
});

test('nobody is stuck: after a while anyone can carry on without somebody, the teacher moves one step at once, and somebody can sit out', () => {
  const c = game(5); let s = start(c, people(4)); const need = m.fishNeeds(c, s.fish.hands.p1)[0];
  s = act(c, s, { type: 'fishAsk', to: 'p2', card: need.id }, as('p1'), 10_000);
  assert.throws(() => act(c, s, { type: 'fishHelp', n: s.fish.n }, as('p3'), 20_000), /little longer/);
  const on = act(c, s, { type: 'fishHelp', n: s.fish.n }, as('p3'), 60_000), helped = act(c, on, { type: 'fishComputer', n: on.fish.n }, as('p1'), 61_000), taught = act(c, s, { type: 'fishHelp', n: s.fish.n }, teacher, 10_001);
  assert.equal(helped.fish.last.yes, s.fish.hands.p2.includes(need.id)); assert.equal(taught.fish.last.yes, helped.fish.last.yes, 'the answer is still the true one');
  assert.throws(() => act(c, taught, { type: 'fishHelp', n: s.fish.n }, teacher), /moved on/);
  const out = act(c, s, { type: 'fishOut', id: 'p2', out: true }, teacher);
  assert.deepEqual(out.fish.seats.map(x => x.id), ['p1', 'p3', 'p4']); assert.deepEqual(Object.values(out.fish.sizes).sort(), [6, 7, 7]);
  assert.throws(() => act(c, s, { type: 'fishOut', id: 'p2', out: true }, as('p1')), /teacher/);
  assert.equal(act(c, out, { type: 'fishOut', id: 'p2', out: false }, teacher).fish.seats.length, 4);
});

/** How many of a card’s family somebody holds. */
const many = (f, x, card) => f.hands[x.id].filter(id => id.slice(0, 2) === card.slice(0, 2)).length;
/** Plays on with the people who are here, the computer moving for anyone else, until `done`. Nobody helps. */
const playOn = (c, s, here, done, most = 400) => {
  for (let n = 0; n < most && !done(s); n++) {
    const f = s.fish, x = m.fishMover(f), me = x && x.who.find(id => here.includes(id)), random = rng(n + 7);
    if (f.step === 'won') s = act(c, s, { type: 'fishDeal' }, as(here[0]), 70_000 + n, random);
    else if (x.computer) s = act(c, s, { type: 'fishComputer', n: f.n }, as(here[n % here.length]), 70_000 + n, random);
    else if (f.step === 'answer') s = act(c, s, { type: 'fishAnswer' }, as(me), 70_000 + n);
    else if (f.step === 'please') s = act(c, s, { type: 'fishPlease' }, as(me), 70_000 + n);
    else if (f.step === 'give') s = act(c, s, { type: 'fishGive', card: f.hands[x.id].filter(id => id !== f.last.card).sort((a, b) => many(f, x, a) - many(f, x, b))[0] }, as(me), 70_000 + n);
    else { const others = f.seats.filter(y => y.id !== x.id), need = m.fishNeeds(c, f.hands[x.id]).sort((a, b) => many(f, x, b.id) - many(f, x, a.id)), card = need.find(i => others.some(y => f.hands[y.id].includes(i.id))) ?? need[0]; s = act(c, s, { type: 'fishAsk', to: (others.find(y => f.hands[y.id].includes(card.id)) ?? others[0]).id, card: card.id }, as(me), 70_000 + n); }
  }
  assert.ok(done(s), 'the game goes on'); return s;
};
test('a player has gone: one wait, and then the computer plays for them, for two, three and four', () => {
  for (const many of [2, 3, 4]) {
    const c = game(5); let s = start(c, people(many)); const hand = s.fish.hands.p1, here = people(many).slice(1).map(p => p.id);
    assert.equal(s.fish.seats[s.fish.turn].id, 'p1');
    assert.throws(() => act(c, s, { type: 'fishHelp', n: s.fish.n }, as('p2'), 20_000), /Give Mia a little longer/);
    assert.throws(() => act(c, s, { type: 'fishComputer', n: s.fish.n }, as('p2'), 60_000), /next turn/, 'nobody can play for somebody who is waited for');
    s = act(c, s, { type: 'fishHelp', n: s.fish.n }, as('p2'), 60_000);
    assert.deepEqual(s.fish.seats[0], { id: 'p1', name: 'Mia', who: ['p1'], computer: true, gone: true }); assert.deepEqual(s.fish.hands.p1, hand, 'with the same cards'); assert.equal(s.fish.step, 'ask');
    for (const id of here) { const v = m.stateForLearner(c, s, id); assert.deepEqual(Object.keys(v.fish.hands), [id], 'and nobody sees them'); assert.deepEqual(v.fish.log, []); }
    // Two more rounds: still gone after the next deal, and nobody waits again.
    s = playOn(c, s, here, x => x.fish.round === 3); assert.ok(s.fish.seats.find(x => x.id === 'p1').gone); assert.equal(s.fish.seats.length, many);
    assert.ok(Object.keys(s.fish.wins).every(id => /^p\d$/.test(id)), 'a round won is the learner’s');
    // Back: their own hand, from here.
    const n = s.fish.n; s = act(c, s, { type: 'fishBack' }, as('p1'), 80_000); assert.equal(s.fish.seats.find(x => x.id === 'p1').computer, undefined); assert.equal(s.fish.n, n + 1); assert.deepEqual(s.fish.gone, []);
    assert.equal(act(c, s, { type: 'fishBack' }, as('p1'), 80_001).fish.n, s.fish.n, 'being back twice changes nothing');
    s = playOn(c, s, people(many).map(p => p.id), x => x.fish.round === 4);
  }
});
test('doing anything is being back, somebody new waits for the next deal, and the teacher can take a seat away', () => {
  const c = game(5); let s = start(c, people(3)); s = act(c, s, { type: 'fishHelp', n: s.fish.n }, as('p2'), 60_000);
  const asks = act(c, s, { type: 'fishAsk', to: 'p2', card: m.fishNeeds(c, s.fish.hands.p1)[0].id }, as('p1'), 61_000); assert.equal(asks.fish.step, 'answer'); assert.equal(asks.fish.seats[0].computer, undefined);
  const more = structuredClone(s); more.people.push({ id: 'p9', name: 'Zoe' }); m.joinFish(c, more, 61_000); assert.deepEqual(more.fish.hands, s.fish.hands, 'the cards stay as they are');
  const next = playOn(c, more, ['p2', 'p3', 'p9'], x => x.fish.round === 2); assert.deepEqual(next.fish.seats.map(x => [x.id, !!x.gone]), [['p1', true], ['p2', false], ['p3', false], ['p9', false]]);
  const out = act(c, s, { type: 'fishOut', id: 'p1', out: true }, teacher, 61_000); assert.deepEqual(out.fish.seats.map(x => x.id), ['p2', 'p3']); assert.equal(act(c, out, { type: 'fishOut', id: 'p1', out: false }, teacher, 62_000).fish.seats.some(x => x.computer), false);
  assert.ok(!JSON.stringify([s, next, out]).includes('undefined') && [s, next, out].every(x => !Object.values(x.fish).includes(undefined)), 'nothing that can’t be saved');
});
test('a team goes as one, and is back with the first of them', () => {
  const c = game(5); let s = start(c, people(10)); const [a] = s.fish.seats; assert.equal(a.who.length, 2);
  s = act(c, s, { type: 'fishHelp', n: s.fish.n }, as('p5'), 60_000); assert.ok(s.fish.seats[0].gone); assert.deepEqual(s.fish.gone, a.who);
  s = playOn(c, s, people(10).slice(2).map(p => p.id), x => x.fish.round === 2); assert.ok(s.fish.seats[0].gone);
  s = act(c, s, { type: 'fishBack' }, as(a.who[1]), 80_000); assert.equal(s.fish.seats[0].gone, undefined); assert.equal(s.fish.seats[0].computer, undefined); assert.equal(s.fish.seats[0].name, a.name);
});
test('on your own nothing is different: the computer players are not people who have gone', () => {
  const c = game(5), s = start(c, people(1)); assert.ok(s.fish.seats.slice(1).every(x => x.computer && !x.gone && !x.who.length)); assert.equal(s.fish.gone, undefined);
  assert.throws(() => act(c, s, { type: 'fishHelp', n: s.fish.n }, as('p1'), 90_000), /your turn/);
});

test('a learner’s device gets its own hand and what was said aloud, and nothing else', () => {
  const c = game(5, { sounds: [{ say: 'Yes, here you are.', audioId: 'x', voice: 0 }] }); let s = start(c, people(4), rng(3));
  const giver = s.fish.seats.slice(1).find(x => m.fishNeeds(c, s.fish.hands.p1).some(i => s.fish.hands[x.id].includes(i.id))), wanted = m.fishNeeds(c, s.fish.hands.p1).find(i => s.fish.hands[giver.id].includes(i.id));
  s = act(c, act(c, s, { type: 'fishAsk', to: giver.id, card: wanted.id }, as('p1')), { type: 'fishAnswer' }, as(giver.id));
  s = act(c, s, { type: 'fishPlease' }, as('p1'));
  if (s.fish.step === 'give') s = act(c, s, { type: 'fishGive', card: s.fish.hands.p1.find(id => id !== wanted.id) }, as('p1'));
  for (const p of people(4)) {
    const v = m.stateForLearner(c, s, p.id), items = m.configForLearner(c, s, p.id).items;
    assert.deepEqual(Object.keys(v.fish.hands), [p.id]); assert.deepEqual(v.fish.log, []);
    assert.equal(v.fish.last.back !== undefined, ['p1', giver.id].includes(p.id), 'only the two of them know which card went back');
    const mine = new Set(s.fish.hands[p.id].map(id => id.slice(0, 2)));
    assert.ok(items.every(i => mine.has(i.id.slice(0, 2)) || i.id === wanted.id));
    assert.equal(m.configForLearner(c, s, p.id).settings.sounds, undefined);
  }
  assert.equal(m.configForLearner(c, m.transition(c, s, { type: 'reveal' }, teacher, 3000), 'p1').items.length, 20);
});

test('one learner alone plays three computer players, or as many as the teacher says', () => {
  const one = people(1);
  assert.deepEqual(start(game(5), one).fish.seats.map(x => [x.name, !!x.computer]), [['Mia', false], ...m.computerPlayers(3, one).map(x => [x.name, true])]);
  assert.equal(start(game(5, { computers: 1 }), one).fish.seats.length, 2); assert.equal(start(game(5, { computers: 3 }), one).fish.seats.length, 4);
  assert.equal(m.computerPlayers(2, [{ name: 'Robin Hall' }])[0].name, 'Alex', 'never a name somebody has');
  // The recordings go along only where a computer player speaks.
  const c = game(5, { sounds: [{ say: 'No, sorry.', audioId: 'x', voice: 0 }] }), s = start(c, one);
  assert.equal(m.configForLearner(c, s, 'p1').settings.sounds.length, 1); assert.deepEqual(Object.keys(m.stateForLearner(c, s, 'p1').fish.hands), ['p1']);
  // A partner arrives: people play each other, and the computer players leave.
  s.people.push(people(2)[1]); m.joinFish(c, s, 4000, rng()); assert.deepEqual(s.fish.seats.map(x => x.id), ['p1', 'p2']);
});

test('whole games against the computer: one step at a time, always legal, and either side can win', () => {
  const winners = {};
  for (let g = 0; g < 40; g++) {
    const c = game(5), random = rng(100 + g); let s = start(c, people(1), random), steps = 0;
    while (s.fish.step !== 'won' && steps++ < 600) {
      const f = s.fish, mover = m.fishMover(f);
      if (mover.computer) {
        const before = f.n; s = act(c, s, { type: 'fishComputer', n: f.n }, as('p1'), 2000, random);
        assert.throws(() => act(c, s, { type: 'fishComputer', n: before }, as('p1')), /next turn/, 'never two moves for one turn');
      } else if (f.step === 'ask') { const need = m.fishNeeds(c, f.hands.p1), others = f.seats.slice(1); s = act(c, s, { type: 'fishAsk', to: others[Math.floor(random() * others.length)].id, card: need[Math.floor(random() * need.length)].id }, as('p1')); }
      else if (f.step === 'answer') s = act(c, s, { type: 'fishAnswer' }, as('p1'));
      else if (f.step === 'please') s = act(c, s, { type: 'fishPlease' }, as('p1'));
      else s = act(c, s, { type: 'fishGive', card: f.hands.p1.find(id => id !== f.last.card) }, as('p1'));
      const h = Object.values(s.fish.hands); assert.equal(h.flat().length, 20); if (['ask', 'answer', 'please'].includes(s.fish.step)) assert.ok(h.every(x => x.length === 5));
    }
    assert.equal(s.fish.step, 'won', 'the game ends'); winners[s.fish.winner] = (winners[s.fish.winner] ?? 0) + 1;
  }
  assert.ok(winners.p1 > 0, 'somebody choosing by chance still wins now and then'); assert.ok(40 - winners.p1 > winners.p1);
});

test('the computer knows only its own hand and what it heard', () => {
  const c = game(5), s = start(c, people(1)), f = s.fish, hidden = structuredClone(f);
  f.log = hidden.log = [{ n: 1, from: 'p1', to: 'computer-2', card: 's0c0', yes: false }, { n: 2, from: 'p1', to: 'computer-2', card: 's1c1', yes: true, back: 's2c2' }];
  // Other people's cards change nothing about what it thinks.
  hidden.hands = { ...f.hands, p1: [], 'computer-2': ['s0c0'] };
  for (const card of ['s0c0', 's1c1', 's2c2', 's3c3']) assert.deepEqual(m.fishBelief(hidden, 'computer-1', card), m.fishBelief(f, 'computer-1', card));
  const no = m.fishBelief(f, 'computer-1', 's0c0'); assert.equal(no.p1, 0); assert.ok(no['computer-2'] < 1);
  assert.equal(m.fishBelief(f, 'computer-1', 's2c2').p1, 1, 'it didn’t see which card went back'); assert.equal(m.fishBelief(f, 'p1', 's2c2')['computer-2'], 2);
});

test('a, an and any, and every sentence the computer could say', () => {
  const ask = (title, howMany, settings = {}) => m.fishQuestion({ settings }, { title, howMany });
  assert.deepEqual(['apple', 'lemon', 'chocolate', 'strawberries', 'scissors', 'an egg', 'some milk'].map(x => ask(x)), ['an apple', 'a lemon', 'any chocolate', 'any strawberries', 'any scissors', 'an egg', 'any milk'].map(x => `Do you have ${x}?`));
  assert.equal(ask('coffee', 'one'), 'Do you have a coffee?', 'the teacher’s choice comes first'); assert.equal(ask('lemon', '', { fishForm: 'got' }), 'Have you got a lemon?');
  assert.equal(m.fishPlease({ title: 'grapes' }), 'Can I have them, please?'); assert.equal(m.fishPlease({ title: 'milk' }), 'Can I have it, please?');
  assert.deepEqual([m.fishNames({ title: 'apple' }), m.fishNames({ title: 'sugar' }), m.fishNames({ title: 'nuts' })], ['It’s an apple.', 'It’s some sugar.', 'They’re nuts.']);
  const c = game(4), said = m.fishSpoken(c); assert.equal(said.length, 16 + 2 + 2 + 2); assert.ok(said.includes('No, sorry.')); assert.ok(said.every(x => !/undefined|\{/.test(x)));
  const lines = m.unrecorded([{ say: 'No, sorry.', audioId: 'a', voice: 0 }], said, 2); assert.equal(lines.length, said.length * 2 - 1);
});

test('what a teacher is told when the families are not ready', () => {
  const says = (c, words) => assert.ok(m.validateActivity(c).some(x => words.test(x.message)), JSON.stringify(m.validateActivity(c)));
  assert.deepEqual(m.validateActivity(game(4)), []); assert.deepEqual(m.validateActivity(game(8)), []);
  says(game(3), /at least four families/); { const c = game(4); c.items.pop(); says(c, /“Family 4” has 3 cards/); } { const c = game(4); c.items[1].title = ''; says(c, /every card in “Family 1”/); }
  { const c = game(4); c.items[1].title = 'an orange'; says(c, /is in the set twice/); } { const c = game(4); c.items[4].match = ''; says(c, /Give every family a name/); }
  assert.deepEqual(m.validateActivity({ ...m.configFromNode(m.newCommunicativeActivity('goFish')), id: 'x' }), [], 'a new one can be played straight away');
  assert.ok(m.FISH_EXAMPLES.length >= 5); for (const e of m.FISH_EXAMPLES) { assert.deepEqual(m.validateActivity({ ...game(4), items: e.cards.map((x, n) => ({ id: 'e' + n, ...x })) }), [], e.name); for (const x of e.cards) assert.ok(m.fishDrawing(x.title), `a drawing for ${x.title}`); }
});

test('the teacher sees rounds won, and groups of about four are made when there are none', () => {
  const c = game(4), s = start(c, people(3)); s.fish.wins = { p2: 2 };
  assert.deepEqual(m.activityResult(c, s, 'p2').details, [{ label: 'Rounds won', value: '2' }]); assert.equal(m.activityResult(c, s, 'p2').correct, null);
  assert.equal(m.groupSizeOf('goFish'), 4); assert.equal(m.groupSizeOf('snap'), 2);
  assert.deepEqual(m.randomGroups(people(10), 4, rng()).map(g => g.length).sort(), [3, 3, 4].sort()); assert.deepEqual(m.randomGroups(people(5), 4, rng()).map(g => g.length), [5]);
  assert.deepEqual(m.ruleOf('goFish').allowed, ['own', 'groups', 'class']);
});

test('on every screen the cards, the people, the words and the buttons have places of their own', () => {
  const meet = (a, b) => a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1;
  for (const [w, h] of [[1440, 900], [1024, 640], [820, 1180], [720, 540], [390, 844], [360, 640], [844, 390], [667, 375]]) for (let n = 3; n <= 8; n++) for (const chosen of [-1, 0, n - 1]) {
    const l = m.tableLayout(w, h, n), where = `${w}×${h}, ${n} cards, ${chosen}`, box = p => ({ x: p.x - p.w / 2, y: p.y - p.w * 0.7, w: p.w, h: p.w * 1.4 }), at = m.handPlaces(l, n, chosen).map(box), lie = m.handPlaces(l, n, -1).map(box);
    for (const p of at) assert.ok(p.x >= -1 && p.x + p.w <= w + 1 && p.y + p.h <= h + 1 && p.y >= 0, `on the screen: ${where}`);
    for (const b of [l.seats, l.ask, l.turn, l.acts]) assert.ok(b.x >= -1 && b.y >= -1 && b.x + b.w <= w + 1 && b.y + b.h <= h + 1, `a box on the screen: ${where}`);
    lie.forEach((p, i) => lie.slice(i + 1).forEach(q => assert.ok(!meet(p, q), `no card covers another: ${where}`)));
    assert.ok(lie.every(p => p.w >= 44), `large enough to tap: ${where} ${lie[0].w}`); assert.ok(!at.some(p => meet(p, l.acts) || meet(p, l.ask)), `the cards, the question and the buttons: ${where}`); assert.ok(!meet(l.ask, l.seats) && !meet(l.ask, l.acts) && !meet(l.seats, l.acts), where);
  }
});
