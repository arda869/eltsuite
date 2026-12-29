import { createContext } from 'react';

/** An exam: everyone hears its recordings the same way, so nobody goes back, moves on or slows them down. */
export const HearAlike = createContext(false);
/** The task a recording is in, where its player isn’t told by the task itself (a downloaded lesson). */
export const SoundTask = createContext({ itemId: '', taskId: '' });
