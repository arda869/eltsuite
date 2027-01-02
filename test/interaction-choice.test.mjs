// A task's Interaction: empty in a new task, what its own words say, when a choice is questioned, and nobody left
// alone in a lesson. Run: node --test test/interaction-choice.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
// Firebase is never reached: every name it exports does nothing.
const mock = { name: 'firebase', setup(b) { b.onResolve({ filter: /^firebase\// }, (a) => ({ path: a.path, namespace: 'fb' })); b.onLoad({ filter: /.*/, namespace: 'fb' }, async (a) => ({ contents: 'const any = new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => "" : k === "then" ? undefined : any, apply: () => any, construct: () => any });' + Object.keys(await import(a.path)).filter((k) => k !== 'default').map((k) => `export { any as ${k} };`).join(''), loader: 'js' })); } };
const bundle = await build({ stdin: { contents: "export * from './src/lib/interactionChoice.ts'; export { toSend, kindsIn } from './src/lib/chooseInteraction.ts'; export { aloneNow, givenBy, shortOf, withCompany } from './src/lib/liveGroups.ts'; export { forPartners, inEachGroup } from './src/lib/taskPane.ts'; export { communicativeFixture } from './test/communicative-fixtures.ts';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic', plugins: [mock], define: { 'import.meta.env': '{}' }, loader: { '.css': 'empty', '.svg': 'empty', '.png': 'empty', '.webp': 'empty' }, banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(" + JSON.stringify(import.meta.url) + ');' } });
const I = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const text = (...lines) => ({ type: 'doc', content: lines.map((t) => ({ type: 'paragraph', content: [{ type: 'text', text: t }] })) });
const game = (kind) => ({ type: 'doc', content: [I.communicativeFixture(kind)] });

test('the instruction chooses only when it says so in words', () => {
  const says = { 'Work in pairs. Ask and answer.': ['groups', true], 'Talk with your partner about these.': ['groups', true], 'In small groups, plan a party.': ['groups', undefined], 'Read the text as a class.': ['class', undefined], 'Work alone.': ['own', undefined], 'Do this on your own.': ['own', undefined] };
  for (const [line, [way, pairs]] of Object.entries(says)) { const s = I.saidIn(line); assert.equal(s?.way, way, line); assert.equal(s?.pairs, pairs, line); }
  for (const line of ['', 'Match the pairs.', 'Sort the words into groups.', 'Don’t work in pairs.', 'Complete the sentences. Then compare with a partner.', 'Work on your own first, then in pairs.', 'What do you do on your own time?', 'Read about a class.']) assert.equal(I.saidIn(line), null, line);
});
test('an activity with one way is chosen at once, whatever the instruction says', () => {
  for (const [kind, way] of [['bingo', 'own'], ['findSomeone', 'class'], ['spot', 'groups']]) { const x = I.chooseByWords(game(kind), 'Work as a class.'); assert.equal(x.way, way, kind); assert.match(x.why, /\.$/); }
  assert.equal(I.chooseByWords(game('dominoes'), 'Work as a class.'), null, 'a way the activity can’t use is not chosen');
  assert.equal(I.chooseByWords(text('Fill in the gaps.'), 'Fill in the gaps.'), null);
  assert.deepEqual(I.chooseByWords(text('Hello'), 'Work in pairs.'), { way: 'groups', why: 'The instruction asks learners to work in pairs.', pairs: true });
});
test('a new task starts empty; a way it brings is kept, and an older one is left as it was', () => {
  assert.deepEqual(I.newInteraction(), { interactionBy: 'open' });
  assert.deepEqual(I.newInteraction({ content: text('x') }), { interactionBy: 'open' });
  assert.deepEqual(I.newInteraction({ interaction: 'groups' }), { interaction: 'groups', interactionBy: 'teacher' });
  assert.deepEqual(I.newInteraction({ interaction: 'own', interactionBy: 'auto', interactionNote: { why: 'x' } }), { interaction: 'own', interactionBy: 'auto', interactionNote: { why: 'x' } });
  assert.deepEqual(I.newInteraction({ kind: 'section' }), {});
  assert.deepEqual(I.newInteraction({ id: 'b', family: 'a' }), {});
  assert.equal(I.isOpen({}), false); assert.equal(I.isOpen({ interactionBy: 'open' }), true); assert.equal(I.isOpen({ interactionBy: 'open', interaction: 'own' }), false);
});
test('A sentence says pairs for pairs in use, or for an instruction that says pairs, and never otherwise', () => {
  const set = (...sizes) => ({ id: 's', name: 'S', groups: sizes.map((n, i) => ({ id: 'g' + i, name: 'G', members: [...Array(n)].map((_, k) => `${i}${k}`) })) });
  assert.equal(I.saysPairs(null, ''), false); assert.equal(I.saysPairs(null, 'Work in pairs.'), true);
  assert.equal(I.saysPairs(set(2, 2), ''), true); assert.equal(I.saysPairs(set(4, 4), 'Work in pairs.'), false);
});
test('a small change is much the same; new words or another way in the instruction are not', () => {
  const t = { title: 'A trip', instructions: 'Read the text and answer.', content: text('Anna took the early train to the coast because the weather was warm and she wanted to swim before lunch.') }, a = I.sketchOf(t);
  assert.ok(I.muchTheSame(a, I.sketchOf({ ...t, title: 'A trip to the sea' })));
  assert.ok(!I.muchTheSame(a, I.sketchOf({ ...t, instructions: 'Work in pairs. Read the text and answer.' })));
  assert.ok(!I.muchTheSame(a, I.sketchOf({ title: 'Jobs', instructions: 'Say what each person does.', content: text('A baker makes bread. A nurse looks after people in hospital. A pilot flies planes at night.') })));
  assert.ok(!a.includes('train'), 'no words can be read from it');
});
test('the teacher’s choice is questioned once, only when it is clear, and a kept one is left alone', () => {
  const t = { title: 'Talk', instructions: 'Work in pairs. Ask about the weekend.', content: text('What did you do?'), interaction: 'own', interactionBy: 'teacher' };
  assert.deepEqual(I.suggestionFor(t, 'own'), { way: 'groups', why: 'The instruction asks learners to work in pairs.', pairs: true });
  assert.equal(I.suggestionFor(t, 'groups'), null);
  assert.equal(I.suggestionFor({ ...t, interactionNote: { kept: I.sketchOf(t) } }, 'own'), null);
  const quiet = { ...t, instructions: 'Read and answer the questions.' }, of = I.sketchOf(quiet), note = { of, to: 'groups', toWhy: 'Learners talk here.' };
  assert.equal(I.suggestionFor(quiet, 'own'), null);
  assert.deepEqual(I.suggestionFor({ ...quiet, interactionNote: note }, 'own'), { way: 'groups', why: 'Learners talk here.' });
  assert.equal(I.suggestionFor({ ...quiet, interactionBy: 'auto', interactionNote: note }, 'own'), null, 'what was chosen for the teacher is never questioned');
  assert.equal(I.suggestionFor({ ...quiet, interactionBy: undefined, interactionNote: note }, 'own'), null);
});
test('a part that names a learner is not sent, whole', () => {
  const sent = I.toSend({ title: 'Mia’s day', instructions: 'Read about a day.', content: text('Omar gets up at six.') }, ['Mia Okafor', 'Omar']);
  assert.equal(sent.title, ''); assert.equal(sent.text, ''); assert.equal(sent.instruction, 'Read about a day.');
  assert.deepEqual(Object.keys(sent).sort(), ['instruction', 'kinds', 'text', 'title', 'ways']);
  assert.equal(I.toSend({ title: 'Marketing', instructions: '', content: text('x') }, ['Mark']).title, 'Marketing');
});
test('nobody is left alone while teaching: alone learners are put together, or with the smallest group here', () => {
  const g = (id, ...members) => ({ id, name: 'Pair ' + id, members });
  const groups = [g('1', 'a', 'b'), g('2', 'c', 'd'), g('3', 'e')];
  assert.deepEqual(I.aloneNow(groups, ['a']), [], 'a class of one has nobody to be put with');
  assert.deepEqual(I.aloneNow(groups, ['a', 'b', 'c', 'd']), []);
  assert.deepEqual(I.aloneNow(groups, ['a', 'b', 'c', 'e', 'z']), ['c', 'e', 'z']);
  const two = I.withCompany(groups, ['a', 'b', 'c', 'e']); assert.deepEqual(I.aloneNow(two, ['a', 'b', 'c', 'e']), []);
  assert.deepEqual(two.find((x) => x.id === '1').members, ['a', 'b'], 'a pair at work isn’t touched');
  assert.ok(two.find((x) => x.members.includes('c')).members.includes('e'));
  const one = I.withCompany(groups, ['a', 'b', 'z']); assert.deepEqual(one[0].members, ['a', 'b', 'z']);
  assert.equal(new Set(two.map((x) => x.id)).size, two.length, 'every group keeps an id of its own');
});

test('what each person in a group has comes from the versions and the activity, never from a setting', () => {
  const plain = text('We went home.'), role = { mode: 'role', roleMap: ['a', 'b'] }, has = (c, dist, n) => I.inEachGroup(c, { dist }, n).has;
  assert.deepEqual(I.inEachGroup(plain, {}, 1), { has: 'same' });
  assert.equal(has(plain, role, 2), 'different'); assert.equal(has(plain, { mode: 'room' }, 2), 'same'); assert.equal(has(plain, { mode: 'same' }, 2), 'same');
  assert.equal(has(plain, { mode: 'pick', picks: {} }, 2), 'same', 'nobody has been given the second one yet'); assert.equal(has(plain, { mode: 'pick', picks: { x: 'b' } }, 2), 'different');
  for (const kind of ['cue', 'spot', 'compareAccounts', 'pairedCrossword']) { const x = I.inEachGroup({ type: 'doc', content: [I.communicativeFixture(kind)] }, {}, 1); assert.equal(x.has, 'different', kind); assert.ok(x.fact, kind); }
  const board = I.inEachGroup({ type: 'doc', content: [I.communicativeFixture('board')] }, {}, 1); assert.equal(board.has, 'same'); assert.ok(board.fact);
});
test('a task with a version for each partner is always for pairs or groups; an easier version for some is not', () => {
  const plain = text('We went home.'), main = { dist: { mode: 'role', roleMap: ['a', 'b'] }, variants: ['b'] };
  assert.equal(I.chooseByWords(plain, 'Complete the sentences.', main).way, 'groups'); assert.equal(I.chooseByWords(plain, 'Work alone.', main).way, 'groups');
  assert.equal(I.chooseByWords(plain, 'Complete the sentences.', { dist: { mode: 'pick', picks: { x: 'b' } }, variants: ['b'] }), null);
  assert.equal(I.chooseByWords({ type: 'doc', content: [I.communicativeFixture('cue')] }, '', {}).way, 'groups');
  assert.equal(I.suggestionFor({ interaction: 'own', interactionBy: 'teacher', instructions: 'Work alone.', content: plain, ...main }, 'own').way, 'groups');
  assert.equal(I.suggestionFor({ interaction: 'groups', interactionBy: 'teacher', instructions: 'Work alone.', content: plain, ...main }, 'groups'), null);
});
test('nobody’s part is missing from a group with enough people here', () => {
  const g = (...members) => [{ id: 'g', name: 'Group 1', members }], d = { mode: 'role', roleMap: ['A', 'B'], groupSetId: 's' }, give = (x) => x.map((s) => s.give);
  assert.deepEqual(I.shortOf(g('a', 'b'), ['a', 'b'], d), []); assert.deepEqual(I.shortOf(g('a', 'b', 'c'), ['a', 'b', 'c'], d), [], 'a third shares one');
  assert.deepEqual(give(I.shortOf(g('a', 'b', 'c'), ['a', 'c'], d)), [{ c: 1 }]); assert.deepEqual(I.shortOf(g('a', 'b', 'c'), ['a', 'c'], { ...d, sheets: { c: 1 } }), []);
  assert.deepEqual(I.shortOf(g('a', 'b'), ['a'], d), [], 'one alone is put with others instead');
  const three = { ...d, roleMap: ['A', 'B', 'C'] }; assert.deepEqual(I.shortOf(g('a', 'b'), ['a', 'b'], three), [], 'too few for every version'); assert.deepEqual(give(I.shortOf(g('a', 'b', 'c', 'e', 'f', 'h'), ['a', 'e', 'b'], three)), [{ e: 2 }]);
  assert.deepEqual(I.shortOf(g('a', 'c'), ['a', 'c'], { mode: 'room' }), []);
  assert.deepEqual(I.givenBy({ ...d, sheets: { a: 1 } }, 'new'), { mode: 'role', roleMap: ['A', 'B'], groupSetId: 'new' });
});

test('a game is for pairs or groups, and no other way is ever suggested for it', () => {
  for (const kind of ['goFish', 'ships', 'secretPicture']) {
    const t = { title: 'Food families', instructions: 'Play with your class.', content: game(kind), interaction: 'groups', interactionBy: 'teacher' }, note = { of: I.sketchOf(t), to: 'own', toWhy: 'Each learner writes their own answers.' };
    assert.equal(I.chooseByWords(t.content, t.instructions)?.way, 'groups', kind); assert.equal(I.suggestionFor({ ...t, interactionNote: note }, 'groups'), null, kind);
    assert.equal(I.suggestionFor({ ...t, interaction: 'own', interactionNote: { ...note, to: 'class' } }, 'own'), null); assert.equal(I.suggestionFor({ ...t, instructions: 'Play in pairs.', interaction: 'own' }, 'own')?.way, 'groups', 'the instruction still counts');
  }
});
