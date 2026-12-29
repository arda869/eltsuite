// A lesson's listening in its three ways, and making it again, on the server: real Firestore and Auth emulators, the
// real callable and the real job. Only the voice service is a stand-in (a tone as long as the words). The job is
// started here the way the database starts it, once or twice.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { likeTheRealDatabase } from '../emulator-collision.mjs';
if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) throw Error('The Firestore and Auth emulators are required.');
const require = createRequire(new URL('../../functions/package.json', import.meta.url));
const { initializeApp } = require('firebase-admin/app'), { getFirestore } = require('firebase-admin/firestore'), { getAuth } = require('firebase-admin/auth');
initializeApp({ projectId: process.env.GCLOUD_PROJECT || 'demo-listening-ways' });
process.env.ELT_AI_ENABLED = 'true'; process.env.ELT_AI_MODEL = 'gpt-6.1-sol'; process.env.OPENAI_API_KEY = 'test-only';
const { lessonAssistant } = await import('../../functions/ai/assistant.js'), { prepareLessonMedia } = await import('../../functions/ai/media-worker.js');
const { encodeGenerationResult } = await import('../../functions/ai/storage.js'), { restorePreparedScript } = await import('../../functions/ai/prepared-script.js');
const { delivery, roomSound, WAYS } = await import('../../functions/speech/ways.js');
const db = getFirestore(), uid = 'listening-teacher', classId = 'listening-class', itemId = 'lesson', day = new Date().toISOString().slice(0, 10);
try { await getAuth().deleteUser(uid); } catch { /* the first run */ }
await getAuth().createUser({ uid, email: 'listening@example.test', emailVerified: true });
await Promise.all([db.doc('users/' + uid).set({ role: 'teacher' }), db.doc('accounts/' + uid).set({}), db.doc('aiAgreements/' + uid).set({ answer: 'yes' }), db.doc('aiPilot/' + uid).set({ enabled: true }), db.doc('classes/' + classId).set({ teacherId: uid, level: 'B1' }), db.doc(`classes/${classId}/items/${itemId}`).set({ title: 'Trains', type: 'lesson' }),
  db.doc('aiAllowances/' + uid).set({ limits: { lessonAudio: 100 } }), // The stand-in reports no usage, so every line counts at its highest price: room for that.
  db.doc('aiCostSettings/control').set({ dailyTeacherMicroUsd: 5e9, dailyGlobalMicroUsd: 5e9 }), db.doc('aiRouting/settings').set({ routes: { lesson_speech: 'gpt-audio-1.5' } })]);

// ------------------------------------------------------------ the voices
let said = [], breaks = null;
const tone = (text) => { const n = Math.round(24000 * (0.6 + text.length / 40)), b = Buffer.alloc(44 + n * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(24000, 24); b.writeUInt32LE(48000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40); for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i / 9) * 6000), 44 + i * 2); return b; };
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, o) => {
  if (!String(url).includes('/chat/completions')) return realFetch(url, o);
  const body = JSON.parse(o.body), text = body.messages[1].content.split('\n').slice(1).join('\n');
  if (breaks?.(said.length, text)) return new Response(JSON.stringify({ error: { code: breaks.code ?? 'server_error' } }), { status: breaks.status ?? 500 });
  said.push({ text, told: body.messages[0].content, voice: body.audio.voice });
  return new Response(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { audio: { data: tone(text).toString('base64'), transcript: text } } }], usage: {} }), { status: 200, headers: { 'content-type': 'application/json' } });
};
const breakAt = (n, more = {}) => { breaks = Object.assign((count) => count >= n, more); };

