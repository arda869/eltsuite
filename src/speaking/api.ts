import { aiCallable } from '../lib/aiYes';
import { liveCallable } from '../ai/live/run';
export async function speakingCall<T = Record<string, unknown>>(data: Record<string, unknown>): Promise<T> {
  return (await aiCallable<Record<string, unknown>, T>('speakingTask', { timeout: 240000 })(data)).data;
}

/** The feedback after a talk: a learner watches the steps, never an unfinished sentence about their English. */
export const speakingFeedback = liveCallable<Record<string, unknown>, { feedback?: import('./types').SpeakingFeedback; /** Their teacher checks it first. */ waiting?: boolean; /** Nothing was said. */ silent?: boolean }>('speakingTask', { timeout: 240000 });
