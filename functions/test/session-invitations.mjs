// Calendar invitations by email and the link to a class's video: who may, what goes, what a visitor is told, and when a
// link stops. Run in the Firestore emulator. The “mail server” here is a list. Nothing is sent.
import { classToDaily } from '../calls/classCall.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, setLogLevel, updateDoc, where } from 'firebase/firestore';
if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('A disposable Firestore emulator is required.');
const require = createRequire(new URL('../package.json', import.meta.url));
const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const projectId = process.env.INVITES_TEST_PROJECT || 'demo-material-email';
const db = getFirestore(initializeApp({ projectId }, 'invitations'));
const L = await import('../notifications/session-invitations-logic.js');
const V = await import('../learning/visitors-core.js');

setLogLevel('silent'); // every refusal below is asked for
const rules = await initializeTestEnvironment({ projectId, firestore: { rules: readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8') } });
await rules.clearFirestore();
const pass = (t) => console.log('ok  ' + t);
const put = (path, v) => db.doc(path).set(v), get = async (path) => (await db.doc(path).get()).data();
const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
let now = Date.UTC(2027, 0, 11, 9); // a Monday
const start = now + 2 * HOUR;
const people = { arda: {}, lena: {}, kofi: {}, unsure: { emailVerified: false }, mia: {} };
const auth = { getUser: async (uid) => { if (!people[uid]) throw Error('none'); return { email: `${uid}@example.com`, emailVerified: true, ...people[uid] }; } };
for (const uid of ['arda', 'lena', 'kofi', 'unsure']) await put(`users/${uid}`, { role: 'teacher', displayName: uid === 'arda' ? 'Arda Nur' : uid });
await put('users/mia', { role: 'learner', displayName: 'Mia Chan', classId: 'c1', learnerId: 'l-mia' });
await put('users/other', { role: 'learner', displayName: 'Zoe', classId: 'c9', learnerId: 'l-zoe', contactEmail: 'zoe@example.com' });
await put('classes/c1', { teacherId: 'arda', name: 'B1 Evening', status: 'active', classCode: 'AAA', video: { url: 'https://video.example/room-one', room: 'one' } });
await put('classes/c9', { teacherId: 'kofi', name: 'Other', status: 'active', classCode: 'BBB' });
await put('classes/c9/learners/l-zoe', { displayName: 'Zoe', authUid: 'other' });
const doc1 = (t) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: t }] }] });
const base = { owner: 'arda', ownerName: 'Arda Nur', kind: 'class', classId: 'c1', title: 'Lesson 4: secret title', start, mins: 60, tz: 'Europe/London', weeks: 1, online: true, video: { kind: 'eltsuite' }, notesDoc: doc1('Bring <b>paper</b>'), notes: 'Bring <b>paper</b>', at: now };
await put('sessions/s1', base);

let box = [], fail = null;
const send = async (m) => { if (fail) throw fail; box.push(m); };
const common = () => ({ db, auth, send, from: 'ELT Suite <hello@eltsuite.com>', now });
const save = (data, uid = 'arda', token = {}) => L.saveSessionInvitations({ ...common(), caller: uid ? { uid, token } : null, data: { id: 's1', open: true, guests: [], ...data } });
const deliver = (id = 's1') => L.deliverSession({ ...common(), id });
const refused = (p, code, words = /./) => assert.rejects(p, (e) => { assert.equal(e.code, code, e.message); assert.match(e.message, words); return true; });
const emptied = () => { const was = box; box = []; return was; };
const quiet = async (run) => { const c = console.error; console.error = () => {}; try { return await run(); } finally { console.error = c; } };
const to = (m) => m.to.address;

