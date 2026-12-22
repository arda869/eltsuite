// A finished video as an MP4, for browsers that can only record WebM. It runs on our own servers with the
// ffmpeg our other functions use: no video goes to another company. The teacher's WebM and the MP4 are both
// kept as videoAssets that are never marked ready, so no library shows them, and are deleted once downloaded.
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const exec = promisify(execFile);

export const PART = 450 * 1024;
export const LIMIT = 100 * 1024 * 1024;
// The longest video we convert (LONGEST_MP4 in src/video/finish.ts is the same). Measured with ffmpeg on two
// processors: a minute at 1280 × 720 takes about 33 s of processor time, and at 1920 × 1080 about 80 s. So 20
// minutes at 1080p needs 26 minutes of processor time, which fits even if only one of the two is free.
export const LONGEST = 20 * 60;
export const TIME_LIMIT = 1800; // seconds this function may run
export const DAILY = 40; // conversions a teacher can ask for in a day
export const ENCODER = 'ffmpeg-h264';
// bits: about what the WebM uses a second, so the MP4 comes out near the size the teacher was told.
export const ARGS = (from, to, bits) => ['-nostdin', '-v', 'error', '-y', '-i', from, '-map', '0:v:0', '-map', '0:a:0?', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', ...(bits ? ['-maxrate', String(bits), '-bufsize', String(bits * 2)] : []), '-pix_fmt', 'yuv420p', '-r', '30', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', to];

export async function convert(webm, ffmpeg, bits) {
  const dir = await mkdtemp(join(tmpdir(), 'elt-video-'));
  try {
    const from = join(dir, 'in.webm'), to = join(dir, 'out.mp4');
    await writeFile(from, webm);
    await exec(ffmpeg ?? (await import('ffmpeg-static')).default, ARGS(from, to, bits), { timeout: (TIME_LIMIT - 120) * 1000, maxBuffer: 1024 * 1024 });
    return await readFile(to);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

const refuse = (code, message) => Object.assign(Error(message), { code });

// The whole job, with what it needs passed in, so it can be tested without a cloud.
export async function convertAsset({ db, uid, assetId, run = convert, begin, settle, now = Date.now }) {
  const ref = db.doc(`videoAssets/${assetId}`), a = (await ref.get()).data();
  if (!a || a.owner !== uid || a.temp !== true) throw refuse('permission-denied', 'That video is not available to you.');
  if (a.type !== 'video/webm' || !(a.size > 0) || a.size > LIMIT || !Number.isInteger(a.parts) || a.parts < 1 || a.parts > 228) throw refuse('invalid-argument', 'This video can’t be converted. Download it as a WebM instead.');
  if (!(a.duration > 0) || a.duration > LONGEST) throw refuse('invalid-argument', `We can convert videos up to ${LONGEST / 60} minutes. Download it as a WebM instead.`);
  const usage = db.doc(`videoUsage/${new Date(now()).toISOString().slice(0, 10)}/teachers/${uid}`);
  await db.runTransaction(async (tx) => {
    const n = (await tx.get(usage)).get('conversions') || 0;
    if (n >= DAILY) throw refuse('resource-exhausted', 'You’ve made a lot of MP4s today. Download this one as a WebM, or try again tomorrow.');
    tx.set(usage, { conversions: n + 1 }, { merge: true });
  });
  const chunks = [];
  let size = 0;
  for (let i = 0; i < a.parts; i++) {
    const p = await ref.collection('parts').doc(String(i)).get();
    if (!p.exists) throw refuse('not-found', 'A part of the video did not arrive. Try again.');
    const part = Buffer.from(p.get('data'), 'base64');
    size += part.length;
    if (size > LIMIT) throw refuse('invalid-argument', 'This video is over 100 MB.');
    chunks.push(part);
  }
  const attempt = await begin();
  const started = now();
  const spent = () => Math.max(0.001, (now() - started) / 1000);
  let mp4;
  try {
    mp4 = await run(Buffer.concat(chunks), undefined, Math.max(300_000, Math.round((size * 8) / a.duration)));
  } catch (e) {
    await settle(attempt, { usage: { conversionSeconds: spent() }, status: 'failed', failureCode: 'conversion_failed' });
    throw e;
  }
  await settle(attempt, { usage: { conversionSeconds: spent() }, status: 'success' });
  const out = db.collection('videoAssets').doc(), parts = Math.max(1, Math.ceil(mp4.length / PART));
  await out.set({ owner: uid, ownerName: '', name: 'Converted', kind: 'video', type: 'video/mp4', size: mp4.length, parts, duration: a.duration, description: '', voice: '', org: '', readers: [], ready: false, temp: true, createdAt: now() });
  for (let i = 0; i < parts; i++)
    await out.collection('parts').doc(String(i)).set({ data: mp4.subarray(i * PART, (i + 1) * PART).toString('base64'), size: Math.min(PART, mp4.length - i * PART) });
  return { assetId: out.id, parts, size: mp4.length };
}

// Files left behind when a tab was closed in the middle: gone after a day.
export async function clearOldConversions(db, now = Date.now()) {
  const old = await db.collection('videoAssets').where('temp', '==', true).limit(50).get();
  let n = 0;
  for (const d of old.docs) {
    if (now - (d.get('createdAt') || 0) < 24 * 60 * 60 * 1000) continue;
    await db.recursiveDelete(d.ref);
    n++;
  }
  return n;
}
