// The Surveys app (core.js), as deployed functions.
import { onCall } from 'firebase-functions/v2/https';
import { getFirestore } from 'firebase-admin/firestore';
import { onSchedule } from '../errors/schedule.js';
import { surveyDeskFor, surveyDoorFor, tidySurveyRecords } from './core.js';

/** The maker's side: opening, closing, who is asked, and every result. */
export const surveyDesk = onCall({ region: 'us-central1', maxInstances: 10, concurrency: 20, memory: '512MiB', timeoutSeconds: 60 }, req => surveyDeskFor({ db: getFirestore(), caller: req.auth, data: req.data }));
/** The page people answer on, with an account or without one. */
export const surveyDoor = onCall({ region: 'us-central1', invoker: 'public', maxInstances: 20, concurrency: 40, memory: '512MiB', timeoutSeconds: 30 }, req =>
  surveyDoorFor({ db: getFirestore(), uid: req.auth?.uid ?? null, proxy: !!req.auth?.token?.proxyBy, data: req.data, ip: req.data?.token ? req.rawRequest?.ip || req.rawRequest?.socket?.remoteAddress || '' : '' }));
export const tidySurveys = onSchedule('Tidying: surveys', { schedule: 'every 24 hours', region: 'us-central1', maxInstances: 1, timeoutSeconds: 540, retryCount: 1 }, async () => {
  const done = await tidySurveyRecords(getFirestore());
  if (done.limits || done.gone) console.log('Surveys tidied', done);
});
