// The live lesson service (session.js) and its clean-up, as deployed functions.
import { onCall } from 'firebase-functions/v2/https';
import { onSchedule } from '../errors/schedule.js';
import { getAuth } from 'firebase-admin/auth';
import { getDatabase } from 'firebase-admin/database';
import { getFirestore } from 'firebase-admin/firestore';
import { lessonSessionService, tidySessions } from './session.js';

const RTDB = 'https://lesson-lit-default-rtdb.asia-southeast1.firebasedatabase.app';
const services = () => ({ realtime: getDatabase(undefined, RTDB), identities: getAuth() });

export const lessonSession = onCall({ region: 'us-central1', maxInstances: 20, concurrency: 20, memory: '512MiB', timeoutSeconds: 180, invoker: 'public' }, request =>
  lessonSessionService(getFirestore(), request.auth, request.data, Date.now(), { ...services(), ip: request.rawRequest?.ip }));

export const tidyLessonSessions = onSchedule('Tidying: live lessons with a code', { schedule: 'every 5 minutes', region: 'us-central1', maxInstances: 1, memory: '512MiB', timeoutSeconds: 540, retryCount: 1 }, async () => {
  const done = await tidySessions(getFirestore(), Date.now(), services());
  if (done.ended || done.guests || done.deleted || done.failed) console.log('Live lessons tidied', done);
});
