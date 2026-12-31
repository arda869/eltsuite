// A class's call on our own tool: small classes a super admin chose (admin/calls.classes), up to MOST people.
// The class's Daily room stays ready beside it. `classes/{id}.video.own` is there while the class uses ours, so
// every page opens the right one, and it goes the moment the class moves to its Daily room.
//
// Each browser has two connections to Cloudflare (sfu.js), and asks this server for every step: who may be in,
// what it may send, whose sound and pictures it may be sent. It never learns the names of sessions or tracks,
// so nothing it knows opens another call.
//
//   ownRooms/{classId}       Firestore, server only: the call that is on, each group's, who was removed, and when the
//                            class last moved to Daily
//   ownCalls/{id}            the call, as in own-core.js, with in the Realtime Database also:
//     on/{uid}/{kind}        what each person sends now, as a short name that changes when they start again
//     sfu/{uid}/…            their sessions and tracks at Cloudflare (nobody can read it)
import { CALL_MS, caller, CallRefused, ENDED, finishOwnCall, live, newId, num, OWN, okId, PASS_SECONDS, read, refuse } from './own-core.js';
import { mayStartVideo } from './week-limit.js';
import { coversNow, teachesNow } from '../learning/cover-rules.js';

export const MOST = 15;
export const BACK_AFTER = 3 * 3600e3; // a class that moved to Daily in a lesson is back on ours for the next one
const KINDS = ['audio', 'video', 'screen', 'screenAudio'];
const HERE = 30000;
const OUT = 4 * 3600e3; // someone a teacher removed stays out of the class's rooms for this long: the rest of the lesson
const NOT_AGAIN = 'You can’t join this call again. Ask your teacher if you think this is a mistake.';
const STUN = [{ urls: ['stun:stun.cloudflare.com:3478'] }];
// “class-{classId}” is the class's main room, “class-{classId}/{group}” one of its groups.
const PLACE = /^class-([A-Za-z0-9_-]{1,140})(?:\/([A-Za-z0-9_-]{1,140}))?$/;
export const classOf = (call) => PLACE.exec(typeof call === 'string' ? call : '')?.[1] ?? null;
const groupOf = (call) => PLACE.exec(call)?.[2] ?? null;
export const roomOf = (classId) => `${OWN}class-${classId}`;
const teaches = (cls, uid) => teachesNow(cls, uid);
const chosen = (admin, classId) => !!admin?.classes?.includes?.(classId);
const fresh = (here, now) => Object.entries(here ?? {}).filter(([, x]) => now - num(x?.beat) < HERE);

async function sitting(db, classId, group = null) {
  const room = await read(db, `ownRooms/${classId}`), id = group ? room?.groups?.[group] : room?.call;
  const c = id ? await read(db, `ownCalls/${id}`) : null;
  return c?.state === 'on' ? { id, ...c } : null;
}

/** Whether the class is on our own tool now. `video.own` tells the pages; a super admin's choice, or a call that is on, decides. */
export async function classOnOwn(db, classId, cls) {
  return cls?.video?.own === roomOf(classId) && (chosen(await read(db, 'admin/calls'), classId) || !!(await sitting(db, classId)));
}

