import { LessonTaskSurface, LessonEditorShell, LessonSettingsTabs, LessonSetting as LessonSettingsFold, useLessonPaperSplit, LessonPaperDivider, LessonSuiteScriptMenu } from '../editor/LessonEditorShell';
import { Fragment, useEffect, useRef, useState } from 'react';
import { TaskInsert } from '../components/TaskInsert';
import { PresenterNotes, usePresenterNotes } from '../components/PresenterNotes';
import { NotesEditor, NotesView } from '../editor/NotesEditor';
import { OPEN_TASK_FROM_COMMENT, setCommentTask } from '../components/FileComments';
import { createPortal } from 'react-dom';
import type { JSONContent } from '@tiptap/react';
import { collection, deleteDoc, doc, getDocs, onSnapshot, orderBy, query, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { newId, tasksCol, taskRef } from '../lib/tasks';
import { addTask } from '../lib/tasks';
import { addItem, type ClassDoc, type Item } from '../lib/classes';
import { allTeacherClasses } from '../lib/coteach';
import { lessonTaskBody } from '../lib/libtasks';
import { newSharedDoc, type SharedDoc } from '../lib/sharedDocs';
import { SuiteScriptStructureEditor } from '../editor/SuiteScriptStructureEditor';
import { toSuiteScriptBundle, type SuiteScriptBundle } from '../lib/suiteScriptBundle';
import { loadFileSuiteScript, saveFileSuiteScript, type FileSuiteBaseline } from './suiteScriptFile';
import { TaskEditor, SUITE_TYPES } from '../editor/TaskEditor';
import { InstrEditor, InstrView } from '../editor/InstrEditor';
import { InstructionPair } from '../editor/InstructionPair';
import { TaskRenderer } from '../components/TaskRenderer';
import { LocalActivityMode, LocalLearnerPreviewMode } from '../communicative/LocalActivity';
import { splitKey } from '../lib/questions';
import type { Responses } from '../lib/questions';
import { PaperBar, SheetView, type Paper, type Zoom } from './SheetView';
import { useSheet } from './useSheet';
import { LessonStylePicker } from '../components/LessonStylePicker';
import { lessonStyleOf, type LessonStyle } from '../lib/lessonStyle';
import { useAuth } from '../lib/auth';
import { ask, tell } from '../lib/ask';
import { theme } from '../lib/themes';
import { useNavigate } from 'react-router-dom';
import { lessonLiveApi, type LessonTeacherState } from '../resourceHub/lessonLiveApi';
import { StandaloneLessonInvite } from '../resourceHub/StandaloneLessonInvite';
import { openMenuAt } from '../components/ContextMenu';
import { FileLessonAi, FILE_AI_NEXT } from './FileLessonAi';
import { LessonStart, isBlankTask } from '../editor/LessonStart';
import { useAiPilot } from '../ai/pilot';
import { IdentityDialog, IdentityMark, RefsContext } from '../components/Identity';
import { lessonIdentities, refTargets, type ActivityIdentity } from '../lib/identity';
import { PanelToggle, usePanels } from '../components/PanelToggles';

// A whole lesson kept in Files: sections and tasks, written here, then added to any class as a
// new lesson. Answers stay with the tasks.

// A small QR mark for "Invite learners".
export const QrGlyph = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: 4 }}><rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1" /><rect x="14" y="3.5" width="6.5" height="6.5" rx="1" /><rect x="3.5" y="14" width="6.5" height="6.5" rx="1" /><path d="M14 14h2.5v2.5H14zM18 18h2.5v2.5H18zM14 20.5h2M20.5 14v2" /></svg>;

export const LESSON_TYPES: { v: Exclude<Item['type'], 'flashcards'>; label: string; hint: string }[] = [
  { v: 'lesson', label: 'Lesson', hint: 'Taught in class' },
  { v: 'practice', label: 'Practice', hint: 'Learners work through it on their own' },
  { v: 'homework', label: 'Homework', hint: 'With a due date' },
  { v: 'exam', label: 'Exam', hint: 'Timed, with results released later' },
];
export type LessonRow = { id: string; order: number; kind: 'task' | 'section'; title: string; instructions: string; instrDoc?: JSONContent | null; content: JSONContent; print?: Paper | null; layout?: 'single' | 'two' | 'two-wide' | 'media'; colScroll?: 'separate' | 'together'; teacherNotes?: string; teacherNotesDoc?: JSONContent | null; anchor?: string; identity?: ActivityIdentity | null };
const rowsCol = (id: string) => collection(db, 'sharedDocs', id, 'tasks');
const TRASH = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
  </svg>
);
const notesCol = (id: string) => collection(db, 'sharedDocs', id, 'taskNotes');
const EMPTY: JSONContent = { type: 'doc', content: [{ type: 'paragraph' }] };
const hasCommunicativeActivity = (node?: JSONContent | null): boolean => !!node && (node.type === 'communicativeActivity' || !!node.content?.some(hasCommunicativeActivity));

export function useRows(id?: string) {
  const [rows, setRows] = useState<LessonRow[] | null>(null);
  useEffect(() => {
    if (!id) return;
    let taskRows: LessonRow[] = [], notes: Record<string, string> = {}, noteDocs: Record<string, JSONContent | null> = {};
    const publish = () => setRows(taskRows.map(row => ({ ...row, teacherNotes: notes[row.id] ?? '', teacherNotesDoc: noteDocs[row.id] ?? null })));
    const stopRows = onSnapshot(
      query(rowsCol(id), orderBy('order')),
      (s) => { taskRows = s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LessonRow, 'id'>) })); publish(); },
      () => setRows([]),
    );
    const stopNotes = onSnapshot(notesCol(id), snapshot => {
      notes = Object.fromEntries(snapshot.docs.map(entry => [entry.id, String(entry.get('text') ?? '')]));
      noteDocs = Object.fromEntries(snapshot.docs.map(entry => [entry.id, (entry.get('doc') as JSONContent | undefined) ?? null]));
      publish();
    }, () => { notes = {}; publish(); });
    return () => { stopRows(); stopNotes(); };
  }, [id]);
  return rows;
}

