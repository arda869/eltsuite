import { createContext } from 'react';
/** The two looks of the talking moment being compared. Only the test page chooses one: without it nothing changes. */
export type TalkLook = 'a' | 'b';
export const TalkLookChoice = createContext<TalkLook | null>(null);
