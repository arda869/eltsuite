import { saidOr } from '../../lib/saidOr';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import type { JSONContent } from '@tiptap/react';
import { useAiActivity } from '../../components/AiActivity';
import { LocalActivityMode } from '../../communicative/LocalActivity';
import { getClass } from '../../lib/classes';
import { db } from '../../lib/firebase';
import { DEFAULT_WAY } from '../../lib/listeningWays';
import type { AnswerKey } from '../../lib/questions';
import { tasksCol } from '../../lib/tasks';
import { LEVELS } from '../../../functions/ai/task-kinds.js';
import { liveCallable } from '../live/run';
import { reportJson } from '../reportRows';
import { MakeTaskWindow } from './MakeTaskWindow';
import type { Near } from './ideas';
import { useTaskJob, type JobReply, type MadeMedia } from './useTaskJob';
import '../LessonTools.css';

type Made = { activity?: { title: string; instructions: string }; native?: { content: JSONContent; key: AnswerKey; notes: string } };
type Reply = { status?: string; error?: string; result?: Made & { more?: Made[]; leftOut?: number }; media?: MadeMedia[]; applied?: boolean; taskId?: string; taskIds?: string[] };
const call = liveCallable<Record<string, unknown>, Reply>('lessonAssistant', { timeout: 420000 });
const read = ({ status, error, result, media = [] }: Reply): JobReply => ({ status, error, ...(result?.native ? { draft: {
  tasks: [result, ...(result.more ?? [])].filter((t) => t.native).map((t) => ({ title: t.activity?.title ?? '', instructions: t.activity?.instructions ?? '', ...t.native! })), media, leftOut: result.leftOut ?? 0,
} } : {}) });

/** Make a task with AI, in a lesson of a class. `after`: the task it follows unless the teacher says otherwise. `placed`: where it goes is settled. */
export function MakeClassTask({ classId, itemId, lesson, after = '', placed = false, onClose, onApplied }: { classId: string; itemId: string; lesson?: string; after?: string; placed?: boolean; onClose: () => void; onApplied: (ids: string[]) => void }) {
  const base = { classId, itemId };
  const [tasks, setTasks] = useState<(Near & { id: string })[]>([]), [where_, setWhere] = useState(after), [evidence, setEvidence] = useState(''), [adding, setAdding] = useState(false);
  const job = useTaskJob({
    storageKey: `lesson-tool:${classId}:${itemId}:next`, first: { direction: '', aim: '', level: '', howMany: 0, minutes: 0, grouping: '', includeImage: false, way: DEFAULT_WAY },
    make: async (live, requestId, r, basedOn) => read((await live.run(call, { action: 'taskTools', ...base, taskId: '', requestId, mode: 'next', step: 'generate', scope: 'activity', direction: r.direction.trim(), ...(r.aim ? { taskFor: r.aim } : {}), ...(r.level ? { level: r.level } : {}), ...(r.howMany ? { howMany: r.howMany } : {}), ...(r.minutes ? { minutes: r.minutes } : {}), ...(r.grouping ? { grouping: r.grouping } : {}), ...(evidence ? { evidence } : {}), includeImage: r.includeImage, listeningWay: r.way, ...(basedOn ? { basedOn } : {}) })).data),
    status: async (requestId) => read((await call({ action: 'taskToolsStatus', ...base, requestId })).data),
  });
  // The class’s level is filled in, unless the teacher has chosen one.
  const { patch } = job, level = job.request.level;
  useEffect(() => { let on = true; void getClass(classId).then((c) => { if (on && !level && c && LEVELS.includes(c.level)) patch({ level: c.level }); }).catch(() => {}); return () => { on = false; }; }, [classId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { let on = true; void getDocs(tasksCol(classId, itemId)).then((all) => { if (on) setTasks(all.docs.filter((d) => d.data().kind !== 'section' && (!d.data().family || d.data().family === d.id)).sort((a, b) => (a.data().order ?? 0) - (b.data().order ?? 0)).map((d) => ({ id: d.id, title: String(d.data().title ?? ''), content: d.data().content }))); }).catch(() => {}); return () => { on = false; }; }, [classId, itemId]);
  // The latest report on this lesson: what learners found hard, with no names.
  useEffect(() => { let on = true; void getDocs(query(collection(db, 'classes', classId, 'learningReports'), where('itemId', '==', itemId))).then(async (all) => {
    const latest = all.docs.filter((d) => d.data().status === 'completed').sort((a, b) => (b.data().createdAt?.toMillis?.() ?? 0) - (a.data().createdAt?.toMillis?.() ?? 0))[0];
    if (!latest) return;
    const rows = JSON.parse(await reportJson(latest.data())) as { observation?: string; summary?: { checkedTasks?: number } }[];
    if (on) setEvidence(`${rows.length} learners in the latest report. ${rows.reduce((n, r) => n + (r.summary?.checkedTasks ?? 0), 0)} tasks checked. ${rows.slice(0, 3).map((r) => r.observation || '').filter(Boolean).join(' ')}`.slice(0, 1400));
  }).catch(() => {}); return () => { on = false; }; }, [classId, itemId]);
  const activity = useAiActivity({ inWindow: true, active: job.busy || job.preparing, title: 'Make a task with AI', detail: job.preparing ? 'Preparing sound and pictures…' : 'Preparing your draft…', error: job.error });
  const add = async (leaveOut: number[]) => {
    if (adding) return;
    setAdding(true); job.setError('');
    try {
      const r = (await call({ action: 'taskToolsApply', ...base, requestId: job.id, ...(leaveOut.length ? { leaveOut } : {}), afterTaskId: placed ? '' : tasks.some((t) => t.id === where_) ? where_ : '' })).data;
      if (!r.applied) throw new Error('We couldn’t add the draft. Your lesson hasn’t changed. Try again.');
      job.clear(); onApplied(r.taskIds ?? [r.taskId!]); onClose();
    } catch (e) { job.setError(saidOr(e, 'We couldn’t add the draft. Your lesson hasn’t changed. Try again.')); } finally { setAdding(false); }
  };
  return <LocalActivityMode.Provider value={true}><MakeTaskWindow job={job} lesson={lesson} near={tasks} classId={classId} adding={adding} onAdd={(leaveOut) => void add(leaveOut)}
    sound={{ onRetry: (a, listeningWay) => void call({ action: 'taskToolsRetryMedia', ...base, requestId: job.id, assetId: a.id, ...(listeningWay ? { listeningWay } : {}) }).then(job.look).catch((e) => job.setError(saidOr(e, 'We couldn’t try the picture or recording again. Try once more.'))) }}
    place={placed ? undefined : { value: tasks.some((t) => t.id === where_) ? where_ : '', onChange: setWhere, tasks: tasks.map((t) => ({ id: t.id, title: t.title ?? '' })) }}
    onClose={() => { if (job.busy) activity.minimise(); else onClose(); }} onMinimise={activity.minimise} minimised={activity.minimised} detail="You can minimise this window and carry on." /></LocalActivityMode.Provider>;
}
