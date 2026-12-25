import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';
import { newImportElement } from '../functions/ai/import-types.js';
import { nativeImportedElements } from '../functions/ai/import-elements.js';
import { checkImportElements } from '../functions/ai/import-validation.js';

Error.stackTraceLimit = 0;
const bundle = await build({ stdin: { contents: "export * from './src/communicative/engine.ts'; export * from './src/communicative/print.ts'; export * from './src/communicative/results.ts'; export { activityAnswerKey } from './src/communicative/answerKey.ts'; export { splitKey, mergeKey } from './src/lib/questions.ts'; export { parseSuiteScript } from './src/lib/suiteScript.ts'; export { toSuiteScript } from './test/old-suitescript.ts'; export { freshIds } from './src/lib/clip.ts';", resolveDir: process.cwd() }, bundle: true, write: false, format: 'esm', platform: 'node', plugins: [{ name: 'copy-id-fixture', setup(b) { b.onResolve({ filter: /^\.\/tasks$/ }, a => a.importer.endsWith('/clip.ts') ? { path: 'copy-id', namespace: 'fixture' } : null); b.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({ contents: 'let n=0; export const newId=()=>`fresh-${++n}`;', loader: 'js' })); } }] });
const { initialActivity, transition, validateActivity, stateForLearner, configForLearner, configFromNode, boardStyleOf, boardSpots, ringSector, printActivity, activityResult, activityAnswerKey, splitKey, mergeKey, toSuiteScript, parseSuiteScript, freshIds } = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const people = [{ id: 'a', name: 'Amina', learnerId: 'learner-a' }, { id: 'b', name: 'Ben', learnerId: 'learner-b' }];
const teacher = { id: 'teacher', teacher: true }, learner = { id: 'a', teacher: false };
const config = (kind, count, settings = {}) => ({ id: 'test-' + kind, kind, instruction: '', settings: { mode: 'class', ...settings }, items: Array.from({ length: count }, (_, n) => ({ id: 'i' + n, title: 'Item ' + n, match: 'Match ' + n })) });
const start = c => transition(c, initialActivity(c, people), { type: 'start' }, teacher, 1000);
const act = (c, s, a, actor = learner) => transition(c, s, a, actor, 1100 + s.seq);

test('maze accepts only a continuous keyed path, saves progress, allows backtracking and keeps keys private', () => {
  const c = config('languageMaze', 6, { mazeCols: 3, mazePath: ['i0', 'i1', 'i2', 'i5'] });
  assert.deepEqual(validateActivity(c), []);
  assert.ok(validateActivity({ ...c, settings: { ...c.settings, mazePath: ['i0', 'i5'] } }).some(e => e.field === 'mazePath'));
  let s = start(c);
  s = act(c, s, { type: 'mazeStep', itemId: 'i0' });
  s = act(c, s, { type: 'mazeStep', itemId: 'i3' });
  assert.deepEqual(s.paths.a, ['i0']); assert.equal(s.responseChecks.a.fields.i3, false);
  for (const itemId of ['i1', 'i2', 'i5']) s = act(c, s, { type: 'mazeStep', itemId });
  assert.ok(s.completed.includes('a')); assert.equal(activityResult(c, s, 'a').correct, true);
  assert.equal(configForLearner(c, s, 'a').settings.mazePath, undefined);
  assert.deepEqual(stateForLearner(c, s, 'b').paths, {});
  assert.deepEqual(stateForLearner(c, s, 'b').responseChecks, {});
  s = act(c, s, { type: 'mazeStep', itemId: 'i1' });
  assert.deepEqual(s.paths.a, ['i0', 'i1']); assert.ok(!s.completed.includes('a'));
  assert.throws(() => act(c, s, { type: 'mazeStep', itemId: 'missing' }), /cell/);
});

