import { collection, doc, getDoc, getDocs, query, updateDoc, where } from 'firebase/firestore';
import { auth, db } from './firebase';
import { showUndo } from '../components/UndoToast';
import { canTeachLive, switchedMessage, type LessonMode } from './lessonMode';
import { isAlone, KIND_LABEL, kindOfItem, newTest, NEW_SELF_PRACTICE } from './itemKind';
import { mayStopTest } from './testChoice';
import { isLive, liveRef, setLive, type LiveState } from './live';
import { ask } from './ask';
import { updateItem, type Item } from './classes';
import { endRace } from '../flash/raceLive';

// Changing a lesson's type (lessonMode.ts): only its mode is written, so everything in
// it (tasks, paper settings, versions, notes) stays as it was, and changing back loses nothing.
// A lesson file keeps its mode on its file; a class lesson on its item in the class.
export type LessonAt = { fileId: string } | { classId: string; itemId: string };

export const MODE_CHANGED = 'elt-lesson-mode';
export type ModeChange = { at: LessonAt; mode: LessonMode };

async function write(at: LessonAt, mode: LessonMode) {
  if ('fileId' in at) await updateDoc(doc(db, 'sharedDocs', at.fileId), { mode });
  else {
    await updateDoc(doc(db, 'classes', at.classId, 'items', at.itemId), { mode });
    // A class lesson shared with colleagues keeps a copy of its details: its icon there follows too.
    const uid = auth.currentUser?.uid;
    if (uid) void getDocs(query(collection(db, 'shares'), where('owner', '==', uid))).then((shares) =>
      Promise.all(shares.docs.filter((s) => s.get('kind') === 'lesson' && s.get('src.classId') === at.classId && s.get('src.itemId') === at.itemId).map((s) => updateDoc(s.ref, { 'item.mode': mode }))),
    ).catch(() => { /* the share keeps its old icon until it is next updated */ });
  }
  announce({ at, mode });
}

// Lists open in this tab or another (search, My Files) show the new icon straight away.
function announce(change: ModeChange) {
  window.dispatchEvent(new CustomEvent<ModeChange>(MODE_CHANGED, { detail: change }));
  try { const ch = new BroadcastChannel(MODE_CHANGED); ch.postMessage(change); ch.close(); } catch { /* no other tabs to tell */ }
}

// Hear about switches made in this tab or another one of this browser.
export function onModeChange(f: (c: ModeChange) => void): () => void {
  const here = (e: Event) => f((e as CustomEvent<ModeChange>).detail);
  window.addEventListener(MODE_CHANGED, here);
  let ch: BroadcastChannel | null = null;
  try { ch = new BroadcastChannel(MODE_CHANGED); ch.onmessage = (e: MessageEvent<ModeChange>) => f(e.data); } catch { /* this tab only */ }
  return () => { window.removeEventListener(MODE_CHANGED, here); ch?.close(); };
}

// A lesson being taught live right now stops being live when its new type has no live lesson, so the
// teacher is asked first. Returns false when they keep it as it is.
async function leaveLive(at: LessonAt, title: string): Promise<boolean> {
  if ('fileId' in at) return true;
  const state = await getDoc(liveRef(at.classId)).then((s) => (s.exists() ? (s.data() as LiveState) : null), () => null);
  if (!isLive(state) || state!.itemId !== at.itemId) return true;
  const ok = await ask(`${title ? `“${title}”` : 'This lesson'} is being taught live. Change it to a lesson with printouts? The live lesson will end for your learners. Their answers are saved.`, { ok: 'End it and change' });
  if (!ok) return false;
  await setLive(at.classId, { teaching: false, sync: false, board: null });
  void endRace(at.classId).catch(() => {});
  return true;
}

// Change a lesson's type, then say so with Undo. The type it had before (none for older lessons) is
// what Undo puts back: an older lesson is online either way, so Undo writes online.
export async function switchLessonMode(at: LessonAt, from: LessonMode, to: LessonMode, title = '') {
  if (from === to) return false;
  if (!canTeachLive(to) && !(await leaveLive(at, title))) return false;
  await write(at, to);
  showUndo(switchedMessage(to), () => write(at, from));
  return true;
}

// Change what something in a class is: one of the three lesson types, or self-practice. Its tasks,
// dates and answers stay as they are. An exam that stops being one opens its answers to learners and
// can't be made an exam again, so that is asked first and has no Undo. A test can change until a learner starts it.
export async function changeKind(classId: string, item: Item, to: LessonMode | 'self') {
  const from = kindOfItem(item), at = { classId, itemId: item.id };
  if (from === to || isAlone(item)) return;
  if (from !== 'self' && from !== 'exam' && from !== 'test' && to !== 'self') return void (await switchLessonMode(at, from as LessonMode, to, item.title));
  if (from === 'self' && to !== 'self' && !canTeachLive(to) && !(await leaveLive(at, item.title))) return;
  if (from === 'test' && !(await mayStopTest(classId, item))) return;
  if (from === 'exam' && !(await ask(`Change the exam “${item.title}” to ${to === 'self' ? 'self-practice' : KIND_LABEL[to].toLowerCase()}? Learners can then open it without a timer, check their answers and see the right ones. You can’t make it an exam again.`, { ok: 'Change it' }))) return;
  const patch = to === 'self' ? { type: NEW_SELF_PRACTICE } : { type: 'lesson' as const, mode: to };
  await updateItem(classId, item.id, from === 'test' ? { ...patch, exam: null, examReleased: false } : patch);
  if (to !== 'self') announce({ at, mode: to });
  if (from === 'exam') return;
  const back = from === 'test' ? newTest(item.exam?.minutes ?? null) : from === 'self' ? { type: item.type } : { type: 'lesson' as const, mode: from as LessonMode };
  showUndo(to === 'self' ? `“${item.title}” is self-practice now. Learners do it in their own time.` : switchedMessage(to), async () => {
    await updateItem(classId, item.id, back);
    if (back.type === 'lesson') announce({ at, mode: from as LessonMode });
  });
}
