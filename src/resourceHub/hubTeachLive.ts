import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { doc, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { newSharedDoc } from '../lib/sharedDocs';
import { FILE_LESSON } from '../lib/tasks';
import { appendTasksFromImport } from '../lib/transfer';
import type { HubActivity } from './catalog';
import { tasksFor } from './resourceTasks';
import { recordResourceMetric } from './usageMetrics';

/** Teach live from the Hub: the activity is copied into your My Files as a lesson of your own (its
 * learner tasks, with the teacher's notes kept private), and that copy is taught live. The copy stays in
 * My Files, so you can teach it again or change it. Returns the address that opens it in Teach live. */
export async function copyForTeachLive(activity: HubActivity, owner: { uid: string; name: string }): Promise<string> {
  const learner = (activity.editorSections ?? []).filter(section => section.audience === 'learner');
  if (!learner.length) throw new Error('This activity has no learner tasks to teach yet.');
  const id = await newSharedDoc(owner, 'lesson', activity.title, '', { standaloneLesson: true, mode: 'online' });
  if (activity.lessonStyle && activity.lessonStyle !== 'adult') await updateDoc(doc(db, 'sharedDocs', id), { lessonStyle: activity.lessonStyle });
  // The teacher's notes go with the first task's notes (only you see them), not as a task of their own,
  // so learners in the live lesson see only the learner tasks.
  const all = tasksFor(activity, new Set(learner.map(section => section.id)));
  const notes = all.filter(task => task.hidden).map(task => [task.title, task.notes].filter(Boolean).join('\n')).filter(Boolean);
  const tasks = all.filter(task => !task.hidden).map((task, index) => index === 0 && notes.length ? { ...task, notes: [...notes, task.notes].filter(Boolean).join('\n\n') } : task);
  await appendTasksFromImport(FILE_LESSON + id, '', tasks, 0);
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
    if (!user || busyId) return;
    setBusyId(activity.id); setError(null);
    try { navigate(await copyForTeachLive(activity, { uid: user.uid, name: profile?.displayName || user.displayName || 'Teacher' })); }
    catch (cause) {
      console.error('Resource Hub Teach live copy failed', cause);
      setError({ id: activity.id, text: 'We couldn’t copy this activity to your files just now. Check your connection and try again.' });
      setBusyId('');
    }
  };
  return { start, busyId, error };
}
