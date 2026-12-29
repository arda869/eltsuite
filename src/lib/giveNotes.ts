// Sends a teacher's notes, codes and requests to correct (noteKeeping.ts), with the marks, when they press Done. Without
// a connection they wait on this device and go when it is back, as marks do (giveMarks.ts).
import { getDoc } from 'firebase/firestore';
import { putAnnotations } from './annotations';
import { tell } from './ask';
import { auth } from './firebase';
import { keepDrafts, readDrafts } from './markDrafts';
import { forgetNotes, hasNotes, joinNotes, keepNotes, notesKept, sentId, type NotesDraft, type NotesGiven } from './noteKeeping';
import { answerRef, examAt, setCorrection, type AnswerDoc } from './tasks';
import { versionOf } from './versions';

const heldUp = (e: unknown) => !navigator.onLine || /(unavailable|deadline-exceeded|aborted|cancelled)$/.test(String((e as { code?: string } | null)?.code ?? ''));
let again = 0;

/** What couldn't go comes back, for the teacher to look at: it is still their draft. Nothing comes back while it waits for the connection. */
export async function giveNotes(g: NotesGiven): Promise<NotesDraft> {
  const uid = auth.currentUser?.uid;
  if (!uid || !hasNotes(g)) return { notes: [], asks: {} };
  keepNotes(localStorage, uid, g);
  return send(uid, g);
}

async function send(uid: string, g: NotesGiven): Promise<NotesDraft> {
  const none: NotesDraft = { notes: [], asks: {} };
  if (!navigator.onLine) return none;
  const done = () => forgetNotes(localStorage, uid, g, { notes: g.notes.map((n) => n.id), asks: Object.keys(g.asks) });
  try {
    // Work handed in since it was read: the notes were about other words, so the teacher looks at them again first.
    const now = (await getDoc(answerRef(g.classId, g.taskId, g.seen))).data() as AnswerDoc | undefined;
    const old = g.notes.filter((n) => versionOf(now, n.qid) !== n.version), fresh = g.notes.filter((n) => !old.includes(n));
    const later = Object.keys(g.asks).filter((q) => old.some((n) => n.qid === q));
    // On an exam they wait for the results, for each learner. Not knowing is never taken for “no”: then nothing is sent.
    const held = await Promise.all(g.uids.map(async (to) => (await examAt(g.classId, g.itemId, g.taskId, to)).held));
    if (fresh.length) await putAnnotations(g.classId, g.uids.flatMap((to, i) => fresh.map(({ id, version: _, ...n }) => ({ id: sentId(id, to), note: { ...n, taskId: g.taskId, target: 'answer' as const, visibility: 'private' as const, learnerUid: to }, held: held[i] }))));
    for (const [qid, c] of Object.entries(g.asks)) if (!later.includes(qid)) await Promise.all(g.uids.map((to) => setCorrection(g.classId, g.taskId, to, qid, c)));
    done();
    if (!old.length) return none;
    void tell(`${g.about} handed in a new version while you were marking, so we didn’t send your notes on the one before. They’re still here for you. Open the work again to look at them.`);
    return { notes: old, asks: Object.fromEntries(later.map((q) => [q, g.asks[q]])) };
  } catch (e) {
    if (heldUp(e)) { window.clearTimeout(again); again = window.setTimeout(() => void sendKeptNotes(), 10_000); return none; }
    console.error(e); done();
    void tell('We couldn’t send your notes. They’re still here, and the learner can’t see them yet. Check your connection, then open the work and press Done again.');
    return { notes: g.notes, asks: g.asks };
  }
}

let sending = false;
/** The notes still on this device: when the connection is back, and when a class is opened. */
export async function sendKeptNotes() {
  const uid = auth.currentUser?.uid;
  if (!uid || sending) return;
  sending = true;
  try {
    for (const g of notesKept(localStorage, uid)) {
      const left = await send(uid, g);
      if (!hasNotes(left)) continue;
      const work = { classId: g.classId, taskId: g.taskId, learnerUid: [...g.uids].sort()[0] }, had = await readDrafts(work);
      await keepDrafts({ ...work, learnerId: g.learnerId, itemId: g.itemId }, had.marks, joinNotes(had.notes, left));
    }
  } catch (e) { console.error(e); } finally { sending = false; }
}
window.addEventListener('online', () => void sendKeptNotes());
