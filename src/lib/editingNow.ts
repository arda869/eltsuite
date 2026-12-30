import { useEffect, useRef, useState } from 'react';
import { deleteField, doc, onSnapshot, serverTimestamp, setDoc, updateDoc, type Timestamp } from 'firebase/firestore';
import { db } from './firebase';
import { serverNow } from './serverTime';
import { afterDrawn } from '../typing/after';
import { lessonBase, newId } from './tasks';

// Who is changing which task of a lesson, for the other teachers with the lesson open. It is kept beside the lesson,
// where only its teachers can read it, and written only while somebody is changing something.

type Row = { uid: string; name: string; avatar?: string; taskId: string; at?: Timestamp | null };
export type Editing = { id: string; uid: string; name: string; avatar?: string; /** The same teacher, in another tab or on another device. */ you: boolean };

const TAB = newId() + newId();
const SAY_AGAIN = 30_000, STILL = 90_000, OLD = 3600_000;
const place = (classId: string, itemId: string) => doc(db, ...lessonBase(classId, itemId), 'private', 'editing');
const age = (r: Row) => serverNow() - (r.at?.toMillis?.() ?? serverNow());

export function useEditingNow(classId: string, itemId: string, taskId: string | undefined, me: { uid: string; name: string; avatar?: string } | null) {
  const [rows, setRows] = useState<Record<string, Row>>({}), [, tick] = useState(0);
  const said = useRef<{ taskId: string; at: number } | null>(null), rowsNow = useRef(rows);
  rowsNow.current = rows;
  const on = !!me && !!itemId;
  useEffect(() => {
    setRows({});
    if (!on) return;
    const off = onSnapshot(place(classId, itemId), (s) => {
      // This tab's own row says nothing new here.
      const { [TAB]: _mine, ...now } = (s.data() ?? {}) as Record<string, Row>;
      setRows((was) => (Object.keys(was).length || Object.keys(now).length ? now : was));
    }, () => {});
    const t = window.setInterval(() => { if (Object.keys(rowsNow.current).some((k) => k !== TAB)) tick((n) => n + 1); }, 15_000);
    return () => { off(); window.clearInterval(t); };
  }, [classId, itemId, on]);
  // Gone from the task: the others see it at once. A tab that closes without this is let go after a minute and a half.
  useEffect(() => {
    const stop = () => { if (!said.current) return; said.current = null; void updateDoc(place(classId, itemId), { [TAB]: deleteField() }).catch(() => {}); };
    window.addEventListener('pagehide', stop);
    return () => { window.removeEventListener('pagehide', stop); stop(); };
  }, [classId, itemId, taskId]);
  /** This teacher has just changed the task. */
  const changing = () => {
    if (!me || !taskId || (said.current?.taskId === taskId && Date.now() - said.current.at < SAY_AGAIN)) return;
    said.current = { taskId, at: Date.now() };
    const old = Object.entries(rowsNow.current).filter(([k, r]) => k !== TAB && age(r) > OLD).map(([k]) => [k, deleteField()]);
    const row = { ...Object.fromEntries(old), [TAB]: { uid: me.uid, name: me.name, ...(me.avatar ? { avatar: me.avatar } : {}), taskId, at: serverTimestamp() } };
    // The first letter doesn't wait for it.
    const lesson = place(classId, itemId);
    afterDrawn(() => { if (said.current?.taskId === taskId) void setDoc(lesson, row, { merge: true }).catch(() => {}); });
  };
  const others: Editing[] = Object.entries(rows).filter(([k, r]) => k !== TAB && r?.taskId === taskId && age(r) < STILL)
    .map(([k, r]) => ({ id: k, uid: r.uid, name: r.name || 'Another teacher', avatar: r.avatar, you: r.uid === me?.uid }))
    .sort((a, b) => Number(a.you) - Number(b.you) || a.name.localeCompare(b.name))
    .filter((r, i, all) => all.findIndex((x) => x.uid === r.uid) === i);
  return { others, changing };
}

/** “Beth is editing this task”. */
export function editingSaid(others: Editing[]): string {
  const names = others.filter((o) => !o.you).map((o) => o.name);
  if (!names.length) return others.length ? 'You’re editing this task in another tab or on another device' : '';
  const who = names.length === 1 ? names[0] : names.length === 2 ? names.join(' and ') : `${names[0]} and ${names.length - 1} others`;
  return `${who} ${names.length === 1 ? 'is' : 'are'} editing this task`;
}
