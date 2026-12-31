// Reports: somebody tells the people who look after their school about a message, a person, a post or a call. The page
// says only which one. The copy is read here, from the database, with the two messages before it, and it is the one
// thing that stays when the message itself goes. Closed reports are deleted after REPORT_DAYS, unless somebody keeps one.
//   reports/{id}              the report. org: the organisation whose admins read it. teachers: the class's teachers, who read a report about a
//                             learner. suite: the ELT Suite team reads it.
//                             log: what was done, by whom and when, with the note asked for when it is closed. closedAt is what
//                             the ninety days count from: empty while the report is open or kept (closedOn says when it was closed).
//                             copy: a line that was deleted or changed before the report has `was` ('deleted', 'changed' or 'taken') and wasAt, from
//                             the copies our server keeps for thirty days (functions/messaging/kept.js).
//   reports/{id}/media/{n}    the pictures, sounds and files of those messages
//   reportNews/{id}           a short notice for one person: how their report ended, or that a class has one
//   writingStops/{person}     until when somebody can't write in chats, class discussions and boards
import { HttpsError } from 'firebase-functions/v2/https';

import { isKey } from './pairs.js';
import { NO_TEACHER } from '../orgs/no-teacher.js';
import { classOfLearner, isSuper, lower, orgOf, OWNER, teachersOf, whoIs } from './people.js';
import { profileOf } from '../messaging/class-rules.js';
import { clearCopiesBy, copiesOf, keepBefore, picturesIn } from '../messaging/kept.js';
import { inChatNow } from '../learning/cover-rules.js';

export const REPORT_DAYS = 90;
export const REASONS = ['unkind', 'rude', 'private', 'meet', 'worried', 'other'];
export const KINDS = ['message', 'person', 'post', 'board', 'call'];
export const STOP_DAYS = [1, 7, 30];
export const ANSWER_WITHIN = 24 * 3600e3;
const A_DAY = 20, DAY = 24 * 3600e3, MOST_PICTURES = 3, MOST_COPIES = 20;
const words = (v, most) => String(v ?? '').trim().slice(0, most);
const no = (code, message, details) => { throw new HttpsError(code, message, details); };
const NOT_FOUND = 'We couldn’t find that. Open the page again and try once more.';

const line = (d, target = false) => ({
  by: String(d.by ?? d.byUid ?? ''), name: words(d.name ?? d.byName, 120), at: Number(d.at?.toMillis?.() ?? d.at ?? 0) || 0, text: words(d.text ?? [d.title, d.body].filter(Boolean).join('\n'), 4000),
  ...(d.voice ? { voice: { secs: Number(d.voice.secs) || 0 } } : {}), ...(d.share || d.file ? { with: words(d.share?.title ?? d.file?.title, 200) } : {}),
  ...(d.deleted ? { deleted: true } : {}), ...(target ? { target: true } : {}),
  ...(d.copy ? { was: d.copy.taken ? 'taken' : d.copy.gone ? 'deleted' : 'changed', wasAt: Number(d.copy.at?.toMillis?.() ?? d.copy.at) || 0 } : {}),
});
/** What a line of a chat brings with it, to be copied into the report. */
const mediaOf = (d) => ({ voice: d.voice, att: d.att, pictures: picturesIn(d.content).slice(0, MOST_PICTURES), gifs: picturesIn(d.content, [], true).slice(0, MOST_PICTURES) });
const chatOf = async (db, me, id) => {
  if (!isKey(id)) no('invalid-argument', 'Choose what to report.');
  const c = await db.doc(`chats/${id}`).get();
  if (!c.exists || !inChatNow(c.data(), me.key)) no('permission-denied', NOT_FOUND);
  return c;
};
/** A class this person is in: its teachers and the learners who sign in to it. */
const classFor = async (db, me, id) => {
  if (!isKey(id)) no('invalid-argument', 'Choose what to report.');
  const c = await db.doc(`classes/${id}`).get();
  if (!c.exists || (me.role === 'learner' ? me.classId !== id : !teachersOf(c.data()).includes(me.uid))) no('permission-denied', NOT_FOUND);
  return c;
};
async function inClass(db, c, key) {
  if (teachersOf(c.data()).includes(key)) return { key, role: 'teacher', name: words(c.get('teacherId') === key ? c.get('teacherName') : c.get('coTeachers')?.[key]?.name ?? c.get('coverTeachers')?.[key]?.name, 120) };
  const l = await db.doc(`classes/${c.id}/learners/${key}`).get();
  return l.exists ? { key, role: 'learner', name: words(l.get('name'), 120), classId: c.id } : null;
}
const learnerKeyOf = async (db, d) => (d.teacher ? d.by ?? d.byUid : d.learnerId ?? (await db.doc(`users/${d.by ?? d.byUid}`).get()).get('learnerId') ?? d.by ?? d.byUid);

