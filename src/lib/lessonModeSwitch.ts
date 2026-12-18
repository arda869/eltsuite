import { collection, doc, getDocs, query, updateDoc, where } from 'firebase/firestore';
import { auth, db } from './firebase';
import { showUndo } from '../components/UndoToast';
import { switchedMessage, type LessonMode } from './lessonMode';

// Switching a lesson between online and face-to-face: only its mode is written, so everything in
// it (tasks, paper settings, versions, notes) stays as it was, and switching back loses nothing.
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
  // Lists open in this tab or another (search, My Files) show the new icon straight away.
  const change: ModeChange = { at, mode };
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

// Switch, then say so with Undo. The mode it had before (none for older lessons) is what Undo
// puts back: an older lesson is online either way, so Undo writes online.
export async function switchLessonMode(at: LessonAt, from: LessonMode, to: LessonMode) {
  if (from === to) return;
  await write(at, to);
  showUndo(switchedMessage(to), () => write(at, from));
}