// A class lesson, copied into Files.
export async function saveLessonToFiles(owner: { uid: string; name: string }, classId: string, itemId: string, title: string) {
  const id = await newSharedDoc(owner, 'lesson', title, '', { originClassId: classId, originItemId: itemId });
  const s = await getDocs(query(tasksCol(classId, itemId), orderBy('order')));
  const b = writeBatch(db);
  let i = 0;
  for (const t of s.docs) {
    const d = t.data();
    const body = d.kind === 'section' ? null : await lessonTaskBody({ classId, itemId, taskId: t.id });
    b.set(doc(rowsCol(id), newId()), JSON.parse(JSON.stringify({ order: i++, kind: d.kind === 'section' ? 'section' : 'task', anchor: d.anchor || t.id, ...(d.identity ? { identity: d.identity } : {}), title: String(d.title ?? ''), instructions: String(d.instructions ?? ''), instrDoc: d.instrDoc ?? null, print: d.print ?? null, layout: d.layout ?? 'single', colScroll: d.colScroll ?? 'separate', content: body?.content ?? EMPTY })));
  }
  await b.commit();
  return id;
}

async function addToClass(rows: LessonRow[], c: ClassDoc, title: string, type: Item['type'] = 'lesson') {
  const itemId = await addItem(c.id, null, title, Date.now(), type);
  let i = 0;
  for (const r of rows) {
    const taskId = await addTask(c.id, itemId, i++, r.kind, { title: r.title, instructions: r.instructions, content: r.content ?? EMPTY });
    // The row's anchor goes with it, so references between its tasks still find them in the class.
    await updateDoc(taskRef(c.id, itemId, taskId), JSON.parse(JSON.stringify({ anchor: r.anchor || r.id, ...(r.identity ? { identity: r.identity } : {}), ...(r.instrDoc ? { instrDoc: r.instrDoc } : {}), ...(r.print ? { print: r.print } : {}), layout: r.layout ?? 'single', colScroll: r.colScroll ?? 'separate' })));
    if (r.teacherNotes) await setDoc(doc(taskRef(c.id, itemId, taskId), 'private', 'notes'), { text: r.teacherNotes });
  }
  return itemId;
}

// From anywhere a lesson file is listed (the organisation library, say): its tasks, then the class.
export function CopyToClass({ docId, title, type, onClose }: { docId: string; title: string; type?: Item['type']; onClose: () => void }) {
  const [rows, setRows] = useState<LessonRow[] | null>(null);
  useEffect(() => { void Promise.all([getDocs(query(rowsCol(docId), orderBy('order'))), getDocs(notesCol(docId)).catch(() => null)]).then(([tasks, notes]) => {
    const noteMap = Object.fromEntries(notes?.docs.map(entry => [entry.id, String(entry.get('text') ?? '')]) ?? []);
    setRows(tasks.docs.map(entry => ({ id: entry.id, ...(entry.data() as Omit<LessonRow, 'id'>), teacherNotes: noteMap[entry.id] ?? '' })));
  }).catch(() => setRows([])); }, [docId]);
  return rows ? <AddToClass rows={rows} title={title} type={type} onClose={onClose} /> : null;
}