test('logic marks cycle, clue strikes persist, checking uses private solutions and open grids stay ungraded', () => {
  const c = config('logicGrid', 2, { logicRows: ['Mia', 'Leo'], logicColumns: ['Cinema', 'Beach'], logicSolution: [0, 1] });
  let s = start(c);
  for (const expected of ['x', 'yes', undefined]) { s = act(c, s, { type: 'logicMark', row: 0, col: 0 }); assert.equal(s.logicMarks.a['0:0'], expected); }
  s = act(c, s, { type: 'clue', itemId: 'i0' }); assert.deepEqual(s.usedClues.a, ['i0']);
  s = act(c, s, { type: 'checkResponse' }); assert.equal(s.responseChecks.a.correct, false);
  for (let row = 0; row < 2; row++) for (let col = 0; col < 2; col++) { s = act(c, s, { type: 'logicMark', row, col }); if (row === col) s = act(c, s, { type: 'logicMark', row, col }); }
  s = act(c, s, { type: 'checkResponse' }); assert.equal(s.responseChecks.a.correct, true); assert.ok(s.completed.includes('a'));
  assert.equal(configForLearner(c, s, 'a').settings.logicSolution, undefined);
  assert.deepEqual(stateForLearner(c, s, 'b').logicMarks, {}); assert.deepEqual(stateForLearner(c, s, 'b').usedClues, {});
  assert.throws(() => act(c, s, { type: 'logicMark', row: 10, col: 0 }), /cell/);
  const open = { ...c, settings: { ...c.settings, logicSolution: [] } };
  s = act(open, s, { type: 'checkResponse' }); assert.equal(activityResult(open, s, 'a').correct, null); assert.deepEqual(s.responseChecks.a.fields, {});
});

test('all six form fields save atomically, validate input, check optional keys and project only the learner’s answers', () => {
  const c = config('formFill', 6, { formColumns: 2, formTitle: 'Application' });
  c.items = c.items.map((item, n) => ({ ...item, fieldKind: ['short', 'long', 'tick', 'choice', 'rating', 'date'][n], options: ['Mon', 'Tue'], ...(n === 0 ? { accepted: ['Amina'] } : n === 2 ? { accepted: ['Mon; Tue'] } : {}) }));
  assert.deepEqual(validateActivity(c), []); let s = start(c);
  assert.throws(() => act(c, s, { type: 'answer', itemId: 'i3', value: 'forged' }), /available/);
  assert.throws(() => act(c, s, { type: 'answer', itemId: 'i4', value: '10' }), /1 to 5/);
  assert.throws(() => act(c, s, { type: 'answer', itemId: 'i5', value: '2026-02-30' }), /valid date/);
  assert.throws(() => act(c, s, { type: 'submitForm', values: { i0: 'Amina' } }), /required/);
  const values = { i0: ' amina ', i1: 'I enjoy helping people.', i2: '["Tue","Mon"]', i3: 'Tue', i4: '4', i5: '2026-12-08' };
  s = act(c, s, { type: 'submitForm', values });
  assert.deepEqual(s.answers.a, values); assert.equal(s.responseChecks.a.correct, true); assert.deepEqual(s.responseChecks.a.fields, { i0: true, i2: true }); assert.ok(s.completed.includes('a'));
  assert.equal(s.actorRevisions.a, 1, 'a form submission is one actor revision');
  assert.ok(configForLearner(c, s, 'a').items.every(item => item.accepted === undefined)); assert.deepEqual(stateForLearner(c, s, 'b').answers, {});
  s = act(c, s, { type: 'answer', itemId: 'i0', value: 'Another name' }); assert.ok(!s.completed.includes('a')); assert.equal(s.responseChecks.a, undefined);
  const open = { ...c, items: c.items.map(({ accepted, ...item }) => item) };
  s = act(open, s, { type: 'submitForm', values }); assert.equal(activityResult(open, s, 'a').correct, null); assert.equal(s.responseChecks.a.correct, null);
});

