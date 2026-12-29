import { inWords } from '../functions/emoji/teaching.js';
import { NO_TEACHER } from '../functions/orgs/no-teacher.js';
import { frame as brandedFrame, pad, h1 } from './email-layout.mjs';
import { block } from '../functions/notifications/rich-text.js';
import { deliverPendingInvitations } from '../functions/notifications/invitation-delivery-logic.js';
import { processReplyMailbox, postEmailReply } from './mail-replies.mjs';
// Email for classes (runs every 15 minutes with the other notifications):
// 1. Announcements a teacher also sends by email go to the learners who added an email.
// 2. Replies to those emails (when IMAP_URL and MAIL_REPLY are set) arrive in the app as messages to the teacher.
// 3. When the teacher answers in the app, the learner gets the answer by email.
// Needs: GOOGLE_APPLICATION_CREDENTIALS, SMTP_URL, MAIL_FROM. For replies: IMAP_URL (the mailbox
// replies go to, imaps://user:password@host:993) and MAIL_REPLY (that mailbox's address).
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import nodemailer from 'nodemailer';
import crypto from 'node:crypto';

const SMTP = process.env.SMTP_URL;
if (!SMTP) {
  console.log('No SMTP_URL secret: class emails are off until it is added.');
  process.exit(0);
}
const FROM = process.env.MAIL_FROM || 'ELT Suite <hello@eltsuite.com>';
const REPLY = process.env.MAIL_REPLY || '';
const IMAP = process.env.IMAP_URL || '';
const replyEnabled = Boolean(REPLY && IMAP);
if (Boolean(REPLY) !== Boolean(IMAP)) console.warn('Email replies are off until both MAIL_REPLY and IMAP_URL are configured.');
const SITE = 'https://eltsuite.com';
// The learners' own address, once it answers (set up in Firebase Hosting); until then eltsuite.com.
const LEARN = await fetch('https://learn.eltsuite.com/version.json', { signal: AbortSignal.timeout(8000) }).then((r) => (r.ok ? 'https://learn.eltsuite.com' : SITE), () => SITE);
initializeApp({ credential: applicationDefault() });
const db = getFirestore();
const mail = nodemailer.createTransport(SMTP);
const esc = (s) => inWords(String(s ?? '')).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const now = Date.now();

const frame = (title, inner, foot) => brandedFrame({ title, body: pad((title ? h1(title) : '') + inner), footer: foot });

// A thread token in the reply address (and the subject), so a reply finds its way back.
async function thread(info) {
  const token = crypto.randomBytes(6).toString('hex');
  await db.collection('mailThreads').doc(token).set({ ...info, at: now });
  return token;
}
const replyTo = (token) => (replyEnabled ? REPLY.replace('@', `+${token}@`) : undefined);

// ------------------------------------------------------------------ 1. announcements by email

const out = await db.collection('outbox').where('state', '==', 'waiting').get();
for (const o of out.docs) {
  const d = o.data();
  if ((d.sendAt ?? 0) > now) continue;
  try {
    const a = (await db.doc(`classes/${d.classId}/announcements/${d.annId}`).get()).data();
    if (!a?.email) {
      await o.ref.update({ state: 'skipped' });
      continue;
    }
    const cls = (await db.doc(`classes/${d.classId}`).get()).data() ?? {};
    const users = await db.collection('users').where('classId', '==', d.classId).get();
    const to = a.to === 'all' ? null : new Set(a.to ?? []);
    let sent = 0;
    for (const u of users.docs) {
      const x = u.data();
      if (x.role !== 'learner' || !x.contactEmail || (to && !to.has(x.learnerId))) continue;
      const token = await thread({ classId: d.classId, teacher: a.email.byUid, teacherName: a.email.byName, learnerId: x.learnerId, learnerName: x.displayName ?? '', learnerUid: u.id, subject: a.email.subject });
      await mail.sendMail({
        from: FROM,
        to: x.contactEmail,
        replyTo: replyTo(token),
        subject: `${inWords(a.email.subject)} [#${token}]`,
        html: frame(a.email.subject, block(a.email.content ?? { type: 'doc' }), `From ${esc(a.email.byName)} · ${esc(cls.name ?? 'your class')}. ${replyEnabled ? 'Reply to this email and your teacher gets it in ELT Suite.' : `Open <a href="${LEARN}" style="color:#b8744e">ELT Suite</a> to reply.`}`),
      });
      sent++;
    }
    await o.ref.update({ state: 'sent', sent, sentAt: now });
    console.log(`Announcement ${d.annId}: emailed ${sent}.`);
  } catch (e) {
    console.error('Announcement email failed', d.annId, e?.message);
    await o.ref.update({ state: (d.tries ?? 0) >= 3 ? 'failed' : 'waiting', tries: FieldValue.increment(1) }).catch(() => {});
  }
}

