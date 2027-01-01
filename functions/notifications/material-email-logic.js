import { HttpsError } from 'firebase-functions/v2/https';
import { mayReach } from '../messaging/start.js';
import { documentLinkPolicy } from '../collab/link-policy.js';
import { frame, pad, h1, p, small, button, callout, esc, SITE } from './email-layout.js';
import { inWords } from '../emoji/teaching.js';
import { fromTemplate } from '../emails/render.js';
import { EMAIL } from '../emails/catalogue.js';
import { publishedEmail } from '../emails/store.js';
import { coversNow, teachesNow } from '../learning/cover-rules.js';

// A teacher emails something they made: a link to it, or a copy as an attachment. The browser says which thing, who to,
// a subject and a message in plain words. Whose thing it is, who may be written to, each person's address and the link
// itself are worked out here, never taken from the browser. It uses nothing only Node has, so the tests in the browser
// run this same code.

export const MOST_PEOPLE = 20; // in one email
export const MOST_A_DAY = 100; // addresses, for one teacher
export const MOST_BYTES = 10 * 1024 * 1024; // attachments, in all
const MOST_FILES = 5;
const KEEP_MS = 2 * 864e5; // what stops a second sending, and counts the day, goes after two days

const refuse = (code, message, reason = 'said') => { throw new HttpsError(code, message, { reason }); };
const isId = (v) => typeof v === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(v) && !v.startsWith('__');
// One line of plain text: no line ends or other control characters, so nothing can add a header to an email.
export const line = (v, most) => (typeof v === 'string' ? v.replace(/[\p{Cc}\p{Cf}\u2028\u2029]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, most) : '');
const lines = (v, most) => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').replace(/[^\P{Cc}\n\t]/gu, '').trim().slice(0, most) : '');
export const isAddress = (v) => v.length <= 254 && /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}$/.test(v);
// Learners who sign in with a PIN have a made-up address nobody reads (src/lib/learners.ts).
export const madeUp = (v) => /@([a-z0-9-]+\.)*(invalid|local|localhost|test-only)$/.test(v) || /@learners\.lesson-lit\.firebaseapp\.com$/.test(v);

// ------------------------------------------------------------------ files

const starts = (b, s, at = 0) => b.startsWith(s, at);
const office = (part) => (b) => starts(b, 'PK\x03\x04') && b.includes('[Content_Types].xml') && b.includes(part) && !/vbaProject\.bin/i.test(b);
const words = (b) => !b.includes('\0');
const mpeg4 = (b) => starts(b, 'ftyp', 4);
/** What may be attached: the kinds ELT Suite downloads, each checked by how the file itself begins. */
export const KINDS = {
  pdf: ['application/pdf', (b) => starts(b, '%PDF-')],
  docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', office('word/')],
  xlsx: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', office('xl/')],
  pptx: ['application/vnd.openxmlformats-officedocument.presentationml.presentation', office('ppt/')],
  png: ['image/png', (b) => starts(b, '\x89PNG\r\n')],
  jpg: ['image/jpeg', (b) => starts(b, '\xff\xd8\xff')],
  jpeg: ['image/jpeg', (b) => starts(b, '\xff\xd8\xff')],
  gif: ['image/gif', (b) => starts(b, 'GIF8')],
  webp: ['image/webp', (b) => starts(b, 'RIFF') && starts(b, 'WEBP', 8)],
  mp3: ['audio/mpeg', (b) => starts(b, 'ID3') || (b.charCodeAt(0) === 0xff && (b.charCodeAt(1) & 0xe0) === 0xe0)],
  wav: ['audio/wav', (b) => starts(b, 'RIFF') && starts(b, 'WAVE', 8)],
  ogg: ['audio/ogg', (b) => starts(b, 'OggS')],
  m4a: ['audio/mp4', mpeg4],
  mp4: ['video/mp4', mpeg4],
  webm: ['video/webm', (b) => starts(b, '\x1a\x45\xdf\xa3')],
  csv: ['text/csv', words],
  txt: ['text/plain', words],
};
export function checkFiles(files) {
  if (!Array.isArray(files) || !files.length || files.length > MOST_FILES) refuse('invalid-argument', 'There is no file to send. Choose the copy again.');
  let size = 0;
  const out = [];
  for (const f of files) {
    const data = f?.data;
    if (typeof data !== 'string' || !data.length || data.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) refuse('invalid-argument', 'We didn’t get the whole copy. Try again.');
    size += (data.length / 4) * 3 - (data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0);
    if (size > MOST_BYTES) refuse('invalid-argument', 'The copy is too large to email. The limit is 10 MB. Send a link instead.');
    const whole = line(f.name, 200).replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').replace(/^[. ]+/, '').trim(), ext = (/\.([a-z0-9]{1,5})$/i.exec(whole)?.[1] ?? '').toLowerCase();
    const kind = Object.hasOwn(KINDS, ext) ? KINDS[ext] : null;
    if (!kind || !kind[1](atob(data))) refuse('invalid-argument', 'This kind of file can’t be emailed. Send a link instead.');
    out.push({ filename: `${whole.slice(0, -ext.length - 1).trim().slice(0, 100) || 'File'}.${ext}`, content: data, encoding: 'base64', contentType: kind[0], contentDisposition: 'attachment' });
  }
  return out;
}

