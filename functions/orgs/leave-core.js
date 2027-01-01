import { HttpsError } from 'firebase-functions/v2/https';
import { FieldValue } from 'firebase-admin/firestore';
import { handOverDocuments } from '../collab/owner.js';
import { NO_TEACHER } from './no-teacher.js';
import { ownPlan } from '../payments/plans.js';
import { endCoversOf } from '../learning/covers.js';

// A teacher leaves an organisation: an admin or a super admin removes them, a super admin moves them to another one, or
// they say yes to another one's invitation. They leave its classes too. A class they were the teacher of goes to whoever
// was chosen, or to a co-teacher from the organisation; with nobody else there, it waits without a teacher
// (no-teacher.js) and the admins see it. Nothing is deleted, and a class that isn't the organisation's stays theirs.
//
// The place in the organisation goes first, in one write with a note of what is still to do: orgLeavers/{org}_{uid}. Then
// class by class. Every step can be done again, so a run that stopped half way is finished by the next one: whoever asks
// again, or organisationLeaver (index.js), which hears of the note and tries until it is done.

const OWNER = 'ardanurioglu@gmail.com';
const lower = (v) => String(v || '').trim().toLowerCase();
const validId = (v) => typeof v === 'string' && /^[A-Za-z0-9_-]{1,150}$/.test(v);
const fail = (code, message, details) => { throw new HttpsError(code, message, details); };
const emailKey = (email) => lower(email).replace(/\./g, ',');
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const nameIn = (org, uid) => String(org?.teachers?.[uid]?.name || org?.teachers?.[uid]?.email || '');
const read = async (db, path) => (await db.doc(path).get()).data();
const inTens = async (list, what) => { for (let i = 0; i < list.length; i += 10) await Promise.all(list.slice(i, i + 10).map(what)); };
/** Everything a transaction needs, in one read, and the only one it makes. A read that waits too long for another write is
 *  sent again by the library: the first read of a transaction starts afresh, but a second one asks again inside a
 *  transaction the database has already closed. */
const readOnce = async (tx, ...refs) => {
  const wanted = refs.filter(Boolean), found = await tx.getAll(...wanted);
  return refs.map((x) => (x ? found[wanted.indexOf(x)].data() : null));
};
const codeOf = (db, c) => (typeof c?.classCode === 'string' && c.classCode ? db.doc(`classCodes/${c.classCode}`) : null);
export const noteOf = (org, uid) => `orgLeavers/${org}_${uid}`;
const noteOfClass = (classId) => `orgLeavers/class_${classId}`;

/** Every way a teacher can be in a class. `invites` is by email. */
const placesIn = (c, uid, email) => c.teacherId === uid || !!c.coTeachers?.[uid] || !!c.teacherIds?.includes(uid) || !!c.lessonEditorIds?.includes(uid)
  || (!!email && (!!c.invites?.[emailKey(email)] || !!c.inviteEmails?.includes(lower(email))));
const isOpen = (c) => c.status !== 'session' && !c.session; // a lesson file taught live is the teacher's own, and goes by itself
const classesOf = async (db, org) => (await db.collection('classes').where('org', '==', org).get()).docs.filter((d) => isOpen(d.data()));
/** Co-teachers of the class who are in the organisation, in the order they came. `leaving`: who is going too. */
const helpersOf = (c, org, leaving) => [...new Set([...(c.teacherIds ?? []), ...Object.keys(c.coTeachers ?? {})])].filter((k) => c.coTeachers?.[k]?.role === 'co' && org?.teachers?.[k] && !leaving.includes(k));
const others = (org, leaving) => Object.keys(org?.teachers ?? {}).filter((k) => !leaving.includes(k));
/** Who takes a class over: whoever was chosen, or a co-teacher. Somebody who has left the organisation since can't. */
const nextFor = (c, org, note) => {
  const chosen = note.give?.[note.id];
  return chosen && ![note.uid, ...(note.also ?? [])].includes(chosen) && org?.teachers?.[chosen] ? chosen : helpersOf(c, org, [note.uid, ...(note.also ?? [])])[0] ?? NO_TEACHER;
};

