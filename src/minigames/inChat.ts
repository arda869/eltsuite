import { createContext, type ReactNode } from 'react';
import type { JSONContent } from '@tiptap/core';

/** Set where a task's content is shown inside a chat: a minigame there is a card that opens over the chat, never the game itself. */
export const ChatGame = createContext<((attrs: JSONContent['attrs']) => ReactNode) | null>(null);
