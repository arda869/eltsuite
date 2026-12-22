import type { ComponentProps } from 'react';
import { Window } from './Window';
import { TaskVersions, TaskWhoSees } from './TaskAudience';
import './task-pane.css';

// The task settings that are not everyday choices, each in its own small window from the lesson's Teach
// menu: who sees the task, and its versions (making one, naming it, every way of giving versions out).

type Versions = ComponentProps<typeof TaskVersions>;

export function WhoSeesDialog({ title, onClose, ...p }: ComponentProps<typeof TaskWhoSees> & { title: string; onClose: () => void }) {
  return (
    <Window size="sm" className="task-dialog" kicker={title || 'Task'} title="Who sees this" onClose={onClose} actions={<button type="button" className="btn primary" onClick={onClose}>Done</button>}>
      {/* The groups window opens over the page, so this one closes first. */}
      <TaskWhoSees {...p} onOpenGroups={(start) => { onClose(); p.onOpenGroups(start); }} />
    </Window>
  );
}

export function TaskVersionsDialog({ title, onClose, ...p }: Versions & { title: string; onClose: () => void }) {
  return (
    <Window size="sm" className="task-dialog" kicker={title || 'Task'} title="Versions" onClose={onClose} actions={<button type="button" className="btn primary" onClick={onClose}>Done</button>}>
      {/* Making a version asks for its name and opens it; the groups window opens over the page: both close this one first. */}
      <TaskVersions {...p} onMakeVersion={(label) => { onClose(); p.onMakeVersion(label); }} onOpen={(id) => { onClose(); p.onOpen(id); }} onOpenGroups={(start) => { onClose(); p.onOpenGroups(start); }} />
    </Window>
  );
}