/** Into the class's call, or on to its Daily room. */
export async function joinClassCall({ db, rtdb, sfu, turn, uid, data, now = Date.now(), tries = 0 }) {
  const classId = classOf(data?.call), group = classId && groupOf(data.call), cls = classId && (await read(db, `classes/${classId}`));
  if (!cls) refuse('not-found', 'This class’s video room is closed.');
  if (!uid) refuse('unauthenticated', 'Sign in first.');
  const me = await caller(db, uid), host = teaches(cls, uid), co = cls.coTeachers?.[uid]?.role;
  if (!host && !(co === 'viewer') && !(me.user.role === 'learner' && (await read(db, `classes/${classId}/members/${uid}`)))) refuse('permission-denied', 'This video room is only for its class.');
  if (['archived', 'deleted'].includes(cls.status)) refuse('failed-precondition', `This class is ${cls.status}, so its video room is closed.`);
  if (cls.video?.paused) refuse('resource-exhausted', 'This class’s video room is paused until next month.');
  const room = await read(db, `ownRooms/${classId}`);
  if (cls.video?.own && now - num(room?.out?.[me.key]) < OUT) refuse('permission-denied', NOT_AGAIN);
  if (group) return joinGroup({ db, rtdb, sfu, turn, uid, cls, classId, group, room, me, host, now });
  await mayStartVideo({ db, classId, cls, learner: me.user.role === 'learner', now });
  if (cls.video?.own !== roomOf(classId)) return { moved: cls.video?.url ?? refuse('failed-precondition', 'This class’s video room is closed.') };
  if (!sfu || !(await classOnOwn(db, classId, cls))) return { moved: await classToDaily({ db, rtdb, classId, now }) };
  const org = cls.org ?? (await read(db, `accounts/${cls.teacherId}`))?.org ?? null;
  const id = await openSitting({ db, classId, uid, org, now });
  const here = fresh((await live(rtdb, id, 'here').get()).val(), now);
  // One more than our own call is made for: everyone goes on in the Daily room, by themselves.
  if (here.filter(([k]) => k !== uid).length >= MOST) return { moved: await classToDaily({ db, rtdb, classId, now }) };
  const pass = await letIn({ db, rtdb, turn, uid, cls, id, room, me, host, now });
  // The last person left at that very moment, and the call with them: a new one is opened.
  return pass ?? (tries < 3 ? joinClassCall({ db, rtdb, sfu, turn, uid, data, now, tries: tries + 1 }) : refuse('failed-precondition', ENDED));
}
// The first in opens the call; everyone after them comes into the same one.
async function openSitting({ db, classId, group = null, uid, org, now }) {
  const wanted = newId(), pointer = db.doc(`ownRooms/${classId}`);
  return db.runTransaction(async (tx) => {
    const room = (await tx.get(pointer)).data(), at = group ? room?.groups?.[group] : room?.call, was = at ? (await tx.get(db.doc(`ownCalls/${at}`))).data() : null;
    if (was?.state === 'on' && now - was.at < CALL_MS) return at;
    tx.set(db.doc(`ownCalls/${wanted}`), { kind: 'classes', state: 'on', at: now, classId, ...(group ? { group } : {}), by: uid, org: typeof org === 'string' ? org : null, relay: false, passes: 0, removed: [], counted: false });
    tx.set(pointer, group ? { groups: { ...(room?.groups ?? {}), [group]: wanted } } : { call: wanted, at: now }, { merge: true });
    return wanted;
  });
}
async function letIn({ db, rtdb, turn, uid, cls, id, room, me, host, now }) {
  const c = await read(db, `ownCalls/${id}`);
  const name = String(me.user.displayName || (me.user.role === 'teacher' ? 'Teacher' : 'Learner')).slice(0, 120), role = me.user.role;
  // A learner has a seat in one of the class's rooms at a time, so nobody goes on listening to a group they were moved from.
  if (!host) await Promise.all([room?.call, ...Object.values(room?.groups ?? {})].filter((x) => x && x !== id).map((x) => live(rtdb, x).update({ [`who/${uid}`]: null, [`here/${uid}`]: null, [`on/${uid}`]: null, [`sfu/${uid}`]: null })));
  await live(rtdb, id, `who/${uid}`).set({ key: me.key, name, role, host, at: now, until: Math.min(c.at + CALL_MS, coversNow(cls, uid, now) ? cls.coverTeachers[uid].until : Infinity) });
  if ((await read(db, `ownCalls/${id}`))?.state !== 'on') { await live(rtdb, id, `who/${uid}`).remove(); return null; }
  // Through the relay only where a network lets nothing else out: Cloudflare is between everyone already.
  const ice = turn ? await turn.servers(PASS_SECONDS).then((x) => x.ice, () => STUN) : STUN;
  return { call: id, uid, name, role, key: me.key, host, relay: false, ice, seconds: PASS_SECONDS, most: MOST };
}

