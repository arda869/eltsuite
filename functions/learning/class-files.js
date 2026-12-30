import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { classFilesCall, FilesError } from './class-files-core.js';

// A file or a folder of My Files in a class (class-files-core.js): added by its owner, and opened by the class's learners.
export const classFiles = onCall({ region: 'us-central1', maxInstances: 20, memory: '512MiB', timeoutSeconds: 60 }, async req => {
  try {
    return await classFilesCall({ db: getFirestore(), uid: req.auth?.uid, token: req.auth?.token, data: req.data, stamp: FieldValue.serverTimestamp() });
  } catch (e) {
    if (e instanceof FilesError) throw new HttpsError(e.code, e.message);
    console.error('classFiles failed', String(e?.message ?? e));
    throw new HttpsError('internal', 'We couldn’t open this just now. Check your connection and try again.');
  }
});
