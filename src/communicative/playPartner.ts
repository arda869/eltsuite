import type { JSONContent } from '@tiptap/core';
import type { ActivityKind } from './model';

// A teacher who plays with one learner (“Play with …”, lib/playWith.tsx): they take a place in the room as a player.
// The server uses this file too (engine.ts).

/** The activities where a second player has something to do that nobody else can. The others stay one shared board: the teacher
 *  helps there, as always. */
export const PARTNER_KINDS: readonly ActivityKind[] = [];
const holds = (n: JSONContent): boolean => n.type === 'miniGame' || (n.type === 'communicativeActivity' && PARTNER_KINDS.includes(n.attrs?.kind)) || !!n.content?.some(holds);
/** Whether a task has a game or an activity the teacher can play in. */
export const playsForTwo = (content: JSONContent) => holds(content);