// ---------------------------------------------------------------- invitations
await refused(save({}, null), 'unauthenticated');
await refused(save({}, 'mia'), 'permission-denied');
await refused(save({}, 'lena'), 'permission-denied');
await refused(save({}, 'arda', { proxyBy: 'x' }), 'permission-denied');
await refused(save({ guests: ['not an email'] }), 'invalid-argument', /look like an email/);
await refused(save({ guests: Array.from({ length: L.MOST_PEOPLE + 1 }, (_, i) => `p${i}@example.org`) }), 'invalid-argument', /up to 30/);
assert.equal(await get('sessionInvites/s1'), undefined);
pass('Only the session’s teachers save who can join, with real addresses and a limit on people');

const { code: reserved } = await save({ do: 'code' });
assert.match(reserved, /^[a-z2-9]{4}(-[a-z2-9]{4}){3}$/);
const look = (code, uid) => V.visitorDoorFor({ db, uid, data: { do: 'look', code }, now });
assert.deepEqual(await look(reserved), { open: false });
await put('visitorLinks/aaaa-aaaa-aaaa-aaaa', { by: 'kofi', sessionId: null, at: now });
assert.notEqual((await save({ code: 'aaaa-aaaa-aaaa-aaaa' })).code, 'aaaa-aaaa-aaaa-aaaa', 'another teacher’s code isn’t taken');
await save({ open: false });
const { code: spare } = await save({ do: 'code' });
const first = await save({ code: spare, guests: ['Sam@Example.org', 'sam@example.org', { email: 'lena@example.org' }] });
assert.deepEqual([first.open, first.code, first.sent, first.waiting], [true, spare, 2, 0]);
let mails = emptied();
assert.deepEqual(mails.map(to).sort(), ['lena@example.org', 'sam@example.org']);
const m = mails[0];
assert.equal(m.from.name, 'Arda Nur via ELT Suite');
assert.match(m.text, /When: Monday 11 January, 11:00 to 12:00 \(Greenwich Mean Time\)/);
assert.ok(m.html.includes(`https://eltsuite.com/call/${spare}`) && m.text.includes(`https://eltsuite.com/call/${spare}`));
assert.equal(m.icalEvent.method, 'REQUEST'); assert.match(m.icalEvent.content, /DTSTART;TZID=Europe\/London:20270111T110000/);
const seqOf = (x) => Number(/SEQUENCE:(\d+)/.exec(x.icalEvent.content)[1]), seq = seqOf(m);
for (const whole of mails.map((x) => JSON.stringify(x))) assert.ok(!/paper|secret title|arda@example\.com/i.test(whole), 'no notes, lesson title or teacher’s address');
assert.ok(!JSON.stringify(mails[0]).includes(to(mails[1])), 'nobody sees who else was invited');
pass('Each person gets one email with the time zone, the link and a calendar file, and no notes unless they are shown');

await save({ guests: ['sam@example.org', 'lena@example.org'] }); await deliver(); await Promise.all([deliver(), deliver(), deliver()]);
assert.equal(emptied().length, 0);
pass('Saving again, or several senders at once, sends nothing twice');

await db.doc('sessions/s1').update({ showNotes: true });
await deliver(); mails = emptied();
assert.equal(mails.length, 2); assert.ok(mails[0].html.includes('Bring &lt;b&gt;paper&lt;/b&gt;')); assert.ok(!mails[0].html.includes('<b>paper'));
await db.doc('sessions/s1').update({ start: start + HOUR });
await Promise.all([deliver(), deliver()]); mails = emptied();
assert.equal(mails.length, 2); assert.match(mails[0].subject, /^Changed: B1 Evening/); assert.ok(seqOf(mails[0]) > seq, 'a calendar takes only a higher number as a change'); assert.match(mails[0].icalEvent.content, /UID:s1@eltsuite\.com/); assert.match(mails[0].icalEvent.content, /T120000/);
await db.doc('sessions/s1').update({ start });
await deliver(); emptied();
pass('Notes go only when the teacher shows them, as safe text; a new time sends one update to each person');

await save({ guests: ['sam@example.org'] }); mails = emptied();
assert.deepEqual(mails.map((x) => [to(x), x.icalEvent.method]), [['lena@example.org', 'CANCEL']]);
assert.ok(!mails[0].html.includes(`/call/${spare}`));
assert.ok(!JSON.stringify(await get('sessionInvites/s1')).includes('lena@example.org'));
pass('Somebody taken off is told, and their address is deleted');

