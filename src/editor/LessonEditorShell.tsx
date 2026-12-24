import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { SuiteScriptMark } from '../components/SuiteScriptMark';
import type { JSONContent } from '@tiptap/react';
import { TextSelection } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import { TaskRenderer } from '../components/TaskRenderer';
import { EditorRestMode, LocalActivityMode } from '../communicative/LocalActivity';
import { markEditPoint } from '../communicative/editPoint';
import { splitKey } from '../lib/questions';
import { auth } from '../lib/firebase';
import { PaneResizer, usePaneWidths } from '../components/PaneResizer';
import { PANE_WIDTHS } from '../components/SettingsPane';
import { rowField } from './toolRow';
import { SuiteScriptRepairContext } from './SuiteScriptRepair';
import './lesson-editor-shell.css';

type Panels = { left: boolean; right: boolean; compact: boolean };
type ShellProps = {
  context: 'class' | 'lesson' | 'hub';
  className?: string;
  panels: Panels;
  outline: ReactNode;
  settings?: ReactNode;
  children: ReactNode;
  overlays?: ReactNode;
  resizeLeft?: boolean;
  resizeRight?: boolean;
  fileId?: string;
  teaching?: boolean;
};

const TEACHING_PANES = { ...PANE_WIDTHS, right: 260 };
/** All three lesson destinations share pane ordering, widths and resize behaviour. */
export function LessonEditorShell({ context, className = '', panels, outline, settings, children, overlays, resizeLeft = true, resizeRight = true, fileId, teaching = false }: ShellProps) {
  // The right-hand pane holds the task's settings and the chosen element's tab: 300 px unless the teacher sets it.
  // While teaching it lists learners and answers, and the task needs the room.
  const panes = usePaneWidths(teaching ? TEACHING_PANES : PANE_WIDTHS);
  return <SuiteScriptRepairContext.Provider value={fileId ? { kind: 'file', fileId } : context === 'hub' ? { kind: 'resourceHub' } : null}><div className={`lesson-editor-shell lesson-layout ${className}`} data-editor-context={context} style={panes.style}>
    {outline}
    {panels.left && !panels.compact && resizeLeft && <PaneResizer side="left" width={panes.widths.left} onWidth={width => panes.set('left', width)} onReset={() => panes.reset('left')} />}
    {children}
    {panels.right && !panels.compact && resizeRight && <PaneResizer side="right" width={panes.widths.right} onWidth={width => panes.set('right', width)} onReset={() => panes.reset('right')} />}
    {settings}
    {overlays}
  </div></SuiteScriptRepairContext.Provider>;
}

const PAPER_DEFAULT = 52;
export function useLessonPaperSplit() {
  const key = `lesson.paperSplit.${auth.currentUser?.uid ?? 'local'}`;
  const [width, setWidth] = useState(() => { try { const saved = Number(localStorage.getItem(key)); return saved >= 25 && saved <= 70 ? saved : PAPER_DEFAULT; } catch { return PAPER_DEFAULT; } });
  useEffect(() => { try { localStorage.setItem(key, String(width)); } catch { /* optional preference */ } }, [key, width]);
  const set = (value: number) => setWidth(Math.max(25, Math.min(70, value)));
  return { width, set, reset: () => setWidth(PAPER_DEFAULT), style: { '--sh-w': `${width}%`, '--sh-r': (100 - width) / 100 } as CSSProperties };
}
export function LessonPaperDivider({ split }: { split: ReturnType<typeof useLessonPaperSplit> }) {
  return <div className="sh-divider lesson-paper-divider" role="separator" aria-orientation="vertical" aria-label="Resize the paper preview" aria-valuemin={25} aria-valuemax={70} aria-valuenow={Math.round(split.width)} tabIndex={0} title="Drag to resize. Double-click to reset." onDoubleClick={split.reset} onPointerDown={event => {
    event.preventDefault();
    const node = event.currentTarget;
    const bounds = node.parentElement?.getBoundingClientRect();
    if (!bounds) return;
    node.setPointerCapture(event.pointerId);
    const move = (moveEvent: PointerEvent) => split.set((moveEvent.clientX - bounds.left) / bounds.width * 100);
    const finish = () => { node.removeEventListener('pointermove', move); node.removeEventListener('pointerup', finish); node.removeEventListener('pointercancel', finish); };
    node.addEventListener('pointermove', move); node.addEventListener('pointerup', finish); node.addEventListener('pointercancel', finish);
  }} onKeyDown={event => { if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); split.set(split.width + (event.key === 'ArrowLeft' ? -5 : 5)); } else if (event.key === 'Home') { event.preventDefault(); split.reset(); } }} />;
}

/** One SuiteScript button, with its logo: it opens the whole lesson as SuiteScript. A single task opens from its own editor’s menu. */
export function LessonSuiteScriptMenu({ onLesson, disabled = false }: { onLesson: () => void; disabled?: boolean }) {
  return <button type="button" className="btn small-btn lesson-script-menu" aria-label="SuiteScript" data-tip={disabled ? 'Add a task first, then edit the lesson as SuiteScript.' : 'Edit the whole lesson as SuiteScript'} disabled={disabled} onClick={onLesson}><SuiteScriptMark size={20} /><span className="lesson-script-label">SuiteScript</span></button>;
}

