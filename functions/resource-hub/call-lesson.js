// What is taught in a call outside a class. One record for each call, callLessons/{key}, which only this service writes: who may
// teach in the call, and what is on. The lesson itself is a live lesson with a code, as anywhere else (session.js). People who came
// by the call’s link read a second copy under the link’s own code; firestore.rules says who reads which.
import { HttpsError } from 'firebase-functions/v2/https';
import { FieldValue } from 'firebase-admin/firestore';
import { callKey, chatOrganiser, isOn } from './call-core.js';

const ID = /^[A-Za-z0-9_-]{1,150}$/;
const fail = (code, message) => { throw new HttpsError(code, message); };
const OVER = 'This call has ended. Start a call, then choose what to teach.';
const clean = value => (typeof value === 'string' && ID.test(value) ? value : '');

/** The call’s link, when it is this call’s own. */
async function linkOf(db, code, where, id) {
  const link = clean(code) && (await db.doc(`callLinks/${code}`).get()).data();
  return link?.[where] === id ? [callKey({ code })] : [];
}
/** The call as the database has it, never as the browser says: who organises it, when it started and where its record is. null when it is over. */
export async function callOf(db, given, now) {
  let chatId = clean(given?.chatId), sessionId = clean(given?.sessionId), code = clean(given?.code);
  if (!chatId && !sessionId) {
    const link = code && (await db.doc(`callLinks/${code}`).get()).data();
    if (!link) return null;
    chatId = clean(link.chatId); sessionId = clean(link.sessionId);
    if (!chatId && !sessionId) return isOn(link.at, !link.url, now) ? { ids: [callKey({ code })], at: link.at, organiser: link.by, from: { code } } : null;
  }
  if (chatId) {
    const chat = (await db.doc(`chats/${chatId}`).get()).data();
    if (!chat || !isOn(chat.call?.at, chat.call?.ended, now)) return null;
    return { ids: [callKey({ chatId }), ...await linkOf(db, chat.call.code, 'chatId', chatId)], at: chat.call.at, organiser: chatOrganiser(chat, now), from: { chatId } };
  }
  const meeting = (await db.doc(`sessions/${sessionId}`).get()).data();
  if (!meeting || meeting.classId || !isOn(meeting.live?.at, false, now)) return null;
  return { ids: [callKey({ sessionId }), ...await linkOf(db, meeting.guest, 'sessionId', sessionId)], at: meeting.live.at, organiser: meeting.owner, from: { sessionId } };
}
const refOf = (db, call) => db.doc(`callLessons/${call.ids[0]}`);
/** What is kept for this call. A record of an earlier call in the same place says nothing about this one. */
const keptFor = (call, data) => (data?.at === call.at && data.organiser === call.organiser ? { teachers: data.teachers ?? {}, on: data.on ?? null } : { teachers: {}, on: null });
const write = (db, tx, call, kept) => { for (const id of call.ids) tx.set(db.doc(`callLessons/${id}`), { at: call.at, organiser: call.organiser, teachers: kept.teachers, on: kept.on }); };
const leads = (call, kept, uid) => !!uid && (uid === call.organiser || !!kept.teachers[uid]);

/** The call, for somebody who may choose what is taught in it. */
export async function teachesCall(db, uid, given, now) {
  const call = await callOf(db, given, now);
  if (!call) fail('failed-precondition', OVER);
  const kept = keptFor(call, (await refOf(db, call).get()).data());
  if (!leads(call, kept, uid)) fail('permission-denied', 'Only the call’s organiser, and the people they make teachers, can choose what to teach.');
  return { ...call, ...kept };
}
const nameOf = async (db, uid) => String((await db.doc(`users/${uid}`).get()).data()?.displayName ?? '').slice(0, 80) || 'Teacher';
/** The others who teach in this call: teachers of the lesson too, for as long as it is on. */
export const teachersBeside = (call, uid) => [...new Set([call.organiser, ...Object.keys(call.teachers)])].filter(id => id && id !== uid);
export const asCoTeachers = async (db, call, uid) => Object.fromEntries(await Promise.all(teachersBeside(call, uid).map(async id => [id, { role: 'co', name: call.teachers[id]?.name ?? await nameOf(db, id) }])));