function AddToClass({ rows, title, type, onClose }: { rows: LessonRow[]; title: string; type?: Item['type']; onClose: () => void }) {
  const { user } = useAuth();
  const [classes, setClasses] = useState<ClassDoc[] | null>(null);
  const [busy, setBusy] = useState('');
  const [selected, setSelected] = useState<string[]>(() => rows.map(row => row.id));
  const chosen = rows.filter(row => selected.includes(row.id));
  const taskCount = chosen.filter(row => row.kind === 'task').length;
  useEffect(() => void (user && allTeacherClasses(user.uid).then((l) => setClasses(l.filter((c) => c.status === 'active')))), [user]);
  const go = async (c: ClassDoc) => {
    if (!taskCount) return;
    setBusy(c.id);
    try {
      const itemId = await addToClass(chosen, c, title, type);
      window.open(`/class/${c.id}/lesson/${itemId}`, '_blank');
      onClose();
    } catch (e) {
      console.error(e);
      void tell('We couldn’t add the lesson. Try again.');
      setBusy('');
    }
  };
  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog" role="dialog" aria-label="Add to a class">
        <h2>Add “{title}” to a class</h2>
        <span className="hint">Choose the tasks to copy. They become a new lesson in the class, with their answers. The original stays here.</span>
        <fieldset className="lf-copy-tasks"><legend>Tasks to copy</legend><div className="lf-copy-all"><button type="button" className="btn link small" onClick={() => setSelected(rows.map(row => row.id))}>Select all</button><button type="button" className="btn link small" onClick={() => setSelected([])}>Clear</button></div>{rows.map((row, index) => <label key={row.id}><input type="checkbox" checked={selected.includes(row.id)} onChange={event => setSelected(current => event.target.checked ? [...current, row.id] : current.filter(id => id !== row.id))} /><span>{row.kind === 'section' ? 'Section' : `Task ${rows.slice(0, index + 1).filter(item => item.kind === 'task').length}`}</span><strong>{row.title || (row.kind === 'section' ? 'Untitled section' : 'Untitled task')}</strong></label>)}</fieldset>
        {!taskCount && <p className="lf-copy-error" role="alert">Select at least one task to copy.</p>}
        <div className="lf-classes">
          {classes === null ? (
            <span className="hint">Opening your classes…</span>
          ) : classes.length ? (
            classes.map((c) => (
              <button key={c.id} type="button" className="lf-class" style={{ ['--cc' as string]: theme(c.themeColor).accent }} disabled={!!busy || !taskCount} onClick={() => void go(c)}>
                <i />
                <b>{c.name}</b>
                <span className="hint">{busy === c.id ? 'Adding…' : c.level}</span>
              </button>
            ))
          ) : (
            <span className="hint">You have no classes yet.</span>
          )}
        </div>
        <div className="row-between" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

export function LessonFile({ d, canEdit, headerSlot, viewSlot }: { d: SharedDoc; canEdit: boolean; headerSlot?: HTMLElement | null; viewSlot?: HTMLElement | null }) {
  const navigate = useNavigate();
  const rows = useRows(d.id);
  const liveHasCommunicativeActivity = rows?.some(row => hasCommunicativeActivity(row.content) || hasCommunicativeActivity(row.instrDoc)) ?? false;
  const [liveBusy, setLiveBusy] = useState(false);
  const [liveError, setLiveError] = useState('');
  const [liveInvite, setLiveInvite] = useState<{ runId: string; code: string } | null>(null);
  const [liveInviteOpen, setLiveInviteOpen] = useState(false);
  useEffect(() => { setLiveInvite(null); setLiveInviteOpen(false); }, [d.id]);
  const [suiteStructure, setSuiteStructure] = useState<'task' | 'activity' | null>(null);
  const [suiteError, setSuiteError] = useState('');
  const suiteBaseline = useRef<FileSuiteBaseline | null>(null);
  const suiteValidate = useRef<((content: JSONContent) => void) | null>(null);
  const [idOpen, setIdOpen] = useState(false);
  const panels = usePanels('lf.lessonPanels', 900);
  const paperSplit = useLessonPaperSplit();
  const [fold, setFold] = useState('who');
  const [editorNonce, setEditorNonce] = useState(0);
  const fileOrigin = d as SharedDoc & { originClassId?: string; sourceClassId?: string; classId?: string };
  const standaloneLive = canEdit && d.standaloneLesson === true && !fileOrigin.originClassId && !fileOrigin.sourceClassId && !fileOrigin.classId;
  const startLive = async () => {
    if (liveBusy) return;
    setLiveBusy(true); setLiveError('');
    try {
      if (liveInvite) {
        const current = await lessonLiveApi<LessonTeacherState>('teacherState', { runId: liveInvite.runId });
        if (!current.run.expired && current.run.status === 'running') {
          navigate(`/resource-hub/lesson/live/${encodeURIComponent(liveInvite.runId)}`);
          return;
        }
        if (!current.run.expired && current.run.status === 'lobby' && current.code) {
          setLiveInvite({ runId: liveInvite.runId, code: current.code });
          setLiveInviteOpen(true);
          return;
        }
      }
      if (liveHasCommunicativeActivity) {
        setLiveError('Communicative activities can be taught live from a Class lesson. Remove them before starting this standalone lesson live.');
        return;
      }
      const result = await lessonLiveApi<{ runId: string; code: string }>('start', { fileId: d.id });
      setLiveInvite(result);
      setLiveInviteOpen(true);
    }
    catch (cause) { setLiveError((cause as Error).message); setLiveBusy(false); }
    finally { setLiveBusy(false); }
  };
  const [sel, setSel] = useState('');
  const aiOn = useAiPilot();
  // Worksheet view: the lesson as A4 pages, as in a class lesson. Remembered on this device.
  const [sheet, setSheetState] = useState(() => {
    try {
      return localStorage.getItem('ll.sheetView') === '1';
    } catch {
      return false;
    }
  });
  const sheetData = useSheet(d.title, rows ?? [], { classId: 'user:' + d.owner, accent: '#d98f63', lessonStyle: lessonStyleOf(d) }, sheet);
  const [zoom, setZoomState] = useState<Zoom>(() => {
    try {
      return localStorage.getItem('ll.sheetZoom') === 'page' ? 'page' : 'width';
    } catch {
      return 'width';
    }
  });
  const setZoom = (z: Zoom) => {
    setZoomState(z);
    try {
      localStorage.setItem('ll.sheetZoom', z);
    } catch {
      /* fine */
    }
  };
  const setSheet = (on: boolean) => {
    setSheetState(on);
    try {
      localStorage.setItem('ll.sheetView', on ? '1' : '');
    } catch {
      /* fine */
    }
  };
  const [adding, setAdding] = useState(false);
  const [styling, setStyling] = useState(false);
  const style = lessonStyleOf(d);
  const [learnerPreview, setLearnerPreview] = useState(false);
  const [previewResponses, setPreviewResponses] = useState<Responses>({});
  const chooseView = (next: 'digital' | 'paper' | 'learner') => {
    setLearnerPreview(next === 'learner');
    if (next === 'learner') setPreviewResponses({});
    else setSheet(next === 'paper');
  };
  const saveT = useRef<Record<string, number>>({});
  const pendingChanges = useRef<Record<string, Partial<LessonRow>>>({});
  const activeWrites = useRef<Promise<unknown>[]>([]);
  const [insertAt, setInsertAt] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropAt, setDropAt] = useState<number | null>(null);
  const notesPane = usePresenterNotes();
  // Comments can be about the task being edited, and a comment opens its task again.
  const curRow = rows?.find((r) => r.id === sel);
  useEffect(() => { setCommentTask(curRow?.kind === 'task' ? { id: curRow.id, title: curRow.title } : null); }, [curRow?.id, curRow?.title, curRow?.kind]);
  useEffect(() => () => setCommentTask(null), []);
  useEffect(() => { const f = (e: Event) => setSel((e as CustomEvent<string>).detail); window.addEventListener(OPEN_TASK_FROM_COMMENT, f); return () => window.removeEventListener(OPEN_TASK_FROM_COMMENT, f); }, []);
  useEffect(() => {
    if (rows && !rows.some((r) => r.id === sel)) setSel(rows.find((r) => r.kind === 'task')?.id ?? rows[0]?.id ?? '');
  }, [rows, sel]);
  // A blank lesson opens with task 1 ready to type in. Its id is fixed, so two people opening it at once make one task.
  const startMade = useRef('');
  useEffect(() => {
    if (!rows || rows.length || !canEdit || startMade.current === d.id) return;
    startMade.current = d.id;
    void setDoc(doc(rowsCol(d.id), 'start'), { order: 0, kind: 'task', title: '', instructions: '', content: EMPTY, starter: true }).catch(() => { startMade.current = ''; });
  }, [rows, canEdit, d.id]);
  const dropStart = async (keep?: string) => {
    const start = rows?.find(r => r.id === 'start');
    if (!start || start.id === keep || rows!.length < 2 || !isBlankTask(start)) return;
    await deleteDoc(doc(rowsCol(d.id), 'start')).catch(() => {});
  };
  if (!rows) return <div className="dp-msg">Opening the lesson…</div>;
  const cur = rows.find((r) => r.id === sel);
  const savePending = (id: string) => {
    window.clearTimeout(saveT.current[id]);
    const changed = pendingChanges.current[id];
    delete pendingChanges.current[id];
    if (!changed) return Promise.resolve();
    const { teacherNotes, teacherNotesDoc, ...taskChanges } = changed;
    const writing = Promise.all([
      ...(Object.keys(taskChanges).length ? [updateDoc(doc(rowsCol(d.id), id), JSON.parse(JSON.stringify(taskChanges)))] : []),
      ...(teacherNotes !== undefined ? [setDoc(doc(notesCol(d.id), id), JSON.parse(JSON.stringify({ text: teacherNotes, ...(teacherNotesDoc ? { doc: teacherNotesDoc } : {}) })))] : []),
    ]);
    activeWrites.current.push(writing);
    void writing.finally(() => { activeWrites.current = activeWrites.current.filter(write => write !== writing); }).catch(() => {});
    return writing;
  };
  const flushPending = async () => {
    const previous = [...activeWrites.current];
    await Promise.all([...previous, ...Object.keys(pendingChanges.current).map(savePending)]);
  };
  const patch = (id: string, p: Partial<LessonRow>, wait = 600) => {
    pendingChanges.current[id] = { ...pendingChanges.current[id], ...p };
    window.clearTimeout(saveT.current[id]);
    saveT.current[id] = window.setTimeout(() => void savePending(id).catch(() => {}), wait);
  };
  const add = async (kind: 'task' | 'section', before?: LessonRow | null) => {
    const id = newId();
    const at = before === null ? rows.length : before ? before.order - 0.5 : cur ? cur.order + 0.5 : rows.length;
    await setDoc(doc(rowsCol(d.id), id), { order: at, kind, title: kind === 'section' ? 'New section' : 'New task', instructions: '', content: EMPTY });
    const b = writeBatch(db);
    [...rows, { id, order: at } as LessonRow].sort((a, b2) => a.order - b2.order).forEach((r, i) => b.update(doc(rowsCol(d.id), r.id), { order: i }));
    await b.commit();
    setSel(id);
  };
  const reorder = async (id: string, to: number) => {
    const list = rows.filter((r) => r.id !== id);
    const it = rows.find((r) => r.id === id);
    if (!it) return;
    const from = rows.findIndex((r) => r.id === id);
    list.splice(to > from ? to - 1 : to, 0, it);
    const b = writeBatch(db);
    list.forEach((r, k) => b.update(doc(rowsCol(d.id), r.id), { order: k }));
    await b.commit();
  };
  // Deleting asks first, drops any change still waiting to be saved, and the next task is chosen.
  const removeRow = async (r: LessonRow) => {
    const name = r.title || (r.kind === 'section' ? 'Section' : 'Untitled task');
    const ok = await ask(r.kind === 'section' ? `Delete the section “${name}”? Its tasks stay.` : `Delete the task “${name}”? You can’t undo this.`);
    if (!ok) return;
    window.clearTimeout(saveT.current[r.id]);
    delete pendingChanges.current[r.id];
    try {
      await deleteDoc(doc(rowsCol(d.id), r.id));
    } catch {
      void tell('We couldn’t delete that just now. Check your connection and try again.');
    }
  };
  const move = async (id: string, by: number) => {
    const list = [...rows];
    const i = list.findIndex((r) => r.id === id);
    const j = i + by;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    const b = writeBatch(db);
    list.forEach((r, k) => b.update(doc(rowsCol(d.id), r.id), { order: k }));
    await b.commit();
  };
  const openSuiteScript = async (kind: 'task' | 'activity') => {
    try { if (!canEdit) throw new Error('You no longer have permission to edit this lesson.'); await flushPending(); setSuiteError(''); setSuiteStructure(kind); }
    catch (cause) { setSuiteError(cause instanceof Error ? cause.message : 'Save the lesson before opening SuiteScript.'); }
  };
  const loadSuiteScript = async (ids: string[]) => {
    await flushPending();
    const result = await loadFileSuiteScript(d.id, ids, suiteStructure ?? 'task');
    suiteBaseline.current = result.baseline;
    return toSuiteScriptBundle(result.bundle, SUITE_TYPES);
  };
  const applySuiteScript = async (bundle: SuiteScriptBundle, ids: string[]) => {
    if (!canEdit || !suiteBaseline.current || !suiteValidate.current) throw new Error('Open an editable task before applying SuiteScript.');
    suiteBaseline.current = await saveFileSuiteScript(d.id, ids, bundle, suiteBaseline.current, suiteValidate.current);
    setEditorNonce(value => value + 1);
  };
  const suiteRows = rows.map(row => ({ id: row.id, title: row.title }));
  const taskBlock = cur ? suiteStructure === 'task' ? <SuiteScriptStructureEditor key={cur.id} inline kind="task" title={cur.title} rows={suiteRows.filter(row => row.id === cur.id)} fileId={d.id} loadSource={loadSuiteScript} applyBundle={applySuiteScript} onClose={() => setSuiteStructure(null)} /> : (
          <div className="lf-task task-frame" key={cur.id} data-lesson-style={style}>
            <div className="frame-inner" data-spelling-editor="true">
              <div className="frame-head">
                <div className="lf-head">
                  <input className="lf-title task-title input" defaultValue={cur.title} placeholder="Task title" disabled={!canEdit} onChange={(e) => patch(cur.id, { title: e.target.value })} aria-label="Task title" />
                  {cur.kind === 'task' && (cur.identity || canEdit) && (
                    <div className="aid-row">
                      {cur.identity ? <IdentityMark identity={cur.identity} onClick={canEdit ? () => setIdOpen(true) : undefined} /> : <button type="button" className="aid-add" onClick={() => setIdOpen(true)}><span className="aid-add-ic" aria-hidden="true"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg></span> Add an activity type</button>}
                    </div>
                  )}
                  {canEdit && (
                    <span className="lf-acts">
                      <button type="button" className="icon-btn" aria-label="Move up" onClick={() => void move(cur.id, -1)}>↑</button>
                      <button type="button" className="icon-btn" aria-label="Move down" onClick={() => void move(cur.id, 1)}>↓</button>
                      <button type="button" className="btn link small" onClick={() => void removeRow(cur)}>Delete</button>
                    </span>
                  )}
                </div>
                {cur.kind === 'task' && (canEdit ? <InstructionPair screen={<InstrEditor classId={'user:' + d.owner} doc={cur.instrDoc ?? null} text={cur.instructions} suiteScriptEnabled onChange={(docJ, text) => patch(cur.id, { instrDoc: docJ, instructions: text })} />} paperDoc={cur.print?.instrDoc} paperText={cur.print?.instr} onPaper={(instrDoc, instr) => patch(cur.id, { print: { ...(cur.print ?? {}), instrDoc, instr } }, 0)} paperEditor={{ classId: 'user:' + d.owner, suiteScriptEnabled: true }} forPaper={{ instruction: cur.instructions ?? '', content: cur.content }} /> : <InstrView classId={'user:' + d.owner} doc={cur.instrDoc ?? null} text={cur.instructions} />)}
                {cur.kind === 'section' && <span className="hint">A section groups the tasks under it, as in a class lesson.</span>}
              </div>
              {cur.kind === 'task' && <div className="frame-body lf-body">
                {canEdit ? <LessonTaskSurface key={cur.id} content={cur.content ?? EMPTY} classId={'user:' + d.owner} layout={cur.layout} colScroll={cur.colScroll} onExit={flushPending} after={rows.length === 1 && <LessonStart lesson={'file/' + d.id} blank={isBlankTask({ ...cur, ...pendingChanges.current[cur.id] })} onAi={aiOn ? () => window.dispatchEvent(new Event(FILE_AI_NEXT)) : undefined} onSuiteScript={() => void openSuiteScript('task')} />}><TaskEditor key={editorNonce} compact content={cur.content ?? EMPTY} onChange={(c) => patch(cur.id, { content: c }, 900)} classId={'user:' + d.owner} taskContext={cur.instructions} taskTitle={cur.title} suiteScriptEnabled onSchemaReady={validate => { suiteValidate.current = validate; }} onSuiteScriptTask={() => void openSuiteScript('task')} /></LessonTaskSurface> : <TaskRenderer content={splitKey(cur.content ?? EMPTY, true).content} responses={{}} disabled layout={cur.layout ?? 'single'} colScroll={cur.colScroll ?? 'separate'} classId={'user:' + d.owner} />}
              </div>}
            </div>
          </div>
  ) : null;
  let n = 0;
  const showSettings = canEdit && cur?.kind === 'task' && !learnerPreview && suiteStructure !== 'task';
  const hasColumns = !!cur?.content && JSON.stringify(cur.content).includes('"columnBreak"');
  const refsValue = { targets: refTargets(rows.map(r => ({ ...r, anchor: r.anchor || r.id }))), versions: [], here: cur ? cur.anchor || cur.id : undefined, strict: canEdit };
  return (
    <>
    {headerSlot && createPortal(<div className="lf-header-controls">
      {canEdit && <FileLessonAi fileId={d.id} selectedTaskId={cur?.kind === 'task' ? cur.id : undefined} beforeOpen={flushPending} onApplied={id => { if (id && id !== 'lesson') { setSel(id); void dropStart(id); } }} />}
      {canEdit && <LessonSuiteScriptMenu onTask={() => void openSuiteScript('task')} onLesson={() => void openSuiteScript('activity')} disabledTask={!cur} disabledLesson={!rows.length} />}
      {/* Everything about the lesson as a whole: what it becomes in a class, adding it to one, teaching it live and its history. */}
      <button type="button" className="btn small-btn lf-lesson-menu" aria-haspopup="menu" onClick={event => openMenuAt(event.currentTarget, [
        ...(standaloneLive ? [{ label: liveBusy ? 'Starting…' : 'Invite learners', icon: 'groups', hint: liveHasCommunicativeActivity && !liveInvite ? 'Teach communicative activities live from a Class lesson' : 'live, with a code or QR code', disabled: liveBusy || !rows.some(row => row.kind === 'task') || (liveHasCommunicativeActivity && !liveInvite), onClick: () => void startLive() }, { label: 'Teaching history', icon: 'history', onClick: () => navigate(`/lesson-file/${encodeURIComponent(d.id)}/history`) }, 'sep' as const] : []),
        { label: 'Add to a class…', icon: 'classes', disabled: !rows.length, onClick: () => setAdding(true) },
        { label: 'Visual style…', icon: 'design', hint: { adult: 'Adult', exam: 'Exam Prep', young: 'Young learner' }[style], disabled: !canEdit, onClick: () => setStyling(true) },
        'sep' as const,
        ...LESSON_TYPES.map(t => ({ label: `${(d.ltype ?? 'lesson') === t.v ? '✓ ' : ''}In a class, it becomes ${t.label.toLowerCase()}`, icon: 'task', disabled: !canEdit, onClick: () => void updateDoc(doc(db, 'sharedDocs', d.id), { ltype: t.v }) })),
      ])}>Lesson <span aria-hidden="true">▾</span></button>
      {standaloneLive && liveHasCommunicativeActivity && !liveInvite && <span className="lf-live-limit" role="note">Live games: teach from a Class lesson</span>}
    </div>, headerSlot)}
    {viewSlot && createPortal(
      <span className="lf-header-view" role="radiogroup" aria-label="Lesson view">
        <button type="button" role="radio" aria-checked={!learnerPreview && !sheet} className={!learnerPreview && !sheet ? 'on' : ''} onClick={() => chooseView('digital')}>Digital</button>
        <button type="button" role="radio" aria-checked={!learnerPreview && sheet} className={!learnerPreview && sheet ? 'on' : ''} onClick={() => chooseView('paper')}>Paper</button>
        <button type="button" role="radio" aria-checked={learnerPreview} className={learnerPreview ? 'on' : ''} onClick={() => chooseView('learner')}>Learner <span className="lf-preview-word">preview</span></button>
      </span>, viewSlot)}
    {suiteError && <p role="alert" className="rll-error">{suiteError}</p>}
    {suiteStructure === 'activity' && <SuiteScriptStructureEditor kind="activity" title={d.title} rows={suiteRows} fileId={d.id} loadSource={loadSuiteScript} applyBundle={applySuiteScript} onClose={() => setSuiteStructure(null)} />}
    <RefsContext.Provider value={refsValue}>
    <LessonEditorShell context="lesson" fileId={d.id} panels={panels} resizeRight={showSettings} className={'lf' + panels.cls + (!showSettings ? ' no-right' : '')} lessonStyle={style} outline={<aside className="lf-side task-list">
        <div className="lf-side-title" title={d.title}>{d.title}{panels.compact && <button type="button" className="btn link small" onClick={panels.toggleLeft} aria-label="Close task list">Close</button>}</div>
        <nav className="lf-list" aria-label="Tasks">
          {/* As in a class lesson: hover between tasks to add one there, drag a task to move it. */}
          {rows.map((r, i) => (
            <Fragment key={r.id}>
              {canEdit && <TaskInsert label={'Insert before ' + (r.title || 'this task')} ai={false} open={insertAt === r.id} onOpenChange={o => setInsertAt(o ? r.id : null)} onChoose={(k, placement) => { setInsertAt(null); if (k === 'section') void add('section', placement === 'end' ? null : r); else if (k === 'blank') void add('task', placement === 'end' ? null : r); }} />}
              <div className={'task-row k-' + r.kind + (r.id === sel ? ' on' : '') + (dragId === r.id ? ' dragging' : '') + (dropAt === i ? ' drop-before' : '') + (dropAt === rows.length && i === rows.length - 1 ? ' drop-after' : '')}
                draggable={canEdit}
                onDragStart={e => { setDragId(r.id); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', r.id); }}
                onDragOver={e => { if (!dragId) return; e.preventDefault(); const b = e.currentTarget.getBoundingClientRect(); setDropAt(e.clientY < b.top + b.height / 2 ? i : i + 1); }}
                onDrop={e => { e.preventDefault(); if (dragId && dropAt !== null) void reorder(dragId, dropAt); setDragId(null); setDropAt(null); }}
                onDragEnd={() => { setDragId(null); setDropAt(null); }}>
                {canEdit && <span className="drag-handle" aria-hidden="true" title="Drag to move">⋮⋮</span>}
                <button type="button" className="task-pick" onClick={() => setSel(r.id)} onKeyDown={e => { if (canEdit && e.key === 'Delete') { e.preventDefault(); void removeRow(r); } }} aria-keyshortcuts={canEdit ? 'Delete' : undefined}>
                  {r.kind === 'task' && <span className="n">{++n}</span>}
                  <span className={r.kind === 'section' ? 'section-row' : ''}>{r.title || (r.kind === 'section' ? 'Section' : 'Untitled task')}</span>
                </button>
                {canEdit && (
                  <span className="row-actions">
                    <button type="button" className="row-act" title={r.kind === 'section' ? 'Delete section' : 'Delete task'} aria-label={r.kind === 'section' ? 'Delete section' : 'Delete task'} onClick={() => void removeRow(r)}>
                      {TRASH}
                    </button>
                  </span>
                )}
              </div>
            </Fragment>
          ))}
          {canEdit && <TaskInsert label="Add at the end" text="Add a task" ai={false} open={insertAt === 'end'} onOpenChange={o => setInsertAt(o ? 'end' : null)} onChoose={k => { setInsertAt(null); if (k === 'section') void add('section', null); else if (k === 'blank') void add('task', null); }} />}
          {!rows.length && <span className="hint">No tasks yet. Use + to add the first one.</span>}
        </nav>
      </aside>} settings={<>{showSettings && <aside className="task-side folds lf-settings" aria-label="Task settings"><LessonSettingsTabs>
        {panels.compact && <button type="button" className="btn small-btn lf-settings-close" onClick={panels.toggleRight}>Close task settings</button>}
        <LessonSettingsFold id="who" title="Who sees this" open={fold} setOpen={setFold}>
          <span className="seg lf-everyone" role="radiogroup" aria-label="Who sees this"><span role="radio" aria-checked="true">Everyone who joins</span></span>
          <span className="hint">In a class, you can also assign tasks to groups or individual learners.</span>
        </LessonSettingsFold>
        <LessonSettingsFold id="layout" title="Layout" open={fold} setOpen={setFold}>
          <div className="field lf-settings-field"><span>Columns</span>
            {!hasColumns ? <><button type="button" className="btn small-btn" onClick={() => { if (!cur) return; const content = cur.content ?? EMPTY; const halfway = Math.max(1, Math.floor((content.content?.length ?? 1) / 2)); patch(cur.id, { content: { ...content, content: [...(content.content ?? []).slice(0, halfway), { type: 'columnBreak' }, ...(content.content ?? []).slice(halfway)] }, layout: 'two' }, 0); void savePending(cur.id).then(() => setEditorNonce(value => value + 1)).catch(() => void tell('The column could not be added. Try again.')); }}>Split into two columns</button><span className="hint">Or type / and choose “Next column” where the second column should start.</span></> : <>
              <span className="seg" role="radiogroup" aria-label="Column widths">{([['two', 'Equal'], ['two-wide', 'Wide left'], ['media', 'Media + questions']] as const).map(([value, label]) => <button type="button" key={value} role="radio" aria-checked={(cur?.layout ?? 'two') === value} className={(cur?.layout ?? 'two') === value ? 'on' : ''} onClick={() => cur && patch(cur.id, { layout: value }, 0)}>{label}</button>)}</span>
              <span className="seg" role="radiogroup" aria-label="Scrolling">{([['separate', 'Scroll separately'], ['together', 'Scroll together']] as const).map(([value, label]) => <button type="button" key={value} role="radio" aria-checked={(cur?.colScroll ?? 'separate') === value} className={(cur?.colScroll ?? 'separate') === value ? 'on' : ''} onClick={() => cur && patch(cur.id, { colScroll: value }, 0)}>{label}</button>)}</span>
              <span className="hint">Remove the “Next column” line in the text to return to one column.</span>
            </>}
          </div>
        </LessonSettingsFold>
        <LessonSettingsFold id="paper" title="On paper" open={fold} setOpen={setFold}>
          {cur && <PaperBar key={cur.id} look={cur.print ?? {}} onChange={print => patch(cur.id, { print }, 0)} gaps={JSON.stringify(cur.content).includes('"type":"gap"') || JSON.stringify(cur.content).includes('"type":"dropgap"')} writing={JSON.stringify(cur.content).includes('"type":"writing"')} online={[]} />}
        </LessonSettingsFold>
        <LessonSettingsFold id="more" title="History and tips" open={fold} setOpen={setFold}>
          <p className="hint">Type <strong>/</strong> in the task to add questions, media or a second column. Use Paper to see exactly how the A4 worksheet fits.</p>
        </LessonSettingsFold>
      </LessonSettingsTabs></aside>}</>} overlays={<>{styling && <StyleDialog value={style} onClose={() => setStyling(false)} onSave={(v) => void updateDoc(doc(db, 'sharedDocs', d.id), { lessonStyle: v }).then(() => setStyling(false))} />}
{adding && <AddToClass rows={rows} title={d.title} type={d.ltype} onClose={() => setAdding(false)} />}
{idOpen && cur && <IdentityDialog value={cur.identity} used={lessonIdentities(rows)} onSave={(v, scope) => { const was = cur.identity; for (const r of rows) if (r.id === cur.id || (scope === 'all' && was && v && r.identity?.id === was.id)) patch(r.id, { identity: v }, 0); setIdOpen(false); }} onClose={() => setIdOpen(false)} />}
{liveInviteOpen && liveInvite && <StandaloneLessonInvite code={liveInvite.code} runId={liveInvite.runId} onClose={() => setLiveInviteOpen(false)} onViewRoom={() => navigate(`/resource-hub/lesson/live/${encodeURIComponent(liveInvite.runId)}`)} />}</>}>
<main className="lf-main">
        {!sheet && !learnerPreview && (panels.compact ? <div className="lf-compact-actions"><button type="button" className="btn small-btn" onClick={panels.toggleLeft}>Tasks</button>{showSettings && <button type="button" className="btn small-btn" onClick={panels.toggleRight}>Task settings</button>}</div> : <div className="panel-toggles lf-panel-toggles"><PanelToggle side="left" open={panels.left} onClick={panels.toggleLeft} label="the task list" />{showSettings && <PanelToggle side="right" open={panels.right} onClick={panels.toggleRight} label="the task settings" />}</div>)}
        {liveError && <p role="alert" className="rll-error">{liveError}</p>}
        {learnerPreview ? <div className="lf-learner-preview"><header><span>LEARNER PREVIEW</span><h2>{d.title}</h2></header>{cur?.kind === 'task' ? <section key={cur.id}>{cur.identity && <div className="aid-row"><IdentityMark identity={cur.identity} /></div>}<h3>{cur.title}</h3><InstrView classId={'user:' + d.owner} doc={cur.instrDoc ?? null} text={cur.instructions} /><LocalLearnerPreviewMode.Provider value={0}><LocalActivityMode.Provider value={true}><TaskRenderer content={splitKey(cur.content ?? EMPTY, true).content} responses={previewResponses} onChange={(id, value) => setPreviewResponses(current => ({ ...current, [id]: value }))} hideAnswers layout={cur.layout ?? 'single'} colScroll={cur.colScroll ?? 'separate'} classId={'user:' + d.owner} /></LocalActivityMode.Provider></LocalLearnerPreviewMode.Provider></section> : cur ? <section><h3>{cur.title}</h3></section> : <p>Add a task to preview the lesson.</p>}</div> : <>
        {sheet && rows.length && sheetData ? (
          <div className="sh-split lf-split" style={paperSplit.style}>
            <section className="sh-left" aria-label="The worksheet">
              <div className="sh-left-bar">
                <span className="sh-switch" role="radiogroup" aria-label="Size of the page">
                  <button type="button" role="radio" aria-checked={zoom === 'width'} className={zoom === 'width' ? 'on' : ''} onClick={() => setZoom('width')}>
                    Fit width
                  </button>
                  <button type="button" role="radio" aria-checked={zoom === 'page'} className={zoom === 'page' ? 'on' : ''} onClick={() => setZoom('page')}>
                    Whole page
                  </button>
                </span>
                <span className="hint">Click a task to edit it</span>
              </div>
              <SheetView
                parts={sheetData.parts}
                zoom={zoom}
                focus={sel}
                blocks={rows.map((r) => {
                  const p = sheetData.byId[r.id];
                  return { id: r.id, on: r.id === sel && r.kind === 'task', html: p?.html ?? '', heading: r.kind === 'section', onClick: r.kind === 'section' ? undefined : () => setSel(r.id), label: `Edit ${r.title}`, ...(canEdit ? { onDelete: () => void removeRow(r), deleteLabel: r.kind === 'section' ? `Delete the section “${r.title || 'Section'}”` : `Delete the task “${r.title || 'Untitled task'}”` } : {}) };
                })}
                after={
                  canEdit ? (
                    <button type="button" className="sh-add" onClick={() => void add('task')}>
                      + Add a task
                    </button>
                  ) : undefined
                }
              />
            </section>
            <LessonPaperDivider split={paperSplit} />
            <section className="sh-right lf-right" aria-label="Edit the task">
              {cur && cur.kind === 'task' && canEdit && (
                <PaperBar
                  key={cur.id}
                  look={cur.print ?? {}}
                  onChange={(print) => patch(cur.id, { print }, 0)}
                  gaps={JSON.stringify(cur.content).includes('"type":"gap"') || JSON.stringify(cur.content).includes('"type":"dropgap"')}
                  writing={JSON.stringify(cur.content).includes('"type":"writing"')}
                  online={sheetData.byId[cur.id]?.online ?? []}
                />
              )}
              {taskBlock}
            </section>
          </div>
        ) : cur ? (
          taskBlock
        ) : (
          canEdit ? <div className="dp-msg">Opening the task…</div> : <div className="ma-empty">
            <strong>No tasks yet</strong>
            <span className="hint">The tasks will appear here as they’re added.</span>
          </div>
        )}</>}
        {cur?.kind === 'task' && !learnerPreview && (canEdit || cur.teacherNotes) && (
          <div className="lf-notes">
            <PresenterNotes pane={notesPane} hasNotes={!!cur.teacherNotes?.trim()}>
              {canEdit ? <NotesEditor key={cur.id} className="pn-editor" doc={cur.teacherNotesDoc ?? null} text={cur.teacherNotes ?? ''} onChange={(docJ, text) => patch(cur.id, { teacherNotes: text, teacherNotesDoc: docJ }, 700)} placeholder="Click to add notes" />
                : <NotesView doc={cur.teacherNotesDoc ?? null} text={cur.teacherNotes ?? ''} />}
            </PresenterNotes>
          </div>
        )}
      </main>
</LessonEditorShell>
    </RefsContext.Provider>
    </>
  );
}

// The lesson's look: Adult, Exam Prep or Young learner, on screen and on paper. In a class, the class's
// own style is used instead.
function StyleDialog({ value, onClose, onSave }: { value: LessonStyle; onClose: () => void; onSave: (v: LessonStyle) => void }) {
  const [v, setV] = useState(value);
  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog" role="dialog" aria-label="Visual style">
        <h2>Visual style</h2>
        <LessonStylePicker value={v} onChange={setV} />
        <span className="hint">When you add this lesson to a class, it takes the class’s style.</span>
        <div className="dialog-actions">
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button type="button" className="btn primary" onClick={() => onSave(v)}>Save</button>
        </div>
      </div>
    </div>
  );
}
