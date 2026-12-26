import { HttpsError } from 'firebase-functions/v2/https';
import { isGenerationAdmin } from '../ai/allowance.js';
import { isWay } from './ways.js';

// Fast and messy is off until a super admin turns it on (Super Admin → Apps, admin/listening.messy). Super admins
// can always use it, to try it. No way is an older page: it works as it did.
export async function checkedWay(db, auth, way) {
  if (way === undefined || way === null) return undefined;
  if (!isWay(way)) throw new HttpsError('invalid-argument', 'Choose how people speak.');
  if (way === 'messy' && (await db.doc('admin/listening').get()).get('messy') !== true && !(await isGenerationAdmin(db, auth)))
    throw new HttpsError('permission-denied', 'Fast and messy isn’t available yet. Choose Careful or Natural.');
  return way;
}