/** Says what is on. Gives the lesson that was on until now, which ends. */
export const putOn = (db, uid, call, on) => db.runTransaction(async tx => {
  const kept = keptFor(call, (await tx.get(refOf(db, call))).data());
  if (!leads(call, kept, uid)) fail('permission-denied', 'You can’t choose what to teach in this call now.');
  write(db, tx, call, { ...kept, on });
  return { before: kept.on, teachers: kept.teachers };
});
/** A lesson has ended: nothing is on, unless something else already is. */
export async function takeOff(db, from, classId) {
  if (!from) return;
  for (const id of from) await db.runTransaction(async tx => {
    const ref = db.doc(`callLessons/${id}`), on = (await tx.get(ref)).data()?.on;
    if (on?.classId === classId) tx.update(ref, { on: null });
  });
}

/** The organiser makes somebody a teacher in this call, or a learner again. Gives the lesson to end, if it was theirs. */
export async function setTeacher(db, realtime, uid, data, now) {
  const call = await callOf(db, data.call, now), who = clean(data.uid), make = data.on === true;
  if (!call) fail('failed-precondition', 'This call has ended.');
  if (!uid || uid !== call.organiser) fail('permission-denied', 'Only the call’s organiser can choose who teaches.');
  if (!who || who === uid) fail('invalid-argument', 'Choose somebody else in the call.');
  const [profile, account] = await Promise.all([db.doc(`users/${who}`).get(), db.doc(`accounts/${who}`).get()]);
  if (make && (profile.data()?.role !== 'teacher' || account.data()?.suspended === true)) fail('failed-precondition', 'Only people signed in with a teacher account can teach in a call.');
  const name = String(profile.data()?.displayName ?? '').slice(0, 80) || 'Teacher';
  const kept = await db.runTransaction(async tx => {
    const now_ = keptFor(call, (await tx.get(refOf(db, call))).data()), lesson = now_.on && await tx.get(db.doc(`classes/${now_.on.classId}`));
    const teachers = { ...now_.teachers };
    if (make) teachers[who] = { name }; else delete teachers[who];
    write(db, tx, call, { teachers, on: now_.on });
    if (lesson?.data()?.session && lesson.data().teacherId !== who) tx.update(db.doc(`classes/${now_.on.classId}`), { [`coTeachers.${who}`]: make ? { role: 'co', name } : FieldValue.delete() });
    return { on: now_.on, theirs: lesson?.data()?.teacherId === who };
  });
  if (kept.on && !kept.theirs) await realtime.ref(`classTeachers/${kept.on.classId}/${who}`).set(make ? true : null);
  return { end: !make && kept.theirs ? kept.on.classId : '' };
}

/** Who taught in calls that are long over. */
export async function forgetCalls(db, now) {
  const old = await db.collection('callLessons').where('at', '<=', now - 2 * 864e5).get();
  await Promise.all(old.docs.map(doc => doc.ref.delete()));
}
/** While a lesson is on in a call: whether the call is, and whether a teacher’s page still is. Somebody who came by a link made later finds it too. */
export async function stillTaught(db, classId, session, now) {
  const call = await callOf(db, session.from, now);
  if (!call || call.at !== session.callAt) return false;
  const kept = (await refOf(db, call).get()).data();
  if (kept?.at !== call.at || kept.on?.classId !== classId) return false;
  const live = (await db.doc(`classes/${classId}/live/state`).get()).data(), beat = live?.updatedAt?.toMillis?.() ?? 0;
  if (now - Math.max(beat, session.startedAt) > 10 * 60e3) return false;
  for (const id of call.ids.slice(1)) await db.doc(`callLessons/${id}`).set(kept);
  return call.ids;
}
