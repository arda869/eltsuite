import { HttpsError } from 'firebase-functions/v2/https';
import { endOf, hasClassRoom, isVisitorCode, nextTime, shutOrg, teacherOf, zoneOf } from '../notifications/session-invitations-logic.js';
import { notesDoc } from '../notifications/rich-text.js';
import { line } from '../notifications/material-email-logic.js';
import { coversNow } from './cover-rules.js';

// Visitors: people who come to a class's video with its link (eltsuite.com/call/<code>). They type a name and wait
// until a teacher of the class lets them in. Until then they are told only the class's name, its time, its teacher, how
// many people are there, and the notes if the teacher shows them. The room's own link is given only to somebody who was
// let in, and never the lesson, answers, messages, the class list or files.
//
// Whether a link works is worked out each time from the session, the class and the organisation, so it stops at once when
// any of them changes. visitorLinks/{code}: which session. visitorPasses/{id}: one person at the door, read by the class's
// teachers and written only here. It uses nothing only Node has, so the tests in the browser run this same code.

const MINUTE = 60000, HOUR = 60 * MINUTE;
export const LATE = HOUR; // a link works this long after a lesson's time is over, for one that runs on
const HERE = 75000; // seen this recently: still there (src/lib/presence.ts)
const LIVE_MS = 10 * MINUTE; // a lesson with no check-in for this long has ended (src/lib/live.ts)
export const MOST_WAITING = 25; // waiting for one session at a time
const MOST_COMING = 120; // new names at one door in ten minutes
export const KEEP_PASS = 24 * HOUR; // a visitor's name is deleted this long after the lesson

const refuse = (code, message, reason = 'said') => { throw new HttpsError(code, message, { reason }); };
const hash = async (x) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(x)))].map((b) => b.toString(16).padStart(2, '0')).join('');
const random = () => [...crypto.getRandomValues(new Uint8Array(20))].map((b) => b.toString(16).padStart(2, '0')).join('');
const isPass = (v) => typeof v === 'string' && /^[a-f0-9]{40}$/.test(v);
const ms = (t) => t?.toMillis?.() ?? (typeof t === 'number' ? t : 0);

/** What a code opens now, or null when it opens nothing. */
export async function doorOf(db, code, now) {
  if (!isVisitorCode(code)) return null;
  const link = await db.doc(`visitorLinks/${code}`).get();
  return link.exists && link.get('sessionId') ? doorFor(db, link.get('sessionId'), now, code) : null;
}
async function doorFor(db, id, now, code) {
  const [inv, sdoc] = await Promise.all([db.doc(`sessionInvites/${id}`).get(), db.doc(`sessions/${id}`).get()]);
  const s = sdoc.exists ? sdoc.data() : null;
  if (!inv.exists || !inv.get('open') || (code && inv.get('code') !== code) || !s || s.cancelled || !(await hasClassRoom(db, s))) return null;
  const by = inv.get('by'), [c, account, profile] = await Promise.all([db.doc(`classes/${s.classId}`).get(), db.doc(`accounts/${by}`).get(), db.doc(`users/${by}`).get()]);
  if (!c.exists || c.get('status') !== 'active' || account.get('suspended') === true || (await shutOrg(db, by, c.data()))) return null;
  const at = nextTime(s, now, LATE), ends = endOf(s);
  return { id, s, c: c.data(), classId: s.classId, by, teacher: line(profile.get('displayName'), 80) || line(s.ownerName, 80) || 'Your teacher', at, over: at === null && ends !== null };
}
const liveOf = async (db, classId, now) => { const l = (await db.doc(`classes/${classId}/live/state`).get()).data(); return !!l?.teaching && now - ms(l.updatedAt) < LIVE_MS; };

// How many are there is asked by every page that is open, so it is counted once in ten seconds for each class.
const counted = new Map();
async function hereIn(db, classId, now) {
  const was = counted.get(classId);
  if (was && now - was.at < 10000 && now >= was.at) return was.n;
  const [learners, visitors] = await Promise.all([db.collection(`classes/${classId}/presence`).where('video', '==', true).get(), db.collection('visitorPasses').where('classId', '==', classId).get()]);
  const n = 1 + learners.docs.filter((d) => now - ms(d.get('at')) < HERE).length + visitors.docs.filter((d) => d.get('state') === 'in' && now - d.get('seenAt') < HERE).length;
  if (counted.size > 500) counted.clear();
  counted.set(classId, { at: now, n });
  return n;
}

/** What anyone with the link is told. */
async function shown(db, door, now) {
  // On: the teacher is teaching this class live, around this session's time.
  const near = door.at !== null && now > door.at - 30 * MINUTE, on = near && (await liveOf(db, door.classId, now));
  return { title: line(door.c.name, 120) || 'Online lesson', teacher: door.teacher, start: door.at, mins: door.s.mins, tz: zoneOf(door.s), on, here: on ? await hereIn(db, door.classId, now) : 0, notes: door.s.showNotes === true ? notesDoc(door.s) : null };
}

