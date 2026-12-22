import { createContext, useContext } from 'react';
import type { Interaction } from './interactionRules';

/** The Interaction of the task being edited (Teach live → Interaction), for the activity inside it: its
 *  settings and its picture follow the way the task is done. Without one, the activity's own start applies. */
export const TaskInteractionContext = createContext<Interaction | null | undefined>(undefined);
export const useTaskInteraction = () => useContext(TaskInteractionContext);
