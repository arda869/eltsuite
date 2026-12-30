import { createContext } from 'react';

/** The document in a task opens over the page straight away: it is on its own in the class, and what the learner came for.
 *  One they only read has nothing under it, so it closes to the class: how is given here in place of `true`. */
export const OpensWhole = createContext<boolean | (() => void)>(false);
