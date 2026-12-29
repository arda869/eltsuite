// A minigame's link and its clean-up (link.js), as deployed functions.
import { onCall } from 'firebase-functions/v2/https';
import { onSchedule } from '../errors/schedule.js';
import { getFirestore } from 'firebase-admin/firestore';
import { minigameLinkService, minigamePlayService, tidyMinigameLinks } from './link.js';

export const minigameLink = onCall({ region: 'us-central1', maxInstances: 10 }, req => minigameLinkService(getFirestore(), req.auth, req.data));
export const minigamePlay = onCall({ region: 'us-central1', maxInstances: 20, concurrency: 40, invoker: 'public' }, req =>
  minigamePlayService(getFirestore(), req.data, req.rawRequest?.ip || req.rawRequest?.socket?.remoteAddress || ''));
export const tidyMinigames = onSchedule('Tidying: minigame results', { schedule: 'every 24 hours', region: 'us-central1', maxInstances: 1, timeoutSeconds: 540, retryCount: 1 }, async () => {
  const done = await tidyMinigameLinks(getFirestore());
  if (done.plays || done.shares) console.log('Minigame results tidied', done);
});