// A mail server that says no is tried again; one that may have taken the email is not.
fail = Object.assign(Error('refused'), { code: 'EENVELOPE', responseCode: 550 });
await quiet(() => save({ guests: ['sam@example.org', 'no@example.org'] })); fail = null;
now += 6 * MIN; await L.deliverWaiting(common());
assert.deepEqual(emptied().map(to), ['no@example.org']);
fail = Object.assign(Error('gone quiet'), { code: 'ETIMEDOUT', command: 'DATA' });
await quiet(() => save({ guests: ['sam@example.org', 'no@example.org', 'maybe@example.org'] })); fail = null;
now += 6 * MIN; await L.deliverWaiting(common()); await deliver();
assert.equal(emptied().length, 0);
pass('A refused email is tried again, and one that may have gone is never sent twice');

const r = await save({ guests: ['sam@example.org', 'zoe@example.com'] });
assert.deepEqual(r.refused, ['zoe@example.com']);
assert.deepEqual(emptied().map((x) => [to(x), x.icalEvent.method]), [['no@example.org', 'CANCEL']], 'only the person taken off the list hears');
await put('sessions/u1', { ...base, owner: 'unsure', kind: 'meeting', classId: null, online: false, place: 'Room 4', title: 'Tea', guests: [{ email: 'sam@example.org' }] });
assert.equal((await deliver('u1')).why, 'verify');
await put('sessions/m1', { ...base, kind: 'meeting', classId: null, online: false, place: 'Room 4', title: 'Tea <i>x</i>', guests: [{ email: 'old@example.org' }] });
await put('accounts/arda', { suspended: true }); assert.equal((await deliver('m1')).why, 'account'); await db.doc('accounts/arda').delete();
assert.equal(emptied().length, 0);
await put(`sessionMailDays/arda_${new Date(now).toISOString().slice(0, 10)}`, { by: 'arda', fresh: L.MOST_NEW, changes: 0 });
assert.equal((await deliver('m1')).why, 'limit'); assert.equal(emptied().length, 0);
now += DAY - 5 * HOUR; // the next day: the meeting is over by then, so it moves too
await db.doc('sessions/m1').update({ start: now + HOUR }); await deliver('m1'); mails = emptied();
assert.equal(mails.length, 1); assert.ok(mails[0].html.includes('Room 4') && !mails[0].html.includes('<i>x') && !mails[0].html.includes('class="btn"'));
now = start - 2 * HOUR + 15 * MIN;
pass('No email from an account that isn’t confirmed or is paused, over the day’s limit, or to another teacher’s learner');

// ---------------------------------------------------------------- the door
await save({ guests: ['sam@example.org'] }); emptied();
const code = (await get('sessionInvites/s1')).code;
await db.doc('sessions/s1').update({ showNotes: false });
let d = await look(code);
assert.deepEqual(d, { open: true, info: { title: 'B1 Evening', teacher: 'Arda Nur', start, mins: 60, tz: 'Europe/London', on: false, here: 0, notes: null } });
await db.doc('sessions/s1').update({ showNotes: true });
assert.ok((await look(code)).info.notes);
assert.deepEqual([(await look(code, 'mia')).yours, (await look(code, 'arda')).yours, (await look(code, 'kofi')).yours], ['learner', 'teacher', undefined]);
pass('A visitor is told the class, time, teacher and shown notes, and nothing else; the class’s own people are sent to their lesson');