/** Rooms for the groups of a class on our own tool: each group has a call of its own, so no group knows of another. */
export async function openGroups(db, { uid, classId, cls, groups, now = Date.now() }) {
  if (groups.some((g) => !okId(g))) refuse('invalid-argument', 'Choose a call to start.');
  const org = cls.org ?? (await read(db, `accounts/${cls.teacherId}`))?.org ?? null, pointer = db.doc(`ownRooms/${classId}`), ids = groups.map(() => newId());
  await db.runTransaction(async (tx) => {
    const was = (await tx.get(pointer)).data();
    groups.forEach((g, i) => tx.set(db.doc(`ownCalls/${ids[i]}`), { kind: 'classes', state: 'on', at: now, classId, group: g, by: uid, org: typeof org === 'string' ? org : null, relay: false, passes: 0, removed: [], counted: false }));
    tx.set(pointer, { ...was, groups: Object.fromEntries(groups.map((g, i) => [g, ids[i]])) }); // the groups of an earlier task go
  });
  return groups.map((g) => ({ url: `${roomOf(classId)}/${g}`, name: `class-${classId}/${g}` }));
}
// A learner goes only where their teacher put them; a teacher of the class to any group.
async function inGroup(db, classId, group, key) {
  if ((await read(db, `classes/${classId}/groupRooms/${key}`))?.group === group) return true;
  // The earlier call window keeps its open rooms with the live lesson.
  const now = await read(db, `classes/${classId}/live/state`), set = now?.videoRooms?.[group] && okId(now.groupSetId) ? await read(db, `classes/${classId}/groupSets/${now.groupSetId}`) : null;
  return !!set?.groups?.some((g) => g.id === group && g.members?.includes(key));
}
async function joinGroup({ db, rtdb, sfu, turn, uid, cls, classId, group, room, me, host, now }) {
  if (!host && !(await inGroup(db, classId, group, me.key))) refuse('permission-denied', 'This room is for another group.');
  // Opened by the teacher (openGroups). Closed meanwhile because nobody was in it, it is opened again.
  if (!room?.groups?.[group] || !sfu) refuse('failed-precondition', 'This group’s room is closed.');
  const org = cls.org ?? (await read(db, `accounts/${cls.teacherId}`))?.org ?? null, id = await openSitting({ db, classId, group, uid, org, now });
  return (await letIn({ db, rtdb, turn, uid, cls, id, room, me, host, now })) ?? refuse('failed-precondition', 'This group’s room is closed.');
}

// Someone the server let in, still in: read from the live record alone, as these steps must be quick.
async function seated(rtdb, uid, data, now) {
  if (!uid || !okId(data?.call)) refuse('invalid-argument', 'Choose a call.');
  const w = (await live(rtdb, data.call, `who/${uid}`).get()).val();
  if (!(num(w?.until) > now)) refuse('permission-denied', ENDED);
  return w;
}
const sdp = (v) => (typeof v === 'string' && v.length > 20 && v.length < 300000 ? v : refuse('invalid-argument', 'This step of the call is unreadable.'));
const okMid = (v) => typeof v === 'string' && /^[A-Za-z0-9_-]{1,16}$/.test(v);
const sid = (v) => (okId(v) && v.length <= 40 ? v : refuse('invalid-argument', 'Choose a call.'));
const again = () => refuse('failed-precondition', 'This connection is over. Make a new one.');
const run = async (what, f) => {
  try { return await f(); } catch (e) {
    if (e instanceof CallRefused) throw e;
    console.error(`A class call’s step failed: ${what}.`, e?.message);
    // The browser makes a new connection when a step on this one failed.
    return refuse(e?.refused ? 'unavailable' : 'failed-precondition', 'The connection didn’t work. We’re making a new one.');
  }
};
const off = (rtdb, call, uid, kinds) => live(rtdb, call, `on/${uid}`).update(Object.fromEntries(kinds.map((k) => [k, null])));

