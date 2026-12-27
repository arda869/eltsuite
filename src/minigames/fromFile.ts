import { getDoc } from 'firebase/firestore';
import { carryMedia, mediaIds, remap } from '../lib/fullcopy';
import { mediaDoc } from '../lib/media';
import type { SharedDoc } from '../lib/sharedDocs';
import { MINI_SETTINGS, newMini, wholeItems, type MiniGame } from './model';

// A minigame file's game, for a lesson: a copy of its own, with the pictures and recordings copied to where the lesson
// keeps its media (the same as when a task is copied or pasted). Nothing ties the two together afterwards.

/** The file's game as it is kept in a lesson: whole, and with the file's name for its title. */
export function gameInFile(d: Pick<SharedDoc, 'title' | 'mini'>): MiniGame {
  const m = structuredClone(d.mini ?? {}) as Partial<MiniGame>;
  // A file nobody has named gives the game no title, as with a new one.
  return { ...newMini(), ...m, items: wholeItems(m.items), settings: { ...MINI_SETTINGS, ...m.settings }, title: /^Untitled minigame( \(\d+\))?$/.test(d.title.trim()) ? '' : d.title.trim() };
}

/** Throws when a picture or a recording couldn't be copied, so a game never goes in without what it had. */
export async function gameForLesson(d: SharedDoc, space: string): Promise<MiniGame> {
  const game = gameInFile(d), from = 'doc:' + d.id, ids = new Set<string>();
  mediaIds(game, ids);
  // One that has gone from the file is missing there too, and stops nothing.
  const there = (await Promise.all([...ids].map(async (id) => ((await getDoc(mediaDoc(from, id))).exists() ? [id] : [])))).flat();
  const map = await carryMedia(from, space, [game]);
  if (there.some((id) => !map[id])) throw new Error('A picture or recording could not be copied.');
  return remap(game, map) as MiniGame;
}
