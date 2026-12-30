import type { JSONContent } from '@tiptap/core';
import type { ActivityKind } from './model';
import { isPair } from '../lib/calendarPair';

// Where a teacher can play with one learner (“Play with …”, lib/playWith.tsx). How they do: playPartner.ts.
/** The activities where a second player has something to do that nobody else can. The others stay one shared board, or the
 *  teacher runs them: the teacher helps there, as always. */
export const PARTNER_KINDS: readonly ActivityKind[] = ['board', 'dominoes', 'memory', 'strips', 'ranking', 'cue', 'survey', 'findSomeone', 'opinion', 'spot', 'taboo', 'guessChart', 'passWrite', 'snap', 'counters',
  'goFish', 'ships', 'secretPicture', 'compareAccounts', 'findPartner', 'backToBoard', 'pairedCrossword'];
const holds = (n: JSONContent): boolean => n.type === 'miniGame' || (n.type === 'communicativeActivity' && PARTNER_KINDS.includes(n.attrs?.kind)) || (n.type === 'calendar' && isPair(n.attrs ?? {})) || !!n.content?.some(holds);
/** Whether a task has a game or an activity the teacher can play in. */
export const playsForTwo = (content: JSONContent) => holds(content);