/** Everything the page behind a link asks for. data: { do: 'look' | 'come' | 'state' | 'leave', code, name?, id?, key? }. */
export async function visitorDoorFor({ db, uid = null, data, now = Date.now() }) {
  const door = await doorOf(db, data?.code, now);
  if (data?.do === 'look' || data?.do === 'come') {
    if (!door) return { open: false };
    if (door.over) return { open: false, over: true };
    const info = await shown(db, door, now);
    // The class's own people join from their lesson.
    if (uid) {
      const u = await db.doc(`users/${uid}`).get();
      if (u.get('role') === 'learner' && u.get('classId') === door.classId) return { open: true, info, yours: 'learner' };
      if (door.c.teacherId === uid || door.c.coTeachers?.[uid] || coversNow(door.c, uid)) return { open: true, info, yours: 'teacher', classId: door.classId };
    }
    if (data.do === 'look') return { open: true, info };
    const name = line(data.name, 60);
    if (!name) refuse('invalid-argument', 'Type your name first.');
    const passes = (await db.collection('visitorPasses').where('sessionId', '==', door.id).get()).docs;
    if (passes.filter((d) => d.get('state') === 'waiting' && now - d.get('seenAt') < HERE).length >= MOST_WAITING || passes.filter((d) => now - d.get('at') < 10 * MINUTE).length >= MOST_COMING) refuse('resource-exhausted', 'Too many people are waiting to join. Try again in a few minutes.');
    const id = random(), key = random(), until = door.at + door.s.mins * MINUTE + LATE;
    await db.doc(`visitorPasses/${id}`).set({ classId: door.classId, sessionId: door.id, name, state: 'waiting', at: now, seenAt: now, until, keyHash: await hash(key), expiresAt: new Date(until + KEEP_PASS) });
    return { open: true, info, id, key, state: 'waiting' };
  }
  if (data?.do !== 'state' && data?.do !== 'leave') refuse('invalid-argument', 'We couldn’t open this link. Reload the page.');
  if (!isPass(data.id) || !isPass(data.key)) return { open: false };
  const ref = db.doc(`visitorPasses/${data.id}`), pass = await ref.get();
  if (!pass.exists || pass.get('keyHash') !== (await hash(data.key))) return { open: false };
  if (data.do === 'leave') { if (['waiting', 'in'].includes(pass.get('state'))) await ref.update({ state: 'left' }); return { open: !!door, state: 'left' }; }
  if (!door || door.id !== pass.get('sessionId')) return { open: false };
  if (door.over || now > pass.get('until')) return { open: false, over: true };
  const info = await shown(db, door, now);
  let state = pass.get('state');
  // The lesson they were let into has ended, so its video has too.
  if (state === 'in' && pass.get('live') && !(await liveOf(db, door.classId, now))) { await ref.update({ state: 'left' }); return { open: false, over: true }; }
  if (['waiting', 'in'].includes(state) && now - pass.get('seenAt') > 8000) await ref.update({ seenAt: now });
  if (state !== 'in') return { open: true, info, state };
  if (door.c.video?.paused || !door.c.video?.url) return { open: true, info, state: 'waiting' };
  const recording = (await db.doc(`classes/${door.classId}/live/recording`).get()).get('on') === true;
  return { open: true, info, state, url: door.c.video.url, recording };
}

/** A teacher answers somebody at the door. to: 'in' (let in), 'no' (not now) or 'out' (removed from the video). */
export async function answerVisitorFor({ db, caller, data, toDaily, now = Date.now() }) {
  if (!isPass(data?.id) || !['in', 'no', 'out'].includes(data.to)) refuse('invalid-argument', 'Choose a person first.');
  const ref = db.doc(`visitorPasses/${data.id}`), pass = await ref.get();
  if (!pass.exists) refuse('not-found', 'This person has left.');
  const c = await teacherOf(db, caller, pass.get('classId'));
  if (data.to !== 'in') { await ref.update({ state: data.to }); return { state: data.to }; }
  const door = await doorFor(db, pass.get('sessionId'), now);
  if (!door || door.over) refuse('failed-precondition', 'The link to this lesson has stopped, so nobody can join with it.');
  if (pass.get('state') !== 'waiting' || now - pass.get('seenAt') > HERE) refuse('failed-precondition', `${pass.get('name')} has left.`);
  const orgId = c.org || (await db.doc(`accounts/${c.teacherId}`).get()).get('org'), org = orgId ? (await db.doc(`orgs/${orgId}`).get()).data() : null, cap = org?.limits?.callMinutes;
  if (c.video?.paused || (typeof cap === 'number' && (org.usage?.callMinutes ?? 0) >= cap)) refuse('resource-exhausted', 'Your organisation has used its call minutes for this month, so visitors can’t join.');
  if (!c.video?.url) refuse('failed-precondition', 'The class’s video room isn’t ready yet. Try again in a few minutes.');
  // Visitors come into the class's Daily room, so a class on our own tool goes on there, everyone together.
  if (c.video.own) await toDaily(pass.get('classId'));
  // The room gets a new link once the lesson is over (scripts/video.mjs), so nobody keeps one that works.
  await db.doc(`classes/${pass.get('classId')}`).update({ 'video.visited': now });
  await ref.update({ state: 'in', inAt: now, live: await liveOf(db, pass.get('classId'), now) });
  return { state: 'in' };
}

/** Once a day: the names of people whose lesson was over a day ago. */
export async function tidyVisitors({ db, now = Date.now() }) {
  const old = (await db.collection('visitorPasses').where('until', '<', now - KEEP_PASS).get()).docs;
  for (const d of old) await d.ref.delete();
  return old.length;
}
