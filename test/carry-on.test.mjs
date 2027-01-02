// A learner leaves a game in turns: the others wait once, and then nobody waits for them until they are back
// (src/communicative/carryOn.ts). Run: node --test test/carry-on.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
const bundle = await build({ stdin: { contents: "export * from './src/communicative/engine.ts'; export * from './src/communicative/carryOn.ts'; export * from './src/communicative/counters.ts'; export { currentPerson, nextRoller } from './src/communicative/state.ts';", resolveDir: process.cwd(), sourcefile: 'entry.ts' }, bundle: true, write: false, format: 'esm', platform: 'neutral' });
const m = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const teacher = { id: 'teacher', teacher: true }, as = id => ({ id, teacher: false }), names = ['Mia', 'Leo', 'Ana', 'Sam'], people = n => names.slice(0, n).map(name => ({ id: name.toLowerCase(), name }));
const rng = (seed = 11) => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
const act = (c, s, a, who, now) => m.transition(c, s, a, who, now, rng(now));
const start = (c, n) => act(c, m.initialActivity(c, people(n), rng()), { type: 'start' }, teacher, 1000);
const conf = (kind, items, settings = {}) => ({ id: 'x', kind, instruction: 'Play.', settings: { mode: 'groups', ...settings }, items });
const turn = s => m.currentPerson(s).id;
const words = ['cat', 'dog', 'sun', 'sea', 'tea', 'pen', 'bag', 'cup', 'hat', 'bus', 'egg', 'key'];
const board = () => conf('board', words.concat(words).map((w, i, all) => ({ id: `b${i}`, title: `${w} ${i}`, ...(i === 0 ? { special: 'start' } : i === all.length - 1 ? { special: 'finish' } : {}) })));
const memory = () => conf('memory', words.slice(0, 6).map((w, i) => ({ id: `m${i}`, title: w, match: `${w} match` })));
const dominoes = (play) => conf('dominoes', words.slice(0, 8).map((w, i) => ({ id: `d${i}`, title: w, match: `${w} match` })), { dominoPlay: play });
const counters = (accept) => conf('counters', words.slice(0, 9).map((w, i) => ({ id: `c${i}`, title: w, ...(i === 0 ? { special: 'start' } : i === 8 ? { special: 'finish' } : {}) })), { counterAccept: accept, counterOccupied: 'share' });
const snap = () => conf('snap', words.slice(0, 4).map((w, i) => ({ id: `s${i}`, title: w, options: [`${w} one`, `${w} two`] })));
const write = () => conf('passWrite', [{ id: 'w1', title: 'One day' }], { passLines: 4 });