// ------------------------------------------------------------ helpers
const LINES = [['Maya', 'I was going to call you about the train.'], ['Leo', 'The train leaves at half past nine on Friday.'], ['Maya', 'We can meet at the station before that, I think.'], ['Leo', 'Good idea.'], ['Maya', 'Bring your ticket and your passport, please.']].map(([speaker, text]) => ({ speaker, text }));
const call = (data) => lessonAssistant.run({ auth: { uid, token: { email: 'listening@example.test', email_verified: true } }, data: { classId, itemId, ...data } });
const assetRef = (job) => db.doc(`aiPrivate/${uid}/jobs/${job}/media/t0_m0`), asset = async (job) => (await assetRef(job).get()).data();
const mediaIdOf = (job) => 'ai_media_' + createHash('sha256').update(uid + job + 't0_m0').digest('hex').slice(0, 32);
const work = async (job, times = 1) => { const after = await assetRef(job).get(); await Promise.all(Array.from({ length: times }, () => prepareLessonMedia.run({ data: { after }, params: { uid, jobId: job, assetId: 't0_m0' } }))); };
const credits = async () => (await db.doc(`aiFeatureUsage/${uid}/days/${day}`).get()).get('counts.lessonAudio') ?? 0;
const start = async (job, way) => {
  await db.doc(`aiPrivate/${uid}/jobs/${job}`).set({ action: 'taskTools', mode: 'next', step: 'generate', classId, itemId, status: 'completed', ...encodeGenerationResult({ activity: { title: 'x' }, edited: true, native: { content: {}, key: {} } }) });
  await assetRef(job).set({ id: 't0_m0', kind: 'audio', title: 'At the station', lines: LINES, status: 'queued', classId, createdAt: new Date(), ...(way ? { way } : {}) });
};
// The sound as the player gets it: the record and the pieces it points at.
const sound = async (job) => {
  const m = (await db.doc(`classes/${classId}/media/${mediaIdOf(job)}`).get()).data(), parts = await Promise.all(Array.from({ length: m.parts }, (_, i) => db.doc(`classes/${classId}/media/${mediaIdOf(job)}_p${(m.first ?? 0) + i}`).get()));
  assert(parts.every((x) => x.exists), 'every piece is there'); const wav = Buffer.concat(parts.map((x) => Buffer.from(x.get('data'), 'base64')));
  assert.equal(wav.readUInt32LE(40), wav.length - 44); return { m, wav, script: (await db.doc(`classes/${classId}/mediaScripts/${mediaIdOf(job)}`).get()).get('script'), tracks: (await db.doc(`classes/${classId}/mediaScripts/${mediaIdOf(job)}_tracks`).get()).data() };
};
// Everything kept under this recording's name, so nothing is left behind.
const kept = async (job) => (await db.collection(`classes/${classId}/media`).get()).docs.map((x) => x.id).filter((x) => x.startsWith(mediaIdOf(job)));
const listed = async (job) => (await call({ action: 'taskToolsStatus', requestId: job })).media[0];
const again = (job, listeningWay) => call({ action: 'taskToolsRetryMedia', requestId: job, assetId: 't0_m0', listeningWay });
const gaps = (script) => script.slice(1).map((l, i) => +(l.t - script[i].e).toFixed(2));
// What is set aside for the month: half a dollar a line with this voice service, for lines still to be made.
const budget = db.doc('aiBudgets/' + day.slice(0, 7)), aside = async () => ((await budget.get()).get('committedMicroUsd') ?? 0) / 500000;
let checks = 0; const pass = async (label) => { checks++; await budget.set({ committedMicroUsd: 0 }); console.log('PASS', label); };
await budget.set({ committedMicroUsd: 0 });