const door = (data) => V.visitorDoorFor({ db, uid: null, data: { code, ...data }, now });
const answer = (id, a, uid = 'arda') => V.answerVisitorFor({ db, caller: { uid, token: {} }, data: { id, to: a }, toDaily: async (classId) => { moves.push(classId); await classToDaily({ db, rtdb: noRtdb, classId, now }); }, now });
const moves = [], noRtdb = { ref: () => ({ set: async () => {} }) };
await refused(door({ do: 'come', name: '  ' }), 'invalid-argument');
const sam = await door({ do: 'come', name: 'Sam <Carter>' });
assert.equal(sam.state, 'waiting'); assert.ok(!('url' in sam));
const state = (p = sam) => door({ do: 'state', id: p.id, key: p.key });
assert.equal((await state()).state, 'waiting'); assert.ok(!('url' in (await state())));
assert.deepEqual(await state({ id: sam.id, key: 'a'.repeat(40) }), { open: false });
for (const uid of ['kofi', 'mia']) await refused(answer(sam.id, 'in', uid), 'permission-denied');
now = start + MIN;
await put('classes/c1/live/state', { teaching: true, updatedAt: new Date(now) });
await answer(sam.id, 'no'); assert.deepEqual([(await state()).state, 'url' in (await state())], ['no', false]);
await refused(answer(sam.id, 'in'), 'failed-precondition');
const again = await door({ do: 'come', name: 'Sam' });
await answer(again.id, 'in'); d = await state(again);
assert.deepEqual([d.state, d.url, d.info.on], ['in', 'https://video.example/room-one', true]);
assert.ok((await get('classes/c1')).video.visited);
assert.deepEqual(moves, []);
await answer(again.id, 'out'); assert.ok(!('url' in (await state(again))));
pass('Everyone waits; the room’s link goes only to somebody a teacher of the class let in, and stops with Remove');

// A class on our own tool: letting a visitor in moves the class's call to its Daily room first; Not now moves nothing.
await db.doc('classes/c1').update({ 'video.own': 'own:class-c1' });
await put('ownRooms/c1', { call: 'sit1' }); await put('ownCalls/sit1', { state: 'on', at: now, classId: 'c1' });
const third = await door({ do: 'come', name: 'Sam' });
await answer(third.id, 'in'); assert.deepEqual(moves, ['c1']);
assert.equal((await get('classes/c1')).video.own, null);
assert.equal((await get('ownCalls/sit1')).movedTo, 'https://video.example/room-one');
assert.equal((await state(third)).url, 'https://video.example/room-one');
await answer(third.id, 'out');
pass('A class on our own tool goes on in its Daily room when a visitor is let in, so everyone is together');

// What stops a link, each time with somebody inside.
const inside = async () => { const p = await door({ do: 'come', name: 'Ana' }); await answer(p.id, 'in'); assert.ok((await state(p)).url); return p; };
const stops = async (what, change, back) => {
  const p = await inside(); await change();
  const s = await state(p);
  assert.ok(!s.url && !s.open, what); assert.equal((await look(code)).open, false, what);
  await refused(answer((await db.collection('visitorPasses').get()).docs[0].id, 'in'), 'failed-precondition');
  await back(); assert.equal((await look(code)).open, true, what + ', put back');
};
const set = (path, a, b) => [() => db.doc(path).update(a), () => db.doc(path).update(b)];
await stops('cancelled', ...set('sessions/s1', { cancelled: true }, { cancelled: false }));
await stops('in person', ...set('sessions/s1', { online: false }, { online: true }));
await stops('another video service', ...set('sessions/s1', { video: { kind: 'meet', url: 'https://meet.example/x' } }, { video: { kind: 'eltsuite' } }));
await stops('class archived', ...set('classes/c1', { status: 'archived' }, { status: 'active' }));
await stops('class only', ...set('sessionInvites/s1', { open: false }, { open: true }));
await put('orgs/o1', { name: 'Harbour School', outside: 'org', teachers: { arda: { email: 'arda@example.com' } } });
await stops('the organisation', () => db.doc('classes/c1').update({ org: 'o1' }), () => db.doc('classes/c1').update({ org: null }));
await stops('time over', async () => { now = start + 60 * MIN + V.LATE + MIN; }, async () => { now = start + MIN; });
const p = await inside(); await put('classes/c1/live/state', { teaching: false, updatedAt: new Date(now) });
d = await state(p); assert.deepEqual([d.open, d.over], [false, true]);
await put('classes/c1/live/state', { teaching: true, updatedAt: new Date(now) });
pass('A link stops at once: cancelled, in person, another service, class closed, your class only, the organisation, or time over');

