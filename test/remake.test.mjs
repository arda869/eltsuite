// “Make it again as…”: the new recording, its turns, and turning the overlaps and the room sound down.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { putTogether, tracksOf } from '../functions/speech/way-mix.js';
import { messyScript } from '../functions/speech/messy.js';
import { guessSeconds } from '../functions/speech/talk.js';
import { NOISE_GAIN } from '../functions/speech/ways.js';
const dir = await mkdtemp(path.join(tmpdir(), 'remake-'));
const load = async (file) => { const out = path.join(dir, path.basename(file) + '.mjs'); await build({ entryPoints: [file], outfile: out, bundle: true, platform: 'node', format: 'esm' }); return import(out); };
const { againLines, calmLines, freshAgain, isMessyTalk, overlaps, roomTrack, setOverlap, voicedLines, wayOf, wholeAgain } = await load('src/lib/remake.ts');
const { speechTimeline } = await load('src/lib/speechTimeline.ts');
const { mixdown } = await load('src/lib/mix.ts');

const rate = 100, take = (seconds) => ({ samples: new Float32Array(seconds * rate).fill(0.2), rate, transcript: '' });
let n = 0; const id = () => `n${++n}`;
const SAID = [['Maya', 'I was going to call you yesterday.'], ['Leo', 'The train leaves at half past nine.'], ['Maya', 'We can meet at the station then.'], ['Leo', 'Really?'], ['Maya', 'Yes, I have the tickets here.']];
const blank = { tracks: [], lines: [], gain: 1, loud: false };
const made = (way = 'natural', gaps = [0, 0.25, 0.25, 0.25, 0.25]) => speechTimeline(blank, SAID.map(([speaker, text], i) => ({ speakerId: speaker, speaker, text, gap: gaps[i], take: take(2), ai: { voice: speaker === 'Maya' ? 'marin' : 'cedar', accent: 'Irish', direction: '', way, words: text } })), rate, id, undefined, way).project;
const again = (p, way, seconds, plain) => { const rows = againLines(p, voicedLines(p), way, ['marin', 'cedar', 'coral']); return { rows, ...wholeAgain(p, rows, rows.map(() => take(seconds)), way, rate, id, plain) }; };
const starts = (p) => p.lines.filter((l) => l.ai).map((l) => +l.a.toFixed(2));
const near = (a, b) => assert(a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) < 0.011), `${a} not ${b}`);

