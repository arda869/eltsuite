import { getFunctions, httpsCallable } from 'firebase/functions';
import { app } from '../lib/firebase';
import type { Last, Reply } from '../../functions/schwa/reply.js';

// A question no answer on the device was sure of. The server chooses one of our answers, writes a short one from our
// own facts, says it isn’t sure, or says that the question isn’t about ELT Suite (functions/schwa/reply.js). `last` is
// the question before this one, for “and on paper?”. It is only in the open window and is never kept.
export type Back = Reply | { kind: 'none' | 'limit' };

export async function askServer(question: string, last: Last | null): Promise<Back> {
  try {
    const { data } = await httpsCallable<{ question: string; last?: Last }, Back>(getFunctions(app, 'us-central1'), 'askSchwa', { timeout: 20_000 })(last ? { question, last } : { question });
    return data;
  } catch {
    return { kind: 'none' };
  }
}
