import { onCall, onRequest, HttpsError } from 'firebase-functions/v2/https';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import nodemailer from 'nodemailer';
import { onSchedule } from '../errors/schedule.js';
import { newsStopRequest } from './news.js';
import { ROUND_MINUTES } from './own-def.js';
import { ownEmailsCore } from './own.js';
import { loginsOf } from './people.js';
import { ownEmailsRound } from './round.js';
import { emailStudioCore } from './studio.js';

// Super Admin → Emails, as a deployed function (studio.js).
export const emailStudio = onCall({ region: 'us-central1', maxInstances: 2, concurrency: 20, secrets: ['SMTP_URL', 'MAIL_FROM'] }, (req) => emailStudioCore(getFirestore(), req.auth, req.data, {
  send: async (message) => {
    if (!process.env.SMTP_URL) throw new HttpsError('failed-precondition', 'Email isn’t set up.');
    const mail = nodemailer.createTransport(process.env.SMTP_URL);
    try { await mail.sendMail({ from: process.env.MAIL_FROM || 'ELT Suite <hello@eltsuite.com>', ...message }); } finally { mail.close(); }
  },
}));

// Super Admin → Emails → Your emails (own.js), what goes out (round.js), and the link in each of them that stops them (news.js).
export const ownEmails = onCall({ region: 'us-central1', maxInstances: 2, concurrency: 10, timeoutSeconds: 120, memory: '512MiB' }, (req) => ownEmailsCore(getFirestore(), req.auth, req.data, { logins: loginsOf(getAuth()) }));
export const emailNewsStop = onRequest({ region: 'us-central1', invoker: 'public', cors: ['https://eltsuite.com', 'https://learn.eltsuite.com'], maxInstances: 5, timeoutSeconds: 30 }, (req, res) => newsStopRequest(getFirestore(), req, res));
export const sendOwnEmails = onSchedule('Email: your emails', { schedule: `every ${ROUND_MINUTES} minutes`, region: 'us-central1', maxInstances: 1, concurrency: 1, timeoutSeconds: 540, memory: '512MiB', secrets: ['SMTP_URL', 'MAIL_FROM'] }, async () => {
  let mail;
  try {
    const result = await ownEmailsRound(getFirestore(), {
      logins: loginsOf(getAuth()), until: Date.now() + 420e3,
      // Nothing is claimed until the mail service answers.
      ready: async () => { mail = nodemailer.createTransport(process.env.SMTP_URL); try { await mail.verify(); } catch (e) { console.error('The mail service did not answer:', e?.code ?? 'unknown'); throw Error('mail'); } },
      send: (message) => mail.sendMail({ from: process.env.MAIL_FROM || 'ELT Suite <hello@eltsuite.com>', ...message }),
    });
    if (result.emails) console.log('Your emails:', result);
  } finally { mail?.close(); }
});
