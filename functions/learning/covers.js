import { HttpsError } from 'firebase-functions/v2/https';
import { FieldValue, FieldPath } from 'firebase-admin/firestore';
import { chatsFollowClass } from '../messaging/class-shut.js';
import { classChatFor } from '../messaging/class-chat.js';
import { hasTeacher } from '../orgs/no-teacher.js';
import { reportsWithout } from '../safety/reports.js';
import { follow } from '../orgs/leave-core.js';
import { coversNow, dayIn, daysWords, isDay, isZone, nextDay, startOfDay } from './cover-rules.js';

// Cover teachers (cover-rules.js says who is one). An admin of the organisation or the class's teacher adds one, changes
// the days or ends it. What there is:
//   classes/{id}.coverTeachers.{uid}       what the rules and the functions ask, with the server's clock
//   classes/{id}/coverNotes/{uid}  “What should they know?”, for the class's teachers and that cover teacher on their days
//   classCovers/{classId}_{uid}    the same days for the cover teacher's own list, and what is still to do (`next`)
//   coveredClasses/{uid}           the classes they have covered, for the day their account is deleted
// Nobody waits for a job to lose their access: the moment in the class has passed. What the job (index.js, every minute)
// does is what a clock can't: it opens the live tools and chats when the days start and tidies up after them.

const OWNER = 'ardanurioglu@gmail.com';
const lower = (v) => String(v || '').trim().toLowerCase();
const validId = (v) => typeof v === 'string' && /^[A-Za-z0-9_-]{1,150}$/.test(v);
const fail = (code, message) => { throw new HttpsError(code, message); };
const read = async (db, path) => (await db.doc(path).get()).data();
const nameIn = (org, uid) => String(org?.teachers?.[uid]?.name || org?.teachers?.[uid]?.email || 'A teacher').slice(0, 80);
export const recordOf = (classId, uid) => `classCovers/${classId}_${uid}`;
const MOST = 5, LONGEST = 366;

async function whoAsks(db, auth) {
  if (!auth?.uid) fail('unauthenticated', 'Sign in first.');
  if (auth.token?.proxyBy) fail('permission-denied', 'Leave the preview account to change who teaches a class.');
  const email = lower(auth.token?.email), above = !!email && (email === OWNER || (auth.token?.email_verified === true && !!(await read(db, `superAdmins/${email}`))));
  if ((await read(db, `accounts/${auth.uid}`))?.suspended === true && !above) fail('permission-denied', 'This account is paused.');
  return { uid: auth.uid, email, above };
}
const mayChoose = (me, c, org) => me.above || c.teacherId === me.uid || (org?.adminEmails ?? []).map(lower).includes(me.email);

/** The clock the days are counted on: the one of the class's messages when it has one, its teacher's, or the adder's. */
async function zoneOf(db, c, asked) {
  const own = c.messaging?.hours?.tz, theirs = hasTeacher(c) ? (await read(db, `zones/${c.teacherId}`))?.tz : null;
  return [own, theirs, asked].find(isZone) ?? 'UTC';
}
const news = (tx, db, r, what, by, teacher, at) => {
  const about = { kind: 'cover', what, className: r.className, name: r.name, first: r.first, last: r.last, class: r.classId, at };
  for (const to of new Set([r.uid, teacher])) if (to && to !== by) tx.set(db.doc(`reportNews/cover_${r.classId}_${r.uid}_${to}`), { ...about, to, you: to === r.uid });
};
const log = (tx, db, org, me, byName, what, detail, at) => { if (org) tx.set(db.collection(`orgs/${org}/log`).doc(), { by: me.uid, byName: String(byName || me.email).slice(0, 80), at, what, detail: String(detail).slice(0, 400) }); };

