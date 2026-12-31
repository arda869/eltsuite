import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { onSchedule } from '../errors/schedule.js';
import { here, secrets } from '../orgs/index.js';
import { coversDue, coverTeacherService, endCoversOf, settle } from './covers.js';

// Cover teachers (covers.js). The rules and every function ask the clock, so none of these has to run for access to end.

export const coverTeacher = onCall({ region: 'us-central1', secrets, maxInstances: 10, timeoutSeconds: 120, memory: '512MiB' }, async (req) => {
  try {
    return await coverTeacherService(here(), req.auth, req.data);
  } catch (e) {
    if (e instanceof HttpsError) throw e;
    console.error('coverTeacher failed', req.data?.action, String(e?.message ?? e));
    throw new HttpsError('internal', 'Something went wrong. Try again in a moment.');
  }
});

/** Every minute, by Google's scheduler: the days that start, and tidying up after those that are over. */
export const coverDays = onSchedule('Classes: cover teachers', { schedule: 'every 1 minutes', region: 'us-central1', secrets, maxInstances: 1, timeoutSeconds: 300, memory: '512MiB' }, () => coversDue(here()));

/** Paused, or in another organisation: what they cover ends at once. */
export const coverAccountChanged = onDocumentWritten({ document: 'accounts/{uid}', region: 'us-central1', secrets, maxInstances: 5, retry: true }, async (event) => {
  const was = event.data?.before.data(), now = event.data?.after.data(), uid = event.params.uid;
  if (!was || (now && (was.suspended === true) === (now.suspended === true) && (was.org ?? null) === (now.org ?? null))) return;
  await endCoversOf(here(), now && now.suspended !== true && now.org ? { uid, keepOrg: now.org } : { uid });
});

/** The class is deleted, or its cover teacher has a place in it of their own now. */
export const coverClassChanged = onDocumentWritten({ document: 'classes/{classId}', region: 'us-central1', secrets, maxInstances: 5, retry: true }, async (event) => {
  const was = event.data?.before.data(), now = event.data?.after.data(), classId = event.params.classId;
  if (!Object.keys(was?.coverTeachers ?? {}).length) return;
  if (!now || now.status === 'deleted') return void (await endCoversOf(here(), { classId }));
  const own = Object.keys(now.coverTeachers ?? {}).filter((k) => now.teacherId === k || now.coTeachers?.[k]);
  for (const uid of own) await endCoversOf(here(), { classId, uid });
  if (own.length) await settle(here(), classId);
});
