// Learners’ names: signing in with a class code, and the short names shown in a live lesson.
import test from 'node:test';
import assert from 'node:assert/strict';
import { learnerNamed } from '../functions/learning/learner-name.js';
import { NAME_MAX, TRIES, resolveLearner } from '../functions/learning/join.js';
import { LEARNER_NAME_MAX } from '../src/lib/joining.ts';
import { readFileSync } from 'node:fs';
import { shortName } from '../src/lib/shortNames.ts';

/** The class's code and the counts of tries. */
const codes = (list) => { const kept = {}; return { kept, doc: (path) => ({
  get: async () => (path.startsWith('classCodes/') ? { data: () => ({ roster: list }), get: () => 'B1' } : { data: () => kept[path] }),
  set: async (v) => { kept[path] = { ...v, count: (kept[path]?.count ?? 0) + v.count.operand }; },
}) }; };
const roster = (...names) => names.map((name, i) => ({ id: `l${i}`, name }));
test('a name with a nickname in brackets: either works, when it fits one learner only', () => {
  const list = roster('Elif Yıldız (Elfy)', 'Can Demir', 'Alexandra (Sasha) Petrova', 'Ali Kaya [Aliş]');
  for (const name of ['Elif Yıldız (Elfy)', 'Elif Yildiz', 'elif yıldız', 'Elfy', 'ELFY', 'Elfy Yıldız']) assert.equal(learnerNamed(list, name)?.id, 'l0', name);
  for (const name of ['Alexandra Petrova', 'sasha', 'Sasha Petrova']) assert.equal(learnerNamed(list, name)?.id, 'l2', name);
  assert.equal(learnerNamed(list, 'alis')?.id, 'l3');
  for (const name of ['Elif', 'Yıldız', 'Petrova', '()', '', '(']) assert.equal(learnerNamed(list, name), null, name);
  assert.equal(learnerNamed(roster('Elif Yıldız (Elfy)', 'Elif Kaya (Elfy)'), 'Elfy'), null, 'two with one nickname');
  assert.equal(learnerNamed(roster('Elif Yıldız (Elfy)', 'Elif Kaya (Elfy)'), 'Elif Kaya')?.id, 'l1');
  assert.equal(learnerNamed(roster('Elif Yıldız (A)', 'Elif Yıldız (B)'), 'Elif Yıldız'), null, 'two with one name');
  assert.equal(learnerNamed(roster('Elif Yıldız (A)', 'Elif Yıldız (B)'), 'Elif Yıldız (B)')?.id, 'l1');
  assert.equal(learnerNamed(roster('Deniz (Can)', 'Can'), 'Can')?.id, 'l1', 'a whole name comes before a nickname');
  assert.equal(learnerNamed(roster('Ada ()', 'Bo (   )'), 'Ada'), null);
});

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
test('two hundred short names among two hundred people take no time', () => {
  const all = Array.from({ length: 200 }, (_, i) => `Name${i % 20} Family${i}`);
  for (const n of all) shortName(n, all);
  const from = performance.now();
  for (let times = 0; times < 20; times++) for (const n of all) shortName(n, all);
  assert.ok(performance.now() - from < 400, `${Math.round(performance.now() - from)} ms for twenty screens`);
});
test('the longest name a teacher can add is one its learner can sign in with', async () => {
  assert.equal(LEARNER_NAME_MAX, NAME_MAX, 'the app and the server take the same length');
  const from = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
  assert.match(from('pages/LearnerJoin.tsx'), /<NameField max=\{LEARNER_NAME_MAX\}/, 'the sign-in box takes all of it');
  assert.match(from('lib/learners.ts'), /slice\(0, LEARNER_NAME_MAX\)/);
  const name = 'Alexandria Konstantinopoulou-Papadopoulos '.repeat(3).slice(0, NAME_MAX - 1) + 'x';
  const db = codes([{ id: 'l1', name }]);
  assert.equal((await resolveLearner(db, { code: 'ABC-123', name, address: 'x' })).learnerId, 'l1');
  await assert.rejects(resolveLearner(db, { code: 'ABC-123', name: name + 'y', address: 'x' }));
  assert.equal(learnerNamed([{ id: 'l2', name: '李' }], '李').id, 'l2'); await assert.rejects(resolveLearner(db, { code: 'ABC-123', name: '李', address: 'x' }), { code: 'not-found' }, 'one letter is a name too');
});
test('two hundred learners sign in from one school in the same second; guesses at names still run out', async () => {
  const year = roster(...Array.from({ length: 200 }, (_, i) => `Learner Number${i}`)), db = codes(year), signIn = (name, address = 'school') => resolveLearner(db, { code: 'ABC-123', name, address });
  const said = await Promise.all(year.map((l) => signIn(l.name)));
  assert.deepEqual(said.map((s) => s.learnerId), year.map((l) => l.id));
  const same = await Promise.allSettled(Array.from({ length: 6 }, () => signIn('Learner Number3', 'home')));
  assert.equal(same.filter((s) => s.status === 'rejected').length >= 1, true, 'one name, five tries');
  const small = codes(year.slice(0, 20)), guesses = await Promise.allSettled(Array.from({ length: 300 }, (_, i) => resolveLearner(small, { code: 'ABC-123', name: `Learner Number${i}`, address: 'x' })));
  assert.ok(guesses.filter((g) => g.status === 'fulfilled' || g.reason.code === 'not-found').length <= TRIES, 'made at the same moment, they are counted all the same');
  await assert.rejects(resolveLearner(small, { code: 'ABC-123', name: 'Learner Number1', address: 'x' }), { code: 'resource-exhausted' });
  assert.ok(Object.values(small.kept).every((c) => c.expiresAt instanceof Date), 'the counts are cleared later');
});
