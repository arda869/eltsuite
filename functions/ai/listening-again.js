import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { isWay } from '../speech/ways.js';
import { calmScript, messyEnough, messyScript } from '../speech/messy.js';
import { plainMediaMessage, wrongWordsMessage } from './media-error.js';

// The words for this go. A messy script stays as it is, and its calm words are kept (calm), so going back gives them again.
export function linesFor(a, way) {
  if (way !== 'messy') return { lines: a.calm ?? calmScript(a.lines), calm: null };
  if (a.lines.some((line) => line.begins)) return { lines: a.lines, calm: a.calm ?? null };
  const calm = calmScript(a.lines), lines = messyScript(calm, a.keep).map(({ speaker, text, begins }) => ({ speaker, text, begins }));
  // A line or two with no room for more keeps the hesitations it was written with.
  return messyEnough(lines) ? { lines, calm } : { lines: a.lines, calm: a.calm ?? null };
}
// “Make it again” before a listening is in a lesson: the same talk by the same voices, in the way asked for. Each go
// has its own takes (round). The one there is stays until the new one is finished (before), and comes back if it fails.
export async function listeningAgain(db, ref, way, fail) {
  if (!isWay(way)) fail('Choose how people speak.');
  await db.runTransaction(async (tx) => {
    const saved = await tx.get(ref), a = saved.data();
    // Pressed twice: it is being made already.
    if (a?.before && ['queued', 'running'].includes(a.status)) return;
    if (a?.kind !== 'audio' || a.existing || a.status !== 'ready' || !a.way) fail('This recording can’t be made again here. Open it in Media Editor.');
    // The same go that failed carries on: its finished lines and its credit are kept.
    const failed = a.againFailed, round = failed?.way === way ? failed.round : Math.max(a.round ?? 0, failed?.round ?? 0) + 1;
    const { lines, calm } = linesFor(a, way);
    tx.update(ref, {
      status: 'queued', error: '', way, plain: false, round, completedLines: round === failed?.round ? failed.done ?? 0 : 0, lines, calm: calm ?? FieldValue.delete(), createdAt: Timestamp.now(), startedAt: null,
      before: { way: a.way, plain: a.plain === true, round: a.round ?? 0, lines: a.lines, ...(a.calm ? { calm: a.calm } : {}) }, againFailed: FieldValue.delete(),
    });
  });
}
/** Whether this go has had its credit. */
export const paidFor = (a) => a.kind === 'audio' && a.paidRound === (a.round ?? 0);
/** What a listening is once a go ended: finished, or the one there was with why the new one isn't here. */
export const againDone = () => ({ before: FieldValue.delete(), againFailed: FieldValue.delete() });
export function againUndone(a, message) {
  return { calm: FieldValue.delete(), ...a.before, status: 'ready', error: '', completedLines: a.before.lines.length, before: FieldValue.delete(), againFailed: { way: a.way, round: a.round, done: a.completedLines ?? 0, error: [plainMediaMessage, wrongWordsMessage].includes(message) ? 'We couldn’t make the recording again. Try again in a moment.' : message } };
}
/** Where a line's take is kept. */
export const takeId = (round, i) => (round ? `${round}_${i}` : String(i));
/** What a teacher's window needs to play a listening before it goes into a lesson. */
export const listeningFacts = (a) => (a.kind === 'audio' && a.status === 'ready' && a.mediaId ? { mediaId: a.mediaId, ...(a.way && !a.existing ? { way: a.way } : {}), plain: a.plain === true, round: a.round ?? 0, ...(a.againFailed ? { againFailed: { way: a.againFailed.way, error: a.againFailed.error, paid: a.paidRound === a.againFailed.round } } : {}) } : {});
