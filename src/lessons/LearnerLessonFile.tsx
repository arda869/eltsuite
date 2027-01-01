import { useMemo, useRef, useState } from 'react';
import type { JSONContent } from '@tiptap/react';
import { Opening } from '../components/Opening';
import { PageFrame } from '../components/PageFrame';
import { LocalActivityMode, LocalLearnerPreviewMode } from '../communicative/LocalActivity';
import { lessonStyleOf, strongAccent } from '../lib/lessonStyle';
import { splitKey } from '../lib/questions';
import type { SharedDoc } from '../lib/sharedDocs';
import type { SharedTask } from '../lib/sharing';
import { theme } from '../lib/themes';
import { useRows, type LessonRow } from './LessonFile';
import { PlayTask, TaskPicks, type Tried } from './TryTasks';
import '../pages/shared-page.css';

// A lesson a teacher shared with a learner, in a chat or from My Files: the tasks as learners have them in class. There is
// no editor, no paper view and nothing to print, and nothing is saved, whatever the teacher chose in Share.

/** Without the boxes on a PDF that only teachers see. */
const forLearners = (n: JSONContent): JSONContent => (n.content ? { ...n, content: n.content.filter((c) => !(c.type === 'pdfBox' && c.attrs?.key)).map(forLearners) } : n);

/** A task as a learner has it: no answers in it, and no box that is only for teachers. */
function asLearner(row: LessonRow): SharedTask {
  const { content, key } = splitKey(forLearners(row.content), true), words = row.instrDoc ? splitKey(row.instrDoc).content : null;
  return { id: row.id, order: row.order, key, data: { kind: row.kind, title: row.title, instructions: row.instructions, instrDoc: words, content, layout: row.layout, colScroll: row.colScroll, print: row.print } };
}

export function LearnerLessonFile({ d }: { d: SharedDoc }) {
  const rows = useRows(d.id, false), style = lessonStyleOf(d), th = theme();
  // Everyone has the first version of a task until their teacher gives out the others, as in class.
  const tasks = useMemo(() => (rows ?? []).filter((r) => !r.hidden && (!r.family || r.family === r.id)).map(asLearner), [rows]);
  const shown = tasks.filter((t) => t.data.kind !== 'section');
  const [open, setOpen] = useState(''), at = Math.max(0, shown.findIndex((t) => t.id === open)), t = shown[at];
  const tried = useRef(new Map<string, Tried>());
  if (!rows) return <Opening kind="lesson" />;
  if (!t) return <PageFrame kind="read"><p className="empty">There are no tasks in this lesson yet.</p></PageFrame>;
  return (
    <div className="classes-shell lesson-file-shell" style={{ ['--accent' as string]: th.accent, ['--accent-text' as string]: th.text, ['--accent-strong' as string]: strongAccent(th.accent) }}>
      <div className="lesson-layout shv-page">
        <TaskPicks tasks={tasks} cur={at} setCur={(i) => setOpen(shown[i].id)} />
        <div className="center-col">
          <main className="task-frame" data-lesson-style={style} data-activity-number={at + 1}>
            {/* An activity for a pair or a group shows Learner A's part. */}
            <LocalLearnerPreviewMode.Provider value={0}><LocalActivityMode.Provider value={true}>
              <PlayTask key={t.id} t={t} space={'user:' + d.owner} look={{ style, n: at + 1 }} all={at === shown.length - 1 ? shown : undefined} kept={tried.current} />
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
