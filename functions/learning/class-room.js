import { endRecording, LIVE_MS } from './recording-core.js';

// A class's video room on Daily, when a teacher stops teaching the class (functions/orgs/leave-core.js). The room's
// address and its host key would go on opening the room they had, so the class gets a new room and the old one is
// deleted, which ends the call in it. While another teacher is teaching a lesson in it, only the one who left is put out,
// and the new room waits until the lesson is over: `video.renew`, for scripts/video.mjs, which also does it where the
// function has no key.
const DAY = 864e5;
const read = async (db, path) => (await db.doc(path).get()).data();
export const lessonOn = (live, now) => live?.teaching === true && now - (live.updatedAt?.toMillis?.() ?? 0) < LIVE_MS;

export const ROOM = { enable_screenshare: true, enable_chat: false, enable_prejoin_ui: true, start_video_off: true, start_audio_off: true, max_participants: 40, enable_people_ui: true };
const roomName = (classId, now) => `c-${classId.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 44)}-${now.toString(36)}`;

/** A new room for the class, with a new host key. Asked again after it stopped half way, it starts afresh: nothing points at the unfinished one. */
export async function renewRoom({ db, api, classId, now = Date.now() }) {
  const at = db.doc(`classes/${classId}`), c = (await at.get()).data(), v = c?.video;
  if (!v?.room) return false;
  const marker = await read(db, `classes/${classId}/live/recording`);
  if (marker?.on) await endRecording({ db, api, id: marker.id, now });
  const name = roomName(classId, now), room = await api('/rooms', { name, privacy: 'public', properties: ROOM });
  if (!room.ok) throw new Error(`No new room (${room.status}).`);
  const exp = Math.floor((now + 365 * DAY) / 1000), key = await api('/meeting-tokens', { properties: { room_name: name, is_owner: true, exp } });
  if (!key.ok) throw new Error(`No host key (${key.status}).`);
  await db.doc(`classes/${classId}/video/host`).set({ token: key.j.token, exp });
  const { paused: _paused, renew: _renew, visited: _visited, ...rest } = v;
  await at.update({ video: { ...rest, url: room.j.url, room: name, at: now, noChat: true } });
  // The minutes of the old room still count for the organisation this month.
  if (c.org) await db.doc(`callUse/${v.room}`).set({ org: c.org, by: null, at: now }, { merge: true });
  await api(`/rooms/${v.room}`, undefined, 'DELETE');
  return true;
}

/** `name`: how they are called in the call. Daily knows people in a room only by that. */
export async function closeRoomTo({ db, api, classId, name, now = Date.now() }) {
  const at = db.doc(`classes/${classId}`), c = (await at.get()).data();
  if (!c?.video?.room) return;
  const on = lessonOn(await read(db, `classes/${classId}/live/state`), now);
  if (api && !on) try { return void (await renewRoom({ db, api, classId, now })); } catch (e) { console.error('A class’s video room is changed later.', classId, String(e?.message ?? e)); }
  await at.update({ 'video.renew': true });
  if (!api || !name) return;
  const here = await api(`/rooms/${c.video.room}/presence`), ids = (here.ok ? here.j.data ?? [] : []).filter((p) => p.userName === name).map((p) => p.id);
  if (ids.length) await api(`/rooms/${c.video.room}/eject`, { ids });
}
