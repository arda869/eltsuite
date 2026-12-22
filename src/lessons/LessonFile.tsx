import { canTryAsLearner, modeOfItem, type LessonMode } from '../lib/lessonMode';
import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import type { DocumentMenuItem } from '../components/DocumentMenuBar';
import type { JSONContent } from '@tiptap/react';
import { collection, doc, getDocs, onSnapshot, orderBy, query, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { newId, tasksCol, taskRef } from '../lib/tasks';
import { addTask } from '../lib/tasks';
import { addItem, type ClassDoc, type Item } from '../lib/classes';
import { allTeacherClasses } from '../lib/coteach';
import { lessonTaskBody } from '../lib/libtasks';
import { newSharedDoc, type SharedDoc } from '../lib/sharedDocs';
import type { Paper } from './SheetView';
import { LessonStylePicker } from '../components/LessonStylePicker';
import { lessonStyleOf, type LessonStyle } from '../lib/lessonStyle';
import { useAuth } from '../lib/auth';
import { tell } from '../lib/ask';
import { theme } from '../lib/themes';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { lessonLiveApi, type LessonTeacherState } from '../resourceHub/lessonLiveApi';
import { StandaloneLessonInvite } from '../resourceHub/StandaloneLessonInvite';
import { openMenuAt, type MenuItem } from '../components/ContextMenu';
import type { ActivityIdentity } from '../lib/identity';
import { IconBtn, UiIcon } from '../components/UiIcon';
import { Window } from '../components/Window';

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
export type LessonRow = { id: string; order: number; kind: 'task' | 'section'; title: string; instructions: string; instrDoc?: JSONContent | null; content: JSONContent; print?: Paper | null; layout?: 'single' | 'two' | 'two-wide' | 'media'; colScroll?: 'separate' | 'together'; interaction?: import('../lib/interaction').Interaction | null; teacherNotes?: string; teacherNotesDoc?: JSONContent | null; anchor?: string; identity?: ActivityIdentity | null };
const rowsCol = (id: string) => collection(db, 'sharedDocs', id, 'tasks');
const notesCol = (id: string) => collection(db, 'sharedDocs', id, 'taskNotes');
const EMPTY: JSONContent = { type: 'doc', content: [{ type: 'paragraph' }] };
export const hasCommunicativeActivity = (node?: JSONContent | null): boolean => !!node && (node.type === 'communicativeActivity' || !!node.content?.some(hasCommunicativeActivity));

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
    b.set(doc(rowsCol(id), newId()), JSON.parse(JSON.stringify({ order: i++, kind: d.kind === 'section' ? 'section' : 'task', anchor: d.anchor || t.id, ...(d.identity ? { identity: d.identity } : {}), ...(d.interaction ? { interaction: d.interaction } : {}), title: String(d.title ?? ''), instructions: String(d.instructions ?? ''), instrDoc: d.instrDoc ?? null, print: d.print ?? null, layout: d.layout ?? 'single', colScroll: d.colScroll ?? 'separate', content: body?.content ?? EMPTY })));
  }
  await b.commit();
  return id;
}

async function addToClass(rows: LessonRow[], c: ClassDoc, title: string, type: Item['type'] = 'lesson', mode?: LessonMode) {
  const itemId = await addItem(c.id, null, title, Date.now(), type);
  // The class lesson starts in the file's mode; the class can change it in the lesson's details.
  if (mode) await updateDoc(doc(db, 'classes', c.id, 'items', itemId), { mode });
  let i = 0;
  for (const r of rows) {
    const taskId = await addTask(c.id, itemId, i++, r.kind, { title: r.title, instructions: r.instructions, content: r.content ?? EMPTY });
    // The row's anchor goes with it, so references between its tasks still find them in the class.
    await updateDoc(taskRef(c.id, itemId, taskId), JSON.parse(JSON.stringify({ anchor: r.anchor || r.id, ...(r.identity ? { identity: r.identity } : {}), ...(r.interaction ? { interaction: r.interaction } : {}), ...(r.instrDoc ? { instrDoc: r.instrDoc } : {}), ...(r.print ? { print: r.print } : {}), layout: r.layout ?? 'single', colScroll: r.colScroll ?? 'separate' })));
    if (r.teacherNotes) await setDoc(doc(taskRef(c.id, itemId, taskId), 'private', 'notes'), { text: r.teacherNotes });
  }
  return itemId;
}

