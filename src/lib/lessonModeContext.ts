import { createContext, useContext } from 'react';
import type { LessonMode } from './lessonMode';

/** The mode of the lesson being edited (lessonMode.ts), for elements that work better one way than the other. */
export const LessonModeContext = createContext<LessonMode | undefined>(undefined);
export const useLessonMode = () => useContext(LessonModeContext);
