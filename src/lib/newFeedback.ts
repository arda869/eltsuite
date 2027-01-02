import { useEffect, useMemo, useState } from 'react';
import { collection, doc, onSnapshot, query, updateDoc, where } from 'firebase/firestore';
import type { Annotation } from './annotations';
import { db } from './firebase';
import { isMarked } from './needs';
import { isProxyTab } from './proxy';
import { examAt, type AnswerDoc, type Mark } from './tasks';

// What a teacher has written on a learner's work that the learner hasn't read yet: a mark or a comment, something to put
// right, a note in the words. It is read when the task is opened. What was read is kept with the learner's own profile
// (users/{uid}.workSeen), so it is read on every device. Nothing on an exam counts before its results are shared.

/** What was read in one task: each mark and correction as it was then, and the time of the newest note. */
export type Seen = { m: string[]; n: number };
type Part = { qid: string; is: string; by?: string };
type Note = Pick<Annotation, 'taskId' | 'qid' | 'at' | 'replies'>;
/** `is`: the kind of work, for the words that tell the learner. */
export type NewFeedback = { itemId: string; taskId: string; qid: string; is: 'writing' | 'work'; /** The teacher it is from, where the work says so. */ by?: string };

/** Work handed in before this was read or not long ago, and nobody knows: only what came after it is called new. */
const SINCE = Date.UTC(2026, 11, 18);
const short = (s: string) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };
// The database gives a mark's fields back in any order.
const sorted = (o?: object) => Object.entries(o ?? {}).sort(([a], [b]) => (a < b ? -1 : 1));
const markIs = (m: Mark) => JSON.stringify([m.score ?? null, m.max ?? null, m.comment ?? '', sorted(m.crit), sorted(m.fields), m.say?.length ?? 0, ...(m.at ? [m.at] : [])]);

/** The marks and corrections a teacher gave on an answer. Work the learner sent back isn't news to them. */
export function partsOf(a: AnswerDoc, since = SINCE): Part[] {
  const handed = Math.max(a.submittedAt ?? 0, a.updatedAt?.toMillis?.() ?? 0);
  return [
    ...Object.entries(a.marks ?? {}).flatMap(([qid, m]) => (handed >= since && isMarked(m) ? [{ qid, is: short(`${qid} ${markIs(m)}`), ...(m.by ? { by: m.by } : {}) }] : [])),
    ...Object.entries(a.corrections ?? {}).flatMap(([qid, c]) => (c && c.status !== 'resubmitted' && c.at >= since ? [{ qid, is: short(`${qid} ${c.status} ${c.at}`), ...(c.by ? { by: c.by } : {}) }] : [])),
  ];
}
/** When a teacher last wrote in a note: the note itself, or a reply. */
const noteAt = (n: Note) => Math.max(n.at?.toMillis?.() ?? 0, ...(n.replies ?? []).filter((r) => r.teacher).map((r) => r.at));
/** Who wrote that last word, if the note says. */
const noteBy = (n: Note) => [...(n.replies ?? [])].filter((r) => r.teacher).sort((a, b) => b.at - a.at)[0]?.name;
const notesAt = (notes: Note[]) => Math.max(0, ...notes.map(noteAt));

/** The first thing to read in each task, the newest work first. */
export function unread(answers: AnswerDoc[], notes: Note[], seen: Record<string, Seen | undefined>, since = SINCE): NewFeedback[] {
  return [...answers].sort((a, b) => (b.submittedAt ?? 0) - (a.submittedAt ?? 0)).flatMap((a) => {
    const was = seen[a.taskId], part = partsOf(a, since).find((p) => !was?.m?.includes(p.is)), note = part ? undefined : notes.find((n) => n.taskId === a.taskId && noteAt(n) > Math.max(was?.n ?? 0, since));
    const qid = part?.qid ?? note?.qid;
    if (!qid) return [];
    const given = a.responses?.[qid], by = part ? part.by : noteBy(note!);
    return [{ itemId: a.itemId, taskId: a.taskId, qid, is: typeof given === 'string' && given.trim().split(/\s+/).length > 7 ? 'writing' : 'work', ...(by ? { by } : {}) }];
  });
}

/** `answers`: the learner's own. `read` keeps that a task's feedback was read. */
export function useNewFeedback(classId: string, uid: string | undefined, answers: AnswerDoc[]) {
  const who = classId && uid && !isProxyTab() ? uid : '';
  const [seen, setSeen] = useState<Record<string, Seen> | null>(null), [notes, setNotes] = useState<Note[] | null>(null), [open, setOpen] = useState<Record<string, boolean>>({});
  useEffect(() => {
    setSeen(null); setNotes(null);
    if (!who) return;
    const stops = [
      onSnapshot(doc(db, 'users', who), (s) => setSeen((s.data()?.workSeen as Record<string, Seen> | undefined) ?? {}), () => {}),
      onSnapshot(query(collection(db, 'classes', classId, 'annotations'), where('learnerUid', '==', who)), (s) => setNotes(s.docs.map((d) => d.data() as Annotation).filter((n) => n.target === 'answer')), () => setNotes([])),
    ];
    return () => stops.forEach((stop) => stop());
  }, [classId, who]);
  // What is new waits for the notes too: read without them, the work would be new again when they come.
  const found = useMemo(() => (seen && notes && who ? unread(answers, notes, seen) : []), [answers, notes, seen, who]);
  // A task the learner can't open now, and an exam whose results aren't shared, say nothing.
  const ask = found.map((f) => `${f.itemId}/${f.taskId}`).join(' ');
  useEffect(() => {
    let on = true;
    for (const at of ask.split(' ').filter(Boolean)) {
      const [itemId, taskId] = at.split('/');
      void examAt(classId, itemId, taskId, who).then((x) => !x.held, () => false).then((ok) => on && setOpen((was) => ({ ...was, [taskId]: ok })));
    }
    return () => { on = false; };
  }, [ask, classId, who]);
  const list = useMemo(() => found.filter((f) => open[f.taskId]), [found, open]);
  const read = (taskId: string) => {
    const a = answers.find((x) => x.taskId === taskId);
    if (!who || !a || !notes) return;
    const now = { m: partsOf(a).map((p) => p.is), n: notesAt(notes.filter((n) => n.taskId === taskId)) };
    setSeen((was) => ({ ...was, [taskId]: now }));
    void updateDoc(doc(db, 'users', who), { [`workSeen.${taskId}`]: now }).catch(() => {});
  };
  return { list, read };
}
