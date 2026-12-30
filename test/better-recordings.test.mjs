// Tidy up, one sentence recorded again, and the names of new recordings: the sums behind them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const outfile = join(await mkdtemp(join(tmpdir(), 'better-recordings-')), 'm.mjs');
await build({ stdin: { contents: ['tidy', 'resay', 'recordingName', 'mix', 'fileNames'].map((f) => `export * from './src/lib/${f}';`).join('\n') + "\nexport { voiceSpans } from './src/lib/listening';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent', plugins: [{ name: 'no-firebase', setup(b) { b.onResolve({ filter: /firebase/ }, (a) => ({ path: a.path, namespace: 'none' })); b.onLoad({ filter: /.*/, namespace: 'none' }, () => ({ contents: 'module.exports = new Proxy({}, { get: () => () => undefined })', loader: 'js' })); } }] });
const M = await import(pathToFileURL(outfile));

let n = 0;
const id = () => 'n' + n++;
const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what ?? 'near'}: ${a} is not ${b} (within ${by})`);
const clip = (id, at, len, more = {}) => ({ id, src: 'x', a: 0, b: len, at, gain: 1, fx: '', fadeIn: 0, fadeOut: 0, ...more });
const track = (id, clips, more = {}) => ({ id, name: id, kind: 'voice', clips, gain: 1, mute: false, solo: false, noise: 0, echo: 0, ...more });
const line = (id, tr, a, b, text = id) => ({ id, text, track: tr, a, b });
const project = (tracks, lines = [], markers) => ({ tracks, lines, gain: 1, loud: false, ...(markers ? { markers: markers.map((t, i) => ({ id: 'k' + i, t, name: `Marker ${i + 1}` })) } : {}) });
const said = (spans) => (c) => spans.map(([a, b]) => [c.at + a - c.a, c.at + b - c.a]).filter(([a]) => a >= c.at - 1e-9 && a < M.clipEnd(c));

// ------------------------------------------------------------ Tidy up
test('the silence at both ends goes, with a little left around the words, and every voice is evened out', () => {
  const p = project([track('v', [clip('c', 0, 15)])], [line('l1', 'v', 0, 5), line('l2', 'v', 9, 15)], [0.5, 7, 14.8]), plan = M.tidyPlan(p, said([[2, 5], [9, 12]]));
  near(plan.start, 1.75, 1e-9); near(plan.end, 2.65, 1e-9); assert.deepEqual(plan.even, ['v']);
  const q = M.tidyUp(p, plan, id), [c] = q.tracks[0].clips;
  near(M.projectLen(q), 10.6, 1e-6); near(c.a, 1.75, 1e-6); near(c.b, 12.35, 1e-6); assert.equal(c.at, 0); assert.equal(c.src, 'x', 'the raw sound is still the one played');
  assert.equal(q.tracks[0].even, true); assert.equal(p.tracks[0].even, undefined, 'the project it came from is untouched, so Undo brings it back');
  assert.deepEqual(q.lines.map((l) => [l.a, +l.b.toFixed(2)]), [[0, 3.25], [7.25, 10.6]]); assert.deepEqual(q.markers.map((m) => +m.t.toFixed(2)), [0, 5.25, 10.6], 'a pause point at the very end stays');
  assert.equal(M.tidied(plan), 'Cut 4 seconds of silence. The volume is even now.'); assert.equal(M.toTidy(plan), 'Tidy up cuts 4 seconds of silence and makes the volume even.');
  assert.ok(M.nothingToTidy(M.tidyPlan(q, said([[2, 5], [9, 12]]))), 'a second time there is nothing to do');
});
test('a click of the mouse at either end is not a word', () => {
  const plan = M.tidyPlan(project([track('v', [clip('c', 0, 10)])]), said([[0.02, 0.05], [2, 7], [9.9, 9.96]])); near(plan.start, 1.75, 1e-9); near(plan.end, 2.65, 1e-9);
});
test('music, effects and silences the teacher added are not cut, and words are never lost with the silence', () => {
  const music = project([track('v', [clip('c', 0, 10)]), track('m', [clip('d', 0, 12)], { music: true })]); let plan = M.tidyPlan(music, said([[3, 6]])); assert.deepEqual([plan.start, plan.end, plan.even], [0, 0, ['v']]);
  const gap = project([track('v', [clip('c', 0, 6), clip('s', 6, 4, { src: 'silence', caption: 'Repeat' })])]); plan = M.tidyPlan(gap, said([[3, 6]])); near(plan.start, 2.75, 1e-9); assert.equal(plan.end, 0);
  const p = project([track('v', [clip('c', 0, 10)])], [line('early', 'v', 0, 0.4), line('late', 'v', 9.5, 10)]), q = M.tidyUp(p, M.tidyPlan(p, said([[3, 6]])), id);
  assert.deepEqual(q.lines.map((l) => l.id), ['early', 'late']); assert.ok(q.lines.every((l) => l.b - l.a > 0.29 && l.a >= 0 && l.b <= M.projectLen(q) + 1e-9));
});
test('it says only what it did', () => {
  assert.equal(M.tidied({ start: 1, end: 0, even: [] }), 'Cut 1 second of silence.'); assert.equal(M.tidied({ start: 0, end: 0.4, even: [] }), 'Cut less than a second of silence.'); assert.equal(M.tidied({ start: 0, end: 0, even: ['v'] }), 'The volume is even now.');
  assert.equal(M.tidied({ start: 60, end: 5, even: [] }), 'Cut 1 minute 5 seconds of silence.'); assert.equal(M.toTidy({ start: 0, end: 0, even: [] }), 'The recording has no silence at the ends, and the volume is even.');
  assert.deepEqual(M.tidyPlan(project([track('v', [clip('c', 0, 3)])]), () => []), { start: 0, end: 0, even: ['v'] }, 'a recording with no voice in it is left whole');
});

// ------------------------------------------------------------ one sentence recorded again
const r2 = (x) => +x.toFixed(2);
test('a new take that is longer pushes what comes after it along, on every voice, with the script and the markers', () => {
  const p = project([track('v', [clip('c', 0, 10, { fx: 'phone' })]), track('w', [clip('d', 6, 2)]), track('m', [clip('e', 0, 12)], { music: true }), track('s', [clip('f', 7, 1)], { kind: 'sfx' })], [line('one', 'v', 0, 2), line('two', 'v', 3, 5), line('three', 'v', 6, 8), line('other', 'w', 6, 8)], [1, 4, 7]);
  const q = M.replacePart(p, 'v', 3, 5, { src: 'new', a: 0.5, b: 4, gain: 1.4 }, id), v = q.tracks[0].clips;
  assert.deepEqual(v.map((c) => [c.src, r2(c.at), r2(c.a), r2(c.b)]), [['x', 0, 0, 3], ['new', 3, 0.5, 4], ['x', 6.5, 5, 10]]); assert.equal(v[1].fx, 'phone'); assert.equal(v[1].gain, 1.4);
  assert.equal(new Set(v.map((c) => c.id)).size, 3); assert.equal(q.tracks[1].clips[0].at, 7.5); assert.equal(q.tracks[2].clips[0].at, 0, 'music across it plays on'); assert.equal(q.tracks[3].clips[0].at, 8.5);
  assert.deepEqual(q.lines.map((l) => [r2(l.a), r2(l.b)]), [[0, 2], [3, 6.5], [7.5, 9.5], [7.5, 9.5]]); assert.deepEqual(q.markers.map((m) => r2(m.t)), [1, 4.75, 8.5]);
  assert.equal(p.tracks[0].clips.length, 1, 'the project before it is untouched');
});
test('a shorter take closes the gap, and nobody on another track talks over themselves', () => {
  const p = project([track('v', [clip('c', 0, 10)]), track('w', [clip('d', 2, 6)])], [line('two', 'v', 3, 5), line('o', 'w', 2, 8)]), q = M.replacePart(p, 'v', 3, 5, { src: 'new', a: 0, b: 1, gain: 1 }, id);
  assert.deepEqual(q.tracks[0].clips.map((c) => [r2(c.at), r2(M.clipEnd(c))]), [[0, 3], [3, 4], [4, 9]]); const w = q.tracks[1].clips; for (let i = 1; i < w.length; i++) assert.ok(w[i].at >= M.clipEnd(w[i - 1]) - 1e-6);
  assert.equal(r2(M.clipEnd(w[w.length - 1])), 7); assert.deepEqual(q.lines.map((l) => [r2(l.a), r2(l.b)]), [[3, 4], [2, 7]]);
});
test('a line with two sentences is told apart at its pause, and stays whole without one', () => {
  const l = { text: 'The tour starts at ten. Please wait by the door.', a: 0, b: 6 };
  assert.deepEqual(M.sentencesOf(l, [[0.2, 1.4], [1.55, 2.8], [3.3, 5.8]]).map((x) => [x.text, r2(x.a), r2(x.b)]), [['The tour starts at ten.', 0, 2.8], ['Please wait by the door.', 3.3, 6]]);
  assert.equal(M.sentencesOf(l, [[0.2, 5.8]]).length, 1); assert.equal(M.sentencesOf({ ...l, text: 'Ask Dr. Brown at 9 a.m. Monday, please.' }, [[0, 2], [3, 6]]).length, 1); assert.equal(M.sentencesOf({ ...l, text: 'Just one.' }, []).length, 1);
});
test('the pauses around a sentence stay, and the wait before and after a take goes', () => {
  assert.deepEqual(M.spokenPart([[0, 2], [3, 4], [4.1, 5], [6, 7]], 2.5, 5.5).map(r2), [2.95, 5.08]); assert.deepEqual(M.spokenPart([[0, 2], [2.02, 4]], 2, 4, 2).map(r2), [2, 4.08]); assert.deepEqual(M.spokenPart([], 2, 4), [2, 4]);
  assert.deepEqual(M.takePart([[0, 0.03], [1, 2], [2.1, 3]], 5).map(r2), [0.95, 3.08]); assert.equal(M.takePart([[1, 1.02]], 5), null); assert.equal(M.takePart([], 5), null);
});
test('a new take is as loud as the voice around it, and never breaks up', () => {
  assert.equal(M.matchGain(-20, -26, 0.2), 1.995); near(M.matchGain(-10, -30, 0.7), 1.4, 0.001); assert.equal(M.matchGain(null, -20, 0.5), 1); assert.equal(M.matchGain(-20, null, 0.5), 1); assert.equal(M.matchGain(-30, -20, 0.5), 0.316);
});
test('one stretch by itself starts at nothing and keeps every track', () => {
  const q = M.onlyPart(project([track('v', [clip('c', 0, 10, { fadeIn: 1 })]), track('w', [clip('d', 8, 2)])], [line('l', 'v', 0, 1)], [3]), 4, 6); assert.deepEqual(q.tracks[0].clips.map((c) => [c.at, c.a, c.b, c.fadeIn]), [[0, 4, 6, 0]]); assert.equal(q.tracks[1].clips.length, 0); assert.deepEqual(q.lines, []);
});

// ------------------------------------------------------------ names
const named = (...texts) => M.firstWords(texts.map((text, i) => ({ text, t: i })));
test('a recording is named after its first words', () => {
  assert.equal(named('Good morning, and welcome to the city museum.'), 'Good morning, and welcome to the city…'); assert.equal(named('Could you explain that?', 'Of course.'), 'Could you explain that?'); assert.equal(named('The tour starts now. Please wait.'), 'The tour starts now');
  assert.equal(named('Hello.', 'How are you today?'), 'Hello. How are you today?'); assert.equal(named('(door)', 'Um, er, so we begin here.'), 'So we begin here'); assert.equal(named('“Ready?” she said.'), 'Ready?” she said'); assert.equal(named('Erm.'), ''); assert.equal(named(), '');
  assert.equal(named('Umbrellas are by the door.'), 'Umbrellas are by the door'); assert.equal(M.firstWords([{ text: 'Second line here.', a: 4 }, { text: 'First line here.', a: 1 }]), 'First line here');
  assert.ok([...named('Donaudampfschifffahrtsgesellschaftskapitaensmuetzenabzeichen is long')].length <= 49); assert.equal(named('Çok güzel bir gün.'), 'Çok güzel bir gün');
});
test('else after its task or lesson, unless nobody has named that either', () => {
  assert.equal(M.placeName('', 'At the station'), 'At the station'); assert.equal(M.placeName('Task 3', 'Untitled lesson', ' Travel '), 'Travel'); assert.equal(M.placeName('New task', undefined), ''); assert.equal(M.dayName(new Date(2026, 11, 29)), 'Recording, 29 December');
});
