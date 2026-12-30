import { onCall } from 'firebase-functions/v2/https';
import { getFirestore } from 'firebase-admin/firestore';
import { getDatabase } from 'firebase-admin/database';
import { runCommunicativeActivity } from './service.js';
import { teacherInCopy } from './partner.js';
const RTDB = 'https://lesson-lit-default-rtdb.asia-southeast1.firebasedatabase.app';
export const communicativeActivity = onCall({ region: 'us-central1', maxInstances: 10, timeoutSeconds: 60 }, request => runCommunicativeActivity(getFirestore(), request.auth, request.data, Date.now(), { teacherPlays: teacherInCopy(path => getDatabase(undefined, RTDB).ref(path).get().then(s => s.val())) }));
