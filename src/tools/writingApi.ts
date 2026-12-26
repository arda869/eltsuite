import { getFunctions, httpsCallable } from 'firebase/functions';
import { app } from '../lib/firebase';

/** Asks for a first draft of the feedback on one text. It waits beside the text for the teacher (feedback/checks.ts). */
export async function draftWriting(data: { classId: string; itemId: string; taskId: string; qid: string; learnerUid: string }) {
  await httpsCallable(getFunctions(app, 'us-central1'), 'writingFeedback', { timeout: 240000 })(data);
}
