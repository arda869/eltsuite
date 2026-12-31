import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { getFirestore } from 'firebase-admin/firestore';
import nodemailer from 'nodemailer';
import { emailStudioCore } from './studio.js';

// Super Admin → Emails, as a deployed function (studio.js).
export const emailStudio = onCall({ region: 'us-central1', maxInstances: 2, concurrency: 20, secrets: ['SMTP_URL', 'MAIL_FROM'] }, (req) => emailStudioCore(getFirestore(), req.auth, req.data, {
  send: async (message) => {
    if (!process.env.SMTP_URL) throw new HttpsError('failed-precondition', 'Email isn’t set up.');
    const mail = nodemailer.createTransport(process.env.SMTP_URL);
    try { await mail.sendMail({ from: process.env.MAIL_FROM || 'ELT Suite <hello@eltsuite.com>', ...message }); } finally { mail.close(); }
  },
}));
