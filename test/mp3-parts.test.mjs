// A long sound is made into an MP3 in stretches, side by side (src/lib/mp3Marks.ts). It has the same frames, at the same places, as one made in one go.
// Run with: node --test test/mp3-parts.test.mjs
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { build } from 'esbuild';

const dir = mkdtempSync(join(tmpdir(), 'mp3-parts-'));
writeFileSync(join(dir, 'all.ts'), ['mp3Parts', 'mp3Marks'].map((f) => `export * from '${process.cwd()}/src/lib/${f}.ts';`).join('\n'));
await build({ entryPoints: [join(dir, 'all.ts')], nodePaths: ['node_modules'], bundle: true, format: 'esm', platform: 'node', outfile: join(dir, 'm.mjs'), logLevel: 'silent' });
const { encodePart, frameStarts, frameSize, markOf, mp3Parts } = await import(join(dir, 'm.mjs'));
process.on('exit', () => rmSync(dir, { recursive: true, force: true }));

const sound = (rate, secs) => { const x = new Float32Array(Math.round(rate * secs)); let v = 0, s = 7; for (let i = 0; i < x.length; i++) { s = (Math.imul(s, 1103515245) + 12345) >>> 0; v = v * 0.95 + (s / 2 ** 32 - 0.5) * 0.1; const t = i / rate; x[i] = v * Math.abs(Math.sin(t * 2)) + 0.3 * Math.sin(t * 2 * Math.PI * (180 + 50 * Math.sin(t))) * Math.max(0, Math.sin(t * 3)); } return x; };
const inParts = async (x, rate, kbps) => Buffer.concat(await Promise.all(mp3Parts(x.length / rate, rate).map((p) => encodePart(x.subarray(Math.round(p.from * rate), Math.round(p.to * rate)), rate, kbps, p))));

test('every length is covered once, and each stretch starts on a whole second and a frame', () => {
  for (const rate of [32000, 44100, 22050]) for (const s of [0.2, 1, 17.9, 19, 20, 20.1, 33, 34.5, 61.37, 900]) {
    const parts = mp3Parts(s, rate);
    assert.equal(parts[0].from, 0); assert.equal(parts.at(-1).to, s); assert.equal(parts.at(-1).keep, undefined);
    parts.slice(1).forEach((p, k) => { assert(Number.isInteger(p.from)); assert.equal(p.from + 1, parts.slice(0, k + 1).reduce((n, q) => n + q.keep * frameSize(rate), 0) / rate); assert(p.to - p.from >= 2 && p.skip >= 0); });
  }
});

for (const [rate, kbps] of [[32000, 64], [44100, 96], [22050, 32]]) test(`${rate} Hz, ${kbps} kbps: as many frames, and it sounds the same`, async (t) => {
  const x = sound(rate, 67.31), whole = Buffer.from(await encodePart(x, rate, kbps, { skip: 0, warm: 0 })), made = await inParts(x, rate, kbps);
  assert.equal(frameStarts(made).length, frameStarts(whole).length, 'the same length to the frame');
  assert(Math.abs(made.length - whole.length) < 8);
  let ff = true; try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); } catch { ff = false; }
  if (!ff) return t.diagnostic('ffmpeg isn’t here: the sound itself was not compared');
  const pcm = (b, n) => { writeFileSync(join(dir, n), b); const o = execFileSync('ffmpeg', ['-v', 'error', '-i', join(dir, n), '-f', 'f32le', '-'], { maxBuffer: 1 << 28 }); return new Float32Array(o.buffer.slice(o.byteOffset, o.byteOffset + o.length)); };
  const a = pcm(whole, 'a.mp3'), b = pcm(made, 'b.mp3'); assert.equal(a.length, b.length);
  // How far each is from the sound that went in, in every tenth of a second: the one in stretches is never the worse of the two.
  const off = 1105, step = rate / 10 | 0; let worst = 0, far = [0, 0];
  for (let i = off; i + step < Math.min(a.length, x.length); i += step) { let ea = 0, eb = 0, e = 1e-6; for (let j = i; j < i + step; j++) { ea += (a[j] - x[j - off]) ** 2; eb += (b[j] - x[j - off]) ** 2; e += x[j - off] ** 2; } far[0] += ea; far[1] += eb; worst = Math.max(worst, (eb - ea) / e); }
  t.diagnostic(`noise against one go: ${(10 * Math.log10(far[1] / far[0])).toFixed(3)} dB; worst tenth of a second ${(worst * 100).toFixed(2)}%`);
  assert(10 * Math.log10(far[1] / far[0]) < 0.05); assert(worst < 0.05, 'no click where two stretches meet');
});

test('a mark tells two sounds apart by one sample', () => {
  const x = sound(8000, 3), y = x.slice(); assert.equal(markOf(x), markOf(y)); y[12345] += 1e-4; assert.notEqual(markOf(x), markOf(y));
});
