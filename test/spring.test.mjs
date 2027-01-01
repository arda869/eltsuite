// How something moves once a finger lets go of it (src/lib/spring.ts): on at the finger's speed, to rest where it belongs, never past it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const bundle = await build({ stdin: { contents: `export * from './src/lib/spring.ts'; export { T } from './src/lib/motion.ts'`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'error' });
const mod = { exports: {} }; new Function('module', 'exports', bundle.outputFiles[0].text)(mod, mod.exports);
const m = mod.exports;

test('it never goes past the end, however quick the finger was, and is there on time', () => {
  for (const far of [3, 40, 200, 844]) for (const speed of [0, 0.3, 1, 3, 20]) for (const leaves of [false, true]) {
    const s = m.spring(far, speed, leaves);
    let was = 0;
    for (let t = 0; t <= s.ms; t++) { const p = s.at(t); assert.ok(p >= was - 1e-9 && p <= 1 + 1e-9, `${far} px at ${speed}: ${p} after ${was}`); was = p; }
    assert.equal(s.at(s.ms), 1); assert.ok(s.ms <= m.T.pane + 1, `${far} px at ${speed} takes ${s.ms} ms`);
  }
});
test('it goes on at the speed the finger had', () => {
  for (const [far, speed] of [[300, 0.5], [300, 2], [150, 4]]) for (const leaves of [false, true]) {
    const first = m.spring(far, speed, leaves).at(0.01) * far / 0.01;
    assert.ok(Math.abs(first - speed) < speed * 0.02 + 0.01, `${speed} px/ms goes on at ${first}`);
  }
});
test('a quick finger is quicker there, and a slow one takes a pane’s time', () => {
  const [slow, some, quick] = [0, 1, 4].map((v) => m.spring(300, v).ms);
  assert.ok(Math.abs(slow - m.T.pane) <= 2, `${slow}`); assert.ok(quick < some && some < slow, `${[slow, some, quick]}`);
  assert.ok(m.spring(300, 0, true).ms < slow, 'what leaves the screen doesn’t brake at its edge');
});
test('one that was going the other way turns gently, within a few px, and nothing drags on', () => {
  for (const far of [20, 60, 300]) { const s = m.spring(far, -5); let least = 0; for (let t = 0; t <= s.ms; t++) least = Math.min(least, s.at(t) * far); assert.ok(least > -6 && least < 0, `${least}`); assert.ok(s.ms <= m.T.pane * 1.4); }
});
test('what is between two places, whatever says it', () => {
  assert.equal(m.between('0 120px', '0 0', 0.5), '0 60px'); assert.equal(m.between('-80px 0', '0px 0', 0.25), '-60px 0');
  assert.equal(m.between('translate(10px, -4px) scale(2)', 'translate(0px, 0px) scale(1)', 0.5), 'translate(5px, -2px) scale(1.5)');
  assert.equal(m.between('0.4', '1', 1), '1'); assert.deepEqual(m.wayOf('12px 0', '-8px 0'), { x: -20, y: 0 }); assert.deepEqual(m.wayOf(undefined, undefined), { x: 0, y: 0 });
  const f = m.frames({ translate: '40px 0', opacity: 0.4 }, { translate: '0 0', opacity: 1 }, m.spring(40, 1));
  assert.deepEqual(f[0], { translate: '40px 0', opacity: '0.4' }); assert.deepEqual(f.at(-1), { translate: '0px 0', opacity: '1' });
});
test('what it holds back can be told the other way round, so a finger that catches it moves nothing', () => {
  for (const d of [12, 60, 200]) assert.ok(Math.abs(m.reach(m.held(-d, false, 390), false, 390) + d) < 1e-6);
  assert.equal(m.reach(77, true, 390), 77);
});
test('two fingers past the smallest or the largest give a tenth at most', () => {
  assert.deepEqual(m.stretch(2, 1, 4), { size: 2, more: 1 });
  const small = m.stretch(0.7, 1, 4), tiny = m.stretch(0.1, 1, 4), large = m.stretch(6, 1, 4);
  assert.equal(small.size, 1); assert.ok(small.more < 1 && tiny.more < small.more && tiny.more > 0.9); assert.equal(large.size, 4); assert.ok(large.more > 1 && large.more < 1.1);
});
test('a press is the same few px on a small button and a wide row', () => {
  assert.equal(m.pressedSize(44, 44), 0.985); assert.equal(m.pressedSize(120, 40), 0.985);
  for (const wide of [250, 358, 800]) assert.ok(Math.abs((1 - m.pressedSize(wide, 60)) * wide - 2) < 1e-6);
});

test('thrown over several places it keeps its own speed, never passes the end, and is there within the longest time', () => {
  for (const far of [3, 110, 390, 1400]) for (const speed of [0, 0.3, 1, 3, 20]) {
    const longest = m.T.pane * 3.5, s = m.coast(far, speed, longest);
    let was = 0;
    for (let t = 0; t <= s.ms; t += 4) { const x = far * s.at(t); assert.ok(x <= far + 0.01 && x >= was - 0.01, `${far} at ${speed}: ${x} after ${was}`); was = x; }
    assert.ok(s.ms <= longest + 1, `${far} at ${speed} takes ${s.ms} ms`); assert.equal(s.at(s.ms), 1);
  }
});
