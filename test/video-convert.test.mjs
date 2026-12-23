// Finishing a video: its length and index written into the WebM, the MP4 made by the server, and what each
// conversion costs. Real ffmpeg, no cloud.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ARGS, clearOldConversions, convert, convertAsset, DAILY, LONGEST, PART } from '../functions/video/convert.js';
import { calculateCost } from '../functions/costs/pricing.js';
import { AI_FEATURES } from '../functions/ai/features.js';

const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite/package.json'))('esbuild');
const dir = await mkdtemp(join(tmpdir(), 'video-convert-'));
await build({ entryPoints: ['src/video/webm.ts', 'src/video/finish.ts', 'src/video/model.ts'], bundle: true, format: 'esm', platform: 'node', outdir: dir });
const { withLength } = await import(pathToFileURL(join(dir, 'webm.js')));
const finish = await import(pathToFileURL(join(dir, 'finish.js')));
const model = await import(pathToFileURL(join(dir, 'model.js')));

const has = (f) => { try { execFileSync(f, ['-version'], { stdio: 'ignore' }); return true; } catch { return false; } };
const ours = join('functions', 'node_modules', 'ffmpeg-static', 'ffmpeg');
const ffmpeg = existsSync(ours) ? ours : has('ffmpeg') ? 'ffmpeg' : null;
const need = { skip: ffmpeg ? false : 'ffmpeg is not installed here' };
// ffmpeg prints what is in a file; ffprobe is not in ffmpeg-static.
const look = (file) => { try { execFileSync(ffmpeg, ['-hide_banner', '-i', file], { stdio: 'pipe' }); } catch (e) { return String(e.stderr); } return ''; };
// As a browser records it: parts of unknown size, no length and no index.
const recorded = async () => {
  const file = join(dir, 'recorded.webm');
  execFileSync(ffmpeg, ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=320x180:r=30', '-f', 'lavfi', '-i', 'sine=440', '-t', '6', '-c:v', 'libvpx', '-g', '60', '-c:a', 'libopus', '-f', 'webm', '-live', '1', file]);
  return file;
};

test('a WebM from the browser gets its length and can be skipped through, with every frame kept', need, async () => {
  const file = await recorded(), raw = await readFile(file);
  assert.match(look(file), /Duration: N\/A/);
  const fixed = Buffer.from(await (await withLength(new Blob([raw], { type: 'video/webm' }), 6)).arrayBuffer()), out = join(dir, 'fixed.webm');
  await writeFile(out, fixed);
  assert.match(look(out), /Duration: 00:00:06\.0/);
  const frames = (f, ...o) => { const s = execFileSync(ffmpeg, ['-v', 'error', ...o, '-i', f, '-map', '0:v', '-f', 'framemd5', '-'], { encoding: 'utf8' }); return s.split('\n').filter((l) => l && !l.startsWith('#')).map((l) => l.split(',').at(-1).trim()); };
  assert.deepEqual(frames(out), frames(file));
  const later = frames(out, '-ss', '4');
  assert(later.length > 50 && later.length < 65, `skipping to 4 seconds left ${later.length} frames`);
});

test('a file it can’t read comes back as it was', async () => {
  const b = new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'video/webm' });
  assert.deepEqual(new Uint8Array(await (await withLength(b, 3)).arrayBuffer()), new Uint8Array([1, 2, 3, 4]));
});

test('the server makes an MP4 other players open: H.264, AAC, its length, and the index first', need, async () => {
  const mp4 = await convert(await readFile(await recorded()), ffmpeg), file = join(dir, 'made.mp4');
  await writeFile(file, mp4);
  const said = look(file);
  assert.match(said, /Video: h264.*yuv420p.*320x180/); assert.match(said, /Audio: aac/); assert.match(said, /Duration: 00:00:06/);
  assert(mp4.indexOf('moov') < mp4.indexOf('mdat'), 'faststart');
  assert(!ARGS('a', 'b').some((x) => /^https?:/.test(x)));
});

// The least of Firestore this needs.
function store(start) {
  const data = new Map(Object.entries(start)), deleted = [];
  const snap = (path) => ({ exists: data.has(path), data: () => data.get(path), get: (k) => data.get(path)?.[k], ref: ref(path) });
  const ref = (path) => ({ path, id: path.split('/').at(-1), get: async () => snap(path), set: async (v, o) => void data.set(path, o?.merge ? { ...data.get(path), ...v } : v), collection: (c) => col(`${path}/${c}`) });
  const col = (path) => ({
    doc: (id = 'made') => ref(`${path}/${id}`),
    where: () => ({ limit: () => ({ get: async () => ({ docs: [...data.keys()].filter((k) => k.startsWith(path + '/') && k.split('/').length === 2 && data.get(k).temp).map(snap) }) }) }),
  });
  return { data, deleted, doc: ref, collection: col, runTransaction: (f) => f({ get: (r) => r.get(), set: (r, v, o) => r.set(v, o) }), recursiveDelete: async (r) => { deleted.push(r.path); } };
}
const NOW = Date.parse('2026-12-22T10:00:00Z');
const asset = (patch = {}) => ({ owner: 't1', temp: true, type: 'video/webm', size: 6, parts: 2, duration: 30, ready: false, ...patch });
const job = (db, more = {}) => {
  const ledger = [];
  let clock = NOW;
  return { ledger, go: () => convertAsset({ db, uid: 't1', assetId: 'a', begin: async () => ({ id: 1 }), settle: async (a, r) => void ledger.push(r), now: () => (clock += 1500), run: async (b) => Buffer.concat([Buffer.from('mp4:'), b]), ...more }) };
};

