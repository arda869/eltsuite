import { LessonTaskSurface, LessonEditorShell, LessonSettingsTabs, LessonSetting as Fold, useLessonPaperSplit, LessonPaperDivider } from '../editor/LessonEditorShell';
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { TaskEditor } from '../editor/TaskEditor';
import { NotesEditor, NotesView } from '../editor/NotesEditor';
import { PresenterNotes, usePresenterNotes } from '../components/PresenterNotes';
import { InstrEditor, InstrView } from '../editor/InstrEditor';
import { TaskRenderer } from '../components/TaskRenderer';
import { IdentityMark } from '../components/Identity';
import { LocalActivityMode } from '../communicative/LocalActivity';
import { splitKey } from '../lib/questions';
import { lessonStyleOf } from '../lib/lessonStyle';
import { DOTS } from '../editor/nodes';
import { UiIcon } from '../components/UiIcon';
import { ask } from '../lib/ask';
import { PanelToggle, usePanels } from '../components/PanelToggles';
import { addLearnerVersion, newSection, reorderSections, type HubEditorSection, type HubResourceDraft } from './hubEditorData';

// The Resource Hub editor, laid out like a lesson in Classes: the tasks down the left (hover between
// two to add one there, drag one to move it), the task in the middle with its activity type, title,
// instruction and content, and its settings on the right. Teacher notes and the answer key are rows
// of their own, marked for teachers. In the paper view the printed page sits beside the task.

type Props = {
  draft: HubResourceDraft;
  editable: boolean;
  active: string;
  setActive: (id: string) => void;
  patch: (p: Partial<HubResourceDraft>) => void;
  patchSection: (id: string, p: Partial<HubEditorSection>) => void;
  onIdentity: (id: string) => void;
  generatedAnswers: string[];
  paper: boolean;
  preview: ReactNode; // kept mounted while switching views so PDF position is retained
  publishing: ReactNode; // the checklist and the publishing buttons
  checks: number;
  /** Open the selected learner task as whole-task SuiteScript. */
  onSuiteScriptTask?: () => void;
  /** The whole-task SuiteScript editor, shown in place of the task while it is open (as in Classes). */
  suiteTask?: ReactNode;
};

function Insert({ label, open, onOpen, onPick, canVersion }: { label: string; open: boolean; onOpen: (o: boolean) => void; onPick: (k: 'learner' | 'teacher' | 'version') => void; canVersion: boolean }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (!open) return;
    const out = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) onOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onOpen(false); };
    document.addEventListener('pointerdown', out);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', out); document.removeEventListener('keydown', esc); };
  }, [open, onOpen]);
  return (
    <details ref={ref} className="task-insert" open={open}>
      <summary aria-label={label} title={label} onClick={(e) => { e.preventDefault(); onOpen(!open); }}><span aria-hidden="true">+</span></summary>
      <div className="task-insert-menu" role="group" aria-label={label}>
        <button type="button" className="btn small-btn" data-tip="Learner task" onClick={() => onPick('learner')}><UiIcon name="plus" /><span className="task-insert-label">Learner task</span></button>
        <button type="button" className="btn small-btn" data-tip="Teacher notes" onClick={() => onPick('teacher')}><UiIcon name="notebook" /><span className="task-insert-label">Teacher notes</span></button>
        {canVersion && <button type="button" className="btn small-btn" data-tip="A/B version of the task above" onClick={() => onPick('version')}><UiIcon name="copyall" /><span className="task-insert-label">A/B version</span></button>}
      </div>
    </details>
  );
}

const plainText = (node: { text?: string; content?: Array<{ text?: string; content?: unknown[] }> } | null | undefined): string => {
  if (!node) return '';
  return [node.text ?? '', ...(node.content ?? []).map(child => plainText(child as typeof node))].filter(Boolean).join(' ');
};

const simpleNote = (node: { type?: string; content?: unknown[] } | null | undefined): boolean => {
  if (!node) return true;
  if (!['doc', 'paragraph', 'text', 'heading', 'bulletList', 'orderedList', 'listItem', 'blockquote', 'hardBreak'].includes(node.type ?? '')) return false;
  return (node.content ?? []).every(child => simpleNote(child as typeof node));
};