async function whoAsks(db, auth) {
  if (!auth?.uid) fail('unauthenticated', 'Sign in first.');
  if (auth.token?.proxyBy) fail('permission-denied', 'Leave the preview account to change who is in an organisation.');
  const email = lower(auth.token?.email), account = await read(db, `accounts/${auth.uid}`);
  const above = !!email && (email === OWNER || (auth.token?.email_verified === true && !!(await read(db, `superAdmins/${email}`))));
  if (account?.suspended === true && !above) fail('permission-denied', 'This account is paused.');
  return { uid: auth.uid, email, above };
}
const runs = (me, org) => me.above || !!org?.adminEmails?.map(lower).includes(me.email);

/** What leaving means, before anything changes: the classes, who else teaches them and who could. */
async function plan(db, me, data) {
  const { org: orgId, uid } = data;
  if (!validId(orgId) || !validId(uid)) fail('invalid-argument', 'Choose a teacher.');
  const org = await read(db, `orgs/${orgId}`), leaving = [uid, ...(Array.isArray(data.also) ? data.also.filter(validId) : [])];
  if (!org || !(runs(me, org) || (uid === me.uid && org.teachers?.[uid]))) fail('permission-denied', 'Only an admin of the organisation can do this.');
  const [user, account] = await Promise.all([read(db, `users/${uid}`), read(db, `accounts/${uid}`)]);
  const email = lower(org.teachers?.[uid]?.email || user?.email);
  const all = (await classesOf(db, orgId)).filter((d) => placesIn(d.data(), uid, ''));
  const own = (await db.collection('classes').where('teacherId', '==', uid).get()).docs.filter((d) => isOpen(d.data()) && d.get('org') !== orgId && d.get('status') !== 'deleted');
  const folders = (await db.collection('sharedFolders').where('org', '==', orgId).get()).docs.filter((d) => d.get('owner') === uid);
  return {
    here: !!org.teachers?.[uid], admin: !!email && !!org.adminEmails?.map(lower).includes(email), usedBytes: Number(account?.usedBytes) || 0,
    classes: all.map((d) => {
      const c = d.data();
      return { id: d.id, name: String(c.name ?? ''), level: String(c.level ?? ''), status: c.status ?? 'active', learners: Number(c.learnerCount) || 0, owns: c.teacherId === uid, helpers: helpersOf(c, org, leaving).map((k) => ({ uid: k, name: nameIn(org, k) })) };
    }).sort((a, b) => a.name.localeCompare(b.name)),
    others: me.uid === uid && !runs(me, org) ? [] : others(org, leaving).map((k) => ({ uid: k, name: nameIn(org, k), title: String(org.teachers[k].title ?? '') })).sort((a, b) => a.name.localeCompare(b.name)),
    alone: !others(org, leaving).length, own: own.length, folders: folders.map((d) => String(d.get('name') ?? '')).sort((a, b) => a.localeCompare(b)),
  };
}

