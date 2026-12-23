// The sums behind quicker everyday editing in recordings (SOW-027).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const outfile = join(await mkdtemp(join(tmpdir(), 'everyday-')), 'm.mjs');
await build({ stdin: { contents: "export * from './src/lib/timelineEdits'; export * from './src/lib/liveMix'; export { mixdown } from './src/lib/mix'; export * from './src/lib/speechTimeline'; export * from './src/lib/effectSearch';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const M = await import(pathToFileURL(outfile));

let n = 0;
const clip = (id, at, len, more = {}) => ({ id, src: 'x', a: 0, b: len, at, gain: 1, fx: '', fadeIn: 0, fadeOut: 0, ...more });
const track = (id, name, clips, more = {}) => ({ id, name, kind: 'voice', clips, gain: 1, mute: false, solo: false, noise: 0, echo: 0, ...more });
const line = (id, tr, a, b) => ({ id, text: id, track: tr, a, b });
const project = (tracks, lines = []) => ({ tracks, lines, gain: 1, loud: false });
const at = (p, id) => +p.tracks.flatMap((t) => t.clips).find((c) => c.id === id).at.toFixed(6);

test('Shift Delete closes the gap on every track, and the script moves with it', () => {
  const p = project(
    [track('m', 'Maya', [clip('m1', 0, 9), clip('m2', 15, 4)]), track('t', 'Tom', [clip('t1', 10, 4), clip('t2', 20, 2)])],
    [line('l1', 't', 10.1, 13), line('l2', 'm', 15, 19), line('l3', 't', 20, 22), line('l0', 'm', 0, 9)],
  );
  const { project: q, by } = M.closeGap(p, 't1');
  assert.equal(by, 4);
  assert.deepEqual([at(q, 'm1'), at(q, 'm2'), at(q, 't2')], [0, 11, 16]);
  assert.deepEqual(q.lines.map((l) => [l.id, l.a, l.b]), [['l2', 11, 15], ['l3', 16, 18], ['l0', 0, 9]]);
  assert.equal(p.tracks[1].clips.length, 2, 'the project it was given is untouched');
});
test('a clip across the gap shortens the pull, so nothing lands on anything else', () => {
  const p = project([track('m', 'Maya', [clip('m1', 8, 5), clip('m2', 15, 4)]), track('t', 'Tom', [clip('t1', 10, 4), clip('t2', 20, 2)])]);
  const { project: q, by } = M.closeGap(p, 't1');
  assert.equal(by, 2);
  assert.deepEqual([at(q, 'm2'), at(q, 't2')], [13, 18]);
});
test('sound effects that already overlap don’t hold the pull back', () => {
  const p = project([track('t', 'Tom', [clip('t1', 1, 2), clip('t2', 5, 2)]), track('s', 'Sound effects', [clip('s1', 0, 8), clip('s2', 6, 1)], { kind: 'sfx' })]);
  assert.equal(M.closeGap(p, 't1').by, 2);
});

test('zooming keeps the playhead where it is, or the middle of the view', () => {
  let pps = 3, scroll = 0;
  const where = () => 240 * pps - scroll, x = where();
  for (const by of [1.6, 1.6, 1.6, 1 / 1.6, 1 / 1.6, 1 / 1.6]) { const next = pps * by; scroll = M.keepPlace({ head: 240, scroll, width: 1200, pps, next }); pps = next; assert.ok(Math.abs(where() - x) < 1e-6); }
  assert.equal(M.keepPlace({ head: 0, scroll: 1000, width: 1000, pps: 10, next: 20 }), 2500);
  const f = M.fitStretch(7, 9, 1000, { min: 10, max: 8000 });
  assert.ok((2 * f.pps) / 1000 >= 0.8 && 7 * f.pps >= f.scroll && 9 * f.pps <= f.scroll + 1000);
});

test('speech goes in at the playhead or at the end, and moves nothing', () => {
  const take = { samples: new Float32Array(16000), rate: 16000 };
  const rows = [{ speakerId: 'a', speaker: 'Maya', text: 'One', gap: 0, take }, { speakerId: 'b', speaker: 'Tom', text: 'Two', gap: 0.25, take }];
  const p = project([track('m', 'Maya', [clip('m1', 0, 9), clip('m2', 20, 2)]), track('t', 'Tom', [clip('t1', 15, 5)])], [line('l', 'm', 0, 9)]);
  const id = () => 'n' + n++;
  const news = (q) => q.project.lines.slice(1).map((l) => [q.project.tracks.find((t) => t.id === l.track).name, l.track, +l.a.toFixed(3)]);
  const here = M.speechTimeline(p, rows, 16000, id, 14.4);
  assert.deepEqual(news(here)[0], ['Maya', 'm', 14.4], 'on the speaker’s own track when there is room');
  assert.equal(news(here)[1][0], 'Tom');
  assert.equal(news(here)[1][2], 15.65);
  assert.notEqual(news(here)[1][1], 't', 'a new track when a clip is in the way');
  for (const c of ['m1', 'm2', 't1']) assert.equal(at(here.project, c), at(p, c));
  const end = M.speechTimeline(p, rows, 16000, id);
  assert.deepEqual(news(end).map((x) => x[2]), [22, 23.25]);
  assert.ok(news(end).every((x) => !['m', 't'].includes(x[1])), 'at the end each speaker has a new track, as before');
});

test('the effects search ignores accents and capitals', () => {
  const all = [{ k: 'cafe', label: 'Café chatter', group: 'People' }, { k: 'doorbell', label: 'Doorbell', group: 'Home' }, { k: 'knock', label: 'Knock on the door', group: 'Home' }];
  assert.deepEqual(M.findEffects(all, 'CAFE').map((x) => x.k), ['cafe']);
  assert.deepEqual(M.findEffects(all, 'door').map((x) => x.k), ['doorbell', 'knock'], 'a name that starts with it comes first');
  assert.deepEqual(M.findEffects(all, 'chat caf').map((x) => x.k), ['cafe']);
  assert.deepEqual(M.findEffects(all, 'zebra'), []);
  assert.deepEqual(M.usedLately(['cups', 'cafe'], 'cafe'), ['cafe', 'cups']);
  assert.deepEqual(M.usedLately(['a', 'b', 'c', 'd', 'e'], 'f'), ['f', 'a', 'b', 'c', 'd']);
});

test('after 200 random edits the mix is the one a full mixdown gives', () => {
  let s = 41; const R = () => (s = (s * 16807) % 2147483647) / 2147483647, pick = (l) => l[Math.floor(R() * l.length)];
  const rate = 4000, sources = {}, live = new M.LiveMix(rate);
  for (const k of ['a', 'b', 'c']) { sources[k] = Float32Array.from({ length: rate * 12 }, () => (R() - 0.5) * 1.6); live.setSource(k, sources[k]); }
  const fresh = () => { const a = R() * 6; return clip('c' + n++, R() * 25, 0, { src: pick(['a', 'b', 'c']), a, b: a + 0.05 + R() * 5 }); };
  let p = project([track('1', 'Maya', [fresh(), fresh()]), track('2', 'Tom', [fresh()]), track('3', 'Sound effects', [fresh(), fresh()], { kind: 'sfx' })]);
  const past = [];
  for (let k = 0; k < 200; k++) {
    past.push(p);
    const t = pick(p.tracks), c = pick(t.clips);
    const set = (patch) => ({ ...p, tracks: p.tracks.map((x) => (x !== t ? x : { ...x, clips: x.clips.map((y) => (y !== c ? y : { ...y, ...patch })) })) });
    const tr = (patch) => ({ ...p, tracks: p.tracks.map((x) => (x !== t ? x : { ...x, ...patch })) });
    const what = Math.floor(R() * 14);
    if (what === 0) p = tr({ clips: [...t.clips, fresh()] });
    else if (what === 1 && c) p = tr({ clips: t.clips.filter((x) => x !== c) });
    else if (what === 2) p = tr({ mute: !t.mute });
    else if (what === 3) p = tr({ solo: !t.solo });
    else if (what === 4) p = tr({ gain: R() * 2 });
    else if (what === 5) p = { ...p, gain: 0.2 + R() * 2.8 };
    else if (what === 6) p = { ...p, loud: !p.loud };
    else if (what === 7) p = pick(past);
    else if (c && what === 8) p = set({ fx: pick(['', 'phone', 'radio', 'far', 'hall', 'robot']) });
    else if (c && what === 9) p = set({ gain: R() * 3 });
    else if (c && what === 10) p = set({ fadeIn: R() * (c.b - c.a), fadeOut: R() * (c.b - c.a) });
    else if (c && what === 11) { const d = R() * (c.b - c.a) * 0.9; p = set({ a: c.a + d, at: c.at + d }); }
    else if (c && what === 12) p = set({ b: c.a + 0.05 + R() * 5 });
    else if (c) p = set({ at: R() * 30 });
    const x = live.mix(p), y = M.mixdown(p, sources, rate, { a: String(k), b: String(k), c: String(k) });
    assert.equal(x.length, y.length, `edit ${k}: the same length`);
    let worst = 0; for (let i = 0; i < y.length; i++) worst = Math.max(worst, Math.abs(x[i] - y[i]));
    assert.ok(worst < 1e-4, `edit ${k} (${what}): ${worst}`);
  }
});
