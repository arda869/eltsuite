import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { GiveError, givePdf } from './give-pdf-core.js';
import { readPdfWith } from './read-pdf.js';

// Gives a PDF to a class (give-pdf-core.js): the server takes the answers out, looks through the learners' copy and
// only then puts it in the class.
export const givePdfToClass = onCall({ region: 'us-central1', maxInstances: 10, timeoutSeconds: 120, memory: '1GiB' }, async req => {
  try {
    const readPdf = async chunks => readPdfWith(await import('pdfjs-dist/legacy/build/pdf.mjs'), new Uint8Array(Buffer.concat(chunks.map(c => Buffer.from(c, 'base64')))));
    return await givePdf({ db: getFirestore(), uid: req.auth?.uid, token: req.auth?.token, data: req.data, readPdf, stamp: FieldValue.serverTimestamp() });
  } catch (e) {
    if (e instanceof GiveError) throw new HttpsError(e.code, e.message, e.reason ? { reason: e.reason } : undefined);
    console.error('givePdfToClass failed', String(e?.message ?? e));
    throw new HttpsError('internal', 'We couldn’t give the PDF to the class just now. Your PDF is safe. Try again.');
  }
});
