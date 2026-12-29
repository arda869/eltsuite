import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';
import { getFirestore } from 'firebase-admin/firestore';
import { getDatabase } from 'firebase-admin/database';
import { superAdmin } from '../messaging/start.js';
import { takeDailyRooms } from '../learning/call-rooms.js';
import { callKeys } from './keys.js';
import { turnService } from './turn.js';
import { sfuService } from './sfu.js';
import { answerTracks, chooseClass, chosenClasses, classOf, classOff, classRemove, joinClassCall, leaveClassCall, sendTracks, sizeTracks, spareRoom, stopTracks, takeTracks } from './classCall.js';
import { CallRefused, callTools, joinOwnCall, leaveOwnCall, relayForStudio, relayUsed, removeOne, turnOff } from './own-core.js';

// Calls on our own tool (own-core.js). The relay's key stays here. Until both of its secrets are there
// (functions/calls/preflight.mjs looks at each release) this is live without them, and every call is on Daily.
const RTDB = 'https://lesson-lit-default-rtdb.asia-southeast1.firebasedatabase.app';
const { keys, connected, classes, proven } = callKeys();
const keyId = connected ? defineSecret('CLOUDFLARE_TURN_KEY_ID') : null, token = connected ? defineSecret('CLOUDFLARE_TURN_KEY_TOKEN') : null;
const appId = classes ? defineSecret('CLOUDFLARE_SFU_APP_ID') : null, appToken = classes ? defineSecret('CLOUDFLARE_SFU_APP_TOKEN') : null;

const SFU_STEPS = new Set(['send', 'stop', 'take', 'answer', 'sizes']);
export const ownCall = onCall({ region: 'us-central1', secrets: [...(connected ? [keyId, token] : []), ...(classes ? [appId, appToken] : [])], maxInstances: 10, timeoutSeconds: 60 }, async (req) => {
  // A super admin seeing ELT Suite as someone else doesn't join their calls.
  if (req.auth?.token?.proxyBy) throw new HttpsError('permission-denied', 'Calls are unavailable in this view.');
  const data = req.data ?? {}, uid = req.auth?.uid;
  // Someone with the call's link may have no account. They are never let in here: the call goes to Daily for them.
  if (!uid && !(data.do === 'join' && data.code)) throw new HttpsError('unauthenticated', 'Sign in first.');
  const db = getFirestore();
  const it = {
    db, uid, data, keys, proven, rtdb: getDatabase(undefined, RTDB),
    turn: connected ? turnService({ keyId: keyId.value().trim(), token: token.value().trim() }) : null,
    sfu: classes ? sfuService({ appId: appId.value().trim(), token: appToken.value().trim() }) : null,
    daily: async (by, what, learner) => (await takeDailyRooms(db, by, [what], learner))[0],
  };
  try {
    // A super admin only.
    if (['tools', 'check', 'class', 'classes'].includes(data.do) && !(await superAdmin(db, req.auth.token))) throw new HttpsError('permission-denied', 'Only a super admin can see this.');
    // A class's call is called “class-…” to its pages.
    const inClass = !!classOf(data.call);
    if (SFU_STEPS.has(data.do) && !it.sfu) throw new HttpsError('failed-precondition', 'Class calls on our own tool aren’t set up.');
    switch (data.do) {
      case 'join': return await (inClass ? joinClassCall : joinOwnCall)(it);
      case 'left': return await (inClass ? leaveClassCall : leaveOwnCall)(it);
      case 'off': return await (data.in === 'class' ? classOff : turnOff)(it);
      case 'remove': return await (data.in === 'class' ? classRemove : removeOne)(it);
      case 'send': return await sendTracks(it);
      case 'stop': return await stopTracks(it);
      case 'take': return await takeTracks(it);
      case 'answer': return await answerTracks(it);
      case 'sizes': return await sizeTracks(it);
      case 'spare': return await spareRoom(it);
      case 'studio': return await relayForStudio(it);
      case 'used': return await relayUsed(it);
      case 'tools':
      case 'check': return await callTools(it);
      case 'class': return await chooseClass(it);
      case 'classes': return await chosenClasses(it);
      default: throw new HttpsError('invalid-argument', 'Choose what to do.');
    }
  } catch (e) {
    if (e instanceof HttpsError) throw e;
    if (e instanceof CallRefused) throw new HttpsError(e.code, e.message, e.details);
    console.error('ownCall failed', String(data.do), String(e?.message ?? e));
    throw new HttpsError('internal', 'Something went wrong with the call. Try again in a moment.');
  }
});