/** What was reported, read from the database: who it is about, where it was, and the copy. */
async function look(db, me, data) {
  const kind = data?.kind;
  if (kind === 'message') {
    const chat = await chatOf(db, me, data.chatId), ref = isKey(data.msgId) ? chat.ref.collection('msgs').doc(data.msgId) : null, m = ref && await ref.get();
    if (!m?.exists) no('not-found', NOT_FOUND);
    const d = m.data();
    if (d.by === me.key) no('invalid-argument', 'You can’t report your own message.');
    const before = (await chat.ref.collection('msgs').where('at', '<', d.at).orderBy('at', 'desc').limit(2).get()).docs.reverse();
    // What the message said before it was changed or deleted. One deleted before the report shows its last words, and so do the two before it.
    const last = async (x) => (x.get('deleted') === true ? (await copiesOf(chat.ref, { msg: x.id })).at(-1) : null) ?? x.data();
    const old = await copiesOf(chat.ref, { msg: m.id }), said = d.deleted === true ? old.pop() ?? d : d, first = await Promise.all(before.map(last));
    return {
      about: { key: d.by, name: words(d.name ?? chat.get('names')?.[d.by], 120), role: chat.get('roles')?.[d.by] ?? d.role ?? 'learner' },
      where: { chatId: chat.id, msgId: m.id, group: chat.get('kind') === 'group' }, classId: chat.get('classId') ?? null, copy: [...first.map((b) => line(b)), ...old.slice(-MOST_COPIES).map((x) => line(x)), line(said, true)], gone: d.deleted === true,
      media: { chat: chat.ref, of: [...first.map((b) => (b.copy ? mediaOf(b) : null)), ...old.slice(-MOST_COPIES).map(mediaOf), mediaOf(said)] },
    };
  }
  if (kind === 'post') {
    const c = await classFor(db, me, data.classId);
    if (!isKey(data.threadId) || (data.postId && !isKey(data.postId))) no('invalid-argument', 'Choose what to report.');
    const thread = await c.ref.collection('threads').doc(data.threadId).get(), post = data.postId ? await thread.ref.collection('posts').doc(data.postId).get() : thread;
    if (!thread.exists || !post.exists) no('not-found', NOT_FOUND);
    const d = post.data(), key = await learnerKeyOf(db, d);
    if (key === me.key) no('invalid-argument', 'You can’t report your own post.');
    if (me.role === 'learner' && (d.hidden || d.approved === false)) no('permission-denied', NOT_FOUND);
    const before = data.postId ? (await thread.ref.collection('posts').where('at', '<', d.at).orderBy('at', 'desc').limit(4).get()).docs.map((x) => x.data()).filter((x) => !x.hidden && x.approved !== false) : [];
    const opening = data.postId && before.length < 2 && !thread.get('hidden') ? [thread.data()] : [];
    return {
      about: { key, name: words(d.byName, 120), role: d.teacher ? 'teacher' : 'learner' }, where: { classId: c.id, threadId: thread.id, postId: data.postId || null }, classId: c.id,
      copy: [...opening, ...before.slice(0, 2).reverse()].slice(-2).map((x) => line(x)).concat(line(d, true)), mark: post.ref,
    };
  }
  if (kind === 'board') {
    const c = await classFor(db, me, data.classId);
    if (!isKey(data.boardId) || !isKey(data.postId)) no('invalid-argument', 'Choose what to report.');
    const posts = c.ref.collection('boards').doc(data.boardId).collection('posts'), post = await posts.doc(data.postId).get();
    if (!post.exists) no('not-found', NOT_FOUND);
    const d = post.data(), key = await learnerKeyOf(db, d);
    if (key === me.key) no('invalid-argument', 'You can’t report your own post.');
    const before = (await posts.where('at', '<', d.at).orderBy('at', 'desc').limit(2).get()).docs.reverse();
    // A board can hide its names from the class. Whoever reads the report sees whose post it is; the reporter isn't told.
    const who = d.teacher ? null : await db.doc(`classes/${c.id}/learners/${key}`).get();
    return { about: { key, name: words(d.byName || who?.get('name'), 120), role: d.teacher ? 'teacher' : 'learner' }, where: { classId: c.id, boardId: data.boardId, postId: post.id }, classId: c.id, copy: [...before.map((b) => line(b.data())), line(d, true)] };
  }
  if (kind === 'person' || kind === 'call') {
    const key = data.key;
    if (!isKey(key) || key === me.key) no('invalid-argument', 'Choose who to report.');
    const call = kind === 'call' ? { callAt: Number(data.at) || null } : {};
    if (data.chatId) {
      const chat = await chatOf(db, me, data.chatId);
      if (!chat.get('members').includes(key)) no('permission-denied', NOT_FOUND);
      // Somebody reported from a chat: what they deleted or changed there in the last thirty days comes with the report.
      const old = kind === 'person' ? (await copiesOf(chat.ref, { by: key })).slice(-MOST_COPIES) : [];
      return { about: { key, name: words(chat.get('names')?.[key], 120), role: chat.get('roles')?.[key] ?? 'teacher' }, where: { chatId: chat.id, group: chat.get('kind') === 'group', ...call }, classId: chat.get('classId') ?? null, copy: old.map((x) => line(x)), media: { chat: chat.ref, of: old.map(mediaOf) } };
    }
    if (data.classId) {
      const c = await classFor(db, me, data.classId), who = await inClass(db, c, key);
      if (!who) no('permission-denied', NOT_FOUND);
      return { about: { ...who, name: who.name || words(data.name, 120) }, where: { classId: c.id, ...call }, classId: c.id, copy: [] };
    }
    // A colleague: in the same organisation, or in one of the two lists.
    const [org, mine, theirs] = [me.org ? await db.doc(`orgs/${me.org}`).get() : null, await db.doc(`users/${me.uid}/colleagues/${key}`).get(), await db.doc(`users/${key}/colleagues/${me.uid}`).get()];
    if (me.role !== 'teacher' || !(org?.get('teachers')?.[key] || mine.exists || theirs.exists)) no('permission-denied', NOT_FOUND);
    return { about: { key, name: words(org?.get('teachers')?.[key]?.name || mine.get('name') || data.name, 120), role: 'teacher' }, where: { ...call }, classId: null, copy: [] };
  }
  return no('invalid-argument', 'Choose what to report.');
}

