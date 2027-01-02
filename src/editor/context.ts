import { createContext, useContext } from 'react';

// Class information that question editors inside the task editor can use.
export type EditorClass = { classId: string; taskContext?: string; taskTitle?: string; lessonTitle?: string; lessonId?: string; /** Where a minigame in this task can have its own link to play. */ games?: { place: (gameId: string) => import('../minigames/share').MiniPlace; uid: string; save: () => Promise<unknown> }; classmates: { id: string; name: string }[]; /** The task is in a test or an exam, with the word for it: its recordings show no script there. */ test?: 'test' | 'exam'; /** The question window of Messages (messages/ask): the question is the whole page, so its options show as learners get them, with everything to set it at the right. */ asking?: boolean };
export const EditorClassContext = createContext<EditorClass>({ classId: '', classmates: [] });
export const useEditorClass = () => useContext(EditorClassContext);