// ------------------------------------------------------------------ 2. replies into the app

if (replyEnabled) {
  try {
    const { ImapFlow } = await import('imapflow');
    const { simpleParser } = await import('mailparser');
    const u = new URL(IMAP);
    const client = new ImapFlow({ host: u.hostname, port: Number(u.port) || 993, secure: u.protocol !== 'imap:', auth: { user: decodeURIComponent(u.username), pass: decodeURIComponent(u.password) }, logger: false });
    client.on('error', error => console.error('Reply mailbox connection error:', error?.code ?? 'unknown'));
    await client.connect();
    const lock = await client.getMailboxLock('INBOX');
    try {
      const result = await processReplyMailbox({
        client, parse: simpleParser,
        getThread: async token => (await db.collection('mailThreads').doc(token).get()).data(),
        getLearner: async uid => (await db.collection('users').doc(uid).get()).data(),
        getClass: async id => (await db.collection('classes').doc(id).get()).data(),
        post: (thread, text, messageId) => postEmailReply(db, thread, text, messageId),
      });
      if (result.delivered) console.log('Replies delivered to class chat:', result.delivered);
    } finally {
      lock.release();
      await client.logout();
    }
  } catch (e) {
    console.error('Reading replies failed:', e?.code ?? 'unknown');
  }
}

// ------------------------------------------------------------------ 3. the teacher's answers by email

const threads = await db.collection('chats').where('emailThread', '==', true).get();
for (const c of threads.docs) {
  const d = c.data();
  const learner = d.members.find((k) => d.roles?.[k] === 'learner');
  const teacher = d.members.find((k) => d.roles?.[k] === 'teacher');
  if (!learner || !teacher || d.shut || d.last?.by !== teacher) continue;
  const since = Math.max(d.mailed?.[learner] ?? 0, d.seen?.[learner] ?? 0);
  if (since >= d.lastAt) continue;
  const us = await db.collection('users').where('learnerId', '==', learner).limit(1).get();
  const lu = us.docs[0];
  const email = lu?.data().contactEmail;
  if (!email) continue;
  const msgs = await c.ref.collection('msgs').where('at', '>', since).orderBy('at').limit(10).get();
  const list = msgs.docs.map((m) => m.data()).filter((m) => m.by === teacher && !m.deleted);
  if (!list.length) continue;
  const token = await thread({ classId: d.classId, teacher, teacherName: d.names?.[teacher] ?? 'Your teacher', learnerId: learner, learnerName: d.names?.[learner] ?? '', learnerUid: lu.id, subject: 'Your teacher replied' });
  const name = (d.names?.[teacher] ?? 'Your teacher').split(' ')[0];
  await mail.sendMail({
    from: FROM,
    to: email,
    replyTo: replyTo(token),
    subject: `${name} replied to you [#${token}]`,
    html: frame(`${name} replied to you`, list.map((m) => (m.content ? block(m.content) : `<p style="font:15px/1.6 Georgia,serif">${esc(m.text)}</p>`)).join(''), `${replyEnabled ? 'Reply to this email to answer, or open' : 'Open'} <a href="${LEARN}/messages?c=${c.id}" style="color:#b8744e">the chat in ELT Suite</a>.`),
  });
  await c.ref.update({ [`mailed.${learner}`]: Date.now() });
  console.log('Emailed a reply to', d.names?.[learner]);
}

// ------------------------------------------------------------------ invitation fallback
// Cloud Scheduler handles these every five minutes. Keep a GitHub-run fallback;
// both senders use the same Firestore claim, so overlapping runs do not duplicate mail.
const { getAuth } = await import('firebase-admin/auth');
const invitations = await deliverPendingInvitations({ db, auth: getAuth(), mail, from: FROM });
console.log('Invitation fallback:', invitations);

