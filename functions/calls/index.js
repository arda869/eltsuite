import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';
import { getFirestore } from 'firebase-admin/firestore';
import { getDatabase } from 'firebase-admin/database';
import { superAdmin } from '../messaging/start.js';
import { takeDailyRooms } from '../learning/call-rooms.js';
import { callKeys } from './keys.js';
import { turnService } from './turn.js';
import { CallRefused, callTools, joinOwnCall, leaveOwnCall, relayForStudio, relayUsed, removeOne, turnOff } from './own-core.js';

// Calls on our own tool (own-core.js). The relay's key stays here. Until both of its secrets are there
// (functions/calls/preflight.mjs looks at each release) this is live without them, and every call is on Daily.
const RTDB = 'https://lesson-lit-default-rtdb.asia-southeast1.firebasedatabase.app';
const { keys, connected } = callKeys();
const keyId = connected ? defineSecret('CLOUDFLARE_TURN_KEY_ID') : null, token = connected ? defineSecret('CLOUDFLARE_TURN_KEY_TOKEN') : null;

export const ownCall = onCall({ region: 'us-central1', secrets: connected ? [keyId, token] : [], maxInstances: 10, timeoutSeconds: 60 }, async (req) => {
  // A super admin seeing ELT Suite as someone else doesn't join their calls.
  if (req.auth?.token?.proxyBy) throw new HttpsError('permission-denied', 'Calls are unavailable in this view.');
  const data = req.data ?? {}, uid = req.auth?.uid;
  // Someone with the call's link may have no account. They are never let in here: the call goes to Daily for them.
  if (!uid && !(data.do === 'join' && data.code)) throw new HttpsError('unauthenticated', 'Sign in first.');
  const db = getFirestore();
  const it = {
    db, uid, data, keys, rtdb: getDatabase(undefined, RTDB),
    turn: connected ? turnService({ keyId: keyId.value().trim(), token: token.value().trim() }) : null,
    daily: async (by, what, learner) => (await takeDailyRooms(db, by, [what], learner))[0],
  };
  try {
    switch (data.do) {
      case 'join': return await joinOwnCall(it);
      case 'left': return await leaveOwnCall(it);
      case 'off': return await turnOff(it);
      case 'remove': return await removeOne(it);
      case 'studio': return await relayForStudio(it);
      case 'used': return await relayUsed(it);
      case 'tools':
      case 'check':
        if (!(await superAdmin(db, req.auth.token))) throw new HttpsError('permission-denied', 'Only a super admin can see this.');
        return await callTools(it);
      default: throw new HttpsError('invalid-argument', 'Choose what to do.');
    }
  } catch (e) {
    if (e instanceof HttpsError) throw e;
    if (e instanceof CallRefused) throw new HttpsError(e.code, e.message);
    console.error('ownCall failed', String(data.do), String(e?.message ?? e));
    throw new HttpsError('internal', 'Something went wrong with the call. Try again in a moment.');
  }
});
