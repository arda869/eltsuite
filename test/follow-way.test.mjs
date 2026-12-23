// Who does a task is one choice, under Teach live: drawing boards and shared documents follow it.
// Run with: node --test test/follow-way.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
const out = await build({ stdin: { contents: "export * from './src/lib/followWay.ts'; export { interactionOf } from './src/lib/interaction.ts'; export { offersInteraction } from './src/lib/taskPane.ts';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', external: ['react'] });
const { writeFile, rm } = await import('node:fs/promises');
const file = new URL(`./.follow-way-${process.pid}.mjs`, import.meta.url);
await writeFile(file, out.outputFiles[0].text);
const m = await import(file.href).finally(() => rm(file, { force: true }));
const doc = (...content) => ({ type: 'doc', content });
const board = (attrs = {}) => ({ type: 'drawBoard', attrs: { id: 'b1', scope: 'class', groupSet: '', ...attrs } });
const shared = (attrs = {}) => ({ type: 'collab', attrs: { docKey: 'k1', scope: 'group', groupSet: '', ...attrs } });

test('a board and a document go to the people the task is for', () => {
  const d = doc({ type: 'blockquote', content: [board()] }, shared());
  assert.deepEqual(m.spacesIn(m.followWay(d, 'groups', 'set1')).map((n) => [n.attrs.scope, n.attrs.groupSet]), [['group', 'set1'], ['group', 'set1']]);
  assert.deepEqual(m.spacesIn(m.followWay(d, 'own')).map((n) => n.attrs.scope), ['solo', 'solo']);
  assert.deepEqual(m.spacesIn(m.followWay(d, 'class', 'set1')).map((n) => n.attrs.scope), ['class', 'class']);
  assert.equal(d.content[0].content[0].attrs.scope, 'class', 'the task given was changed');
});
test('nothing is written when it already agrees, and a file from My Files stays one document', () => {
  const same = doc(board()); assert.equal(m.followWay(same, 'class'), same);
  const file = doc(shared({ scope: 'class', fileDoc: 'f1' })); assert.equal(m.followWay(file, 'own'), file); assert.equal(m.spacesIn(file).length, 0);
});
test('a task saved before opens the way its board or document said, until the teacher chooses', () => {
  assert.equal(m.interactionOf({ content: doc(board()) }), 'class');
  assert.equal(m.interactionOf({ content: doc(board({ scope: 'solo' })) }), 'own');
  assert.equal(m.interactionOf({ content: doc(shared()) }), 'groups');
  assert.equal(m.interactionOf({ interaction: 'own', content: doc(board()) }), 'own');
  assert.ok(m.offersInteraction(doc(board())), 'Teach live does not offer the choice');
});
test('a task with questions keeps its own way: learners’ answers are never shared because of a board beside them', () => {
  const gap = { type: 'paragraph', content: [{ type: 'gap', attrs: { id: 'g1', answers: ['a'] } }] };
  assert.equal(m.interactionOf({ content: doc(gap, board()) }), 'own');
});