// ------------------------------------------------------------------ invitation requests
// A teacher asked for an invitation on the public homepage (invitationRequests/{id}). The ELT Suite
// team hears about new ones in one email; they answer them in Super Admin → Invitation codes.
const REQUESTS_TO = process.env.REQUESTS_TO || 'arda@eltsuite.com';
const asked = (await db.collection('invitationRequests').get()).docs.filter((r) => !r.data().told && !r.data().invited);
if (asked.length) {
  try {
    const rows = asked
      .map((r) => r.data())
      .map((d) => `<p style="margin:0 0 12px"><b>${esc(d.name)}</b> · ${esc(d.email)}${d.place ? ` · ${esc(d.place)}` : ''}${d.teaches ? ` · ${esc(d.teaches)}` : ''}${d.note ? `<br>“${esc(d.note)}”` : ''}</p>`)
      .join('');
    const title = asked.length === 1 ? 'A teacher asked for an invitation' : `${asked.length} teachers asked for an invitation`;
    await mail.sendMail({
      from: FROM,
      to: REQUESTS_TO,
      subject: title,
      text: asked.map((r) => `${r.data().name} <${r.data().email}>`).join('\n') + `\n\nAnswer them in Super Admin → Invitation codes: ${SITE}/admin?tab=codes`,
      html: frame(title, rows + `<p style="margin:16px 0 0">Answer them in <a href="${SITE}/admin?tab=codes">Super Admin → Invitation codes</a>.</p>`, 'You get this because you look after ELT Suite invitations.'),
    });
    for (const r of asked) await r.ref.update({ told: Date.now() });
    console.log('Invitation requests emailed', asked.length);
  } catch (e) {
    console.error('Invitation request email failed', e?.message);
  }
}

// ------------------------------------------------------------------ classes that need a teacher
// A teacher left an organisation by themselves (functions/orgs/leave-core.js), and nobody else teaches some of its
// classes. Its admins get one email, that names them. The note itself goes a month after everything is done.
for (const d of (await db.collection('orgLeavers').where('state', '==', 'done').get()).docs) {
  const left = d.data();
  if (left.tell !== 'waiting') {
    if (Date.now() - (left.doneAt ?? 0) > 30 * 864e5) await d.ref.delete();
    continue;
  }
  try {
    const org = (await db.collection('orgs').doc(left.org).get()).data();
    const still = [];
    for (const [id, c] of Object.entries(left.classes ?? {})) {
      const now = c.to === NO_TEACHER ? (await db.collection('classes').doc(id).get()).data() : null;
      if (now?.teacherId === NO_TEACHER && now.status !== 'deleted') still.push(now.name);
    }
    const to = org?.adminEmails ?? [];
    if (still.length && to.length) {
      const one = still.length === 1, title = `${left.name} has left ${org.name}`, at = `${SITE}/org-admin?org=${left.org}&tab=classes&f=noteacher`;
      const say = `${one ? 'One class has' : `${still.length} classes have`} no teacher now. Choose who takes over. The lessons and learners’ work are all still there.`;
      await mail.sendMail({
        from: FROM, to, subject: `${title}: ${one ? 'a class needs' : `${still.length} classes need`} a teacher`,
        text: `${title}.\n\n${say}\n\n${still.join('\n')}\n\nChoose a teacher: ${at}`,
        html: frame(title, `<p style="margin:0 0 12px">${esc(say)}</p><ul style="margin:0 0 16px;padding-left:20px">${still.map((n) => `<li>${esc(n)}</li>`).join('')}</ul><p style="margin:0"><a href="${at}">Choose a teacher</a></p>`, `You get this because you’re an admin of ${esc(org.name)}.`),
      });
      console.log('Admins told about classes without a teacher', still.length);
    }
    await d.ref.update({ tell: Date.now() });
  } catch (e) {
    console.error('The email about classes without a teacher failed', e?.message);
  }
}

// ------------------------------------------------------------------ calendar invitations, the fallback
// The server sends these when a class or a meeting is saved (functions/notifications/session-invitations.js). What is
// still waiting goes from here; each email is claimed in Firestore first, so it is never sent twice.
const { deliverWaiting } = await import('../functions/notifications/session-invitations-logic.js');
console.log('Calendar invitations, the fallback:', await deliverWaiting({ db, auth: getAuth(), from: FROM, send: (message) => mail.sendMail({ ...message, disableUrlAccess: true, disableFileAccess: true }) }));