/** The first write: out of the organisation, into the next one if there is one, and the note of what is still to do. */
async function leave(db, me, data, now) {
  const { org: orgId, uid, to = null } = data, also = Array.isArray(data.also) ? data.also.filter(validId).slice(0, 200) : [], give = {};
  if (!validId(orgId) || !validId(uid) || (to !== null && !validId(to)) || to === orgId) fail('invalid-argument', 'Choose a teacher.');
  for (const [id, k] of Object.entries(data.give ?? {})) if (validId(id) && validId(k)) give[id] = k;
  const invite = uid === me.uid && validId(data.invite) ? data.invite : null, self = !!invite, ref = db.doc(noteOf(orgId, uid));
  if (to && !me.above && !invite) fail('permission-denied', 'Only ELT Suite can move a teacher to another organisation.');
  const [user, mine] = await Promise.all([read(db, `users/${uid}`), classesOf(db, orgId)]);
  await db.runTransaction(async (tx) => {
    const [org, note, next, asked, account] = await readOnce(tx, db.doc(`orgs/${orgId}`), ref, to && db.doc(`orgs/${to}`), invite && db.doc(`orgInvites/${invite}`), db.doc(`accounts/${uid}`));
    if (!org || !(self || runs(me, org))) fail('permission-denied', 'Only an admin of the organisation can do this.');
    // Already gone: two admins at once, or somebody asking again. What is left to do goes on, with the first one's choices.
    if (!org.teachers?.[uid]) { if (!note) fail('not-found', 'This teacher isn’t in the organisation any more.'); return; }
    if (to && !next) fail('not-found', 'We couldn’t find that organisation. It may have been deleted.');
    const there = org.teachers[uid], email = lower(there.email || user?.email), admins = org.adminEmails ?? [], admin = !!email && admins.map(lower).includes(email);
    if (admin && !me.above && !self) fail('failed-precondition', 'This teacher is an admin of the organisation. Ask ELT Suite to remove them.');
    if (admin && self && !me.above && admins.length < 2) fail('failed-precondition', 'You’re the only admin of this organisation. Choose another admin first.');
    if (invite && !(asked?.status === 'pending' && asked.org === to && lower(asked.email) === me.email)) fail('failed-precondition', 'This invitation isn’t open any more. Ask for a new one.');
    const most = next?.limits?.teachers;
    if (invite && typeof most === 'number' && most >= 0 && !next.teachers?.[uid] && Object.keys(next.teachers ?? {}).length >= most) fail('resource-exhausted', `${next.name} has reached its limit of teachers. Ask its admin about it.`);
    // Whoever removes a teacher says who takes over a class with nobody else. Classes made since their window opened count too.
    if (!self && others(org, [uid, ...also]).length) {
      const waiting = mine.filter((d) => d.get('teacherId') === uid && nextFor(d.data(), org, { uid, also, give, id: d.id }) === NO_TEACHER);
      if (waiting.length) fail('failed-precondition', 'Choose who takes over each class first.', { classes: waiting.map((d) => d.id) });
    }
    const name = String(there.name || user?.displayName || email || 'A teacher').slice(0, 80), by = String(org.teachers[me.uid]?.name || (self ? name : '') || data.byName || me.email).slice(0, 80);
    tx.update(db.doc(`orgs/${orgId}`), { [`teachers.${uid}`]: FieldValue.delete(), ...(admin ? { adminEmails: admins.filter((e) => lower(e) !== email) } : {}) });
    if (next) {
      const joinsAsAdmin = invite ? asked.admin === true : admin;
      tx.update(db.doc(`orgs/${to}`), {
        [`teachers.${uid}`]: { ...(next.teachers?.[uid] ?? {}), name, email, ...(invite ? { invite, ...(asked.title ? { title: asked.title } : {}) } : {}) },
        ...(joinsAsAdmin && email && !next.adminEmails?.map(lower).includes(email) ? { adminEmails: [...(next.adminEmails ?? []), email] } : {}),
      });
    }
    // Out of an organisation, its plan and space stay with it. A plan the teacher pays for themselves is theirs.
    tx.set(db.doc(`accounts/${uid}`), next ? { org: to, ...(invite ? { invite } : { plan: next.plan ?? 'school', limitGb: next.limitGb ?? 50 }) } : { org: null, ...ownPlan(account), limitGb: FieldValue.delete() }, { merge: true });
    if (invite) tx.update(db.doc(`orgInvites/${invite}`), { status: 'accepted', uid, answeredAt: now });
    // Said to them once, on their next visit (src/components/NoticeToasts.tsx). A teacher who moved, or chose to go, knows.
    if (!self && !to) tx.set(db.doc(`reportNews/left_${orgId}_${uid}`), { to: uid, kind: 'left', school: String(org.name ?? '').slice(0, 120), at: now });
    tx.set(ref, { org: orgId, uid, name, email, to, self, by: me.uid, byName: by, at: now, run: now, also, give, classes: note?.state === 'going' ? note.classes : {}, state: 'going' });
    tx.set(db.doc(`orgs/${orgId}/log/leaver_${uid}_${now}`), { by: me.uid, byName: by, at: now, what: self ? 'Left the organisation' : to ? 'Moved a teacher to another organisation' : 'Removed a teacher', detail: name });
  });
  return ref.path;
}

