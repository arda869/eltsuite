import { auth } from '../lib/firebase';
import { archiveGet, archiveRemove, archiveRestore } from '../lib/archive';

// Photos added to a chat's writing box from the device. Each is saved in My Files as it is added, like every picture. One
// that is taken out of the box before the message goes was only there for it, so it goes from My Files too (to the bin),
// and comes back with Undo. A picture that was in My Files before is never in this list, and stays as it is.

type Photo = { space: string; src: string; file: string; /** It has been seen in the writing box: not in a question's window. */ boxed?: boolean; gone?: boolean };
const KEY = 'll.boxPhotos'; // as long as the draft itself (lib/drafts)
const read = (): Photo[] => { try { return JSON.parse(sessionStorage.getItem(KEY) ?? '[]') as Photo[]; } catch { return []; } };
const write = (l: Photo[]) => { try { sessionStorage.setItem(KEY, JSON.stringify(l.slice(-40))); } catch { /* the photo stays in My Files */ } };

/** A photo from the device, kept in My Files as `file`. */
export const boxAdded = (space: string, src: string, file: string) => write([...read(), { space, src, file }]);
/** The message went: what was in it is no longer waiting. */
export const boxSent = (space: string) => { window.clearTimeout(timer); write(read().filter((p) => p.space !== space || p.gone || !p.boxed)); };

let timer = 0;
/** What the writing box of this chat holds now. */
export function boxHas(space: string, content: unknown) {
  const list = read();
  if (!list.some((p) => p.space === space)) return;
  const words = JSON.stringify(content ?? null), has = (p: Photo) => words.includes(JSON.stringify(p.src));
  write(list.map((p) => (p.space === space && has(p) ? { ...p, boxed: true } : p)));
  window.clearTimeout(timer);
  timer = window.setTimeout(() => void tidy(space, has), 800);
}
async function tidy(space: string, has: (p: Photo) => boolean) {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  for (const p of read().filter((x) => x.space === space && x.boxed && has(x) === !!x.gone)) {
    const gone = !p.gone;
    write(read().map((x) => (x.file === p.file ? { ...x, gone } : x)));
    try {
      const f = await archiveGet(uid, p.file);
      // Used somewhere else in the meantime, or deleted by hand: it is left alone.
      if (!f || (gone ? f.deletedAt || Object.keys(f.copies ?? {}).length : !f.deletedAt)) continue;
      if (gone) await archiveRemove(uid, p.file); else await archiveRestore(uid, f);
    } catch (e) { console.error(e); }
  }
}
