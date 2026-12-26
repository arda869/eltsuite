// Sends a teacher's marks (markKeeping.ts). Marks given without a connection wait on this device and go when it is back.
import { ask, tell } from './ask';
import { auth } from './firebase';
import { forgetMark, keepMark, markSaid, marksKept, mergeMark, type MarkGiven } from './markKeeping';
import { NEWER_VERSION, saveMark, type Mark } from './tasks';

const heldUp = (e: unknown) => !navigator.onLine || /(unavailable|deadline-exceeded|aborted|cancelled)$/.test(String((e as { code?: string } | null)?.code ?? ''));
const save = (g: MarkGiven, mark: Mark, was: Mark | null) => saveMark(g.classId, g.taskId, g.learnerUid, g.qid, mark, was, g.itemId, g.version);
let again = 0;

/** One mark, for one learner or for everyone in a group. */
export async function giveMark(given: MarkGiven[]) {
  const uid = auth.currentUser?.uid;
  if (uid) await send(uid, given.map((g) => keepMark(localStorage, uid, g)));
}

async function send(uid: string, given: MarkGiven[]) {
  if (!navigator.onLine) return;
  const done = (g: MarkGiven) => forgetMark(localStorage, uid, g);
  // The learners whose mark another teacher has changed too, with theirs.
  const clash: { g: MarkGiven; theirs: Mark }[] = [];
  let failed = false;
  const newer: MarkGiven[] = [];
  const tried = async (g: MarkGiven, what: () => Promise<Mark | null>) => {
    try { const theirs = await what(); if (theirs) clash.push({ g, theirs }); else done(g); }
    catch (e) {
      if (heldUp(e)) { window.clearTimeout(again); again = window.setTimeout(() => void sendKeptMarks(), 10_000); return; }
      if ((e as { code?: string } | null)?.code === NEWER_VERSION) { done(g); newer.push(g); return; }
      console.error(e); done(g); failed = true;
    }
  };
  await Promise.all(given.map((g) => tried(g, () => save(g, g.mark, g.was))));
  while (clash.length) {
    const [{ g, theirs }] = clash, now = clash.splice(0);
    const mine = await ask(`Another teacher marked ${g.about}’s work too. Which mark should stay? Theirs: ${markSaid(theirs)}. Yours: ${markSaid(g.mark)}.`, { ok: 'Use mine', cancel: 'Keep theirs', danger: false });
    await Promise.all(now.map((x) => { const both = mergeMark(x.g.was, x.g.mark, x.theirs); return tried(x.g, () => save(x.g, mine ? both.mark : both.other, x.theirs)); }));
  }
  if (newer.length) void tell(`${newer[0].about} handed in a new version while you were marking, so we didn’t put this mark on it. Open the work again to mark the new version. You gave:`, { list: [markSaid(newer[0].mark)] });
  if (failed) void tell('We couldn’t save that mark just now. Check your connection, then open the work and mark it again.');
}

let sending = false;
/** The marks still on this device: when the connection is back, and when a class is opened. */
export async function sendKeptMarks() {
  const uid = auth.currentUser?.uid;
  if (!uid || sending) return;
  sending = true;
  try {
    const works = new Map<string, MarkGiven[]>();
    for (const g of marksKept(localStorage, uid)) { const k = `${g.taskId}|${g.qid}|${g.about}|${JSON.stringify(g.mark)}`; works.set(k, [...(works.get(k) ?? []), g]); }
    for (const given of works.values()) await send(uid, given);
  } finally { sending = false; }
}
window.addEventListener('online', () => void sendKeptMarks());
