import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { carry, mayCarry } from '../lib/touch';
import { buzz } from '../lib/buzz';
import type { InsertKind } from './TaskInsert';
import { Chevron } from './Chevron';
import { openMenuAt, type MenuItem } from './ContextMenu';
import { UiIcon } from './UiIcon';
import { PhoneSheet, SheetRow } from './phone/PhoneSheet';
import { RowSwipe } from './phone/RowSwipe';
import { notesSeenBy } from './PresenterNotes';
import './phone-teach.css';
import './lesson-on-phone.css';

/* A teacher's lesson on a phone, as LessonEditor draws it. It opens to be read. Edit takes the pen: the bar at the top
   says Done, the task's place and •••, and the writing bar (phone/WritingBar.tsx) is at the foot.

     <PenBar>      the bar at the top while the lesson is written.
     <TaskPlace>   “2 of 6”: opens the list of tasks.
     <TasksSheet>  the list of tasks: go to one, swipe it, hold and carry it, choose several, add one.
     <NotesStrip>  the teacher's notes under the task: the same strip and sheet as while teaching (PhoneTeach.tsx). */

export function PenBar({ look, place, who, problem, menu, onDone }: { look: CSSProperties; place: ReactNode; /** Another teacher is at this task: under its place. */ who?: ReactNode; /** Not saved: it says so here. */ problem?: ReactNode; menu: ReactNode; onDone: () => void }) {
  return createPortal(
    <header className="lop-bar" style={look}>
      <button type="button" className="lop-done" onClick={onDone}>Done</button>
      {problem ?? <div className="lop-mid">{place}{who}</div>}
      {menu}
    </header>, document.body);
}

export function TaskPlace({ n, of, title, onOpen }: { n: number; of: number; title: string; onOpen: () => void }) {
  return (
    <button type="button" className="lop-place" aria-haspopup="dialog" aria-label={`${n > 0 ? `Task ${n} of ${of}, ` : ''}${title}. See all the tasks`} onMouseDown={(e) => e.preventDefault()} onClick={onOpen}>
      {n > 0 ? `${n} of ${of}` : 'Tasks'}<Chevron size={14} />
    </button>
  );
}

/** What stands in the list, in its order. A version has the id of its task in `of`: it goes where its task goes. */
export type ListRow = { id: string; kind: 'task' | 'heading' | 'version'; n?: number; title: string; /** Hidden, locked, only for some, only on paper. */ marks?: string[]; on?: boolean; open: () => void; menu?: () => MenuItem[]; /** Its place in the lesson's own list. */ at: number };

export function TasksSheet({ look, rows, count, mayWrite, onMove, onAdd, extra, several, onClose }: {
  look: CSSProperties; rows: ListRow[]; count: number; mayWrite: boolean;
  /** Carried to stand before this row, or at the end (null). */ onMove: (ids: string[], before: ListRow | null) => void;
  onAdd: () => void; /** Under the list (notes to yourself). */ extra?: ReactNode;
  /** Several tasks chosen together, and what can be done with them. */ several: { sel: Set<string>; set: (ids: Set<string>) => void; menu: () => MenuItem[] };
  onClose: () => void;
}) {
  const list = useRef<HTMLDivElement>(null), [choosing, setChoosing] = useState(false), spot = useRef<{ row: ListRow | null } | null>(null);
  useEffect(() => { list.current?.querySelector('.lop-row.is-on')?.scrollIntoView({ block: 'center' }); }, []);
  const stop = () => { setChoosing(false); several.set(new Set()); };
  const mains = rows.filter((r) => r.kind !== 'version');
  const flip = (id: string) => { const next = new Set(several.sel); if (!next.delete(id)) next.add(id); several.set(next); };
  // Over the upper half of a row it goes before it, over the lower half after it (and its versions).
  const placeAt = (el: HTMLElement | null, y: number) => {
    list.current?.querySelectorAll('[data-drop]').forEach((x) => x.removeAttribute('data-drop'));
    const id = el?.dataset.row, i = mains.findIndex((r) => r.id === id);
    if (!el || i < 0) { spot.current = null; return; }
    const b = el.getBoundingClientRect(), under = y > b.top + b.height / 2;
    spot.current = { row: (under ? mains[i + 1] : mains[i]) ?? null };
    el.setAttribute('data-drop', under ? 'after' : 'before');
  };
  const hold = (r: ListRow) => (e: React.PointerEvent<HTMLElement>) => {
    if (!mayWrite || r.kind === 'version' || choosing || (e.target as Element).closest('.lop-more')) return;
    const el = e.currentTarget;
    carry(e, {
      hold: 350, onto: '.lop-row[data-row]', within: list.current,
      menu: { after: 900, open: () => { const b = el.querySelector<HTMLElement>('.lop-more'); if (b && r.menu) openMenuAt(b, r.menu()); } },
      start: () => { buzz('tick'); el.setAttribute('data-carried', ''); },
      move: (place, _x, y) => placeAt(place, y),
      drop: () => {
        const to = spot.current; placeAt(null, 0); el.removeAttribute('data-carried'); spot.current = null;
        if (to && to.row?.id !== r.id) onMove([r.id], to.row);
      },
    });
  };
  return (
    <PhoneSheet title={choosing ? several.sel.size === 1 ? '1 chosen' : `${several.sel.size} chosen` : count === 1 ? '1 task' : `${count} tasks`} onClose={onClose} style={look} className="lop-sheet">
      <div className="lop-list" ref={(el) => { (list as { current: HTMLDivElement | null }).current = el; mayCarry(el); }}>
        {rows.map((r) => (
          <div key={r.id} className={`lop-row is-${r.kind}` + (r.on ? ' is-on' : '') + (several.sel.has(r.id) ? ' is-picked' : '')} data-row={r.kind === 'version' ? undefined : r.id} onPointerDown={hold(r)}>
            {choosing && r.kind !== 'version'
              ? <button type="button" className="lop-go" role="checkbox" aria-checked={several.sel.has(r.id)} onClick={() => flip(r.id)}><i className="lop-box" aria-hidden="true">{several.sel.has(r.id) && <UiIcon name="check" size={16} />}</i><span>{r.title}</span></button>
              : <button type="button" className="lop-go" aria-current={r.on ? 'true' : undefined} onClick={r.open}>{r.kind === 'task' && <b>{r.n}</b>}<span>{r.title}{!!r.marks?.length && <small>{r.marks.join(' · ')}</small>}</span></button>}
            {!choosing && r.menu && mayWrite && <button type="button" className="lop-more" aria-label={`More for ${r.title}`} aria-haspopup="menu" onClick={(e) => openMenuAt(e.currentTarget, r.menu!())}><UiIcon name="more" size={22} /></button>}
          </div>
        ))}
        {mayWrite && !choosing && <RowSwipe menu={(id) => rows.find((r) => r.id === id)?.menu?.() ?? []} />}
      </div>
      {!mayWrite ? null : choosing ? (
        <div className="lop-foot">
          <button type="button" className="btn" onClick={stop}>Cancel</button>
          <button type="button" className="btn" onClick={() => several.set(new Set(several.sel.size === mains.length ? [] : mains.map((r) => r.id)))}>{several.sel.size === mains.length ? 'Choose none' : 'Choose all'}</button>
          <button type="button" className="btn primary" disabled={!several.sel.size} aria-haspopup="menu" onClick={(e) => openMenuAt(e.currentTarget, several.menu())}>Actions</button>
        </div>
      ) : <>
        <SheetRow icon="plus" label="Add a task" onClick={onAdd} />
        {mains.length > 1 && <SheetRow icon="selectAll" label="Choose several tasks" onClick={() => setChoosing(true)} />}
        {extra}
      </>}
    </PhoneSheet>
  );
}

