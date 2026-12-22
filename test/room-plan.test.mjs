// Groups in an online lesson (src/lib/roomPlan.ts): the plan, what to check before it starts,
// late arrivals and lost connections. Suggestions only: nothing here moves anyone by itself.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite/package.json'))('esbuild');
const out = await mkdtemp(join(tmpdir(), 'room-plan-'));
await build({ entryPoints: ['src/lib/roomPlan.ts'], bundle: true, format: 'esm', platform: 'node', outdir: out });
const r = await import(pathToFileURL(join(out, 'roomPlan.js')));

const names = ['Mia', 'Leo', 'Sara', 'Ken', 'Yuki', 'Omar', 'Elif', 'Luca', 'Hana', 'Ana', 'Tom'];
const set = { id: 'pairs', groups: [['Mia', 'Leo'], ['Sara', 'Ken'], ['Yuki', 'Omar'], ['Elif', 'Luca', 'Hana'], ['Ana', 'Tom']].map((members, i) => ({ id: 'g' + (i + 1), name: 'Group ' + (i + 1), members })) };
const people = (over = {}) => Object.fromEntries(names.map((n) => [n, { id: n, name: n, here: true, voice: 'ok', ...(over[n] ?? {}) }]));
const sheets = (groups, id) => groups.find((g) => g.id === id).seats.map((s) => s.id + r.letterOf(s.sheet)).join(' ');

test('the plan starts from the saved set, with a sheet for everyone', () => {
  const p = r.planFrom(set, 2, names);
  assert.equal(p.groups.length, 5);
  assert.equal(sheets(p.groups, 'g1'), 'MiaA LeoB');
  assert.equal(sheets(p.groups, 'g4'), 'ElifA LucaB HanaA');
  assert.equal(r.planFrom(set, 1, names).groups[0].seats[0].sheet, null, 'one version: no sheet letters');
  assert.equal(r.planFrom(set, 2, names.filter((n) => n !== 'Mia')).groups[0].seats.length, 1, 'someone who left the class is left out');
  assert.equal(sheets(r.planFrom(set, 2, names, { Mia: 1, Leo: 0 }).groups, 'g1'), 'MiaB LeoA', 'a sheet already given stays');
});

test('an odd number makes a group of three, never a group of one', () => {
  for (let n = 2; n <= 21; n++) {
    const ids = Array.from({ length: n }, (_, i) => 'l' + i);
    const p = r.mixPlan(ids, 2);
    assert.equal(p.groups.flatMap((g) => g.seats).length, n);
    assert.ok(p.groups.every((g) => g.seats.length >= 2 && g.seats.length <= 3), `${n} learners`);
    assert.ok(p.groups.every((g) => g.seats.some((s) => s.sheet === 0) && g.seats.some((s) => s.sheet === 1)), 'A and B in every group');
  }
  const three = r.mixPlan(['a', 'b', 'c'], 2);
  assert.equal(three.groups.length, 1);
  assert.equal(three.groups[0].seats.length, 3);
  assert.ok(r.isThird(three.groups[0], three.groups[0].seats[2].id, 2));
  assert.equal(r.mixPlan(['a'], 2).groups.length, 1);
  assert.equal(r.mixPlan([], 2).groups.length, 0);
});

test('moving a learner changes the plan and keeps their sheet', () => {
  const before = r.planFrom(set, 2, names).groups;
  const after = r.moveTo(before, 'Ana', 'g2');
  assert.equal(sheets(after, 'g2'), 'SaraA KenB AnaA');
  assert.equal(sheets(before, 'g2'), 'SaraA KenB', 'the plan before is not changed');
  assert.equal(sheets(r.moveTo(before, 'Ana', 'g2', 1), 'g2'), 'SaraA KenB AnaB');
  assert.equal(r.moveTo(r.moveTo(before, 'Ana', 'g2'), 'Tom', 'g1').length, 4, 'an empty group goes');
  assert.equal(r.moveTo(before, 'Hana', 'new').length, 6);
  assert.equal(r.moveTo(before, 'Hana', 'nowhere'), before);
  assert.equal(sheets(r.setSheet(before, 'Hana', 1), 'g4'), 'ElifA LucaB HanaB');
});