test('two-group memory enforces one card from each group without exposing hidden pair identities', () => {
  const c = config('memory', 3, { memoryLayout: 'two' }); let s = start(c);
  const entries = Object.entries(s.deckMap), first = entries.find(([, f]) => f.itemId === 'i0' && f.side === 'a')[0], same = entries.find(([, f]) => f.itemId === 'i1' && f.side === 'a')[0], pair = entries.find(([, f]) => f.itemId === 'i0' && f.side === 'b')[0];
  assert.deepEqual(stateForLearner(c, s, 'a').deckMap, {}); assert.equal(Object.keys(stateForLearner(c, s, 'a').deckSides).length, 6);
  s = act(c, s, { type: 'flip', cardId: first }); assert.throws(() => act(c, s, { type: 'flip', cardId: same }), /other group/);
  s = act(c, s, { type: 'flip', cardId: pair }); assert.equal(s.won.i0, 'a');
  assert.equal(stateForLearner({ ...c, settings: { ...c.settings, memoryLayout: 'single' } }, s, 'a').deckSides, undefined);
});

test('spot marks are picture-relative, every point can be toggled, and private points stay private', () => {
  const c = config('spot', 2, { versions: [{ name: 'A', picture: { src: 'https://example.test/a.png', alt: 'A' } }, { name: 'B', picture: { src: 'https://example.test/b.png', alt: 'B' } }], differences: [{ id: 'd', x: 30, y: 40, radius: 5, label: 'Door' }] });
  let s = start(c); s = act(c, s, { type: 'found', x: 70, y: 80 }); assert.equal(Object.keys(s.foundPoints.a).length, 1); assert.deepEqual(s.found.a ?? [], []);
  s = act(c, s, { type: 'found', x: 70, y: 80 }); assert.deepEqual(s.foundPoints.a, {});
  s = act(c, s, { type: 'found', x: 30, y: 40 }); assert.deepEqual(s.found.a, ['d']); assert.deepEqual(stateForLearner(c, s, 'b').foundPoints, {});
  s = act(c, s, { type: 'found', x: 30, y: 40 }); assert.deepEqual(s.found.a, []);
});

test('new kinds import, seal and round-trip through SuiteScript with private answer keys intact', () => {
  for (const kind of ['languageMaze', 'logicGrid', 'formFill']) {
    const e = newImportElement('ca-' + kind); e.data.cards.forEach((card, n) => { card.title = 'Field ' + n; });
    if (kind === 'languageMaze') { e.data.mazeCols = 2; e.data.mazePath = [0, 1, 3]; }
    if (kind === 'logicGrid') { e.data.logicRows = ['Mia', 'Leo']; e.data.logicColumns = ['Cinema', 'Beach']; e.data.logicSolution = [0, 1]; }
    assert.doesNotThrow(() => checkImportElements([e], false));
    const imported = nativeImportedElements([e], kind), node = Object.values(imported.activities)[0]; assert.ok(node); assert.equal(imported.content[0].attrs.sealed, true);
    assert.deepEqual(validateActivity(configFromNode(node)), []);
    const doc = { type: 'doc', content: [node] }, separated = splitKey(doc); assert.deepEqual(mergeKey(separated.content, { [node.attrs.id]: { kind: 'activity', node } }), doc);
    const labels = { ['communicativeActivity:' + kind]: kind }, source = toSuiteScript(doc.content, labels), parsed = parseSuiteScript(source, labels);
    assert.deepEqual(parsed.errors, []); assert.deepEqual(parsed.content, doc.content);
    assert.ok(printActivity(configFromNode(node))[0].html.includes(kind === 'languageMaze' ? 'pa-rooms' : kind === 'logicGrid' ? 'pa-logic' : 'pa-form'));
  }
});

