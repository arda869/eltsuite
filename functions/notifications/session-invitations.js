import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { onSchedule } from '../errors/schedule.js';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import nodemailer from 'nodemailer';
import { copyInvitations, deliverSession, saveSessionInvitations, tidySessionInvitations, timesOnLink } from './session-invitations-logic.js';
import { tidyVisitors } from '../learning/visitors-core.js';

// Calendar invitations by email: the checks and the sending are in session-invitations-logic.js.
const secrets = ['SMTP_URL', 'MAIL_FROM'];
async function withMail(run) {
  const mail = nodemailer.createTransport(process.env.SMTP_URL);
  try {
    return await run({ db: getFirestore(), auth: getAuth(), from: process.env.MAIL_FROM || 'ELT Suite <hello@eltsuite.com>', send: (message) => mail.sendMail({ ...message, disableUrlAccess: true, disableFileAccess: true }) });
  } finally {
    mail.close();
  }
}

/** The teacher saved a session: who can join its video, who is invited, and their emails at once. */
export const sessionInvitations = onCall({ region: 'us-central1', maxInstances: 5, concurrency: 8, timeoutSeconds: 120, secrets }, (req) => {
  if (!process.env.SMTP_URL) throw new HttpsError('unavailable', 'We couldn’t send the invitations. We’ll try again soon.');
  return withMail((m) => saveSessionInvitations({ ...m, caller: req.auth, data: req.data }));
});

// A session was changed, cancelled or deleted, on any page. It waits a little first, so an Undo or a second change means
// one email or none.
const SETTLE = 15000;
const told = ['title', 'start', 'mins', 'tz', 'repeat', 'weeks', 'skip', 'online', 'video', 'place', 'notes', 'notesDoc', 'showNotes', 'guests', 'gone', 'guest', 'cancelled', 'classId', 'itemId', 'kind'];
export const sessionChanged = onDocumentWritten({ document: 'sessions/{id}', region: 'us-central1', maxInstances: 5, concurrency: 20, timeoutSeconds: 120, secrets }, async (event) => {
  const id = event.params.id, a = event.data?.before?.data(), b = event.data?.after?.data();
  if (a && b && told.every((k) => JSON.stringify(a[k] ?? null) === JSON.stringify(b[k] ?? null))) return;
  const db = getFirestore();
  for (const code of new Set([a?.guest, b?.guest])) if (code) await timesOnLink(db, code);
  const guests = !!(a?.guests?.length || b?.guests?.length || b?.gone?.length);
  if (!guests && !(!a && b?.from) && !(await db.doc(`sessionInvites/${id}`).get()).exists) return;
  await new Promise((r) => setTimeout(r, SETTLE));
  if (!a && b?.from) await copyInvitations({ db, id });
  if (process.env.SMTP_URL) await withMail((m) => deliverSession({ ...m, id }));
});

/** Every night: addresses of people invited, 30 days after the session, and visitors' names, a day after the lesson. */
export const tidyInvitedPeople = onSchedule('Tidying: people invited to lessons', { schedule: '20 3 * * *', region: 'us-central1', maxInstances: 1, timeoutSeconds: 540 }, async () => {
  const db = getFirestore();
  console.log('Invited people cleared:', await tidySessionInvitations({ db }), 'visitors:', await tidyVisitors({ db }));
});
