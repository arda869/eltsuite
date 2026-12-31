// Support for one learner: where their reading settings start, the words they read about it, and one full stop.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
const stub = { name: 'stub', setup(b) { b.onResolve({ filter: /^(react|firebase\/.*|\.\/firebase)$/ }, (a) => ({ path: a.path, namespace: 's' })); b.onLoad({ filter: /.*/, namespace: 's' }, () => ({ contents: 'export const createContext=()=>({}),useContext=()=>null,useEffect=()=>{},useState=()=>[],collection=0,deleteDoc=0,doc=0,onSnapshot=0,setDoc=0,db=0;' })); } };
const load = async (file) => { const out = await build({ entryPoints: [file], bundle: true, write: false, format: 'esm', plugins: [stub] }); return import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64')); };
const { withSupport, supportWords } = await load('src/lib/support.ts'), { endMark, quotedEnd } = await load('src/lib/fullStop.ts'), { lookOf } = await load('src/minigames/model.ts');

test('a teacher’s choice is where the reading settings start, and the learner’s own comes first', () => {
  const mia = { role: 'learner', classId: 'c', learnerId: 'l', displayName: 'Mia' }, set = { font: 'clear', size: 'XL', script: true };
  assert.deepEqual(withSupport(mia, set), { ...mia, textSize: 'XL', reading: { font: 'clear' } });
  assert.deepEqual(withSupport({ ...mia, reading: { contrast: true } }, set).reading, { font: 'clear', contrast: true });
  const own = { ...mia, textSize: 'M', reading: { font: 'default' } }; assert.deepEqual(withSupport(own, set), own);
  assert.equal(withSupport(mia, null), mia); assert.equal(withSupport(mia, { script: true }), mia); assert.equal(withSupport(null, set), null);
});
test('the learner reads what is on, in plain words', () => {
  assert.deepEqual(supportWords({ font: 'clear', size: 'L', script: true, simple: true, extra: 50 }), ['Clearer font', 'Large text', 'The script, with sound and video', 'Minigames with a simple look', '50% more time in tests and in games you play alone']);
  assert.deepEqual(supportWords({}), []); assert.deepEqual(supportWords(null), []);
});
test('the simple look is only for games that have looks, and comes before the teacher’s choice for the game', () => {
  assert.equal(lookOf({ game: 'bridge', look: 'young' }, 'adult', true), 'simple'); assert.equal(lookOf({ game: 'bridge', look: 'young' }, 'adult'), 'young'); assert.equal(lookOf({ game: 'bridge' }, 'adult'), 'adult');
});
test('words that end a sentence already get no second full stop', () => {
  assert.deepEqual(['when it rains.', 'when it rains', 'Really?', 'Stop!', 'Well…', 'He said “no.”', ''].map(endMark), ['', '.', '', '', '', '', '.']);
  assert.equal(quotedEnd('You need it when it rains.'), '“You need it when it rains.”'); assert.equal(quotedEnd('library'), '“library”.');
});