await db.doc('classes/c1').update({ org: 'o1' });
await refused(save({}), 'permission-denied', /Harbour School only allows/);
await put('orgs/o1', { name: 'Harbour School', teachers: {}, limits: { callMinutes: 10 }, usage: { callMinutes: 10 } });
const full = await door({ do: 'come', name: 'Ana' }); await refused(answer(full.id, 'in'), 'resource-exhausted', /call minutes/);
await db.doc('classes/c1').update({ org: null });
await save({ open: false }); assert.deepEqual(await look(code), { open: false }); assert.equal(await get(`visitorLinks/${code}`), undefined);
const next = await save({ open: true, guests: ['sam@example.org'] }); assert.notEqual(next.code, code); emptied();
for (let i = 0; i < V.MOST_WAITING; i++) await db.collection('visitorPasses').add({ classId: 'c1', sessionId: 's1', name: 'x', state: 'waiting', at: now - HOUR, seenAt: now, until: start });
await refused(V.visitorDoorFor({ db, data: { do: 'come', code: next.code, name: 'One more' }, now }), 'resource-exhausted');
pass('The organisation’s rules and call minutes hold, a link turned off never works again, and a door holds only so many');

// ---------------------------------------------------------------- who can read the records
const as = (uid) => (uid ? rules.authenticatedContext(uid, { email: `${uid}@example.com`, email_verified: true }) : rules.unauthenticatedContext()).firestore();
await assertSucceeds(getDoc(doc(as('arda'), 'sessionInvites/s1')));
await assertSucceeds(getDocs(query(collection(as('arda'), 'visitorPasses'), where('classId', '==', 'c1'))));
for (const uid of ['mia', 'kofi', null]) {
  await assertFails(getDoc(doc(as(uid), 'sessionInvites/s1')));
  await assertFails(getDocs(query(collection(as(uid), 'visitorPasses'), where('classId', '==', 'c1'))));
  await assertFails(getDoc(doc(as(uid), 'visitorPasses', sam.id)));
}
for (const uid of ['arda', 'mia', 'kofi', null]) {
  const f = as(uid);
  await assertFails(getDocs(collection(f, 'sessionInvites')));
  await assertFails(getDoc(doc(f, 'visitorLinks', next.code))); await assertFails(getDocs(collection(f, 'visitorLinks')));
  await assertFails(getDoc(doc(f, 'sessionMailDays/arda_2027-01-11')));
  await assertFails(updateDoc(doc(f, 'sessionInvites/s1'), { open: true })); await assertFails(setDoc(doc(f, 'sessionInvites/new'), { owner: uid, open: true }));
  await assertFails(updateDoc(doc(f, 'visitorPasses', sam.id), { state: 'in' })); await assertFails(setDoc(doc(f, 'visitorPasses/new'), { classId: 'c1', state: 'in' }));
  await assertFails(setDoc(doc(f, 'visitorLinks/x'), { by: uid, sessionId: 's1' })); await assertFails(deleteDoc(doc(f, 'sessionMailDays/arda_2027-01-11')));
}
pass('Only the class’s teachers read who was invited and who is waiting, and no browser writes any of it');

// ---------------------------------------------------------------- cancelled, moved and tidied
await db.doc('sessionMailDays/arda_2027-01-11').delete(); // the day's limit was used up above
await put('sessions/s2', { ...base, from: 's1', start: start + 7 * DAY });
assert.equal(await L.copyInvitations({ db, id: 's2' }), true); const copy = await get('sessionInvites/s2');
assert.ok(copy.open && copy.code !== next.code); await deliver('s2'); assert.equal(emptied().length, 1);
await db.doc('sessions/s2').delete(); await deliver('s2'); mails = emptied();
assert.deepEqual(mails.map((x) => [to(x), x.icalEvent.method]), [['sam@example.org', 'CANCEL']]); assert.match(mails[0].subject, /^Cancelled/);
assert.equal(await get('sessionInvites/s2'), undefined); assert.equal(await get(`visitorLinks/${copy.code}`), undefined);
pass('A deleted session tells the people invited, then their addresses and the link are gone');

