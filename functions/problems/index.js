import { onCall } from 'firebase-functions/v2/https';
import { getFirestore } from 'firebase-admin/firestore';
import { changeProblem, keepProblem } from './keep.js';

// Report a problem, as deployed functions (keep.js).
const small = { region: 'us-central1', maxInstances: 2, concurrency: 20 };
export const reportProblem = onCall(small, (req) => keepProblem(getFirestore(), req.auth, req.data));
export const answerProblem = onCall(small, (req) => changeProblem(getFirestore(), req.auth, req.data));
