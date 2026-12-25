// Learners’ names: signing in with a class code, and the short names shown in a live lesson.
import test from 'node:test';
import assert from 'node:assert/strict';
import { learnerNamed } from '../functions/learning/learner-name.js';
import { NAME_MAX, resolveLearner } from '../functions/learning/join.js';
import { LEARNER_NAME_MAX } from '../src/lib/joining.ts';
import { readFileSync } from 'node:fs';
import { shortName } from '../src/lib/shortNames.ts';

const roster = (...names) => names.map((name, i) => ({ id: `l${i}`, name }));
test('a class code takes a name however the phone writes it', () => {
  const list = roster('Sean O’Brien', 'Anne-Marie Le Roux', 'Işıl Demir', 'José Ruiz');
  for (const name of ["Sean O'Brien", 'sean o’brien', 'Sean  O`Brien ', 'Sean Oʼbrien', 'SEAN O´BRIEN']) assert.equal(learnerNamed(list, name)?.id, 'l0', name);
  for (const name of ['Anne‑Marie Le Roux', 'anne - marie le roux']) assert.equal(learnerNamed(list, name)?.id, 'l1', name);
  for (const name of ['ışıl demir', 'IŞIL DEMİR']) assert.equal(learnerNamed(list, name)?.id, 'l2', name);
  for (const name of ['Jose Ruiz', 'JOSE RUIZ', 'Jose\u0301 Ruiz']) assert.equal(learnerNamed(list, name)?.id, 'l3', name);
  assert.equal(learnerNamed(roster('Łukasz Bąk', 'Søren'), 'Lukasz Bak')?.id, 'l0');
  assert.equal(learnerNamed(roster('Y', 'Yan'), 'y')?.id, 'l0', 'a name of one letter');
  assert.equal(learnerNamed(list, 'Sean Brien'), null);
});
test('two learners are never taken for each other', () => {
  const two = roster("Dan O'Neil", 'Dan O’Neil');
  assert.equal(learnerNamed(two, 'Dan O’Neil')?.id, 'l1', 'written the same');
  assert.equal(learnerNamed(two, 'Dan O`Neil'), null, 'it could be either');
  assert.equal(learnerNamed(roster('Ada Bell', 'ada bell'), 'Ada Bell'), null);
});
test('learners whose names differ only in an accent are told apart, or not at all', () => {
  const two = roster('José Ruiz', 'Jose Ruiz');
  assert.equal(learnerNamed(two, 'José Ruiz')?.id, 'l0');
  assert.equal(learnerNamed(two, 'jose ruiz')?.id, 'l1');
  assert.equal(learnerNamed(roster('José Ruiz', 'Josè Ruiz'), 'Jose Ruiz'), null);
});
test('a short name says which Mia', () => {
  const all = ['Mia Kaya', 'Mia Lind', 'Leo Park', 'Ana Silva', 'Ana Sousa', 'Zoe'];
  assert.deepEqual(all.map((n) => shortName(n, all)), ['Mia K.', 'Mia L.', 'Leo', 'Ana Silva', 'Ana Sousa', 'Zoe']);
  assert.equal(shortName('Mia Kaya', ['Mia Kaya', 'mia  kaya']), 'Mia', 'the same person twice');
});
test('the longest name a teacher can add is one its learner can sign in with', async () => {
  assert.equal(LEARNER_NAME_MAX, NAME_MAX, 'the app and the server take the same length');
  const from = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
  assert.match(from('pages/LearnerJoin.tsx'), /<NameField max=\{LEARNER_NAME_MAX\}/, 'the sign-in box takes all of it');
  assert.match(from('lib/learners.ts'), /slice\(0, LEARNER_NAME_MAX\)/);
  const name = 'Alexandria Konstantinopoulou-Papadopoulos '.repeat(3).slice(0, NAME_MAX - 1) + 'x';
  const db = { doc: (path) => ({ get: async () => (path.startsWith('classCodes/') ? { data: () => ({ roster: [{ id: 'l1', name }] }), get: () => 'B1' } : { data: () => undefined }) }), runTransaction: (fn) => fn({ get: async () => ({ data: () => undefined }), set() {} }) };
  assert.equal((await resolveLearner(db, { code: 'ABC-123', name, address: 'x' })).learnerId, 'l1');
  await assert.rejects(resolveLearner(db, { code: 'ABC-123', name: name + 'y', address: 'x' }));
  assert.equal(learnerNamed([{ id: 'l2', name: '李' }], '李').id, 'l2'); await assert.rejects(resolveLearner(db, { code: 'ABC-123', name: '李', address: 'x' }), { code: 'not-found' }, 'one letter is a name too');
});