/** This person's sound and pictures, on to Cloudflare. `fresh`: on a new connection, so what they sent before is gone. */
export async function sendTracks({ rtdb, sfu, uid, data, now = Date.now() }) {
  await seated(rtdb, uid, data, now);
  const list = (Array.isArray(data.tracks) ? data.tracks : []).filter((t) => okMid(t?.mid) && KINDS.includes(t.kind));
  if (!list.length || list.length > KINDS.length || new Set(list.map((t) => t.kind)).size !== list.length) refuse('invalid-argument', 'There is nothing to send.');
  const offer = sdp(data.offer), seat = sid(data.sid), at = live(rtdb, data.call, `sfu/${uid}/send`), was = data.fresh ? null : (await at.get()).val();
  if (!data.fresh && was?.sid !== seat) again();
  return run('sending', async () => {
    const s = was?.s ?? (await sfu.open()), named = list.map((t) => ({ ...t, name: `${t.kind}-${newId()}` }));
    const { answer, names } = await sfu.publish(s, offer, named.map((t) => ({ mid: t.mid, trackName: t.name })));
    const good = named.filter((t) => names.includes(t.name));
    await at.set({ s, sid: seat, tracks: { ...(was?.tracks ?? {}), ...Object.fromEntries(good.map((t) => [t.kind, { name: t.name, mid: t.mid }])) } });
    // Removed, or gone to another room, while this step was on its way.
    if (!(await live(rtdb, data.call, `who/${uid}`).get()).exists()) { await at.remove(); await sfu.close(s, named.map((t) => t.mid)).catch(() => {}); refuse('permission-denied', ENDED); }
    const on = Object.fromEntries(good.map((t) => [t.kind, newId().slice(0, 10)]));
    await (was ? live(rtdb, data.call, `on/${uid}`).update(on) : live(rtdb, data.call, `on/${uid}`).set(on));
    return { answer, on };
  });
}
/** They stopped sending these. */
export async function stopTracks({ rtdb, sfu, uid, data, now = Date.now() }) {
  await seated(rtdb, uid, data, now);
  await stopFor(rtdb, sfu, data.call, uid, (Array.isArray(data.kinds) ? data.kinds : []).filter((k) => KINDS.includes(k)));
  return { done: true };
}
async function stopFor(rtdb, sfu, call, uid, kinds) {
  if (!kinds.length) return;
  const at = live(rtdb, call, `sfu/${uid}/send`), was = (await at.get()).val(), mids = kinds.map((k) => was?.tracks?.[k]?.mid).filter(Boolean);
  await off(rtdb, call, uid, kinds);
  if (!mids.length) return;
  await live(rtdb, call, `sfu/${uid}/send/tracks`).update(Object.fromEntries(kinds.map((k) => [k, null])));
  await sfu.close(was.s, mids).catch((e) => console.error('A track could not be closed.', e?.message));
}

