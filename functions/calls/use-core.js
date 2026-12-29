// Use of video, for a super admin: what each teacher's calls came to in a month, worked out on the server from the
// record of each call (callLogs) and a count for each group room (videoRoomUse). Nobody's name leaves this file, and
// a learner is only ever a number.

/** Every price and estimate the page uses, in dollars. Change them here and nowhere else. */
export const VIDEO_PRICES = {
  dailyPersonMinute: 0.004,
  ownGb: 0.05,
  // Our own tool: what a call sends in an hour with this many people in it. An estimate; in between, a straight line.
  ownGbAnHour: [[1, 0], [2, 1.2], [7, 3.3], [13, 8]],
};
/** A week in the plan with video: hours with two or more learners. One-to-one lessons use none of them: `oneToOne: true`
 *  would count them too. */
export const VIDEO_WEEK = { hours: 5, oneToOne: false };
const HOUR = 3600e3, WEEK = 7 * 24 * HOUR, LIVE = 3 * 60000, LONGEST = 8 * HOUR;
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/** GB an hour for a call with n people. Past the last estimate the line goes on as it was. */
export function gbAnHour(n, points = VIDEO_PRICES.ownGbAnHour) {
  if (n <= points[0][0]) return points[0][1];
  const at = Math.max(1, points.findIndex(([p]) => p >= n)), [[a, x], [b, y]] = points.at(-1)[0] < n ? points.slice(-2) : [points[at - 1], points[at]];
  return x + ((n - a) * (y - x)) / (b - a);
}
const DAILY = (ms) => (ms / 60000) * VIDEO_PRICES.dailyPersonMinute, OWN = (gb) => gb * VIDEO_PRICES.ownGb;

/** Runs of time joined where they touch, so an hour in two rooms at once is an hour. */
export function joined(list) {
  const out = [];
  for (const [a, b] of [...list].filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0])) {
    const last = out.at(-1);
    if (last && a <= last[1]) last[1] = Math.max(last[1], b); else out.push([a, b]);
  }
  return out;
}
const both = (a, b) => { let t = 0; for (const [p, q] of joined(a)) for (const [r, s] of joined(b)) t += Math.max(0, Math.min(q, s) - Math.max(p, r)); return t; };
const long = (list) => joined(list).reduce((t, [a, b]) => t + b - a, 0);

/** One call's record, as times and numbers. A learner is anyone who isn't a teacher, so also someone who came by a link. */
export function readCall(log, now = Date.now()) {
  const start = num(log.startedAt), saved = num(log.savedAt);
  const end = Math.min(num(log.endedAt) || (now - saved < LIVE ? now : saved), start + LONGEST);
  const teachers = {}, learners = new Map(), marks = [];
  for (const [key, p] of Object.entries(log.people ?? {})) {
    const spans = joined((Array.isArray(p?.spans) ? p.spans : []).map((s) => [Math.max(num(s?.in), start), Math.min(s?.out == null ? end : num(s.out), end)]));
    if (!spans.length) continue;
    if (p.role === 'teacher') teachers[key] = spans; else learners.set(key, spans);
    for (const [a, b] of spans) marks.push([a, 1], [b, -1]);
  }
  marks.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let here = 0, from = 0, most = 0, ms = 0, gb = 0;
  for (const [at, by] of marks) {
    ms += here * (at - from); gb += gbAnHour(here) * ((at - from) / HOUR);
    here += by; from = at; most = Math.max(most, here);
  }
  // The call is one teacher's: whoever taught in it longest.
  const anyone = [...learners.values()].flat(), teacher = Object.keys(teachers).sort((a, b) => both(teachers[b], anyone) - both(teachers[a], anyone) || long(teachers[b]) - long(teachers[a]) || (a < b ? -1 : 1))[0] ?? null;
  return { room: String(log.room ?? ''), start, end, teacher, taught: teachers[teacher] ?? [], learners, most, ms, gb };
}