/** Whose admins read it. The ELT Suite team does when there is no organisation, when the person isn't in it, when they are
 *  one of its admins, or when nobody but the reporter could answer. `waits`: it comes from a class of theirs that has no
 *  teacher. Its admins look after that class, so they read it too, also about the teacher who left. */
export async function audience(db, me, about, email = '', waits = false) {
  const org = me.org ? await db.doc(`orgs/${me.org}`).get() : null;
  if (!org?.exists) return { org: null, orgName: '', suite: true };
  const name = words(org.get('name'), 120), theirs = await orgOf(db, about), admins = (org.get('adminEmails') ?? []).map(lower);
  const theirEmail = about.role === 'teacher' ? lower(org.get('teachers')?.[about.key]?.email ?? (await db.doc(`users/${about.key}`).get()).get('email')) : '';
  const outside = theirs !== me.org, admin = !!theirEmail && admins.includes(theirEmail);
  const others = admins.some((a) => a !== lower(email));
  if (waits && outside && !admin && others) return { org: me.org, orgName: name, suite: true };
  if (outside || admin || !others) return { org: null, orgName: name, suite: true };
  return { org: me.org, orgName: name, suite: false };
}

/** Copies what the lines bring with them, and gives each line what it has: pictures and gifs, a sound, a file. Of the reported
 *  message, the pictures and the sound stand on the report itself, as they always have. */
