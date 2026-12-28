import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { getFirestore } from 'firebase-admin/firestore';
import { isGenerationAdmin } from '../ai/allowance.js';
import { monthRange, videoUseReport } from './use-core.js';

/** Super Admin → Use of video. */
export async function videoUseFor(db, auth, data, now = Date.now()) {
  if (!(await isGenerationAdmin(db, auth))) throw new HttpsError('permission-denied', 'Only super admins can see the use of video.');
  if (!monthRange(data?.month)) throw new HttpsError('invalid-argument', 'Choose a month.');
  return videoUseReport(db, data.month, now);
}
export const adminVideoUse = onCall({ region: 'us-central1', maxInstances: 2, timeoutSeconds: 60, memory: '512MiB' }, (req) => videoUseFor(getFirestore(), req.auth, req.data));
