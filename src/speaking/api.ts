import { getFunctions, httpsCallable } from 'firebase/functions';
import { liveCallable } from '../ai/live/run';
import { app } from '../lib/firebase';
export async function speakingCall<T = Record<string, unknown>>(data: Record<string, unknown>): Promise<T> {
  return (await httpsCallable<Record<string, unknown>, T>(getFunctions(app, 'us-central1'), 'speakingTask', { timeout: 240000 })(data)).data;
}

/** The feedback after a talk: a learner watches the steps, never an unfinished sentence about their English. */
export const speakingFeedback = liveCallable<Record<string, unknown>, { feedback?: import('./types').SpeakingFeedback; /** Their teacher checks it first. */ waiting?: boolean; /** Nothing was said. */ silent?: boolean }>('speakingTask', { timeout: 240000 });
