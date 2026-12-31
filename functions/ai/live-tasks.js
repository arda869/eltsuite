// What a teacher sees while one task, its ideas or its answers are being made.
import { liveDraft, liveNote, liveStage, liveView, isLive } from './live.js';
import { readingNotes } from './live-notes.js';
import { answersView, editView, ideasView, savedPart, tasksView } from './live-views.js';

export function showTaskWork({ name, mode, step = 'generate', scope, tasks = [], first = false, level = '', media = null, kept = [], points = 0, view = null }) {
  if (!isLive()) return;
  liveStage('read');
  const facts = mode === 'next' ? { level, first, tasks: tasks.map(task => task.title) } : { level: ['differentiate', 'practice'].includes(mode) ? level : '', tasks: scope.slice(0, 1).map(task => task.title) };
  for (const line of readingNotes({ ...facts, images: media?.images?.length ?? 0, recordings: media?.recordings?.length ?? 0 })) liveNote(line, 'read');
  if (points) liveNote(points === 1 ? 'I’ve read what learners got wrong.' : `I’ve read the ${points} things learners got wrong.`, 'read');
  // The teacher's own task, as they left it, and then with what is being written.
  if (view) { liveView(name, view); liveDraft({ title: '', parts: [savedPart(scope[0])] }); }
  else if (name === 'task_edit') { liveView(name, editView(scope[0])); liveDraft({ title: '', parts: [savedPart(scope[0])] }); }
  else if (name === 'task_keys') { const view = answersView(scope); liveView(name, view); }
  else if (step === 'ideas') liveView(name, ideasView);
  else liveView(name, tasksView({ kept }));
  liveStage('write');
}