// A series in two (src/lib/sessions.ts, changeFrom): the first part ends before today, the rest is a session of its own.
const then = now, weekly = { ...base, repeat: { freq: 'week', every: 1, days: [1], end: 'count', count: 12 }, skip: [] };
await put('sessions/w1', weekly); await save({ id: 'w1', guests: ['sam@example.org'] }); assert.equal(emptied().length, 1);
now = start + 16 * DAY;
await db.doc('sessions/w1').update({ repeat: { ...weekly.repeat, count: 3 } });
await put('sessions/w2', { ...weekly, start: start + 22 * DAY, from: 'w1', repeat: { ...weekly.repeat, days: [2], count: 9 } });
await deliver('w1'); await L.copyInvitations({ db, id: 'w2' }); await deliver('w2'); mails = emptied();
assert.deepEqual(mails.map((x) => [to(x), x.icalEvent.method]), [['sam@example.org', 'REQUEST'], ['sam@example.org', 'REQUEST']]);
assert.match(mails[0].text, /has ended this lesson\. The time below was the last one/); assert.match(mails[0].text, /When: Monday 25 January, 11:00/); assert.match(mails[0].icalEvent.content, /UID:w1@[\s\S]*COUNT=3/); assert.ok(!mails[0].text.includes('Join the lesson'));
assert.match(mails[1].subject, /^Invitation/); assert.match(mails[1].icalEvent.content, /UID:w2@[\s\S]*COUNT=9/);
await deliver('w1'); await deliver('w2'); assert.equal(emptied().length, 0, 'nobody is told twice');
// The mail server is down: it goes the next time.
await put('sessions/w3', { ...weekly, start: start + 14 * DAY }); await save({ id: 'w3', guests: ['sam@example.org'] }); emptied();
await db.doc('sessions/w3').update({ repeat: { ...weekly.repeat, count: 1 } });
fail = Object.assign(Error('down'), { code: 'ECONNECTION' }); await quiet(() => deliver('w3')); fail = null; assert.equal(emptied().length, 0);
await deliver('w3'); assert.equal(emptied().length, 1); await deliver('w3'); assert.equal(emptied().length, 0);
// Both parts of a meeting have one guest link: it stays while one of them is left.
const met = { ...weekly, kind: 'meeting', classId: null, guest: 'together', guests: [{ email: 'sam@example.org' }], start: start + 21 * DAY };
await put('callLinks/together', { by: 'arda' }); await put('sessions/g1', met); await put('sessions/g2', { ...met, start: met.start + HOUR, from: 'g1' });
// The link's page says when to come: the times of both, kept right when one moves or goes, and nothing about who is coming.
await L.timesOnLink(db, 'together'); let on = (await get('callLinks/together')).when; assert.deepEqual(on.map((w) => w.start), [met.start, met.start + HOUR]); assert.ok(on.every((w) => w.mins === 60 && Object.keys(w).every((k) => ['start', 'mins', 'tz', 'repeat', 'weeks', 'skip'].includes(k))));
await db.doc('sessions/g1').update({ start: met.start - HOUR }); await L.timesOnLink(db, 'together'); assert.equal((await get('callLinks/together')).when[0].start, met.start - HOUR); await db.doc('sessions/g1').update({ start: met.start }); await L.timesOnLink(db, 'nolink2'); await L.timesOnLink(db, undefined);
await deliver('g1'); await deliver('g2');
await db.doc('sessions/g2').update({ cancelled: now }); await deliver('g2'); assert.equal(await get('sessions/g2'), undefined); assert.ok(await get('callLinks/together'));
await db.doc('sessions/g1').update({ cancelled: now }); await deliver('g1'); assert.equal(await get('callLinks/together'), undefined);
emptied(); now = then;
pass('A series that ends early tells everyone once, and the rest of it is a new invitation');