/** Every way to add a task, for one place in the lesson. */
export type AddWay = InsertKind | 'search';
export function AddTaskSheet({ look, where, ai, lessons, onPick, onClose }: { look: CSSProperties; /** “After …”, “At the end”. */ where: string; ai: boolean; /** In a class: tasks from its other lessons. */ lessons: boolean; onPick: (way: AddWay) => void; onClose: () => void }) {
  const row = (way: AddWay, icon: string, label: string, hint?: string) => <SheetRow icon={icon} label={label} hint={hint} onClick={() => onPick(way)} />;
  return (
    <PhoneSheet title="Add a task" sub={where} onClose={onClose} style={look}>
      {row('blank', 'plus', 'New task', 'Empty, for you to write')}
      {row('section', 'section', 'Section heading', 'For the tasks that come after it')}
      {ai && row('ai', 'ai', 'Make a task with AI', 'Describe it, then check it')}
      {ai && row('import', 'camera', 'Import a task', 'From a picture, a file or text')}
      {row('own-ai', 'paste', 'Use your own AI', 'Paste an answer from the AI chat you use')}
      {row('lesson', 'copyall', 'From another lesson', 'A task from your classes')}
      {row('hub', 'bank', 'From the Resource Hub', 'Ready-made activities')}
      {row('search', 'search', 'Search', lessons ? 'Your lessons and the Resource Hub' : 'Activities in the Resource Hub')}
    </PhoneSheet>
  );
}

export type PhoneNotes = { /** Their first line. */ first: string; view: ReactNode; edit: ReactNode };
/** Under the task: “Notes” and their first line. A press opens them. */
export function NotesStrip({ first, onOpen, strip }: { first: string; onOpen: () => void; strip?: React.RefObject<HTMLButtonElement> }) {
  return <button ref={strip} type="button" className="pt-strip" aria-label={`Your notes. ${first || 'No notes yet'}`} aria-haspopup="dialog" data-swiped onClick={onOpen}><b>Notes</b><span>{first || 'Add notes'}</span></button>;
}
export function NotesSheet({ notes, taskName, inClass = true, look, onClose }: { notes: PhoneNotes; taskName: string; inClass?: boolean; look: CSSProperties; onClose: () => void }) {
  const [empty] = useState(!notes.first), [writing, setWriting] = useState(empty); // nothing written yet: straight to writing, and Done closes
  return (
    <PhoneSheet title="Your notes" sub={`${taskName}${/[.!?…]$/.test(taskName) ? '' : '.'} ${notesSeenBy(inClass)}.`} onClose={onClose} style={look} className="pt-sheet">
      <div className="pt-notes">
        {writing ? notes.edit : notes.view}
        {writing ? <button type="button" className="btn primary" onClick={() => (empty ? onClose() : setWriting(false))}>Done</button> : <button type="button" className="btn" onClick={() => setWriting(true)}>Edit the notes</button>}
      </div>
    </PhoneSheet>
  );
}
