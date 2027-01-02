// The task pane's model (src/lib/taskPane.ts): which parts show where, and which version each learner gets.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
const bundle = await build({ entryPoints: ['src/lib/taskPane.ts', 'src/lib/interaction.ts'], bundle: true, write: false, outdir: 'unused', format: 'esm', platform: 'node', logLevel: 'silent' });
const [pane, inter] = await Promise.all(bundle.outputFiles.map((f) => import('data:text/javascript;base64,' + Buffer.from(f.text).toString('base64'))));
let checks = 0;
const test = (name, fn) => { fn(); checks++; console.log('PASS', name); };

const para = (text) => ({ type: 'paragraph', content: [{ type: 'text', text }] });
const doc = (...content) => ({ type: 'doc', content });
const gap = (answers) => ({ type: 'paragraph', content: [{ type: 'text', text: 'She ' }, { type: 'gap', attrs: { id: 'g1', answers } }] });
const game = (kind) => ({ type: 'communicativeActivity', attrs: { id: 'a', kind, settings: {} }, content: [] });
const parts = (o) => pane.paneParts({ live: true, paper: false, content: null, versions: 1, exam: false, ...o });

test('Checking only with a question that has a correct answer', () => {
  assert.equal(pane.hasCorrectAnswer(doc(gap(['has been']))), true);
  assert.equal(pane.hasCorrectAnswer(doc(gap([]))), false);
  assert.equal(pane.hasCorrectAnswer(doc(para('Only words.'))), false);
  assert.equal(pane.hasCorrectAnswer(null), false);
});
test('a live lesson shows Interaction for an activity, then Checking', () => {
  const p = parts({ content: doc(game('board'), gap(['x'])) });
  assert.equal(p.interaction, pane.offersInteraction(doc(game('board'))));
  assert.equal(p.interaction, true);
  assert.equal(p.checking, true);
  assert.equal(p.any, true);
});
test('a task with questions or an activity can be done in the three ways; a text to read has no setting', () => {
  assert.equal(pane.offersInteraction(doc(gap(['x']))), true);
  assert.equal(pane.offersInteraction(doc(para('Read this.'))), false);
  assert.equal(pane.offersInteraction(null), false);
});
test('a whole class works on one version, and how versions were given out comes back after', () => {
  const role = { mode: 'role', groupSetId: 's', roleMap: ['a', 'b'] };
  const asClass = inter.interactionPatch({ id: 'a', dist: role }, 2, 'class');
  assert.deepEqual(asClass, { interaction: 'class', dist: { mode: 'same', sameId: 'a' }, distKept: role });
  assert.deepEqual(inter.interactionPatch({ id: 'a', ...asClass }, 2, 'groups'), { interaction: 'groups', dist: role, distKept: null });
  assert.deepEqual(inter.interactionPatch({ id: 'a' }, 1, 'class'), { interaction: 'class' });
});
test('homework has no Teach live part', () => {
  const p = parts({ live: false, content: doc(game('board'), gap(['x'])), versions: 2 });
  assert.deepEqual([p.interaction, p.versions, p.checking], [false, false, true]);
  assert.equal(parts({ live: false, content: doc(game('board')) }).any, false);
});
test('the Paper view and a task with nothing to set have no pane', () => {
  assert.equal(parts({ paper: true, content: doc(gap(['x'])), versions: 2, exam: true }).any, false);
  assert.equal(parts({ content: doc(para('Read this.')) }).any, false);
});
test('versions show in a live lesson once there are two', () => {
  assert.equal(parts({ content: doc(para('A')), versions: 2 }).versions, true);
  assert.equal(parts({ content: doc(para('A')), versions: 1 }).versions, false);
});
test('typed questions keep their spelling choice without a correct answer', () => {
  const p = parts({ live: false, content: doc(gap([])) });
  assert.deepEqual([p.checking, p.spelling, p.any], [false, true, true]);
});