/** An admin gives a class that has no teacher to one of the organisation's teachers. */
async function giveClass(db, me, data, now) {
  const { org: orgId, classId, to } = data;
  if (![orgId, classId, to].every(validId)) fail('invalid-argument', 'Choose a teacher.');
  const ref = db.doc(noteOfClass(classId)), at = db.doc(`classes/${classId}`);
  const org = await read(db, `orgs/${orgId}`);
  if (!runs(me, org)) fail('permission-denied', 'Only an admin of the organisation can do this.');
  const seen = (await at.get()).data(), code = codeOf(db, seen);
  if (seen?.org !== orgId) fail('permission-denied', 'This class isn’t in the organisation.');
  await handOverDocuments(db, data.rtdb, classId, NO_TEACHER, to);
  await db.runTransaction(async (tx) => {
    const [c, now2, before, kept] = await readOnce(tx, at, db.doc(`orgs/${orgId}`), ref, code);
    if (!c || c.org !== orgId || !runs(me, now2)) fail('permission-denied', 'This class isn’t in the organisation.');
    if (c.teacherId === to && before?.state === 'going') return;
    if (c.teacherId !== NO_TEACHER) fail('failed-precondition', c.teacherId === to ? `${nameIn(now2, to)} already teaches this class.` : 'Another admin has just given this class a teacher.');
    if (!now2.teachers?.[to]) fail('failed-precondition', 'This teacher isn’t in the organisation any more. Choose another one.');
    if (c.classCode !== seen.classCode) fail('aborted', 'This class has just been changed. Try again.');
    takeOver(tx, at, c, code, kept, NO_TEACHER, to, now2);
    tx.set(ref, { org: orgId, uid: NO_TEACHER, name: '', email: '', by: me.uid, at: now, run: now, one: true, give: {}, classes: { [classId]: { to, name: String(c.name ?? ''), owned: true, state: 'moved' } }, state: 'going' });
    tx.set(db.doc(`orgs/${orgId}/log/class_${classId}_${now}`), { by: me.uid, byName: String(now2.teachers?.[me.uid]?.name || data.byName || me.email).slice(0, 80), at: now, what: 'Gave a class a teacher', detail: `${c.name}: ${nameIn(now2, to)}`.slice(0, 400) });
  });
  return ref.path;
}

/** The class's teacher changes, in the class and in its code (`kept` is what the code says now). It only writes. */
function takeOver(tx, at, c, code, kept, from, to, org, more = {}) {
  const drop = (k) => k !== from && k !== to, email = lower(org?.teachers?.[to]?.email), { [emailKey(email) || '-']: _asked, ...invites } = more.invites ?? c.invites ?? {};
  tx.update(at, {
    ...more, teacherId: to, teacherName: to === NO_TEACHER ? FieldValue.delete() : nameIn(org, to),
    coTeachers: Object.fromEntries(Object.entries(c.coTeachers ?? {}).filter(([k]) => drop(k))), teacherIds: (c.teacherIds ?? []).filter(drop),
    ...(c.invites ? { invites } : {}), ...(c.inviteEmails ? { inviteEmails: (more.inviteEmails ?? c.inviteEmails).filter((e) => lower(e) !== email) } : {}),
  });
  if (kept && kept.classId === at.path.split('/').pop()) tx.update(code, { teacherId: to });
}

