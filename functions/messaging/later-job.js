import { getFirestore } from 'firebase-admin/firestore';
import { onSchedule } from '../errors/schedule.js';
import { sendDue } from './later.js';

/** Every minute: the messages whose time has come (later.js). `sendTo` notifies the writer of one that couldn’t go. */
export const laterJob = (sendTo) => onSchedule('Messages: send later', { schedule: 'every 1 minutes', region: 'us-central1', maxInstances: 1, timeoutSeconds: 120 }, () =>
  sendDue(getFirestore(), (r, id) => sendTo([r.by], { title: 'A message wasn’t sent', body: r.why, link: `/messages?c=${r.chat}`, tag: 'later-' + id }, 86400)));
