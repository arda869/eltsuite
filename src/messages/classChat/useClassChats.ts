import { useEffect } from 'react';
import { openClassChats, useChats, type Chat } from '../../lib/chat';
import { isClassChat } from '../../lib/classRules';

// A class from before class chats gets its own when somebody first opens the class or Messages: once a visit, the
// server is asked for the ones that aren't there yet.
const asked = new Set<string>();
export function useClassChats(chats: Chat[] | null, classIds: string[]) {
  const missing = chats ? classIds.filter((id) => id && !asked.has(id) && !chats.some((c) => c.classId === id && isClassChat(c))).join() : '';
  useEffect(() => {
    if (!missing) return;
    const ids = missing.split(',').slice(0, 30);
    ids.forEach((id) => asked.add(id));
    openClassChats(ids).catch((e) => console.warn('class chats', e));
  }, [missing]);
}
/** On a class's own page, for whoever has it open. */
export const useMyClassChats = (me: string | undefined, classId: string | undefined) => useClassChats(useChats(classId ? me : undefined), classId ? [classId] : []);
