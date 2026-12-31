// The way a communicative activity is done comes from the task's Interaction (Teach live), worked out in one
// place for the editor, the teacher's and learner's views and the server.
// Run with: node --test test/communicative-way.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';

const bundle = await build({ stdin: { contents: "export * from './src/communicative/engine.ts'; export * from './src/communicative/summary.ts'; export * from './test/communicative-fixtures.ts'; export { HALVES_KINDS, OWN_VERSIONS, hasHalves, togetherIn } from './src/lib/interaction.ts'; export { VERSIONED_KINDS } from './src/communicative/model.ts'; export { ADD_CARDS } from './src/editor/addCatalogue.ts';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'silent' });
const m = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const { ACTIVITY_KINDS, KIND_INTERACTION, wayOf, layoutOf, settingsForWay, savedSettings, configFromNode, communicativeFixture, initialActivity, transition, validateActivity, randomPairs, WAY_NAME, WAY_NAME_LEARNER } = m;
const teacher = { id: 't', teacher: true };

test('every kind has one rule, and its start is a way it allows', () => {
  for (const kind of ACTIVITY_KINDS) {
    const rule = KIND_INTERACTION[kind];
    assert.ok(rule, `${kind} has no rule`);
    assert.ok(rule.allowed.length && rule.allowed.includes(rule.start), kind);
    if (rule.allowed.length === 1) assert.ok(rule.fixed, `${kind}: one way needs its sentence`);
    for (const way of ['own', 'groups', 'class']) if (!rule.allowed.includes(way) && rule.allowed.length > 1) assert.ok(rule.why?.[way], `${kind}: say why ${way} is not offered`);
  }
  assert.deepEqual(Object.keys(KIND_INTERACTION).sort(), [...ACTIVITY_KINDS].sort());
});

test('the way is the task’s Interaction when the kind allows it, else what an older activity saved, else the start', () => {
  assert.equal(wayOf('hangman', 'own'), 'own');
  assert.equal(wayOf('hangman', 'groups', 'class'), 'groups');
  assert.equal(wayOf('hangman', undefined, 'individual'), 'own');
  assert.equal(wayOf('hangman', undefined, undefined), 'class');
  // A way the kind can't be done falls back: first to the older saved one, then to the start.
  assert.equal(wayOf('board', 'own', 'class'), 'class');
  assert.equal(wayOf('board', 'own', 'individual'), 'groups');
  assert.equal(wayOf('board', 'nonsense'), 'groups');
  assert.equal(wayOf('bingo', 'class', 'groups'), 'own');
});

test('rooms follow the way: a board in groups, bingo in one room with a card each, hangman all three ways', () => {
  assert.equal(layoutOf('board', 'groups'), 'groups'); assert.equal(layoutOf('board', 'class'), 'class');
  assert.equal(layoutOf('bingo', 'own'), 'class');
  for (const kind of ['languageMaze', 'logicGrid', 'formFill']) assert.equal(layoutOf(kind, 'own'), 'class', kind);
  assert.deepEqual(['own', 'groups', 'class'].map(way => layoutOf('hangman', way)), ['solo', 'groups', 'class']);
  // Bingo: one room, and every learner in it has a card of their own.
  const bingo = configFromNode(communicativeFixture('bingo'), 'own');
  assert.equal(bingo.settings.mode, 'class'); assert.equal(bingo.settings.way, 'own');
  const people = ['a', 'b', 'c'].map(id => ({ id, name: id }));
  const state = transition(bingo, initialActivity(bingo, people), { type: 'start' }, teacher, 1);
  assert.deepEqual(Object.keys(state.cards).sort(), ['a', 'b', 'c']);
  assert.notDeepEqual(state.cards.a, state.cards.b);
});

test('an activity saved before this keeps its own mode until the task has an Interaction', () => {
  const old = communicativeFixture('hangman'); old.attrs.settings.mode = 'individual';
  assert.equal(configFromNode(old).settings.mode, 'individual');
  assert.equal(configFromNode(old).settings.way, 'own');
  assert.equal(configFromNode(old, 'class').settings.mode, 'class');
  const none = communicativeFixture('board'); delete none.attrs.settings.mode;
  assert.equal(configFromNode(none).settings.mode, 'groups');
});

test('every kind starts in every way it allows, at the size of room that way makes', () => {
  for (const kind of ACTIVITY_KINDS) for (const way of KIND_INTERACTION[kind].allowed) {
    const c = configFromNode(communicativeFixture(kind), way);
    assert.deepEqual(validateActivity(c), [], `${kind} ${way}`);
    const n = c.settings.mode === 'individual' ? 1 : c.settings.mode === 'groups' ? 2 : 5;
    const people = Array.from({ length: n }, (_, i) => ({ id: 'u' + i, learnerId: 'l' + i, name: 'P' + i }));
    assert.equal(transition(c, initialActivity(c, people), { type: 'start' }, teacher, 1).phase, 'running', `${kind} ${way}`);
  }
});

test('settings that depend on the way follow it, and are never saved as the activity’s own', () => {
  assert.equal(settingsForWay('dominoes', { dominoPlay: 'hands' }, 'own').dominoPlay, 'solo');
  assert.equal(settingsForWay('dominoes', {}, 'own').dominoPlay, 'chain');
  assert.equal(settingsForWay('dominoes', { dominoPlay: 'hands' }, 'groups').dominoPlay, 'hands');
  assert.equal(settingsForWay('board', { teamScoring: true }, 'groups').teamScoring, false);
  assert.equal(settingsForWay('board', { teamScoring: true }, 'class').teamScoring, true);
  assert.deepEqual(['own', 'groups', 'class'].map(way => settingsForWay('speaking', { timerFor: 'class' }, way).timerFor), ['individual', 'group', 'class']);
  const worked = settingsForWay('board', { teamScoring: true, boardStyle: 'ring' }, 'groups');
  assert.deepEqual(savedSettings({ ...worked, mover: 'coin' }, { teamScoring: true, boardStyle: 'ring' }), { teamScoring: true, boardStyle: 'ring', mover: 'coin' });
});

test('the teacher changes the turn order while a game runs, and the learner playing keeps the turn', () => {
  const c = configFromNode(communicativeFixture('board'), 'class');
  const people = ['a', 'b', 'c'].map(id => ({ id, name: id }));
  let s = transition(c, initialActivity(c, people), { type: 'start' }, teacher, 1);
  s = transition(c, s, { type: 'roll', die: 1 }, { id: 'a', teacher: false }, 2);
  s = transition(c, s, { type: 'nextTurn' }, { id: 'a', teacher: false }, 3);
  assert.equal(s.people[s.turn].id, 'b');
  assert.throws(() => transition(c, s, { type: 'turnOrder', ids: ['c', 'b', 'a'] }, { id: 'a', teacher: false }, 4), /teacher/);
  assert.throws(() => transition(c, s, { type: 'turnOrder', ids: ['c', 'b'] }, teacher, 4), /changed/);
  s = transition(c, s, { type: 'turnOrder', ids: ['c', 'b', 'a'] }, teacher, 4);
  assert.deepEqual(s.people.map(p => p.id), ['c', 'b', 'a']);
  assert.equal(s.people[s.turn].id, 'b');
  assert.throws(() => transition(configFromNode(communicativeFixture('survey')), initialActivity(configFromNode(communicativeFixture('survey')), people), { type: 'turnOrder', ids: ['a', 'b', 'c'] }, teacher, 1), /Nobody takes turns/);
});

test('random pairs use everyone once, and an odd learner makes a three', () => {
  for (const n of [2, 3, 4, 5, 9]) {
    const pairs = randomPairs(Array.from({ length: n }, (_, i) => i));
    assert.deepEqual(pairs.flat().sort((a, b) => a - b), Array.from({ length: n }, (_, i) => i));
    assert.ok(pairs.every(p => p.length === 2 || p.length === 3), `${n}: ${JSON.stringify(pairs)}`);
  }
  assert.deepEqual(randomPairs([7]), [[7]]);
});

test('an instruction that asks for pairs or groups is read, and other words are left alone', () => {
  assert.equal(m.togetherIn('Work in pairs. Ask and answer.'), 'pairs');
  assert.equal(m.togetherIn('In small groups, plan a trip.'), 'groups');
  assert.equal(m.togetherIn('Work in new pairs, then in groups.'), 'pairs', 'the first one asked for');
  assert.equal(m.togetherIn('Match the pairs of words. Put them into groups.'), '');
  assert.equal(m.togetherIn(''), '');
});

test('the words: one set for teachers, one for learners, and the Add window has each kind’s start among its ways', async () => {
  assert.deepEqual(WAY_NAME, { own: 'On their own', groups: 'Pairs or groups', class: 'Whole class' });
  assert.deepEqual(WAY_NAME_LEARNER, { own: 'On your own', groups: 'With your group', class: 'With the whole class' });
  assert.deepEqual(m.summaryChips(configFromNode(communicativeFixture('cue'), 'groups')).slice(1), ['Pairs or groups']);
  const cards = { 'find-someone-who': 'findSomeone', 'role-cards': 'cue', 'class-survey': 'survey', 'opinion-line': 'opinion', 'order-and-rank': 'strips', 'spot-the-difference': 'spot', 'guess-my-answers': 'guessChart', 'fill-in-a-form': 'formFill', 'find-your-partner': 'findPartner', 'pass-and-write': 'passWrite', 'board-game': 'board', bingo: 'bingo', dominoes: 'dominoes', pelmanism: 'memory', taboo: 'taboo', 'language-maze': 'languageMaze', 'logic-grid': 'logicGrid', 'sealed-bids': 'sealedBids' };
  for (const [id, kind] of Object.entries(cards)) { const c = m.ADD_CARDS.find(c => c.id === id); assert.equal(c.who, '', id); assert.ok(c.ways.includes(KIND_INTERACTION[kind].start), id); }
  // The old names of the mode are gone from the activity code.
  for (const file of ['ActivityEditor.tsx', 'BoardPanel.tsx', 'PairActivitySettings.tsx', 'TeamGameSettings.tsx', 'summary.ts', 'GameBox.tsx', 'TeamGameStage.tsx', 'LiveActivity.tsx']) {
    const text = await readFile(`src/communicative/${file}`, 'utf8');
    for (const old of ['Play with<', '"Who plays"', 'Individual learners', 'Start the activity\'}</button></GameBox></div> :']) assert.ok(!text.includes(old), `${file} still says ${old}`);
  }
});

test('activities made as two halves: the task switcher and the engine name the same kinds', () => {
  assert.deepEqual([...m.HALVES_KINDS].sort(), [...m.VERSIONED_KINDS].sort());
  for (const kind of m.HALVES_KINDS) {
    assert.ok(m.OWN_VERSIONS[kind], `${kind} says why partners get different versions`);
    // An activity saved before the switcher has its halves with nothing rewritten.
    assert.equal(m.hasHalves({ type: 'doc', content: [communicativeFixture(kind)] }), true, kind);
  }
  for (const kind of ['cue', 'board', 'speaking']) assert.equal(m.hasHalves({ type: 'doc', content: [communicativeFixture(kind)] }), false, kind);
  assert.equal(m.hasHalves(null), false);
});

test('late learners: one pair takes a third, then a new pair opens and fills; a pair never grows past three', () => {
  const sizes = [2, 2], arrive = () => { const at = m.lateRoom(sizes, 2); if (at === null) sizes.push(1); else sizes[at]++; };
  const seen = []; for (let n = 0; n < 6; n++) { arrive(); seen.push([...sizes]); }
  assert.deepEqual(seen, [[3, 2], [3, 2, 1], [3, 2, 2], [3, 2, 2, 1], [3, 2, 2, 2], [3, 2, 2, 2, 1]]);
  assert.equal(m.lateRoom([1], 2), 0);
  assert.equal(m.lateRoom([4, 3], 4), 1); assert.equal(m.lateRoom([5, 4], 4), null);
});