test('a conversion reads its parts, writes the MP4 beside them, and is counted with its time', async () => {
  const db = store({ 'videoAssets/a': asset(), 'videoAssets/a/parts/0': { data: Buffer.from('abc').toString('base64') }, 'videoAssets/a/parts/1': { data: Buffer.from('def').toString('base64') } });
  const { ledger, go } = job(db), r = await go();
  assert.deepEqual(r, { assetId: 'made', parts: 1, size: 10 });
  assert.equal(Buffer.from(db.data.get('videoAssets/made/parts/0').data, 'base64').toString(), 'mp4:abcdef');
  const made = db.data.get('videoAssets/made');
  assert.equal(made.ready, false); assert.equal(made.temp, true); assert.equal(made.owner, 't1'); assert.equal(made.type, 'video/mp4');
  assert.equal(ledger.length, 1); assert.equal(ledger[0].status, 'success'); assert(ledger[0].usage.conversionSeconds >= 1);
  assert.equal(db.data.get('videoUsage/2026-12-22/teachers/t1').conversions, 1);
  assert.equal(PART, 460800);
});

test('only the teacher’s own short enough video is converted, and a failure is counted too', async () => {
  const parts = { 'videoAssets/a/parts/0': { data: 'YWJj' }, 'videoAssets/a/parts/1': { data: 'ZGVm' } };
  const refused = async (patch, code, extra = {}) => { const { go, ledger } = job(store({ 'videoAssets/a': asset(patch), ...parts, ...extra })); await assert.rejects(go(), (e) => e.code === code); assert.equal(ledger.length, 0); };
  await refused({ owner: 'someone' }, 'permission-denied');
  await refused({ temp: undefined }, 'permission-denied');
  await refused({ type: 'video/mp4' }, 'invalid-argument');
  await refused({ duration: LONGEST + 1 }, 'invalid-argument');
  await refused({ size: 101 * 1024 * 1024 }, 'invalid-argument');
  await refused({ parts: 3 }, 'not-found');
  await refused({}, 'resource-exhausted', { 'videoUsage/2026-12-22/teachers/t1': { conversions: DAILY } });
  const { ledger, go } = job(store({ 'videoAssets/a': asset(), ...parts }), { run: async () => { throw Error('broken'); } });
  await assert.rejects(go(), /broken/);
  assert.equal(ledger[0].status, 'failed'); assert(ledger[0].usage.conversionSeconds > 0);
});

test('files left behind go after a day', async () => {
  const db = store({ 'videoAssets/old': asset({ createdAt: NOW - 25 * 3600e3 }), 'videoAssets/new': asset({ createdAt: NOW - 3600e3 }), 'videoAssets/kept': { ready: true, createdAt: 0 } });
  assert.equal(await clearOldConversions(db, NOW), 1);
  assert.deepEqual(db.deleted, ['videoAssets/old']);
});

test('conversion time has a price, and is not an AI limit teachers see', () => {
  const c = calculateCost('ffmpeg-h264', { conversionSeconds: 60 }, 'calculated_units');
  assert.equal(c.costMicroUsd, 3180); assert.match(c.source, /^https:\/\/cloud\.google\.com/);
  assert(AI_FEATURES.find((f) => f.id === 'videoConvert')?.internal);
});

test('Finish: sizes, bit rates, captions as a script and the next version’s name', () => {
  assert(finish.pictureBits(1920, 1080) > finish.pictureBits(1280, 720) && finish.pictureBits(1280, 720) > finish.pictureBits(720, 720));
  assert(finish.sizeOf(60, 1280, 720, true) < finish.sizeOf(60, 1280, 720) / 2);
  assert.equal(finish.LONGEST_MP4, LONGEST);
  assert.equal(finish.nextVersion('Trip'), 'Trip, version B'); assert.equal(finish.nextVersion('Trip, version B'), 'Trip, version C');
  const p = model.blankProject(), words = p.tracks[0], c = (at, text) => ({ ...model.clipFor({ id: '', duration: 4 }, at), text });
  words.clips = [c(6, 'Second\nline'), c(1, 'First'), c(12, ' ')];
  assert.deepEqual(finish.captionScript(p), [{ t: 1, e: 5, text: 'First' }, { t: 6, e: 10, text: 'Second line' }]);
  words.hidden = true; assert.deepEqual(finish.captionScript(p), []);
  assert(model.validProject({ ...model.blankProject(), width: 1920, height: 1080 }));
  assert(!model.validProject({ ...model.blankProject(), width: 1080, height: 1920 }));
});