const fam = [{ id: 'a' }, { id: 'b', variant: 'Version B' }];
const set = { id: 's', name: 'Pairs', groups: [{ id: 'p1', name: 'Pair 1', members: ['ana', 'ken'] }, { id: 'p2', name: 'Pair 2', members: ['leo', 'mia', 'tom'] }] };
test('the pane names the four ways of sharing versions', () => {
  assert.equal(pane.versionWayOf({ mode: 'role' }), 'role');
  assert.equal(pane.versionWayOf({ mode: 'room' }), 'same');
  assert.equal(pane.versionWayOf({ mode: 'same' }), 'same');
  assert.equal(pane.versionWayOf({ mode: 'choose' }), 'choose');
  assert.equal(pane.versionWayOf({ mode: 'pick' }), 'pick');
  assert.equal(pane.versionWayOf({ mode: 'random' }), 'random');
  assert.equal(pane.versionWayOf(undefined), 'same');
});
test('letters: A and B, a named version by its initial, a clash falls back to A, B, C', () => {
  assert.deepEqual(pane.versionLetters(fam), { a: 'A', b: 'B' });
  assert.deepEqual(pane.versionLetters([{ id: 's', variant: 'Standard' }, { id: 'c', variant: 'Challenge' }]), { s: 'S', c: 'C' });
  assert.deepEqual(pane.versionLetters([{ id: 'x', variant: 'Easier' }, { id: 'y', variant: 'Extra' }]), { x: 'A', y: 'B' });
  assert.equal(pane.versionName(fam[1]), 'Version B');
  assert.equal(pane.versionName(fam[0]), 'Version A');
});
test('different versions: partners take A and B in turn', () => {
  const d = { mode: 'role', groupSetId: 's' };
  assert.deepEqual(pane.groupVersions(d, fam, set.groups[0]), { ana: 'a', ken: 'b' });
  assert.deepEqual(pane.groupVersions(d, fam, set.groups[1]), { leo: 'a', mia: 'b', tom: 'a' });
  assert.deepEqual(pane.unusedVersions(d, fam, set), []);
});
test('a click on a partner’s letter swaps the two', () => {
  const d = { mode: 'role', groupSetId: 's' };
  const next = pane.swapRole(d, fam, set.groups[0], 'ana');
  assert.deepEqual(next, ['ken', 'ana']);
  assert.deepEqual(pane.groupVersions(d, fam, { ...set.groups[0], members: next }), { ken: 'a', ana: 'b' });
  assert.equal(pane.swapRole(d, [fam[0]], set.groups[0], 'ana'), null);
  assert.equal(pane.swapRole(d, fam, set.groups[0], 'nobody'), null);
});
test('the same version: one for everyone, or one for each pair after a click', () => {
  assert.deepEqual(pane.nextSameVersion({ mode: 'same' }, fam), { mode: 'same', sameId: 'b' });
  assert.equal(pane.nextSameVersion({ mode: 'same', sameId: 'b' }, fam).sameId, 'a');
  const d = pane.nextRoomVersion({ mode: 'same', sameId: 'a' }, fam, set, 'p2');
  assert.equal(d.mode, 'room');
  assert.deepEqual(d.roomMap, { p1: 'a', p2: 'b' });
  assert.deepEqual(pane.groupVersions(d, fam, set.groups[1]), { leo: 'b', mia: 'b', tom: 'b' });
  assert.equal(pane.roomVersion(d, fam, set.groups[0]), 'a');
  // A version that was deleted falls back to the first.
  assert.equal(pane.roomVersion({ mode: 'room', roomMap: { p1: 'gone' } }, fam, set.groups[0]), 'a');
});
test('versions no pair gets are named', () => {
  const three = [...fam, { id: 'c', variant: 'Version C' }];
  assert.deepEqual(pane.unusedVersions({ mode: 'role', groupSetId: 's' }, three, { ...set, groups: [set.groups[0]] }), ['c']);
  assert.deepEqual(pane.unusedVersions({ mode: 'room', roomMap: { p1: 'a', p2: 'a' } }, fam, set), ['b']);
  assert.deepEqual(pane.unusedVersions({ mode: 'random' }, fam, set), []);
});
test('group rows read like a sharing window', () => {
  assert.equal(pane.namesLine(['Ana Silva', 'Ken Ho']), 'Ana and Ken');
  assert.equal(pane.namesLine(['Ana', 'Ken', 'Leo']), 'Ana, Ken and Leo');
  assert.equal(pane.namesLine(['Ana', 'Ken', 'Leo', 'Mia', 'Tom']), 'Ana, Ken and 3 more');
  assert.equal(pane.namesLine(['Ali Demir', 'Can Ak'], ['Ali Demir', 'Can Ak', 'Ali Kaya']), 'Ali D. and Can', 'two called Ali are told apart');
  assert.equal(pane.isPairs(set), true);
  assert.equal(pane.isPairs({ ...set, groups: [{ id: 'g', name: 'G', members: ['a', 'b', 'c', 'd'] }] }), false);
  assert.equal(pane.isPairs(undefined), false);
});
test('shuffle keeps every learner, each group’s size and its id', () => {
  let seed = 7;
  const random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const next = pane.shuffleGroups(set.groups, random);
  assert.deepEqual(next.map((g) => [g.id, g.members.length]), [['p1', 2], ['p2', 3]]);
  assert.deepEqual(next.flatMap((g) => g.members).sort(), ['ana', 'ken', 'leo', 'mia', 'tom']);
});
test('a grouping the pane fills in never changes who sees the task', () => {
  // Saved before the pane kept a grouping: shown to two groups of the class's second grouping.
  const audience = { mode: 'groups', groupSetId: 'B', groupIds: ['b1', 'b2'] };
  assert.deepEqual(pane.groupingPatch({ audience }, 'A', false, ['A', 'B']), { grouping: 'A' });
  assert.deepEqual(pane.groupingPatch({ audience: { mode: 'learners', learnerIds: ['ana'] } }, 'A', false, ['A', 'B']), { grouping: 'A' });
  // Versions given by pair in another grouping that still exists keep their pairs' versions.
  const dist = { mode: 'room', groupSetId: 'B', roomMap: { b1: 'a', b2: 'b' } };
  assert.deepEqual(pane.groupingPatch({ audience, dist }, 'A', false, ['A', 'B']), { grouping: 'A' });
  assert.deepEqual(pane.groupingPatch({ dist: { mode: 'role', groupSetId: 'B', roleMap: ['b', 'a'] } }, 'A', false, ['A', 'B']), { grouping: 'A' });
  // Their grouping is gone: they move to the one the pane shows, as before.
  assert.deepEqual(pane.groupingPatch({ audience, dist: { ...dist, groupSetId: 'gone' } }, 'A', false, ['A', 'B']), { grouping: 'A', dist: { mode: 'room', groupSetId: 'A', roomMap: {} } });
  assert.deepEqual(pane.groupingPatch({ dist: { mode: 'role', roleMap: ['b', 'a'] } }, 'A', false, ['A']), { grouping: 'A', dist: { mode: 'role', roleMap: ['b', 'a'], groupSetId: 'A', roomMap: {} } });
  // Versions that are not given by pair are never touched.
  assert.deepEqual(pane.groupingPatch({ dist: { mode: 'random', groupSetId: 'gone' } }, 'A', false, ['A']), { grouping: 'A' });
});
test('the teacher choosing a grouping moves who sees the task and its versions to it', () => {
  const audience = { mode: 'groups', groupSetId: 'B', groupIds: ['b1', 'b2'] };
  const dist = { mode: 'room', groupSetId: 'B', roomMap: { b1: 'a', b2: 'b' } };
  assert.deepEqual(pane.groupingPatch({ audience, dist }, 'A', true, ['A', 'B']), {
    grouping: 'A',
    audience: { mode: 'groups', groupSetId: 'A', groupIds: [] },
    dist: { mode: 'room', groupSetId: 'A', roomMap: {} },
  });
  // The same grouping again changes nothing but the grouping.
  assert.deepEqual(pane.groupingPatch({ audience, dist }, 'B', true, ['A', 'B']), { grouping: 'B' });
  assert.deepEqual(pane.groupingPatch({ audience: { mode: 'all' }, dist: { mode: 'same', sameId: 'a' } }, 'A', true, ['A']), { grouping: 'A' });
  assert.deepEqual(audience.groupIds, ['b1', 'b2']);
});
test('the pane fills in a grouping only when one is missing', () => {
  const none = [{ id: 'a' }, { id: 'b', grouping: 'A' }];
  const both = [{ id: 'a', grouping: 'A' }, { id: 'b', grouping: 'A' }];
  assert.equal(pane.groupingToFill(none, { mode: 'same' }, 'A', ['A', 'B']), true);
  assert.equal(pane.groupingToFill(both, { mode: 'same' }, 'A', ['A', 'B']), false);
  assert.equal(pane.groupingToFill(both, undefined, 'A', ['A', 'B']), false);
  // Versions in another grouping that exists are left alone, so there is nothing to save.
  assert.equal(pane.groupingToFill(both, { mode: 'room', groupSetId: 'B', roomMap: { b1: 'b' } }, 'A', ['A', 'B']), false);
  assert.equal(pane.groupingToFill(both, { mode: 'room', groupSetId: 'gone' }, 'A', ['A', 'B']), true);
});
test('You choose: a click gives one learner the next version, and nobody else changes', () => {
  const fam = [{ id: 'a', variant: 'A' }, { id: 'b', variant: 'B' }], all = ['ana', 'ken', 'leo'];
  const start = { mode: 'pick', picks: {} };
  assert.deepEqual(pane.unpicked(start, fam, all), ['b'], 'nobody has Version B to begin with');
  const one = pane.nextPick(start, fam, 'ken');
  assert.deepEqual(pane.groupVersions(one, fam, { id: '', name: '', members: all }), { ana: 'a', ken: 'b', leo: 'a' });
  assert.deepEqual(pane.unpicked(one, fam, all), []);
  assert.deepEqual(pane.nextPick(one, fam, 'ken').picks, {}, 'back to the first version is nothing to keep');
  assert.deepEqual(pane.nextPick({ mode: 'pick', picks: { ana: 'gone' } }, fam, 'leo').picks, { leo: 'b' }, 'a deleted version is forgotten');
});

console.log(`${checks} task pane checks passed`);
