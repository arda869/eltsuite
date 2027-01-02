// A recording with a number of plays: when one counts, and what gives none back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const stub = { name: 'stub', setup(b) { b.onLoad({ filter: /[\\/]src[\\/]lib[\\/]firebase\.ts$/ }, () => ({ contents: 'export const db={},app={},rtdb={},auth={},storage={};' })); b.onLoad({ filter: /[\\/]src[\\/]lib[\\/]liveAudio\.ts$/ }, () => ({ contents: 'export const learnerMayPlay=()=>!globalThis.classPlays;' })); } };
const out = await build({ entryPoints: ['src/media/plays.ts'], bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'silent', jsx: 'automatic', banner: { js: `import{createRequire}from'node:module';const require=createRequire(${JSON.stringify(import.meta.url)});` }, plugins: [stub] });
const { PlayCount } = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].contents).toString('base64'));
const count = (allowed = 2, long = 60) => Object.assign(new PlayCount(), { allowed, long });
/** Heard from one second to another, as the player tells it. */
const hear = (c, from, to) => { for (let t = from; t <= to + 1e-9; t += 0.1) c.hear(t); };

test('a play counts when it starts, not at its end', () => {
  const c = count(); hear(c, 0, 0.1); assert.equal(c.left, 2, 'nothing has been heard yet'); hear(c, 0.2, 1); assert.equal(c.left, 1);
  hear(c, 1, 30); c.hear(30); hear(c, 30, 60); assert.equal(c.left, 1, 'pausing is the same play'); c.over(); assert.equal(c.spent, false);
  hear(c, 0, 2); assert.deepEqual([c.left, c.spent], [0, false], 'the last one goes on to its end'); hear(c, 2, 60); c.over(); assert.equal(c.spent, true);
});
test('a play that begins again is another one', () => { const c = count(); hear(c, 0, 20); hear(c, 0, 1); assert.equal(c.left, 0); });
test('one the connection cut off in its first seconds goes on as the same play', () => {
  const c = count(); hear(c, 0, 3); c.broke(); hear(c, 0, 10); assert.equal(c.left, 1); hear(c, 0, 1); assert.equal(c.left, 0, 'once');
  const late = count(); hear(late, 0, 20); late.broke(); hear(late, 0, 1); assert.equal(late.left, 0, 'most of it was heard');
});
test('a very short sound counts, and what the teacher plays doesn’t', () => {
  const c = count(2, 0.4); hear(c, 0, 0.4); c.over(); assert.equal(c.left, 1);
  globalThis.classPlays = true; const x = count(); hear(x, 0, 30); x.over(); assert.equal(x.left, 2); globalThis.classPlays = false;
});
