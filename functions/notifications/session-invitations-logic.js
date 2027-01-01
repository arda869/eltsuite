import { HttpsError } from 'firebase-functions/v2/https';
import { mayReach } from '../messaging/start.js';
import { ics } from './ics.js';
import { fromOf, isAddress, line, madeUp, notTaken } from './material-email-logic.js';
import { block, notesDoc, notesText } from './rich-text.js';
import { asItHappens, eachTime, isSeries, lastStart, repeatText, rrule, timeAt } from './repeat.js';
import { frame, pad, kicker, h1, p, small, button, callout, esc, SITE } from './email-layout.js';
import { inWords } from '../emoji/teaching.js';
import { fromTemplate } from '../emails/render.js';
import { EMAIL } from '../emails/catalogue.js';
import { publishedEmails } from '../emails/store.js';
import { teachesNow } from '../learning/cover-rules.js';

// Calendar invitations by email, for a class or a meeting in the calendar. What the teacher wants is on the session
// (a meeting's guests) or in sessionInvites/{session id} (a class's: learners can read the class's sessions, so nobody's
// address is there). Who has been told what is in `told`, in sessionInvites for both, written by the server only.
//
// Each email is claimed in Firestore before it goes. If we can't tell whether it went, the claim stays and that email is
// never sent again by itself; a later change to the session sends its own. It uses nothing only Node has, so the tests in
// the browser run this same code.

export const MOST_PEOPLE = 30; // invited to one session
export const MOST_NEW = 60; // new invitations a day, for one teacher
export const MOST_CHANGES = 200; // emails about a change or a cancellation a day, for one teacher
export const KEEP_DAYS = 30; // addresses are deleted this long after the session, or after its last time
const DAY = 864e5;

export const isExternal = (s) => !!s?.online && !!s.video && s.video.kind !== 'eltsuite';
const zoneOk = (tz) => { try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true; } catch { return false; } };
export const zoneOf = (s) => (typeof s.tz === 'string' && s.tz && zoneOk(s.tz) ? s.tz : 'UTC');
/** When its last time is over; null for one that repeats for good. */
export const endOf = (s) => { const last = lastStart(s, zoneOf(s)); return last === null ? null : last + s.mins * 60000; };
/** The time that is on or comes next, up to `late` ms after it ended; null when there are none left. */
export function nextTime(s, now, late = 0) {
  let found = null;
  eachTime(s, zoneOf(s), (i, t) => {
    if (s.skip?.includes(i) || t + s.mins * 60000 + late <= now) return;
    found = t;
    return false;
  });
  return found;
}
/** The last time it really happens: the last that isn’t taken out. */
function lastTime(s) { let last = null; eachTime(s, zoneOf(s), (i, t) => { if (!s.skip?.includes(i)) last = t; }); return last; }
/** Whether a class's session has a video room a visitor could join: online, in our own room, and not a face-to-face lesson. */
export async function hasClassRoom(db, s) {
  if (s?.kind !== 'class' || !s.classId || !s.online || isExternal(s)) return false;
  if (!s.itemId || isSeries(s)) return true;
  const item = await db.doc(`classes/${s.classId}/items/${s.itemId}`).get();
  return !item.exists || ((item.get('type') ?? 'lesson') === 'lesson' && !['devices', 'printouts', 'f2f'].includes(item.get('mode')));
}
/** The organisation that lets nobody from outside in, if there is one: the class's or the teacher's. */
export async function shutOrg(db, uid, classData) {
  const ids = [...new Set([classData?.org, (await db.doc(`accounts/${uid}`).get()).get('org')].filter((x) => typeof x === 'string' && x && !x.includes('/')))];
  for (const id of ids) { const o = await db.doc(`orgs/${id}`).get(); if (o.exists && o.get('outside') === 'org') return { name: o.get('name') || 'Your organisation', teachers: o.get('teachers') ?? {} }; }
  return null;
}
export const teachesIt = (c, uid) => teachesNow(c, uid);

const hash = async (x) => [...new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(JSON.stringify(x))))].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 12);