/** Others' sound and pictures, for this person. Only from people in the same call. */
export async function takeTracks({ rtdb, sfu, uid, data, now = Date.now() }) {
  await seated(rtdb, uid, data, now);
  const want = (Array.isArray(data.want) ? data.want : []).filter((w) => okId(w?.uid) && w.uid !== uid && KINDS.includes(w.kind)).slice(0, 60);
  const seat = sid(data.sid), at = live(rtdb, data.call, `sfu/${uid}/take`), was = data.fresh ? null : (await at.get()).val();
  if (!data.fresh && was?.sid !== seat) again();
  const people = [...new Set(want.map((w) => w.uid))];
  const theirs = Object.fromEntries(await Promise.all(people.map(async (k) => [k, {
    in: num((await live(rtdb, data.call, `who/${k}/until`).get()).val()) > now,
    send: (await live(rtdb, data.call, `sfu/${k}/send`).get()).val(), on: (await live(rtdb, data.call, `on/${k}`).get()).val(),
  }])));
  const list = want.flatMap((w) => {
    const x = theirs[w.uid], t = x.in && x.on?.[w.kind] ? x.send?.tracks?.[w.kind] : null;
    return t ? [{ uid: w.uid, kind: w.kind, v: x.on[w.kind], sessionId: x.send.s, trackName: t.name, ...(w.kind === 'video' ? { layer: w.layer } : {}) }] : [];
  });
  if (!list.length) return { got: [] };
  return run('receiving', async () => {
    const s = was?.s ?? (await sfu.open()), r = await sfu.take(s, list);
    const got = r.tracks.flatMap((t) => { const w = list.find((x) => x.sessionId === t.sessionId && x.trackName === t.trackName); return w ? [{ uid: w.uid, kind: w.kind, v: w.v, mid: t.mid }] : []; });
    await at.set({ s, sid: seat, mids: { ...(was?.mids ?? {}), ...Object.fromEntries(got.map((g) => ['m' + g.mid, true])) } });
    if (!(await live(rtdb, data.call, `who/${uid}`).get()).exists()) { await at.remove(); await sfu.close(s, got.map((g) => g.mid)).catch(() => {}); refuse('permission-denied', ENDED); }
    return { offer: r.offer, got };
  });
}
async function mine(rtdb, uid, data, now) {
  await seated(rtdb, uid, data, now);
  const was = (await live(rtdb, data.call, `sfu/${uid}/take`).get()).val();
  if (!was || was.sid !== sid(data.sid)) again();
  return was;
}
export async function answerTracks({ rtdb, sfu, uid, data, now = Date.now() }) {
  const was = await mine(rtdb, uid, data, now), a = sdp(data.answer);
  return run('answering', async () => ({ done: await sfu.answer(was.s, a) }));
}
/** How large each picture is wanted, and which are not wanted any more. */
export async function sizeTracks({ rtdb, sfu, uid, data, now = Date.now() }) {
  const was = await mine(rtdb, uid, data, now), ours = (m) => okMid(m) && was.mids?.['m' + m];
  const list = (Array.isArray(data.sizes) ? data.sizes : []).filter((x) => ours(x?.mid)).slice(0, 60), gone = (Array.isArray(data.gone) ? data.gone : []).filter(ours).slice(0, 60);
  return run('sizes', async () => {
    if (list.length) await sfu.layer(was.s, list.map((x) => ({ mid: x.mid, layer: x.layer })));
    if (gone.length) { await sfu.close(was.s, gone); await live(rtdb, data.call, `sfu/${uid}/take/mids`).update(Object.fromEntries(gone.map((m) => ['m' + m, null]))); }
    return { done: true };
  });
}

