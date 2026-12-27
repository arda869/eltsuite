import type { JSONContent } from '@tiptap/react';
import { FixSpot } from '../components/FixSpot';
import { TaskRenderer } from '../components/TaskRenderer';
import { useAuth } from '../lib/auth';
import { useEditorClass } from './context';

// The instruction as learners (and the teaching screen) see it. Apart from the editor, so that a page which
// only shows lessons (a downloaded lesson) doesn't bring the whole editor with it.
// A link to another task works here as in the task itself: give it onOpenTask (and taskState for learners).
export function InstrView({ doc, text, classId: givenClass, onOpenTask, taskState }: { doc?: JSONContent | null; text: string; classId?:string; onOpenTask?: (taskId: string) => void; taskState?: (taskId: string) => 'open' | 'locked' | 'missing' }) {
  const { classId } = useEditorClass();
  const teacher=useAuth().profile?.role === 'teacher';
  if (!doc) return text ? <p className="task-instr">{text}<FixSpot node="n" /></p> : null;
  return (
    <div className="task-instr rich">
      <TaskRenderer content={doc} responses={{}} classId={givenClass || classId} teacher={teacher} disabled onOpenTask={onOpenTask} taskState={taskState} />
    </div>
  );
}