/** Every time of it is cancelled, or the only one (`off` in src/lib/sessions.ts). It may be put back. */
const allOff = (s) => !!s && !s.cancelled && !asItHappens(s, zoneOf(s));
/** Which times still to come are cancelled, for the email: with the name of the days off, if they have one. */
function cancelledTimes(s, now) {
  const names = new Map((s.off ?? []).flatMap((o) => (o.weeks ?? []).map((w) => [w, line(o.name, 80)]))), out = [];
  if (names.size) eachTime(s, zoneOf(s), (i, at) => { if (names.has(i) && at > now) out.push({ at, name: names.get(i) }); return out.length < 7; });
  return out;
}
/** What an invitation to this session says now, or null when nobody from outside can come to it. */
async function factsOf(db, all, inv, now) {
  const s = all && !all.cancelled ? asItHappens(all, zoneOf(all)) : null;
  if (!s) return null;
  const tz = zoneOf(s), off = cancelledTimes(s, now), common = { start: s.start, mins: s.mins, tz, repeat: s.repeat ?? null, weeks: s.weeks ?? 1, skip: s.skip ?? [], online: !!s.online, place: s.online ? '' : s.place ?? '', ...(off.length ? { off } : {}) };
  if (s.kind === 'meeting') {
    const url = !s.online ? '' : s.video?.url ? s.video.url : s.guest ? `${SITE}/call/${s.guest}` : '';
    // Older meetings always sent their notes to guests; now only when the teacher says so.
    return { ...common, title: line(s.title, 120) || 'Meeting', url, wait: !!s.online && !url, notes: s.showNotes === false ? null : notesDoc(s) };
  }
  if (s.kind !== 'class' || !s.online) return null;
  const c = await db.doc(`classes/${s.classId}`).get(), url = isExternal(s) ? s.video.url ?? '' : inv?.open && inv.code ? `${SITE}/call/${inv.code}` : '';
  if (!c.exists || c.get('status') !== 'active' || (!isExternal(s) && (!inv?.open || !(await hasClassRoom(db, s))))) return null;
  if (await shutOrg(db, inv?.by ?? s.owner, c.data())) return null;
  // The class's name, never the lesson's: a visitor knows only the class, its time, its teacher and the notes shown to them.
  return { ...common, title: line(c.get('name'), 120) || 'Online lesson', url, wait: !url, notes: s.showNotes === true ? notesDoc(s) : null, lesson: true, outside: isExternal(s) };
}
const print = (f) => hash([f.title, f.start, f.mins, f.tz, f.repeat, f.weeks, f.skip, f.online, f.place, f.url, f.notes]);
// Meetings from before sessionInvites kept what the last email said on each guest. One that is still true is not sent again.
const olderPrint = (s, f) => hash([s.title, s.start, s.mins, f.tz, s.repeat ?? null, s.weeks ?? 1, s.skip ?? [], s.online, s.place ?? '', f.url, s.notes ?? '']);

// ------------------------------------------------------------------ the email

