import { aiCallable } from '../lib/aiYes';

/** Asks for a first draft of the feedback on one text. It waits beside the text for the teacher (feedback/checks.ts). */
export async function draftWriting(data: { classId: string; itemId: string; taskId: string; qid: string; learnerUid: string }) {
  await aiCallable('writingFeedback', { timeout: 240000 })(data);
}
