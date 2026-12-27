import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import nodemailer from 'nodemailer';
import { emailMaterialFor } from './material-email-logic.js';

const SITE = 'https://eltsuite.com', LEARN = 'https://learn.eltsuite.com';

// Send an email, in every Share window: the checks and the sending are in material-email-logic.js.
export const emailMaterial = onCall({ region: 'us-central1', maxInstances: 5, concurrency: 4, memory: '1GiB', timeoutSeconds: 300, secrets: ['SMTP_URL', 'MAIL_FROM'] }, async (req) => {
  if (!process.env.SMTP_URL) throw new HttpsError('unavailable', 'We couldn’t send that just now. Try again in a moment.');
  const learn = await fetch(`${LEARN}/version.json`, { signal: AbortSignal.timeout(4000) }).then((r) => (r.ok ? LEARN : SITE), () => SITE);
  const mail = nodemailer.createTransport(process.env.SMTP_URL);
  try {
    return await emailMaterialFor({ db: getFirestore(), auth: getAuth(), caller: req.auth, data: req.data, learn, from: process.env.MAIL_FROM || 'ELT Suite <hello@eltsuite.com>', send: (message) => mail.sendMail({ ...message, disableUrlAccess: true, disableFileAccess: true }) });
  } finally {
    mail.close();
  }
});