/** One class: the teacher who leaves is out of it, in one write, with who has it now in the note. */
async function leaveClass(db, rtdb, ref, note, classId) {
  const at = db.doc(`classes/${classId}`), state = db.doc(`classes/${classId}/live/state`);
  // Lessons shared with them one by one, first: after the class itself, a run that stopped here would leave these open.
  await inTens((await at.collection('items').get()).docs.filter((d) => d.data().editors?.[note.uid]), (d) => d.ref.update({ [`editors.${note.uid}`]: FieldValue.delete() }));
  for (let tries = 0; tries < 5; tries += 1) {
    const [c, org] = [(await at.get()).data(), await read(db, `orgs/${note.org}`)];
    if (!c || c.org !== note.org) return;
    const expected = c.teacherId === note.uid ? nextFor(c, org, { ...note, id: classId }) : null;
    // The class's shared documents know who has the class before it changes hands, so nobody loses one in between.
    if (expected) await handOverDocuments(db, rtdb, classId, note.uid, expected);
    const code = codeOf(db, c), done = await db.runTransaction(async (tx) => {
      const [now, school, live, kept] = await readOnce(tx, at, db.doc(`orgs/${note.org}`), state, code);
      if (!now || now.org !== note.org || !placesIn(now, note.uid, note.email) || school?.teachers?.[note.uid]) return true;
      const owned = now.teacherId === note.uid, to = owned ? nextFor(now, school, { ...note, id: classId }) : null;
      if (owned && (to !== expected || now.classCode !== c.classCode)) return false; // somebody else has just changed the class or the organisation: look again
      const key = emailKey(note.email), { [key || '-']: _mine, ...invites } = now.invites ?? {}, without = {
        ...(now.lessonEditorIds?.includes(note.uid) ? { lessonEditorIds: now.lessonEditorIds.filter((k) => k !== note.uid) } : {}),
        ...(now.invites?.[key] ? { invites } : {}), ...(now.inviteEmails?.includes(note.email) ? { inviteEmails: now.inviteEmails.filter((e) => e !== note.email) } : {}),
      };
      // The lesson they are teaching ends, and any lesson in a class that has nobody to teach it now.
      const ends = live?.teaching === true && (live.teacherUid ? live.teacherUid === note.uid : owned || to === NO_TEACHER);
      if (owned) takeOver(tx, at, now, code, kept, note.uid, to, school, without);
      else tx.update(at, {
        ...without, ...(now.coTeachers?.[note.uid] ? { coTeachers: Object.fromEntries(Object.entries(now.coTeachers).filter(([k]) => k !== note.uid)) } : {}),
        ...(now.teacherIds?.includes(note.uid) ? { teacherIds: now.teacherIds.filter((k) => k !== note.uid) } : {}),
      });
      if (ends) tx.update(state, { teaching: false, sync: false, board: null, notebook: null, groupsOn: null, compare: null, video: null, timer: null, updatedAt: FieldValue.serverTimestamp() });
      tx.update(ref, { [`classes.${classId}`]: { name: String(now.name ?? ''), owned, to, ended: ends, state: 'moved' } });
      return true;
    });
    if (done) return;
  }
  throw new Error('The class kept changing. The next run tries again.');
}

/** What goes with the class: live tools, shared documents, the timetable, call history, games and lessons shared one by one. */
export async function follow(db, tools, note, classId, went) {
  const cls = db.doc(`classes/${classId}`), from = note.uid, to = went.to ?? null;
  if ((await cls.get()).exists) await tools.access?.(classId);
  if (went.ended) { for (const part of ['groupRooms', 'ready']) await inTens((await cls.collection(part).get()).docs, (d) => d.ref.delete()); }
  if (from !== NO_TEACHER) {
    await tools.call?.({ classId, uid: from, name: note.name, ended: went.ended });
  }
  // What was theirs in the class is the class's teacher's now, also when they were a co-teacher.
  const heir = to ?? (await cls.get()).data()?.teacherId ?? NO_TEACHER;
  for (const d of (await db.collection('sessions').where('classId', '==', classId).get()).docs) {
    const s = d.data(), patch = { ...(s.owner === from ? { owner: heir } : {}), ...(s.attendees?.includes(from) ? { attendees: s.attendees.filter((k) => k !== from) } : {}) };
    if (Object.keys(patch).length) await d.ref.update(patch);
  }
  for (const d of (await db.collection('callLogs').where('classId', '==', classId).get()).docs) {
    const readers = d.data().readers ?? [], next = [...new Set([...readers.filter((k) => k !== from), ...(to && to !== NO_TEACHER ? [to] : [])])];
    if (!same(readers, next)) await d.ref.update({ readers: next });
  }
  // A game's link and its results go with the class, so a code printed on a worksheet goes on working.
  for (const d of (await db.collection('miniShares').where('classId', '==', classId).get()).docs) {
    if (d.data().owner !== from) continue;
    for (const play of (await db.collection('miniPlays').where('share', '==', d.id).get()).docs) if (play.data().owner === from) await play.ref.update({ owner: heir });
    await d.ref.update({ owner: heir });
  }
  for (const d of (await db.collection('quizRuns').where('classId', '==', classId).get()).docs) if (d.data().owner === from) await d.ref.update({ owner: heir });
}

