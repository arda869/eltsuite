import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
import { gameSoundBytes } from '../scripts/communicative-space.mjs';
const noFirebase = { name: 'no-firebase', setup(b) {
  b.onResolve({ filter: /\/firebase$/ }, () => ({ path: 'firebase', namespace: 'none' }));
  b.onLoad({ filter: /.*/, namespace: 'none' }, () => ({ contents: 'export const app = {}, db = {}, rtdb = {}, auth = {}, storage = {};' }));
} };
const load = async (file, define = {}) => { const b = await build({ stdin: { contents: file, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, outdir: 'unused', format: 'esm', platform: 'browser', logLevel: 'error', loader: { '.css': 'empty', '.webp': 'empty', '.svg': 'empty' }, define: { 'import.meta.env': '{}', ...define }, plugins: [noFirebase] }); return import('data:text/javascript;base64,' + Buffer.from(b.outputFiles[0].text).toString('base64')); };
const v = await load("export * from './src/minigames/voice'; export { trimSound } from './src/minigames/voiceMake'; export { saysOf } from './functions/minigames/play.js'; export { mediaIds, remap } from './src/lib/fullcopy';");
const game = (more = {}) => ({ game: 'safari', title: '', items: [{ w: ' ship ', c: 'sheep' }, { w: 'cup', c: 'cap' }, { w: 'ship', c: 'chip' }, { w: '', c: '' }], settings: { time: 0, lives: 3, shuffle: true, sound: true }, ...more });

test('a game says each of its words once', () => {
  assert.deepEqual(v.saidIn(game()), ['ship', 'cup']);
  assert.deepEqual(v.saidIn(game({ game: 'bridge' })), []);
});
test('a recording is found by its words, and only by its own', () => {
  const g = v.withSound(v.withSound(game(), { say: 'ship', audioId: 'a1', by: 'voice' }), { say: 'Polish', audioId: 'a2', by: 'own' });
  assert.equal(v.soundOf(g.sounds, 'ship ').audioId, 'a1');
  assert.equal(v.soundOf(g.sounds, 'polish'), undefined);
  assert.deepEqual(v.unrecorded(g.sounds, v.saidIn(g)), ['cup']);
  // A word that was changed has no recording until one is made; the old word gets its own back.
  assert.deepEqual(v.unrecorded(g.sounds, ['shop', 'ship']), ['shop']);
});
test('a new recording takes the place of the old one, and deleting the last leaves no list', () => {
  const g = v.withSound(v.withSound(game(), { say: 'ship', audioId: 'a1', by: 'voice' }), { say: 'ship', audioId: 'a3', by: 'own' });
  assert.deepEqual(g.sounds, [{ say: 'ship', audioId: 'a3', by: 'own' }]);
  assert.equal('sounds' in v.withoutSound(g, 'ship'), false);
});
test('a copy of a game brings its recordings', () => {
  const g = v.withSound(game(), { say: 'ship', audioId: 'a1', by: 'voice' }), ids = new Set();
  v.mediaIds({ type: 'minigame', attrs: { game: g } }, ids);
  assert.deepEqual([...ids], ['a1']);
  assert.equal(v.remap(g, { a1: 'b7' }).sounds[0].audioId, 'b7');
});
test('the quiet round a word goes, a soft ending stays, and every word is as loud', () => {
  const rate = 24000, x = new Float32Array(rate * 3), word = (from, to, level) => { for (let i = from * rate; i < to * rate; i++) x[Math.round(i)] = Math.sin(i / 9) * level; };
  word(1, 1.5, 0.2); word(1.5, 1.7, 0.01);
  const out = v.trimSound(x, rate);
  assert.ok(Math.abs(out.length / rate - 0.94) < 0.03, `${out.length / rate} s`);
  assert.ok(Math.abs(Math.max(...out) - 0.89) < 0.01);
  assert.equal(v.trimSound(new Float32Array(rate), rate).length, 0);
});
test('the space recordings take is counted, and other media are not counted twice', async () => {
  const asked = [], docs = [{ size: 6000 }, { size: 9000 }, {}].map((d) => ({ get: (k) => d[k] }));
  const ref = { collection: (c) => { asked.push(c); return { where: (...w) => { asked.push(...w); return { select: () => ({ get: async () => ({ docs }) }) }; } }; } };
  assert.equal(await gameSoundBytes(ref), 20000);
  assert.deepEqual(asked, ['media', 'use', '==', 'minigame']);
});

// Playing, with a browser's sound and the AI voice's answer stood in for.
function browser({ down = false } = {}) {
  const log = [];
  globalThis.window = globalThis;
  globalThis.fetch = async (u) => ({ arrayBuffer: async () => new TextEncoder().encode(u).buffer });
  globalThis.AudioContext = class { state = 'running'; destination = 'out'; decodeAudioData = async (d) => ({ duration: 0.01, d: new TextDecoder().decode(d) }); createBufferSource() { const n = { playbackRate: {}, connect() {}, start() { log.push('plays ' + n.buffer.d); setTimeout(() => n.onended?.(), 5); }, stop() { log.push('stopped'); } }; return n; } close() { return Promise.resolve(); } };
  // In a downloaded file the sounds are inside it: the simplest way to stand in for the voice here.
  globalThis.__eltVoice = (key) => { const [, , text, , , against] = JSON.parse(key); return down ? '' : `voice:${text}${against ? ` not ${against}` : ''}`; };
  return log;
}
const sounds = [{ say: 'ship', audioId: 'a1', by: 'voice' }];
test('a word with a recording plays it, fetched once', async () => {
  const log = browser(); let asked = 0;
  const m = new v.MiniVoice(sounds, async (id) => { asked++; return 'sound:' + id; });
  assert.equal(await m.play('ship'), 'recording'); assert.equal(await m.play('ship', 0.8), 'recording');
  assert.deepEqual(log, ['plays sound:a1', 'plays sound:a1']); assert.equal(asked, 1);
});
test('a word with none, or one that can’t be reached, is said by the AI voice', async () => {
  const log = browser(); let fail = true;
  const m = new v.MiniVoice(sounds, async (id) => { if (fail) throw new Error('offline'); return 'sound:' + id; }, true, v.saysOf(game()));
  assert.equal(await m.play('cup'), 'voice'); assert.equal(await m.play('ship'), 'voice');
  fail = false;
  assert.equal(await m.play('ship'), 'recording');
  assert.deepEqual(log, ['plays voice:cup not cap', 'plays voice:ship not sheep', 'plays sound:a1']);
});
test('a sound that can’t be had says so, and a muted game says nothing', async () => {
  const log = browser({ down: true }), m = new v.MiniVoice([], async () => '');
  assert.equal(await m.play('ship'), 'none');
  const quiet = new v.MiniVoice(sounds, async () => 'x', false);
  assert.equal(await quiet.play('ship'), 'none');
  assert.deepEqual(log, []);
});
test('the next word stops the one before', async () => {
  const log = browser(), m = new v.MiniVoice(sounds, async (id) => 'sound:' + id);
  const first = m.play('cup'), second = m.play('ship');
  await Promise.all([first, second]);
  assert.equal(log.filter((l) => l.startsWith('plays')).length, 1);
});
