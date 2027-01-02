import { createContext } from 'react';

/** An exam: everyone hears its recordings the same way, so nobody goes back, moves on or slows them down. */
export const HearAlike = createContext(false);
/** The task a recording is in, where its player isn’t told by the task itself (a downloaded lesson). */
export const SoundTask = createContext({ itemId: '', taskId: '' });
/** The learner whose plays are kept, where a recording has a number of them. Empty: a teacher trying it, or a downloaded lesson.
 *  null: a teacher reading a learner’s work, who can play it as often as they like. */
export const KeepPlays = createContext<string | null>('');
/** The learner's answers to the task are in: what they marked can be heard again. 'none': the task asks nothing, so there
 *  is no such moment. They can mark while they listen, and hear it again once they can't play it any more. */
export const AnswersIn = createContext<boolean | 'none'>(false);
/** The teacher's own screen in a lesson that is on: marks made since then are shown, with names at a press. null on a
 *  screen that learners can see: full screen, a shared screen, or while the live answers have a window of their own. */
export const OwnScreen = createContext<{ since: number } | null>(null);