async function hostOf(rtdb, uid, data, now) {
  if (!(await seated(rtdb, uid, data, now)).host) refuse('permission-denied', 'Only the class’s teachers can do that.');
}
/** A teacher turns off microphones or cameras: they stop at Cloudflare at once, whatever the other pages do. */
export async function classOff({ rtdb, sfu, uid, data, now = Date.now() }) {
  await hostOf(rtdb, uid, data, now);
  const who = [data.who].flat().filter((k) => okId(k) && k !== uid).slice(0, 60);
  if (!who.length || !['audio', 'video'].includes(data.what)) refuse('invalid-argument', 'Choose a person.');
  const people = (await live(rtdb, data.call, 'who').get()).val() ?? {};
  await Promise.all(who.filter((k) => people[k] && !people[k].host).map(async (k) => {
    await live(rtdb, data.call, `off/${k}/${data.what}`).set(now);
    await stopFor(rtdb, sfu, data.call, k, [data.what]);
  }));
  return { done: true };
}
export async function classRemove({ db, rtdb, sfu, uid, data, now = Date.now() }) {
  await hostOf(rtdb, uid, data, now);
  const other = okId(data.who) && (await live(rtdb, data.call, `who/${data.who}`).get()).val();
  if (!other || other.host) refuse('invalid-argument', 'That person isn’t in this call.');
  const c = await read(db, `ownCalls/${data.call}`);
  await db.doc(`ownRooms/${c.classId}`).set({ out: { [other.key]: now } }, { merge: true });
  await cutOff(rtdb, sfu, data.call, data.who);
  return { done: true };
}
async function cutOff(rtdb, sfu, call, k) {
  const x = (await live(rtdb, call, `sfu/${k}`).get()).val();
  await live(rtdb, call).update({ [`who/${k}`]: null, [`here/${k}`]: null, [`sig/${k}`]: null, [`on/${k}`]: null, [`sfu/${k}`]: null, [`gone/${k}`]: true });
  const shut = (s, mids) => (s && sfu && mids.length ? sfu.close(s, mids).catch((e) => console.error('Someone removed could not be cut off.', e?.message)) : null);
  await Promise.all([shut(x?.send?.s, Object.values(x?.send?.tracks ?? {}).map((t) => t.mid)), shut(x?.take?.s, Object.keys(x?.take?.mids ?? {}).map((m) => m.slice(1)))]);
}
/** A teacher stopped teaching the class (functions/orgs/leave-core.js): out of its room and its groups' rooms, if they are in one. */
export async function putOut({ db, rtdb, sfu, classId, uid }) {
  const room = await read(db, `ownRooms/${classId}`);
  for (const id of [room?.call, ...Object.values(room?.groups ?? {})]) if (okId(id) && (await live(rtdb, id, `who/${uid}`).get()).exists()) await cutOff(rtdb, sfu, id, uid);
}

/** The class goes on in its Daily room: everyone in the call, and everyone who comes after, for this lesson. */
export async function classToDaily({ db, rtdb, classId, now = Date.now() }) {
  const cls = await read(db, `classes/${classId}`), url = cls?.video?.url;
  if (!url) refuse('failed-precondition', 'The class has no Daily room yet. Try again in a few minutes.');
  const s = await sitting(db, classId);
  await db.doc(`ownRooms/${classId}`).set({ call: null, movedAt: now }, { merge: true });
  if (cls.video.own) await db.doc(`classes/${classId}`).update({ 'video.own': null });
  if (s) { await db.doc(`ownCalls/${s.id}`).update({ state: 'moved', movedTo: url }); await live(rtdb, s.id, 'moved').set(url); }
  return url;
}
/** The teacher's button. Any teacher of the class, also when their own connection to the call doesn't work. */
export async function spareRoom({ db, rtdb, uid, data, now = Date.now() }) {
  const classId = classOf(data?.call);
  if (!classId || !teaches(await read(db, `classes/${classId}`), uid)) refuse('permission-denied', 'Only the class’s teachers can do that.');
  await caller(db, uid);
  return { url: await classToDaily({ db, rtdb, classId, now }) };
}
export async function leaveClassCall({ db, rtdb, sfu, uid, data, now = Date.now() }) {
  const classId = classOf(data?.call), group = classId && groupOf(data.call), s = classId && (await sitting(db, classId, group));
  if (!s || !(await live(rtdb, s.id, `who/${uid}`).get()).exists()) return { over: !s };
  const here = fresh((await live(rtdb, s.id, 'here').get()).val(), now), sent = (await live(rtdb, s.id, `sfu/${uid}/send/sid`).get()).val();
  if (sfu && sent && (!data.sid || sent === data.sid)) await stopFor(rtdb, sfu, s.id, uid, KINDS);
  // Someone let in a moment ago may not be marked as here yet.
  if (Object.entries((await live(rtdb, s.id, 'who').get()).val() ?? {}).some(([k, w]) => k !== uid && now - num(w.at) < 20000)) return { over: false };
  if (here.some(([k, x]) => k !== uid || (data.sid && x.sid !== data.sid))) return { over: false };
  await finishOwnCall({ db, rtdb, id: s.id, now });
  if (!group) await db.doc(`ownRooms/${classId}`).set({ call: null, overAt: now }, { merge: true });
  return { over: true };
}