try {
  // ---------------------------------------------------------- three ways, and an older asset with none
  const lengths = {};
  for (const way of [...WAYS, undefined]) {
    said = []; const job = 'way-' + (way ?? 'none'), before = await credits(); await start(job, way);
    await work(job, 2); // the database may deliver the same change twice
    const a = await asset(job), s = await sound(job); assert.equal(a.status, 'ready', a.error); assert.equal(await credits(), before + 1, 'one credit'); assert.equal(said.length, 5, 'each line made once');
    assert.equal(s.m.way, way); assert.deepEqual(s.script.map((l) => l.text), LINES.map((l) => l.text)); assert.deepEqual([...new Set(said.map((x) => x.voice))], ['marin', 'cedar']);
    for (const x of said) assert.equal(!!way && x.told.includes(delivery(way)), !!way);
    if (way === 'careful') assert(gaps(s.script).every((g) => g === 0.7)); if (way === 'natural' || !way) assert(gaps(s.script).every((g) => g === 0.25));
    if (way === 'messy') { assert(gaps(s.script).some((g) => g < 0)); const p = JSON.parse(s.tracks.project); assert.equal(p.sources.length, 5); for (const x of p.sources) assert((await db.doc(`classes/${classId}/media/${x.mediaId}_p0`).get()).exists); assert.equal(s.tracks.v, s.m.v ?? 0); }
    else assert.equal(s.tracks, undefined);
    lengths[way] = s.m.duration; const seen = await listed(job); assert.equal(seen.status, 'ready'); assert.equal(seen.way, way); assert.equal(seen.plain, false);
    // A script that was lost is put back with the same times.
    await db.doc(`classes/${classId}/mediaScripts/${mediaIdOf(job)}`).delete(); const back = await restorePreparedScript(db, uid, classId, mediaIdOf(job)); assert.deepEqual(back.script.map((l) => [l.t, l.e]), s.script.map((l) => [l.t, l.e]));
  }
  assert(lengths.messy < lengths.natural && lengths.natural < lengths.careful);
  await pass('a listening in each way, once, with one credit; an older one as before');

  // ---------------------------------------------------------- made again, and pressed twice
  const job = 'way-messy', first = await sound(job); let had = await credits(); said = [];
  await Promise.all([1, 2].map(() => likeTheRealDatabase(() => again(job, 'messy')))); assert.equal((await listed(job)).status, 'queued');
  await again(job, 'natural'); // while it is waiting
  assert.equal((await asset(job)).way, 'messy', 'the press while it works changes nothing'); assert.deepEqual((await sound(job)).wav, first.wav, 'the old sound is there meanwhile');
  let pressed; breaks = () => { pressed ??= again(job, 'messy'); return false; }; await work(job, 2); breaks = null; await pressed; // and while it is running
  assert.equal(said.length, (await asset(job)).lines.length, 'each line once, noises too'); assert.equal(await credits(), had + 1); const second = await sound(job); assert(second.m.v > 0); assert.equal((await asset(job)).round, 1); assert.equal((await asset(job)).before, undefined);
  assert(second.script.some((l) => /^Um|I was—| er, /.test(l.text)), 'hesitations are added'); assert(second.script.some((l, i) => i && l.t > second.script[i - 1].t && l.e < second.script[i - 1].e), 'a noise inside somebody’s line'); assert.deepEqual((await asset(job)).calm, LINES); assert(said.some((x) => /gonna/.test(x.text)) && !second.script.some((l) => /gonna/.test(l.text)), 'said one way, written the other'); assert.equal(second.tracks.v, second.m.v);
  let files = await kept(job); assert.equal(files.filter((x) => !x.includes('_r1_')).length, 1 + second.m.parts, 'the first version’s pieces and tracks are gone: ' + files);
  await pass('Make it again: pressed twice and while it works, one new recording and one credit');

  // ---------------------------------------------------------- Make it Natural
  had = await credits(); await again(job, 'natural'); await work(job); const natural = await sound(job);
  assert.equal(natural.m.way, 'natural'); assert.deepEqual(natural.script.map((l) => l.text), LINES.map((l) => l.text), 'the hesitations are out'); assert.equal(natural.tracks, undefined); assert.equal(await credits(), had + 1);
  assert.equal((await kept(job)).length, 1 + natural.m.parts, 'only the new sound is kept');
  await pass('Make it Natural: the same words, one credit, nothing left behind');

  // ---------------------------------------------------------- the voice service fails part way
  const broken = 'way-broken'; await start(broken, 'messy'); said = []; breakAt(2); had = await credits(); await work(broken);
  let b = await asset(broken); assert.equal(b.status, 'failed'); assert.equal(b.completedLines, 2); assert.equal((await kept(broken)).length, 0, 'half a listening is never saved'); assert.equal((await listed(broken)).status, 'failed');
  breaks = null; await call({ action: 'taskToolsRetryMedia', requestId: broken, assetId: 't0_m0' }); await work(broken); assert.equal((await asset(broken)).status, 'ready'); assert.equal(said.length, 5, 'the finished lines are not made again'); assert.equal(await aside(), 8, 'five lines, then the three left');
  assert.equal(await credits(), had + 1, 'trying again uses no second credit');
  const good = await sound(broken); had = await credits(); said = []; breakAt(3); await again(broken, 'natural'); await work(broken);
  b = await listed(broken); assert.equal(b.status, 'ready'); assert.equal(b.way, 'messy'); assert.deepEqual(b.againFailed, { way: 'natural', error: 'We couldn’t make the recording again. Try again in a moment.', paid: true });
  let now = await sound(broken); assert.deepEqual(now.wav, good.wav); assert.deepEqual(now.m, good.m); assert.deepEqual(now.script, good.script); assert.deepEqual(now.tracks, good.tracks); assert.equal(await credits(), had + 1);
  breaks = null; await again(broken, 'natural'); await work(broken); assert.equal(said.length, 5, 'it carries on from the line that failed'); assert.equal(await credits(), had + 1, 'and uses no second credit'); assert.equal((await listed(broken)).way, 'natural'); assert.equal((await listed(broken)).againFailed, undefined);
  assert.equal(await aside(), 8 + 5 + 2); await budget.set({ committedMicroUsd: 0 });
  // Out of credit at the voice service, and out of the teacher's own allowance.
  breakAt(0, { status: 429, code: 'insufficient_quota' }); said = []; await again(broken, 'messy'); await work(broken); assert.match((await listed(broken)).againFailed.error, /voice service has run out of credit/); assert.equal((await listed(broken)).way, 'natural'); breaks = null;
  await db.doc('aiAllowances/' + uid).set({ limits: { lessonAudio: 0 } }); now = await sound(broken); await again(broken, 'careful'); await work(broken); b = await listed(broken); assert.equal(b.status, 'ready'); assert.equal(b.againFailed.paid, false); assert.deepEqual((await sound(broken)).wav, now.wav); assert.equal(said.length, 0); assert.match(b.againFailed.error, /disabled for your account/); console.log('  says:', b.againFailed.error);
  await db.doc('aiAllowances/' + uid).set({ limits: { lessonAudio: 100 } });
  await pass('a service that fails part way: the old recording stays whole, and trying again carries on');

  // ---------------------------------------------------------- saving fails at the last step
  const saving = 'way-saving'; await start(saving, 'natural'); await work(saving); const safe = await sound(saving), filesBefore = await kept(saving);
  await again(saving, 'careful'); const WriteBatch = Object.getPrototypeOf(db.batch()), commit = WriteBatch.commit; let stopped = 0;
  WriteBatch.commit = async function (...x) { if (this._ops.length > 2) { stopped++; throw Error('no connection'); } return commit.apply(this, x); }; // the write that puts it all in place
  try { await work(saving); } finally { WriteBatch.commit = commit; }
  assert.equal(stopped, 1, JSON.stringify({ ...await asset(saving), lines: 0 })); assert.deepEqual((await sound(saving)).wav, safe.wav); assert.equal((await listed(saving)).way, 'natural'); assert.deepEqual(await kept(saving), filesBefore, 'the new pieces are cleared away');
  await pass('saving that fails leaves the old recording');

  // ---------------------------------------------------------- the overlaps can't be mixed
  const plain = 'way-plain', Real = globalThis.Float32Array; await start(plain, 'messy'); said = [];
  globalThis.Float32Array = new Proxy(Real, { construct(target, args) { if (new Error().stack.includes('roomSound')) throw RangeError('Array buffer allocation failed'); return Reflect.construct(target, args); } });
  try { assert.throws(() => roomSound(24000)); await work(plain); } finally { globalThis.Float32Array = Real; }
  const flat = await sound(plain); assert.equal((await listed(plain)).status, 'ready'); assert.equal((await listed(plain)).plain, true); assert(gaps(flat.script).every((g) => g === 0.25), 'people take turns'); assert.equal(flat.tracks, undefined); assert.equal(flat.m.way, 'messy'); assert.equal(said.length, 5);
  await again(plain, 'messy'); await work(plain); assert.equal((await listed(plain)).plain, false);
  await pass('no overlaps possible: people take turns, the screen is told, and it can be made again');

  // ---------------------------------------------------------- what is refused
  await assert.rejects(again(plain, 'loud'), /how people speak/); await db.doc(`aiPrivate/${uid}/jobs/${plain}`).update({ appliedTaskId: 'task' }); await assert.rejects(again(plain, 'natural'), /in the lesson already/);
  await db.doc(`aiPrivate/${uid}/jobs/whole`).set({ action: 'activities', classId, status: 'completed' }); await assetRef('whole').set({ id: 't0_m0', kind: 'audio', title: 'Trains', lines: LINES, status: 'queued', classId, way: 'natural', createdAt: new Date() }); await work('whole');
  const lesson = (d) => call({ sourceRequestId: 'whole', ...d }), made = await lesson({ action: 'retryMedia', assetId: 't0_m0', listeningWay: 'careful' }); assert.equal(made.media[0].status, 'queued'); await work('whole'); assert.equal((await lesson({ action: 'mediaStatus' })).media[0].way, 'careful');
  await db.doc(`aiPrivate/${uid}/jobs/whole`).update({ createdItemId: 'made' }); await assert.rejects(lesson({ action: 'retryMedia', assetId: 't0_m0', listeningWay: 'natural' }), /made already/);
  await pass('a whole lesson’s listening the same way, and nothing changes once it is in a lesson');
  console.log(`${checks} of 7 listening checks passed`);
} finally { globalThis.fetch = realFetch; }
process.exit(0);
