// What a change in an element's settings does to the words already in it: a dialogue's speakers, a plan's stages.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const { outputFiles } = await build({
  stdin: { contents: "export * from './src/editor/dialogueSpeakers.ts'; export * from './src/training/frameworks.ts';", resolveDir: new URL('..', import.meta.url).pathname, loader: 'ts' },
  bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'silent',
  // The words for a trainer's own trainees come from the person signed in: here they are as written.
  plugins: [{ name: 'terms', setup(b) { b.onResolve({ filter: /\/terms$/ }, () => ({ path: 'terms', namespace: 'terms' })); b.onLoad({ filter: /.*/, namespace: 'terms' }, () => ({ contents: 'export const tr = (t) => t;' })); } }],
});
const { withoutSpeaker, withStages, FRAMEWORKS } = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'));
const stagesOf = (k) => FRAMEWORKS.find((f) => f.k === k).stages;

test('removing a speaker leaves everyone else their own lines', () => {
  const names = ['Ana', 'Ben', 'Cleo'], who = [0, 1, 2, 0, 2], next = withoutSpeaker(names, who, 0);
  assert.deepEqual(next.speakers, ['Ben', 'Cleo']);
  who.forEach((w, i) => { if (w !== 0) assert.equal(next.speakers[next.who[i]], names[w]); });
  assert.ok(next.who.every((w) => w >= 0 && w < 2));
  // The line of the one who went is not said by the person who speaks next.
  assert.equal(next.who[0], 1);
  assert.deepEqual(withoutSpeaker(names, [2, 1, 0], 2), { speakers: ['Ana', 'Ben'], who: [0, 1, 0] });
});

test('a framework fills only the empty stages of a plan', () => {
  const v = { n: '3', 's0.stage': 'My warm-up', 's1.proc': 'Pairs talk.', 's2.stage': '' }, p = withStages(v, stagesOf('ppp')), next = { ...v, ...p };
  assert.equal(next['s0.stage'], 'My warm-up');
  assert.equal(p['s0.aim'], undefined);
  assert.equal(next['s1.stage'], 'Presentation');
  assert.equal(next['s1.proc'], 'Pairs talk.');
  assert.equal(next['s2.stage'], 'Controlled practice');
  assert.equal(next.n, '5');
});
test('a plan with more stages than the framework keeps them', () => {
  const v = { n: '4', ...Object.fromEntries([0, 1, 2, 3].map((i) => [`s${i}.stage`, `Stage ${i}`])) };
  assert.deepEqual({ ...v, ...withStages(v, stagesOf('esa')) }, v);
});
test('another framework takes the place of one nobody has touched', () => {
  const ppp = withStages({}, stagesOf('ppp')), esa = { ...ppp, ...withStages(ppp, stagesOf('esa')) };
  assert.equal(esa.n, '3');
  assert.deepEqual([0, 1, 2].map((i) => esa[`s${i}.stage`]), ['Engage', 'Study', 'Activate']);
});