test('the whole recording again: same voices and words, this way’s pauses, and the first one untouched', () => {
  const p = made(), before = structuredClone(p), { rows, project, sources } = again(p, 'careful', 3);
  assert.deepEqual(p, before); assert.deepEqual(rows.map((r) => r.voice), ['marin', 'cedar', 'marin', 'cedar', 'marin']); assert(rows.every((r) => r.accent === 'Irish'));
  assert.deepEqual(project.lines.map((l) => l.text), SAID.map((x) => x[1])); near(starts(project), [0, 3.7, 7.4, 11.1, 14.8]);
  assert.equal(wayOf(p), 'natural'); assert.equal(wayOf(project), 'careful'); assert.equal(sources.length, 5); assert.equal(project.tracks.length, 2); assert.equal(roomTrack(project), undefined);
});
test('Fast and messy adds hesitations and a room; going back takes both out', () => {
  const messy = again(made(), 'messy', 2).project;
  assert.notDeepEqual(messy.lines.map((l) => l.text), SAID.map((x) => x[1])); assert(roomTrack(messy)); assert(overlaps(messy)); assert(!overlaps(made()));
  assert(starts(messy).some((a, i) => i && a < messy.lines[i - 1].b), 'somebody talks over somebody');
  const back = again(messy, 'natural', 2).project;
  assert.deepEqual(back.lines.map((l) => l.text), SAID.map((x) => x[1])); near(starts(back), [0, 2.25, 4.5, 6.75, 9]); assert.equal(roomTrack(back), undefined);
});
test('music, effects, markers, own voices and pauses the teacher made go along', () => {
  const p = made(), sil = { id: 's', src: 'silence', a: 0, b: 2, at: 4.25, gain: 1, fx: '', fadeIn: 0, fadeOut: 0 };
  const late = (t) => (t >= 4.4 ? t + 2 : t);
  p.tracks = p.tracks.map((t) => ({ ...t, clips: t.clips.map((c) => ({ ...c, at: late(c.at) })) })); p.lines = p.lines.map((l) => ({ ...l, a: late(l.a), b: late(l.a) + 2 }));
  p.tracks[0].clips.push(sil);
  p.tracks.push({ id: 'fx', name: 'Effects', kind: 'sfx', clips: [{ ...sil, id: 'bell', src: 'bell', at: 6.5, b: 1 }], gain: 1, mute: false, solo: false, noise: 0, echo: 0 }); p.markers = [{ id: 'm', t: 6.5, name: 'Third line' }];
  const { project } = again(p, 'careful', 3);
  const third = project.lines[2]; near([third.a], [3.7 + 3 + 2.25]); near([project.markers[0].t, project.tracks.find((t) => t.id === 'fx').clips[0].at], [third.a, third.a]);
});
test('one line is a recording of its own', () => {
  const p = made(), line = voicedLines(p)[1], rows = againLines(p, [line], 'careful', ['marin', 'cedar']);
  assert.equal(rows[0].voice, 'cedar'); const { project } = freshAgain(p, rows, [take(3)], 'careful', rate, id);
  assert.equal(project.tracks.length, 1); assert.equal(project.lines.length, 1); assert.equal(project.lines[0].text, SAID[1][1]);
});
test('a line the teacher changed is said as it is now, and a changed voice service still has one voice each', () => {
  const p = made('messy'); p.lines[1] = { ...p.lines[1], text: 'Um, the bus leaves at ten.' };
  const rows = againLines(p, voicedLines(p), 'natural', ['google:Kore', 'google:Puck']);
  assert.equal(rows[1].text, 'The bus leaves at ten.'); assert.deepEqual(rows.map((r) => r.voice), ['google:Kore', 'google:Puck', 'google:Kore', 'google:Puck', 'google:Kore']);
});
test('older recordings have no way, and none is guessed', () => {
  const p = made(); p.lines = p.lines.map(({ ai: _, ...l }) => l);
  assert.equal(wayOf(p), undefined); assert.deepEqual(voicedLines(p), []); assert.equal(voicedLines(p, true).length, 5); assert.equal(wayOf(p, 'careful'), 'careful');
});
test('overlaps can be less or off, and come back exactly; other pauses stay', () => {
  const p = again(made(), 'messy', 2).project, full = starts(p), room = roomTrack(p), over = (q) => q.lines.filter((l) => l.ai).map((l, i, all) => (i ? +(l.a - all[i - 1].b).toFixed(2) : 0));
  const less = setOverlap(p, 'less', id), off = setOverlap(p, 'off', id);
  over(p).forEach((g, i) => { if (g < 0) { near([over(less)[i], over(off)[i]], [g / 2, 0.05]); } else near([over(less)[i], over(off)[i]], [g, g]); });
  assert(over(p).some((g) => g < 0)); assert(over(off).every((g) => g >= 0)); assert.equal(off.over, 'off');
  for (const q of [setOverlap(less, 'full', id), setOverlap(off, 'full', id), setOverlap(setOverlap(off, 'less', id), 'full', id)]) { near(starts(q), full); assert.equal(q.over, undefined); }
  assert.equal(roomTrack(off).id, room.id); const end = (t) => Math.max(...t.clips.map((c) => c.at + c.b - c.a)); near([end(roomTrack(off))], [Math.max(...off.lines.map((l) => l.b))]);
});
test('if voices can’t be put over each other, people take turns', () => {
  const { project } = again(made(), 'messy', 2, true);
  assert.equal(roomTrack(project), undefined); project.lines.forEach((l, i) => i && assert(l.a >= project.lines[i - 1].b)); assert.equal(wayOf(project), 'messy');
  const lines = SAID.map(([speaker, text]) => ({ speaker, text })), takes = lines.map(() => Buffer.alloc(96000));
  const ok = putTogether(takes, lines, 'messy'); assert.equal(ok.plain, false);
  let calls = 0; const mixed = putTogether(takes, lines, 'messy', (t, s, way) => { calls++; if (way === 'messy') throw Error('no'); return Buffer.alloc(2); });
  assert.equal(mixed.plain, true); assert.equal(calls, 2); mixed.starts.forEach((a, i) => i && assert(a >= mixed.starts[i - 1] + 2));
  assert.throws(() => putTogether(takes, lines, 'careful', () => { throw Error('no'); }), 'the others have nothing to fall back to');
});
test('a lesson’s Fast and messy listening keeps its tracks, as Media Editor does', () => {
  const lines = SAID.map(([speaker, text]) => ({ speaker, text })), durations = lines.map(() => 2), { starts: at } = putTogether(lines.map(() => Buffer.alloc(96000)), lines, 'messy');
  const saved = JSON.parse(JSON.stringify(tracksOf({ lines, durations, starts: at, voices: ['marin', 'cedar', 'marin', 'cedar', 'marin'], way: 'messy', classId: 'c', mediaId: 'm' })));
  assert.deepEqual(saved.project.tracks.map((t) => t.name), ['Maya', 'Leo', 'Room sound']); assert.equal(saved.sources.length, 5); assert.equal(saved.sources[2].mediaId, 'm_t2');
  assert(overlaps(saved.project)); assert.equal(wayOf(saved.project), 'messy'); const off = setOverlap(saved.project, 'off', id); off.lines.forEach((l, i) => i && assert(l.a >= off.lines[i - 1].b));
});