async function copyMedia(db, ref, media, copy) {
  if (!media) return {};
  const kept = ref.collection('media'), out = {}, done = new Map();
  // In the chat, or already where only our server reads.
  const take = async (id, as = id) => {
    if (done.has(as)) return done.get(as);
    let m = await media.chat.collection('media').doc(id).get();
    if (!m.exists) m = await media.chat.collection('keptMedia').doc(id).get();
    const data = m.get('data'), ok = typeof data === 'string';
    if (ok) await kept.doc(as).set({ data, type: String(m.get('type') ?? '') });
    done.set(as, ok);
    return ok;
  };
  const parts = async (id, n, as) => { const held = []; for (let k = 0; k < n; k++) if (await take(`${id}_p${k}`, `${as}_p${k}`)) held.push(`${as}_p${k}`); return held; };
  for (const [i, x] of media.of.entries()) {
    if (!x) continue;
    const l = copy[i], to = l.target ? out : l, pictures = [];
    for (const id of x.pictures) if (await take(id)) pictures.push(id);
    if (pictures.length) to.pictures = pictures;
    if (x.gifs.length) l.gifs = x.gifs;
    if (isKey(x.voice?.media)) {
      const held = await parts(x.voice.media, Math.min(4, Number(x.voice.parts) || 0), l.target ? 'voice' : x.voice.media);
      if (held.length) to[l.target ? 'voice' : 'sound'] = { secs: Number(x.voice.secs) || 0, parts: held };
    }
    if (isKey(x.att?.media)) {
      const n = Math.min(40, Number(x.att.parts) || 0), held = await parts(x.att.media, n, x.att.media);
      if (n && held.length === n) l.file = { name: words(x.att.name, 120), size: Number(x.att.size) || 0, parts: held };
    }
  }
  return out;
}

/** A class's teachers who read its reports: not those who only look on. */
const readersOf = (c) => teachersOf(c).filter((t) => t === c.teacherId || c.coTeachers?.[t]?.role !== 'viewer');

/** A teacher who has left a class, or now only looks on, no longer has its reports or its notices. `c`: the class now, or nothing. */
export async function reportsAfterChange(db, classId, was, c) {
  const now = readersOf(c), gone = readersOf(was).filter((t) => !now.includes(t));
  return gone.length ? reportsWithout(db, classId, gone) : 0;
}
/** Takes teachers off a class's reports. */
export async function reportsWithout(db, classId, gone) {
  const found = await db.collection('reports').where('readIn', '==', classId).get();
  for (const d of found.docs) {
    const left = d.get('teachers').filter((t) => !gone.includes(t));
    if (left.length < d.get('teachers').length) await d.ref.update({ teachers: left });
  }
  return found.size;
}

