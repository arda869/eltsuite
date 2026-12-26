import { Timestamp } from 'firebase-admin/firestore';
import { isWay, wordsFor } from '../speech/ways.js';

// “Make it again” before a listening is in a lesson: the same words by the same voices, in the way asked for. Each go
// has its own takes (round), so what was paid for is never mixed with the new one.
export async function listeningAgain(db, ref, way, fail) {
  if (!isWay(way)) fail('Choose how people speak.');
  await db.runTransaction(async (tx) => {
    const saved = await tx.get(ref);
    if (!saved.exists || saved.get('kind') !== 'audio' || saved.get('existing') || saved.get('status') !== 'ready' || !saved.get('way')) fail('This recording can’t be made again here. Open it in Media Editor.');
    tx.update(ref, { status: 'queued', error: '', way, plain: false, round: (saved.get('round') ?? 0) + 1, completedLines: 0, lines: saved.get('lines').map((line, i) => ({ ...line, text: wordsFor(line.text, way, i) })), createdAt: Timestamp.now(), startedAt: null });
  });
}
/** Where a line's take is kept. */
export const takeId = (round, i) => (round ? `${round}_${i}` : String(i));
/** What a teacher's window needs to play a listening before it goes into a lesson. */
export const listeningFacts = (a) => (a.kind === 'audio' && a.status === 'ready' && a.mediaId ? { mediaId: a.mediaId, ...(a.way && !a.existing ? { way: a.way } : {}), plain: a.plain === true, round: a.round ?? 0 } : {});
