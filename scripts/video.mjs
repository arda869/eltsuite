// Video rooms for classes, on Daily (daily.co). Every active class gets its own room; its teachers
// get a host key, kept where only they can read it. Learners join with the room's address, which
// only the class's members can see. Runs every 15 minutes from GitHub Actions, with DAILY_API_KEY.
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { tidyRecordings } from '../functions/learning/recording-core.js';
import { hasTeacher } from '../functions/orgs/no-teacher.js';
import { lessonOn, renewRoom, ROOM } from '../functions/learning/class-room.js';
import { groupCount, keepGroupCounts, tidyGroupCounts } from '../functions/calls/use-core.js';
import { BACK_IN, tidyWeekLimit } from '../functions/calls/week-limit.js';

const KEY = process.env.DAILY_API_KEY;
if (!KEY) {
  console.log('No DAILY_API_KEY secret: video rooms are off until it is added.');
  process.exit(0);
}
initializeApp({ credential: applicationDefault(), projectId: 'lesson-lit' });
const db = getFirestore();
const api = async (path, body, method = body ? 'POST' : 'GET') => {
  const r = await fetch('https://api.daily.co/v1' + path, { method, headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, j };
};
const DAY = 864e5;
const randomPart = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
// Nobody teaches in the class's room now, and no visitor was let in within the last half hour.
async function lessonOver(c, v) {
  const live = (await c.ref.collection('live').doc('state').get()).data();
  return Date.now() - v.visited > 30 * 60000 && !(live?.teaching && Date.now() - (live.updatedAt?.toMillis?.() ?? 0) < 10 * 60000);
}
const classes = await db.collection('classes').where('status', '==', 'active').get();
let made = 0;
for (const c of classes.docs) {
  const v = c.data().video ?? {};
  const host = await c.ref.collection('video').doc('host').get();
  const fresh = host.exists && (host.data().exp ?? 0) * 1000 > Date.now() + 30 * DAY;
  // Rooms made before chat was turned off in calls: turned off once.
  if (v.url && !v.noChat) {
    const u = await api('/rooms/' + v.room, { properties: { enable_chat: false } });
    if (u.ok) await c.ref.set({ video: { ...v, noChat: true } }, { merge: true });
  }
  // A teacher stopped teaching the class: it gets a new room, once no lesson is on in the old one.
  if (v.url && v.renew) {
    const live = (await c.ref.collection('live').doc('state').get()).data();
    if (!lessonOn(live, Date.now())) await renewRoom({ db, api, classId: c.id }).then(() => made++, (e) => console.log('The room could not be changed for', c.id, e?.message));
    continue;
  }
  // Visitors were let into this room (functions/learning/visitors-core.js). Once the lesson is over the class gets a new
  // room, so nobody from outside keeps a link that works.
  const was = v.visited && v.room && (await lessonOver(c, v)) ? v.room : null;
  if (v.url && fresh && !was) continue;
  const name = was || !v.room ? ('c-' + c.id).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 50) + (was ? '-n' + randomPart(8) : '') : v.room;
  let room = await api('/rooms', { name, privacy: 'public', properties: ROOM });
  if (!room.ok) room = await api('/rooms/' + name);
  if (!room.ok) {
    console.log('A room could not be made for', c.id, room.status);
    continue;
  }
  const exp = Math.floor((Date.now() + 365 * DAY) / 1000);
  const tok = await api('/meeting-tokens', { properties: { room_name: name, is_owner: true, exp } });
  if (!tok.ok) {
    console.log('No host key for', c.id, tok.status);
    continue;
  }
  await c.ref.set({ video: { url: room.j.url, room: name, at: Date.now(), noChat: true, ...(was ? { visited: null, paused: false } : {}) } }, { merge: true });
  await c.ref.collection('video').doc('host').set({ token: tok.j.token, exp });
  made++;
  if (was) {
    // Its minutes still count for the organisation this month.
    const org = c.data().org || (await db.collection('accounts').doc(c.data().teacherId).get()).data()?.org;
    if (org) await db.collection('callUse').doc(was).set({ org, by: hasTeacher(c.data()) ? c.data().teacherId : null, at: Date.now() }, { merge: true });
    await api('/rooms/' + was, undefined, 'DELETE');
  }
}
console.log(`Video rooms: ${made} made or renewed.`);

// Ready rooms for calls (chats, meetings, breakout rooms): the app takes one the moment a call
// starts, as rooms can only be made here. Used rooms are deleted after a while and the stock is
// topped up, so an old link never opens a new call.
const POOL = Number(process.env.CALL_POOL || 24);
const pool = db.collection('callRooms');
const all = await pool.get();

