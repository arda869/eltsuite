// Calls on our own tool, in place of Daily's. First: a call between two people in a chat. The sound and
// pictures go from one browser to the other, or through Cloudflare's relay; this file is what the server
// decides: which tool a call uses when it starts, who may be in it and as what, a pass for each person,
// turning someone off, removing them, and what the call used.
//
//   admin/calls              which tool each kind of call uses, set by a super admin. Nothing there: Daily
//   ownCalls/{id}            Firestore, server only: the call, its two people and its passes
//   ownRooms/{classId}       which of them is a class's call now (classCall.js)
//   ownCalls/{id}            Realtime Database, while it is on:
//     who/{uid}              who the server let in, and as what (server only)
//     off/{uid}, gone/{uid}  a microphone or camera turned off, a person removed (server only)
//     moved                  the Daily room the call went on in (server only)
//     here/{uid}             who is in it now; sig/{uid} what the other browser tells this one; use/{uid} how long
//   ownCallUse/{yyyy-mm}     what a month used, for organisations' limits and the owner's costs

import { keepGroupCounts } from './use-core.js';
import { young } from '../messaging/class-rules.js';

/** A no with a reason for the person. Not HttpsError: the scheduled job uses this file without firebase-functions. */
export class CallRefused extends Error {
  constructor(code, message, details) {
    super(message);
    this.code = code;
    if (details) this.details = details;
  }
}

