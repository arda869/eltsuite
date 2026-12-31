import { teachNeedsRoom } from '../lib/lessonRoom';
import { makeThing, makingFile } from '../lib/useMaking';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { collection, doc, getDoc, getDocs, query, updateDoc, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { newSharedDoc, type SharedDoc } from '../lib/sharedDocs';
import { FILE_LESSON, notesRef, tasksCol } from '../lib/tasks';
import type { ImportedTask } from '../lib/textformat';
import { appendTasksFromImport } from '../lib/transfer';
import type { Chosen } from '../lib/interactionChoice';
import type { HubActivity } from './catalog';
import { tasksFor } from './resourceTasks';
import { recordResourceMetric } from './usageMetrics';

// The database gives fields back in an order of its own and drops the ones with nothing in them.
const plain = (v: unknown): unknown => (Array.isArray(v) ? v.map(plain) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined && x !== null).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, plain(x)])) : v);
const same = (a: unknown, b: unknown) => JSON.stringify(plain(a)) === JSON.stringify(plain(b));
// What a task has when it is copied (appendTasksFromImport in lib/transfer.ts). Anything else on it was set by its teacher.
const COPIED = new Set(['kind', 'title', 'instructions', 'instrDoc', 'print', 'content', 'order', 'hidden', 'locked', 'family', 'variant', 'variants', 'layout', 'anchor', 'identity', 'fromHub', 'createdAt', 'updatedAt']);
// An Interaction chosen for the teacher, with the pairs made for it, is not a change of theirs. One they chose is.
const CHOSEN = new Set(['interaction', 'interactionBy', 'interactionNote', 'grouping']);
const newWay = (saved: Chosen, task: ImportedTask) => saved.interactionBy === 'teacher' && saved.interaction !== task.interaction;
const asCopied = (t: Partial<ImportedTask>) => ({ kind: t.kind, title: t.title || 'Untitled task', instructions: t.instructions ?? '', instrDoc: t.instrDoc, print: t.print, content: t.content, hidden: !!t.hidden, locked: !!t.locked, layout: t.layout === 'single' ? undefined : t.layout, anchor: t.anchor, identity: t.identity, fromHub: t.fromHub });

/** Your copy of this edition, when there is one in My Files and nothing in it has been changed. */
async function unchangedCopy(activity: HubActivity, uid: string, tasks: ImportedTask[], style: string | undefined): Promise<string | null> {
  const named = new RegExp(`^${activity.title.trim().slice(0, 120).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}( \\(\\d+\\))?$`);
  const files = (await getDocs(query(collection(db, 'sharedDocs'), where('owner', '==', uid)))).docs.map((d) => ({ ...(d.data() as SharedDoc), id: d.id }))
    .filter((d) => d.kind === 'lesson' && d.standaloneLesson && !d.deletedAt && !d.purgeRequestedAt && named.test(d.title) && d.mode === 'online' && (d.lessonStyle ?? 'adult') === (style ?? 'adult'));
  for (const file of files) {
    const lesson = FILE_LESSON + file.id, saved = (await getDocs(tasksCol(lesson, ''))).docs.map((d) => ({ id: d.id, data: d.data() })).sort((a, b) => a.data.order - b.data.order);
    if (saved.length !== tasks.length || saved.some(({ data }, n) => Object.keys(data).some((k) => data[k] != null && !COPIED.has(k) && !(CHOSEN.has(k) && data.interactionBy)) || newWay(data as Chosen, tasks[n]) || !same(asCopied(data as Partial<ImportedTask>), asCopied(tasks[n])))) continue;
    const notes = await Promise.all(saved.map(({ id }) => getDoc(notesRef(lesson, '', id))));
    if (notes.every((x, n) => String(x.data()?.text ?? '') === (tasks[n].notes ?? '') && (!tasks[n].notes || same(x.data()?.doc, tasks[n].notesDoc)))) return file.id;
  }
  return null;
}

/** Teach live from the Hub: the activity is copied into your My Files as a lesson of your own (its
 * learner tasks, with the teacher's notes kept private), and that copy is taught live. The copy stays in
 * My Files, so you can teach it again or change it. Taught from the Hub again, it is the same copy, unless
 * you have changed it: then there is a new one. Returns the address that opens it in Teach live. */
export async function copyForTeachLive(activity: HubActivity, owner: { uid: string; name: string }): Promise<string> {
  const learner = (activity.editorSections ?? []).filter(section => section.audience === 'learner');
  if (!learner.length) throw new Error('This activity has no learner tasks to teach yet.');
  // The teacher's notes go with the first task's notes (only you see them), not as a task of their own,
  // so learners in the live lesson see only the learner tasks.
  const all = tasksFor(activity, new Set(learner.map(section => section.id)));
  const notes = all.filter(task => task.hidden).map(task => [task.title, task.notes].filter(Boolean).join('\n')).filter(Boolean);
  const tasks = all.filter(task => !task.hidden).map((task, index) => index === 0 && notes.length ? { ...task, notes: [...notes, task.notes].filter(Boolean).join('\n\n') } : task);
  // A copy that can't be read now is no reason not to teach: there is a new one, as before.
  let id = await unchangedCopy(activity, owner.uid, tasks, activity.lessonStyle).catch(() => null);
  if (!id) {
    id = await newSharedDoc(owner, 'lesson', activity.title, '', { standaloneLesson: true, mode: 'online' });
    if (activity.lessonStyle && activity.lessonStyle !== 'adult') await updateDoc(doc(db, 'sharedDocs', id), { lessonStyle: activity.lessonStyle });
    await appendTasksFromImport(FILE_LESSON + id, '', tasks, 0);
  }
  recordResourceMetric(activity.id, 'live');
  return `/doc/${encodeURIComponent(id)}?teach=1`;
}

/** Teach live on a Hub activity, from a card, Pick of the week or the Preview window. */
export function useTeachLive() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState<{ id: string; text: string } | null>(null);
  const start = async (activity: HubActivity) => {
    if (!user || busyId || teachNeedsRoom()) return;
    setBusyId(activity.id); setError(null);
    await makeThing({ ...makingFile('lesson', 'online'), line: 'Making your copy…', thing: 'copy', failed: (cause) => {
      console.error('Resource Hub Teach live copy failed', cause);
      setError({ id: activity.id, text: 'We couldn’t copy this activity to your files. Check your connection and try again.' });
    } }, () => copyForTeachLive(activity, { uid: user.uid, name: profile?.displayName || user.displayName || 'Teacher' }), navigate);
    setBusyId('');
  };
  return { start, busyId, error };
}
