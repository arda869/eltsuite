// Several files added to My Files at once: every one is kept as what it is, and each that can't be is named with its reason.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CantAdd, leftOutLine, leftOutTitle, opensAlone, uploadEach, uploadKind } from '../src/lib/uploadPlan.ts';

const f = (name, type = '') => ({ name, type });
const mixed = [f('a.wav', 'audio/wav'), f('b.wav', 'audio/wav'), f('one.pdf', 'application/pdf'), f('two.PDF'), f('w1.docx'), f('w2.docx'), f('clip.mp4', 'video/mp4'), f('p.png', 'image/png'), f('n.txt', 'text/plain')];

test('what each file is, also when the computer sends no type', () => {
  assert.deepEqual(mixed.map(uploadKind), ['sound', 'sound', 'pdf', 'pdf', 'word', 'word', 'video', 'picture', 'other']);
  assert.equal(uploadKind(f('song.mp3')), 'sound');
  assert.equal(uploadKind(f('film.mov')), 'video');
});
test('only one file on its own opens straight away', () => {
  assert.equal(opensAlone([mixed[2]]), true);
  assert.equal(opensAlone([mixed[7]]), false);
  assert.equal(opensAlone([mixed[2], mixed[4]]), false);
});
test('every file is saved, in order, and one that fails stops nothing', async () => {
  const kept = [], said = [], was = console.error;
  console.error = () => {};
  const left = await uploadEach(mixed, async (x, kind) => {
    if (x.name === 'b.wav') throw new CantAdd('it’s 45 minutes long.');
    if (x.name === 'one.pdf') throw new Error('offline');
    kept.push(`${kind} ${x.name}`);
  }, (x, n, of) => said.push(`${x.name} ${n}/${of}`));
  console.error = was;
  assert.deepEqual(kept, ['sound a.wav', 'pdf two.PDF', 'word w1.docx', 'word w2.docx', 'video clip.mp4', 'picture p.png', 'other n.txt']);
  assert.equal(said.length, mixed.length);
  assert.deepEqual(left.map(leftOutLine), ['“b.wav”: it’s 45 minutes long.', '“one.pdf”: the upload didn’t finish. Check your connection and try again.']);
  assert.equal(leftOutTitle(left.length, mixed.length), 'We couldn’t add 2 of the files.');
});
