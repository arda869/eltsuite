// The plan with video: one-to-one lessons are unlimited, and group lessons have so many hours a week. When those are
// used, the teacher's next group lesson runs without video, until Monday. A lesson that is on is never stopped, nor are its groups or someone coming back into it.
//
// Off until the plan opens: a super admin turns it on (`admin/calls.weekLimit`). Only a teacher with no organisation
// whose plan has an amount of video has a limit; an organisation has its call minutes (scripts/video.mjs).
//
// Which one a lesson is, is decided before anyone is in it, by the learners in its class: one learner, or none, is
// one-to-one and always has video. So a class of several never starts with one of them and is stopped as the next comes.
//
//   classes/{id}.video.weekUntil   when this class's video starts again: what every page shows. The server decides
//                                  again each time, so a page that changes it opens nothing.
import { read, refuse } from './own-core.js';
import { VIDEO_WEEK, videoUseOf } from './use-core.js';

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
/** Hours of group lessons a week in each plan that has video. */
export const WEEK_HOURS = { video: VIDEO_WEEK.hours };
export const isGroup = (cls) => num(cls?.learnerCount) > 1;
export const BACK_IN = 30 * 60000; // everyone's connection can drop: the same lesson can go on for this long after

/** When this teacher's group video starts again, if this week's is used; null when they can have a group lesson with video. */
export async function videoStopsUntil(db, uid, now = Date.now(), account) {
  const a = account === undefined ? await read(db, `accounts/${uid}`) : account, most = a?.org ? 0 : WEEK_HOURS[a?.plan];
  if (!most) return null;
  const week = await videoUseOf(db, uid, now);
  return week.used >= most ? week.next : null;
}
/** Whether the class's lesson is on now, or was a moment ago, on our own tool or moved from it. */
export async function lessonIsOn(db, classId, now = Date.now()) {
  const room = await read(db, `ownRooms/${classId}`), c = room?.call ? await read(db, `ownCalls/${room.call}`) : null;
  return c?.state === 'on' || now - Math.max(num(room?.overAt), num(room?.movedAt), num(c?.endedAt)) < BACK_IN;
}
/** Before a class's call opens: refuses when it would be a new lesson and the week's video is used. */
export async function mayStartVideo({ db, classId, cls, learner, now = Date.now() }) {
  if (!isGroup(cls) || !(await read(db, 'admin/calls'))?.weekLimit || (await lessonIsOn(db, classId, now))) return;
  const until = await videoStopsUntil(db, cls.teacherId, now, cls.org ? { org: cls.org } : undefined);
  if (!until) return;
  if (cls.video?.weekUntil !== until) await db.doc(`classes/${classId}`).update({ 'video.weekUntil': until });
  refuse('resource-exhausted', learner ? 'There’s no video in this lesson. You can still do the lesson here.' : 'This week’s group video is used. Starts again on Monday. You can teach this lesson without video. One-to-one lessons still have video.', { weekUntil: until });
}

/** With the scheduled job. A class's Daily room opens without asking this server, so it is closed at Daily until
 *  Monday, once nobody is in it; and every page is told, whichever tool the class uses. `busy` are the Daily rooms
 *  someone is in, or was a moment ago. `setRoom(name, properties)` changes a room at Daily and says if it worked. */
export async function tidyWeekLimit({ db, classes, accounts, busy, setRoom, now = Date.now() }) {
  const on = !!(await read(db, 'admin/calls'))?.weekLimit, until = new Map();
  let stopped = 0, opened = 0;
  for (const c of classes) {
    const v = c.data().video, uid = c.data().teacherId, mine = c.data().org ? { org: c.data().org } : accounts.get(uid) ?? null;
    if (!v?.room || (!on && !v.weekUntil)) continue;
    const key = mine?.org ? 'org' : uid;
    if (!until.has(key)) until.set(key, on ? await videoStopsUntil(db, uid, now, mine) : null);
    const to = isGroup(c.data()) ? until.get(key) : null;
    if (to === (v.weekUntil ?? null)) continue;
    if (to && (busy.has(v.room) || (await lessonIsOn(db, c.id, now)))) continue;
    // Closed for its organisation's minutes too: that stays as it is.
    if (!v.paused && !(await setRoom(v.room, { nbf: to ? Math.floor(to / 1000) : null }))) continue;
    await c.ref.update({ 'video.weekUntil': to });
    if (to) stopped++; else opened++;
  }
  return { stopped, opened };
}