// ------------------------------------------------------------------ recordings of online lessons
// Stops those whose lesson has ended, finds the finished files, and deletes each one on its date.
// Daily bills recorded minutes on their own, so they count towards the organisation's call minutes.
let recorded = new Map();
try {
  const d = new Date();
  const r = await tidyRecordings({ db, api, monthStart: Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) });
  recorded = r.seconds;
  console.log(`Recordings: ${r.stopped} stopped, ${r.ready} ready, ${r.deleted} deleted, ${r.problems} to try again.`);
} catch (e) {
  console.error('Recordings could not be tidied', e?.message);
}

// ------------------------------------------------------------------ call minutes, against organisations' limits
// Each organisation can have a limit of call minutes a month (orgs/{id}.limits.callMinutes). Minutes
// are the length of every call in its rooms and of every recording, from Daily, counted from the 1st of the month (UTC):
// its classes' rooms, and ready rooms its teachers took (remembered in callUse, as used rooms go).
// Past the limit, its classes' rooms do not open until the next month and its teachers start no new
// call (firestore.rules, callRooms); under it again, they open.
try {
  const accounts = new Map((await db.collection('accounts').get()).docs.map((d) => [d.id, d.data()]));
  const orgs = new Map((await db.collection('orgs').get()).docs.map((d) => [d.id, d]));
  const roomOrg = new Map();
  const groupBy = new Map(), groupCounts = []; // a group's room → its teacher
  const classRooms = new Map(); // org → [class doc]
  for (const c of classes.docs) {
    const d = c.data();
    const org = d.org || accounts.get(d.teacherId)?.org;
    if (!d.video?.room || !org) continue;
    roomOrg.set(d.video.room, org);
    classRooms.set(org, [...(classRooms.get(org) ?? []), c]);
  }
  for (const r of all.docs) {
    const x = r.data();
    const org = x.by ? accounts.get(x.by)?.org : null;
    // Finished rooms too: groups in a lesson are often over between two runs of this job.
    // A room for a group in a lesson is remembered without an organisation too: Super Admin's Use of video counts it.
    const group = !!x.by && String(x.for ?? '').startsWith('breakout:');
    if ((x.state === 'used' || x.state === 'finished') && (org || group)) await db.collection('callUse').doc(r.id).set({ org: org ?? null, by: x.by, at: x.usedAt ?? Date.now(), ...(group ? { group } : {}) }, { merge: true });
  }
  for (const u of (await db.collection('callUse').get()).docs) {
    if (Date.now() - (u.data().at ?? 0) > 40 * DAY) await u.ref.delete();
    else {
      roomOrg.set(u.id, u.data().org);
      if (u.data().group) groupBy.set(u.id, u.data().by);
    }
  }
  const now = new Date();
  const month = now.toISOString().slice(0, 7);
  const start = Math.floor(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) / 1000);
  const next = Math.floor(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1) / 1000);
  const minutes = new Map();
  let after = '';
  for (let page = 0; page < 50; page++) {
    const r = await api(`/meetings?timeframe_start=${start}&limit=100${after ? `&starting_after=${after}` : ''}`);
    const list = r.ok ? r.j.data ?? [] : [];
    for (const m of list) {
      if (groupBy.has(m.room) && !m.ongoing) groupCounts.push(groupCount(m, groupBy.get(m.room)));
      const org = roomOrg.get(m.room);
      if (!org) continue;
      const secs = m.ongoing ? Math.max(Number(m.duration) || 0, Date.now() / 1000 - Number(m.start_time || 0)) : Number(m.duration) || 0;
      minutes.set(org, (minutes.get(org) ?? 0) + secs / 60);
    }
    if (list.length < 100) break;
    after = list[list.length - 1].id;
  }
  // One part that fails never stops the limits below.
  await keepGroupCounts(db, groupCounts).then(() => tidyGroupCounts(db)).catch((e) => console.error('Group rooms could not be counted', e?.message));
  // Calls on our own tool, counted as they end (functions/calls/own-core.js).
  const ours = (await db.doc(`ownCallUse/${month}`).get()).data()?.orgs ?? {};
  for (const [id, od] of orgs) {
    const o = od.data();
    const taped = Math.round((recorded.get(id) ?? 0) / 60);
    const used = Math.round((minutes.get(id) ?? 0) + (ours[id]?.length ?? 0)) + taped;
    if (o.usage?.month !== month || Math.round(o.usage?.callMinutes ?? -1) !== used || (o.usage?.recordedMinutes ?? 0) !== taped) await od.ref.update({ 'usage.callMinutes': used, 'usage.recordedMinutes': taped, 'usage.month': month });
    const limit = o.limits?.callMinutes;
    const over = typeof limit === 'number' && used >= limit;
    for (const c of classRooms.get(id) ?? []) {
      const v = (await c.ref.get()).data()?.video ?? {};
      if (!!v.paused === over) continue;
      const u = await api('/rooms/' + v.room, { properties: { nbf: over ? next : null } });
      if (u.ok) await c.ref.set({ video: { ...v, paused: over } }, { merge: true });
    }
  }
  console.log(`Call minutes counted for ${orgs.size} organisations.`);
} catch (e) {
  console.error('Call minutes could not be counted', e?.message);
}

