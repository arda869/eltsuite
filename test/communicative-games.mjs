// Snap (4.19) and counters on a board (4.20): the shared engine, the learner projections, print and import.
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
import { newImportElement } from '../functions/ai/import-types.js';
import { nativeImportedElements } from '../functions/ai/import-elements.js';
import { checkImportElements } from '../functions/ai/import-validation.js';

const bundle = await build({ stdin: { contents: "export * from './src/communicative/engine.ts'; export * from './src/communicative/print.ts'; export * from './src/communicative/results.ts'; export * from './src/communicative/snap.ts'; export * from './src/communicative/counters.ts';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node' });
const m = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const { initialActivity, transition, validateActivity, stateForLearner, configForLearner, configFromNode, printActivity, activityResult } = m;
const people = [{ id: 'a', name: 'Amina' }, { id: 'b', name: 'Ben' }, { id: 'c', name: 'Chen' }];
const teacher = { id: 'teacher', teacher: true }, as = id => ({ id, teacher: false });
let seed = 7151;
const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
const act = (c, s, action, actor) => transition(c, s, action, actor, 2000 + s.seq, random);
const start = (c, who = people) => transition(c, initialActivity(c, who, random), { type: 'start' }, teacher, 1000, random);
const current = s => s.people[s.turn % s.people.length].id;

const GROUPS = [['big', 'large', 'huge'], ['small', 'little', 'tiny'], ['happy', 'glad'], ['fast', 'quick', 'rapid']];
const snap = (settings = {}, groups = GROUPS) => ({ id: 'sn', kind: 'snap', instruction: '', settings: { mode: 'class', ...settings }, items: groups.map(([title, ...options], n) => ({ id: 'g' + n, title, options })) });
// Turn cards until the top two match (or do not), as the player whose turn it is.
const turnUntil = (c, s, match) => { for (let k = 0; k < 40 && (s.snapDeck ?? []).length; k++) { s = act(c, s, { type: 'snapTurn' }, as(current(s))); if (m.snapMatches(s) === match) return s; } throw new Error('no such pile'); };

test('Snap: the teacher groups matching cards; the editor checks the groups', () => {
  assert.deepEqual(validateActivity(snap()), []);
  assert.ok(validateActivity(snap({}, [['big', 'large']])).some(x => /at least two groups/.test(x.message)));
  assert.ok(validateActivity(snap({}, [['big'], ['small'], ['fast'], ['slow'], ['hot'], ['cold']])).some(x => /two or more matching cards/.test(x.message)));
  assert.ok(validateActivity(snap({}, [['big', 'large'], ['small', 'large'], ['a', 'b']])).some(x => /more than one place/.test(x.message)));
  assert.ok(validateActivity(snap({}, [['big', 'large'], ['small']])).some(x => /Use 6 to 80 cards/.test(x.message)));
  assert.ok(validateActivity(snap({ snapPenalty: 'shout' })).some(x => x.field === 'snapPenalty'));
});

test('Snap: every card turns over once; learners never get the deck or the groups', () => {
  const c = snap();
  let s = start(c);
  assert.equal(s.snapDeck.length, 11); assert.equal(Object.keys(s.snapCards).length, 11);
  assert.deepEqual(new Set(Object.values(s.snapCards).map(x => x.text)), new Set(GROUPS.flat()));
  for (const p of people) {
    const view = stateForLearner(c, s, p.id);
    assert.equal(view.snapDeck, undefined); assert.equal(view.snapCards, undefined);
    assert.deepEqual(configForLearner(c, s).items, [], 'no groups before the teacher shows them');
    assert.ok(!JSON.stringify(view).includes('"group"'));
  }
  // Only the player whose turn it is (or the teacher) turns the next card.
  const other = people.find(p => p.id !== current(s)).id;
  assert.throws(() => act(c, s, { type: 'snapTurn' }, as(other)), /Wait for your turn/);
  s = act(c, s, { type: 'snapTurn' }, teacher);
  assert.equal(s.snapPile.length, 1); assert.equal(s.snapTurned, 1); assert.equal(s.snapLeft, 10);
  const view = stateForLearner(c, s, 'a');
  assert.equal(view.snapPile[0].text, s.snapCards[s.snapPile[0].id].text, 'the turned card is shown as text');
  // Turning every card ends the game when the last pile does not match.
  const texts = [];
  while (s.phase === 'running' && s.snapDeck.length) { s = act(c, s, { type: 'snapTurn' }, teacher); texts.push(s.snapPile.at(-1).text); }
  assert.equal(texts.length + 1 + s.snapDeck.length, 11);
  s = act(c, s, { type: 'reveal' }, teacher);
  assert.equal(configForLearner(c, s).items.length, 4, 'the groups show once the teacher reveals them');
});

test('Snap: the first right call wins the pile; a later call on the same pile is too late', () => {
  const c = snap();
  let s = turnUntil(c, start(c), true);
  const pile = s.snapPile.length, at = s.snapTurned;
  s = act(c, s, { type: 'snap', at }, as('b'));
  assert.equal(s.scores.b, pile); assert.deepEqual(s.snapPile, []); assert.equal(s.snapLast.by, 'b'); assert.equal(s.snapLast.ok, true);
  assert.throws(() => act(c, s, { type: 'snap', at }, as('c')), /Too late\. Ben called Snap first\./);
  // A call made on a pile that has moved on is too late and costs nothing.
  if (s.snapDeck.length) {
    s = act(c, s, { type: 'snapTurn' }, as(current(s)));
    if (s.snapDeck.length) { const old = s.snapTurned; s = act(c, s, { type: 'snapTurn' }, as(current(s))); assert.throws(() => act(c, s, { type: 'snap', at: old }, as('a')), /Another card has turned over/); }
  }
  assert.throws(() => act(c, s, { type: 'snap', at: s.snapTurned }, teacher), /Only players can call Snap/);
});

test('Snap: a wrong call costs a card, a wait or nothing, as the teacher chooses', () => {
  for (const [penalty, check] of [
    ['card', (s, before) => assert.equal(s.scores.a ?? 0, Math.max(0, before - 1))],
    ['wait', s => { assert.deepEqual(s.snapOut, ['a']); assert.throws(() => act(snap({ snapPenalty: 'wait' }), s, { type: 'snap', at: s.snapTurned }, as('a')), /sit out|Too late/); }],
    ['none', (s, before) => assert.equal(s.scores.a ?? 0, before)],
  ]) {
    const c = snap({ snapPenalty: penalty });
    let s = start(c);
    s.scores = { a: 3 };
    s = turnUntil(c, s, false);
    if (s.snapPile.length < 2) s = act(c, s, { type: 'snapTurn' }, as(current(s)));
    if (m.snapMatches(s)) continue;
    const before = s.scores.a ?? 0;
    s = act(c, s, { type: 'snap', at: s.snapTurned }, as('a'));
    assert.equal(s.snapLast.ok, false); assert.equal(s.snapLast.penalty, penalty); assert.equal(s.snapWrong.a, 1);
    check(s, before);
  }
  // A learner sitting out plays again once someone wins the pile.
  const c = snap({ snapPenalty: 'wait' });
  let s = start(c); s = act(c, s, { type: 'snapTurn' }, teacher);
  s = act(c, s, { type: 'snap', at: s.snapTurned }, as('a'));
  assert.deepEqual(s.snapOut, ['a']);
  s = turnUntil(c, s, true);
  s = act(c, s, { type: 'snap', at: s.snapTurned }, as('b'));
  assert.deepEqual(s.snapOut, []);
});

test('Snap: results, print and the answer key', () => {
  const c = snap();
  let s = start(c);
  s = turnUntil(c, s, true); s = act(c, s, { type: 'snap', at: s.snapTurned }, as('c'));
  const result = activityResult(c, s, 'c');
  assert.ok(result.details.some(x => x.label === 'Cards won' && Number(x.value) >= 2));
  const all = printActivity(c), pieces = all.filter(x => !x.teacher), rules = all.filter(x => x.teacher).map(x => x.html).join('');
  assert.equal(pieces.length, 1); assert.equal(pieces[0].cutout, true);
  assert.equal((pieces[0].html.match(/class="cut-card [^"]*\bpa-snap-card\b/g) ?? []).length, 11);
  for (const word of GROUPS.flat()) assert.ok(pieces[0].html.includes(`<span>${word}</span>`), word);
  assert.match(rules, /wrong/i, 'the rules go with the teacher’s notes'); assert.doesNotMatch(pieces[0].html, /How to play/);
  assert.equal(m.snapKeyText(c), 'big = large = huge; small = little = tiny; happy = glad; fast = quick = rapid');
  // Every card is in the sheet; the page engine starts a new page when one is full (communicative-print.mjs checks no card is cut).
  assert.equal((printActivity(snap({}, Array.from({ length: 12 }, (_, n) => [`w${n}a`, `w${n}b`])))[0].html.match(/class="cut-card /g) ?? []).length, 24);
});

const SPACES = ['Start', 'Ask about a hobby', 'Say what you did yesterday', 'Describe your street', 'Make a polite request', 'Finish'];
const board = (settings = {}, titles = SPACES) => ({ id: 'ct', kind: 'counters', instruction: '', settings: { mode: 'class', counterCols: 3, ...settings }, items: titles.map((title, n) => ({ id: 's' + n, title: n === 0 || n === titles.length - 1 ? '' : title, ...(n === 0 ? { special: 'start' } : n === titles.length - 1 ? { special: 'finish' } : {}) })) });
const propose = (c, s, to, n = 1) => act(c, s, { type: 'counterPropose', counter: `${current(s)}:${n}`, to }, as(current(s)));

test('Counters: the board checks its spaces, lines and route', () => {
  assert.deepEqual(validateActivity(board()), []);
  assert.ok(validateActivity(board({}, SPACES.slice(0, 3))).some(x => /Use 4 to 36 spaces/.test(x.message)));
  const noFinish = board(); noFinish.items[5].special = undefined; noFinish.items[5].title = 'Say goodbye';
  assert.ok(validateActivity(noFinish).some(x => /Make one space Finish/.test(x.message)));
  assert.deepEqual(validateActivity({ ...noFinish, settings: { ...noFinish.settings, counterWin: 'points', counterPoints: 3 } }), []);
  const empty = board(); empty.items[2].title = '';
  assert.ok(validateActivity(empty).some(x => /Write the language for space 3/.test(x.message)));
  // Own lines: Start joined only to space 2 cannot reach Finish.
  assert.ok(validateActivity(board({ counterLinks: 'own', counterLines: ['s0|s1'] })).some(x => /from Start to Finish/.test(x.message)));
  assert.deepEqual(validateActivity(board({ counterLinks: 'own', counterLines: ['s0|s4', 's4|s5'] })), []);
  assert.deepEqual(m.counterLines(board({ counterLinks: 'own', counterLines: ['s0|s4', 's4|s0', 's9|s1', 's2|s2'] })).length, 1, 'repeated and unknown lines are ignored');
  assert.equal(m.counterLines(board()).length, 7, 'side by side on a 3 × 2 grid');
  assert.equal(m.counterLines(board({ counterLinks: 'diagonal' })).length, 11);
  assert.ok(validateActivity(board({ counterPoints: 99 })).some(x => x.field === 'counterPoints'));
});

test('Counters: a counter moves only after the group accepts the language', () => {
  const c = board();
  let s = start(c);
  assert.deepEqual(new Set(Object.values(s.counters)), new Set(['s0']));
  const mover = current(s), voters = people.filter(p => p.id !== mover).map(p => p.id);
  assert.throws(() => act(c, s, { type: 'counterPropose', counter: `${voters[0]}:1`, to: 's1' }, as(voters[0])), /Wait for your turn/);
  assert.throws(() => propose(c, s, 's4'), /can’t move there/);
  s = propose(c, s, 's1');
  assert.equal(s.counters[`${mover}:1`], 's0', 'it waits for the group');
  const moveId = s.counterMove.id;
  assert.throws(() => act(c, s, { type: 'counterVote', moveId, accept: true }, as(mover)), /Your group decides/);
  assert.throws(() => act(c, s, { type: 'counterVote', moveId: moveId + 1, accept: true }, as(voters[0])), /That move has changed/);
  s = act(c, s, { type: 'counterVote', moveId, accept: true }, as(voters[0]));
  assert.ok(s.counterMove, 'one of two is not most of the group');
  s = act(c, s, { type: 'counterVote', moveId, accept: true }, as(voters[1]));
  assert.equal(s.counters[`${mover}:1`], 's1'); assert.equal(s.counterLast.ok, true); assert.equal(s.scores[mover], 1);
  assert.notEqual(current(s), mover, 'the turn moves on');
  // One no out of two means most of the group can't accept: the counter stays where it is.
  const next = current(s), others = people.filter(p => p.id !== next).map(p => p.id);
  s = propose(c, s, 's3');
  s = act(c, s, { type: 'counterVote', moveId: s.counterMove.id, accept: false }, as(others[0]));
  assert.equal(s.counters[`${next}:1`], 's0'); assert.equal(s.counterLast.ok, false); assert.equal(s.counterMove, null);
});

test('Counters: everyone, or only the teacher, can be the one who accepts', () => {
  let c = board({ counterAccept: 'all' }), s = start(c);
  const mover = current(s), voters = people.filter(p => p.id !== mover).map(p => p.id);
  s = propose(c, s, 's1');
  s = act(c, s, { type: 'counterVote', moveId: s.counterMove.id, accept: false }, as(voters[0]));
  assert.equal(s.counterLast.ok, false, 'one no is enough when everyone must accept');
  c = board({ counterAccept: 'teacher' }); s = start(c);
  s = propose(c, s, 's1');
  s = act(c, s, { type: 'counterVote', moveId: s.counterMove.id, accept: true }, as(people.find(p => p.id !== current(s)).id));
  assert.ok(s.counterMove, 'learners’ answers wait for the teacher');
  const who = s.counterMove.by;
  s = act(c, s, { type: 'counterVote', moveId: s.counterMove.id, accept: true }, teacher);
  assert.equal(s.counters[`${who}:1`], 's1');
  // Take a move back before anyone answers; pass a turn.
  s = propose(c, s, 's3');
  s = act(c, s, { type: 'counterCancel' }, as(s.counterMove.by));
  assert.equal(s.counterMove, null);
  const before = current(s);
  s = act(c, s, { type: 'counterPass' }, as(before));
  assert.notEqual(current(s), before);
});

test('Counters: occupied spaces block, share or send a counter back to Start', () => {
  const two = people.slice(0, 2);
  const play = (settings, steps) => { const c = board({ counterAccept: 'teacher', ...settings }); let s = start(c, two); for (const to of steps) { s = propose(c, s, to); s = act(c, s, { type: 'counterVote', moveId: s.counterMove.id, accept: true }, teacher); } return [c, s]; };
  // a: s0→s1; b: s0→s3 (below Start); a: s1→s4; now b on s3 wants s4.
  let [c, s] = play({ counterOccupied: 'block' }, ['s1', 's3', 's4']);
  assert.ok(!m.counterTargets(c, s, 'b:1').includes('s4'));
  [c, s] = play({ counterOccupied: 'share' }, ['s1', 's3', 's4']);
  assert.ok(m.counterTargets(c, s, 'b:1').includes('s4'));
  [c, s] = play({ counterOccupied: 'bump' }, ['s1', 's3', 's4', 's4']);
  assert.equal(s.counters['b:1'], 's4'); assert.equal(s.counters['a:1'], 's0'); assert.deepEqual(s.counterLast.bumped, ['a:1']);
});

test('Counters: the first to Finish, all counters home or a number of accepted moves wins', () => {
  const two = people.slice(0, 2);
  const yes = (c, s) => act(c, s, { type: 'counterVote', moveId: s.counterMove.id, accept: true }, teacher);
  let c = board({ counterAccept: 'teacher' }), s = start(c, two);
  for (const to of ['s1', 's3', 's2', 's4']) { s = propose(c, s, to); s = yes(c, s); }
  s = propose(c, s, 's5'); s = yes(c, s);
  assert.equal(s.phase, 'ended'); assert.equal(s.counterWinner, 'a');
  c = board({ counterAccept: 'teacher', counterWin: 'points', counterPoints: 2 }); s = start(c, two);
  for (const to of ['s1', 's3', 's2']) { s = propose(c, s, to); s = yes(c, s); }
  assert.equal(s.phase, 'ended'); assert.equal(s.counterWinner, 'a');
  c = board({ counterAccept: 'teacher', counterWin: 'all', counterCount: 2, counterOccupied: 'share' }); s = start(c, two);
  assert.equal(Object.keys(s.counters).length, 4);
  for (const [n, to] of [[1, 's1'], [1, 's1'], [1, 's2'], [1, 's2'], [1, 's5']]) { s = propose(c, s, to, n); s = yes(c, s); }
  assert.equal(s.phase, 'running', 'one counter home is not all of them');
  assert.deepEqual(m.counterTargets(c, s, 'a:1'), [], 'a counter on Finish stays there');
  assert.deepEqual(m.counterRules(c).at(-1), 'The first player to get all their counters to Finish wins.');
});

test('Counters: print the board with its lines and rules, and coins for counters', () => {
  const c = board({ counterOccupied: 'bump', counterCount: 2 });
  const all = printActivity(c), pieces = all.filter(x => !x.teacher), rules = all.filter(x => x.teacher).map(x => x.html).join(''), [sheet] = pieces;
  assert.equal(pieces.length, 1, 'no counters to cut out'); assert.equal(sheet.cutout, false);
  assert.match(rules, /2 coins or small objects as counters/, 'the rules say what to use');
  assert.equal((/class="road" d="([^"]+)"/.exec(sheet.html)?.[1].match(/M/g) ?? []).length, 7);
  assert.equal((sheet.html.match(/class="pa-ct-space/g) ?? []).length, 6);
  for (const rule of m.counterRules(c)) assert.ok(rules.includes(rule.replace(/’/g, '’')) && !sheet.html.includes(rule), rule);
  assert.match(sheet.html, />Start</); assert.match(sheet.html, />Finish</);
});

test('Import makes both games, with their settings and review notes', () => {
  const s = newImportElement('ca-snap');
  s.data.cards = [['big', 'large; huge'], ['small', 'little'], ['fast', 'quick; rapid'], ['happy', '']].map(([title, match]) => ({ title, match, text: '', picture: '', alt: '' }));
  s.data.snapPenalty = 'wait';
  const b = newImportElement('ca-counters');
  b.data.cards = SPACES.map((title, n) => ({ title, text: '', picture: '', alt: '', special: n === 0 ? 'start' : n === 5 ? 'finish' : n === 2 ? 'miss' : '', move: 1 }));
  Object.assign(b.data, { counterCols: 3, counterOccupied: 'share', counterWin: 'finish', counterAccept: 'teacher' });
  assert.deepEqual(checkImportElements([s, b], false).filter(x => /Snap|Counters|communicative/i.test(x)), []);
  const made = Object.values(nativeImportedElements([s, b], 'imp').activities).map(configFromNode);
  assert.equal(made[0].kind, 'snap'); assert.equal(made[0].settings.snapPenalty, 'wait');
  assert.deepEqual(made[0].items.map(m.snapGroup), [['big', 'large', 'huge'], ['small', 'little'], ['fast', 'quick', 'rapid'], ['happy']]);
  assert.deepEqual(validateActivity(made[0]), []);
  assert.equal(made[1].kind, 'counters'); assert.equal(made[1].settings.counterOccupied, 'share'); assert.equal(made[1].settings.counterAccept, 'teacher');
  assert.equal(made[1].items[2].special, undefined, 'board-only squares become ordinary spaces');
  assert.ok(!('move' in made[1].items[2]));
  assert.deepEqual(validateActivity(made[1]), []);
  s.data.cards = s.data.cards.map(card => ({ ...card, match: '' }));
  assert.ok(checkImportElements([s], false).some(x => /Snap: add at least six cards/.test(x)));
  b.data.cards[5].special = '';
  assert.ok(checkImportElements([b], false).some(x => /Counters on a board/.test(x)));
});
