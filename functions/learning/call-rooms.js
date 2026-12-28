import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { callKeys } from '../calls/keys.js';
import { CallRefused, reserveOwnCall } from '../calls/own-core.js';
import { classOnOwn, openGroups } from '../calls/classCall.js';

const limited = (value, max = 150) => typeof value === 'string' && value.length > 0 && value.length < max && !value.includes('/');

export const reserveCallRoom = async (db, uid, forWhat) => (await reserveCallRooms(db, uid, [forWhat]))[0];

/** A room for each of these, all or none. More than one is only for the groups of one class. */
export async function reserveCallRooms(db, uid, forWhats, connected = callKeys().connected) {
  const [forWhat] = Array.isArray(forWhats) ? forWhats : [], many = forWhats?.length ?? 0;
  if (!uid || !limited(forWhat)) throw new HttpsError('invalid-argument', 'Choose a call to start.');
  if (many > 1) {
    const group = /^breakout:([^:]+):([^:]+)$/, one = what => limited(what) ? group.exec(what) : null, cls = one(forWhat)?.[1];
    if (many > 12) throw new HttpsError('resource-exhausted', 'Finish an existing call before starting another.');
    if (!cls || new Set(forWhats).size !== many || forWhats.some(what => one(what)?.[1] !== cls)) throw new HttpsError('invalid-argument', 'Choose a call to start.');
  }
  const user = (await db.doc(`users/${uid}`).get()).data();
  const teacher = user?.role === 'teacher';
  const learner = user?.role === 'learner';
  if (!teacher && !learner) throw new HttpsError('permission-denied', 'This account cannot start a call.');
  const [kind, id, extra] = forWhat.split(':');
  if (!limited(id) || (extra && !limited(extra))) throw new HttpsError('invalid-argument', 'Choose a call to start.');
  let chat = null, chatKey = '', ownClass = null;
  if (kind === 'chat' && !extra) {
    chat = (await db.doc(`chats/${id}`).get()).data();
    chatKey = learner ? user.learnerId : uid;
    if (!chat?.members?.includes(chatKey)) throw new HttpsError('permission-denied', 'This conversation is unavailable.');
  } else if (teacher && kind === 'instant' && id === uid && !extra) {
    // The teacher's own instant room.
  } else if (teacher && kind === 'session' && !extra) {
    const session = (await db.doc(`sessions/${id}`).get()).data();
    if (session?.kind !== 'meeting' || (session.owner !== uid && !session.attendees?.includes(uid)))
      throw new HttpsError('permission-denied', 'This meeting is unavailable.');
  } else if (teacher && kind === 'breakout' && extra) {
    const cls = (await db.doc(`classes/${id}`).get()).data();
    if (cls?.teacherId !== uid && cls?.coTeachers?.[uid]?.role !== 'co')
      throw new HttpsError('permission-denied', 'This classroom is unavailable.');
    if (callKeys().classes && await classOnOwn(db, id, cls)) ownClass = cls; // the class is on our own tool, so its groups are too
  } else throw new HttpsError('permission-denied', 'This call cannot be started from this account.');

  const account = (await db.doc(`accounts/${uid}`).get()).data();
  if (account?.suspended === true) throw new HttpsError('permission-denied', 'This account is suspended.');
  if (typeof account?.org === 'string') {
    const org = (await db.doc(`orgs/${account.org}`).get()).data();
    const cap = org?.limits?.callMinutes;
    if (typeof cap === 'number' && cap >= 0 && (org?.usage?.callMinutes ?? 0) >= cap)
      throw new HttpsError('resource-exhausted', 'The organisation has used its call minutes for this month.');
  }
  const said = e => { throw e instanceof CallRefused ? new HttpsError(e.code, e.message) : e; };
  if (ownClass) return openGroups(db, { uid, classId: id, cls: ownClass, groups: forWhats.map(what => what.split(':')[2]) }).catch(said);
  // Two people in a chat, where a super admin chose our own tool. A call that is on keeps the tool it started with.
  const own = chat && many === 1 ? await reserveOwnCall(db, { uid, key: chatKey, learner, chatId: id, chat, connected }).catch(said) : null;
  return own ? [own] : takeDailyRooms(db, uid, forWhats, learner);
}

