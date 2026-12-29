// Names pasted as a list: one learner each, but only after asking (src/lib/nameList.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const out = await build({ entryPoints: [new URL('../src/lib/nameList.ts', import.meta.url).pathname], bundle: true, write: false, format: 'esm' });
const { readNames } = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
const three = ['Mia', 'Leo', 'Ana'];

test('one name on each line is taken as it is, with nothing to ask', () => {
  for (const t of ['Mia\nLeo\nAna', ' Mia \r\n\n Leo\n Ana\n', 'Mia,\nLeo,\nAna;']) assert.deepEqual(readNames(t), { lines: three, split: null }, t);
  assert.deepEqual(readNames('Sofia Rossi\nJean-Luc O’Neil\nMia (Year 3, B)'), { lines: ['Sofia Rossi', 'Jean-Luc O’Neil', 'Mia (Year 3, B)'], split: null });
  assert.deepEqual(readNames('  \n '), { lines: [], split: null });
});
test('names in one line are offered as one learner each', () => {
  for (const t of ['Mia, Leo, Ana', 'Mia,Leo,Ana,', 'Mia; Leo; Ana', 'Mia\tLeo\tAna', '1. Mia 2. Leo 3. Ana', '1) Mia, 2) Leo, 3) Ana', '1. Mia\n2. Leo\n3. Ana', '- Mia\n- Leo\n- Ana', '• Mia\n• Leo\n• Ana', '1\tMia\n2\tLeo\n3\tAna', 'Mia, Leo\nAna', 'Mia、Leo、Ana']) assert.deepEqual(readNames(t).split, three, t);
});
test('a surname with a comma can always stay one name', () => {
  assert.deepEqual(readNames('Smith, Anna'), { lines: ['Smith, Anna'], split: ['Smith', 'Anna'] });
  assert.deepEqual(readNames('Smith, Anna; Jones, Bob').split, ['Smith, Anna', 'Jones, Bob']);
  // Two columns of a spreadsheet: kept, they are a first name and a surname.
  assert.deepEqual(readNames('Anna\tSmith\nBob\tJones').lines, ['Anna Smith', 'Bob Jones']);
});
