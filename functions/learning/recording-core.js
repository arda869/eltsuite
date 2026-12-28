// Recording an online lesson, on Daily. Everything here runs on a server: the browser never has the
// Daily key and never starts a recording itself. Shared by the lessonRecording function and the
// scheduled job (scripts/video.mjs), so it takes the database and Daily as arguments.

import { RECORDING_DAYS } from './recording-days.js';

export const DAY = 864e5;
// Daily stops a recording by itself after this long, whatever else happens.
export const MAX_RECORDING_SECONDS = 3 * 3600;
// …and when nobody has a microphone or camera on for this long.
export const IDLE_SECONDS = 300;
const LIVE_MS = 10 * 60000; // a lesson with no check-in for this long has ended (src/lib/live.ts)

export class RecordingError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

const daily = (key, fetcher = fetch) => async (path, body, method = body ? 'POST' : 'GET') => {
  const r = await fetcher('https://api.daily.co/v1' + path, { method, headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20000) });
  return { ok: r.ok, status: r.status, j: await r.json().catch(() => ({})) };
};
export { daily };

export const teachesClass = (cls, uid) => !!cls && (cls.teacherId === uid || cls.coTeachers?.[uid]?.role === 'co');

// Off until a super admin turns recording on (admin/recording.on). Then an organisation's own rule
// (policy.recordLessons) decides for its teachers, and admin/recording.solo for those with none.
export function recordingAllowed({ admin, account, org }) {
  if (admin?.on !== true) return false;
  if (typeof account?.org === 'string' && account.org) return org?.policy?.recordLessons === true;
  return admin.solo === true;
}

const read = async (db, path) => (await db.doc(path).get()).data();
export const markerRef = (db, classId) => db.doc(`classes/${classId}/live/recording`);
export const recordingRef = (db, id) => db.doc(`lessonRecordings/${id}`);

async function classFor(db, uid, classId) {
  const [user, cls, account] = await Promise.all([read(db, `users/${uid}`), read(db, `classes/${classId}`), read(db, `accounts/${uid}`)]);
  if (user?.role !== 'teacher' || account?.suspended === true || !teachesClass(cls, uid)) throw new RecordingError('permission-denied', 'Only the teachers of this class can do this.');
  return { user, cls };
}

export async function mayRecord(db, uid) {
  const [admin, account] = await Promise.all([read(db, 'admin/recording'), read(db, `accounts/${uid}`)]);
  const orgId = typeof account?.org === 'string' ? account.org : '';
  const org = orgId ? await read(db, `orgs/${orgId}`) : null;
  return { allowed: recordingAllowed({ admin, account, org }), org, orgId };
}

export async function startRecording({ db, api, uid, classId, id, now = Date.now() }) {
  const { user, cls } = await classFor(db, uid, classId);
  // First of all: off means off, whatever the browser asks for.
  const { allowed, org, orgId } = await mayRecord(db, uid);
  if (!allowed) throw new RecordingError('permission-denied', orgId ? 'Recording is off for your organisation. Its admins can turn it on in Rules.' : 'Recording lessons is off for your account.');
  if (!api) throw new RecordingError('failed-precondition', 'Recording isn’t set up yet. Nothing was recorded.');
  const cap = org?.limits?.callMinutes;
  if (typeof cap === 'number' && cap >= 0 && (org?.usage?.callMinutes ?? 0) >= cap) throw new RecordingError('resource-exhausted', 'Your organisation has used its call minutes for this month, so this lesson can’t be recorded.');
  const live = await read(db, `classes/${classId}/live/state`);
  const beat = live?.updatedAt?.toMillis?.() ?? 0;
  const item = live?.itemId ? await read(db, `classes/${classId}/items/${live.itemId}`) : null;
  // Only while teaching, and only an online lesson: the only kind with video.
  if (!live?.teaching || now - beat > LIVE_MS || !item) throw new RecordingError('failed-precondition', 'Start teaching the lesson first. Then you can record it.');
  if ((item.type ?? 'lesson') !== 'lesson' || (item.mode ?? 'online') !== 'online') throw new RecordingError('failed-precondition', 'Only an online lesson can be recorded.');
  const room = cls.video?.room; // the class's main room, never a group room
  // On our own tool (functions/calls/classCall.js) nothing can be recorded: the class goes to its Daily room first.
  if (cls.video?.own) throw new RecordingError('failed-precondition', 'The class is moving to the room that can be recorded. Try again in a moment.');
  if (!room || cls.video?.paused) throw new RecordingError('failed-precondition', 'The class’s video room isn’t open.');

  const doc = recordingRef(db, id);
  const marker = markerRef(db, classId);
  // The notice goes up before anything is recorded, and one lesson has one recording at a time.
  const already = await db.runTransaction(async (tx) => {
    const m = (await tx.get(marker)).data();
    if (m?.on) return m;
    tx.set(marker, { on: true, id, at: now, by: uid, itemId: live.itemId, room });
    tx.set(doc, { classId, itemId: live.itemId, title: item.title ?? 'Lesson', room, by: uid, byName: user.displayName ?? cls.teacherName ?? 'Teacher', org: orgId || null, status: 'recording', startedAt: now, endedAt: null, seconds: 0, dailyId: null, shared: false, expiresAt: now + RECORDING_DAYS * DAY });
    return null;
  });
  if (already) return { id: already.id, at: already.at, already: true };
  try {
    // The room only allows recording while one is running.
    const opened = await api(`/rooms/${room}`, { properties: { enable_recording: 'cloud' } });
    if (!opened.ok) throw Error('room ' + opened.status);
    const r = await api(`/rooms/${room}/recordings/start`, { type: 'cloud', instanceId: id, layout: { preset: 'default' }, minIdleTimeOut: IDLE_SECONDS, maxDuration: MAX_RECORDING_SECONDS });
    if (!r.ok) throw Error('start ' + r.status);
    const dailyId = r.j?.recordingId ?? r.j?.recording_id ?? null;
    if (dailyId) await doc.set({ dailyId }, { merge: true });
  } catch (e) {
    console.error('Recording did not start', classId, String(e?.message ?? e));
    // It may have started even so (a lost answer): stop it, and keep the record so it is deleted in time.
    await api(`/rooms/${room}/recordings/stop`, { instanceId: id }).catch(() => {});
    await api(`/rooms/${room}`, { properties: { enable_recording: null } }).catch(() => {});
    await doc.set({ status: 'failed', endedAt: now }, { merge: true });
    await marker.set({ on: false, id, at: now });
    throw new RecordingError('unavailable', 'We couldn’t start the recording. Nothing was recorded. Try again in a moment.');
  }
  return { id, at: now };
}

