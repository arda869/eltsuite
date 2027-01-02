// Play in teams: a team is one player the teacher plays for. The list of teams, what each activity does with them, how far
// each team is, and that nothing reaches Reports. Run: node --test test/play-teams.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
const bundle = await build({ stdin: { contents: "export * from './src/communicative/engine.ts'; export { teamProgress } from './src/communicative/results.ts'; export { layLine } from './src/communicative/Dominoes.tsx'; export { communicativeFixture } from './test/communicative-fixtures.ts';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic', loader: { '.css': 'empty' }, banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(" + JSON.stringify(import.meta.url) + ');' } });
const E = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const teacher = { id: 't', teacher: true }, rand = seed => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
const teams = E.addTeam(E.firstTeams());
const start = (kind, who = teams) => { const c = E.configForTeams(E.configFromNode(E.communicativeFixture(kind))); return [c, E.transition(c, E.initialActivity(c, who.map(E.teamPlayer), rand(3)), { type: 'start' }, teacher, 1, rand(4))]; };
const turn = s => s.people[s.turn % s.people.length].id;

test('two to six teams, each with its own letter, which it keeps', () => {
  assert.deepEqual(E.firstTeams(), [{ id: 'team-a', name: 'Team A' }, { id: 'team-b', name: 'Team B' }]);
  let all = E.firstTeams(); for (let n = 0; n < 9; n++) all = E.addTeam(all);
  assert.equal(all.length, 6); assert.ok(E.cleanTeams(all));
  assert.deepEqual(E.addTeam([all[1], all[2]]).map(t => t.id), ['team-b', 'team-c', 'team-a'], 'the first free letter');
  assert.deepEqual(E.cleanTeams([{ id: 'team-a', name: '  The   Lions ' }, { id: 'team-b', name: '  ', owner: 'x' }]), [{ id: 'team-a', name: 'The Lions' }, { id: 'team-b', name: 'Team B' }]);
  for (const bad of [null, 'ab', [all[0]], [all[0], all[0]], [all[0], { id: 'mia', name: 'Mia' }], [all[0], null], [...all, all[0]]]) assert.equal(E.cleanTeams(bad), null);
  assert.equal(E.cleanTeams([{ id: 'team-a', name: 'x'.repeat(99) }, all[1]])[0].name.length, 30);
});
test('the start screen says who takes turns', () => {
  assert.equal(E.takeTurns(E.firstTeams()), 'Team A and Team B take turns.');
  assert.equal(E.takeTurns(teams), 'Team A, Team B and Team C take turns.');
});
test('every activity with teams starts with the teams as its players, in the order of the list', () => {
  for (const kind of E.TEAM_KINDS) {
    const [c, s] = start(kind);
    assert.deepEqual(s.people.map(p => [p.id, p.letter]), [['team-a', 'A'], ['team-b', 'B'], ['team-c', 'C']], kind);
    assert.equal(s.phase, 'running', kind); assert.equal(c.settings.mode, 'class', kind);
    for (const t of teams) { const p = E.teamProgress(c, s, t.id); assert.ok(p.value && p.share >= 0 && p.share <= 1, `${kind} ${JSON.stringify(p)}`); }
    const turned = E.transition(c, s, { type: 'turnOrder', ids: ['team-c', 'team-a', 'team-b'] }, teacher, 2); assert.equal(turned.people[0].id, 'team-c', kind);
  }
});
test('Board game: the teacher rolls for each team in turn', () => {
  let [c, s] = start('board'); const seen = [];
  for (let n = 0; n < 3; n++) { s = E.transition(c, s, { type: 'roll', die: 1 }, teacher, n + 2); seen.push(turn(s)); }
  assert.deepEqual(seen, ['team-a', 'team-b', 'team-c']);
  assert.equal(E.teamProgress(c, s, 'team-a').value, String(s.positions['team-a'] + 1));
});
test('Snap: the teacher calls for the team that was first, and only for a team', () => {
  let [c, s] = start('snap'); const group = card => s.snapCards[card.id].group; let n = 2;
  while (s.snapPile.length < 2 || group(s.snapPile.at(-1)) !== group(s.snapPile.at(-2))) { assert.ok(s.snapDeck.length, 'a match turns up'); s = E.transition(c, s, { type: 'snapTurn' }, teacher, n++); }
  const at = s.snapTurned, pile = s.snapPile.length;
  assert.throws(() => E.transition(c, s, { type: 'snap', at }, teacher, n)); assert.throws(() => E.transition(c, s, { type: 'snap', at, who: 'mia' }, teacher, n));
  assert.throws(() => E.transition(c, s, { type: 'snap', at, who: 'team-b' }, { id: 'mia' }, n), 'a learner can’t call for a team');
  s = E.transition(c, s, { type: 'snap', at, who: 'team-b' }, teacher, n); assert.equal(s.scores['team-b'], pile); assert.equal(E.teamProgress(c, s, 'team-b').value, String(pile));
  // Learners playing as today: the teacher still can't call for one of them.
  const own = E.configFromNode(E.communicativeFixture('snap')); let o = E.transition(own, E.initialActivity(own, [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }], rand(3)), { type: 'start' }, teacher, 1, rand(4));
  for (let i = 0; i < 2; i++) o = E.transition(own, o, { type: 'snapTurn' }, { id: o.people[o.turn % 2].id }, i + 2);
  assert.throws(() => E.transition(own, o, { type: 'snap', at: o.snapTurned, who: 'a' }, teacher, 9), /Only players/);
});
test('a learner looking on gets no card and no word', () => {
  for (const kind of ['taboo', 'backToBoard']) { const [c, s] = start(kind); assert.deepEqual(E.configForLearner(c, s, 'mia').items.filter(i => i.title), [], kind); }
});
test('Dominoes: however long the line is, every tile is on the table', () => {
  for (let width = 240; width <= 1000; width += 7) for (let count = 2; count <= 40; count++) for (const k of [1, 0.8]) {
    const { slots, wide, L } = E.layLine(count, width, k); assert.ok(wide <= width && slots.every(x => x.x >= 0) && L > 60, `${count} tiles on ${width}: ${wide}, ${L}`);
  }
  // Not shown yet, a table has no width: the tiles still have a place.
  for (const width of [-32, 0]) for (let count = 2; count <= 40; count++) assert.ok(E.layLine(count, width).slots.every(x => Number.isFinite(x.x) && Number.isFinite(x.y)), `${count} tiles on a table that isn’t shown`);
});
test('Reports leaves teams out', async () => {
  const { readFile } = await import('node:fs/promises');
  assert.match(await readFile('src/lib/spokenWork.ts', 'utf8'), /if \(p\.letter\) return \[\]/);
});
