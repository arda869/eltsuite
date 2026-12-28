import { onCall } from 'firebase-functions/v2/https';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import { learningClassService } from './learning-core.js';

/** Joining a class as a learner from a teacher's account, opening it, and what the teacher's pages show of it. */
export const learningClass = onCall({ region: 'us-central1', maxInstances: 10 }, req => learningClassService(getFirestore(), getAuth(), req.auth, req.data));
