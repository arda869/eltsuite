import { useEffect, useRef, useState } from 'react';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { Opening } from '../components/Opening';
import { PageFrame } from '../components/PageFrame';
import { LocalActivityMode, LocalLearnerPreviewMode } from '../communicative/LocalActivity';
import { lessonStyleOf, strongAccent } from '../lib/lessonStyle';
import { app } from '../lib/firebase';
import { lessonOpen, lessonSpace } from '../lib/media';
import type { AnswerKey } from '../lib/questions';
import type { SharedDoc } from '../lib/sharedDocs';
import type { SharedTask } from '../lib/sharing';
import { theme } from '../lib/themes';
import { SoundTask } from '../media/HearAlike';
import { PlayTask, TaskPicks, type Tried } from './TryTasks';
import '../pages/shared-page.css';

// A lesson a teacher shared with a learner, in a chat or from My Files: the tasks as learners have them in class. There is
// no editor, no paper view and nothing to print, and nothing is saved, whatever the teacher chose in Share.

// Its answers, teacher's notes and hidden tasks never come to a learner's browser: our server gives the tasks without them
// (functions/learning/shared-lesson.js), and a task's answers once the learner has checked theirs.

const call = <T,>(data: Record<string, unknown>) => httpsCallable<unknown, T>(getFunctions(app, 'us-central1'), 'openSharedLesson')(data).then((r) => r.data);
type Row = { id: string; order: number } & SharedTask['data'];

/** The tasks as they are now. They are asked for again when the lesson changes, and when the learner comes back to the page. */
function useTasks(d: SharedDoc) {
  const [tasks, setTasks] = useState<SharedTask[] | null>(null), [failed, setFailed] = useState(false), [again, setAgain] = useState(0), at = useRef(0);
  const changed = (d.updatedAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
  useEffect(() => {
    let here = true;
    at.current = Date.now();
    void call<{ rows: Row[] }>({ docId: d.id, op: 'tasks' }).then(({ rows }) => { if (here) { setFailed(false); setTasks(rows.map(({ id, order, ...data }) => ({ id, order, key: {}, data }))); } }, (e) => { console.warn(e); if (here) setFailed(true); });
    return () => { here = false; };
  }, [d.id, changed, again]);
  useEffect(() => {
    const back = () => { if (document.visibilityState === 'visible' && Date.now() - at.current > 30_000) setAgain((n) => n + 1); };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, []);
  return { tasks, failed: failed && !tasks, retry: () => { setFailed(false); setAgain((n) => n + 1); } };
}

export function LearnerLessonFile({ d }: { d: SharedDoc }) {
  const { tasks: got, failed, retry } = useTasks(d), style = lessonStyleOf(d), th = theme(), tasks = got ?? [], space = lessonSpace(d.id, d.owner);
  useEffect(() => lessonOpen(d.id, d.owner), [d.id, d.owner]);
  const shown = tasks.filter((t) => t.data.kind !== 'section');
  const [open, setOpen] = useState(''), at = Math.max(0, shown.findIndex((t) => t.id === open)), t = shown[at];
  const tried = useRef(new Map<string, Tried>());
  if (failed) return <PageFrame kind="read"><p className="empty" role="alert">We couldn’t open this lesson just now. Check your connection and try again. <button type="button" className="btn" onClick={retry}>Try again</button></p></PageFrame>;
  if (!got) return <Opening kind="lesson" />;
  if (!t) return <PageFrame kind="read"><p className="empty">There are no tasks in this lesson yet.</p></PageFrame>;
  return (
    <div className="classes-shell lesson-file-shell" style={{ ['--accent' as string]: th.accent, ['--accent-text' as string]: th.text, ['--accent-strong' as string]: strongAccent(th.accent) }}>
      <div className="lesson-layout shv-page">
        <TaskPicks tasks={tasks} cur={at} setCur={(i) => setOpen(shown[i].id)} />
        <div className="center-col">
          <main className="task-frame" data-lesson-style={style} data-activity-number={at + 1}>
            <LocalLearnerPreviewMode.Provider value={0}><LocalActivityMode.Provider value={true}>
              <SoundTask.Provider value={{ itemId: d.id, taskId: t.id }}><PlayTask key={t.id} t={t} space={space} ask={(taskId, responses) => call<{ key: AnswerKey }>({ docId: d.id, op: 'check', taskId, responses }).then((r) => r.key)} look={{ style, n: at + 1 }} all={at === shown.length - 1 ? shown : undefined} kept={tried.current} /></SoundTask.Provider>
            </LocalActivityMode.Provider></LocalLearnerPreviewMode.Provider>
          </main>
        </div>
        <aside className="shv-side">
          <section className="shv-from shv-says"><p>Your teacher shared this lesson with you. You can try the tasks. Your answers aren’t saved.</p></section>
        </aside>
      </div>
    </div>
  );
}