test('print revisions remove redundant answer spaces and preserve ring/bubble compatibility', () => {
  const ranking = printActivity(config('ranking', 4)); assert.equal(ranking.length, 1); assert.equal(ranking[0].cutout, false, 'the ideas are listed, not cut out'); assert.equal((ranking[0].html.match(/pa-rank-box/g) ?? []).length, 4); assert.ok(!ranking[0].html.includes('pa-ranking-list'));
  const survey = config('survey', 1); survey.items[0].options = ['Walk', 'Bus']; const surveyHtml = printActivity(survey)[0].html; assert.ok(!surveyHtml.includes('Tally')); assert.equal((surveyHtml.match(/<i>[1-5]<\/i>/g) ?? []).length, 10, 'a numbered circle for each person and answer');
  assert.ok(!printActivity(config('guessChart', 4))[0].html.includes('pa-chart-rays'));
  assert.ok(!printActivity(config('findSomeone', 6))[0].html.includes('pa-answer-line'));
  const c = config('board', 30, { boardStyle: 'ring' }); assert.equal(boardStyleOf('ring'), 'ring'); assert.equal(boardStyleOf('circles'), 'ring'); assert.equal(boardSpots(30, 'ring').length, 30);
  const html = printActivity(c)[0].html; assert.equal((html.match(/class="pa-sq[ "]/g) ?? []).length, 30, 'every square of the ring prints'); assert.ok(ringSector(3, 30));
  assert.ok(printActivity(c, { mono: true })[0].html.includes('pa-mono')); assert.ok(boardSpots(30, 'ring').every(s => !s.round));
});


test('copying a maze remaps its private path and endpoints without changing the source', () => {
  const c = config('languageMaze', 6, { mazeCols: 3, mazePath: ['i0', 'i1', 'i2', 'i5'], mazeStart: 'i0', mazeFinish: 'i5' });
  const node = { type: 'communicativeActivity', attrs: { id: c.id, kind: c.kind, settings: c.settings }, content: c.items.map(item => ({ type: 'pickCard', attrs: { activityItemId: item.id, title: item.title }, content: [{ type: 'paragraph' }] })) };
  const before = structuredClone(node), copy = freshIds(node), copied = configFromNode(copy);
  assert.deepEqual(node, before); assert.notEqual(copied.id, c.id);
  assert.deepEqual(copied.settings.mazePath, [0, 1, 2, 5].map(n => copied.items[n].id));
  assert.equal(copied.settings.mazeStart, copied.items[0].id); assert.equal(copied.settings.mazeFinish, copied.items[5].id);
  assert.deepEqual(validateActivity(copied), []);
});