// Ends a running recording: Daily first, then the notice comes down and its minutes are written down.
export async function endRecording({ db, api, id, now = Date.now() }) {
  const ref = recordingRef(db, id);
  const rec = (await ref.get()).data();
  if (!rec || rec.status !== 'recording') return rec ?? null;
  const r = await api(`/rooms/${rec.room}/recordings/stop`, { instanceId: id });
  // 400 and 404: Daily had already stopped it (the room emptied, or the time limit).
  if (!r.ok && r.status !== 400 && r.status !== 404) throw new RecordingError('unavailable', 'We couldn’t stop the recording. Try again now.');
  await api(`/rooms/${rec.room}`, { properties: { enable_recording: null } }).catch(() => {});
  const seconds = Math.min(MAX_RECORDING_SECONDS, Math.max(0, Math.round((now - rec.startedAt) / 1000)));
  await ref.set({ status: 'processing', endedAt: now, seconds }, { merge: true });
  await db.doc(`recordingUse/${id}`).set({ org: rec.org ?? null, by: rec.by, at: rec.startedAt, seconds });
  const m = (await markerRef(db, rec.classId).get()).data();
  if (m?.id === id) await markerRef(db, rec.classId).set({ on: false, id, at: now });
  return { ...rec, status: 'processing', endedAt: now, seconds };
}

// Finds the file on Daily and, once it is ready, its real length.
export async function settleRecording({ db, api, id, now = Date.now() }) {
  const ref = recordingRef(db, id);
  const rec = (await ref.get()).data();
  if (!rec || (rec.status !== 'processing' && !(rec.status === 'failed' && !rec.dailyId))) return rec ?? null;
  let found = null;
  if (rec.dailyId) {
    const r = await api(`/recordings/${rec.dailyId}`);
    if (r.ok) found = r.j;
  } else {
    const r = await api(`/recordings?room_name=${encodeURIComponent(rec.room)}&limit=100`);
    const near = (r.ok ? r.j.data ?? [] : []).filter((x) => Math.abs(Number(x.start_ts) * 1000 - rec.startedAt) < 120000);
    found = near.sort((a, b) => Math.abs(a.start_ts * 1000 - rec.startedAt) - Math.abs(b.start_ts * 1000 - rec.startedAt))[0] ?? null;
  }
  const patch = {};
  if (found?.id && !rec.dailyId) patch.dailyId = found.id;
  if (rec.status === 'processing') {
    if (found?.status === 'finished') {
      patch.status = 'ready';
      if (Number(found.duration) > 0) patch.seconds = Math.round(Number(found.duration));
    } else if (now - (rec.endedAt ?? now) > DAY) patch.status = 'failed';
  }
  if (Object.keys(patch).length) await ref.set(patch, { merge: true });
  if (patch.seconds) await db.doc(`recordingUse/${id}`).set({ seconds: patch.seconds }, { merge: true });
  return { ...rec, ...patch };
}

// Deletes the file on Daily first, then the record: a record is never gone while its file is left.
export async function removeRecording({ db, api, id }) {
  const ref = recordingRef(db, id);
  let rec = (await ref.get()).data();
  if (!rec) return false;
  if (rec.status === 'recording') rec = await endRecording({ db, api, id });
  if (!rec.dailyId) rec = (await settleRecording({ db, api, id })) ?? rec;
  if (rec.dailyId) {
    const r = await api(`/recordings/${rec.dailyId}`, undefined, 'DELETE');
    if (!r.ok && r.status !== 404) throw new RecordingError('unavailable', 'We couldn’t delete the recording just now. Try again in a moment. It’s still here.');
  }
  await ref.delete();
  return true;
}

