import { getFunctions, httpsCallable } from 'firebase/functions';
import { app } from '../lib/firebase';

// A question our written answers didn't match on the device. The server looks through the same answers and sends
// back the id of one, or says that none fits: it never writes an answer of its own.
export type Back = { id?: string; off?: boolean; note?: string };
const NONE: Back = { note: 'I don’t know that one.' };
const RESTED: Back = { note: 'I’ve no more looking-up left today, but the answers I know are still here.' };

export async function askServer(question: string): Promise<Back> {
  try {
    const { data } = await httpsCallable<{ question: string }, { kind: 'answer' | 'off' | 'none' | 'limit'; id?: string }>(getFunctions(app, 'us-central1'), 'askSchwa', { timeout: 15_000 })({ question });
    return data.kind === 'answer' ? { id: data.id } : data.kind === 'off' ? { off: true } : data.kind === 'limit' ? RESTED : NONE;
  } catch {
    return NONE;
  }
}