{
// Cancelled in the calendar, and put back (src/lib/sessions.ts, cancelTimes): the times are in `skip`, and `off` says why.
await put('sessions/x1', { ...weekly, start: start + 7 * DAY }); await save({ id: 'x1', guests: ['sam@example.org'] }); emptied();
await db.doc('sessions/x1').update({ skip: [1, 2], off: [{ weeks: [1, 2], name: 'Spring holiday' }] }); await deliver('x1'); mails = emptied();
assert.equal(mails.length, 1); assert.match(mails[0].subject, /^Changed/); assert.match(mails[0].text, /Cancelled: Mon,? 25 January \(Spring holiday\), Mon,? 1 February \(Spring holiday\)/); assert.match(mails[0].icalEvent.content, /EXDATE/);
// From the third on: the series they see ends there.
await db.doc('sessions/x1').update({ skip: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11], off: [{ weeks: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11] }] }); await deliver('x1'); mails = emptied();
assert.match(mails[0].icalEvent.content, /COUNT=2/); assert.ok(!/EXDATE/.test(mails[0].icalEvent.content));
// One lesson alone: it is cancelled for them, its link opens nothing, and it is a new invitation when it is on again.
await put('sessions/x2', { ...base, start: start + 7 * DAY }); await save({ id: 'x2', open: true, guests: ['sam@example.org'] }); const asked = emptied()[0], orderOf = (x) => Number(/SEQUENCE:(\d+)/.exec(x.icalEvent.content)[1]), link = (await get('sessionInvites/x2')).code;
await db.doc('sessions/x2').update({ skip: [0], off: [{ weeks: [0] }] }); await deliver('x2'); mails = emptied();
assert.deepEqual(mails.map((x) => [to(x), x.icalEvent.method]), [['sam@example.org', 'CANCEL']]); assert.match(mails[0].subject, /^Cancelled/); assert.match(mails[0].text, /has cancelled this lesson/);
await deliver('x2'); assert.equal(emptied().length, 0); assert.ok(await get('sessionInvites/x2')); assert.ok(await get('sessions/x2'), 'it can be put back');
assert.deepEqual(await V.visitorDoorFor({ db, now, data: { do: 'look', code: link } }), { open: false, over: true });
await db.doc('sessions/x2').update({ skip: [], off: [] }); await deliver('x2'); const anew = emptied();
assert.deepEqual(anew.map((x) => x.icalEvent.method), ['REQUEST']); assert.ok(orderOf(anew[0]) > orderOf(mails[0]) && orderOf(mails[0]) > orderOf(asked)); assert.ok((await V.visitorDoorFor({ db, now, data: { do: 'look', code: link } })).open);
for (const k of ['x1', 'x2']) { await db.doc(`sessions/${k}`).delete(); await deliver(k); } emptied();
}
pass('Cancelled lessons: the people invited are told which, and again when one is put back');

now = start + HOUR + (L.KEEP_DAYS - 1) * DAY; await L.tidySessionInvitations({ db, now }); assert.ok(await get('sessionInvites/s1'));
now += 2 * DAY; await L.tidySessionInvitations({ db, now }); await V.tidyVisitors({ db, now });
assert.equal(await get('sessionInvites/s1'), undefined); assert.equal(await get(`visitorLinks/${next.code}`), undefined); assert.deepEqual((await get('sessions/m1')).guests, []);
assert.equal((await db.collection('visitorPasses').get()).size, 0);
await put('sessions/s3', { ...base, repeat: { every: 1, days: [1] }, weeks: 0 });
assert.equal(emptied().length, 0);
pass('Addresses go 30 days after the last time, and visitors’ names a day after the lesson');
await rules.cleanup();