/** What a group room came to, from the meeting Daily had in it: when, and everyone's minutes together. No names. */
export function groupCount(meeting, by) {
  const at = num(meeting?.start_time) * 1000, minutes = (Array.isArray(meeting?.participants) ? meeting.participants : []).reduce((t, p) => t + num(p?.duration), 0) / 60;
  return by && at && minutes ? { room: String(meeting.room), by, at, to: at + num(meeting.duration) * 1000, minutes: Math.round(minutes * 100) / 100 } : null;
}

// The time in a lesson with one learner, and with two or more. Someone's time in two records is theirs once; a group's
// room is part of a group lesson, whoever is in it.
function taughtIn({ here, learners, groups }) {
  const marks = [];
  const add = (spans, k, n = 1) => { for (const [a, b] of joined(spans)) marks.push([a, k, n], [b, k, -n]); };
  add(here, 0); add(groups, 1, 2); for (const spans of learners.values()) add(spans, 1);
  marks.sort((a, b) => a[0] - b[0]);
  const now = [0, 0], out = { group: 0, oneToOne: 0 };
  let from = 0;
  for (const [at, k, n] of marks) {
    if (now[0] && now[1]) out[now[1] > 1 ? 'group' : 'oneToOne'] += at - from;
    now[k] += n; from = at;
  }
  return out;
}
/** Each teacher's use, and what calls with no teacher or no learner came to. `groups` are group rooms' counts.
 *  Hours are the time the teacher and a learner were in a lesson together: `group` with two or more learners, `oneToOne`
 *  with one. A lesson with its groups counts once, and two lessons at once count once each. `used` is what counts
 *  against the week. Everyone's time is in the cost. */
export function videoUse(logs, groups, now = Date.now(), week = VIDEO_WEEK) {
  const rows = new Map(), other = { calls: 0, daily: 0, own: 0 };
  const of = (uid) => rows.get(uid) ?? rows.set(uid, { calls: 0, peopleInCalls: 0, ms: 0, gb: 0, lessons: new Map() }).get(uid);
  // A class's room has one lesson at a time, so a call that broke and started again is the same one.
  const lesson = (uid, room) => { const all = of(uid).lessons; return all.get(room) ?? all.set(room, { here: [], learners: new Map(), groups: [] }).get(room); };
  const calls = logs.map((l) => readCall(l, now)).filter((c) => c.ms > 0), visits = [];
  const counted = groups.filter((g) => g?.by && g.to > g.at && g.minutes > 0);
  for (const c of calls) {
    // A teacher who looked in on a group has a record of that room as well. The room's own count is the whole of it.
    const group = counted.find((g) => g.room === c.room && g.at < c.end + 60000 && g.to > c.start - 60000);
    if (group) { if (c.teacher) visits.push([group, c]); continue; }
    if (!c.teacher || !c.learners.size) { other.calls++; other.daily += DAILY(c.ms); other.own += OWN(c.gb); continue; }
    const r = of(c.teacher), l = lesson(c.teacher, c.room);
    l.here.push(...c.taught);
    for (const [key, spans] of c.learners) l.learners.set(key, [...(l.learners.get(key) ?? []), ...spans]);
    r.calls++; r.peopleInCalls += c.most; r.ms += c.ms; r.gb += c.gb;
  }
  const mains = new Map([...rows].map(([uid, r]) => [uid, [...r.lessons.values()].map((l) => ({ l, spans: [...l.here, ...[...l.learners.values()].flat()] }))]));
  for (const g of counted) {
    const r = of(g.by), ms = g.minutes * 60000, hours = (g.to - g.at) / HOUR;
    r.ms += ms; r.gb += gbAnHour(ms / 60000 / 60 / hours) * hours;
    // Its lesson is the one it was open beside longest, with a minute either way as everyone moves.
    const [near] = (mains.get(g.by) ?? []).map(({ l, spans }) => ({ l, beside: both(spans, [[g.at - 60000, g.to + 60000]]) })).filter((m) => m.beside > 0).sort((a, b) => b.beside - a.beside);
    const l = near?.l ?? lesson(g.by, 'groups');
    l.groups.push([g.at, g.to]);
    for (const [at, c] of visits) if (at === g && c.teacher === g.by) l.here.push(...c.taught);
  }
  const list = [...rows].map(([uid, r]) => {
    const taught = [...r.lessons.values()].map(taughtIn), [group, oneToOne] = ['group', 'oneToOne'].map((k) => taught.reduce((t, x) => t + x[k], 0) / HOUR);
    return { uid, used: group + (week.oneToOne ? oneToOne : 0), group, oneToOne, calls: r.calls, people: r.calls ? r.peopleInCalls / r.calls : 0, daily: DAILY(r.ms), own: OWN(r.gb) };
  });
  return { teachers: list.filter((r) => r.daily > 0), other };
}