export async function recordingAction({ db, api, uid, data }) {
  const { action, classId, id } = data ?? {};
  const safe = (v) => typeof v === 'string' && /^[\w-]{1,128}$/.test(v);
  if (!uid) throw new RecordingError('unauthenticated', 'Sign in first.');
  if (!safe(classId) || (id !== undefined && !safe(id))) throw new RecordingError('invalid-argument', 'Choose a recording.');
  if (action === 'start') {
    if (!safe(id)) throw new RecordingError('invalid-argument', 'Choose a lesson.');
    return startRecording({ db, api, uid, classId, id });
  }
  if (action === 'check') {
    // Those still being prepared: is the file ready?
    await classFor(db, uid, classId);
    if (!api) return { checked: 0 };
    const list = await db.collection('lessonRecordings').where('classId', '==', classId).where('status', '==', 'processing').limit(10).get();
    for (const d of list.docs) await settleRecording({ db, api, id: d.id });
    return { checked: list.docs.length };
  }
  if (!safe(id)) throw new RecordingError('invalid-argument', 'Choose a recording.');
  const rec = (await recordingRef(db, id).get()).data();
  if (!rec || rec.classId !== classId) throw new RecordingError('not-found', 'This recording isn’t here any more.');
  if (action === 'link') {
    const [cls, member] = await Promise.all([read(db, `classes/${classId}`), db.doc(`classes/${classId}/members/${uid}`).get()]);
    if (!teachesClass(cls, uid) && !(member.exists && rec.shared === true)) throw new RecordingError('permission-denied', 'This recording isn’t shared with you.');
    if (rec.status !== 'ready' || !rec.dailyId || rec.expiresAt <= Date.now()) throw new RecordingError('failed-precondition', 'This recording isn’t ready to watch.');
    if (!api) throw new RecordingError('failed-precondition', 'Recordings can’t be opened just now. Try again later.');
    const r = await api(`/recordings/${rec.dailyId}/access-link?valid_for_secs=${LINK_SECONDS}`);
    if (!r.ok || !r.j.download_link) throw new RecordingError('unavailable', 'We couldn’t open the recording. Try again in a moment.');
    return { url: r.j.download_link };
  }
  await classFor(db, uid, classId);
  if (!api) throw new RecordingError('failed-precondition', 'Recordings can’t be changed just now. Try again later.');
  if (action === 'stop') {
    const done = await endRecording({ db, api, id });
    return { status: done?.status ?? 'processing' };
  }
  if (action === 'delete') return { deleted: await removeRecording({ db, api, id }) };
  throw new RecordingError('invalid-argument', 'Choose what to do with the recording.');
}
// How long an opened recording's address works: long enough to watch the longest one.
export const LINK_SECONDS = MAX_RECORDING_SECONDS + 3600;

// Every 15 minutes, from scripts/video.mjs: stops recordings whose lesson has ended, finds the files
// that are ready, deletes those past their date or whose class is gone, and adds up the minutes.
export async function tidyRecordings({ db, api, monthStart, now = Date.now() }) {
  const out = { stopped: 0, ready: 0, deleted: 0, problems: 0, seconds: new Map() };
  for (const d of (await db.collection('lessonRecordings').get()).docs) {
    try {
      let rec = d.data();
      const cls = await read(db, `classes/${rec.classId}`);
      if (rec.status === 'recording') {
        const live = await read(db, `classes/${rec.classId}/live/state`);
        const on = live?.teaching && live.itemId === rec.itemId && now - (live.updatedAt?.toMillis?.() ?? 0) < LIVE_MS;
        if (!cls || !on || now - rec.startedAt > MAX_RECORDING_SECONDS * 1000) (rec = await endRecording({ db, api, id: d.id, now })), out.stopped++;
      }
      // A start that failed may still have made a file: looked for during the first day.
      if (rec.status === 'processing' || (rec.status === 'failed' && now - rec.startedAt < DAY)) {
        const was = rec.status;
        rec = await settleRecording({ db, api, id: d.id, now });
        if (was !== 'ready' && rec?.status === 'ready') out.ready++;
      }
      if (rec && (!cls || rec.expiresAt <= now)) {
        await removeRecording({ db, api, id: d.id });
        out.deleted++;
      }
    } catch (e) {
      out.problems++;
      console.error('A recording could not be tidied', d.id, String(e?.message ?? e));
    }
  }
  // Minutes stay counted after a recording is deleted.
  for (const u of (await db.collection('recordingUse').get()).docs) {
    const x = u.data();
    if (now - (x.at ?? 0) > 40 * DAY) await u.ref.delete();
    else if (x.org && x.at >= monthStart) out.seconds.set(x.org, (out.seconds.get(x.org) ?? 0) + (x.seconds ?? 0));
  }
  return out;
}
