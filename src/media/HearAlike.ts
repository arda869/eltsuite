import { createContext } from 'react';

/** An exam: everyone hears its recordings the same way, so nobody goes back, moves on or slows them down. */
export const HearAlike = createContext(false);
/** The task a recording is in, where its player isn’t told by the task itself (a downloaded lesson). */
export const SoundTask = createContext({ itemId: '', taskId: '' });
/** The learner whose plays are kept, where a recording has a number of them. Empty: a teacher trying it, or a downloaded lesson.
 *  null: a teacher reading a learner’s work, who can play it as often as they like. */
export const KeepPlays = createContext<string | null>('');