test('a board saved with a shape no longer offered opens as the nearest shape, with every square, word and a game in progress kept', () => {
  const now = { spiral: 'snake', path: 'snake', track: 'ring', circles: 'ring', border: 'ring', snake: 'snake', ring: 'ring', ladders: 'ladders', '': 'snake' };
  for (const [old, shape] of Object.entries(now)) assert.equal(boardStyleOf(old || undefined), shape);
  const four = [{ id: 'a', name: 'Amina', learnerId: 'la' }, { id: 'b', name: 'Ben', learnerId: 'lb' }, { id: 'c', name: 'Chen', learnerId: 'lc' }, { id: 'd', name: 'Dana', learnerId: 'ld' }];
  for (const [old, shape] of [['spiral', 'snake'], ['track', 'ring'], ['circles', 'ring'], ['border', 'ring']]) {
    // 24 squares suit every old shape (circles took 8 to 24) and the shape each opens as.
    const board = style => { const c = config('board', 24, { boardStyle: style, boardCentre: 'Have you ever…?' }); c.items[0].special = 'start'; c.items[23].special = 'finish'; c.items[7].special = 'back'; c.items[7].move = 2; c.items[13].special = 'again'; c.items[18].special = 'miss'; return c; };
    const saved = board(old), same = board(shape);
    assert.deepEqual(validateActivity(saved), [], `${old} is still a valid board`);
    // A game in progress: the same rolls give the same places and the same turn, on the old name and the new.
    const who = s => (s.people[s.turn % s.people.length] ?? s.people[0]).id;
    const play = c => { let s = transition(c, initialActivity(c, four), { type: 'start' }, teacher, 1000); for (let n = 0; n < 9; n++) s = transition(c, s, { type: 'roll', die: (n * 5) % 6 + 1 }, teacher, 2000 + n); return s; };
    const a = play(saved), b = play(same);
    assert.ok(Object.values(a.positions).some(p => p > 0), 'the game moved');
    assert.deepEqual(a.positions, b.positions); assert.equal(a.turn, b.turn); assert.deepEqual(a.skip, b.skip);
    // Opening it changes nothing in the game: the state is read as it is, and the learner gets every square and word.
    const seen = configForLearner(saved, a, 'a'), view = stateForLearner(saved, a, 'a');
    assert.deepEqual(view.positions, a.positions); assert.equal(view.turn, a.turn);
    assert.deepEqual(seen.items.map(i => i.title), saved.items.map(i => i.title)); assert.equal(seen.settings.boardCentre, 'Have you ever…?'); assert.equal(seen.settings.boardStyle, old);
    // The next roll moves by the die alone: only snakes and ladders has jumps, and no old shape opens as it.
    const next = transition(saved, a, { type: 'roll', die: 3 }, teacher, 3000), mover = who(next), before = a.positions[mover] ?? 0, landed = Math.min(23, before + 3);
    assert.equal(next.positions[mover], saved.items[landed].special === 'back' ? landed - 2 : landed, `${old}: a roll moves by the die alone`);
    assert.equal(printActivity(saved)[0].html.length > 0, true);
  }
  // Snakes and ladders keeps its jumps, mid-game too.
  assert.equal(boardStyleOf('ladders'), 'ladders');
  // The circular ring takes the 8 squares the ring of bubbles took.
  assert.deepEqual(validateActivity({ ...config('board', 8, { boardStyle: 'circles' }) }).filter(e => e.field === 'items' && /squares/.test(e.message)), []);
  assert.ok(validateActivity(config('board', 7, { boardStyle: 'ring' })).some(e => /8 to 24/.test(e.message)));
  // A new ring takes up to 24 squares; one saved with up to 36 still opens and plays.
  assert.deepEqual(validateActivity(config('board', 36, { boardStyle: 'ring' })).filter(e => e.field === 'items'), []);
  assert.ok(validateActivity(config('board', 37, { boardStyle: 'track' })).some(e => e.field === 'items'));
});

test('a logic grid is right with every match marked and no crosses; a wrong or missing match is not', () => {
  const c = config('logicGrid', 2, { logicRows: ['Mia', 'Leo', 'Ana'], logicColumns: ['Cinema', 'Beach', 'Park'], logicSolution: [0, 1, 2] });
  const yes = (s, row, col) => act(c, act(c, s, { type: 'logicMark', row, col }), { type: 'logicMark', row, col });
  const check = s => act(c, s, { type: 'checkResponse' }).responseChecks.a;
  let s = yes(yes(start(c), 0, 0), 1, 1);
  assert.equal(check(s).correct, false); assert.match(check(s).message, /Right so far/);
  assert.equal(check(yes(s, 2, 0)).correct, false, 'a match in the wrong square');
  assert.equal(check(yes(s, 2, 0)).fields['2:0'], false);
  s = yes(s, 2, 2);
  assert.equal(check(s).correct, true);
  assert.equal(check(act(c, s, { type: 'logicMark', row: 0, col: 1 })).correct, true, 'a cross on a wrong square is only a note');
  assert.equal(check(yes(s, 0, 1)).correct, false, 'an extra match');
});

test('a form answer is compared as a typed gap is', () => {
  const c = config('formFill', 1); c.items[0].accepted = ['I’m at Mia’s house.'];
  const correct = value => act(c, start(c), { type: 'submitForm', values: { i0: value } }).responseChecks.a.correct;
  for (const value of ['I\'m at Mia\'s house', 'i‘m  at mia‘s house!', 'I’m at Mia’s house.']) assert.equal(correct(value), true, value);
  assert.equal(correct('I’m at Leo’s house.'), false);
});