// ------------------------------------------------------------------ the week's video, for teachers on the plan with video
// Off until a super admin turns it on (functions/calls/week-limit.js). A room with a lesson in it, or one that ended a
// moment ago, is left alone. When Daily doesn't say who is where, no room is closed.
try {
  const busy = new Set();
  let known = true;
  for (let page = 0, after = ''; page < 50; page++) {
    const r = await api(`/meetings?timeframe_start=${Math.floor((Date.now() - 12 * 3600e3) / 1000)}&limit=100${after ? `&starting_after=${after}` : ''}`);
    if (!r.ok) { known = false; break; }
    const list = r.j.data ?? [];
    for (const m of list) if (m.ongoing || (Number(m.start_time || 0) + Number(m.duration || 0)) * 1000 > Date.now() - BACK_IN) busy.add(m.room);
    if (list.length < 100) break;
    after = list[list.length - 1].id;
  }
  const accounts = new Map((await db.collection('accounts').where('plan', '==', 'video').get()).docs.map((d) => [d.id, d.data()]));
  const r = await tidyWeekLimit({ db, classes: classes.docs, accounts, busy: known ? busy : { has: () => true }, setRoom: async (name, properties) => (await api('/rooms/' + name, { properties })).ok });
  if (r.stopped || r.opened) console.log(`The week's video: ${r.stopped} rooms closed until Monday, ${r.opened} open again.`);
} catch (e) {
  console.error('The week’s video could not be checked', e?.message);
}

let gone = 0;
for (const d of all.docs) {
  const r = d.data();
  const used = r.state === 'used' && Date.now() - (r.usedAt ?? 0) > 8 * 3600e3;
  const finished = r.state === 'finished';
  const old = r.state === 'free' && Date.now() - (r.at ?? 0) > 25 * DAY;
  if (!used && !finished && !old) continue;
  await api('/rooms/' + d.id, undefined, 'DELETE');
  await d.ref.delete();
  gone++;
}
for (const d of all.docs) {
  if (d.data().noChat || !d.exists) continue;
  const u = await api('/rooms/' + d.id, { properties: { enable_chat: false } });
  if (u.ok) await d.ref.set({ noChat: true }, { merge: true }).catch(() => {});
}
// Each ready room has a host key, kept where only the teacher who takes the room can read it:
// with it, Daily turns others' microphones and cameras off when that teacher asks.
async function hostKey(name) {
  const tok = await api('/meeting-tokens', { properties: { room_name: name, is_owner: true, exp: Math.floor((Date.now() + 30 * DAY) / 1000) } });
  if (tok.ok) await pool.doc(name).collection('host').doc('key').set({ token: tok.j.token });
  return tok.ok;
}
for (const d of all.docs) {
  if (d.data().state !== 'free' || d.data().hostKey) continue;
  if (await hostKey(d.id)) await d.ref.set({ hostKey: true }, { merge: true }).catch(() => {});
}
const free = all.docs.filter((d) => d.data().state === 'free' && Date.now() - (d.data().at ?? 0) <= 25 * DAY).length;
let added = 0;
for (let i = free; i < POOL; i++) {
  const name = 'r-' + [...crypto.getRandomValues(new Uint8Array(10))].map((b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');
  const room = await api('/rooms', { name, privacy: 'public', properties: { exp: Math.floor((Date.now() + 30 * DAY) / 1000), enable_screenshare: true, enable_chat: false, enable_prejoin_ui: false, max_participants: 40, enable_people_ui: true } });
  if (!room.ok) {
    console.log('A call room could not be made', room.status);
    break;
  }
  await pool.doc(name).set({ name, url: room.j.url, state: 'free', at: Date.now(), noChat: true });
  if (await hostKey(name)) await pool.doc(name).set({ hostKey: true }, { merge: true });
  added++;
}
console.log(`Call rooms: ${added} added, ${gone} cleared, ${free + added} ready.`);

// Call links point at a room for as long as a call lasts: old ones go. A meeting's link is made when the meeting is
// saved, often days before, so it stays until the meeting has had its last time.
const { endOf } = await import('../functions/notifications/session-invitations-logic.js');
let cleared = 0;
for (const d of (await db.collection('callLinks').where('at', '<', Date.now() - 10 * 3600e3).get()).docs) {
  if (d.data().sessionId) {
    const s = await db.collection('sessions').doc(d.data().sessionId).get(), ends = s.exists && !s.data().cancelled ? endOf(s.data()) : 0;
    if (ends === null || ends > Date.now() - 10 * 3600e3) continue;
  }
  await d.ref.delete();
  cleared++;
}
console.log(`Call links: ${cleared} old ones cleared.`);
