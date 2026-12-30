import { useEffect, useRef, useState } from 'react';
import type { DocRole, SharedDoc } from '../lib/sharedDocs';
import { fileTalk, mayIn, useFileComments, type FileTalk } from '../comments/fileNotes';
import { CommentList, WholeComment } from '../comments/List';
import { currentLessonTask, LessonNotes, OPEN_TASK } from '../comments/LessonNotes';
import { usePhone } from '../lib/useMedia';
import { PhoneSheet } from './phone/PhoneSheet';
import { UiIcon } from './UiIcon';

// Comments on a file that is not a document: flashcards, Reading Journal, a minigame, a lesson. The panel is the list
// of them; in a lesson they are also on the words of its tasks (LessonNotes). Everyone it is shared with reads them;
// people who can comment or edit write them; anyone who can edit marks one done.

const NAMES: Partial<Record<SharedDoc['kind'], string>> = { lesson: 'lesson', flash: 'set', minigame: 'minigame', survey: 'survey', map: 'map', chart: 'chart', talk: 'conversation', write: 'writing task', say: 'pronunciation practice' };
export function FileComments({ d, role, me, known, onNamed }: { d: SharedDoc; role: DocRole; me: { uid: string; name: string }; known?: FileTalk['known']; onNamed?: FileTalk['onNamed'] }) {
  const [panel, setPanel] = useState(false), [open, setOpen] = useState<string | null>(null), list = useFileComments(d.id), phone = usePhone();
  const box = useRef<HTMLDivElement>(null), talk: FileTalk = { d, list, me, ...mayIn(d, role, me.uid), known, onNamed }, name = NAMES[d.kind] ?? 'file';
  const { notes, post } = fileTalk(talk, (c) => (c.task ? (c.task.title ? `In “${c.task.title}”` : 'In a task with no title') : `About the whole ${name}`));
  useEffect(() => {
    if (!panel || phone) return;
    // On a wide screen the panel sits beside the page, so it stays while you work.
    const away = (e: MouseEvent) => window.innerWidth <= 1100 && !box.current?.contains(e.target as Node) && !(e.target as HTMLElement).closest('.fcm-toggle, .cx-layer, .em-pop, [role=menu], .menu-sheet, [role=alertdialog]') && setPanel(false);
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, [panel, phone]);
  const live = list.filter((c) => !c.done && !c.parent).length;
  const show = (id: string | null) => {
    const task = id ? list.find((c) => c.id === id)?.task : undefined;
    if (task && d.kind === 'lesson' && currentLessonTask()?.id !== task.id) window.dispatchEvent(new CustomEvent(OPEN_TASK, { detail: task.id }));
    setOpen(id); if (id && phone) setPanel(false);
  };
  const inside = <>
          <div className="fcm-list">
            <CommentList notes={notes} open={open} onOpen={show} placeKey={'file:' + d.id} empty={!talk.canWrite ? 'No comments yet.' : d.kind === 'lesson' ? 'No comments yet. Select some words in a task, or write a comment below.' : 'No comments yet. Write the first one below.'} />
          </div>
          {talk.canWrite ? <WholeComment talk={talk} onSend={(t) => post(t)} label={`Write a comment about the whole ${name}`} /> : <span className="hint">You can only view this file. To comment, ask the owner.</span>}
  </>;
  return (
    <>
      <button type="button" className={'fcm-toggle btn small-btn' + (panel ? ' on' : '')} onClick={() => setPanel((o) => !o)} aria-expanded={panel} aria-label={live ? `Comments, ${live}` : 'Comments'} data-tip="Comments">
        <UiIcon name="discuss" size={15} /> <span className="tbar-label">Comments</span>{live ? ` ${live}` : ''}
      </button>
      {panel && phone && <PhoneSheet title="Comments" className="fcm-sheet" onClose={() => setPanel(false)}>{inside}</PhoneSheet>}
      {panel && !phone && (
        <div className="fcm" ref={box} role="dialog" aria-label="Comments">
          <span className="fcm-head">
            <b>Comments</b>
            <button type="button" className="cx-ib" onClick={() => setPanel(false)} aria-label="Close"><UiIcon name="close" size={18} /></button>
          </span>
          {inside}
        </div>
      )}
      <LessonNotes talk={talk} notes={notes} lesson={d.kind === 'lesson'} open={open} setOpen={show} />
    </>
  );
}