/** An idle task shows its teacher answer view while the same editor stays mounted. */
export function LessonTaskSurface({ children, after, content, classId = '', classmates, layout = 'single', colScroll = 'separate', onExit }: { children: ReactNode; after?: ReactNode; content: JSONContent; classId?: string; classmates?: { id: string; name: string }[]; layout?: 'single' | 'two' | 'two-wide' | 'media'; colScroll?: 'separate' | 'together'; onExit?: () => void | boolean | Promise<void | boolean> }) {
  const [editing, setEditing] = useState(true);
  const [error, setError] = useState('');
  const host = useRef<HTMLDivElement>(null);
  const exit = useRef(onExit); exit.current = onExit;
  // An empty task stays ready to type in: there is nothing to show at rest.
  const blank = !(content.content ?? []).some(node => node.type !== 'paragraph' || !!node.content?.length);
  const blankNow = useRef(blank); blankNow.current = blank;
  useEffect(() => {
    if (!editing) return;
    const outside = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (blankNow.current) return;
      // Menus, pickers and lists open in their own layer outside the page; picking from them keeps editing.
      if (!target || !document.getElementById('root')?.contains(target)) return;
      // Working on the task keeps it open: its title, instruction, its own frame and the settings pane beside it.
      // Only leaving the task (another task, the task list, the top bar, another page) shows its answers.
      const frame = host.current?.closest('.frame-inner') ?? host.current;
      if (frame?.contains(target) || target.closest('.task-side, .sh-right, .lesson-tools-row')) return;
      if (target.closest('[role="dialog"], [role="menu"], [role="menubar"], .wn-back, .tippy-box, .ss-source, .editor-pop, .context-menu')) return;
      void Promise.resolve(exit.current?.()).then(saved => { if (saved !== false) { setEditing(false); setError(''); } }).catch(cause => setError(cause instanceof Error ? cause.message : 'The task could not be saved. Keep editing and try again.'));
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [editing]);
  const answerView = splitKey(content, true);
  // Words selected before the task came to rest can't be seen now, so a tool pressed on the way back never changes them.
  const letGo = () => {
    const dom = host.current?.querySelector<HTMLElement>('.ProseMirror[contenteditable="true"]') as (HTMLElement & { editor?: { view?: EditorView } }) | null;
    const view = dom?.editor?.view;
    if (view && view.state.selection instanceof TextSelection && !view.state.selection.empty) view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, view.state.selection.to)));
  };
  // Back to editing: the caret goes where the teacher clicked, else into the task, without scrolling the page.
  const start = (point?: { x: number; y: number }) => {
    setEditing(true);
    requestAnimationFrame(() => {
      const dom = host.current?.querySelector<HTMLElement>('.ProseMirror[contenteditable="true"]') ?? host.current?.querySelector<HTMLElement>('[contenteditable="true"]');
      const view = (dom as (HTMLElement & { editor?: { view?: EditorView } }) | null | undefined)?.editor?.view;
      if (view && point) {
        const box = view.dom.getBoundingClientRect();
        const hit = view.posAtCoords({ left: Math.min(Math.max(point.x, box.left + 1), box.right - 1), top: Math.min(Math.max(point.y, box.top + 1), box.bottom - 1) });
        if (hit) {
          try {
            view.dispatch(view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(hit.pos))));
            view.dom.focus({ preventScroll: true });
            return;
          } catch { /* fall back to focusing the task */ }
        }
      }
      dom?.focus({ preventScroll: true });
    });
  };
  return <div ref={host} className={'lesson-task-surface' + (editing ? ' is-editing' : '')}>
    {error && <p role="alert">{error}</p>}
    {/* The formatting bar stays where it is while the task shows its answers, so nothing on the page moves.
        Using the bar, or clicking the task, goes straight back to editing. */}
    <div className="lesson-task-surface__editor" onPointerDownCapture={editing ? undefined : () => { if (rowField()?.tools !== 'notes') { letGo(); setEditing(true); } }}>{children}</div>
    {!editing && <div className="lesson-task-surface__preview" onClickCapture={event => { event.preventDefault(); event.stopPropagation(); if (!(event.target as Element).closest('.lesson-task-surface__edit')) markEditPoint(event.clientX, event.clientY); start((event.target as Element).closest('.lesson-task-surface__edit') ? undefined : { x: event.clientX, y: event.clientY }); }}>
      <button type="button" className="lesson-task-surface__edit" onClick={() => start()}>Edit task</button>
      <EditorRestMode.Provider value={true}><LocalActivityMode.Provider value={true}><TaskRenderer content={answerView.content} responses={{}} revealed={answerView.key} disabled teacher reviewAllParts layout={layout} colScroll={colScroll} classId={classId} classmates={classmates} /></LocalActivityMode.Provider></EditorRestMode.Provider>
    </div>}
    {after}
  </div>;
}
