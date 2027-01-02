// Cantonese is for the owner's own account, and nobody else: not another super admin, and not somebody signed in as the
// owner's account by a super admin. Every function asks here first, whatever the page did.
import { HttpsError } from 'firebase-functions/v2/https';
import { OWNER } from '../messaging/owner.js';

export const say = (code, message, why) => new HttpsError(code, message, why ? { why } : undefined);
export const okId = v => typeof v === 'string' && v.length > 0 && v.length <= 200 && !v.includes('/') && !/^\.\.?$/.test(v) && !/^__.*__$/.test(v);

/** The owner's own id, or `permission-denied`. */
export function ownerOf(auth) {
  const token = auth?.token ?? {}, email = String(token.email ?? '').toLowerCase();
  if (!auth?.uid || email !== OWNER || token.email_verified !== true || token.proxyBy) throw new HttpsError('permission-denied', 'This page isn’t for this account.');
  return auth.uid;
}

// How much can be asked of the services in a day, and of each kind in a minute: far more than practising takes, and a stop if
// a page ever asks over and over. Kept where no browser reads or writes.
export const A_DAY = { fill: 400, replies: 200, speak: 400, hear: 800, voices: 60, sheet: 600 };
const A_MINUTE = { fill: 60, replies: 30, speak: 60, hear: 30, voices: 10, sheet: 20 };
export async function useOne(db, uid, kind, { many = 1, now = Date.now() } = {}) {
  const ref = db.doc(`cantoneseUse/${uid}`), day = new Date(now).toISOString().slice(0, 10), minute = Math.floor(now / 60e3);
  const full = await db.runTransaction(async tx => {
    const was = (await tx.get(ref)).data() ?? {}, today = was.day === day ? was.today ?? {} : {}, lately = was.minute === minute ? was.lately ?? {} : {};
    if ((today[kind] ?? 0) + many > A_DAY[kind]) return 'day';
    if ((lately[kind] ?? 0) + many > A_MINUTE[kind]) return 'minute';
    tx.set(ref, { day, minute, today: { ...today, [kind]: (today[kind] ?? 0) + many }, lately: { ...lately, [kind]: (lately[kind] ?? 0) + many } });
    return '';
  });
  if (full) throw say('resource-exhausted', full === 'day' ? 'That’s all for today. This starts again tomorrow.' : 'That was a lot at once. Wait a minute, then try again.', 'busy');
}
