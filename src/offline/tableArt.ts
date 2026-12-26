import type { MiniLook } from '../minigames/model';

// A picture of each game with cards or boards, in each look, with no words of a lesson in it: under the cover of a
// downloaded one, and behind its start screen. art/<kind>-<look>.webp; a new game needs all three.
const ART = import.meta.glob<string>('./art/*.webp', { eager: true, query: '?url', import: 'default' });
export const tableArt = (kind: string, look: MiniLook) => ART[`./art/${kind}-${look}.webp`];
