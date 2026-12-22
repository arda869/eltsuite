import { createContext, useContext } from 'react';
import type { Interaction } from './interactionRules';

/** The Interaction of the task being edited (Teach live → Interaction), for the activity inside it: its
 *  settings and its picture follow the way the task is done. Without one, the activity's own start applies. */
export const TaskInteractionContext = createContext<Interaction | null | undefined>(undefined);
export const useTaskInteraction = () => useContext(TaskInteractionContext);

/** Learner A's or learner B's half of an activity made as two halves (spot the difference, compare two
 *  accounts, paired crossword), as chosen in the task's version switcher. Without one, both are shown. */
export const ActivityHalfContext = createContext<'A' | 'B' | undefined>(undefined);
export const useActivityHalf = () => useContext(ActivityHalfContext);