// From anywhere a lesson file is listed (the organisation library, say): its tasks, then the class.
export function CopyToClass({ docId, title, type, mode, onClose }: { docId: string; title: string; type?: Item['type']; mode?: LessonMode; onClose: () => void }) {
  const [rows, setRows] = useState<LessonRow[] | null>(null);
  useEffect(() => { void Promise.all([getDocs(query(rowsCol(docId), orderBy('order'))), getDocs(notesCol(docId)).catch(() => null)]).then(([tasks, notes]) => {
    const noteMap = Object.fromEntries(notes?.docs.map(entry => [entry.id, String(entry.get('text') ?? '')]) ?? []);
    setRows(tasks.docs.map(entry => ({ id: entry.id, ...(entry.data() as Omit<LessonRow, 'id'>), teacherNotes: noteMap[entry.id] ?? '' })));
  }).catch(() => setRows([])); }, [docId]);
  return rows ? <AddToClass rows={rows} title={title} type={type} mode={mode} onClose={onClose} /> : null;
}

function AddToClass({ rows, title, type, mode, onClose }: { rows: LessonRow[]; title: string; type?: Item['type']; mode?: LessonMode; onClose: () => void }) {
  const { user } = useAuth();
  const [classes, setClasses] = useState<ClassDoc[] | null>(null);
  const [busy, setBusy] = useState('');
  const [selected, setSelected] = useState<string[]>(() => rows.map(row => row.id));
  const chosen = rows.filter(row => selected.includes(row.id));
  const taskCount = chosen.filter(row => row.kind === 'task').length;
  useEffect(() => void (user && allTeacherClasses(user.uid).then((l) => setClasses(l.filter((c) => c.status === 'active')))), [user]);
  const [target, setTarget] = useState('');
  const picked = classes?.find(c => c.id === target);
  useEffect(() => { if (classes?.length && !target) setTarget(classes[0].id); }, [classes, target]);
  const go = async () => {
    if (!taskCount || !picked) return;
    setBusy(picked.id);
    try {
      const itemId = await addToClass(chosen, picked, title, type, mode);
      window.open(`/class/${picked.id}/lesson/${itemId}`, '_blank');
      onClose();
    } catch (e) {
      console.error(e);
      void tell('We couldn’t add the lesson just now. Check your connection and try again. The lesson here hasn’t changed.');
      setBusy('');
    }
  };
  // Two columns that each scroll on their own, so a long lesson or many classes never push the
  // buttons off the screen.
  return (
    <Window size="lg" className="lf-add" bodyClassName="lf-add__body" kicker="Lesson" title={`Add “${title}” to a class`} sub="The tasks you choose become a new lesson in the class, with their answers. The original stays here." onClose={onClose} closeDisabled={!!busy}
      note={!taskCount ? <span className="lf-copy-error" role="alert">Choose at least one task to copy.</span> : `${taskCount} ${taskCount === 1 ? 'task' : 'tasks'}${picked ? ` · a new lesson in ${picked.name}` : ''}`}
      actions={<><button type="button" className="btn" onClick={onClose} disabled={!!busy}>Cancel</button><button type="button" className="btn primary" disabled={!!busy || !taskCount || !picked} onClick={() => void go()}>{busy ? 'Adding…' : picked ? `Add to ${picked.name}` : 'Add to the class'}</button></>}>
      <section className="lf-add__col" aria-labelledby="lf-add-tasks">
        <div className="lf-add__head"><h3 id="lf-add-tasks">Tasks to copy</h3><span className="lf-copy-all"><button type="button" className="btn link small" onClick={() => setSelected(rows.map(row => row.id))}>Select all</button><button type="button" className="btn link small" onClick={() => setSelected([])}>Clear</button></span></div>
        <div className="lf-copy-tasks">{rows.map((row, index) => <label key={row.id}><input type="checkbox" checked={selected.includes(row.id)} onChange={event => setSelected(current => event.target.checked ? [...current, row.id] : current.filter(id => id !== row.id))} /><span>{row.kind === 'section' ? 'Section' : `Task ${rows.slice(0, index + 1).filter(item => item.kind === 'task').length}`}</span><strong>{row.title || (row.kind === 'section' ? 'Untitled section' : 'Untitled task')}</strong></label>)}</div>
      </section>
      <section className="lf-add__col" aria-labelledby="lf-add-class">
        <div className="lf-add__head"><h3 id="lf-add-class">Class</h3></div>
        <div className="lf-classes" role="radiogroup" aria-labelledby="lf-add-class">
          {classes === null ? (
            <span className="hint">Opening your classes…</span>
          ) : classes.length ? (
            classes.map((c) => (
              <button key={c.id} type="button" role="radio" aria-checked={c.id === target} className={'lf-class' + (c.id === target ? ' on' : '')} style={{ ['--cc' as string]: theme(c.themeColor).accent }} disabled={!!busy} onClick={() => setTarget(c.id)}>
                <i />
                <b>{c.name}</b>
                <span className="hint">{c.level}</span>
              </button>
            ))
          ) : (
            <span className="hint">No classes yet. Make a class in Classes, then add the lesson to it.</span>
          )}
        </div>
      </section>
    </Window>
  );
}

