import { archiveRemove, archiveRestore, findUses, type ArchiveItem } from '../lib/archive';
import { askChoice } from '../lib/ask';
import { showUndo } from '../components/UndoToast';
import { rowsWillMove } from '../lib/rowMotion';

// A recording or a finished video goes to My Files' recycle bin, with Undo. When lessons use it, they are named first.
// False when the teacher keeps it.
export async function binMedia(uid: string, item: ArchiveItem, is: 'audio' | 'video'): Promise<boolean> {
  const lessons = [...new Set((await findUses(item)).map((u) => `${u.lesson} (${u.cls})`))];
  if (lessons.length && (await askChoice(`Delete “${item.name}”? ${lessons.length === 1 ? 'A lesson uses the recording' : `${lessons.length} lessons use the recording`}:`, { list: lessons, after: `The recording goes to the recycle bin in My Files for 30 days. After that the recording goes from ${lessons.length === 1 ? 'that lesson' : 'those lessons'} too.`, ok: is === 'video' ? 'Delete video' : 'Delete recording', danger: true })) !== 'ok') return false;
  rowsWillMove('[data-sel]');
  await archiveRemove(uid, item.id, item);
  showUndo(`Deleted “${item.name}”.`, () => archiveRestore(uid, item));
  return true;
}
