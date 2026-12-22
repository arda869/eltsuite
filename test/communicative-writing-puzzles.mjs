// Pass and write (4.15) and four-sided tiles (4.17): the shared engine, the learner projections, print and import.
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
import { newImportElement } from '../functions/ai/import-types.js';
import { nativeImportedElements } from '../functions/ai/import-elements.js';
import { checkImportElements } from '../functions/ai/import-validation.js';

const bundle = await build({ stdin: { contents: "export * from './src/communicative/engine.ts'; export * from './src/communicative/print.ts'; export * from './src/communicative/results.ts'; export * from './src/communicative/tiles.ts'; export * from './src/communicative/passWrite.ts';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node' });
const m = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const { initialActivity, transition, validateActivity, stateForLearner, configForLearner, configFromNode, printActivity, activityResult } = m;
const people = [{ id: 'a', name: 'Amina' }, { id: 'b', name: 'Ben' }, { id: 'c', name: 'Chen' }];
const teacher = { id: 'teacher', teacher: true }, as = id => ({ id, teacher: false });
let seed = 4021;
const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
const act = (c, s, action, actor) => transition(c, s, action, actor, 2000 + s.seq, random);
const start = (c, who = people) => transition(c, initialActivity(c, who, random), { type: 'start' }, teacher, 1000, random);

const story = (settings = {}, starters = ['The door was open when we arrived.']) => ({ id: 'pw', kind: 'passWrite', instruction: '', settings: { mode: 'class', passLines: 3, ...settings }, items: starters.map((title, n) => ({ id: 's' + n, title })) });
const writeRound = (c, s, round) => people.reduce((state, p) => act(c, state, { type: 'passLine', text: `${p.name} wrote line ${round + 1}.`, round }, as(p.id)), s);

test('Pass and write: each writer sees only the last line, never earlier lines or who wrote them', () => {
  const c = story();
  assert.deepEqual(validateActivity(c), []);
  let s = start(c);
  // Before anyone writes, each learner sees the opening line and nothing else.
  for (const p of people) {
    const view = stateForLearner(c, s, p.id);
    assert.equal(view.stories.length, 1);
    assert.equal(view.stories[0].starter, 'The door was open when we arrived.');
    assert.deepEqual(view.stories[0].lines, []);
    assert.deepEqual(configForLearner(c, s, p.id).items, [], 'starters stay with the server until the end');
  }
  s = writeRound(c, s, 0);
  assert.equal(s.round, 1, 'the stories move on when everyone has passed');
  s = writeRound(c, s, 1);
  // Stories pass a → b → c → a. In round 3 Ben holds Chen's story: Chen wrote line 1, Amina line 2.
  const ben = stateForLearner(c, s, 'b');
  assert.equal(ben.stories.length, 1); assert.equal(ben.stories[0].id, 'story-3');
  assert.deepEqual(ben.stories[0].lines, [{ by: '', text: 'Amina wrote line 2.' }]);
  assert.equal(ben.stories[0].starter, '', 'the opening line is hidden once there is a later line');
  assert.equal(ben.stories[0].hidden, 2, 'Ben knows how many lines are folded away, not what they say');
  const payload = JSON.stringify({ state: ben, config: configForLearner(c, s, 'b') });
  for (const hidden of ['The door was open', 'Chen wrote line 1.', 'Amina wrote line 1.', 'Chen wrote line 2.', 'Ben wrote line 1.', 'Ben wrote line 2.']) assert.ok(!payload.includes(hidden), `Ben’s device never receives “${hidden}”`);
  assert.deepEqual(ben.passed, []);
  // After passing, a learner sees their own line as the last one, marked as theirs.
  s = act(c, s, { type: 'passLine', text: 'Ben wrote line 3.', round: 2 }, as('b'));
  assert.deepEqual(stateForLearner(c, s, 'b').stories[0].lines, [{ by: 'b', text: 'Ben wrote line 3.' }]);
  assert.deepEqual(stateForLearner(c, s, 'a').passed, [], 'who has passed is not shared');
});

test('Pass and write: every line is saved with its writer, round by round', () => {
  const c = story({}, ['Start A.', 'Start B.']);
  let s = start(c);
  for (let round = 0; round < 3; round++) s = writeRound(c, s, round);
  assert.equal(s.round, 3); assert.deepEqual(s.completed, ['a', 'b', 'c']);
  assert.deepEqual(s.stories.map(x => x.starter), ['Start A.', 'Start B.', 'Start A.']);
  assert.deepEqual(s.stories[0].lines, [{ by: 'a', text: 'Amina wrote line 1.' }, { by: 'b', text: 'Ben wrote line 2.' }, { by: 'c', text: 'Chen wrote line 3.' }]);
  assert.deepEqual(s.stories[1].lines.map(l => l.by), ['b', 'c', 'a']);
  for (const p of people) {
    const result = activityResult(c, s, p.id);
    assert.equal(result.done, 3); assert.equal(result.status, 'finished'); assert.equal(result.correct, null, 'no line is marked right or wrong');
    assert.equal(result.details.length, 3);
  }
  assert.throws(() => act(c, s, { type: 'passLine', text: 'One more.', round: 3 }, as('a')), /finished/);
  assert.deepEqual(stateForLearner(c, s, 'a').stories, [], 'nothing is sent between the last line and the reveal');
});

test('Pass and write: the full stories are revealed at the end, with their writers', () => {
  const c = story();
  let s = start(c);
  for (let round = 0; round < 3; round++) s = writeRound(c, s, round);
  s = act(c, s, { type: 'reveal' }, teacher);
  const view = stateForLearner(c, s, 'c');
  assert.equal(view.stories.length, 3);
  assert.ok(view.stories.every(x => x.lines.length === 3 && x.starter === 'The door was open when we arrived.'));
  assert.deepEqual(view.stories[2].lines.map(l => l.by), ['c', 'a', 'b']);
  assert.equal(configForLearner(c, s, 'c').items.length, 1);
});

test('Pass and write: guards for stale rounds, double passing, blank lines, late learners and moving on', () => {
  const c = story();
  let s = start(c);
  assert.throws(() => act(c, s, { type: 'passLine', text: '   ', round: 0 }, as('a')), /Write your line/);
  assert.throws(() => act(c, s, { type: 'passLine', text: 'x'.repeat(241), round: 0 }, as('a')), /240/);
  s = act(c, s, { type: 'passLine', text: 'First.', round: 0 }, as('a'));
  assert.throws(() => act(c, s, { type: 'passLine', text: 'Again.', round: 0 }, as('a')), /passed this story/);
  assert.throws(() => act(c, s, { type: 'passLine', text: 'Late.', round: 1 }, as('b')), /moved on/);
  assert.throws(() => act(c, s, { type: 'passOn' }, as('b')), /teacher/);
  assert.throws(() => act(c, s, { type: 'passLine', text: 'Teacher line.', round: 0 }, teacher), /Open your story/);
  s = act(c, s, { type: 'passOn' }, teacher);
  assert.equal(s.round, 1); assert.deepEqual(s.passed, []);
  assert.deepEqual(s.stories.map(x => x.lines.length), [1, 0, 0], 'a learner who did not write leaves no line');
  const late = { ...s, people: [...s.people, { id: 'd', name: 'Dara' }] };
  assert.throws(() => act(c, late, { type: 'passLine', text: 'Hello.', round: 1 }, as('d')), /before you joined/);
  assert.deepEqual(stateForLearner(c, late, 'd').stories, []);
  assert.ok(validateActivity(story({ passLines: 13 })).some(i => i.field === 'passLines'));
  assert.deepEqual(validateActivity(story({}, [''])), [], 'a blank opening line lets the first learner start the story');
});

test('Pass and write prints a folded-paper sheet for each opening line', () => {
  const learners = (c, sheet = true) => printActivity(c, { sheet }).filter(p => !p.teacher), pieces = learners(story({ passLines: 6 }, ['Start A.', 'Start B.']));
  assert.equal(pieces.length, 2);
  assert.ok(pieces.every(p => !p.cutout && p.label === 'Pass and write'));
  assert.match(pieces[0].html, /Start A\./);
  assert.equal((pieces[0].html.match(/class="pa-pass-band"/g) ?? []).length, 6);
  assert.equal((pieces[0].html.match(/class="pa-foldline"/g) ?? []).length, 6, 'a fold under the opening line and between every band');
  assert.equal((pieces[0].html.match(/<i><\/i>/g) ?? []).length, 18, 'three ruled lines a band on a worksheet');
  const short = learners(story({ passLines: 6 }, ['Start A.']), false);
  assert.equal((short[0].html.match(/<i><\/i>/g) ?? []).length, 6, 'one line each in the lesson, with nothing to fold'); assert.doesNotMatch(short[0].html, /pa-foldline/);
  assert.equal(learners(story({ passLines: 3 }, [''])).length, 1, 'no opening line: one blank sheet');
});

const tiles = (rows = 2, cols = 3, pairs = ['go=went', 'eat=ate', 'see=saw', 'take=took', 'buy=bought', 'run=ran', 'sing=sang']) => ({ id: 'tl', kind: 'tiles', instruction: '', settings: { mode: 'groups', tileRows: rows, tileCols: cols }, items: pairs.map((x, n) => ({ id: 'p' + n, title: x.split('=')[0], match: x.split('=')[1] })) });

test('Four-sided tiles: tiles move and rotate, and every touching edge is checked', () => {
  const c = tiles();
  assert.deepEqual(validateActivity(c), []);
  let s = start(c, people.slice(0, 2));
  assert.equal(s.tilePlaces.length, 6);
  const [first, second] = s.tilePlaces;
  s = act(c, s, { type: 'moveTile', tileId: first, to: 1 }, as('a'));
  assert.deepEqual(s.tilePlaces.slice(0, 2), [second, first], 'moving a tile onto another swaps them');
  for (let n = 1; n <= 4; n++) { s = act(c, s, { type: 'turnTile', tileId: first }, as('b')); assert.equal(s.tileTurns[first], n % 4); }
  assert.throws(() => act(c, s, { type: 'moveTile', tileId: 'nope', to: 0 }, as('a')), /Choose a tile/);
  assert.throws(() => act(c, s, { type: 'moveTile', tileId: first, to: 6 }, as('a')), /Choose a tile/);
  assert.throws(() => act(c, s, { type: 'turnTile', tileId: 'nope' }, as('a')), /Choose a tile/);
  s = act(c, s, { type: 'check' }, as('a'));
  assert.deepEqual(Object.keys(s.tileChecks).sort(), ['h0-0', 'h0-1', 'h1-0', 'h1-1', 'v0-0', 'v0-1', 'v0-2'], 'all seven touching edges of a 2 × 3 grid');
  // Lay the tiles out solved: every edge matches.
  const solved = structuredClone(s);
  for (const [id, t] of Object.entries(s.tileMap)) { solved.tilePlaces[t.at] = id; solved.tileTurns[id] = (4 - t.offset) % 4; }
  let done = act(c, solved, { type: 'check' }, as('b'));
  assert.ok(Object.values(done.tileChecks).every(Boolean)); assert.equal(done.correct, true); assert.deepEqual(done.completed, ['a', 'b']);
  assert.equal(activityResult(c, done, 'a').correct, true);
  // Turn the middle top tile: the three edges it touches no longer match; the others still do.
  const middle = done.tilePlaces[1];
  done = act(c, act(c, done, { type: 'turnTile', tileId: middle }, as('a')), { type: 'check' }, as('a'));
  assert.equal(done.correct, false);
  assert.deepEqual(Object.entries(done.tileChecks).filter(([, ok]) => !ok).map(([k]) => k).sort(), ['h0-0', 'h0-1', 'v0-1']);
  assert.match(String(activityResult(c, done, 'a').details[0].value), /4 of 7/);
});

test('Four-sided tiles: a learner gets tile faces only, never the pairs or the solved places', () => {
  const c = tiles(3, 3, Array.from({ length: 12 }, (_, n) => `w${n}=m${n}`));
  const s = start(c, people.slice(0, 2));
  const config = configForLearner(c, s, 'a'), state = stateForLearner(c, s, 'a');
  assert.equal(config.items.length, 9);
  assert.ok(config.items.every(i => i.tileEdges.length === 4 && !('match' in i) && i.title === ''));
  assert.deepEqual(config.items.map(i => i.id), [...config.items.map(i => i.id)].sort(), 'tiles are listed by name, not by solved place');
  assert.equal(state.tileMap, undefined);
  assert.equal(config.items.flatMap(i => i.tileEdges).filter(Boolean).length, 24, 'each of the 12 pairs is on two edges');
  assert.equal(config.items.flatMap(i => i.tileEdges).filter(w => !w).length, 12, 'the 12 outside edges are blank');
  // The learner's own faces give the same checks as the teacher's full set.
  const moved = act(c, s, { type: 'turnTile', tileId: s.tilePlaces[4] }, as('a'));
  assert.deepEqual(m.checkTileEdges(configForLearner(c, moved, 'a'), moved), m.checkTileEdges(c, moved));
});

test('Four-sided tiles: an equivalent layout is accepted, the size is validated, and the answer shows every tile in place', () => {
  // Two pairs with the same words: either way round still makes pairs.
  const c = tiles(2, 2, ['cat=dog', 'cat=dog', 'cat=dog', 'cat=dog']);
  let s = start(c, people.slice(0, 1));
  s = act(c, s, { type: 'reveal' }, teacher);
  assert.equal(s.correct, true); assert.ok(Object.values(s.tileChecks).every(Boolean));
  assert.ok(validateActivity(tiles(3, 3)).some(i => /needs 12 pairs\. You have 7/.test(i.message)));
  assert.ok(validateActivity(tiles(2, 2, ['go=', 'eat=ate', 'see=saw', 'take=took'])).some(i => i.field === 'items.0.match'));
});

test('Four-sided tiles print as equal cut-out squares, mixed up, with every word', () => {
  const c = tiles();
  const pieces = printActivity(c).filter(p => !p.teacher);
  assert.equal(pieces.length, 1); assert.equal(pieces[0].cutout, true);
  const html = pieces[0].html;
  assert.equal((html.match(/class="cut-card pa-tile"/g) ?? []).length, 6);
  for (const word of ['go', 'went', 'eat', 'ate', 'see', 'saw', 'take', 'took', 'buy', 'bought', 'run', 'ran', 'sing', 'sang']) assert.ok(html.includes(`>${word}</span>`), word);
  assert.match(html, /--pa-across:3;--pa-down:2/);
  assert.match(printActivity(tiles(4, 4, Array.from({ length: 24 }, (_, n) => `a${n}=b${n}`)))[0].html, /--pa-across:4;--pa-down:4/);
  assert.equal(m.tilesKeyText(c).split('; ')[0], 'go – went');
});

test('Import makes both activities, with their settings and a review note for an incomplete set of tiles', () => {
  const pass = newImportElement('ca-passWrite');
  pass.data.cards = [{ title: 'The bus was late again.', text: '', picture: '', alt: '' }]; pass.data.passLines = 5;
  const tile = newImportElement('ca-tiles');
  tile.data.tileRows = 2; tile.data.tileCols = 2;
  tile.data.cards = ['go=went', 'eat=ate', 'see=saw', 'take=took'].map(x => ({ title: x.split('=')[0], match: x.split('=')[1], text: '', picture: '', alt: '' }));
  assert.deepEqual(checkImportElements([pass, tile], false).filter(x => /tiles|communicative/i.test(x)), []);
  const made = Object.values(nativeImportedElements([pass, tile], 'imp').activities).map(configFromNode);
  assert.equal(made[0].kind, 'passWrite'); assert.equal(made[0].settings.passLines, 5); assert.deepEqual(validateActivity(made[0]), []);
  assert.equal(made[1].kind, 'tiles'); assert.deepEqual([made[1].settings.tileRows, made[1].settings.tileCols], [2, 2]); assert.deepEqual(validateActivity(made[1]), []);
  tile.data.cards = [...tile.data.cards, { title: 'buy', match: 'bought', text: '', picture: '', alt: '' }];
  assert.ok(checkImportElements([tile], false).some(x => /needs 4 complete pairs/.test(x)));
  tile.data.cards = tile.data.cards.slice(0, 4); tile.data.cards[3].match = '';
  assert.ok(checkImportElements([tile], false).some(x => /needs 4 complete pairs/.test(x)));
});