export async function sendReportFor(db, auth, data, now = Date.now()) {
  const me = await whoIs(db, auth);
  if (!KINDS.includes(data?.kind)) no('invalid-argument', 'Choose what to report.');
  // `who`: only asks who would read the report, for the line in the window before it is sent. Nothing is written.
  const asking = data.who === true;
  if (!asking && !REASONS.includes(data.reason)) no('invalid-argument', 'Choose what is wrong.');
  const seen = await look(db, me, data), { about } = seen;
  if (!isKey(about.key)) no('not-found', NOT_FOUND);
  about.classId = about.role === 'learner' ? about.classId ?? (await classOfLearner(db, about.key)) : null;
  // The same thing reported twice by one person is one report. A person or a call can be reported again another day.
  const what = [me.key, data.kind, about.key, ...Object.values(seen.where), ...(['person', 'call'].includes(data.kind) ? [new Date(now).toISOString().slice(0, 10)] : [])].join('|');
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(what)));
  const id = [...hash.slice(0, 12)].map((b) => b.toString(16).padStart(2, '0')).join(''), ref = db.doc(`reports/${id}`);
  const inside = seen.classId ?? me.classId, c = isKey(inside) ? await db.doc(`classes/${inside}`).get() : null;
  const to = await audience(db, me, about, auth.token?.email, c?.get('teacherId') === NO_TEACHER && c.get('org') === me.org), mine = me.classId && me.classId !== inside ? await db.doc(`classes/${me.classId}`).get() : c;
  // The class's teachers read a report about a learner. About one of them, they don't, and aren't told.
  const own = mine?.exists ? teachersOf(mine.data()) : [], teachers = own.includes(about.key) ? [] : readersOf(mine?.data()).filter((t) => t !== me.uid);
  const read = about.role === 'learner' ? teachers : [];
  const who = [...(read.length ? [me.role === 'learner' ? 'your teacher' : 'the class’s teachers'] : []), ...(to.org ? [to.orgName || 'your school'] : []), ...(to.suite ? ['the ELT Suite team'] : [])].join(' and '), done = { sent: true, to: who };
  if (asking) return { to: done.to, name: about.name, young: me.role === 'learner' && (mine?.get('lessonStyle') === 'young' || profileOf(mine)?.ageGroup === 'Young learners'), adults: me.role === 'learner' && profileOf(mine)?.ageGroup === 'Adults' };
  if ((await ref.get()).exists) return done;
  const day = new Date(now).toISOString().slice(0, 10), use = db.doc(`reportUse/${me.key}`);
  await db.runTransaction(async (tx) => {
    const u = await tx.get(use), n = u.get('day') === day ? Number(u.get('n')) : 0;
    if (n >= A_DAY) no('resource-exhausted', 'You’ve sent a lot of reports today. If you don’t feel safe, tell somebody you trust now.');
    tx.set(use, { day, n: n + 1 });
  });
  const held = await copyMedia(db, ref, seen.media, seen.copy);
  await ref.set({
    kind: data.kind, reason: data.reason, note: words(data.note, 500), at: now, status: 'open', result: null, closedAt: null, late: false,
    by: { key: me.key, name: words(me.role === 'learner' && me.classId ? (await db.doc(`classes/${me.classId}/learners/${me.key}`).get()).get('name') || me.name : me.name, 120), role: me.role, classId: me.classId },
    about, where: seen.where, classId: c?.exists ? c.id : null, className: words(c?.get('name'), 120), copy: seen.copy, gone: seen.gone === true, ...held, ...to, teachers: read, readIn: read.length ? mine.id : null, mail: 'waiting', tries: 0,
  });
  // A report they don't read (it is about a colleague): the class's teachers hear that there is one, and nothing else.
  if (!read.length) for (const t of teachers) await db.doc(`reportNews/${id}_${t}`).set({ to: t, kind: 'class', className: words(mine.get('name'), 120), school: to.org ? to.orgName : '', report: id, at: now });
  // In a discussion the teacher sees “Reported” on the post, as before: never who said so.
  if (seen.mark && !own.includes(about.key)) await seen.mark.update({ 'reported.someone': now }).catch(() => {});
  return done;
}