/** Adds a cover teacher or changes their days and their note. */
async function setCover(at, me, data, now) {
  const { db } = at, { classId, uid, first, last } = data, ref = db.doc(`classes/${classId}`), note = String(data.note ?? '').trim();
  if (!validId(classId) || !validId(uid)) fail('invalid-argument', 'Choose a teacher.');
  if (!isDay(first) || !isDay(last)) fail('invalid-argument', 'Choose the first day and the last day.');
  if (last < first) fail('failed-precondition', 'The last day is before the first day. Change one of them.');
  if (note.length > 1000) fail('invalid-argument', 'The note is too long. Keep it under 1,000 characters.');
  if ((Date.parse(last) - Date.parse(first)) / 864e5 >= LONGEST) fail('failed-precondition', 'Cover can last up to a year. Choose an earlier last day.');
  const before = await ref.get(), zone = before.exists ? await zoneOf(db, before.data(), data.zone) : 'UTC';
  const theirs = await read(db, `accounts/${uid}`), user = await read(db, `users/${uid}`);
  const from = startOfDay(first, zone), until = startOfDay(nextDay(last), zone);
  const changed = await db.runTransaction(async (tx) => {
    const c = (await tx.get(ref)).data(), org = c?.org ? (await tx.get(db.doc(`orgs/${c.org}`))).data() : null, was = c ? (await tx.get(db.doc(recordOf(classId, uid)))).data() : null;
    if (!c || c.status === 'session' || c.session || !mayChoose(me, c, org)) fail('permission-denied', 'Only the class’s teacher or an admin of the organisation can add a cover teacher.');
    if (!org) fail('failed-precondition', 'Only a class of an organisation can have a cover teacher. You can invite a co-teacher instead.');
    if (c.status !== 'active') fail('failed-precondition', 'This class isn’t active. Restore the class first.');
    if (!org.teachers?.[uid] || user?.role !== 'teacher') fail('failed-precondition', 'This teacher isn’t in the organisation any more. Choose another one.');
    if (theirs?.suspended === true) fail('failed-precondition', `${nameIn(org, uid)}’s account is paused. Choose another teacher.`);
    if (c.teacherId === uid || c.coTeachers?.[uid]) fail('failed-precondition', c.coTeachers?.[uid]?.role === 'viewer' ? `${nameIn(org, uid)} can already look at this class. Make them a co-teacher, or remove them first.` : `${nameIn(org, uid)} already teaches this class.`);
    if (until <= now) fail('failed-precondition', 'The last day has already passed. Choose today or a later day.');
    if (!c.coverTeachers?.[uid] && Object.keys(c.coverTeachers ?? {}).length >= MOST) fail('failed-precondition', `A class can have up to ${MOST} cover teachers. End one first.`);
    if (was?.state === 'ending') fail('failed-precondition', 'We’re still ending their last cover. Try again in a minute.');
    const name = nameIn(org, uid), r = { classId, className: String(c.name ?? '').slice(0, 80), org: c.org, uid, name, first, last, zone, from, until, next: from > now ? from : until, state: from > now ? 'set' : 'on', by: me.uid, byName: nameIn(org, me.uid), at: now };
    tx.update(ref, new FieldPath('coverTeachers', uid), { name, first, last, from, until });
    tx.set(db.doc(recordOf(classId, uid)), r);
    tx.set(db.doc(`coveredClasses/${uid}`), { classes: FieldValue.arrayUnion(classId) }, { merge: true });
    if (note) tx.set(ref.collection('coverNotes').doc(uid), { note, by: me.uid, at: now }); else tx.delete(ref.collection('coverNotes').doc(uid));
    const moved = !was || was.first !== first || was.last !== last;
    if (moved) {
      news(tx, db, r, was ? 'changed' : 'set', me.uid, hasTeacher(c) ? c.teacherId : null, now);
      log(tx, db, c.org, me, org.teachers?.[me.uid]?.name || data.byName, was ? 'Changed a cover teacher’s days' : 'Added a cover teacher', `${c.name}: ${name}, ${daysWords(first, last)}`, now);
    }
    return { first, last, zone, from, until };
  });
  // The class is right by now. If the live tools and chats don't follow here, the class's own trigger does it again.
  await settle(at, classId, coversNow({ coverTeachers: { [uid]: changed } }, uid, now) ? [] : [uid], now).catch((e) => console.error('A cover teacher’s live tools will follow by themselves.', classId, String(e?.message ?? e)));
  return changed;
}

/** The copies of who teaches the class, as it is now: the Realtime Database, shared documents and chats. */
export async function settle({ db, tools = {} }, classId, stopped = [], now = Date.now()) {
  if (!(await db.doc(`classes/${classId}`).get()).exists) return;
  await tools.access?.(classId);
  await chats(db, classId, stopped, now);
}
async function chats(db, classId, stopped, now) {
  await chatsFollowClass(db, classId, FieldValue.delete(), stopped, now);
  await classChatFor(db, classId, { now });
}

