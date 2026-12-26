// The sums behind the listening tools in recordings (SOW-028).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const outfile = join(await mkdtemp(join(tmpdir(), 'listening-')), 'm.mjs');
const files = ['listening', 'timelineEdits', 'liveMix', 'mix', 'loudness', 'stretch', 'soundFiles', 'recordingScript', 'sound'];
await build({ stdin: { contents: files.map((f) => `export * from './src/lib/${f}';`).join('\n'), resolveDir: process.cwd(), loader: 'ts' }, bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const M = await import(pathToFileURL(outfile));

let n = 0;
const id = () => 'n' + n++;
const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what ?? 'near'}: ${a} is not ${b} (within ${by})`);
const clip = (id, at, len, more = {}) => ({ id, src: 'x', a: 0, b: len, at, gain: 1, fx: '', fadeIn: 0, fadeOut: 0, ...more });
const track = (id, name, clips, more = {}) => ({ id, name, kind: 'voice', clips, gain: 1, mute: false, solo: false, noise: 0, echo: 0, ...more });
const line = (id, tr, a, b, text = id) => ({ id, text, track: tr, a, b });
const project = (tracks, lines = [], markers) => ({ tracks, lines, gain: 1, loud: false, ...(markers ? { markers: markers.map((t, i) => ({ id: 'k' + i, t, name: `Marker ${i + 1}` })) } : {}) });
const times = (p) => p.markers.map((m) => +m.t.toFixed(4));
const wav = async (name) => { const b = await readFile(`test/fixtures/loudness/${name}.wav`), at = b.indexOf('data') + 8; return new Float32Array(new Int16Array(b.buffer.slice(b.byteOffset + at, b.byteOffset + b.length - ((b.length - at) % 2)))).map((v) => v / 32768); };
const db = (x) => 20 * Math.log10(x);
const rms = (x, a, b, rate) => { let s = 0; const i0 = Math.round(a * rate), i1 = Math.round(b * rate); for (let i = i0; i < i1; i++) s += x[i] ** 2; return Math.sqrt(s / (i1 - i0)); };
const tone = (f, len, rate, amp = 0.3) => Float32Array.from({ length: Math.round(len * rate) }, (_, i) => amp * Math.sin((2 * Math.PI * f * i) / rate));

test('markers move with every edit that moves time', () => {
  const p = project([track('m', 'Maya', [clip('a', 0, 10)])], [line('l', 'm', 7, 9)], [7, 2.5, 1]);
  const cut = M.cutTime(p, 2, 4, id);
  assert.deepEqual(times(cut), [5, 1], 'cutting 0:02 to 0:04 moves 0:07 to 0:05, and takes the one inside');
  assert.equal(cut.lines[0].a, 5);
  const sil = { ...clip('s', 5, 3), src: 'silence' };
  const more = M.addTime(p, 5, 3, 'm', sil, id);
  assert.deepEqual(times(more), [10, 2.5, 1]);
  assert.deepEqual(times(M.takeSilence(more, 's')), [7, 2.5, 1]);
  const two = project([track('m', 'Maya', [clip('a', 0, 3), clip('b', 6, 4)])], [], [2, 4, 8]);
  assert.deepEqual(times(M.closeGap(two, 'a').project), [0, 1, 5]);
  assert.equal('markers' in M.cutTime(project([]), 1, 2, id), false, 'an older project stays as it was');
  assert.equal(M.nextMarker(p), 'Marker 4');
});

test('only pause points go on the saved sound, fifty at most, with what the player needs', () => {
  const p = { ...project([]), markers: [{ id: 'b', t: 9.123456, name: 'B', pause: true, ask: ' Why? ', wait: 10, answer: true }, { id: 'a', t: 2, name: 'A' }, { id: 'c', t: 3, name: 'C', pause: true, ask: ' ' }] };
  assert.deepEqual(M.savedPoints(p), [{ id: 'c', t: 3, name: 'C' }, { id: 'b', t: 9.12, name: 'B', ask: 'Why?', wait: 10, answer: true }]);
  assert.equal(M.savedPoints({ ...p, markers: Array.from({ length: 60 }, (_, i) => ({ id: '' + i, t: i, name: 'x', pause: true })) }).length, 50);
});

const DIALOGUE = () => project(
  [track('m', 'Maya', [clip('m1', 0, 9.6), clip('m2', 14.4, 8)]), track('t', 'Tom', [clip('t1', 9.6, 4.8)])],
  [line('1', 'm', 0.4, 4), line('2', 'm', 5, 9.4), line('3', 't', 9.8, 14), line('4', 'm', 14.6, 17), line('5', 'm', 18, 22.4), line('c', 'm', 4.1, 4.9, '(door)')],
);
test('gaps to repeat: one after each spoken line, as long as it or a set time', () => {
  const p = DIALOGUE(), all = 3.6 + 4.4 + 4.2 + 2.4 + 4.4;
  const { project: q, added } = M.addRepeats(p, 'line', id);
  assert.equal(added, 5);
  const gaps = q.tracks.flatMap((t) => t.clips).filter((c) => c.caption === 'Repeat').sort((a, b) => a.at - b.at);
  [3.6, 4.4, 4.2, 2.4, 4.4].forEach((d, i) => near(M.clipLen(gaps[i]), d, 1e-6));
  near(M.projectLen(q), 22.4 + all, 1e-6);
  const third = q.lines.find((l) => l.id === '3');
  near(third.a, 9.8 + 8, 1e-6);
  assert.ok(q.tracks.find((t) => t.id === 't').clips.some((c) => c.id === gaps[2].id), 'on its speaker’s track');
  const less = M.takeSilence(q, gaps[0].id);
  near(less.lines.find((l) => l.id === '3').a, 9.8 + 4.4, 1e-6, 'later lines move back');
  const three = M.addRepeats(p, 3, id).project.tracks.flatMap((t) => t.clips).filter((c) => c.caption === 'Repeat');
  assert.deepEqual(three.map((c) => +M.clipLen(c).toFixed(6)), [3, 3, 3, 3, 3]);
  assert.equal(M.addRepeats(q, 3, id).added, 0, 'a line keeps the gap it has');
  assert.equal(M.addRepeats(project([track('m', 'Maya', [])]), 3, id).added, 0);
});
test('lines said over each other get one gap, after the later end', () => {
  const p = project([track('m', 'Maya', [clip('a', 0, 5)]), track('t', 'Tom', [clip('b', 3, 5)])], [line('1', 'm', 0, 5), line('2', 't', 3, 8)]);
  const { project: q, added } = M.addRepeats(p, 'line', id);
  assert.equal(added, 1);
  const g = q.tracks[1].clips.find((c) => c.caption === 'Repeat');
  assert.deepEqual([g.at, M.clipLen(g)], [8, 5]);
});

test('long pauses are shortened on every track, and only where nobody speaks', () => {
  // Words at 0–1, 1.4–2 (0.4), 2.9–4 (0.9), 5.5–6 (1.5) and 8–9 (2.0), on two tracks.
  const words = { a: [[0, 1], [2.9, 4], [8, 9]], b: [[1.4, 2], [5.5, 6]] };
  const voices = (c) => (words[c.src] ?? []).filter(([s]) => s >= c.a && s < c.b).map(([s, e]) => [c.at + s - c.a, c.at + e - c.a]);
  const p = project([track('m', 'Maya', [clip('a', 0, 9, { src: 'a' })]), track('t', 'Tom', [clip('b', 0, 9, { src: 'b' })])], [line('last', 'm', 8, 9)], [8.5]);
  const long = M.longPauses(p, voices, 0.5);
  assert.deepEqual(long.map((s) => s.map((v) => +v.toFixed(3))), [[2, 2.9], [4, 5.5], [6, 8]]);
  const { project: q, count, saved } = M.shortenPauses(p, long, 0.5, id);
  assert.equal(count, 3);
  near(saved, 2.9, 1e-6);
  near(M.projectLen(q), 9 - 2.9, 1e-6);
  near(q.lines[0].a, 5.1, 1e-6);
  near(q.markers[0].t, 5.6, 1e-6);
  assert.equal(M.longPauses(q, voices, 0.5).length, 0);
  const over = { ...p, tracks: [...p.tracks, track('n', 'Nia', [clip('c', 0, 9, { src: 'c' })])] };
  words.c = [[4, 8]];
  assert.deepEqual(M.longPauses(over, voices, 0.5).map((s) => +s[0].toFixed(2)), [2], 'someone talks through the others’ pauses');
  assert.equal(M.longPauses({ ...over, tracks: over.tracks.map((t) => (t.id === 'n' ? { ...t, music: true } : t)) }, voices, 0.5).length, 3, 'music is not speech');
});
test('added silences and Repeat gaps are not pauses', () => {
  const voices = (c) => [[c.at, M.clipEnd(c)]];
  const p = project([track('m', 'Maya', [clip('a', 0, 2), clip('s', 2, 3, { src: 'silence' }), clip('b', 5, 1), clip('r', 6, 4, { src: 'silence', caption: 'Repeat' }), clip('c', 11, 1)])]);
  assert.deepEqual(M.longPauses(p, voices, 0.5), [[10, 11]]);
});
test('a voice is found in its sound to a hundredth of a second', () => {
  const step = 128 / 44100, loud = Array.from({ length: Math.round(4 / step) }, (_, i) => { const t = i * step; return t >= 1 && t < 2 ? 0.4 : t >= 2.8 && t < 3.5 ? 0.3 : 0.004; });
  const got = M.voiceSpans(clip('a', 10, 3.8, { a: 0.2, b: 4 }), loud, step);
  assert.equal(got.length, 2);
  [[10.8, 11.8], [12.6, 13.3]].forEach((s, i) => s.forEach((v, k) => near(got[i][k], v, 0.01)));
});

test('music dips under speech and comes back', () => {
  const dips = M.joinDips([[2, 4]]);
  near(db(M.dipAt(dips, 12, 3)), -12, 1e-6);
  assert.deepEqual([M.dipAt(dips, 12, 0), M.dipAt(dips, 12, 6), M.dipAt(dips, 12, 1.7), M.dipAt(dips, 12, 4.8)], [1, 1, 1, 1]);
  near(db(M.dipAt(dips, 12, 2)), -12, 1e-6, 'down by the time speech starts');
  near(db(M.dipAt(dips, 12, 4)), -12, 1e-6);
  assert.equal(M.dipAt([], 18, 3), 1);
  assert.deepEqual(M.joinDips([[2, 4], [3, 6]]), [[2, 6]], 'voices that overlap make one dip');
  assert.equal(M.joinDips([[2, 4], [5, 6]]).length, 1, 'no pumping between words');
  const g = M.dipGains(dips, 12, 1000, 1000, 5000);
  for (const t of [1.2, 1.8, 2.5, 4.3, 5.5]) near(g[Math.round((t - 1) * 1000)], M.dipAt(dips, 12, t), 1e-3);
});
const RATE = 16000;
const band = () => ({ voice: tone(200, 2, RATE), music: tone(500, 20, RATE, 0.2) });
const show = (more = {}) => project([track('v', 'Maya', [clip('v1', 5, 2, { src: 'voice' })]), track('b', 'Music', [clip('b1', 0, 20, { src: 'music' })], more)]);
test('the mix has the dip by the amount chosen, and is untouched without it', () => {
  const s = band(), only = (p) => M.mixdown({ ...p, tracks: p.tracks.map((t) => (t.id === 'v' ? { ...t, gain: 1e-9 } : t)) }, s, RATE);
  for (const dip of [6, 12, 18]) { const y = only(show({ music: true, under: true, dip })); near(db(rms(y, 5.2, 6.8, RATE) / rms(y, 10, 12, RATE)), -dip, 0.1); }
  const plain = M.mixdown(show(), s, RATE), off = M.mixdown(show({ music: true, under: false, dip: 12 }), s, RATE);
  assert.deepEqual(off, plain);
  assert.equal(M.speechDips({ ...show(), tracks: show().tracks.map((t) => ({ ...t, music: true })) }).length, 0);
});
test('the kept mix gives the same sound as working it all out, with dips and even voices', () => {
  const s = band(), live = new M.LiveMix(RATE);
  for (const [k, v] of Object.entries(s)) live.setSource(k, v);
  let p = show({ music: true, under: true, dip: 12 });
  const move = (f) => { p = { ...p, tracks: p.tracks.map((t) => (t.id === 'v' ? f(t) : t)) }; };
  const steps = [() => {}, () => move((t) => ({ ...t, clips: t.clips.map((c) => ({ ...c, at: 9 })) })), () => move((t) => ({ ...t, level: 2.2 })), () => move((t) => ({ ...t, clips: [...t.clips, clip('v2', 14, 2, { src: 'voice', gain: 0.5 })] })), () => { p = { ...p, tracks: p.tracks.map((t) => (t.id === 'b' ? { ...t, dip: 18 } : t)) }; }, () => move((t) => ({ ...t, mute: true })), () => move((t) => ({ ...t, mute: false, level: undefined }))];
  for (const [i, step] of steps.entries()) {
    step();
    const a = live.mix(p), b = M.mixdown(p, s, RATE);
    assert.equal(a.length, b.length);
    let off = 0;
    for (let k = 0; k < a.length; k++) off = Math.max(off, Math.abs(a[k] - b[k]));
    assert.ok(off < 1e-6, `step ${i}: ${off}`);
  }
});

test('the loudness measure agrees with a reference meter within 0.5 LU', async () => {
  // What ffmpeg’s ebur128 says about each file.
  for (const [name, lufs] of [['tone', -24.0], ['quiet-voice', -30.8], ['loud-voice', -15.8]]) near(M.loudness(await wav(name), 16000), lufs, 0.5, name);
  assert.equal(M.loudness(new Float32Array(48000), 16000), null);
});
test('two voices 8 dB apart both come to −16, and nothing reaches full scale', async () => {
  const a = await wav('quiet-voice'), b = a.map((v) => v * 10 ** (8 / 20)), s = { a, b };
  const p = project([track('m', 'Maya', [clip('1', 0, 5.4, { src: 'a' })]), track('t', 'Tom', [clip('2', 5.5, 5.4, { src: 'b' })])]);
  const live = new M.LiveMix(16000);
  live.setSource('a', a); live.setSource('b', b);
  const even = { ...p, tracks: p.tracks.map((t) => ({ ...t, even: true, level: M.evenGain(live.loudness(t)) })) };
  for (const t of even.tracks) near(M.loudness(M.mixdown({ ...even, tracks: [t] }, s, 16000), 16000), -16, 1, t.name);
  assert.ok(M.mixdown(even, s, 16000).every((v) => Math.abs(v) < 1));
  assert.ok(M.evenGain(-60) <= 16, 'a nearly silent track is not lifted into noise');
});

const peak = (x, rate) => { // the strongest pitch, by looking at each hundredth of a tone
  let best = 0, top = 0;
  const y = x.subarray(Math.round(rate * 0.5), Math.round(rate * 1.5));
  for (let f = 300; f < 700; f += 1) { let re = 0, im = 0; for (let i = 0; i < y.length; i++) (re += y[i] * Math.cos((2 * Math.PI * f * i) / rate)), (im += y[i] * Math.sin((2 * Math.PI * f * i) / rate)); const m = re * re + im * im; if (m > top) (top = m), (best = f); }
  return best;
};
test('a slower sound is longer and keeps its pitch and its level', async () => {
  const x = tone(440, 3, 44100), y = await M.stretch(x, 44100, 0.8);
  near(y.length / x.length, 1.25, 1.25 * 0.005);
  near(peak(y, 44100), 440, 4.4);
  near(db(rms(y, 0.5, 3, 44100) / rms(x, 0.5, 2.5, 44100)), 0, 0.5);
  // A click stays where its moment is, so the script stays in step.
  const c = new Float32Array(44100 * 3); for (let i = 0; i < 200; i++) c[88200 + i] = 0.8 * Math.sin(i / 3);
  const z = await M.stretch(c, 44100, 0.9);
  near(z.findIndex((v) => Math.abs(v) > 0.3) / 44100, 2 / 0.9, 0.05);
});
test('the slower copy: every time divided by the speed', () => {
  const p = { ...DIALOGUE(), markers: [{ id: 'k', t: 7, name: 'Marker 1', pause: true, wait: 10 }] }, q = M.slower(p, 0.9, (s) => s + '-slow');
  near(M.projectLen(q), 24.9, 0.1);
  near(q.markers[0].t, 7 / 0.9, 1e-9);
  assert.equal(q.markers[0].wait, 10, 'the wait is the learner’s own time');
  q.lines.forEach((l, i) => near(l.a, p.lines[i].a / 0.9, 1e-9));
  assert.equal(q.tracks[0].clips[0].src, 'x-slow');
  assert.equal(M.slowName('At the café: a listening', 0.9), 'At the café: a listening (slower, 90%)');
});

test('WAV: 16 bits, one channel, the same length', async () => {
  const b = Buffer.from(await M.wavFile(tone(440, 1.5, 22050), 22050).arrayBuffer());
  assert.deepEqual([b.toString('latin1', 0, 4), b.readUInt16LE(20), b.readUInt16LE(22), b.readUInt32LE(24), b.readUInt16LE(34)], ['RIFF', 1, 1, 22050, 16]);
  assert.equal(b.readUInt32LE(40) / 2 / 22050, 1.5);
});
const LINES = [{ text: 'So, what did you do yesterday?', t: 0.4, e: 2.6, who: 'Maya' }, { text: '(cups and spoons)', t: 2.7, e: 4 }, { text: 'Well, first I took the early train to the city, and then I walked all the way along the river until I found that little museum.', t: 4, e: 12, who: 'Tom' }];
test('the script as text', () => {
  assert.deepEqual(M.scriptFile({ title: 'At the café', place: 'B1 Evening', seconds: 22.4, lines: LINES }).split('\r\n').slice(0, 6), ['At the café', 'B1 Evening · 0:22', '', 'Maya: So, what did you do yesterday?', '(cups and spoons)', 'Tom: ' + LINES[2].text]);
});
test('captions: speakers, short rows, long lines shared out, pause points as notes', () => {
  const vtt = M.vttFile(LINES, 22.4, [{ id: 'k', t: 7, name: 'Marker 1', pause: true, ask: 'Where did he go?' }, { id: 'j', t: 8, name: 'Marker 2' }]);
  assert.ok(vtt.startsWith('WEBVTT\n\n00:00:00.400 --> 00:00:02.600\n<v Maya>So, what did you do yesterday?\n'));
  assert.match(vtt, /NOTE Pause point at 00:00:07\.000: Where did he go\?/);
  assert.doesNotMatch(vtt, /Marker 2/);
  const srt = M.srtFile(LINES, 22.4);
  assert.ok(srt.startsWith('1\r\n00:00:00,400 --> 00:00:02,600\r\nMaya: So, what did you do yesterday?\r\n\r\n2\r\n00:00:02,700 --> 00:00:04,000\r\n(cups and spoons)\r\n'));
  const long = M.captions(LINES, 22.4).slice(2);
  assert.ok(long.length >= 2);
  assert.ok(long.every((c) => c.rows.length <= 2 && c.rows.every((r) => r.length <= 42)));
  assert.equal(long.flatMap((c) => c.rows).join(' '), LINES[2].text);
  near(long[0].a, 4, 1e-9); near(long.at(-1).b, 12, 1e-9);
  long.slice(1).forEach((c, i) => near(c.a, long[i].b, 1e-9));
});

test('noise reduction: the three settings are as they were, and between them it does as much more or less', async () => {
  let seed = 9;
  const hiss = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 0.006;
  const room = (i) => hiss() + 0.006 * Math.sin((2 * Math.PI * 100 * i) / 16000) + 0.004 * Math.sin((2 * Math.PI * 50 * i) / 16000); // a fan and a hum
  const x = Float32Array.from({ length: 16000 * 5 }, (_, i) => room(i) + (i > 32000 && i < 48000 ? 0.3 * Math.sin((2 * Math.PI * 300 * i) / 16000) : 0));
  const level = async (l) => rms(await M.reduceNoise(x, 16000, l), 3.8, 4.8, 16000);
  const got = [];
  for (const l of [0, 0.5, 1, 1.5, 2]) got.push(l ? await level(l) : rms(x, 3.8, 4.8, 16000));
  got.slice(1).forEach((v, i) => assert.ok(v < got[i], `${got}`));
  assert.ok(db(got[2] / got[0]) < -6);
  const whole = await M.reduceNoise(x, 16000, 1), part = await M.reduceNoise(x.slice(48000, 80000), 16000, 1, undefined, M.noiseOf(x, 16000));
  near(db(rms(part, 0.8, 1.8, 16000) / rms(whole, 3.8, 4.8, 16000)), 0, 0.5, 'a stretch is cleaned as the whole is');
});

test('a song’s parts are made again only when they would sound different', () => {
  const vocals = track('v', 'Vocals', [clip('a', 0, 10)], { songRole: 'vocals' }), backing = track('b', 'Backing', [clip('c', 0, 10, { src: 'y' })], { songRole: 'instrumental' });
  const sources = [{ id: 'x', classId: 'user:t', mediaId: 'm1' }, { id: 'y', classId: 'user:t', mediaId: 'm2' }];
  const saved = (p, s = sources) => JSON.stringify({ v: 1, project: p, sources: s });
  const was = project([vocals, backing], [line('l', 'v', 0, 2, 'Hello')], [1]);
  for (const now of [
    { ...was, lines: [], markers: undefined },
    { ...was, tracks: [{ ...vocals, name: 'Singer', mute: true, solo: true }, backing] },
  ]) assert.equal(M.sameSound(saved(was), saved(now)), true);
  assert.equal(M.sameSound(saved(was), saved(was, [...sources].reverse())), true);
  for (const now of [
    { ...was, gain: 0.5 }, { ...was, loud: true },
    { ...was, tracks: [{ ...vocals, gain: 0.5 }, backing] }, { ...was, tracks: [vocals, { ...backing, mute: true }] },
    { ...was, tracks: [{ ...vocals, clips: [clip('a', 0, 9)] }, backing] }, { ...was, tracks: [vocals] },
  ]) assert.equal(M.sameSound(saved(was), saved(now)), false);
  assert.equal(M.sameSound(saved(was), saved(was, [sources[0], { ...sources[1], mediaId: 'm3' }])), false);
  assert.equal(M.sameSound(undefined, saved(was)), false); // nothing kept to compare with
  assert.equal(M.sameSound(undefined, undefined), false);
});
