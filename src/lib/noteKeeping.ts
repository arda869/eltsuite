// Notes and correction codes a teacher is still putting on a learner's writing. They are the teacher's own until Done,
// as marks are (markDrafts.ts), and wait on this device when Done is pressed without a connection (giveNotes.ts).
// Only type imports here, so the rules can be tested in Node.
import type { Annotation, Reply } from './annotations';
import type { Correction } from './tasks';

/** `version`: which version of the work the teacher read (versionOf in versions.ts). */
export type NoteDraft = Pick<Annotation, 'start' | 'end' | 'quote' | 'kind' | 'code' | 'color'> & { id: string; qid: string; replies: Reply[]; version: number };
/** `asks`: the writing the learner is asked to correct, by question. */
export type NotesDraft = { notes: NoteDraft[]; asks: Record<string, Correction> };
export const NO_NOTES: NotesDraft = { notes: [], asks: {} };
export const hasNotes = (d: NotesDraft) => d.notes.length > 0 || Object.keys(d.asks).length > 0;

/** Notes on their way: `seen` is whose copy the teacher read, of everyone in the group. */
export type NotesGiven = NotesDraft & { classId: string; itemId: string; taskId: string; uids: string[]; seen: string; learnerId: string; about: string };

/** Sending one twice puts it in the same place, never beside itself. */
export const sentId = (draftId: string, uid: string) => `${draftId}-${uid}`;
/** The drafts that are in already (sent from another tab, or as the connection went) are not drafts any more. */
export const notIn = (notes: NoteDraft[], sent: { id: string }[]) => notes.filter((n) => !sent.some((a) => a.id.startsWith(n.id + '-')));
/** The learner handed in again: notes whose words are still there go on with them. The others keep their old version, so
 * the page shows them apart (AnswerMarkup.tsx) and they aren't sent. */
export function settled(d: NotesDraft, now: (qid: string) => { text: string; version: number }): NotesDraft {
  return { ...d, notes: d.notes.map((n) => {
    const { text, version } = now(n.qid);
    if (n.version === version) return n;
    const at = text.slice(n.start, n.end) === n.quote ? n.start : text.indexOf(n.quote);
    return at < 0 || !n.quote ? n : { ...n, start: at, end: at + n.quote.length, version };
  }) };
}
/** Two lots of drafts for the same work, each note once. */
export const joinNotes = (a: NotesDraft, b: NotesDraft): NotesDraft => ({ notes: [...a.notes, ...b.notes.filter((n) => !a.notes.some((x) => x.id === n.id))], asks: { ...b.asks, ...a.asks } });
/** A draft as the page shows a note. */
export const asNote = (n: NoteDraft, taskId: string, learnerUid: string): Annotation => ({ ...n, taskId, learnerUid, target: 'answer', visibility: 'private' });

type Kept = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;
const PRE = 'notes:';
const keyOf = (uid: string, g: Pick<NotesGiven, 'classId' | 'taskId' | 'seen'>) => `${PRE}${uid}:${g.classId}:${g.taskId}:${g.seen}`;
const read = (box: Kept, k: string) => { try { return JSON.parse(box.getItem(k) ?? 'null') as NotesGiven | null; } catch { return null; } };
/** This teacher's notes that aren't in yet. */
export function notesKept(box: Kept, uid: string): NotesGiven[] {
  const keys: string[] = [];
  try { for (let i = 0; i < box.length; i++) { const k = box.key(i); if (k?.startsWith(`${PRE}${uid}:`)) keys.push(k); } } catch { /* what can't be read isn't sent */ }
  return keys.flatMap((k) => read(box, k) ?? []);
}
/** Kept beside those already waiting for the same work. */
export function keepNotes(box: Kept, uid: string, g: NotesGiven) {
  const was = read(box, keyOf(uid, g));
  const all = { ...g, notes: [...(was?.notes ?? []).filter((n) => !g.notes.some((x) => x.id === n.id)), ...g.notes], asks: { ...was?.asks, ...g.asks } };
  try { box.setItem(keyOf(uid, g), JSON.stringify(all)); } catch { /* no storage: they still go now */ }
}
/** These are in (or taken back); any others for the same work stay. */
export function forgetNotes(box: Kept, uid: string, g: Pick<NotesGiven, 'classId' | 'taskId' | 'seen'>, gone: { notes: string[]; asks: string[] }) {
  const was = read(box, keyOf(uid, g));
  if (!was) return;
  const left = { ...was, notes: was.notes.filter((n) => !gone.notes.includes(n.id)), asks: Object.fromEntries(Object.entries(was.asks).filter(([q]) => !gone.asks.includes(q))) };
  try { if (hasNotes(left)) box.setItem(keyOf(uid, g), JSON.stringify(left)); else box.removeItem(keyOf(uid, g)); } catch { /* nothing kept */ }
}