/** Ready rooms from Daily, all or none, for someone who has been checked. */
export async function takeDailyRooms(db, uid, forWhats, learner) {
  const many = forWhats.length;
  const hour = Math.floor(Date.now() / 3600000);
  const allowance = db.doc(`callReservationLimits/${uid}_${hour}`);
  const activeRef = db.doc(`callActiveReservations/${uid}`);
  for (let tries = 0; tries < 5; tries++) {
    const free = await db.collection('callRooms').where('state', '==', 'free').limit(9 + many).get();
    if (free.size < many) throw new HttpsError('resource-exhausted', 'No call room is free right now. Try again in a few minutes.');
    const left = [...free.docs], picks = forWhats.map(() => left.splice(Math.floor(Math.random() * left.length), 1)[0]);
    const result = await db.runTransaction(async tx => {
      const [rate, active, ...found] = await Promise.all([tx.get(allowance), tx.get(activeRef), ...picks.map(pick => tx.get(pick.ref))]);
      if (found.some(room => room.get('state') !== 'free')) return null;
      if ((rate.get('count') ?? 0) + many > 30) throw new HttpsError('resource-exhausted', 'Too many calls have been started from this account. Try again later.');
      const rooms = Object.fromEntries(Object.entries(active.get('rooms') ?? {}).filter(([, entry]) => Date.now() - (entry?.at ?? 0) < 8 * 3600000));
      if (Object.keys(rooms).length + many > (learner ? 2 : 12))
        throw new HttpsError('resource-exhausted', 'Finish an existing call before starting another.');
      picks.forEach((pick, i) => {
        tx.update(pick.ref, { state: 'used', by: uid, usedAt: Date.now(), for: forWhats[i] });
        rooms[pick.id] = { at: Date.now(), for: forWhats[i] };
      });
      tx.set(allowance, { count: FieldValue.increment(many), expiresAt: new Date((hour + 2) * 3600000) }, { merge: true });
      tx.set(activeRef, { rooms });
      return picks.map((pick, i) => ({ url: found[i].get('url'), name: pick.id }));
    });
    if (result) return result;
  }
  throw new HttpsError('resource-exhausted', 'No call room is free right now. Try again in a few minutes.');
}

export async function finishCallRoom(db, uid, roomId) {
  if (!uid || !limited(roomId) || !roomId.startsWith('r-')) throw new HttpsError('invalid-argument', 'Choose a call room.');
  const ref = db.doc(`callRooms/${roomId}`);
  return db.runTransaction(async tx => {
    const room = await tx.get(ref);
    if (!room.exists || room.get('by') !== uid) throw new HttpsError('permission-denied', 'Only the caller who started this room can close it.');
    if (room.get('state') !== 'used') return { finished: true };
    const activeRef = db.doc(`callActiveReservations/${uid}`);
    const active = await tx.get(activeRef);
    const rooms = { ...(active.get('rooms') ?? {}) };
    delete rooms[roomId];
    tx.update(ref, { state: 'finished', finishedAt: Date.now() });
    tx.set(activeRef, { rooms });
    return { finished: true };
  });
}

export const startCallRoom = onCall({ region: 'us-central1', maxInstances: 10 }, req => {
  if (!req.auth) throw new HttpsError('unauthenticated', 'Sign in first.');
  if (req.auth.token?.proxyBy) throw new HttpsError('permission-denied', 'Calls are unavailable in this view.');
  // Browsers from before ask for one room (forWhat); the groups of a lesson are asked for together (forWhats).
  if (Array.isArray(req.data?.forWhats)) return reserveCallRooms(getFirestore(), req.auth.uid, req.data.forWhats).then(rooms => ({ rooms }));
  return reserveCallRoom(getFirestore(), req.auth.uid, req.data?.forWhat);
});
export const endCallRoom = onCall({ region: 'us-central1', maxInstances: 10 }, req => {
  if (!req.auth) throw new HttpsError('unauthenticated', 'Sign in first.');
  return finishCallRoom(getFirestore(), req.auth.uid, req.data?.room);
});