/** The library: out of every folder of the organisation, and of the files in it. Folders they made themselves hold files of
 *  their own account, so those stay as they are. */
async function leaveLibrary(db, note) {
  const out = async (d) => {
    const { [note.uid]: mine, ...members } = d.data().members ?? {}, ids = d.data().memberIds ?? [];
    if (mine || ids.includes(note.uid)) await d.ref.update({ members, memberIds: ids.filter((k) => k !== note.uid) });
  };
  for (const folder of (await db.collection('sharedFolders').where('org', '==', note.org).get()).docs) {
    await inTens((await db.collection('sharedDocs').where('folder', '==', folder.id).get()).docs, out);
    await out(folder);
  }
}
async function takeBackInvitations(db, note) {
  if (!note.email) return;
  await inTens((await db.collection('orgInvites').where('org', '==', note.org).get()).docs.filter((d) => d.data().status === 'pending' && lower(d.data().email) === note.email), (d) => d.ref.delete());
  await inTens((await db.collection('inviteCodes').where('org', '==', note.org).get()).docs.filter((d) => lower(d.data().email) === note.email && !d.data().off), (d) => d.ref.update({ off: true }));
}

/** Does what a note still asks for, from wherever it stopped. Two of these at once come to the same. */
export async function finishLeaving(place, path) {
  const { db, rtdb, tools = {} } = place;
  const ref = db.doc(path), first = (await ref.get()).data();
  if (!first || first.state === 'done') return first ?? null;
  const back = async () => !first.one && !!(await read(db, `orgs/${first.org}`))?.teachers?.[first.uid]; // asked back meanwhile: what they are given now stays
  if (!first.one) {
    await endCoversOf(place, { uid: first.uid, org: first.org });
    // The classes first, all of them, so they are closed to the teacher before anything slower; then what goes with each.
    for (const d of (await classesOf(db, first.org)).filter((x) => placesIn(x.data(), first.uid, first.email))) await leaveClass(db, rtdb, ref, first, d.id);
    if (!(await back())) { await takeBackInvitations(db, first); await leaveLibrary(db, first); }
  }
  for (const [classId, went] of Object.entries((await ref.get()).data()?.classes ?? {})) {
    if (went.state === 'done') continue;
    await follow(db, tools, first, classId, went);
    await ref.update({ [`classes.${classId}.state`]: 'done' });
  }
  return db.runTransaction(async (tx) => {
    const [note] = await readOnce(tx, ref);
    if (!note || note.run !== first.run || note.state === 'done') return note ?? null; // a newer note is somebody else's to finish
    const needs = Object.values(note.classes ?? {}).filter((x) => x.to === NO_TEACHER).map((x) => x.name);
    const end = { state: 'done', doneAt: Date.now(), needs, email: FieldValue.delete(), ...(note.self && needs.length ? { tell: 'waiting' } : {}) };
    tx.update(ref, end);
    return { ...note, state: 'done', needs };
  });
}

const said = (note) => ({ done: note?.state === 'done', classes: Object.keys(note?.classes ?? {}).length, needs: note?.needs ?? [] });

/** plan, leave (also with `to`, and with an `invite` when it is the teacher's own answer) and give a class a teacher. */
export async function organisationTeacherService(at, auth, data, now = Date.now()) {
  const { db } = at, me = await whoAsks(db, auth);
  if (data?.action === 'plan') return plan(db, me, data);
  const path = data?.action === 'leave' ? await leave(db, me, data, now) : data?.action === 'give' ? await giveClass(db, me, { ...data, rtdb: at.rtdb }, now) : fail('invalid-argument', 'Choose what to do.');
  // They are out of the organisation by now. If the rest stops, the note finishes it.
  try { return said(await finishLeaving(at, path)); } catch (e) {
    console.error('Leaving an organisation stopped half way. It goes on by itself.', path, String(e?.message ?? e));
    return { done: false, classes: 0, needs: [] };
  }
}