export const OWN = 'own:';
export const CALL_MS = 8 * 3600e3;
export const PASS_SECONDS = 4 * 3600;
export const FREE_GB = 1000; // Cloudflare's, each month, for the relay and the rest of Realtime together
const PASSES = 200; // for one call: joining again after a bad connection takes one
const MOST_BYTES_A_SECOND = 750_000;
const KEEP_MS = 30 * 864e5;
export const refuse = (code, message, details) => { throw new CallRefused(code, message, details); };
export const ENDED = 'This call has ended.';
export const okId = (v) => typeof v === 'string' && /^[A-Za-z0-9_-]{1,140}$/.test(v);
export const read = async (db, path) => (await db.doc(path).get()).data();
export const newId = () => 'o-' + [...crypto.getRandomValues(new Uint8Array(20))].map((b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');
export const monthOf = (at) => new Date(at).toISOString().slice(0, 7);

/** Which tool a kind of call uses: ours only where a super admin chose it and the relay has its key. */
export const toolFor = (admin, kind, connected) => (connected && admin?.[kind] === 'own' ? 'own' : 'daily');

/** A chat's call on our own tool, or null when it goes to Daily. The caller has been checked already. */
export async function reserveOwnCall(db, { uid, key, learner, chatId, chat, connected, now = Date.now() }) {
  if (!connected || chat?.kind !== 'dm' || chat.members?.length !== 2) return null;
  const [admin, account] = await Promise.all([read(db, 'admin/calls'), read(db, `accounts/${uid}`)]);
  if (toolFor(admin, 'oneToOne', connected) !== 'own') return null;
  // Who is a teacher is read from their accounts: anyone else counts as a learner, so the call is relayed.
  const people = Object.fromEntries(await Promise.all(chat.members.map(async (k) => [k, { role: (await read(db, `users/${k}`))?.role === 'teacher' ? 'teacher' : 'learner', name: String(chat.names?.[k] ?? '').slice(0, 120) }])));
  const teachers = chat.members.filter((k) => people[k].role === 'teacher');
  const id = newId(), hour = Math.floor(now / 3600e3);
  const allowance = db.doc(`callReservationLimits/${uid}_${hour}`), activeRef = db.doc(`callActiveReservations/${uid}`);
  await db.runTransaction(async (tx) => {
    const [rate, active] = [await tx.get(allowance), await tx.get(activeRef)];
    if ((rate.get('count') ?? 0) + 1 > 30) refuse('resource-exhausted', 'Too many calls have been started from this account. Try again later.');
    const rooms = Object.fromEntries(Object.entries(active.get('rooms') ?? {}).filter(([, entry]) => now - (entry?.at ?? 0) < CALL_MS));
    if (Object.keys(rooms).length + 1 > (learner ? 2 : 12)) refuse('resource-exhausted', 'Finish an existing call before starting another.');
    rooms[id] = { at: now, for: `chat:${chatId}` };
    tx.set(allowance, { count: (rate.get('count') ?? 0) + 1, expiresAt: new Date((hour + 2) * 3600e3) }, { merge: true });
    tx.set(activeRef, { rooms });
    tx.set(db.doc(`ownCalls/${id}`), {
      kind: 'oneToOne', state: 'on', at: now, chatId, by: uid, learner: !!learner, org: typeof account?.org === 'string' ? account.org : null,
      members: chat.members, people, relay: teachers.length < 2,
      // As in a room from Daily: the teacher who started it can turn the other off; with a learner, the teacher.
      host: teachers.length === 1 ? teachers[0] : teachers.includes(key) ? key : null,
      passes: 0, users: {}, removed: [], counted: false,
    });
  });
  return { url: OWN + id, name: id };
}

export async function caller(db, uid) {
  const [user, account] = await Promise.all([read(db, `users/${uid}`), read(db, `accounts/${uid}`)]);
  if (!['teacher', 'learner'].includes(user?.role)) refuse('permission-denied', 'This account can’t use calls.');
  if (account?.suspended === true) refuse('permission-denied', 'This account is paused, so it can’t use calls.');
  return { user, account, key: user.role === 'learner' ? user.learnerId : uid };
}
async function theCall(db, id) {
  if (!okId(id)) refuse('invalid-argument', 'Choose a call.');
  const c = await read(db, `ownCalls/${id}`);
  if (!c) refuse('not-found', ENDED);
  return c;
}
export const live = (rtdb, id, path = '') => rtdb.ref(`ownCalls/${id}${path && '/' + path}`);

/** Into the call. A pass for one of its two people; for anyone else with its link, the call goes on in a Daily room. */
export async function joinOwnCall({ db, rtdb, turn, daily, uid, data, now = Date.now() }) {
  const id = data?.call, c = await theCall(db, id);
  if (c.kind !== 'oneToOne') refuse('invalid-argument', 'Choose a call.');
  if (c.state === 'moved') return { moved: c.movedTo };
  if (c.state !== 'on' || now - c.at > CALL_MS) refuse('failed-precondition', ENDED);
  const me = uid ? await caller(db, uid).catch(() => null) : null;
  // A learner in a class of under 13s joins only a call a teacher is one of: also by its link, and where their class changed since it started.
  if (me?.user.role === 'learner' && !Object.values(c.people ?? {}).some((p) => p.role === 'teacher') && okId(me.user.classId) && young(await read(db, `classes/${me.user.classId}`)))
    refuse('permission-denied', 'Only calls with your teacher are open to you.');
  if (!me || !c.members.includes(me.key)) {
    const link = okId(data?.code) ? await read(db, `callLinks/${data.code}`) : null;
    if (link?.url === OWN + id) return { moved: await toDaily({ db, rtdb, daily, id, code: data.code, now }) };
    if (uid) await caller(db, uid);
    refuse('permission-denied', 'This call is only for the two people in it.');
  }
  if (c.removed?.includes(me.key)) refuse('permission-denied', 'You can’t join this call again. Ask your teacher if you think this is a mistake.');
  let got;
  try {
    if (!turn) throw Error('The relay has no key.');
    got = await turn.servers(PASS_SECONDS);
  } catch (e) {
    // Without the relay nobody could be sure to hear the other: the call goes on in a Daily room.
    console.error('A pass for a call could not be made, so it goes to Daily.', e?.message);
    return { moved: await toDaily({ db, rtdb, daily, id, now }) };
  }
  const ref = db.doc(`ownCalls/${id}`);
  await db.runTransaction(async (tx) => {
    const was = (await tx.get(ref)).data();
    if (was?.state !== 'on') refuse('failed-precondition', ENDED);
    if (was.passes >= PASSES) refuse('resource-exhausted', 'This call has been joined too many times. Start a new one.');
    if (was.removed?.includes(me.key)) refuse('permission-denied', 'You can’t join this call again. Ask your teacher if you think this is a mistake.');
    tx.update(ref, { passes: was.passes + 1, users: { ...was.users, [uid]: { key: me.key, names: [...(was.users?.[uid]?.names ?? []).slice(-9), got.user] } } });
  });
  const role = c.people[me.key].role, host = c.host === me.key;
  const name = c.people[me.key].name || me.user.displayName || (role === 'teacher' ? 'Teacher' : 'Learner');
  await live(rtdb, id, `who/${uid}`).set({ key: me.key, name, role, host, until: c.at + CALL_MS });
  return { uid, name, role, key: me.key, host, relay: c.relay, ice: got.ice, seconds: PASS_SECONDS };
}

/** The same call in a Daily room, for everyone in it: a third person came, or the relay doesn't work. */
export async function toDaily({ db, rtdb, daily, id, code, now = Date.now(), wait = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  const ref = db.doc(`ownCalls/${id}`);
  for (let i = 0; i < 8; i++) {
    const c = await db.runTransaction(async (tx) => {
      const x = (await tx.get(ref)).data();
      if (x?.state === 'on' && !(now - (x.moving ?? 0) < 20000)) { tx.update(ref, { moving: now }); return { ...x, mine: true }; }
      return x;
    });
    if (c?.state === 'moved') return c.movedTo;
    if (c?.state !== 'on') refuse('failed-precondition', ENDED);
    if (!c.mine) { await wait(1000); continue; } // someone else is moving it at this moment
    let room;
    try { room = await daily(c.by, `chat:${c.chatId}`, c.learner === true); } catch (e) { await ref.update({ moving: 0 }); throw e; }
    await ref.update({ state: 'moved', movedTo: room.url, moving: 0 });
    const chat = db.doc(`chats/${c.chatId}`), was = (await chat.get()).data()?.call, link = okId(code) ? code : was?.code;
    if (was?.room === id) await chat.update({ call: { ...was, url: room.url, room: room.name } });
    if (okId(link) && (await read(db, `callLinks/${link}`))?.url === OWN + id) await db.doc(`callLinks/${link}`).update({ url: room.url });
    await live(rtdb, id, 'moved').set(room.url);
    return room.url;
  }
  return refuse('unavailable', 'We couldn’t open the call just now. Try again in a moment.');
}

async function hostAnd(db, uid, data) {
  const c = await theCall(db, data?.call), me = await caller(db, uid);
  if (c.state !== 'on' || !c.members.includes(me.key) || c.host !== me.key) refuse('permission-denied', 'Only the teacher in this call can do that.');
  const other = c.users?.[data?.who];
  if (!okId(data?.who) || !other || data.who === uid) refuse('invalid-argument', 'That person isn’t in this call.');
  return { c, other };
}
/** The teacher turns off the other person's microphone or camera. Until that person turns it on again, nobody is played it. */
export async function turnOff({ db, rtdb, uid, data, now = Date.now() }) {
  await hostAnd(db, uid, data);
  if (!['audio', 'video'].includes(data.what)) refuse('invalid-argument', 'Choose the microphone or the camera.');
  await live(rtdb, data.call, `off/${data.who}/${data.what}`).set(now);
  return { done: true };
}
/** The teacher removes the other person: their place and their passes go, and they can't come back into this call. */
export async function removeOne({ db, rtdb, turn, uid, data }) {
  const { other } = await hostAnd(db, uid, data);
  const ref = db.doc(`ownCalls/${data.call}`);
  await db.runTransaction(async (tx) => {
    const was = (await tx.get(ref)).data();
    tx.update(ref, { removed: [...new Set([...(was.removed ?? []), other.key])] });
  });
  await live(rtdb, data.call).update({ [`who/${data.who}`]: null, [`here/${data.who}`]: null, [`sig/${data.who}`]: null, [`gone/${data.who}`]: true });
  if (turn) await Promise.all(other.names.map((n) => turn.takeBack(n)));
  return { done: true };
}

export const num = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
/** What a call used, from what each browser noted: how long it lasted, everyone's minutes, and what the relay sent them. */
export function usedBy(use, start, now) {
  let from = Infinity, to = 0, ms = 0, bytes = 0;
  for (const seats of Object.values(use ?? {})) for (const x of Object.values(seats ?? {})) {
    const a = Math.max(num(x?.from), start), b = Math.min(num(x?.to), now, start + CALL_MS);
    if (!(b > a)) continue;
    from = Math.min(from, a); to = Math.max(to, b); ms += b - a;
    bytes += Math.min(num(x.got), ((b - a) / 1000 + 10) * MOST_BYTES_A_SECOND);
  }
  return { from: to ? from : 0, length: to ? (to - from) / 60000 : 0, minutes: ms / 60000, bytes: Math.round(bytes) };
}
const round = (n) => Math.round(n * 100) / 100;
async function addUse(db, at, org, kind, { length = 0, minutes = 0, bytes = 0, calls = 0 }) {
  const ref = db.doc(`ownCallUse/${monthOf(at)}`);
  await db.runTransaction(async (tx) => {
    const was = (await tx.get(ref)).data() ?? {};
    const add = (x = {}) => ({ ...x, length: round((x.length ?? 0) + length), minutes: round((x.minutes ?? 0) + minutes), bytes: (x.bytes ?? 0) + bytes, calls: (x.calls ?? 0) + calls });
    tx.set(ref, { ...add(was), kinds: { ...was.kinds, [kind]: add(was.kinds?.[kind]) }, orgs: org ? { ...was.orgs, [org]: add(was.orgs?.[org]) } : was.orgs ?? {}, updatedAt: at });
  });
}

/** Closes a call and counts it, once. Its people's names go; what is left says when it was and between which accounts. */
// (A class's call has no list of people: classCall.js.)
export async function finishOwnCall({ db, rtdb, id, now = Date.now() }) {
  const ref = db.doc(`ownCalls/${id}`);
  const use = (await live(rtdb, id, 'use').get()).val();
  const c = await db.runTransaction(async (tx) => {
    const was = (await tx.get(ref)).data();
    if (!was || was.counted) return null;
    const activeRef = db.doc(`callActiveReservations/${was.by}`), active = await tx.get(activeRef);
    const rooms = { ...(active.get('rooms') ?? {}) };
    if (rooms[id]) { delete rooms[id]; tx.set(activeRef, { rooms }); }
    tx.update(ref, { counted: true, state: was.state === 'moved' ? 'moved' : 'over', endedAt: now, users: {}, people: Object.fromEntries(Object.entries(was.people ?? {}).map(([k, p]) => [k, { role: p.role }])) });
    return was;
  });
  if (!c) return false;
  const used = usedBy(use, c.at, now);
  await addUse(db, now, c.org, c.kind, { ...used, calls: used.minutes ? 1 : 0 });
  // A group's room has no record of who was in it, only this count, for Super Admin's Use of video (use-core.js).
  if (c.group && used.minutes) await keepGroupCounts(db, [{ room: c.group, by: c.by, at: Math.round(used.from), to: Math.round(used.from + used.length * 60000), minutes: round(used.minutes) }]).catch((e) => console.error('A group’s room could not be counted.', e?.message));
  await live(rtdb, id).remove();
  if (c.state === 'on' && c.chatId) {
    const chat = db.doc(`chats/${c.chatId}`), call = (await chat.get()).data()?.call;
    if (call?.room === id && !call.ended) await chat.update({ 'call.ended': now });
  }
  return true;
}
/** Someone left. When nobody else is there, the call is over. */
export async function leaveOwnCall({ db, rtdb, uid, data, now = Date.now() }) {
  const c = await theCall(db, data?.call), me = await caller(db, uid);
  if (!c.members.includes(me.key)) refuse('permission-denied', 'This call is only for the two people in it.');
  if (c.state !== 'on') return { over: c.state === 'over' };
  const here = (await live(rtdb, data.call, 'here').get()).val() ?? {};
  if (Object.entries(here).some(([k, x]) => (k !== uid || (data.sid && x?.sid !== data.sid)) && now - num(x?.beat) < 90000)) return { over: false };
  await finishOwnCall({ db, rtdb, id: data.call, now });
  return { over: true };
}
/** Every fifteen minutes (scripts/own-calls.mjs): calls whose people all vanished are closed and counted, old records go. */
export async function tidyOwnCalls({ db, rtdb, now = Date.now() }) {
  let closed = 0, deleted = 0;
  for (const d of (await db.collection('ownCalls').where('counted', '==', false).get()).docs) {
    const c = d.data(), here = (await live(rtdb, d.id, 'here').get()).val() ?? {};
    const quiet = now - c.at > 180000 && !Object.values(here).some((x) => now - num(x?.beat) < 180000);
    if ((quiet || now - c.at > CALL_MS) && (await finishOwnCall({ db, rtdb, id: d.id, now }))) closed++;
  }
  for (const [name, field] of [['ownCalls', 'at'], ['relayPasses', 'at']])
    for (const d of (await db.collection(name).where(field, '<', now - KEEP_MS).get()).docs) { await d.ref.delete(); deleted++; }
  return { closed, deleted };
}

/** Record together: the relay for its people, where a super admin turned it on. `ice: null` means as before, without it. */
export async function relayForStudio({ db, turn, uid, data, now = Date.now() }) {
  const none = { ice: null };
  if (!okId(data?.studio)) refuse('invalid-argument', 'Choose a recording session.');
  const [me, s, admin] = [await caller(db, uid), await read(db, `studios/${data.studio}`), await read(db, 'admin/calls')];
  if (me.user.role !== 'teacher' || !s?.members?.includes(uid) || s.ended === true) refuse('permission-denied', 'This recording session is unavailable.');
  if (toolFor(admin, 'together', !!turn) !== 'own') return none;
  const hour = Math.floor(now / 3600e3), limit = db.doc(`callReservationLimits/${uid}_${hour}`);
  const may = await db.runTransaction(async (tx) => {
    const n = (await tx.get(limit)).get('relay') ?? 0;
    if (n >= 60) return false;
    tx.set(limit, { relay: n + 1, expiresAt: new Date((hour + 2) * 3600e3) }, { merge: true });
    return true;
  });
  if (!may) return none;
  try {
    const { ice } = await turn.servers(PASS_SECONDS), pass = newId();
    await db.doc(`relayPasses/${pass}`).set({ uid, at: now, bytes: 0, org: typeof me.account?.org === 'string' ? me.account.org : null });
    return { ice, pass };
  } catch (e) {
    console.error('Record together goes on without the relay.', e?.message);
    return none;
  }
}
/** What came through the relay on that pass so far. */
export async function relayUsed({ db, uid, data, now = Date.now() }) {
  if (!okId(data?.pass)) refuse('invalid-argument', 'Choose a pass.');
  const ref = db.doc(`relayPasses/${data.pass}`);
  const more = await db.runTransaction(async (tx) => {
    const p = (await tx.get(ref)).data();
    if (p?.uid !== uid) refuse('permission-denied', 'This isn’t your pass.');
    const bytes = Math.round(Math.min(num(data.bytes), ((now - p.at) / 1000 + 10) * MOST_BYTES_A_SECOND * 4));
    if (bytes <= p.bytes) return null;
    tx.update(ref, { bytes });
    return { bytes: bytes - p.bytes, org: p.org };
  });
  if (more) await addUse(db, now, more.org, 'together', { bytes: more.bytes });
  return { counted: !!more };
}

/** For a super admin: which keys the server has, and with `check`, a pass for two minutes to try the relay with. */
export async function callTools({ turn, sfu, keys, proven, data }) {
  const missing = [!keys.id && 'CLOUDFLARE_TURN_KEY_ID', !keys.token && 'CLOUDFLARE_TURN_KEY_TOKEN'].filter(Boolean);
  const classMissing = [!keys.appId && 'CLOUDFLARE_SFU_APP_ID', !keys.appToken && 'CLOUDFLARE_SFU_APP_TOKEN'].filter(Boolean);
  const base = { ready: !!turn, missing, classReady: !!proven && !!sfu, classMissing, classTesting: !proven };
  if (data?.do !== 'check') return base;
  let out = base;
  if (turn) try { out = { ...out, ice: (await turn.servers(120)).ice }; } catch (e) { out = { ...out, refused: [401, 403, 404].includes(e?.status), problem: true }; }
  if (sfu) out = { ...out, ...(await trySfu(sfu, data)) };
  return out;
}
/** A class call with nobody in it: this browser sends a sound to Cloudflare and is sent it back. Step by step, as `data.step` says. */
async function trySfu(sfu, { step, send, take, offer, mid, answer }) {
  try {
    if (step === 'send') { const s = await sfu.open(), name = newId(), p = await sfu.publish(s, String(offer), [{ mid: String(mid), trackName: name }]); return { class: { send: s, name, answer: p.answer } }; }
    if (step === 'take') { const s = await sfu.open(), t = await sfu.take(s, [{ sessionId: String(send), trackName: String(take) }]); return { class: { take: s, offer: t.offer } }; }
    if (step === 'answer') return { class: { done: await sfu.answer(String(take), String(answer)) } };
    return {};
  } catch (e) {
    console.error('The check of class calls failed.', e?.message);
    return { classProblem: e?.refused ? 'refused' : 'down' };
  }
}
