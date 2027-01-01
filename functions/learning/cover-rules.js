// A cover teacher: a teacher of the same organisation who teaches a class for set days. The class keeps them in `coverTeachers` (its `cover` is the picture),
// apart from its co-teachers, so a place that doesn't ask about them stays closed to them:
//   classes/{id}.coverTeachers = { [uid]: { name, first, last (days, 2027-01-04), from, until (moments) } }
// Only the server writes it (covers.js). `from` and `until` are compared with the server's clock everywhere: here, in
// firestore.rules (coversNow) and in database.rules.json, where a number in a teacher's place is a cover teacher's last moment.
// The app reads this file too.

export const coversNow = (c, uid, now = Date.now()) => {
  const mine = uid ? c?.coverTeachers?.[uid] : null;
  return !!mine && mine.from <= now && mine.until > now;
};
/** Teaches the class today: its teacher, a co-teacher or a cover teacher. */
export const teachesNow = (c, uid, now = Date.now()) => !!c && !!uid && (c.teacherId === uid || c.coTeachers?.[uid]?.role === 'co' || coversNow(c, uid, now));
/** Who covers the class now, without anybody who has a place in it already: [uid, { name, until, … }]. */
export const coveringNow = (c, now = Date.now()) => Object.entries(c?.coverTeachers ?? {}).filter(([k]) => k !== c.teacherId && !c.coTeachers?.[k] && coversNow(c, k, now));
/** Whether somebody is in a chat now. `cover` on a chat is the last moment of a cover teacher in it. */
export const inChatNow = (chat, key, now = Date.now()) => !!key && !!chat?.members?.includes(key) && !(chat.cover?.[key] <= now);

/** `true`, or a cover teacher's last moment, in the copies the Realtime Database keeps. */
export const grantedNow = (v, now = Date.now()) => v === true || (typeof v === 'number' && v > now);

const DAY = /^\d{4}-\d{2}-\d{2}$/;
export const isDay = (d) => typeof d === 'string' && DAY.test(d) && new Date(d + 'T00:00:00Z').toISOString().slice(0, 10) === d;
export const isZone = (tz) => { try { return typeof tz === 'string' && !!tz && !!new Intl.DateTimeFormat('en-GB', { timeZone: tz }); } catch { return false; } };
export const nextDay = (d) => new Date(Date.parse(d + 'T00:00:00Z') + 864e5).toISOString().slice(0, 10);
/** The day it is somewhere. */
export const dayIn = (tz, now = Date.now()) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
/** The moment a day starts somewhere. */
export function startOfDay(day, tz) {
  const wall = Date.parse(day + 'T00:00:00Z');
  const ahead = (t) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(t).map((x) => [x.type, x.value]));
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - t;
  };
  let t = wall - ahead(wall);
  t = wall - ahead(t);
  // Where the clocks go forward at midnight the day starts an hour later.
  while (dayIn(tz, t) < day) t += 15 * 60e3;
  return t;
}

const said = (day, year) => new Date(day + 'T12:00:00Z').toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'long', ...(year ? { year: 'numeric' } : {}) });
/** “14 January” */
export const dayWords = (day) => said(day, false);
/** “4 to 14 January”, “30 December to 4 January”, “4 January” */
export function daysWords(first, last) {
  if (first === last) return said(first);
  return first.slice(0, 7) === last.slice(0, 7) ? `${Number(first.slice(8))} to ${said(last)}` : `${said(first)} to ${said(last)}`;
}
/** What a notice says. `you`: it is for the cover teacher. The same words on the screen and on a phone. */
/** For a teacher whom an admin took out of an organisation (functions/orgs/leave-core.js). */
export const leftLine = (n) => { const school = n.school || 'your organisation'; return `You’re not one of ${school}’s teachers any more. The organisation’s classes and files aren’t in your lists now. Your own files are still in My Files. If you have a question, ask an admin of ${school}.`; };
export function coverLine(n) {
  const days = daysWords(n.first, n.last), cls = n.className || 'a class', who = n.name || 'A colleague';
  if (n.what === 'ended') return n.you ? `Your days as cover teacher of ${cls} have ended.` : `${who} isn’t the cover teacher of ${cls} any more.`;
  if (n.what === 'changed') return n.you ? `The dates of your cover have changed. You’re the cover teacher of ${cls}: ${days}.` : `The dates have changed. ${who} is the cover teacher of ${cls}: ${days}.`;
  return n.you ? `You’re the cover teacher of ${cls}: ${days}.` : `${who} is the cover teacher of ${cls}: ${days}.`;
}