/** Which tool the class's room uses from now on. Never while someone is in it: a call that is on keeps its tool. */
export async function settleClass({ db, rtdb, classId, connected, asked, now = Date.now() }) {
  const [admin, cls, room] = await Promise.all([read(db, 'admin/calls'), read(db, `classes/${classId}`), read(db, `ownRooms/${classId}`)]);
  if (!cls?.video?.url) return 'none';
  const calls = [room?.call, ...Object.values(room?.groups ?? {})].filter(Boolean);
  const here = (await Promise.all(calls.map(async (id) => fresh((await live(rtdb, id, 'here').get()).val(), now)))).flat();
  const inDaily = (await db.collection(`classes/${classId}/presence`).where('video', '==', true).get()).docs.some((d) => now - (d.data().at?.toMillis?.() ?? 0) < 90000);
  const own = connected && chosen(admin, classId) && (asked || now - num(room?.movedAt) > BACK_AFTER), is = cls.video.own === roomOf(classId);
  if (own === is) return own ? 'own' : 'daily';
  if (here.length || inDaily) return 'later';
  await db.doc(`classes/${classId}`).update({ 'video.own': own ? roomOf(classId) : null });
  return own ? 'own' : 'daily';
}
/** A super admin chooses a class for our own tool, or takes it back to Daily. */
export async function chooseClass({ db, rtdb, sfu, data, now = Date.now() }) {
  const code = String(data?.code ?? '').trim().toUpperCase(), classId = data?.class ?? (okId(code) ? (await read(db, `classCodes/${code}`))?.classId : null), cls = okId(classId) ? await read(db, `classes/${classId}`) : null;
  if (!cls || cls.status === 'session') refuse('not-found', 'We couldn’t find that class. Check the code and try again.');
  if (data.on) {
    if (!sfu) refuse('failed-precondition', 'The keys for class calls aren’t in this release yet.');
    if (!cls.video?.url) refuse('failed-precondition', 'This class’s video room isn’t ready yet. Try again in a few minutes.');
    if (num(cls.learnerCount) > MOST - 1) refuse('failed-precondition', `This class has ${cls.learnerCount} learners. Our own tool is for up to ${MOST - 1} learners and a teacher for now.`);
  }
  const ref = db.doc('admin/calls');
  await db.runTransaction(async (tx) => { const was = (await tx.get(ref)).data()?.classes ?? []; tx.set(ref, { classes: [...was.filter((x) => x !== classId), ...(data.on ? [classId] : [])].slice(-200) }, { merge: true }); });
  return { now: await settleClass({ db, rtdb, classId, connected: !!sfu, asked: true, now }), ...(await chosenClasses({ db })) };
}
/** The classes chosen, with what they use now, for Super Admin. */
export async function chosenClasses({ db }) {
  const ids = (await read(db, 'admin/calls'))?.classes ?? [];
  return { classes: (await Promise.all(ids.map(async (id) => { const c = await read(db, `classes/${id}`); return c && { id, name: c.name ?? 'Class', teacher: c.teacherName ?? '', learners: num(c.learnerCount), own: !!c.video?.own }; }))).filter(Boolean) };
}
/** With the scheduled job: classes chosen go to ours when their room is empty, and others go back to Daily. */
export async function tidyClasses({ db, rtdb, connected, now = Date.now() }) {
  const ids = new Set((await read(db, 'admin/calls'))?.classes ?? []);
  for (const d of (await db.collection('ownRooms').get()).docs) ids.add(d.id);
  let changed = 0;
  for (const classId of ids) { const was = (await read(db, `classes/${classId}`))?.video?.own; await settleClass({ db, rtdb, classId, connected, now }); if (((await read(db, `classes/${classId}`))?.video?.own ?? null) !== (was ?? null)) changed++; }
  return changed;
}
