// Blocking, reports and the words we don't allow, as deployed functions.
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { getFirestore } from 'firebase-admin/firestore';
import { blockFor } from './block.js';
import { isSuper } from './people.js';
import { answerReportFor, reportsAfterChange, sendReportFor, takeDownMessage, whyNotSentFor } from './reports.js';
import { changeWords } from './word-list.js';
import { hasWords, hiddenWords, patternNow } from './words.js';

const small = { region: 'us-central1', maxInstances: 5, concurrency: 20 };
export const blockPerson = onCall(small, (req) => blockFor(getFirestore(), req.auth, req.data));
export const sendReport = onCall({ ...small, timeoutSeconds: 120 }, (req) => sendReportFor(getFirestore(), req.auth, req.data));
export const answerReport = onCall(small, (req) => answerReportFor(getFirestore(), req.auth, req.data));
export const whyNotSent = onCall(small, (req) => whyNotSentFor(getFirestore(), req.auth, req.data, { hasWords, patternNow }));

export const reportReaders = onDocumentWritten({ document: 'classes/{classId}', region: 'us-central1', maxInstances: 10, retry: true }, (event) => event.data?.before.exists
  ? reportsAfterChange(getFirestore(), event.params.classId, event.data.before.data(), event.data.after.data()) : null);

export async function wordListFor(db, auth, data) {
  if (!auth?.uid || !(await isSuper(db, auth.token))) throw new HttpsError('permission-denied', 'Only super admins can do this.');
  return changeWords(db, data, auth.uid);
}
export const wordsNotAllowed = onCall(small, (req) => wordListFor(getFirestore(), req.auth, req.data));

/** The rules read a message's plain words. One whose shown words differ from them is looked at here, just after it arrives. */
export async function lookAtMessage(db, chatId, msgId, m) {
  if (!m?.content || m.deleted) return false;
  const pattern = await patternNow(db);
  if (!hiddenWords(pattern, m)) return false;
  const chat = (await db.doc(`chats/${chatId}`).get()).data();
  if (!chat || chat.members.length < 2 || !Object.values(chat.roles ?? {}).includes('learner')) return false;
  return takeDownMessage(db, chatId, msgId);
}
export const messageWords = onDocumentWritten({ document: 'chats/{chatId}/msgs/{msgId}', region: 'us-central1', maxInstances: 10 }, async (event) => {
  const is = event.data?.after.data(), was = event.data?.before.data();
  if (is?.content && JSON.stringify(is.content) !== JSON.stringify(was?.content)) await lookAtMessage(getFirestore(), event.params.chatId, event.params.msgId, is);
});