const TAKEN = { deleted: true, takenDown: true, text: '', content: null, key: {}, share: null, file: null, place: null, blocks: 0, voice: null, att: null };
/** A message goes for everyone in the chat. Its sender can't bring it back (takenDown in firestore.rules). */
export async function takeDownMessage(db, chatId, msgId) {
  const chat = db.doc(`chats/${chatId}`), ref = chat.collection('msgs').doc(msgId);
  return db.runTransaction(async (tx) => {
    const m = await tx.get(ref), c = await tx.get(chat);
    if (!m.exists || !c.exists) return false;
    tx.update(ref, { ...keepBefore(tx, c, m), ...Object.fromEntries(Object.entries(TAKEN).filter(([k]) => ['deleted', 'takenDown', 'text', 'content', 'blocks'].includes(k) || m.get(k) !== undefined)) });
    const last = c.get('last');
    tx.update(chat, { searchRev: Number(c.get('searchRev') ?? 0) + 1, ...(last?.id === msgId ? { last: { id: msgId, by: last.by, name: last.name, text: 'Message taken down', mentions: [], deleted: true } } : {}) });
    return true;
  });
}
async function takeDown(db, r) {
  const w = r.where;
  if (r.kind === 'message') return takeDownMessage(db, w.chatId, w.msgId);
  if (r.kind === 'board') { await db.doc(`classes/${w.classId}/boards/${w.boardId}/posts/${w.postId}`).delete(); return true; }
  if (r.kind !== 'post') no('failed-precondition', 'There is no message to take down in this report.');
  const thread = db.doc(`classes/${w.classId}/threads/${w.threadId}`), ref = w.postId ? thread.collection('posts').doc(w.postId) : thread, was = await ref.get();
  // Hidden from the class and emptied, so showing it again brings nothing back.
  if (was.exists) await ref.update({ hidden: true, takenDown: true, body: '', ...(w.postId ? {} : { title: 'Taken down' }) });
  return was.exists;
}

/** The class's teacher, an organisation's admin, or a super admin, does something about a report: takes the message down, stops
 *  the writer, closes it with a note, opens it again or keeps it. Taking down or stopping happens at once and doesn't close it. */
