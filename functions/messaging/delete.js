import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { getFirestore } from 'firebase-admin/firestore';
import { eraseChat } from './class-shut.js';
import { bothKeep } from './class-rules.js';
import { inChatNow } from '../learning/cover-rules.js';

export async function deleteConversationFor(db, auth, data) {
  if (!auth?.uid) throw new HttpsError('unauthenticated', 'Sign in to delete a chat.');
  const id = String(data?.chatId ?? '');
  if (!id || id.length > 200 || id.includes('/')) throw new HttpsError('invalid-argument', 'Choose a chat to delete.');
  const profile = await db.doc(`users/${auth.uid}`).get();
  const me = profile.get('role') === 'learner' ? profile.get('learnerId') : auth.uid;
  const ref = db.doc(`chats/${id}`);
  const chat = await ref.get();
  if (!chat.exists) return { deleted: true };
  // A teacher and a learner each keep their own side, also in a past class. A page opened before this still asks.
  if (bothKeep(chat.data(), profile.get('role') === 'teacher')) throw new HttpsError('permission-denied', 'Nobody can delete a chat between a teacher and a learner for both of them. Open the page again to delete the chat from your own list.');
  // A chat of a past class: any teacher of that class, for everyone. Nobody else, whoever started it.
  if (chat.get('shut')) {
    const c = (await db.doc(`classes/${chat.get('classId')}`).get()).data(), inIt = inChatNow(chat.data(), auth.uid);
    if (profile.get('role') !== 'teacher' || !(c ? c.teacherId === auth.uid || c.coTeachers?.[auth.uid]?.role === 'co' : inIt)) throw new HttpsError('permission-denied', 'Only a teacher of the class can delete this chat for good.');
  } else if (chat.get('createdBy') !== me || !inChatNow(chat.data(), me)) throw new HttpsError('permission-denied', 'Only the person who started this chat can delete it for everyone.');
  if ((await db.doc(`accounts/${auth.uid}`).get()).get('suspended') === true) throw new HttpsError('permission-denied', 'This account is suspended.');
  // A parent-only delete leaves messages, answers and media underneath it in Firestore.
  // Recursive deletion keeps those private records in the same lifecycle as the chat.
  await eraseChat(db, ref);
  return { deleted: true };
}

export const deleteConversation = onCall({ region: 'us-central1', maxInstances: 5, timeoutSeconds: 120 }, (req) =>
  deleteConversationFor(getFirestore(), req.auth, req.data));
