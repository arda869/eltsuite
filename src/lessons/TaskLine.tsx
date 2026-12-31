import { useEffect, useMemo, useRef, useState } from 'react';
import type { JSONContent } from '@tiptap/react';
import { AiButton, AiMark } from '../components/AiMark';
import { UiIcon } from '../components/UiIcon';
import { lineButtons, type LineButton } from '../lib/taskLine';
import { printOf } from '../lib/taskMerge';
import { quietFocus } from '../lib/quietFocus';
import { usePhone } from '../lib/useMedia';
import type { Level } from './taskHelp';
import './taskLine.css';

// One quiet line at the foot of a task in the lesson editor: a few things AI could do next for this task, as it stands
// (src/lib/taskLine.ts decides, here in the browser). They change only once the teacher has stopped writing, and the
// line keeps its height, so nothing on the page moves.

export const LINE_PAUSE = 1400;
const WORDS: Record<LineButton, { name: string; short: string; icon: string; tip: string; uses: string }> = {
  finish: { name: 'Finish this task', short: 'Finish', icon: 'pen', tip: 'Writes the rest in the way you started. You see it first.', uses: 'taskEdit' },
  key: { name: 'Make the answer key', short: 'Answer key', icon: 'key', tip: 'Fills in the answers that are missing. Yours stay.', uses: 'taskAnswers' },
  check: { name: 'Check this task', short: 'Check', icon: 'revealOne', tip: 'Reads it as a colleague would: spelling, instructions, questions and answers.', uses: 'taskEdit' },
  version: { name: 'Make an easier or harder version', short: 'Version', icon: 'duplicate', tip: 'A new version beside this task. Your own task stays as it is.', uses: 'taskMake' },
};
export type LineNow = { id: string; title: string; instructions: string; content: JSONContent | null; hasVersion: boolean };
export const printOfTask = (t: { title: string; instructions: string; content: JSONContent | null }) => printOf([t.title, t.instructions, t.content]);

export function TaskLine({ now, checked, onDo, onVersion }: { now: LineNow; /** The task as it was last read through. */ checked?: string; onDo: (what: Exclude<LineButton, 'version'>) => void; onVersion: (level: Level) => void }) {
  const phone = usePhone(), foot = useRef<HTMLDivElement>(null);
  const [settled, setSettled] = useState(now), [open, setOpen] = useState(false);
  // Another task: its own buttons at once. The same task: after a pause in the writing.
  if (settled.id !== now.id) { setSettled(now); setOpen(false); }
  useEffect(() => {
    if (settled === now) return;
    const t = window.setTimeout(() => setSettled(now), settled.hasVersion !== now.hasVersion ? 0 : LINE_PAUSE);
    return () => window.clearTimeout(t);
  }, [now, settled]);
  const buttons = useMemo(() => lineButtons({ ...settled, justChecked: !!checked && checked === printOfTask(settled) }), [settled, checked]);
  const choosing = open && buttons.includes('version');
  useEffect(() => { if (choosing) quietFocus(foot.current?.querySelector<HTMLElement>('[data-level]')); }, [choosing]);
  const shut = () => { setOpen(false); requestAnimationFrame(() => quietFocus(foot.current?.querySelector<HTMLElement>('[data-do=version]'))); };
  // The press never takes the cursor or the keyboard from the task before it has done its work.
  const hold = (e: { preventDefault(): void }) => e.preventDefault();
  return <div className="task-line" ref={foot} tabIndex={-1} role="group" aria-label="AI for this task" data-empty={buttons.length ? undefined : ''} onKeyDown={(e) => { if (e.key === 'Escape' && choosing) { e.preventDefault(); e.stopPropagation(); shut(); } }}>
    {buttons.length > 0 && <AiMark size={16} />}
    {choosing ? <div className="task-line__choice" key="choice" role="group" aria-label="Make a version of this task">
      <span aria-hidden="true">{phone ? 'Version' : 'Make a version that is'}</span>
      {(['easier', 'harder'] as const).map((level) => <AiButton key={level} type="button" className="task-line__btn" credits={1} uses="taskMake" data-level={level} aria-label={level === 'easier' ? 'Make an easier version' : 'Make a harder version'} onPointerDown={hold} onMouseDown={hold} onClick={() => { setOpen(false); onVersion(level); }}>{level === 'easier' ? 'Easier' : 'Harder'}</AiButton>)}
      <button type="button" className="task-line__x" aria-label="Close" data-tip="Close" onMouseDown={hold} onClick={shut}><UiIcon name="videoClose" size={14} /></button>
    </div> : buttons.map((b) => { const w = WORDS[b]; return <AiButton key={b} type="button" className="task-line__btn" credits={1} uses={w.uses} data-do={b} data-tip={phone ? undefined : w.tip} aria-label={w.name} aria-expanded={b === 'version' ? false : undefined} onMouseDown={hold} onClick={() => (b === 'version' ? setOpen(true) : onDo(b))}><UiIcon name={w.icon as never} size={16} /><span>{phone && buttons.length > 1 ? w.short : w.name}</span></AiButton>; })}
  </div>;
}