test('a turn in a board game, Pelmanism and Snap: one wait, missed turns, and back', () => {
  const go = {
    board: (c, s, id, now) => act(c, s, { type: 'roll', die: 1 }, as(id), now),
    memory: (c, s, id, now) => { const ids = s.deck.filter(x => !s.taken?.[x]), face = x => s.deckMap[x].itemId, b = ids.find(x => face(x) !== face(ids[0])); s = act(c, s, { type: 'flip', cardId: ids[0] }, as(id), now); s = act(c, s, { type: 'flip', cardId: b }, as(id), now); return act(c, s, { type: 'settle' }, as(id), now); },
    snap: (c, s, id, now) => act(c, s, { type: 'snapTurn' }, as(id), now),
  };
  const next = (c, s) => m.waitsOn(c, s)[0];
  for (const c of [board(), memory(), snap()]) for (const n of [2, 3, 4]) {
    let s = start(c, n), now = 2000; assert.deepEqual(m.waitsOn(c, s), ['mia']);
    assert.throws(() => act(c, s, { type: 'carryOn' }, as('leo'), 20_000), /a little longer/); assert.throws(() => act(c, s, { type: 'carryOn' }, as('mia'), 90_000), /moved on/);
    s = act(c, s, { type: 'carryOn' }, as('leo'), now = 60_000); assert.deepEqual(s.gone, ['mia']); assert.equal(next(c, s), 'leo');
    const played = []; for (let k = 0; k < n * 2; k++) { const id = next(c, s); played.push(id); s = go[c.kind](c, s, id, now += 1000); }
    const here = people(n).slice(1).map(p => p.id); assert.deepEqual(played, Array.from({ length: n * 2 }, (_, k) => here[k % here.length]), `${c.kind} for ${n}: nobody waits again`);
    s = act(c, s, { type: 'back' }, as('mia'), now += 1000); assert.deepEqual(s.gone, []);
    const after = []; for (let k = 0; k < n; k++) { const id = next(c, s); after.push(id); s = go[c.kind](c, s, id, now += 1000); } assert.ok(after.includes('mia'), `${c.kind}: she has her turn again`);
  }
});
test('gone in the middle of a turn: the cards go back, and a roll that earned another is over', () => {
  const c = memory(); let s = start(c, 2); s = act(c, s, { type: 'flip', cardId: s.deck[0] }, as('mia'), 2000); s = act(c, s, { type: 'carryOn' }, as('leo'), 60_000); assert.deepEqual(s.faceUp, []); assert.equal(turn(s), 'leo');
  const b = board(); b.items[1].special = 'again'; let r = act(b, start(b, 2), { type: 'roll', die: 1 }, as('mia'), 2000); assert.deepEqual(m.waitsOn(b, r), ['mia']); r = act(b, r, { type: 'carryOn' }, as('leo'), 60_000); assert.deepEqual(m.waitsOn(b, r), ['leo']); r = act(b, r, { type: 'roll', die: 2 }, as('leo'), 61_000); assert.equal(r.positions.leo, 2);
});
test('the wait starts again whenever the one who is waited for does something', () => {
  const c = memory(); let s = start(c, 2); s = act(c, s, { type: 'flip', cardId: s.deck[0] }, as('mia'), 40_000); assert.throws(() => act(c, s, { type: 'carryOn' }, as('leo'), 60_000), /a little longer/);
  const k = snap(); let t = start(k, 3); t = act(k, t, { type: 'snapTurn' }, as('mia'), 40_000); assert.throws(() => act(k, t, { type: 'carryOn' }, as('ana'), 60_000), /a little longer/, 'a new turn is a new wait');
});
test('dominoes: the computer plays their tiles, so the line is finished, in turns and as a team', () => {
  for (const play of ['hands', 'team']) for (const n of [2, 3]) {
    const c = dominoes(play); let s = start(c, n), now = 60_000, waits = 0;
    for (let k = 0; k < 60 && s.phase === 'running'; k++) {
      const id = play === 'team' ? people(n).slice(1).map(p => p.id).find(x => m.fittingTile(c, s, x)) : turn(s), tile = id && id !== 'mia' && m.fittingTile(c, s, id);
      if (tile) s = act(c, s, { type: 'place', ...tile }, as(id), now += 1000);
      else if (id && id !== 'mia') s = act(c, s, { type: 'pass' }, as(id), now += 1000);
      else { waits++; s = act(c, s, { type: 'carryOn' }, as('leo'), now += 50_000); assert.deepEqual(s.gone, ['mia']); }
    }
    assert.equal(s.phase, 'revealed', `${play} for ${n}`); assert.equal(Object.values(s.hands).flat().length, 0); assert.ok(waits <= 1, 'nobody waits twice');
  }
});
test('a learner’s own device says the same about who everyone waits for as the server, whatever is dealt', () => {
  const same = (c, s, what) => { for (const id of ['leo', 'ana']) assert.deepEqual(m.waitsOn(m.configForLearner(c, s, id), m.stateForLearner(c, s, id)), m.waitsOn(c, s), `${what}, on ${id}’s device`); };
  for (const c of [board(), memory(), snap(), counters('most'), write(), dominoes('hands')]) same(c, start(c, 3), c.kind);
  for (let seed = 1; seed <= 40; seed++) {
    const c = dominoes('team'); let s = m.transition(c, m.initialActivity(c, people(3), rng(seed)), { type: 'start' }, teacher, 1000, rng(seed * 7));
    for (let id; s.phase === 'running';) { same(c, s, `tiles as a team, deal ${seed}`); id = ['leo', 'ana'].find(x => m.fittingTile(c, s, x)); if (!id) break; s = act(c, s, { type: 'place', ...m.fittingTile(c, s, id) }, as(id), 2000); }
  }
});
test('a move on the counters board: the ones who have gone aren’t asked, and with nobody left to ask it counts', () => {
  const move = (c, s, id, now) => { const counter = m.countersOf(c, id)[0]; return act(c, s, { type: 'counterPropose', counter, to: m.counterTargets(c, s, counter)[0] }, as(id), now); };
  for (const accept of ['most', 'all']) {
    const c = counters(accept); let s = move(c, start(c, 3), 'mia', 2000); if (accept === 'all') s = act(c, s, { type: 'counterVote', moveId: s.counterMove.id, accept: true }, as('leo'), 3000);
    else assert.deepEqual(m.waitsOn(c, s), ['leo', 'ana']);
    if (accept === 'all') { assert.deepEqual(m.waitsOn(c, s), ['ana']); s = act(c, s, { type: 'carryOn' }, as('leo'), 60_000); assert.equal(s.counterLast.ok, true); assert.equal(turn(s), 'leo'); }
    let two = move(c, start(c, 2), 'mia', 2000); two = act(c, two, { type: 'carryOn' }, as('mia'), 60_000); assert.equal(two.counterMove, null); assert.equal(two.scores.mia, 1); assert.equal(turn(two), 'mia'); two = move(c, two, 'mia', 61_000); assert.equal(two.scores.mia, 2, 'and the next one counts at once');
  }
  const t = counters('teacher'), s = move(t, start(t, 3), 'mia', 2000); assert.deepEqual(m.waitsOn(t, s), [], 'the teacher is never gone'); assert.throws(() => act(t, s, { type: 'carryOn' }, as('leo'), 90_000), /moved on/);
});
test('Pass and write: the stories move on without them, and a learner is told only who hasn’t finished', () => {
  const c = write(); let s = start(c, 3); for (const id of ['leo', 'ana']) s = act(c, s, { type: 'passLine', text: 'It rained.', round: 0 }, as(id), 2000);
  const v = m.stateForLearner(c, s, 'leo'); assert.deepEqual(v.waits, ['mia']); assert.deepEqual(m.waitsOn(c, v), ['mia']); assert.deepEqual(v.passed, ['leo']); assert.equal(v.stories.length, 1);
  s = act(c, s, { type: 'carryOn' }, as('leo'), 60_000); assert.equal(s.round, 1);
  for (let r = 1; r < 4; r++) for (const id of ['leo', 'ana']) s = act(c, s, { type: 'passLine', text: 'Then it stopped.', round: r }, as(id), 61_000 + r); assert.equal(s.round, 4); assert.ok(s.completed.includes('leo'));
});
test('never for teams the teacher runs, for somebody alone, or in a game that isn’t going', () => {
  const c = board(); assert.deepEqual(m.waitsOn({ ...c, settings: { ...c.settings, playTeams: true } }, start(c, 2)), []); assert.deepEqual(m.waitsOn(c, m.initialActivity(c, people(2), rng())), []);
  const one = start(c, 1); assert.throws(() => act(c, one, { type: 'carryOn' }, as('mia'), 90_000), /moved on/);
});