/** Ends one, now. `by`: who did it, or null when the days are over or their account changed. Safe to run again. */
export async function endCover(at, classId, uid, { me = null, byName = '', now = Date.now() } = {}) {
  const { db } = at, ref = db.doc(`classes/${classId}`), record = db.doc(recordOf(classId, uid)), state = ref.collection('live').doc('state');
  const went = await db.runTransaction(async (tx) => {
    const [cls, rec, live] = await tx.getAll(ref, record, state), c = cls.data(), r = rec.data(), mine = c?.coverTeachers?.[uid];
    if (!mine && !r) return null;
    // Their days may have been changed while this was on its way.
    if (!me && r && r.state !== 'ending' && r.until > now && at.over) return null;
    if (mine) tx.update(ref, new FieldPath('coverTeachers', uid), FieldValue.delete());
    tx.delete(ref.collection('coverNotes').doc(uid));
    if (!r) return { stays: true };
    const stays = !c || c.teacherId === uid || !!c.coTeachers?.[uid], ended = !stays && live.get('teaching') === true && live.get('teacherUid') === uid;
    if (ended) tx.update(state, { teaching: false, sync: false, board: null, notebook: null, groupsOn: null, compare: null, video: null, timer: null, updatedAt: FieldValue.serverTimestamp() });
    if (r.state !== 'ending') {
      news(tx, db, r, 'ended', me?.uid, hasTeacher(c) ? c.teacherId : null, now);
      if (me) log(tx, db, r.org, me, byName, 'Ended a cover', `${r.className}: ${r.name}, ${daysWords(r.first, r.last)}`, now);
    }
    // Still in the list until everything has followed: the job goes on with it.
    tx.set(record, { state: 'ending', next: now, ended: r.ended === true || ended }, { merge: true });
    return { stays, ended: r.ended === true || ended, name: r.name };
  });
  if (!went) return false;
  if (!went.stays) {
    // Out of the live tools, calls and chats, and what was theirs in the class is its teacher's, as when a co-teacher leaves.
    await follow(db, at.tools ?? {}, { uid, name: went.name }, classId, { to: null, ended: went.ended });
    await reportsWithout(db, classId, [uid]);
    await chats(db, classId, [uid], now);
  }
  await record.delete();
  return true;
}

/** Everything somebody covers, or everything of one class, ends at once: they left the organisation, or the class went. */
export async function endCoversOf(at, { uid, classId, org, keepOrg }, now = Date.now()) {
  const all = (await at.db.collection('classCovers').where(uid ? 'uid' : 'classId', '==', uid ?? classId).get()).docs.map((d) => d.data()).filter((r) => (!classId || r.classId === classId) && (!org || r.org === org) && (!keepOrg || r.org !== keepOrg));
  for (const r of all) await endCover(at, r.classId, r.uid, { now });
  return all.length;
}

/** Every minute: the days that start and the days that are over. One that fails is there again the next minute. */
export async function coversDue(at, now = Date.now()) {
  let failed = 0, done = 0;
  for (const d of (await at.db.collection('classCovers').where('next', '<=', now).limit(200).get()).docs) {
    const r = d.data();
    try {
      if (r.state === 'set' && r.until > now) {
        await settle(at, r.classId, [], now);
        await at.db.runTransaction(async (tx) => { const x = (await tx.get(d.ref)).data(); if (x?.state === 'set' && x.from === r.from) tx.update(d.ref, { state: 'on', next: x.until }); });
      } else await endCover({ ...at, over: true }, r.classId, r.uid, { now });
      done += 1;
    } catch (e) { failed += 1; console.error('A cover teacher’s days wait for the next run.', d.id, String(e?.message ?? e)); }
  }
  if (failed) throw new Error(`${failed} covers wait for the next run.`);
  return done;
}

/** set (add or change) and end. */
export async function coverTeacherService(at, auth, data, now = Date.now()) {
  const me = await whoAsks(at.db, auth);
  if (data?.action === 'set') return setCover(at, me, data, now);
  if (data?.action !== 'end' || !validId(data.classId) || !validId(data.uid)) fail('invalid-argument', 'Choose what to do.');
  const c = await read(at.db, `classes/${data.classId}`), org = c?.org ? await read(at.db, `orgs/${c.org}`) : null;
  // The cover teacher can end it themselves too.
  if (!c || !(mayChoose(me, c, org) || (c.coverTeachers?.[data.uid] && data.uid === me.uid))) fail('permission-denied', 'Only the class’s teacher or an admin of the organisation can end this.');
  return { ended: await endCover(at, data.classId, data.uid, { me, byName: org?.teachers?.[me.uid]?.name || data.byName, now }) };
}
