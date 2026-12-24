import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
// The pure model, bundled without the app's connection to Firebase.
const noFirebase = { name: 'no-firebase', setup(b) {
  b.onResolve({ filter: /\/firebase$/ }, () => ({ path: 'firebase', namespace: 'none' }));
  b.onLoad({ filter: /.*/, namespace: 'none' }, () => ({ contents: 'export const app = {}, db = {}, rtdb = {}, auth = {}, storage = {};' }));
} };
const bundle = await build({ entryPoints: ['src/lib/copies.ts'], bundle: true, write: false, outdir: 'unused', format: 'esm', platform: 'browser', logLevel: 'error', loader: { '.css': 'empty', '.webp': 'empty', '.svg': 'empty' }, define: { 'import.meta.env': '{}' }, plugins: [noFirebase] });
const c = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const roster = ['Ana', 'Ken', 'Leo', 'Mia'].map((name) => ({ id: name.toLowerCase(), uid: 'u-' + name, name }));
const doc = { type: 'doc', content: [] };
const task = (more = {}) => ({ id: 't', title: 'T', order: 0, content: doc, ...more });
const set = { id: 's1', name: 'Pairs', groups: [{ id: 'g1', name: 'Group 1', members: ['mia', 'leo'] }, { id: 'g2', name: 'Group 2', members: ['ana'] }] };
const of = (t, more = {}) => c.copiesOf({ tasks: more.tasks ?? [t], task: t, sets: [set], roster, ...more });

test('on their own: one copy each, none of them shared', () => {
  const r = of(task());
  assert.equal(r.way, 'own');
  assert.deepEqual(r.list.map((x) => x.name), ['Ana', 'Ken', 'Leo', 'Mia']);
  assert.deepEqual(c.placesOf(r), {});
});
test('whole class: one copy for everyone', () => {
  const r = of(task({ interaction: 'class' }));
  assert.equal(r.list.length, 1);
  assert.equal(r.list[0].people.length, 4);
  assert.equal(c.placesOf(r)['u-Mia'], 'class');
});
test('in groups: one copy a group, and a learner in no group has their own', () => {
  const r = of(task({ interaction: 'groups' }));
  assert.deepEqual(r.list.map((x) => x.id), ['g-g1', 'g-g2', 'l-u-Ken']);
  assert.deepEqual(c.placesOf(r), { 'u-Mia': 'g-g1', 'u-Leo': 'g-g1', 'u-Ana': 'g-g2' });
});
test('partners with different versions stay in one group copy that has both versions', () => {
  const a = task({ interaction: 'groups', variants: ['t2'], variant: 'A', dist: { mode: 'role', groupSetId: 's1', roleMap: ['t', 't2'] } });
  const b = task({ id: 't2', family: 't', variant: 'B' });
  const r = of(a, { tasks: [a, b] });
  assert.deepEqual(r.list[0].versions, ['t', 't2']);
  assert.deepEqual(r.list[1].versions, ['t']);
});
test('versions the teacher gives out: each learner’s copy has theirs, and anyone not given one has the first', () => {
  const a = task({ interaction: 'own', variants: ['t2'], variant: 'A', dist: { mode: 'pick', picks: { ken: 't2' } } });
  const b = task({ id: 't2', family: 't', variant: 'B' });
  const got = c.copiesOf({ tasks: [a, b], task: a, sets: [], roster }).list;
  assert.deepEqual(got.map((x) => [x.name, x.versions]), roster.map((p) => [p.name, [p.id === 'ken' ? 't2' : 't']]));
});

test('an exam is always on their own, and the call’s groups win over the saved ones', () => {
  assert.equal(of(task({ interaction: 'class' }), { exam: true }).way, 'own');
  const r = of(task(), { rooms: [{ id: 'r', name: 'Group 1', members: ['ken', 'ana'] }] });
  assert.equal(r.way, 'groups');
  assert.deepEqual(r.list[0].people.map((p) => p.name), ['Ken', 'Ana']);
});
test('two people typing in one answer both keep what they typed', () => {
  assert.equal(c.mergeAnswer('I went', 'I went home', 'Yes, I went'), 'Yes, I went home');
  assert.equal(c.mergeAnswer('', 'a', 'b').length, 2);
  assert.equal(c.mergeAnswer('abcd', 'abd', 'abcde'), 'abde');
  assert.equal(c.mergeAnswer(undefined, 'met', undefined), 'met');
  assert.deepEqual(c.mergeAnswer([null, null, null], [0, null, null], [null, null, 2]), [0, null, 2]);
  const p = (...lines) => ({ type: 'doc', content: lines.map((text) => ({ type: 'paragraph', content: [{ type: 'text', text }] })) });
  assert.deepEqual(c.mergeAnswer(p('One', 'Two'), p('One a', 'Two'), p('One', 'Two b')), p('One a', 'Two b'));
  assert.deepEqual(c.mergeAnswer(p('One', 'Two'), p('One', 'Two', 'Three'), p('One a', 'Two')), p('One a', 'Two', 'Three'));
});
test('a cursor stays beside the same letter when a partner types before it', () => {
  assert.equal(c.movedTo('went', 'I went', 4), 6);
  assert.equal(c.movedTo('went', 'went home', 2), 2);
});
test('question ids become keys the database allows, and come back', () => {
  const id = 'q.1/a#b[2]$';
  assert.ok(!/[.#$/[\]]/.test(c.answerKeyOf(id)));
  assert.equal(c.questionOf(c.answerKeyOf(id)), id);
  assert.deepEqual(c.readAnswers({ [c.answerKeyOf(id)]: { v: '[1,2]', b: 'x', t: 1 } }), { [id]: [1, 2] });
});

test('a pair with three people in it is called a group; a teacher’s own name stays', () => {
  const sets = (name) => [{ id: 's1', name: 'Pairs', groups: [{ id: 'g1', name, members: ['mia', 'leo', 'ana'] }] }];
  const named = (name) => c.copiesOf({ tasks: [], task: task({ interaction: 'groups' }), sets: sets(name), roster }).list[0].name;
  assert.equal(named('Pair 1'), 'Group 1');
  assert.equal(named('Pair work stars'), 'Pair work stars');
});