export function HubLessonEditor({ draft, editable, active, setActive, patch, patchSection, onIdentity, generatedAnswers, paper, preview, publishing, checks, onSuiteScriptTask, suiteTask }: Props) {
  const sections = draft.sections;
  const section = sections.find((s) => s.id === active) ?? sections[0];
  const [insertAt, setInsertAt] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropAt, setDropAt] = useState<number | null>(null);
  const [fold, setFold] = useState('who');
  // The same side panels as a lesson in Classes: arrow tabs to hide them, handles to resize them.
  const panels = usePanels('rh.editorPanels', 1100);
  const paperSplit = useLessonPaperSplit();
  const notesPane = usePresenterNotes('rhl.notesPane', 150);
  const isLesson = draft.resourceType === 'lesson';

  const insert = (k: 'learner' | 'teacher' | 'version', before: string | null) => {
    setInsertAt(null);
    if (k === 'version') {
      const at = before ? sections.findIndex((s) => s.id === before) : sections.length;
      const source = [...sections.slice(0, at)].reverse().find((s) => s.audience === 'learner');
      if (!source) return;
      const r = addLearnerVersion(sections, source.id);
      patch({ sections: r.sections });
      setActive(r.id);
      return;
    }
    const next = newSection(k);
    const at = before ? sections.findIndex((s) => s.id === before) : sections.length;
    patch({ sections: [...sections.slice(0, at), next, ...sections.slice(at)] });
    setActive(next.id);
  };
  const reorder = (id: string, to: number) => {
    const next = reorderSections(sections, id, to);
    if (next !== sections) patch({ sections: next });
  };
  const remove = async (s: HubEditorSection) => {
    if (sections.length < 2) return;
    if (!(await ask(`Remove “${s.title || 'this task'}”? You can’t undo this once the draft is saved.`, { ok: 'Remove', danger: true }))) return;
    const rest = sections.filter((x) => x.id !== s.id);
    if (s.versionGroup && rest.filter((x) => x.versionGroup === s.versionGroup).length === 1) {
      const i = rest.findIndex((x) => x.versionGroup === s.versionGroup);
      const { versionGroup: _g, versionLabel: _l, ...plain } = rest[i];
      void _g; void _l;
      rest[i] = plain;
    }
    patch({ sections: rest });
    setActive(rest[0]?.id ?? '');
  };

  let n = 0;
  const label = (s: HubEditorSection) => (s.versionLabel ? `${s.title} · ${s.versionLabel}` : s.title) || (s.audience === 'teacher' ? 'Teacher notes' : 'Task');
  const noteSection = section?.kind === 'notes' ? section : sections.find(item => item.kind === 'notes' && item.audience === 'teacher');
  const frameSection = section?.kind === 'notes' ? sections.find(item => item.audience === 'learner') ?? section : section;
  const teacher = frameSection?.audience === 'teacher';
  const learnerSeat = frameSection?.versionGroup ? Math.max(0, draft.sections.filter(item => item.versionGroup === frameSection.versionGroup).findIndex(item => item.id === frameSection.id)) : 0;
  const frame = frameSection && (
    <div className="frame-inner rhl-frame" data-spelling-editor="true">
      <div className={'frame-head' + (teacher ? ' rhl-teacher-head' : '')}>
        {teacher ? (
          <span className="rhl-for"><UiIcon name="lock" size={13} /> {frameSection.kind === 'answer-key' ? 'Answer key' : 'Teacher notes'} · only teachers see this</span>
        ) : (
          <div className="aid-row">
            {frameSection.identity ? <IdentityMark identity={frameSection.identity} onClick={editable ? () => onIdentity(frameSection.id) : undefined} /> : editable && (
              <button type="button" className="aid-add" onClick={() => onIdentity(frameSection.id)}><span className="aid-add-ic" aria-hidden="true"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg></span> Add an activity type</button>
            )}
            {frameSection.versionLabel && <span className="rhl-version">{frameSection.versionLabel}</span>}
          </div>
        )}
        <input className="task-title input" value={frameSection.title} placeholder={teacher ? 'Title, for example: Before the lesson' : 'Task title'} aria-label="Task title" disabled={!editable} onChange={(e) => patchSection(frameSection.id, { title: e.target.value })} />
        {editable ? (
          <InstrEditor key={frameSection.id + '-screen'} onSuiteScriptTask={!teacher ? onSuiteScriptTask : undefined} doc={frameSection.instrDoc} text={frameSection.instructions} suiteScriptAudience="resourceHub" suiteScriptEnabled suiteScriptLearnerSeat={learnerSeat} suiteScriptPreviewAudience={teacher ? 'teacher' : 'learner'} onChange={(instrDoc, instructions) => patchSection(frameSection.id, { instrDoc, instructions })} placeholder={teacher ? 'Introduction, for example: Before the lesson (optional)' : undefined} />
        ) : <InstrView doc={frameSection.instrDoc} text={frameSection.instructions} />}
      </div>
      {frameSection.kind === 'answer-key' && (
        <div className="rhe-answer-preview rhl-key">
          <strong>Answers from the learner tasks</strong>
          {generatedAnswers.length ? <pre>{generatedAnswers.join('\n')}</pre> : <p>Answers you give in the learner tasks appear here by themselves. Add suggested answers to open questions below.</p>}
        </div>
      )}
      <div className="frame-body">
        {editable ? (
          <LessonTaskSurface key={frameSection.id} content={frameSection.content} layout={frameSection.suiteScriptTaskMeta?.layout} colScroll={frameSection.suiteScriptTaskMeta?.colScroll}><TaskEditor key={frameSection.id} onSuiteScriptTask={!teacher ? onSuiteScriptTask : undefined} compact content={frameSection.content} onChange={(content) => patchSection(frameSection.id, { content })} classId="" suiteScriptAudience="resourceHub" suiteScriptEnabled suiteScriptLearnerSeat={learnerSeat} suiteScriptPreviewAudience={teacher ? 'teacher' : 'learner'} textOnly={teacher} label={frameSection.title} taskTitle={frameSection.title} taskContext={frameSection.instructions} /></LessonTaskSurface>
        ) : (
          <LocalActivityMode.Provider value={true}><TaskRenderer content={splitKey(frameSection.content, true).content} responses={{}} disabled classId="" /></LocalActivityMode.Provider>
        )}
      </div>
    </div>
  );

  return (
    <LessonEditorShell context="hub" panels={panels} resizeRight={!!section && !suiteTask} className={'lesson-layout rhl' + panels.cls + (section && !suiteTask ? '' : ' no-right') + (suiteTask ? ' suite-task-mode' : '')} outline={<nav className="task-list" aria-label="Tasks">
        {panels.compact && <button type="button" className="btn small-btn compact-panel-close" onClick={panels.toggleLeft}>Close task list</button>}
        <textarea
          className="lesson-title"
          rows={1}
          value={draft.title}
          placeholder={isLesson ? 'Lesson title' : 'Activity title'}
          aria-label={isLesson ? 'Lesson title' : 'Activity title'}
          readOnly={!editable}
          ref={(el) => { if (el) { el.style.height = '0'; el.style.height = el.scrollHeight + 'px'; } }}
          onChange={(e) => patch({ title: e.target.value.replace(/\n/g, ' ') })}
          onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), e.currentTarget.blur())}
        />
        {sections.map((s, i) => (
          <Fragment key={s.id}>
            {editable && <Insert label={'Add before ' + label(s)} open={insertAt === s.id} onOpen={(o) => setInsertAt(o ? s.id : null)} onPick={(k) => insert(k, s.id)} canVersion={sections.slice(0, i).some((x) => x.audience === 'learner')} />}
            <div
              className={'task-row' + (s.versionGroup && sections.find((x) => x.versionGroup === s.versionGroup)?.id !== s.id ? ' variant-row' : '') + (s.id === section?.id ? ' on' : '') + (dragId === s.id ? ' dragging' : '') + (dropAt === i ? ' drop-before' : '') + (dropAt === sections.length && i === sections.length - 1 ? ' drop-after' : '') + (s.audience === 'teacher' ? ' rhl-t' : '')}
              draggable={editable}
              onDragStart={(e) => { setDragId(s.id); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', s.id); }}
              onDragOver={(e) => { if (!dragId) return; e.preventDefault(); const r = e.currentTarget.getBoundingClientRect(); setDropAt(e.clientY < r.top + r.height / 2 ? i : i + 1); }}
              onDrop={(e) => { e.preventDefault(); if (dragId && dropAt !== null) reorder(dragId, dropAt); setDragId(null); setDropAt(null); }}
              onDragEnd={() => { setDragId(null); setDropAt(null); }}
            >
              {editable && <span className="drag-handle" aria-hidden="true" title="Drag to move">{DOTS}</span>}
              <button type="button" className="task-pick" onClick={() => setActive(s.id)}>
                {s.audience === 'learner' ? (!s.versionGroup || sections.find((x) => x.versionGroup === s.versionGroup)?.id === s.id ? <span className="n">{++n}</span> : <span className="n rhl-v">{(s.versionLabel || '').replace(/^Learner\s+/, '') || '·'}</span>) : <span className="n rhl-tn" aria-hidden="true"><UiIcon name="lock" size={12} /></span>}
                <span className="rhl-row-t">{label(s)}</span>
              </button>
            </div>
          </Fragment>
        ))}
        {editable && <Insert label="Add at the end" open={insertAt === 'end'} onOpen={(o) => setInsertAt(o ? 'end' : null)} onPick={(k) => insert(k, null)} canVersion={sections.some((x) => x.audience === 'learner')} />}
      </nav>} settings={<>{section && (
        <aside className="task-side folds" aria-label="Task settings"><LessonSettingsTabs>
          {panels.compact && <button type="button" className="btn small-btn compact-panel-close" onClick={panels.toggleRight}>Close task settings</button>}
          <Fold id="who" title="Who sees this" open={fold} setOpen={setFold}>
            <span className="seg" role="radiogroup" aria-label="Who sees this">
              {(['learner', 'teacher'] as const).map((a) => (
                <button key={a} type="button" role="radio" aria-checked={section.audience === a} className={section.audience === a ? 'on' : ''} disabled={!editable || !!section.versionGroup} onClick={() => patchSection(section.id, { audience: a, kind: a === 'learner' ? 'task' : section.kind === 'task' ? 'notes' : section.kind })}>{a === 'learner' ? 'Learners' : 'Teachers only'}</button>
              ))}
            </span>
            {section.audience === 'teacher' && (
              <span className="seg" role="radiogroup" aria-label="Kind of teacher page">
                {([['notes', 'Notes'], ['answer-key', 'Answer key']] as const).map(([k, l]) => (
                  <button key={k} type="button" role="radio" aria-checked={section.kind === k} className={section.kind === k ? 'on' : ''} disabled={!editable} onClick={() => patchSection(section.id, { kind: k })}>{l}</button>
                ))}
              </span>
            )}
            <p className="hint">{section.audience === 'teacher' ? 'Printed with the teacher’s pages and copied to Classes as hidden notes.' : 'Printed for learners and copied to Classes as a task.'}</p>
          </Fold>
          {section.audience === 'learner' && (
            <Fold id="versions" title="Versions" open={fold} setOpen={setFold}>
              <p className="hint">Learner A and Learner B see different pages of the same task, for information gaps.</p>
              {section.versionGroup && (
                <label className="field"><span>This version’s name</span><input value={section.versionLabel ?? ''} disabled={!editable} placeholder="Learner A, Customer…" onChange={(e) => patchSection(section.id, { versionLabel: e.target.value })} /></label>
              )}
              {editable && <button type="button" className="btn small-btn" onClick={() => { const r = addLearnerVersion(sections, section.id); patch({ sections: r.sections }); setActive(r.id); }}>Make {section.versionGroup ? 'another version' : 'version B'}</button>}
            </Fold>
          )}
          {section.audience === 'learner' && (
            <Fold id="paper" title="On paper" open={fold} setOpen={setFold}>
              <p className="hint">A different instruction for the printed page. Leave it empty to print the one above.</p>
              {editable ? <InstrEditor key={section.id + '-paper'} doc={section.printInstrDoc} text={section.printInstructions ?? ''} suiteScriptAudience="resourceHub" suiteScriptEnabled suiteScriptLearnerSeat={learnerSeat} suiteScriptPreviewAudience={teacher ? 'teacher' : 'learner'} onChange={(printInstrDoc, printInstructions) => patchSection(section.id, { printInstrDoc, printInstructions })} placeholder="Instruction on paper, for example: Write the answers on the lines." /> : <InstrView doc={section.printInstrDoc} text={section.printInstructions ?? ''} />}
            </Fold>
          )}
          {section.audience === 'learner' && <Fold id="layout" title="Layout" open={fold} setOpen={setFold}>
            <span className="seg" role="radiogroup" aria-label="Column widths">{([['single', 'One column'], ['two', 'Equal'], ['two-wide', 'Wide left'], ['media', 'Media + questions']] as const).map(([layout, label]) => <button key={layout} type="button" role="radio" aria-checked={(section.suiteScriptTaskMeta?.layout ?? 'single') === layout} className={(section.suiteScriptTaskMeta?.layout ?? 'single') === layout ? 'on' : ''} disabled={!editable} onClick={() => {
              const nodes = section.content.content ?? [], hasBreak = nodes.some(node => node.type === 'columnBreak');
              const content = layout === 'single' ? { ...section.content, content: nodes.filter(node => node.type !== 'columnBreak') } : hasBreak ? section.content : { ...section.content, content: [...nodes.slice(0, Math.max(1, Math.ceil(nodes.length / 2))), { type: 'columnBreak' }, ...nodes.slice(Math.max(1, Math.ceil(nodes.length / 2)))] };
              patchSection(section.id, { content, suiteScriptTaskMeta: { ...section.suiteScriptTaskMeta, layout } });
            }}>{label}</button>)}</span>
            <span className="seg" role="radiogroup" aria-label="Scrolling">{([['separate', 'Scroll separately'], ['together', 'Scroll together']] as const).map(([colScroll, label]) => <button key={colScroll} type="button" role="radio" aria-checked={(section.suiteScriptTaskMeta?.colScroll ?? 'separate') === colScroll} className={(section.suiteScriptTaskMeta?.colScroll ?? 'separate') === colScroll ? 'on' : ''} disabled={!editable} onClick={() => patchSection(section.id, { suiteScriptTaskMeta: { ...section.suiteScriptTaskMeta, colScroll } })}>{label}</button>)}</span>
          </Fold>}
          <Fold id="publish" title="Readiness" open={fold} setOpen={setFold} badge={checks ? <span className="rhl-badge" aria-label={`${checks} to fix`}>{checks}</span> : undefined}>
            {publishing}
          </Fold>
          {editable && sections.length > 1 && (
            <button type="button" className="btn link small rhl-remove" onClick={() => void remove(section)}>Remove this {section.audience === 'teacher' ? 'page' : 'task'}</button>
          )}
        </LessonSettingsTabs></aside>
      )}</>}><LessonSettingsTabs>
<div className="center-col">
        <div className="panel-toggles">
          <PanelToggle side="left" open={panels.left} onClick={panels.toggleLeft} label="the task list" />
          {section && !suiteTask && <PanelToggle side="right" open={panels.right} onClick={panels.toggleRight} label="the task settings" />}
        </div>
        <main className="task-frame rhl-main" data-lesson-style={lessonStyleOf(draft)}>
          <div className={'rhl-paper' + (paper && !suiteTask ? '' : ' rhl-digital')} style={paperSplit.style}>
            <section className="rhl-paper-page" aria-label="The printed page" hidden={!paper || !!suiteTask}>{preview}</section>
            {paper && !suiteTask && <LessonPaperDivider split={paperSplit} />}
            <section className="rhl-paper-edit" aria-label="Edit the task">{suiteTask ?? frame}</section>
          </div>
        </main>
        {noteSection && <PresenterNotes pane={notesPane} hasNotes={!!plainText(noteSection.content).trim()}>
          {section?.kind === 'notes' && <details className="rhl-note-details"><summary>Page title and introduction</summary><label>Title<input value={noteSection.title} disabled={!editable} onChange={event => patchSection(noteSection.id, { title: event.target.value })} /></label><label>Introduction<textarea value={noteSection.instructions} disabled={!editable} onChange={event => patchSection(noteSection.id, { instructions: event.target.value })} /></label></details>}
          {editable ? simpleNote(noteSection.content)
            ? <NotesEditor key={noteSection.id} className="pn-editor" doc={noteSection.content} text={plainText(noteSection.content)} onChange={content => patchSection(noteSection.id, { content })} placeholder="Click to add notes" />
            : <TaskEditor key={noteSection.id} compact textOnly content={noteSection.content} onChange={content => patchSection(noteSection.id, { content })} classId="" label="Teacher notes" />
            : simpleNote(noteSection.content) ? <NotesView doc={noteSection.content} text={plainText(noteSection.content)} /> : <LocalActivityMode.Provider value={true}><TaskRenderer content={noteSection.content} responses={{}} disabled classId="" /></LocalActivityMode.Provider>}
        </PresenterNotes>}
      </div>
</LessonSettingsTabs></LessonEditorShell>
  );
}