test('a learner with nobody to talk to: a group of three is suggested, with a voice where one is missing', () => {
  const g = r.planFrom(set, 2, names).groups;
  const checks = r.checkPlan(g, people({ Tom: { here: false }, Ken: { voice: 'blocked' } }), 2);
  assert.deepEqual(checks, [{ kind: 'alone', group: 'g5', id: 'Ana', waitFor: ['Tom'], move: { id: 'Ana', to: 'g2', sheet: 1 }, why: { kind: 'voice', id: 'Ken' } }]);
  const plain = r.checkPlan(g, people({ Tom: { here: false } }), 2)[0];
  assert.equal(plain.why.kind, 'three');
  assert.notEqual(plain.move.to, 'g4', 'never a fourth while a group of two is there');
  assert.deepEqual(r.checkPlan(g, people(), 2), [], 'nothing to say when all is ready');
});

test('a group without a required sheet is flagged, and only a spare sheet is offered', () => {
  const g = r.planFrom(set, 2, names).groups;
  const [c] = r.checkPlan(g, people({ Luca: { here: false } }), 2);
  assert.deepEqual(c, { kind: 'missing', group: 'g4', sheets: [1], fix: { id: 'Hana', sheet: 1 } });
  assert.deepEqual(r.checkPlan(r.setSheet(g, 'Leo', 0), people(), 2)[0], { kind: 'missing', group: 'g1', sheets: [1], fix: { id: 'Leo', sheet: 1 } });
  assert.deepEqual(r.missingSheets(g[0], people(), 1), [], 'one version: nothing can be missing');
  assert.deepEqual(r.checkPlan([], people(), 2), []);
});

test('only learners who are here start; a late one is offered the group that needs their sheet', () => {
  const g = r.moveTo(r.planFrom(set, 2, names).groups, 'Ana', 'g2', 1);
  const running = r.startable(g, people({ Tom: { here: false } }));
  assert.equal(running.length, 4);
  assert.deepEqual(r.arrivals(running, people({ Tom: { here: false } }), 2), []);
  assert.deepEqual(r.arrivals(running, people({ Luca: { lost: true } }), 2), [{ id: 'Tom', to: 'g4', sheet: 1, why: { kind: 'sheet', sheet: 1 } }]);
  assert.equal(r.arrivals(running, people(), 2)[0].to, 'g1', 'nothing missing: the smallest group');
});

test('someone whose partner lost the connection is offered another group', () => {
  const g = r.startable(r.planFrom(set, 2, names).groups, people());
  const [m] = r.leftAlone(g, people({ Leo: { lost: true } }), 2);
  assert.equal(m.id, 'Mia');
  assert.deepEqual(m.lost, ['Leo']);
  assert.notEqual(m.to, 'g1');
  assert.deepEqual(r.leftAlone(g, people(), 2), []);
});

test('three learners in the class: one group, and nobody is offered a group that is not there', () => {
  const trio = ['Mia', 'Leo', 'Sara'];
  const g = r.mixPlan(trio, 2).groups;
  const p = Object.fromEntries(trio.map((n) => [n, { id: n, name: n, here: true, voice: 'ok' }]));
  assert.deepEqual(r.checkPlan(g, p, 2), []);
  const alone = r.checkPlan(g, { ...p, Leo: { ...p.Leo, here: false }, Sara: { ...p.Sara, here: false } }, 2);
  if (alone.length) assert.equal(alone[0].move, undefined);
});

test('a group’s progress comes from its answers, and needs the teacher only for a plain reason', () => {
  const w = (answered, of = 2) => ({ answered, of, right: null });
  assert.equal(r.groupState([w(0), w(0)]), 'waiting');
  assert.equal(r.groupState([w(1), w(0)]), 'working');
  assert.equal(r.groupState([w(0), w(2)]), 'submitted');
  assert.equal(r.groupState([w(0, 0)]), 'waiting');
  const g = r.planFrom(set, 2, names).groups;
  assert.equal(r.needsTeacher(g[0], people(), []), null);
  assert.equal(r.needsTeacher(g[0], people(), ['Leo']), 'hand');
  assert.equal(r.needsTeacher(g[0], people({ Leo: { lost: true } }), []), 'alone');
  assert.equal(r.needsTeacher(g[0], people({ Leo: { voice: 'blocked' } }), []), 'quiet');
  assert.equal(r.needsTeacher(g[3], people({ Luca: { voice: 'listening' } }), []), null, 'two voices are enough');
});

test('times and names read well', () => {
  assert.equal(r.clockText(312000), '5:12');
  assert.equal(r.clockText(-5), '0:00');
  assert.equal(r.minutesText(1), '1 minute');
  assert.equal(r.nameList(['Leo', 'Sara', 'Ana']), 'Leo, Sara and Ana');
});
