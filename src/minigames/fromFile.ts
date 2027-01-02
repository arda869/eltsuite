import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { carryMedia, mediaIds, remap } from '../lib/fullcopy';
import { mediaDoc } from '../lib/media';
import type { SharedDoc } from '../lib/sharedDocs';
import { MINI_SETTINGS, newMini, wholeItems, type MiniGame } from './model';
import { inOrderOf } from './sameOrder';

// A minigame file's game, for a lesson: a copy of its own, with the pictures and recordings copied to where the lesson
// keeps its media (the same as when a task is copied or pasted). A change in the file never changes it. It remembers its file, so the
// teacher can copy the game again (CopyAgain.tsx).

/** The file's game as it is kept in a lesson: whole, and with the file's name for its title. */
export function gameInFile(d: Pick<SharedDoc, 'title' | 'mini'>): MiniGame {
  const { from: _, ...m } = structuredClone(d.mini ?? {}) as Partial<MiniGame>;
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
  if (there.some((id) => !map[id])) throw new Error('We couldn’t copy a picture or recording.');
  // In a message it stays as it was sent, and says nothing of the file.
  return { ...(remap(game, map) as MiniGame), ...(space.startsWith('chat:') ? {} : { from: { id: d.id, title: d.title.trim(), at: Date.now() } }) };
}

/** The game in a lesson made from its file again. Its lines stay in the order they have here, because learners' answers are kept by place. */
export async function gameAgain(was: MiniGame, space: string): Promise<MiniGame> {
  // One deleted for good can't be read, as one that is no longer shared can't.
  const s = await getDoc(doc(db, 'sharedDocs', was.from!.id)).catch((e) => { if ((e as { code?: string }).code === 'permission-denied') return null; throw e; }), d = s?.exists() ? ({ id: s.id, ...s.data() } as SharedDoc) : null;
  if (!d || d.deletedAt || !d.mini) throw Object.assign(new Error('gone'), { gone: true });
  const game = await gameForLesson(d, space);
  return game.game === was.game ? { ...game, items: inOrderOf(was.items, game.items) } : game;
}