export async function answerReportFor(db, auth, data, now = Date.now()) {
  if (!auth?.uid || auth.token?.proxyBy) no('unauthenticated', 'Sign in with your own account.');
  if (!isKey(data?.id)) no('invalid-argument', 'Choose a report.');
  const ref = db.doc(`reports/${data.id}`), r = (await ref.get()).data();
  const org = r?.org ? await db.doc(`orgs/${r.org}`).get() : null;
  const asAdmin = !!r?.org && r.about.key !== auth.uid && (org.get('adminEmails') ?? []).map(lower).includes(lower(auth.token?.email));
  const asTeacher = !!r?.teachers?.includes(auth.uid) && readersOf((await db.doc(`classes/${r.readIn}`).get()).data()).includes(auth.uid);
  if (!r || !(asAdmin || asTeacher || (r.suite && await isSuper(db, auth.token)))) no('permission-denied', 'Only the people who read this report can answer it.');
  const by = { uid: auth.uid, name: words(auth.token?.name, 120), at: now }, action = data.action, done = action === 'down' || action === 'stop';
  if (action === 'stop' && !STOP_DAYS.includes(data.days)) no('invalid-argument', 'Choose for how long.');
  if (action === 'keep' && typeof data.on !== 'boolean') no('invalid-argument', 'Choose whether to keep it.');
  const note = action === 'close' ? words(data.note, 1000) : '', until = now + data.days * DAY, stop = db.doc(`writingStops/${r.about.key}`);
  // A page opened before the note was asked for says this instead of closing.
  if (action === 'close' && !note) no('failed-precondition', 'Say what you did, then close the report. If there is nowhere to write, open the page again.');
  if (action === 'down') await takeDown(db, r);
  if (action === 'stop') await db.runTransaction(async (tx) => { const was = await tx.get(stop); tx.set(stop, { until: Math.max(until, Number(was.get('until') ?? 0)), at: now, from: asTeacher ? 'your teacher' : r.org ? r.orgName : 'the ELT Suite team' }); });
  if (action === 'lift') await stop.delete();
  // The report as it is now: somebody else who reads it may have done something in the meantime, and the log keeps both.
  const { result, news } = await db.runTransaction(async (tx) => {
    const was = (await tx.get(ref)).data() ?? no('not-found', NOT_FOUND), had = was.result ?? 'none', at = was.closedOn ?? was.closedAt ?? null, closed = was.status === 'closed';
    if (action === 'close' && closed) no('failed-precondition', 'Somebody has closed this report already.');
    if (action === 'open' && !closed) no('failed-precondition', 'This report is open already.');
    const patch = {
      down: () => ({ result: ['stopped', 'both'].includes(had) ? 'both' : 'down', down: by, answeredBy: by }),
      stop: () => ({ result: ['down', 'both'].includes(had) ? 'both' : 'stopped', stop: { ...by, days: data.days, until }, answeredBy: by }),
      lift: () => ({ stop: null, result: had === 'both' ? 'down' : had === 'stopped' ? 'none' : had }),
      close: () => ({ result: had, status: 'closed', closedOn: now, closedAt: was.kept ? null : now, answeredBy: by }),
      open: () => ({ status: 'open', openedAt: now, closedAt: null, late: false }),
      keep: () => (data.on ? { kept: true, closedOn: at, closedAt: null } : { kept: false, closedAt: closed ? at ?? now : null }),
    }[action]?.() ?? no('invalid-argument', 'Choose what to do.');
    // The reporter hears what was done, and never what happened to the other person or what the note says. A report
    // answered before there was a log has told them already.
    const after = patch.result ?? had, line = after === 'both' ? 'down' : after, told = was.told ?? (!was.log && was.answeredBy ? had === 'both' ? 'down' : had : null);
    const say = done ? told !== line : action === 'close' && !told;
    tx.update(ref, { ...patch, ...(say ? { told: line } : {}), log: [...(was.log ?? []), { what: action, by: by.name, uid: by.uid, at: now, ...(note ? { note } : {}), ...(action === 'stop' ? { days: data.days } : {}), ...(action === 'keep' ? { on: data.on } : {}) }] });
    return { result: after, news: say ? line : null };
  });
  if (news) await db.doc(`reportNews/${data.id}`).set({ to: r.by.key, kind: 'result', result: news, what: r.kind, report: data.id, at: now });
  return { result };
}

/** Why a message wasn't taken: said to its writer only, in words that name no block. */
export async function whyNotSentFor(db, auth, data, { hasWords, patternNow, now = Date.now() }) {
  const me = await whoIs(db, auth), stop = await db.doc(`writingStops/${me.key}`).get();
  if (Number(stop.get('until')) > now) return { why: 'stopped', until: stop.get('until') };
  if (hasWords(await patternNow(db), words(data?.text, 20000))) return { why: 'words' };
  return { why: 'other' };
}

/** Everything of a person's that these parts keep, when their account goes, with the copies of what they deleted. A copy inside a report stays with the report. */
export async function clearSafety(db, key) {
  const news = await db.collection('reportNews').where('to', '==', key).get();
  for (const d of news.docs) await d.ref.delete();
  for (const path of [`writingStops/${key}`, `reportUse/${key}`]) await db.doc(path).delete();
  await clearCopiesBy(db, key);
}

// ---- every five minutes, with the invitations (functions/notifications/invitations.js)
export const superEmails = async (db) => [...new Set([OWNER, ...(await db.collection('superAdmins').get()).docs.map((d) => lower(d.id))])];

