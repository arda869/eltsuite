import { onSchedule } from '../errors/schedule.js';
import { FieldPath, getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import nodemailer from 'nodemailer';
import { frame, pad, h1, small, esc } from './email-layout.js';
import { blockedBy } from '../safety/pairs.js';
import { collectSummaryBatch, digestCursor, mayHaveEligibleMessage } from './digest-logic.js';
import { saidIn } from '../messaging/preview.js';
import { groupName } from '../messaging/group-name.js';

const SITE = 'https://eltsuite.com';
const FALLBACK_FROM = 'ELT Suite <hello@eltsuite.com>';

// Cloud Scheduler runs this independently of GitHub Actions, whose scheduled runs can arrive late.
export const sendUnreadMessageSummaries = onSchedule('Email: unread messages', {
  schedule: 'every 15 minutes',
  region: 'us-central1',
  maxInstances: 1,
  timeoutSeconds: 540,
  secrets: ['SMTP_URL', 'MAIL_FROM'],
}, async () => {
  const smtp = process.env.SMTP_URL;
  if (!smtp) throw new Error('SMTP_URL is not bound to the scheduled email function.');
  const db = getFirestore();
  const mail = nodemailer.createTransport(smtp);
  await mail.verify();
  console.log('Scheduled email transport authenticated.');
  const from = process.env.MAIL_FROM || FALLBACK_FROM;
  const learn = await fetch('https://learn.eltsuite.com/version.json', { signal: AbortSignal.timeout(8000) })
    .then((r) => (r.ok ? 'https://learn.eltsuite.com' : SITE), () => SITE);
  const now = Date.now();
  const users = await db.collection('users').where('msgPrefs.email', '==', true).get();

  for (const user of users.docs) {
    const profile = user.data();
    const learner = profile.role === 'learner';
    const uid = learner ? profile.learnerId : user.id;
    if (!uid) continue;
    const after = Number(profile.msgPrefs?.after ?? 15) * 60000;
    const chats = await db.collection('chats').where('members', 'array-contains', uid).get();
    const cutoff = now - after, blocked = await blockedBy(db, uid);
    const waiting = [];
    for (const chat of chats.docs) {
      const data = chat.data();
      if (data.shut || (learner && data.emailThread) || !mayHaveEligibleMessage(data, uid, cutoff)) continue;
      const cursor = digestCursor(data, uid);
      const base = chat.ref.collection('msgs').where('at', '<=', cutoff)
        .orderBy('at', 'asc').orderBy(FieldPath.documentId(), 'asc');
      let source = base.where('at', cursor.ids ? '>=' : '>', cursor.at);
      const resume = data.digestedPending?.[uid] === true ? data.digestedScanAfter?.[uid] : null;
      if (resume && Number.isFinite(Number(resume.at)) && typeof resume.id === 'string') {
        source = source.startAfter(Number(resume.at), resume.id);
      }
      const { processed, marker, count, preview, more, scanAfter } = await collectSummaryBatch(source, cursor, cutoff, uid, { skip: blocked });
      if (!processed) {
        if (data.digestedPending?.[uid]) await chat.ref.update({
          [`digestedPending.${uid}`]: more,
          [`digestedScanAfter.${uid}`]: scanAfter,
        })
          .catch(() => console.error('Could not clear completed unread-message backlog.'));
        continue;
      }
      if (!count) {
        await chat.ref.update({
          [`digested.${uid}`]: marker.at,
          [`digestedIds.${uid}`]: marker.ids,
          [`digestedPending.${uid}`]: more,
          [`digestedScanAfter.${uid}`]: scanAfter,
        })
          .catch(() => console.error('Could not record handled messages without email.'));
        continue;
      }
      waiting.push({ chat, data, marker, count, preview, more, scanAfter });
    }
    if (!waiting.length) continue;

    const parts = [];
    let total = 0;
    for (const { chat, data, count, preview } of waiting) {
      total += count;
      const title = data.kind === 'group' ? groupName(data) : data.names?.[data.members.find((key) => key !== uid)] ?? 'A chat';
      parts.push(`<div style="margin:0 0 18px;padding:14px 16px;border-radius:12px;background:#f7f5f2">
        <div style="font:600 15px Georgia,serif;color:#2b2a28;margin-bottom:6px">${esc(title)}</div>
        ${preview.map((message) => `<div style="font:14px/1.45 Arial,sans-serif;color:#3d3a36;margin:4px 0"><b>${esc((message.name || '').split(' ')[0])}:</b> ${esc(saidIn(message).slice(0, 200))}</div>`).join('')}
        ${count > 5 ? small(`And ${count - 5} earlier messages.`) : ''}
        <a href="${learner ? learn : SITE}/messages?c=${chat.id}" style="display:inline-block;margin-top:8px;font:600 13px Arial,sans-serif;color:#b8744e">Open the chat</a>
      </div>`);
    }

    // Preferences may change while the messages are loaded. Check immediately before sending.
    const latest = await user.ref.get();
    if (latest.data()?.msgPrefs?.email !== true) continue;
    let email = String(latest.data()?.contactEmail ?? '');
    if (!email && !learner) {
      try { email = (await getAuth().getUser(user.id)).email ?? ''; }
      catch { continue; }
    }
    if (!email) continue;
    const count = Math.max(total, waiting.length);
    try {
      await mail.sendMail({
        from,
        to: email,
        subject: `${count} unread ${count === 1 ? 'message' : 'messages'} on ELT Suite`,
        html: frame({ title: 'Messages waiting for you', body: pad(h1('Messages waiting for you') + small('You have unread messages.') + parts.join('')), footer: `Change or turn off these emails in <a href="${learner ? learn : SITE}/settings">Settings</a>.` }),
      });
    } catch (error) {
      console.error('Could not send one unread-message summary.', error?.code ?? 'unknown');
      continue;
    }
    for (const { chat, marker, more, scanAfter } of waiting) {
      try { await chat.ref.update({
        [`digested.${uid}`]: marker.at,
        [`digestedIds.${uid}`]: marker.ids,
        [`digestedPending.${uid}`]: more,
        [`digestedScanAfter.${uid}`]: scanAfter,
      }); }
      catch { console.error('Could not record one sent unread-message summary.'); }
    }
    console.log(`Sent a summary of ${waiting.length} chats.`);
  }
});