// A lesson file opens in the same lesson editor as a class lesson (pages/LessonEditor). The file page
// keeps its own top bar; the editor puts its controls into it.
const LessonEditor = lazy(() => import('../pages/LessonEditor').then(m => ({ default: m.LessonEditor })));
export function LessonFile({ d, canEdit, headerSlot, viewSlot, menuSlot, besideSlot }: { d: SharedDoc; canEdit: boolean; headerSlot?: HTMLElement | null; viewSlot?: HTMLElement | null; menuSlot?: HTMLElement | null; besideSlot?: HTMLElement | null }) {
  return <Suspense fallback={<div className="dp-msg">Opening the lesson…</div>}><LessonEditor file={d} canEdit={canEdit} headerSlot={headerSlot} viewSlot={viewSlot} menuSlot={menuSlot} besideSlot={besideSlot} /></Suspense>;
}

// The lesson file's ••• menu: teaching it live with a code or QR code, its teaching history, the
// worksheet, its look. Adding it to a class is its own button. Only a lesson file has these; a class lesson is taught from its class.
// `onItems`: the lesson's menus show these rows (Teach and Format), so there's no ••• button; the
// windows still open from here.
export type FileMenuRows = { teach: DocumentMenuItem[]; format: DocumentMenuItem[] };
export function FileLessonMenu({ d, canEdit, hasTasks, hasCommunicative, beforeLive, onWorksheet, onItems }: { d: SharedDoc; canEdit: boolean; hasTasks: boolean; hasCommunicative: boolean; beforeLive: () => Promise<boolean>; onWorksheet?: () => void; onItems?: (rows: FileMenuRows) => void }) {
  const navigate = useNavigate();
  const [liveBusy, setLiveBusy] = useState(false);
  const [liveError, setLiveError] = useState('');
  const [liveInvite, setLiveInvite] = useState<{ runId: string; code: string } | null>(null);
  const [liveInviteOpen, setLiveInviteOpen] = useState(false);
  const [styling, setStyling] = useState(false);
  useEffect(() => { setLiveInvite(null); setLiveInviteOpen(false); }, [d.id]);
  const fileOrigin = d as SharedDoc & { originClassId?: string; sourceClassId?: string; classId?: string };
  const standaloneLive = canEdit && d.standaloneLesson === true && !fileOrigin.originClassId && !fileOrigin.sourceClassId && !fileOrigin.classId;
  const style = lessonStyleOf(d);
  const startLive = async () => {
    if (liveBusy) return;
    setLiveBusy(true); setLiveError('');
    try {
      if (!(await beforeLive())) { setLiveError('We couldn’t save the lesson just now. Check your connection and try again.'); return; }
      if (liveInvite) {
        const current = await lessonLiveApi<LessonTeacherState>('teacherState', { runId: liveInvite.runId });
        if (!current.run.expired && current.run.status === 'running') { navigate(`/resource-hub/lesson/live/${encodeURIComponent(liveInvite.runId)}`); return; }
        if (!current.run.expired && current.run.status === 'lobby' && current.code) { setLiveInvite({ runId: liveInvite.runId, code: current.code }); setLiveInviteOpen(true); return; }
      }
      const result = await lessonLiveApi<{ runId: string; code: string }>('start', { fileId: d.id });
      setLiveInvite(result);
      setLiveInviteOpen(true);
    }
    catch (cause) { setLiveError((cause as Error).message); }
    finally { setLiveBusy(false); }
  };
  // Teach live from the Resource Hub opens your copy here with ?teach=1: it goes live straight away.
  const [params, setParams] = useSearchParams();
  const teachNow = params.get('teach') === '1';
  useEffect(() => {
    if (!teachNow || !standaloneLive || !hasTasks) return;
    setParams(current => { const next = new URLSearchParams(current); next.delete('teach'); return next; }, { replace: true });
    void startLive();
  }, [teachNow, standaloneLive, hasTasks]); // eslint-disable-line react-hooks/exhaustive-deps
  const rows: MenuItem[] = [
      // Online or face-to-face is switched under the lesson's title, in the editor (one control).
      ...(standaloneLive && canTryAsLearner(modeOfItem(d)) ? [{ label: liveBusy ? 'Starting…' : 'Invite learners', icon: 'groups', hint: hasCommunicative && !liveInvite ? 'Learners do the other tasks; play games from a Class lesson' : 'live, with a code or QR code', disabled: liveBusy || !hasTasks, onClick: () => void startLive() }, { label: 'Teaching history', icon: 'history', onClick: () => navigate(`/lesson-file/${encodeURIComponent(d.id)}/history`) }, 'sep' as const] : []),
      ...(onWorksheet ? [{ label: 'Worksheet…', icon: 'print', hint: 'Print, PDF or Word, with an answer key', disabled: !hasTasks, onClick: onWorksheet }] : []),
      { label: 'Visual style…', icon: 'design', hint: { adult: 'Adult', exam: 'Exam Prep', young: 'Young learner' }[style], disabled: !canEdit, onClick: () => setStyling(true) },
  ];
  // The same rows in the lesson's menus: going live and its history in Teach, the look in Format.
  const report = useRef(onItems); report.current = onItems;
  const latest = useRef(rows); latest.current = rows;
  useEffect(() => {
    const rowsNow = rows.filter((r): r is Exclude<MenuItem, 'sep'> => r !== 'sep');
    const item = (r: Exclude<MenuItem, 'sep'>): DocumentMenuItem => ({ label: r.label, icon: r.icon, disabled: r.disabled, keys: r.hint ? [r.hint] : undefined, run: () => { const now = latest.current.find((x): x is Exclude<MenuItem, 'sep'> => x !== 'sep' && x.icon === r.icon); now?.onClick(); } });
    report.current?.({ teach: rowsNow.filter(r => r.icon === 'groups' || r.icon === 'history').map(item), format: rowsNow.filter(r => r.icon === 'design').map(item) });
  }, [liveBusy, hasTasks, hasCommunicative, !!liveInvite, standaloneLive, style, canEdit]); // eslint-disable-line react-hooks/exhaustive-deps
  return <>
    {!onItems && <IconBtn icon="more" label="More" className="lf-lesson-menu" aria-haspopup="menu" onClick={event => openMenuAt(event.currentTarget, rows)} />}
    {standaloneLive && hasCommunicative && !liveInvite && <span className="lf-live-limit" role="note">Live games: teach from a Class lesson</span>}
    {liveError && <span role="alert" className="rll-error">{liveError}</span>}
    {styling && <StyleDialog value={style} onClose={() => setStyling(false)} onSave={(v) => void updateDoc(doc(db, 'sharedDocs', d.id), { lessonStyle: v }).then(() => setStyling(false))} />}
    {liveInviteOpen && liveInvite && <StandaloneLessonInvite code={liveInvite.code} runId={liveInvite.runId} onClose={() => setLiveInviteOpen(false)} onViewRoom={() => navigate(`/resource-hub/lesson/live/${encodeURIComponent(liveInvite.runId)}`)} />}
  </>;
}

// Add to a class: a button of its own in the lesson file's bar, beside Share.
export function AddToClassButton({ d, hasTasks }: { d: SharedDoc; hasTasks: boolean }) {
  const [adding, setAdding] = useState(false);
  return <>
    <button type="button" className="btn small-btn lf-add-class" disabled={!hasTasks} data-tip={hasTasks ? 'Copy this lesson into one of your classes' : 'Add a task first'} onClick={() => setAdding(true)}><UiIcon name="classes" size={15} /> Add to a class</button>
    {adding && <CopyToClass docId={d.id} title={d.title} type={d.ltype} mode={d.mode} onClose={() => setAdding(false)} />}
  </>;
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