// ------------------------------------------------------------------ the thing itself

const WHAT = { doc: 'document', flash: 'flashcard set', minigame: 'minigame', lesson: 'lesson', pdf: 'PDF', file: 'file', pd: 'Reading Journal', map: 'map', chart: 'chart', talk: 'AI conversation', write: 'writing task', say: 'pronunciation practice', image: 'picture', audio: 'recording', video: 'video', folder: 'folder', task: 'task', media: 'file' };
const NOT_YOURS = 'You can only email things that are yours to share.';
/** What is sent: its name as it is kept here, its page, and who can open that page. */
async function materialOf(db, uid, m, me) {
  const read = async (path) => { const s = await db.doc(path).get(); return s.exists && !s.get('deletedAt') && !s.get('purgeRequestedAt') ? s.data() : null; };
  if (m?.type === 'doc' && isId(m.id)) {
    const d = await read(`sharedDocs/${m.id}`);
    if (d?.owner !== uid) refuse('permission-denied', NOT_YOURS);
    // As its link works when someone opens it (functions/collab/link.js).
    const on = d.kind === 'doc' && d.link?.token && (d.link.orgId || null) === (me.orgId || null) ? d.link : null;
    const open = !on ? null : on.mode === 'org' || documentLinkPolicy(me.org) === 'org' ? 'org' : 'anyone';
    return { title: d.title, what: WHAT[d.kind] ?? 'file', doc: d.kind === 'doc', path: `/doc/${m.id}${on ? `?share=${encodeURIComponent(on.token)}` : ''}`, open: open === 'org' && on.mode !== 'org' ? null : open, can: (x) => (d.memberIds ?? []).includes(x.uid) || (d.memberIds ?? []).includes(x.key) };
  }
  if (m?.type === 'folder' && isId(m.id)) {
    const d = await read(`sharedFolders/${m.id}`);
    if (d?.owner !== uid) refuse('permission-denied', NOT_YOURS);
    return { title: d.name, what: 'folder', path: `/archive?folder=${m.id}`, open: null, noCopy: true, can: (x) => x.role === 'teacher' && (d.memberIds ?? []).includes(x.uid) };
  }
  if (m?.type === 'share' && isId(m.id)) {
    const d = await read(`shares/${m.id}`);
    if (d?.owner !== uid) refuse('permission-denied', NOT_YOURS);
    return { title: d.title, what: WHAT[d.kind === 'media' ? d.archive?.kind : d.kind === 'doc' ? 'doc' : d.kind] ?? 'file', path: `/s/${m.id}`, open: d.mode === 'link' ? 'anyone' : null, noCopy: true, teachers: true, can: (x) => x.role === 'teacher' && (d.people ?? []).includes(x.uid) };
  }
  if (m?.type === 'media' && isId(m.id)) {
    const d = await read(`users/${uid}/archive/${m.id}`);
    if (!d) refuse('permission-denied', NOT_YOURS);
    return { title: d.name, what: WHAT[d.kind] ?? 'file', noLink: true };
  }
  if (m?.type === 'lesson' && isId(m.classId) && isId(m.itemId)) {
    const [c, d] = await Promise.all([read(`classes/${m.classId}`), read(`classes/${m.classId}/items/${m.itemId}`)]);
    if (!d || !c || c.status === 'deleted' || !teachesNow(c, uid)) refuse('permission-denied', NOT_YOURS);
    return { title: d.title, what: 'lesson', path: `/class/${m.classId}/lesson/${m.itemId}`, open: null, teachers: true, can: (x) => x.role === 'teacher' && (!!d.editors?.[x.uid] || c.teacherId === x.uid || !!c.coTeachers?.[x.uid] || coversNow(c, x.uid)) };
  }
  return refuse('invalid-argument', 'Choose what to send.');
}

