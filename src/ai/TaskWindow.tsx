import type { ReactNode } from 'react';
import { AiMark } from '../components/AiMark';
import { WinMinimiseIcon, Window } from '../components/Window';
import './task-window.css';

/** Where the teacher is in an AI task window: asking, waiting, or looking at what came back. */
export type AiPlace = 'ask' | 'work' | 'done';

/**
 * Every AI window about a task (make, change, another version, the answer key), in a class lesson and in a lesson file.
 * One size from start to finish. Asking has the window to itself; what was asked is then one line at the top, and the
 * task has the room. `now` is the task as it is: it stands at the left the whole time and the new one comes beside it.
 */
export function AiTaskWindow({ title, sub, place, now, nowStays, asked, onChange, changeOff, ask, work, see, note, actions, onClose, closeDisabled, onMinimise, minimised }: {
  title: string; sub?: ReactNode; place: AiPlace;
  now?: ReactNode; /** It stands there while the AI works too, when the work has no page of its own to show. */ nowStays?: boolean; asked?: ReactNode; onChange?: () => void; changeOff?: boolean;
  ask: ReactNode; work: ReactNode; see: ReactNode; note?: ReactNode; actions?: ReactNode;
  onClose: () => void; closeDisabled?: boolean; onMinimise?: () => void; minimised?: boolean;
}) {
  return (
    <Window size="xl" steady title={<span className="ai-task-title"><AiMark size={18} />{title}</span>} label={title} sub={sub} onClose={onClose} closeDisabled={closeDisabled} hidden={minimised} outsideCloses={false}
      className={'lesson-tool-dialog ai-task-window' + (now ? ' has-now' : '')} bodyClassName="ai-task-body" note={note} actions={actions}
      headActions={onMinimise && <button type="button" className="win-btn" onClick={onMinimise} aria-label="Minimise" data-tip="Minimise: keep it running in the corner while you work"><WinMinimiseIcon /></button>}>
      {place !== 'ask' && asked && <p className="ai-asked"><span>You asked:</span> <q>{asked}</q>{onChange && <button type="button" className="ai-asked-change" disabled={changeOff} onClick={onChange}>Change</button>}</p>}
      <div className="ai-task-room" data-place={place}>
        {now && (place !== 'work' || nowStays) && <section className="ai-task-now" tabIndex={0} aria-label="Your task now"><h3>Your task now</h3>{now}</section>}
        {place === 'ask' ? <div className="ai-task-ask">{ask}</div>
          : <section className="ai-task-see" tabIndex={0} aria-live="polite" aria-label={place === 'done' ? 'What the AI made' : 'Progress'}>{place === 'work' ? work : see}</section>}
      </div>
    </Window>
  );
}

/** The one box: what the teacher would like, with a few ways to start under it. */
export function AiAsk({ label = 'What would you like?', value, onChange, examples, placeholder, disabled, children, error }: { label?: string; value: string; onChange: (value: string) => void; examples: string[]; placeholder: string; disabled?: boolean; children?: ReactNode; error?: ReactNode }) {
  return (
    <div className="ai-ask-col">
      <label className="ai-ask-box"><b>{label}</b><textarea data-autofocus="" data-rows="" rows={3} maxLength={2000} value={value} disabled={disabled} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} /></label>
      <div className="ai-ask-ideas" role="group" aria-label="Or start from one of these">{examples.map((e) => <button type="button" key={e} disabled={disabled} aria-pressed={value === e} onClick={() => onChange(e)}>{e}</button>)}</div>
      {children && <div className="ai-ask-facts">{children}</div>}
      {error}
    </div>
  );
}

/** One of the small choices under the box: a word and its value. */
export function AiFact({ label, children }: { label: string; children: ReactNode }) {
  return <label className="ai-ask-fact"><span>{label}</span>{children}</label>;
}

/** A task as learners will see it: its name, its instructions and what they do. */
export function AiTaskCard({ title, instructions, children }: { title?: ReactNode; instructions?: ReactNode; children: ReactNode }) {
  return <article className="ai-task-card">{title && <h4>{title}</h4>}{instructions && <p className="ai-task-instr">{instructions}</p>}{children}</article>;
}