test('the printed answer key has the answers of every activity with a right answer', () => {
  const key = c => activityAnswerKey(c).map(a => `${a.label}: ${a.text}`);
  assert.deepEqual(key(config('languageMaze', 6, { mazeCols: 3, mazePath: ['i0', 'i1', 'i2', 'i5'] })), ['The way out: Item 0 → Item 1 → Item 2 → Item 5']);
  assert.deepEqual(key(config('logicGrid', 1, { logicRows: ['Mia', 'Leo'], logicColumns: ['Cinema', 'Beach'], logicSolution: [1, 0] })), ['Matches: Mia – Beach; Leo – Cinema']);
  const bids = config('sealedBids', 2); bids.items[0].verdict = 'correct'; Object.assign(bids.items[1], { verdict: 'incorrect', correction: 'She goes.' });
  assert.deepEqual(key(bids), ['Sentence 1: Correct', 'Sentence 2: Incorrect: She goes.']);
  assert.deepEqual(key(config('spot', 0, { differences: [{ id: 'd', x: 10, y: 10, radius: 5, label: 'The hat' }, { id: 'e', x: 90, y: 90, radius: 5, label: '' }] })), ['Differences: 1 The hat; 2 bottom right']);
  assert.deepEqual(key(config('findPartner', 2)), ['Partners: Item 0 – Match 0; Item 1 – Match 1']);
  const form = config('formFill', 2); form.items[0].accepted = ['Mia', 'Maria']; Object.assign(form.items[1], { fieldKind: 'tick', options: ['Mon', 'Tue'], accepted: ['Mon; Tue'] });
  assert.deepEqual(key(form), ['Item 0: Mia / Maria', 'Item 1: Mon + Tue']);
});

test('very long text stays readable: the torn edge keeps its size on a tall card, and long words break', () => {
  const css = name => readFileSync(new URL('../src/communicative/' + name, import.meta.url), 'utf8');
  const torn = css('pieces.css').match(/--cp-torn:([^;]*);/)[1];
  // Every tooth between the corners has a limit in pixels, so it never grows with the card into its words.
  const points = torn.replace(/^\s*polygon\(|\)\s*$/g, '').split(/,(?![^(]*\))/).map(p => p.trim().replace(/^\S+ /, ''));
  assert.ok(points.length > 20);
  for (const y of points) assert.match(y, /^(0|100%|min\([\d.]+%, [\d.]+px\)|calc\(100% - min\([\d.]+%, [\d.]+px\)\))$/);
  assert.doesNotMatch(css('activities.css'), /\.ca-torn \.ca-strip \{[^}]*polygon/);
  for (const [file, rule] of [['writing-puzzles.css', '.pw-sheet {'], ['pieces.css', '.ca-cue, .ca-taboo-word {'], ['writing-puzzles.css', '.pw-story {'], ['december-activities.css', '.ca-fsw .ca-fsw-q {']]) {
    const at = css(file).indexOf(rule); assert.ok(at >= 0, rule);
    assert.match(css(file).slice(at, css(file).indexOf('}', at)), /overflow-wrap: anywhere/, rule);
  }
});

test('pictures and long words keep to their own card: dominoes, Pelmanism, bingo and matching tiles', () => {
  const css = name => readFileSync(new URL('../src/communicative/' + name, import.meta.url), 'utf8');
  const rule = (file, selector) => { const at = css(file).indexOf('\n' + selector); assert.ok(at >= 0, selector); return css(file).slice(at, css(file).indexOf('}', at)); };
  assert.match(rule('pieces.css', '.ca-domino > span:has(> .ca-pic) {'), /flex-direction: column/); // the words keep the width of their half
  assert.match(rule('pieces.css', '.ca .ca-memory .ca-mcard .face .ca-pic {'), /min-height: 0/); // the picture gives way to the words
  assert.match(rule('pieces.css', '.ca-bingo .ca-cell {'), /min-width: 0/); // a tall square never runs over the next one
  assert.match(rule('writing-puzzles.css', '.ft-edge {'), /max-height: \d+px/);
  assert.match(css('TileBoard.tsx'), /ft-edge[^>]*data-fit-words/);
});
