import { onCall } from 'firebase-functions/v2/https';
import { getFirestore } from 'firebase-admin/firestore';
import { answerVisitorFor, visitorDoorFor } from './visitors-core.js';

// The page behind a class's link, open to people without an account, and the teacher's answer at the door.
export const visitorDoor = onCall({ region: 'us-central1', invoker: 'public', maxInstances: 10, concurrency: 80, timeoutSeconds: 30 }, (req) => visitorDoorFor({ db: getFirestore(), uid: req.auth?.uid ?? null, data: req.data }));
export const answerVisitor = onCall({ region: 'us-central1', maxInstances: 5, concurrency: 40, timeoutSeconds: 30 }, (req) => answerVisitorFor({ db: getFirestore(), caller: req.auth, data: req.data }));
