// Where an activity prints, and the snakes and ladders board. Run: node --test test/activity-paper.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

const bundle = await build({ stdin: { contents: "export * from './src/communicative/paperKinds.ts'; export { boardJumps, ACTIVITY_KINDS } from './src/communicative/model.ts'", resolveDir: process.cwd() }, bundle: true, write: false, format: 'esm', platform: 'node' });
const { paperKind, placeChoice, canMove, boardJumps, ACTIVITY_KINDS } = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const engine = await import('../functions/communicative/engine.js');

const CUT = ['dominoes', 'memory', 'strips', 'taboo', 'snap', 'goFish', 'tiles', 'findPartner', 'bingo'];
const of = (kind, count = 4, settings = {}) => ({ kind, settings, items: Array.from({ length: count }, (_, n) => ({ id: 'i' + n, title: 'Item ' + n })) });
const doc = c => ({ type: 'doc', content: [{ type: 'communicativeActivity', attrs: { id: 'x', kind: c.kind, settings: c.settings }, content: c.items.map(i => ({ type: 'pickCard', attrs: { activityItemId: i.id, title: i.title }, content: [{ type: 'paragraph' }] })) }] });

test('an activity starts in the lesson unless it is cut out, and the teacher’s choice wins', () => {
  for (const kind of ACTIVITY_KINDS.filter(canMoveKind => canMove(of(canMoveKind)) && canMoveKind !== 'cue')) {
    assert.equal(paperKind(of(kind)).form, 'inline', kind);
    assert.notEqual(paperKind(of(kind), 'sheet').form, 'inline', kind + ' moved to a worksheet');
    assert.equal(paperKind(of(kind), 'lesson').form, 'inline', kind + ' moved back');
  }
  for (const kind of CUT) for (const place of [null, 'lesson', 'sheet']) assert.equal(paperKind(of(kind), place).form, 'cards', kind);
  for (const kind of CUT) assert.equal(placeChoice(doc(of(kind)), 'lesson').cut, true, kind);
});

test('one cue card stays in the lesson; more are a worksheet until the teacher moves them back', () => {
  assert.equal(paperKind(of('cue', 1)).form, 'inline');
  assert.equal(paperKind(of('cue', 2)).form, 'cards');
  assert.equal(paperKind(of('cue', 2), 'lesson').form, 'inline');
});

test('a ranking only ever prints in the lesson, and has nothing to choose', () => {
  assert.equal(paperKind(of('ranking'), 'sheet').form, 'inline');
  assert.equal(placeChoice(doc(of('ranking')), 'sheet'), null);
});

test('a board of more than 16 squares says a worksheet has more room, and never moves by itself', () => {
  assert.equal(placeChoice(doc(of('board', 16))).tight, false);
  assert.deepEqual(placeChoice(doc(of('board', 17))), { on: 'lesson', cut: false, tight: true });
  assert.equal(placeChoice(doc(of('board', 17)), 'sheet').tight, false);
});

test('snakes go down and ladders go up on a board of any size, and no square has two', () => {
  for (let count = 10; count <= 100; count++) {
    const jumps = Object.entries(boardJumps(count)).map(([from, to]) => ({ from: Number(from), to })), used = jumps.flatMap(j => [j.from, j.to]);
    assert.ok(jumps.some(j => j.to > j.from) && jumps.some(j => j.to < j.from), `${count} squares have a snake and a ladder`);
    assert.equal(new Set(used).size, used.length, `${count}: a square has two jumps`);
    assert.ok(used.every(n => n > 0 && n < count - 1), `${count}: a jump starts or ends on Start or Finish`);
    assert.deepEqual(engine.boardJumps(count), boardJumps(count), `${count}: the server’s board differs`);
  }
});

test('the teacher’s place goes with a task to the Resource Hub and into a class', async () => {
  const hub = await build({ stdin: { contents: "export { publishedTasks } from './src/resourceHub/resourceTasks.ts'", resolveDir: process.cwd() }, bundle: true, write: false, format: 'esm', platform: 'node', external: ['firebase/*'], logLevel: 'silent' });
  const { publishedTasks } = await import('data:text/javascript;base64,' + Buffer.from(hub.outputFiles[0].text).toString('base64'));
  const section = (id, paper, more = {}) => ({ id, title: id, audience: 'learner', kind: 'task', instructions: 'Play.', content: { type: 'doc', content: [] }, ...(paper ? { suiteScriptTaskMeta: { paper } } : {}), ...more });
  const [plain, moved, both] = publishedTasks({ id: 'h', title: 'Hub', editorSections: [section('plain'), section('moved', { place: 'sheet' }), section('both', { place: 'lesson' }, { printInstructions: 'On paper.' })] }, new Set(['plain', 'moved', 'both']));
  assert.equal(plain.print, undefined);
  assert.deepEqual(moved.print, { place: 'sheet' });
  assert.deepEqual(both.print, { instr: 'On paper.', instrDoc: null, place: 'lesson' });
});
