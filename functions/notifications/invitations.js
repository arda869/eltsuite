import { onSchedule } from '../errors/schedule.js';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import nodemailer from 'nodemailer';
import { keepNamesApart } from './code-uses.js';
import { deliverPendingInvitations } from './invitation-delivery-logic.js';
import { mailReports, reportsRound, superEmails } from '../safety/reports.js';
import { clearOldCopies } from '../messaging/kept.js';
import { mailFaults } from '../errors/keep.js';
import { faultMessage, reportMessage } from './super-emails.js';
import { publishedEmails } from '../emails/store.js';

// GitHub's scheduled workflow can arrive late, so invitations use Cloud Scheduler.
export const sendPendingInvitations = onSchedule('Email: invitations and reports', {
  schedule: 'every 5 minutes',
  region: 'us-central1',
  maxInstances: 1,
  concurrency: 1,
  timeoutSeconds: 540,
  secrets: ['SMTP_URL', 'MAIL_FROM'],
}, async () => {
  // On its own: the names move even when email can't be sent.
  await keepNamesApart(getFirestore()).catch((e) => console.error('Could not move the names off the invitation codes.', e?.code ?? 'unknown'));
  // Reports nobody answered in a day, and the closed ones whose ninety days are over. On its own, like the names.
  await reportsRound(getFirestore()).catch((e) => console.error('Could not go through the reports.', e?.code ?? 'unknown'));
  // What deleted messages said, after thirty days.
  await clearOldCopies(getFirestore()).catch((e) => console.error('Could not delete the old copies of messages.', e?.code ?? 'unknown'));
  const smtp = process.env.SMTP_URL;
  if (!smtp) throw new Error('SMTP_URL is not bound to the scheduled invitation function.');
  const mail = nodemailer.createTransport(smtp);
  await mail.verify();
  const from = process.env.MAIL_FROM || 'ELT Suite <hello@eltsuite.com>';
  // The words of a super admin, where there are any (Super Admin → Emails).
  const own = await publishedEmails(getFirestore(), ['report-new', 'report-late', 'errors']);
  await mailReports(getFirestore(), (to, m) => mail.sendMail({ from, to, ...reportMessage(m, own[m.values.late ? 'report-late' : 'report-new']) })).catch((e) => console.error('Could not send the report emails.', e?.code ?? 'unknown'));
  // What broke on ELT Suite, to the super admins: an hour apart at least.
  await superEmails(getFirestore()).then((to) => mailFaults(getFirestore(), to, (email, m) => mail.sendMail({ from, to: email, ...faultMessage(m, own.errors) }))).catch((e) => console.error('Could not send the email about errors.', e?.code ?? 'unknown'));
  const result = await deliverPendingInvitations({
    db: getFirestore(),
    auth: getAuth(),
    mail,
    from,
  });
  console.log('Invitation delivery:', result);
});