function cancelledText(off, tz) {
  const some = off.slice(0, 6).map((o) => new Date(o.at).toLocaleString('en-GB', { timeZone: tz, weekday: 'short', day: 'numeric', month: 'long' }) + (o.name ? ` (${o.name})` : ''));
  return some.join(', ') + (off.length > 6 ? ', and more' : '');
}
/** kind: 'new', 'changed', 'cancelled' (the session is gone) or 'removed' (this person isn't invited any more). */
export function sessionEmail({ f, kind, by, id, seq, to, address, now }, own = null) {
  const { tz } = f, first = by.split(' ')[0], over = kind === 'cancelled' || kind === 'removed', next = nextTime(f, now), ended = !over && next === null && isSeries(f), at = over ? f.start : next ?? (ended ? lastTime(f) : null) ?? f.start;
  const long = (t) => new Date(t).toLocaleString('en-GB', { timeZone: tz, weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).replace(' at ', ', ');
  const clock = (t) => new Date(t).toLocaleTimeString('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit' });
  const zone = new Intl.DateTimeFormat('en-GB', { timeZone: tz, timeZoneName: 'long' }).formatToParts(new Date(at)).find((x) => x.type === 'timeZoneName')?.value ?? tz;
  const what = f.lesson ? 'lesson' : 'meeting', repeats = isSeries(f) ? repeatText(f, tz) : '', when = `${long(at)} to ${clock(at + f.mins * 60000)} (${zone})`;
  const inSuite = f.url.startsWith(`${SITE}/call/`), where = !f.online ? f.place || 'In person' : inSuite ? 'Online, in ELT Suite. You don’t need an account.' : 'Online';
  const said = {
    new: `${by} has invited you to ${f.lesson ? 'an online lesson' : 'a meeting'}.`,
    changed: ended ? `${by} has ended this ${what}. The time below was the last one. Open the attachment to update your calendar.` : `${by} has changed this ${what}. The new details are below. Open the attachment to update your calendar.`,
    cancelled: `${by} has cancelled this ${what}${repeats ? ', including every repeat' : ''}. Open the attachment to remove it from your calendar.`,
    removed: `${by} has taken back your invitation to this ${what}, so you can’t join it now. Open the attachment to remove it from your calendar.`,
  }[kind];
  const top = { new: 'You’re invited', changed: 'Changed', cancelled: 'Cancelled', removed: 'Invitation taken back' }[kind];
  const day = new Date(at).toLocaleString('en-GB', { timeZone: tz, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' });
  const subject = inWords(`${{ new: 'Invitation', changed: 'Changed', cancelled: 'Cancelled', removed: 'Invitation taken back' }[kind]}: ${f.title}, ${day}`);
  const facts = [['When', when], ...(repeats ? [['Repeats', repeats]] : []), ...(!over && f.off?.length ? [['Cancelled', cancelledText(f.off, tz)]] : []), ['Where', where], ['With', by]];
  const shut = over || ended, joining = shut || !f.online || !f.url ? '' : f.lesson && !f.outside ? `Open the link a few minutes early to check your camera and microphone. Type your name, and you’ll join when ${first} lets you in.` : '';
  const foot = `You get this because ${by} added ${to} to a ${what} in ELT Suite. If you don’t know ${by}, you can ignore this email.`;
  const last = over ? 'There’s nothing else you need to do.' : 'The calendar invitation is attached. If it doesn’t appear in your calendar, open the attachment to add it.';
  const notes = !over && f.notes ? f.notes : null, note = notes ? notesText(notes) : '';
  const rule = rrule(f, tz), last0 = lastStart(f, tz);
  const details = callout(facts.map(([a, b]) => `<b>${a}:</b> ${esc(b)}`).join('<br>'));
  const ctx = {
    values: { email: to, title: f.title, teacher: by, teacherFirst: first, thing: what, aThing: f.lesson ? 'an online lesson' : 'a meeting', when, day, repeats, everyRepeat: repeats ? 'including every repeat' : '', where },
    facts: { online: !!f.online, waits: !!joining }, links: { join: shut || !f.online ? '' : f.url },
    parts: { details: { html: details, text: facts.map(([a, b]) => `${a}: ${b}`).join('\n') }, notes: { html: notes ? block(notes) : '', text: note } },
  };
  return fromTemplate(EMAIL[`session-${kind}`], own, ctx, {
    subject,
    html: frame({ title: subject, preview: over ? said : `${by} · ${when}`, body: pad(kicker(top) + h1(f.title) + p(esc(said)) + details + (!shut && f.online && f.url ? button(f.url, `Join the ${what}`) + small(`Or open this link: ${esc(f.url)}`) + (joining ? small(esc(joining)) : '') : '') + (notes ? block(notes) : '') + small(esc(last))), footer: esc(foot) }),
    text: [`${top}: ${f.title}`, said, facts.map(([a, b]) => `${a}: ${b}`).join('\n'), ...(!shut && f.online && f.url ? [`Join the ${what}: ${f.url}`, ...(joining ? [joining] : [])] : []), ...(note ? [note] : []), last, foot].map(inWords).join('\n\n'),
    icalEvent: {
      method: over ? 'CANCEL' : 'REQUEST',
      filename: over ? 'cancel.ics' : 'invite.ics',
      content: inWords(ics({ uid: `${id}@eltsuite.com`, seq, method: over ? 'CANCEL' : 'REQUEST', title: f.title, description: [`${by} invited you.`, repeats, f.online && f.url && !over ? `Join: ${f.url}` : '', note].filter(Boolean).join('\n'), location: f.online ? (over ? '' : f.url) : f.place, url: over ? '' : f.url, start: f.start, mins: f.mins, tz, rrule: rule, exdates: rule ? f.skip.map((w) => timeAt(f, tz, w)).filter((t) => t !== null) : [], last: last0 ?? f.start + 365 * DAY, organizer: { name: by, email: address }, attendee: { email: to } })),
    },
  });
}

// ------------------------------------------------------------------ who may send, and to whom

/** Only a real teacher's account sends invitations: its email is confirmed and it isn't paused. */
export async function maySend(db, auth, uid) {
  if (!uid) return { why: 'account' };
  const [profile, account, user] = await Promise.all([db.doc(`users/${uid}`).get(), db.doc(`accounts/${uid}`).get(), auth.getUser(uid).catch(() => null)]);
  if (profile.get('role') !== 'teacher' || account.get('suspended') === true || !user || user.disabled) return { why: 'account' };
  if (user.emailVerified === false || !isAddress(String(user.email ?? '').toLowerCase())) return { why: 'verify' };
  return { by: line(profile.get('displayName'), 80) || 'A teacher', email: String(user.email).toLowerCase() };
}
/** Addresses this teacher can't write to: another teacher's learner, or somebody outside an organisation that doesn't allow it. */
export async function blocked(db, uid, email, addresses) {
  const org = await shutOrg(db, uid, null), out = new Set();
  for (const a of addresses) {
    if (org && !Object.values(org.teachers).some((t) => String(t?.email ?? '').toLowerCase() === a)) { out.add(a); continue; }
    const theirs = (await db.collection('users').where('contactEmail', '==', a).get()).docs.filter((d) => d.get('role') === 'learner');
    if (theirs.length && !(await mayReach(db, uid, { email }, theirs.map((d) => ({ key: d.get('learnerId'), classId: d.get('classId') })).filter((d) => d.key))).size) out.add(a);
  }
  return out;
}

// ------------------------------------------------------------------ the class's link and who is invited, as the teacher saved them

const refuse = (code, message, reason = 'said') => { throw new HttpsError(code, message, { reason }); };
const isId = (v) => typeof v === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(v) && !v.startsWith('__');
const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789';
/** A class link's code: 16 random letters and numbers, in fours. The dashes tell it from the code of a call. */
export function newVisitorCode() {
  let out = '';
  while (out.length < 16) for (const b of crypto.getRandomValues(new Uint8Array(24))) if (b < 248 && out.length < 16) out += LETTERS[b % 31];
  return out.match(/.{4}/g).join('-');
}
export const isVisitorCode = (v) => typeof v === 'string' && /^[a-z2-9]{4}(-[a-z2-9]{4}){3}$/.test(v);

/** A teacher who may change this session, checked here for everything they ask about it. */
export async function teacherOf(db, caller, classId, owner) {
  if (!caller?.uid) refuse('unauthenticated', 'Sign in first.');
  if (caller.token?.proxyBy) refuse('permission-denied', 'You can’t do this while you’re signed in as someone else.');
  const [profile, account, c] = await Promise.all([db.doc(`users/${caller.uid}`).get(), db.doc(`accounts/${caller.uid}`).get(), classId ? db.doc(`classes/${classId}`).get() : null]);
  if (profile.get('role') !== 'teacher' || account.get('suspended') === true || (classId ? !c.exists || !teachesIt(c.data(), caller.uid) : owner !== caller.uid)) refuse('permission-denied', 'Only the teachers of this session can do this.');
  return c?.data() ?? null;
}

/** A code the teacher can copy before the session is saved. It opens nothing until then. */
export async function reserveCode({ db, caller, now = Date.now() }) {
  if (!caller?.uid) refuse('unauthenticated', 'Sign in first.');
  await teacherOf(db, caller, null, caller.uid);
  const spare = (await db.collection('visitorLinks').where('by', '==', caller.uid).get()).docs.filter((d) => !d.get('sessionId'));
  if (spare.length >= 20) return { code: spare[0].id };
  const code = newVisitorCode();
  await db.doc(`visitorLinks/${code}`).set({ by: caller.uid, sessionId: null, at: now });
  return { code };
}
async function ownCode(db, uid, code) {
  if (!isVisitorCode(code)) return null;
  const d = await db.doc(`visitorLinks/${code}`).get();
  return d.exists && d.get('by') === uid && !d.get('sessionId') ? code : null;
}

/** Saves who can join a class's video and who is invited, then sends what there is to send. data: { id, open, guests, code }.
 *  A meeting's guests are on the session already, so for a meeting it only sends. */
export async function saveSessionInvitations({ db, auth, caller, data, send, from, now = Date.now() }) {
  if (data?.do === 'code') return reserveCode({ db, caller, now });
  if (!isId(data?.id)) refuse('invalid-argument', 'Choose a session.');
  const ref = db.doc(`sessionInvites/${data.id}`), [sdoc, idoc] = await Promise.all([db.doc(`sessions/${data.id}`).get(), db.doc(`sessionInvites/${data.id}`).get()]);
  if (!sdoc.exists || sdoc.get('cancelled')) refuse('not-found', 'We couldn’t find this session. It may have been deleted.');
  const s = sdoc.data(), c = await teacherOf(db, caller, s.kind === 'class' ? s.classId : null, s.owner);
  let code = idoc.get('open') ? idoc.get('code') ?? null : null;
  if (s.kind === 'class') {
    const wants = data.open === true, list = Array.isArray(data.guests) ? data.guests : [];
    const guests = [...new Set(list.map((g) => line(g?.email ?? g, 300).toLowerCase()))].filter(Boolean);
    const bad = guests.find((a) => !isAddress(a) || madeUp(a));
    if (bad) refuse('invalid-argument', `“${bad}” doesn’t look like an email address. Check it and try again.`);
    if (guests.length > MOST_PEOPLE) refuse('invalid-argument', `You can invite up to ${MOST_PEOPLE} people to one session.`);
    const open = wants && (await hasClassRoom(db, s)), can = open || isExternal(s);
    const org = open || (can && guests.length) ? await shutOrg(db, caller.uid, c) : null;
    if (org) refuse('permission-denied', `${org.name} only allows its own teachers and learners to join.`);
    if (!open && !idoc.exists && !(can && guests.length)) return { open: false, code: null, sent: 0, waiting: 0 };
    const old = idoc.get('code');
    code = open ? code ?? (await ownCode(db, caller.uid, data.code)) ?? newVisitorCode() : null;
    if (old && old !== code) await db.doc(`visitorLinks/${old}`).delete();
    if (open) await db.doc(`visitorLinks/${code}`).set({ by: caller.uid, sessionId: data.id, at: now });
    await ref.set({ sessionId: data.id, kind: 'class', classId: s.classId, owner: s.owner, by: caller.uid, open, code, guests: can ? guests.map((email) => ({ email })) : [], at: now, ends: endOf(s) }, { merge: true });
  }
  const sent = await deliverSession({ db, auth, send, from, id: data.id, now });
  return { open: !!code, code, ...sent };
}

/** One time of a series moved to a session of its own: the people invited to the series are invited to it too. */
export async function copyInvitations({ db, id }) {
  const s = (await db.doc(`sessions/${id}`).get()).data();
  if (!s || s.cancelled || s.kind !== 'class' || !isId(s.from) || (await db.doc(`sessionInvites/${id}`).get()).exists) return false;
  const was = (await db.doc(`sessionInvites/${s.from}`).get()).data(), series = (await db.doc(`sessions/${s.from}`).get()).data();
  if (!was || series?.classId !== s.classId || !(was.open || was.guests?.length)) return false;
  const open = !!was.open && (await hasClassRoom(db, s)), code = open ? newVisitorCode() : null, now = Date.now();
  if (open) await db.doc(`visitorLinks/${code}`).set({ by: was.by, sessionId: id, at: now });
  await db.doc(`sessionInvites/${id}`).set({ sessionId: id, kind: 'class', classId: s.classId, owner: s.owner, by: was.by, open, code, guests: was.guests ?? [], at: now, ends: endOf(s) });
  return true;
}

// ------------------------------------------------------------------ sending

const guestsOf = (s, inv) => [...new Set((s?.kind === 'meeting' ? s.guests ?? [] : inv?.guests ?? []).map((g) => String(g?.email ?? '').trim().toLowerCase()))].filter((a) => isAddress(a) && !madeUp(a)).slice(0, MOST_PEOPLE);
const dayOf = (now) => new Date(now).toISOString().slice(0, 10);

/** What a meeting's guest link may say about its times: the days and hours, never who is coming. */
const TIMES = ['start', 'mins', 'tz', 'repeat', 'weeks', 'skip'];
/** Keeps the times on a meeting's link right, so its page can say when to come. Meetings split from one another share a link. */
export async function timesOnLink(db, code) {
  if (typeof code !== 'string' || !/^[a-z0-9]{6,24}$/.test(code)) return;
  const ref = db.doc(`callLinks/${code}`), [link, found] = await Promise.all([ref.get(), db.collection('sessions').where('guest', '==', code).get()]);
  if (!link.exists) return;
  const when = found.docs.map((d) => d.data()).filter((s) => s.kind === 'meeting' && !s.cancelled).sort((a, b) => a.start - b.start).map((s) => Object.fromEntries(TIMES.flatMap((k) => (s[k] === undefined || s[k] === null ? [] : [[k, s[k]]]))));
  if (JSON.stringify(when) !== JSON.stringify(link.get('when') ?? null)) await ref.update({ when });
}

/** Brings everyone invited to one session up to date: new invitations, changes and cancellations. Safe to run at any time and
 *  as often as wanted. Answers with how many went, how many wait, and why. */
export async function deliverSession({ db, auth, send, from, id, now = Date.now() }) {
  const ref = db.doc(`sessionInvites/${id}`), sref = db.doc(`sessions/${id}`);
  const [sdoc, idoc] = await Promise.all([sref.get(), ref.get()]);
  const s = sdoc.exists ? sdoc.data() : null, inv = idoc.exists ? idoc.data() : null;
  if (!inv && (s?.kind !== 'meeting' || !(s.guests?.length || s.gone?.length))) return { sent: 0, waiting: 0 };
  const facts = await factsOf(db, s, inv, now), shown = facts ?? inv?.facts ?? null, gone = !s || !!s.cancelled, isOff = allOff(s);
  if (facts?.wait) { await ref.set({ sessionId: id, kind: s.kind, classId: s.classId ?? null, owner: s.owner, due: now }, { merge: true }); return { sent: 0, waiting: 0, why: 'link' }; } // its link is still being made
  // A meeting cancelled before this server knew it: what its guests were told is on the session.
  const f = shown ?? (s ? { title: line(s.title, 120) || 'Meeting', start: s.start, mins: s.mins, tz: zoneOf(s), repeat: s.repeat ?? null, weeks: s.weeks ?? 1, skip: s.skip ?? [], online: !!s.online, place: s.place ?? '', url: '', notes: null } : null);
  const fp = facts ? await print(facts) : '', older = facts && s.kind === 'meeting' && !inv?.told ? await olderPrint(s, facts) : null;
  const by = inv?.by ?? s?.owner ?? inv?.owner, me = await maySend(db, auth, by), ends = f ? endOf(f) : 0, past = ends !== null && ends < now;
  const known = new Set((inv?.told ?? s?.guests ?? []).filter((t) => t.h).map((t) => t.email));
  // A series ended after its last lesson: the times still to come are gone. Everyone who was told of them hears it, once.
  const before = inv?.facts ? endOf(inv.facts) : 0, cut = past && !!facts && isSeries(s) && known.size > 0 && (before === null || before >= now || !!inv.due), over = past && !cut;
  const want = facts && !over ? guestsOf(s, inv).filter((a) => !cut || known.has(a)) : [];
  const refused = me.why ? new Set() : await blocked(db, by, me.email, want.filter((a) => !known.has(a)));

  let jobs = [], seq = 0, why = me.why ?? '';
  const dayRef = db.doc(`sessionMailDays/${by}_${dayOf(now)}`);
  await db.runTransaction(async (tx) => {
    jobs = [];
    const [now1, day] = [await tx.get(ref), await tx.get(dayRef)];
    const d = now1.exists ? now1.data() : {};
    let told = (d.told ?? [...(s?.guests ?? []), ...(s?.gone ?? [])].filter((g) => g?.h).map((g) => ({ email: String(g.email).toLowerCase(), h: g.h === older ? fp : g.h, at: g.sent ?? now }))).map((t) => ({ ...t }));
    seq = Number(d.seq ?? s?.icsSeq ?? 0);
    const count = { fresh: Number(day.get('fresh') ?? 0), changes: Number(day.get('changes') ?? 0) };
    const leaving = told.filter((t) => !want.includes(t.email));
    // Never told, or the session is over: there is nothing to say, and the address goes.
    told = told.filter((t) => want.includes(t.email) || (t.h && !over && f && me.why !== 'account'));
    const changes = want.some((a) => told.some((t) => t.email === a && t.h && t.h !== fp && t.claim !== fp)) || leaving.some((t) => t.h && t.claim !== 'cancel');
    if (changes || (d.fp && fp && d.fp !== fp)) seq += 1;
    if (!me.why) {
      for (const a of want) {
        let t = told.find((x) => x.email === a);
        if (t?.h === fp || t?.claim === fp) continue;
        if (refused.has(a) && !t?.h) { why ||= 'person'; continue; }
        const k = t?.h ? 'changes' : 'fresh';
        if (count[k] >= (k === 'fresh' ? MOST_NEW : MOST_CHANGES)) { why ||= 'limit'; continue; }
        count[k] += 1;
        if (!t) told.push((t = { email: a }));
        jobs.push({ email: a, kind: t.h ? 'changed' : 'new', claim: fp });
        Object.assign(t, { claim: fp, claimAt: now });
      }
      for (const t of told.filter((x) => !want.includes(x.email) && x.claim !== 'cancel')) {
        if (count.changes >= MOST_CHANGES) { why ||= 'limit'; continue; }
        count.changes += 1;
        jobs.push({ email: t.email, kind: gone || isOff ? 'cancelled' : 'removed', claim: 'cancel' });
        Object.assign(t, { claim: 'cancel', claimAt: now });
      }
    }
    if (jobs.length) tx.set(dayRef, { by, ...count, expiresAt: new Date(now + 2 * DAY) });
    // A cancelled session put back is a newer invitation than its cancellation: its print is another one until then.
    // `due`: something is left to send. The other sender (scripts/mail.mjs) looks for it.
    tx.set(ref, { sessionId: id, kind: s?.kind ?? d.kind ?? 'class', classId: s?.classId ?? d.classId ?? null, owner: s?.owner ?? d.owner ?? by, told, seq, fp: fp || (isOff ? 'off' : d.fp) || '', facts: f, ends, due: jobs.length || (why && why !== 'person') ? now : null, why: why || null }, { merge: true });
  });

  const done = new Map(), queue = [...jobs];
  const address = fromOf(from, 'x').address, own = jobs.length ? await publishedEmails(db, [...new Set(jobs.map((j) => `session-${j.kind}`))]) : {};
  const work = async () => {
    for (let j = queue.shift(); j; j = queue.shift()) {
      try {
        const message = sessionEmail({ f, kind: j.kind, by: me.by, id, seq, to: j.email, address, now }, own[`session-${j.kind}`]);
        await send({ from: fromOf(from, me.by), to: { name: '', address: j.email }, ...message });
        done.set(j.email, 'sent');
      } catch (e) {
        done.set(j.email, notTaken(e) ? 'failed' : 'unsure');
        console.error('A calendar invitation did not go:', e?.code ?? 'unknown', done.get(j.email));
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, queue.length) }, work));

  const failed = [...done.values()].filter((x) => x === 'failed').length;
  let left = 0;
  await db.runTransaction(async (tx) => {
    const d = await tx.get(ref), sNow = s?.kind === 'meeting' ? await tx.get(sref) : null;
    if (!d.exists) return;
    const told = (d.get('told') ?? []).flatMap((t) => {
      const j = jobs.find((x) => x.email === t.email && x.claim === t.claim), how = j && done.get(t.email);
      if (!how) return [t];
      const { claim: _c, claimAt: _a, ...rest } = t;
      if (how === 'failed') return rest.h ? [rest] : [];
      if (j.claim === 'cancel') return []; // told, or perhaps told: the address goes either way
      return how === 'sent' ? [{ ...rest, h: fp, at: now }] : [t];
    });
    left = told.filter((t) => !want.includes(t.email)).length;
    tx.update(ref, { told, due: failed || (why && why !== 'person') ? now : null });
    // The meeting's card says who has been invited.
    if (sNow?.exists && !sNow.get('cancelled')) {
      const guests = (sNow.get('guests') ?? []).map((g) => { const t = told.find((x) => x.email === String(g.email).toLowerCase() && x.h); return { email: g.email, ...(g.name ? { name: g.name } : {}), ...(t ? { sent: t.at } : {}) }; });
      const patch = { guests, gone: [], hasGuests: guests.length > 0 && !over };
      if (JSON.stringify([sNow.get('guests') ?? [], sNow.get('gone') ?? [], !!sNow.get('hasGuests')]) !== JSON.stringify([guests, [], patch.hasGuests])) tx.update(sref, patch);
    }
  });
  // Nothing left of the session and nobody left to tell.
  if (gone && !left) await forgetSession(db, id, inv?.code, s);
  const tally = (x) => [...done.values()].filter((y) => y === x).length;
  return { sent: tally('sent'), waiting: want.length - want.filter((a) => done.get(a) === 'sent' || done.get(a) === 'unsure' || known.has(a)).length, ...(why ? { why } : {}), ...(refused.size ? { refused: [...refused] } : {}) };
}
async function forgetSession(db, id, code, s) {
  if (code) await db.doc(`visitorLinks/${code}`).delete();
  await db.doc(`sessionInvites/${id}`).delete();
  // A meeting made from this one has the same link for its guests.
  const shared = s?.guest ? (await db.collection('sessions').where('guest', '==', s.guest).get()).size > 1 : false;
  if (s?.cancelled) { if (s.guest && !shared) await db.doc(`callLinks/${s.guest}`).delete(); await db.doc(`sessions/${id}`).delete(); }
}

/** Everything still to send, for the job that runs beside the server's own sending. */
export async function deliverWaiting({ db, auth, send, from, now = Date.now(), after = 5 * 60000 }) {
  const due = (await db.collection('sessionInvites').where('due', '>', 0).get()).docs.filter((d) => d.get('due') <= now - after).map((d) => d.id);
  const meetings = (await db.collection('sessions').where('hasGuests', '==', true).get()).docs.map((d) => d.id);
  const tally = { sessions: 0, sent: 0, errors: 0 };
  for (const id of new Set([...due, ...meetings])) {
    try { await timesOnLink(db, (await db.doc(`sessions/${id}`).get()).get('guest')); const r = await deliverSession({ db, auth, send, from, id, now }); tally.sessions += 1; tally.sent += r.sent; }
    catch (e) { tally.errors += 1; console.error('Calendar invitations could not be checked', e?.code ?? 'unknown'); }
  }
  return tally;
}

/** Once a day: addresses go KEEP_DAYS after a session's last time, and a session nobody can find any more takes its link with it. */
export async function tidySessionInvitations({ db, now = Date.now() }) {
  const old = now - KEEP_DAYS * DAY;
  let cleared = 0;
  for (const d of (await db.collection('sessionInvites').where('ends', '<', old).get()).docs) {
    if (d.get('code')) await db.doc(`visitorLinks/${d.get('code')}`).delete();
    await d.ref.delete();
    cleared += 1;
  }
  // Codes made for a session that was never saved.
  for (const d of (await db.collection('visitorLinks').where('sessionId', '==', null).get()).docs) if (d.get('at') < now - 2 * DAY) await d.ref.delete();
  for (const d of (await db.collection('sessions').where('guests', '!=', []).get()).docs) {
    const ends = endOf(d.data());
    if (ends !== null && ends < old) { await d.ref.update({ guests: [], gone: [], hasGuests: false }); cleared += 1; }
  }
  return cleared;
}
