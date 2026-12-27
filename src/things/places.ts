import { cardOfKey, hiddenGroups, type AddHost } from '../editor/addCatalogue';
import { isWhole, manyOf, type ThingKind } from './thing';

// Where a copied thing can go. There is no list of its own here: a place takes what its Add window offers
// (src/editor/addCatalogue.ts, and the commands there are for it).

/** The key each one has in the Add windows, which is what decides where it can go. */
export const KEY_OF: Record<Exclude<ThingKind, 'minigame' | 'activity' | 'task'>, string> = { flash: 'flashdeck', map: 'map', chart: 'chart', talk: 'speaking', write: 'writing', say: 'pronunciation', recording: 'media', video: 'media' };
/** Every minigame is in the same group, so any of them answers for all. */
export const keyOf = (k: ThingKind) => (isWhole(k) ? '' : k === 'minigame' ? 'mini-bridge' : KEY_OF[k as keyof typeof KEY_OF]);
export type Has = (host: AddHost, key: string) => boolean;
/** Whether a place takes it: what its Add window offers, and nothing else. `has`: the commands there are for a place. */
export const takes = (host: AddHost, kind: ThingKind, has: Has) => !isWhole(kind) && has(host, keyOf(kind)) && !hiddenGroups(host).includes(cardOfKey(keyOf(kind))?.group ?? 'teacher');

/** Where something was pasted: a place with an Add window, or one that takes no such thing. */
export type Spot = AddHost | 'field' | 'instruction' | 'nowhere';
const IN: Record<Spot, string> = { lesson: 'tasks', document: 'Collab documents', message: 'messages', field: 'text boxes', instruction: 'instructions', nowhere: '' };
/** “Minigames can go in lessons, not in Collab documents.” */
export function cantGo(kind: ThingKind, spot: Spot, has: Has): string {
  const also = (['document', 'message'] as const).filter((h) => h !== spot && takes(h, kind, has)).map((h) => IN[h]);
  const where = ['lessons', ...also], list = where.length > 1 ? `${where.slice(0, -1).join(', ')} and ${where.at(-1)}` : where[0];
  return `${manyOf(kind)} can go in ${list}${spot === 'nowhere' || spot === 'lesson' ? `. Open ${isWhole(kind) ? 'a lesson' : 'a task'}, then paste.` : `, not in ${IN[spot]}.`}`;
}
