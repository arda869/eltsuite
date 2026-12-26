import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { classMistakes } from '../functions/ai/class-mistakes.js';
import { RATE } from '../functions/pronunciation/measure.js';
import { checkRows, decide, NEEDS, readTable, report, words } from '../scripts/pronunciation-check.mjs';

const TEXT = 'They live near the station, but they leave early.';
const table = `recording,sentence,word,area,teacher,other,syllable\r\nmia.wav,"${TEXT}",leave,vowels,not clear,live,\r\nmia.wav,"${TEXT}",live,vowels,Clear,leave,\n`;
let t = 0;
const word = (w, list) => { const start = t, sounds = list.map(([expected, heard, long]) => { const s = { expected, heard, confidence: 0.96, start: t, end: t + long }; t = s.end; return s; }); return { word: w, start, end: t, confidence: 0.95, sounds }; };
const voice = Float32Array.from({ length: RATE * 3 }, (_, i) => Math.sin(i / 20) * 0.3);
const heard = (vowel, long) => { t = 0.2; return { words: [word('they', [['dh', 'dh', 0.1], ['ey', 'ey', 0.15]]), word('live', [['l', 'l', 0.1], ['ih', 'ih', 0.09], ['v', 'v', 0.1]]), word('leave', [['l', 'l', 0.1], ['iy', vowel, long], ['v', 'v', 0.1]]), word('early', [['er', 'er', 0.18], ['l', 'l', 0.1], ['iy', 'iy', 0.12]])] }; };

test('the table is read with its commas, and says which row is wrong', () => {
  const rows = checkRows(readTable(table));
  assert.deepEqual(rows.map((r) => [r.recording, r.sentence, r.word, r.clear]), [['mia.wav', TEXT, 'leave', false], ['mia.wav', TEXT, 'live', true]]);
  assert.throws(() => checkRows(readTable(table.replace('vowels', 'accent'))), /Row 2: the area is one of/);
  assert.throws(() => checkRows(readTable(table.replace('not clear', 'bad'))), /Row 2: the teacher/);
  assert.throws(() => checkRows(readTable(table.replace('mia.wav', '../mia.wav'))), /no folder/);
});
test('the rules are compared with what the teacher heard', () => {
  const rows = checkRows(readTable(table));
  assert.deepEqual(decide(rows, heard('ih', 0.09), voice).map((r) => r.tool), ['not clear', 'clear']);
  assert.deepEqual(decide(rows, heard('iy', 0.2), voice).map((r) => r.tool), ['clear', 'clear']);
});
test('an area passes only with enough judgements, and never when it corrects what was clear', () => {
  const row = (clear, tool, i) => ({ area: 'vowels', recording: `r${i % 40}`, clear, tool });
  const good = [...Array(70)].map((_, i) => row(true, 'clear', i)).concat([...Array(40)].map((_, i) => row(false, i < 36 ? 'not clear' : 'clear', i)));
  const [a] = report(good); assert.ok(a.passes); assert.equal(a.recordings, 40); assert.equal(a.missed, 0.1); assert.match(words([a], '2027-02-01'), /vowels: \{ on: '2027-02-01', recordings: 40, agrees: 0\.964, wrong: 0\.000 \}/);
  assert.equal(report([...good, row(true, 'not clear', 1), row(true, 'not clear', 2)])[0].passes, false);
  assert.equal(report(good.slice(0, NEEDS.judgements - 1))[0].passes, false);
  // “Not sure” counts for neither side.
  assert.equal(report([...good, ...[...Array(50)].map((_, i) => row(true, 'not sure', i))])[0].agrees, a.agrees);
});

test('the class summary comes only from feedback that was sent, the newest of each learner', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'say-'));
  try {
    await build({ entryPoints: ['src/pronunciation/summary.ts'], outfile: join(dir, 's.mjs'), bundle: true, format: 'esm', logLevel: 'error' });
    const { sayRows } = await import(pathToFileURL(join(dir, 's.mjs')).href);
    const back = (work, more = {}) => ({ file: 'f', at: 1, clear: '', work, ...more }), v = { text: 'Hold it.', words: ['leave'], area: 'vowels' };
    const rows = sayRows([
      { uid: 'a', name: 'Ana', say: [back([{ text: 'Old.', words: ['boat'], area: 'bv' }]), back([v])] }, { uid: 'k', name: 'Ken', say: [back([v, { text: 'Slower, please.', words: [] }])] },
      { uid: 'l', name: 'Leo', say: [back([], { words: [{ word: 'leave', ok: false }, { word: 'live', ok: true }] })] }, { uid: 'm', name: 'Mia' }]);
    assert.deepEqual(rows.map((r) => r.uid), ['a', 'k', 'l']);
    const all = classMistakes(rows);
    assert.deepEqual([all[0].label, all[0].learners, all[0].who.map((w) => w.name), all[0].examples[0].quote], ['Long and short vowels', 2, ['Ana', 'Ken'], 'leave']);
    assert.deepEqual(all.map((m) => m.label).sort(), ['Long and short vowels', 'Your own comments', '“leave”']);
    assert.ok(!all.some((m) => m.label === 'b and v'), 'older feedback is not counted');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