// ------------------------------------------------------------------ who it goes to

const named = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0]);
async function peopleOf({ db, auth, uid, token, to, me }) {
  if (!Array.isArray(to) || !to.length) refuse('invalid-argument', 'Add at least one person.');
  if (to.length > MOST_PEOPLE) refuse('invalid-argument', `You can send one email to up to ${MOST_PEOPLE} people.`);
  const asked = to.map((x) => (isId(x?.key) ? { key: x.key, name: line(x.name, 120), classId: isId(x.classId) ? x.classId : null } : { email: line(x?.email, 300).toLowerCase() }));
  for (const x of asked) if (!x.key && (!isAddress(x.email) || madeUp(x.email))) refuse('invalid-argument', `“${x.email || 'That'}” doesn’t look like an email address. Check it and try again.`);
  // The same rule as for messages: a teacher writes to their own learners and their colleagues.
  const reach = await mayReach(db, uid, token, asked.filter((x) => x.key));
  const missing = asked.filter((x) => x.key && !reach.has(x.key));
  if (missing.length) refuse('permission-denied', `${named(missing.map((x) => x.name || 'Someone you chose'))} ${missing.length > 1 ? 'aren’t' : 'isn’t'} one of your learners or colleagues.`);
  const inside = me.org?.outside === 'org' ? me.org.teachers ?? {} : null;
  const out = await Promise.all(asked.map(async (x) => {
    if (x.key) {
      const { role, classId } = reach.get(x.key);
      if (role === 'teacher') {
        if (inside && !inside[x.key]) refuse('permission-denied', `${me.org.name || 'Your organisation'} only allows sharing with its own teachers and learners.`);
        const user = await auth.getUser(x.key).catch(() => null);
        if (!user?.email || user.disabled) refuse('failed-precondition', `${x.name || 'Someone you chose'} has no email address we can use.`);
        return { ...x, uid: x.key, role, address: user.email.toLowerCase() };
      }
      const [seat, c] = await Promise.all([db.doc(`classes/${classId}/learners/${x.key}`).get(), db.doc(`classes/${classId}`).get()]);
      const who = isId(seat.get('authUid')) ? await db.doc(`users/${seat.get('authUid')}`).get() : null;
      const address = line(who?.get('contactEmail'), 300).toLowerCase();
      const name = x.name || line(seat.get('displayName'), 120) || 'This learner';
      if (c.get('accounts')?.email === 'off') refuse('failed-precondition', `Email is off for learners in ${name}’s class.`);
      if (!isAddress(address) || madeUp(address)) refuse('failed-precondition', `${name} hasn’t added an email address.`);
      return { ...x, name, uid: who.id, role, address };
    }
    if (inside && !Object.values(inside).some((t) => String(t?.email ?? '').toLowerCase() === x.email)) refuse('permission-denied', `${me.org.name || 'Your organisation'} only allows sharing with its own teachers and learners.`);
    // A learner's address, typed: only for their own teachers.
    const theirs = (await db.collection('users').where('contactEmail', '==', x.email).get()).docs.filter((d) => d.get('role') === 'learner');
    if (theirs.length) {
      const mine = await mayReach(db, uid, token, theirs.map((d) => ({ key: d.get('learnerId'), classId: d.get('classId') })).filter((d) => isId(d.key)));
      if (!mine.size) refuse('permission-denied', `You can’t email ${x.email} from ELT Suite.`);
    }
    return { ...x, address: x.email };
  }));
  return out;
}

// ------------------------------------------------------------------ the email

