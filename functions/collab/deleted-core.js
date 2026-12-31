// A comment somebody deletes goes at once, and the same person can bring it back for a while (Undo). It is never written
// again by a page: it is taken out here, kept where no page can read it, and put back as it was from there. So a comment
// that comes back has the author, words, time, answers and reactions it had, and nothing can be added on the way.
// Where comments are: `doc`, a Collab document (Realtime Database); `file`, any other file; `video`, a moment of a training
// video; `class`, a teacher's marks and comments on a task or an answer. `store` reads and writes; deleted.js has the real one.

import { grantedNow, teachesNow } from '../learning/cover-rules.js';
/** How long Undo works. The scheduled clean-up deletes for good what is older (scripts/file-bin-cleanup.mjs). */
export const UNDO_MS = 60 * 60_000;

const good = (x) => typeof x === 'string' && /^[A-Za-z0-9_~-]{1,200}$/.test(x);
const teaches = (c, uid) => teachesNow(c, uid);

/** The collection a file's or a class's comments are in, or null when it isn't one. */
function collectionOf(at) {
  if (at?.kind === 'file' && good(at.id)) return `sharedDocs/${at.id}/comments`;
  if (at?.kind === 'video' && good(at.classId) && good(at.key)) return `classes/${at.classId}/ttnotes/${at.key}/c`;
  if (at?.kind === 'class' && good(at.classId)) return `classes/${at.classId}/annotations`;
  return null;
}

export function deletedComments(store, { now = Date.now } = {}) {
  // The same people as in the rules for each place (firestore.rules, database.rules.json).
  const mayWrite = async (at, uid) => {
    if (at.kind === 'doc') return grantedNow(await store.live(`collabAccess/${at.key}/comment/${uid}`))
      || (await store.live(`collabAccess/${at.key}/peer/${uid}`) === true && await store.live(`collab/${at.key}/flags/shared`) === true);
    if (at.kind === 'file') { const f = await store.read(`sharedDocs/${at.id}`); return !!f && (f.owner === uid || ['edit', 'comment', 'suggest'].includes(f.members?.[uid]?.role)); }
    const c = await store.read(`classes/${at.classId}`);
    return teaches(c, uid) || (at.kind === 'video' && !!c && !!(await store.read(`classes/${at.classId}/members/${uid}`)));
  };
  const mayDelete = async (at, uid, comment) => {
    if (at.kind === 'doc') return comment.by === uid && await mayWrite(at, uid);
    if (at.kind === 'file') { const f = await store.read(`sharedDocs/${at.id}`); return !!f && (comment.by === uid || f.owner === uid || f.members?.[uid]?.role === 'edit'); }
    return (at.kind === 'video' && comment.by === uid) || teaches(await store.read(`classes/${at.classId}`), uid);
  };

  const remove = async (uid, { at, id, reply }) => {
    if (!good(id) || (reply != null && !good(reply))) return { status: 'refused' };
    if (at?.kind === 'doc') {
      if (!good(at.key)) return { status: 'refused' };
      const path = `collab/${at.key}/c/${id}${reply ? `/r/${reply}` : ''}`, was = await store.live(path);
      if (!was) return { status: 'gone' };
      if (!(await mayDelete(at, uid, was))) return { status: 'refused' };
      return store.takeLive(path, { by: uid, at: now(), place: { kind: 'doc', key: at.key }, id, ...(reply ? { reply } : {}) }, (c) => c.by === uid);
    }
    const col = collectionOf(at), was = col && await store.read(`${col}/${id}`);
    if (!col) return { status: 'refused' };
    if (!was) return { status: 'gone' };
    if (!(await mayDelete(at, uid, was))) return { status: 'refused' };
    // Its answers are of no use without it: they go with it, and come back with it.
    const { kind, id: file, classId, key } = at;
    return store.take(col, id, kind !== 'class' && !was.parent, { by: uid, at: now(), place: kind === 'file' ? { kind, id: file } : kind === 'video' ? { kind, classId, key } : { kind, classId }, id });
  };

  const restore = async (uid, kept) => {
    if (!good(kept)) return { status: 'refused' };
    const k = await store.read(`deletedComments/${kept}`);
    if (!k || k.by !== uid) return { status: 'gone' };
    if (now() - k.at > UNDO_MS) return { status: 'gone' };
    if (!(await mayWrite(k.place, uid)) || !(await mayDelete(k.place, uid, k.was))) return { status: 'refused' };
    if (k.place.kind === 'doc') return store.putLive(kept, `collab/${k.place.key}/c/${k.id}`, k.reply);
    return store.put(kept, collectionOf(k.place), k.was.parent);
  };

  /** `{ at, id, reply }` deletes and says which one was kept; `{ restore }` brings that one back. 'gone': nothing there. */
  return async (uid, data) => (good(uid) ? (data?.restore !== undefined ? restore(uid, data.restore) : remove(uid, data ?? {})) : { status: 'refused' });
}