// The talk written again: more lines than there were, each on its speaker's track.
const rewritten = () => {
  const p = made(), calm = calmLines(p, voicedLines(p)).map((l) => ({ speaker: l.who, text: l.words })), script = messyScript(calm), rows = againLines(p, voicedLines(p), 'messy', ['marin', 'cedar'], script);
  p.markers = [{ id: 'm', t: 4.5, name: 'Third line' }];
  return { p, script, rows, project: wholeAgain(p, rows, rows.map((r) => take(guessSeconds(r.text))), 'messy', rate, id).project };
};
const lineAt = (p, l) => p.tracks.flatMap((t) => t.clips).find((c) => c.src === l.ai.src);
test('a talk written again as Fast and messy: noises inside a line, people cut off, and the right voices', () => {
  const { p, script, rows, project } = rewritten(), said = project.lines;
  assert(script.length > SAID.length); assert.equal(said.length, script.length); assert(isMessyTalk(said)); assert(!isMessyTalk(p.lines));
  rows.forEach((r) => assert.equal(r.voice, r.who === 'Maya' ? 'marin' : 'cedar')); assert.equal(project.tracks.filter((t) => !t.room).length, 2);
  for (const l of said) { assert.equal(project.tracks.find((t) => t.id === l.track).name, l.who); const c = lineAt(project, l); near([l.a, l.b], [c.at, c.at + c.b]); }
  const noise = said.find((l) => l.ai.begins === 'over'), cut = said.find((l) => l.ai.begins === 'cuts'), host = said.findLast((l) => l.a < noise.a && l.who !== noise.who), off = said.findLast((l) => l.a < cut.a && l.ai.begins !== 'over');
  assert(noise.b < host.b); assert.equal(lineAt(project, noise).gain, NOISE_GAIN); assert(cut.a < off.b && cut.a >= off.b - 0.71); near([lineAt(project, off).fadeOut], [off.b - cut.a]);
  near([project.markers[0].t], [said.find((l) => l.ai.from.n === 2).a]);
});
test('going back to Natural gives the first words, and a line the teacher changed is kept', () => {
  const { project } = rewritten(), back = again(project, 'natural', 2).project;
  assert.deepEqual(back.lines.map((l) => l.text), SAID.map((x) => x[1])); assert.deepEqual(back.lines.map((l) => l.who), SAID.map((x) => x[0])); near(starts(back), [0, 2.25, 4.5, 6.75, 9]); assert(back.tracks.flatMap((t) => t.clips).every((c) => c.gain === 1 && !c.fadeOut));
  const at = project.lines.findIndex((l) => l.ai.from.n === 1 && l.ai.begins !== 'over'); project.lines[at] = { ...project.lines[at], text: 'The bus leaves at ten.' };
  const changed = again(project, 'natural', 2).project.lines.map((l) => l.text); assert(changed.includes('The bus leaves at ten.')); assert(!changed.includes(SAID[1][1]));
});
test('a messy script said again keeps its words, and its overlaps can be turned down and back', () => {
  const { project } = rewritten(), twice = again(project, 'messy', 2); assert.deepEqual(twice.rows.map((r) => r.text), project.lines.map((l) => l.text));
  const full = starts(project), fades = project.tracks.flatMap((t) => t.clips.map((c) => +c.fadeOut.toFixed(2))), off = setOverlap(project, 'off', id), said = off.lines;
  said.forEach((l, i) => i && assert(l.a >= Math.max(...said.slice(0, i).map((x) => x.b)) - 0.01)); assert(off.tracks.filter((t) => !t.room).flatMap((t) => t.clips).every((c) => !c.fadeOut));
  const on = setOverlap(off, 'full', id); near(starts(on), full); near(on.tracks.flatMap((t) => t.clips.map((c) => c.fadeOut)), fades);
});
