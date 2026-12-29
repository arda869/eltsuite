// One sound at a time, and what stops a recording while it plays.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
const load = async (file, stubs = {}) => {
  const out = await build({ entryPoints: [file], bundle: true, write: false, format: 'esm', platform: 'neutral', plugins: [{ name: 'stubs', setup(b) { for (const [k, code] of Object.entries(stubs)) { b.onResolve({ filter: new RegExp(k + '$') }, (a) => ({ path: a.path, namespace: 'stub', pluginData: code })); } b.onLoad({ filter: /.*/, namespace: 'stub' }, (a) => ({ contents: a.pluginData })); } }] });
  return import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
};
test('starting one sound stops the one before it, and only that one', async () => {
  const { claimSound, releaseSound, quietSounds, soundIsOn } = await load('src/lib/oneSound.ts'), log = [], a = {}, b = {};
  claimSound(a, () => log.push('a')); claimSound(a, () => log.push('a')); assert.deepEqual(log, []);
  claimSound(b, () => log.push('b')); assert.deepEqual(log, ['a']);
  releaseSound(a); assert.ok(soundIsOn(), 'one that has stopped can’t let go of another'); releaseSound(b); assert.ok(!soundIsOn());
  claimSound(a, () => log.push('a')); quietSounds(); assert.deepEqual(log, ['a', 'a']); assert.ok(!soundIsOn());
});
test('a recording stops at a pause point once, after each line, at the end of a part, and silences a speaker', async () => {
  globalThis.told = [];
  const { Rules } = await load('src/media/rules.ts', { 'lib/liveAudio': 'export const broadcast=(x)=>globalThis.told.push(x)' });
  let t = 0, on = true, quiet = false; const s = { now: () => t, long: () => 60, rate: () => 1, pause: () => { on = false; }, seek: (x) => { t = x; r.moved(x); }, duck: (q) => { quiet = q; } }, r = new Rules(s, () => {});
  const run = (from, to) => { t = from; on = true; r.started(); for (; on && t < to; t = Math.round((t + 0.05) * 100) / 100) { r.tick(t); if (!on) break; } return t; };
  r.set({ points: [{ id: 'p', t: 2, name: 'x' }] });
  assert.equal(run(0, 5), 2); assert.equal(r.open.id, 'p'); assert.equal(run(1.5, 5), 5, 'it stops there once'); r.fresh(); assert.equal(run(0, 5), 2);
  r.set({ points: [], said: [{ i: 0, a: 0, b: 3, who: 'A', text: '' }, { i: 1, a: 3, b: 6, who: 'B', text: '' }, { i: 2, a: 6, b: 9, who: 'A', text: '' }], lineStop: true });
  assert.equal(run(0, 9), 3); assert.equal(run(3, 9), 6); r.set({ lineStop: false, muted: ['B'] });
  run(2, 3.2); assert.ok(quiet); run(6, 6.2); assert.ok(!quiet);
  r.set({ muted: [] }); r.until = 4; assert.equal(run(2, 9), 4, 'from a moment to another'); assert.equal(run(2, 5), 5, 'that end was for once');
  r.set({ range: { a: 1, b: 2 } }); run(5, 9); assert.equal(t, 1, 'a selected part goes back to its start');
  r.set({ range: null, tells: 'm' }); t = 1; r.started(); r.stopped(); assert.deepEqual(told.map((x) => [x.media, x.playing]), [['m', true], ['m', false]]);
});
