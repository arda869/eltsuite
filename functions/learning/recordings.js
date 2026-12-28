import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';
import { getFirestore } from 'firebase-admin/firestore';
import { daily, recordingAction, RecordingError } from './recording-core.js';

// Records an online lesson and looks after its recordings (recording-core.js). The Daily key stays
// here. Until it is in Secret Manager (functions/learning/recording-preflight.mjs checks at each
// deployment) the function is live without it, and says that recording isn't set up.
const connected = process.env.ELT_RECORDING_CONNECTED === 'true';
const key = connected ? defineSecret('DAILY_API_KEY') : null;

export const lessonRecording = onCall({ region: 'us-central1', secrets: connected ? [key] : [], maxInstances: 4, timeoutSeconds: 60 }, async (req) => {
  // A super admin seeing ELT Suite as someone else doesn't record or open their lessons.
  if (req.auth?.token?.proxyBy) throw new HttpsError('permission-denied', 'Recordings aren’t available in this view.');
  try {
    return await recordingAction({ db: getFirestore(), api: connected ? daily(key.value()) : null, uid: req.auth?.uid, data: req.data });
  } catch (e) {
    if (e instanceof RecordingError) throw new HttpsError(e.code, e.message);
    console.error('lessonRecording failed', req.data?.action, String(e?.message ?? e));
    throw new HttpsError('internal', 'Something went wrong with the recording. Try again in a moment.');
  }
});