/** own: the template from Super Admin → Emails, or null. */
export function materialEmail({ by, reply, subject, message, title, what, link, files, to }, own = null) {
  const a = /^[aeiou]/i.test(what) && !/^u[ns]/i.test(what) ? 'an' : 'a';
  const top = `${by} sent you ${a} ${what}`;
  const note = message ? callout(esc(message).replace(/\n/g, '<br>')) : '';
  const name = `<b>${esc(title)}</b>`;
  const open = `Open the ${what}`;
  const after = link ? (to?.key ? 'Sign in to ELT Suite to open the link.' : 'You need to sign in to ELT Suite to open the link.') : files.length > 1 ? 'The files are attached to this email.' : 'The file is attached to this email.';
  const foot = `${by} (${reply}) sent you this email from ELT Suite. If you reply, your email goes to ${by}. If you don’t know ${by}, you can ignore this email.`;
  return fromTemplate(EMAIL.material, own, { values: { firstName: line(to?.name, 80).split(' ')[0], teacher: by, teacherEmail: reply, subject, message, thing: what, aThing: `${a} ${what}`, title, start: message ? message.replace(/\s+/g, ' ').slice(0, 140) : title }, facts: { linked: !!link, known: !!to?.key, several: files.length > 1 }, links: { open: link } }, {
    subject: inWords(subject),
    html: frame({ title: subject, preview: message ? message.replace(/\s+/g, ' ').slice(0, 140) : title, body: pad(h1(top) + note + p(name) + (link ? button(link, open) : '') + small(esc(after))), footer: esc(foot) }),
    text: [top, ...(message ? [message] : []), title, ...(link ? [`${open}: ${link}`] : []), after, foot].map(inWords).join('\n\n'),
  });
}
/** The address our emails come from, with the teacher's name in front of it. */
export function fromOf(mailFrom, by) {
  const address = /<([^<>\s]+@[^<>\s]+)>/.exec(mailFrom)?.[1] ?? line(mailFrom, 254);
  return { name: `${by.replace(/["<>@,;:\\()[\]]+/g, ' ').replace(/\s+/g, ' ').trim() || 'A teacher'} via ELT Suite`, address };
}
// These say the mail server never took the email, so sending it again can't be a second one. After any other fault it
// may have arrived, and is never sent again by itself.
export const notTaken = (e) => ['EDNS', 'EAUTH', 'EENVELOPE', 'ETLS', 'ECONNECTION'].includes(e?.code) || e?.command === 'CONN' || (e?.code === 'EMESSAGE' && Number(e?.responseCode) >= 400);

/** send(message) hands one email to the mail server. Answers with what happened to each person, in the order they were
 *  given: 'sent', 'failed' (it didn't go, and may be sent again) or 'unsure' (it may have gone). */