const MONTH = /^20\d\d-(0[1-9]|1[0-2])$/;
export const monthRange = (month) => (MONTH.test(String(month)) ? [Date.parse(`${month}-01T00:00:00Z`), Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 1)] : null);
async function callsBetween(db, from, to) {
  const s = await db.collection('callLogs').where('startedAt', '>=', from).where('startedAt', '<', to).limit(5001).get();
  return { logs: s.docs.slice(0, 5000).map((d) => d.data()), more: s.docs.length > 5000 };
}
/** The report for a month (UTC), with the last seven days beside it. */
export async function videoUseReport(db, month, now = Date.now()) {
  const [from, to] = monthRange(month), weekFrom = now - WEEK;
  const days = new Set([month, new Date(weekFrom).toISOString().slice(0, 7), new Date(now).toISOString().slice(0, 7)]);
  const [m, w, ...counts] = await Promise.all([callsBetween(db, from, to), callsBetween(db, weekFrom, now + 1), ...[...days].map(async (d) => Object.values((await db.doc(`videoRoomUse/${d}`).get()).data()?.rooms ?? {}))]);
  const rooms = counts.flat(), within = (a, b) => rooms.filter((g) => g.at >= a && g.at < b).map((g) => ({ ...g }));
  const week = Object.fromEntries(videoUse(w.logs, within(weekFrom, now + 1), now).teachers.map((r) => [r.uid, r.used]));
  return { month, ...videoUse(m.logs, within(from, to), now), week, more: m.more || w.more, prices: VIDEO_PRICES, weekHours: VIDEO_WEEK.hours };
}
/** Keeps group rooms' counts, a month together. Counting a room again gives the same entry. */
export async function keepGroupCounts(db, counts) {
  const months = new Map();
  for (const c of counts.filter(Boolean)) { const m = new Date(c.at).toISOString().slice(0, 7); months.set(m, { ...months.get(m), [`${c.room}_${c.at}`]: c }); }
  for (const [m, rooms] of months) await db.doc(`videoRoomUse/${m}`).set({ rooms }, { merge: true });
}
/** The page goes back twelve months: counts older than thirteen are deleted. */
export async function tidyGroupCounts(db, now = Date.now()) {
  const d = new Date(now), oldest = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 13, 1)).toISOString().slice(0, 7);
  for (const ref of await db.collection('videoRoomUse').listDocuments()) if (ref.id < oldest) await ref.delete();
}

/** The start of the week a time is in: Monday, 00:00 UTC. */
export const weekStart = (now) => { const d = new Date(now); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); };
/** One teacher's video this week, counted the same way as the report. No costs and nobody else's use: teachers see it. */
export async function videoUseOf(db, uid, now = Date.now()) {
  const from = weekStart(now), months = new Set([from, now].map((t) => new Date(t).toISOString().slice(0, 7)));
  const [calls, ...counts] = await Promise.all([
    db.collection('callLogs').where('readers', 'array-contains', uid).where('startedAt', '>=', from).orderBy('startedAt', 'desc').limit(1000).get(),
    ...[...months].map(async (m) => Object.values((await db.doc(`videoRoomUse/${m}`).get()).data()?.rooms ?? {})),
  ]);
  const mine = videoUse(calls.docs.map((d) => d.data()), counts.flat().filter((g) => g.by === uid && g.at >= from).map((g) => ({ ...g })), now).teachers.find((r) => r.uid === uid);
  return { used: mine?.used ?? 0, oneToOne: mine?.oneToOne ?? 0, calls: mine?.calls ?? 0, next: from + WEEK };
}