const since = (d) => Number(d.get('openedAt') ?? d.get('at'));
/** Reports nobody answered in a day go to the ELT Suite team too; closed ones are deleted after REPORT_DAYS. */
export async function reportsRound(db, now = Date.now()) {
  let late = 0, gone = 0;
  for (const d of (await db.collection('reports').where('status', '==', 'open').get()).docs)
    // From when it was sent or opened again, unless somebody has done something since.
    if (!d.get('suite') && since(d) < now - ANSWER_WITHIN && !(Number(d.get('answeredBy')?.at) >= since(d))) { await d.ref.update({ suite: true, late: true, mail: 'waiting', tries: 0 }); late++; }
  for (const d of (await db.collection('reports').where('closedAt', '<', now - REPORT_DAYS * DAY).limit(50).get()).docs) {
    if (typeof d.get('closedAt') !== 'number') continue;
    for (const n of (await db.collection('reportNews').where('report', '==', d.id).get()).docs) await n.ref.delete();
    await db.recursiveDelete(d.ref);
    gone++;
  }
  for (const d of (await db.collection('writingStops').where('until', '<', now).limit(100).get()).docs) await d.ref.delete();
  return { late, gone };
}
/** One email to the people who read it. It never has a name or the words of the message in it. */
export async function mailReports(db, send, now = Date.now()) {
  let sent = 0;
  for (const d of (await db.collection('reports').where('mail', '==', 'waiting').limit(25).get()).docs) {
    const r = d.data(), toSuite = r.suite === true;
    const claimed = await db.runTransaction(async (tx) => { if ((await tx.get(d.ref)).get('mail') !== 'waiting') return false; tx.update(d.ref, { mail: 'sending', mailAt: now }); return true; });
    if (!claimed) continue;
    // One that waited a day has been to the organisation's admins already. One for both of them goes to both.
    const ours = r.org && !r.late ? ((await db.doc(`orgs/${r.org}`).get()).get('adminEmails') ?? []).map(lower) : [], team = toSuite ? (await superEmails(db)).filter((e) => !ours.includes(e)) : [];
    const admins = [...ours, ...team], to = [...ours.map((email) => [email, 'org']), ...team.map((email) => [email, 'suite'])];
    // The class's teachers get theirs when the report is new. One who is an admin too gets one email.
    if (!r.late) for (const t of r.teachers ?? []) { const email = lower((await db.doc(`users/${t}`).get()).get('email')); if (email && !admins.includes(email)) to.push([email, 'class']); }
    try {
      for (const [email, as] of to) await send(email, reportEmail(r, as));
      await d.ref.update({ mail: 'sent' });
      sent++;
    } catch (e) {
      const tries = Number(r.tries ?? 0) + 1;
      console.error('report_email_failed', e?.code ?? e?.name ?? 'error');
      await d.ref.update({ mail: tries < 5 ? 'waiting' : 'failed', tries });
    }
  }
  return sent;
}
const THING = { message: 'a message', person: 'a person', post: 'a post in a class discussion', board: 'a post on a class board', call: 'a call' };
export function reportEmail(r, as) {
  const link = `https://eltsuite.com/${as === 'suite' ? 'admin?tab=reports' : as === 'class' ? 'people?reports' : `org-admin?org=${r.org}&tab=reports`}`;
  return {
    subject: r.late ? 'A report has waited for a day' : 'Someone sent a report', title: r.late ? 'A report has waited for a day' : 'Someone sent a report', link,
    values: { late: !!r.late, thing: THING[r.kind], className: r.className ?? '', orgName: r.orgName ?? '' }, // for its template (functions/emails)
    said: [
      r.late ? `Nobody at ${r.orgName || 'the school'} has answered this report in 24 hours, so it has come to you.` : `Someone has reported ${THING[r.kind]}${r.className ? ` in ${r.className}` : ''}.`,
      'Open the report to read it and choose what to do. The person who was reported isn’t told who sent it.',
    ],
  };
}