export async function emailMaterialFor({ db, auth, caller, data, send, from, learn = SITE, now = Date.now() }) {
  if (!caller?.uid) refuse('unauthenticated', 'Sign in to send an email.');
  const { uid, token = {} } = caller, reply = line(token.email, 254).toLowerCase();
  if (token.proxyBy) refuse('permission-denied', 'You can’t send email while you’re signed in as someone else.');
  const [profile, account] = await db.getAll(db.doc(`users/${uid}`), db.doc(`accounts/${uid}`));
  if (profile.get('role') !== 'teacher') refuse('permission-denied', 'Only teachers can send email from ELT Suite.');
  if (account.get('suspended') === true) refuse('permission-denied', 'This account is paused, so it can’t send email.');
  if (token.email_verified !== true || !isAddress(reply)) refuse('failed-precondition', 'Confirm your email address before you send email. Sign out, then sign in with Google or an email link.', 'verify');
  if (!isId(data?.id) || data.id.length < 16) refuse('invalid-argument', 'We couldn’t send your email. Try again.');
  const subject = line(data.subject, 200), message = lines(data.message, 5000), copy = data.as === 'copy';
  if (!subject) refuse('invalid-argument', 'Add a subject.');
  const orgId = account.get('org'), me = { orgId: isId(orgId) ? orgId : null, org: null };
  if (me.orgId) { const o = await db.doc(`orgs/${me.orgId}`).get(); me.org = o.exists && o.get('teachers')?.[uid] ? o.data() : null; }
  const thing = await materialOf(db, uid, data.material, me);
  if (copy ? thing.noCopy : thing.noLink) refuse('invalid-argument', copy ? 'You can only send a link to this file.' : 'You can only send a copy of this file.');
  const files = copy ? checkFiles(data.files) : [];
  const people = await peopleOf({ db, auth, uid, token, to: data.to, me });
  if (thing.doc && documentLinkPolicy(me.org) === 'org' && people.some((x) => (x.key ? x.role === 'teacher' && !me.org.teachers?.[x.key] : !Object.values(me.org.teachers ?? {}).some((t) => String(t?.email ?? '').toLowerCase() === x.address)))) refuse('permission-denied', `${me.org.name || 'Your organisation'} only allows sharing this document with its own teachers and learners.`);
  if (!copy) {
    const opens = (x) => (x.key ? thing.can(x) || (thing.open === 'anyone' && (x.role === 'teacher' || !thing.teachers)) || (thing.open === 'org' && x.role === 'teacher' && !!me.org?.teachers?.[x.key]) : thing.open === 'anyone');
    // Someone chosen and also typed is one person.
    const can = new Set(people.filter(opens).map((x) => x.address)), shut = people.filter((x) => !can.has(x.address));
    if (shut.length) refuse('failed-precondition', `${named(shut.map((x) => x.name || x.address))} can’t open the link. Send a copy instead.`, 'link-closed');
  }

  // One record for each email, with nobody's address in it: what has gone is never sent again, however often it is asked for.
  const day = new Date(now).toISOString().slice(0, 10), expiresAt = new Date(now + KEEP_MS);
  const ref = db.doc(`materialEmails/${uid}_${data.id}`), dayRef = db.doc(`materialEmailDays/${uid}_${day}`);
  const first = new Map();
  people.forEach((x, i) => { if (!first.has(x.address)) first.set(x.address, 'p' + i); });
  let mine = [], states = {};
  await db.runTransaction(async (tx) => {
    const [was, count] = [await tx.get(ref), await tx.get(dayRef)];
    states = { ...(was.get('to') ?? {}) };
    mine = [...first.values()].filter((k) => !states[k] || states[k] === 'failed');
    if (!mine.length) return;
    const left = MOST_A_DAY - Number(count.get('count') ?? 0);
    if (mine.length > left) refuse('resource-exhausted', left > 0 ? `You can email ${MOST_A_DAY} people a day, and have ${left} left today. Remove some people, or send the rest tomorrow.` : `You’ve emailed ${MOST_A_DAY} people today, which is the limit. Try again tomorrow.`);
    for (const k of mine) states[k] = 'sending';
    tx.set(ref, { by: uid, to: states, expiresAt });
    tx.set(dayRef, { by: uid, count: MOST_A_DAY - left + mine.length, expiresAt });
  });
  // Without a name, never part of the teacher's address.
  const known = line(profile.get('displayName'), 80), byFor = (x) => known || (x.role === 'learner' ? 'Your teacher' : 'A teacher');
  const queue = [...mine], own = mine.length ? await publishedEmail(db, 'material') : null;
  let lost = 0;
  const work = async () => {
    for (let k = queue.shift(); k; k = queue.shift()) {
      const x = people[Number(k.slice(1))];
      const by = byFor(x), sender = fromOf(from, by);
      const link = copy ? '' : (x.role === 'learner' ? learn : SITE) + thing.path;
      try {
        await send({ from: sender, to: { name: '', address: x.address }, replyTo: { name: by, address: reply }, ...materialEmail({ by, reply, subject, message, title: line(thing.title, 200) || 'Untitled', what: thing.what, link, files, to: x }, own), ...(files.length ? { attachments: files } : {}) });
        states[k] = 'sent';
      } catch (e) {
        states[k] = notTaken(e) ? 'failed' : 'unsure';
        if (states[k] === 'failed') lost++;
        console.error('A material email did not go:', e?.code ?? 'unknown', states[k]);
      }
      // If this can't be written it stays 'sending', which is never sent again.
      await ref.update({ [`to.${k}`]: states[k] }).catch(() => {});
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, queue.length) }, work));
  // What didn't go doesn't count for the day.
  if (lost) await db.runTransaction(async (tx) => { const d = await tx.get(dayRef); if (d.exists) tx.update(dayRef, { count: Math.max(0, Number(d.get('count') ?? 0) - lost) }); }).catch(() => {});
  const said = (k) => (states[k] === 'sending' ? 'unsure' : states[k]);
  return { results: people.map((x) => said(first.get(x.address))) };
}
