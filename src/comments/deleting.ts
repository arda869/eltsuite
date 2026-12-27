import { useSyncExternalStore } from 'react';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { app } from '../lib/firebase';
import { tell } from '../lib/ask';
import { dismissUndo, showUndo } from '../components/UndoToast';

// Deleting a comment, the same everywhere: it goes at once, with Undo and no question. The server takes it out, keeps
// it for an hour where nobody can read it, and brings back exactly what it took (functions/collab/deleted-core.js).

/** Where it is: a Collab document, another file, a moment of a training video, or a teacher's marks in a class. */
export type CommentPlace = { kind: 'doc'; key: string } | { kind: 'file'; id: string } | { kind: 'video'; classId: string; key: string } | { kind: 'class'; classId: string };
type Which = { id: string; reply?: string | null };
type Answer = { status: 'ok' | 'gone' | 'refused'; kept?: string };
const ask = async (data: object) => (await httpsCallable<object, Answer>(getFunctions(app, 'us-central1'), 'deletedComment', { timeout: 30_000 })(data)).data;

// What this person has just deleted isn't on their screen while it is being taken out.
let gone: ReadonlySet<string> = new Set();
const heard = new Set<() => void>();
const say = (ids: string[], on: boolean) => { const next = new Set(gone); ids.forEach((id) => (on ? next.add(id) : next.delete(id))); gone = next; heard.forEach((f) => f()); };
/** The comments (and answers) not to show, by id. */
export const useDeleted = () => useSyncExternalStore((f) => { heard.add(f); return () => void heard.delete(f); }, () => gone);

/** `what`: “comment”, “reply”, “mark”. `more`: what goes with it on the page and comes back with it. */
export function deleteComment(at: CommentPlace, which: Which | Which[], what = 'comment', more: { back?: () => void } = {}) {
  const all = [which].flat(), ids = all.map((w) => w.reply ?? w.id), place = at.kind === 'doc' ? { ...at, key: at.key.replace(/[.#$[\]]/g, '_') } : at;
  say(ids, true);
  const taken = Promise.all(all.map((w) => ask({ at: place, id: w.id, ...(w.reply ? { reply: w.reply } : {}) }))).then((done) => {
    if (done.some((d) => d.status === 'refused')) throw new Error('refused');
    return done;
  });
  const undo = async () => {
    const kept = (await taken).flatMap((d) => d.kept ?? []);
    if (!kept.length) throw new Error('It had gone already');
    for (const d of await Promise.all(kept.map((k) => ask({ restore: k })))) if (d.status !== 'ok') throw new Error(d.status);
    say(ids, false);
    more.back?.();
  };
  showUndo(`Deleted the ${what}.`, undo);
  taken.catch(() => { say(ids, false); more.back?.(); dismissUndo(); void tell(`We couldn’t delete the ${what} just now. It’s still here. Check your connection and try again.`); });
}
