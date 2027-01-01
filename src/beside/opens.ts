import { createContext } from 'react';

/** The document in a task opens over the page straight away: it is on its own in the class, and what the learner came for.
 *  One they only read has nothing under it, so it closes to the class: how is given here in place of `true`. */
export const OpensWhole = createContext<boolean | (() => void)>(false);

/** The learner’s Hand in, for the bar of the document that covers the page: the same press as at the foot of the task. */
export const HandInHere = createContext<{ off: boolean; busy: boolean; run: () => void } | null>(null);
