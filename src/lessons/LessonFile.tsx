import { copyBeside } from '../lib/copyFile';
import { fileLinkRows } from '../lib/shareLink';
import { ClassRows } from '../components/ClassPick';
import { copying, setJob } from '../lib/fileJobs';
import { showDone } from '../components/UndoToast';
import type { ActionTile } from '../ai/ActionsPanel';
import { canTeachLive, modeOfItem, storedModeOf, type LessonMode } from '../lib/lessonMode';
import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import type { DocumentMenuItem } from '../components/DocumentMenuBar';
import type { JSONContent } from '@tiptap/react';
import { collection, doc, getDocs, onSnapshot, orderBy, query, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { addToClass, type LessonRow } from '../lib/lessonFiles';
import { type ClassDoc, type Item } from '../lib/classes';
import { allTeacherClasses } from '../lib/coteach';
import { type SharedDoc } from '../lib/sharedDocs';
import { LessonStylePicker } from '../components/LessonStylePicker';
import { lessonStyleOf, type LessonStyle } from '../lib/lessonStyle';
import { useAuth } from '../lib/auth';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { startLessonSession } from '../lib/lessonSession';
import { openMenuAt, type MenuItem } from '../components/ContextMenu';
import { IconBtn, UiIcon } from '../components/UiIcon';
import { Window, showToast } from '../components/Window';
import { Opening } from '../components/Opening';

// A whole lesson kept in Files: sections and tasks, written here, then added to any class as a
// new lesson. Answers stay with the tasks.

// A small QR mark.
export const QrGlyph = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: 4 }}><rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1" /><rect x="14" y="3.5" width="6.5" height="6.5" rx="1" /><rect x="3.5" y="14" width="6.5" height="6.5" rx="1" /><path d="M14 14h2.5v2.5H14zM18 18h2.5v2.5H18zM14 20.5h2M20.5 14v2" /></svg>;

export type { LessonRow } from '../lib/lessonFiles';
const rowsCol = (id: string) => collection(db, 'sharedDocs', id, 'tasks');
const notesCol = (id: string) => collection(db, 'sharedDocs', id, 'taskNotes');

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

// From anywhere a lesson file is listed (the organisation library, say): its tasks, then the class.
export function CopyToClass({ docId, title, type, mode, onClose }: { docId: string; title: string; type?: Item['type']; mode?: LessonMode; onClose: () => void }) {
  const [rows, setRows] = useState<LessonRow[] | null>(null);
  useEffect(() => { void Promise.all([getDocs(query(rowsCol(docId), orderBy('order'))), getDocs(notesCol(docId)).catch(() => null)]).then(([tasks, notes]) => {
    const noteMap = Object.fromEntries(notes?.docs.map(entry => [entry.id, { teacherNotes: String(entry.get('text') ?? ''), teacherNotesDoc: (entry.get('doc') as JSONContent | undefined) ?? null }]) ?? []);
    setRows(tasks.docs.map(entry => ({ id: entry.id, ...(entry.data() as Omit<LessonRow, 'id'>), ...(noteMap[entry.id] ?? { teacherNotes: '' }) })));
  }).catch(() => setRows([])); }, [docId]);
  return rows ? <AddToClass fileId={docId} rows={rows} title={title} type={type} mode={mode} onClose={onClose} /> : null;
}

function AddToClass({ fileId, rows, title, type, mode, onClose }: { fileId: string; rows: LessonRow[]; title: string; type?: Item['type']; mode?: LessonMode; onClose: () => void }) {
  const { user } = useAuth();
  const [classes, setClasses] = useState<ClassDoc[] | null>(null);
  const [selected, setSelected] = useState<string[]>(() => rows.map(row => row.id));
  const chosen = rows.filter(row => selected.includes(row.id));
  const taskCount = chosen.filter(row => row.kind === 'task').length;
  useEffect(() => void (user && allTeacherClasses(user.uid).then((l) => setClasses(l.filter((c) => c.status === 'active')))), [user]);
  const [target, setTarget] = useState('');
  const picked = classes?.find(c => c.id === target);
  useEffect(() => { if (classes?.length && !target) setTarget(classes[0].id); }, [classes, target]);
  // The window closes at once; the lesson is in the class when all of it is.
  const go = () => {
    if (!taskCount || !picked) return;
    void copying(title, (at) => addToClass(fileId, chosen, picked, title, type, mode, at), (itemId, job) => {
      const open = () => void window.open(`/class/${picked.id}/lesson/${itemId}`, '_blank');
      setJob(job, { says: `In ${picked.name}`, open });
      showDone(`Added to ${picked.name}.`, 'Open it', open);
    }, 'We couldn’t add the lesson, so it isn’t in the class. The lesson here hasn’t changed. Check your connection and try again.');
    onClose();
  };
  // Two columns that each scroll on their own, so a long lesson or many classes never push the
  // buttons off the screen.
  return (
    <Window steady size="lg" className="lf-add" bodyClassName="lf-add__body" title={`Add “${title}” to a class`} sub="The tasks you choose and their answers become a new lesson in the class. The original stays here." onClose={onClose}
      note={!taskCount ? <span className="lf-copy-error" role="alert">Choose at least one task to copy.</span> : `${taskCount} ${taskCount === 1 ? 'task' : 'tasks'}${picked ? ` · a new lesson in ${picked.name}` : ''}`}
      actions={<><button type="button" className="btn" onClick={onClose}>Cancel</button><button type="button" className="btn primary" disabled={!taskCount || !picked} onClick={go}>{picked ? `Add to ${picked.name}` : 'Add to the class'}</button></>}>
      <section className="lf-add__col" aria-labelledby="lf-add-tasks">
        <div className="lf-add__head"><h3 id="lf-add-tasks">Tasks to copy</h3><span className="lf-copy-all"><button type="button" className="btn link small" onClick={() => setSelected(rows.map(row => row.id))}>Select all</button><button type="button" className="btn link small" onClick={() => setSelected([])}>Clear</button></span></div>
        <div className="lf-copy-tasks">{rows.map((row, index) => <label key={row.id}><input type="checkbox" checked={selected.includes(row.id)} onChange={event => setSelected(current => event.target.checked ? [...current, row.id] : current.filter(id => id !== row.id))} /><span>{row.kind === 'section' ? 'Section' : `Task ${rows.slice(0, index + 1).filter(item => item.kind === 'task').length}`}</span><strong>{row.title || (row.kind === 'section' ? 'Untitled section' : 'Untitled task')}</strong></label>)}</div>
      </section>
      <section className="lf-add__col" aria-labelledby="lf-add-class">
        <div className="lf-add__head"><h3 id="lf-add-class">Class</h3></div>
        <div className="lf-classes">
          {classes === null ? <span className="hint">Opening your classes…</span>
            : classes.length ? <ClassRows label="Class" classes={classes} picked={[target]} onPick={setTarget} />
            : <span className="hint">No classes yet. Make a class in Classes, then add the lesson to it.</span>}
        </div>
      </section>
    </Window>
  );
}

// A lesson file opens in the same lesson editor as a class lesson (pages/LessonEditor). The file page
// keeps its own top bar; the editor puts its controls into it.
const LessonEditor = lazy(() => import('../pages/LessonEditor').then(m => ({ default: m.LessonEditor })));
export function LessonFile({ d, canEdit, headerSlot, viewSlot, menuSlot, besideSlot }: { d: SharedDoc; canEdit: boolean; headerSlot?: HTMLElement | null; viewSlot?: HTMLElement | null; menuSlot?: HTMLElement | null; besideSlot?: HTMLElement | null }) {
  return <Suspense fallback={<Opening kind="lesson" sub={d.mode ?? d.ltype} />}><LessonEditor file={d} canEdit={canEdit} headerSlot={headerSlot} viewSlot={viewSlot} menuSlot={menuSlot} besideSlot={besideSlot} /></Suspense>;
}

// The lesson file's ••• menu: teaching it live with a code or QR code, its teaching history, the
// worksheet, its look. Adding it to a class is its own button. Only a lesson file has these; a class lesson is taught from its class.
// `onItems`: the lesson's menus show these rows (Teach and Format), so there's no ••• button; the
// windows still open from here.
export type FileMenuRows = { teach: DocumentMenuItem[]; format: DocumentMenuItem[] };
export function FileLessonMenu({ d, canEdit, hasTasks, beforeLive, onWorksheet, onItems, phone = false, ai = [], onPhonePicture, onAsLearner, undo }: { /** On a phone: the lesson as a learner has it. */ onAsLearner?: () => void; /** The last task moved or deleted, while it can be taken back. */ undo?: { label: string; back: () => Promise<void> } | null; /** On a phone: take a picture of a page and import a task from it. */ onPhonePicture?: () => void; /** On a phone the bar keeps the lesson's name: what stood in it is here, with what AI can do. */ phone?: boolean; ai?: ActionTile[]; d: SharedDoc; canEdit: boolean; hasTasks: boolean; beforeLive: () => Promise<boolean>; onWorksheet?: () => void; onItems?: (rows: FileMenuRows) => void }) {
  const navigate = useNavigate(), { user } = useAuth();
  const [liveBusy, setLiveBusy] = useState(false);
  const [liveError, setLiveError] = useState('');
  const [styling, setStyling] = useState(false);
  const [adding, setAdding] = useState(false);
  const fileOrigin = d as SharedDoc & { originClassId?: string; sourceClassId?: string; classId?: string };
  const standaloneLive = canEdit && d.standaloneLesson === true && !fileOrigin.originClassId && !fileOrigin.sourceClassId && !fileOrigin.classId;
  const style = lessonStyleOf(d);
  const startLive = async () => {
    if (liveBusy) return;
    setLiveBusy(true); setLiveError('');
    try {
      if (!(await beforeLive())) { setLiveError('We couldn’t save the lesson. Check your connection and try again.'); return; }
      const to = await startLessonSession(d.id);
      if (to) navigate(to);
    }
    catch (cause) { setLiveError((cause as Error).message); }
    finally { setLiveBusy(false); }
  };
  const copy = () => void beforeLive().then((ok) => { if (!ok) throw new Error('unsaved'); return copyBeside(d, { uid: user!.uid, name: user!.displayName || 'Teacher' }); }).then(() => showToast('The copy is in My Files.'), () => showToast('We couldn’t make the copy. Try again. Your lesson hasn’t changed.', true));
  // Teach live from the Resource Hub opens your copy here with ?teach=1: it goes live straight away.
  const [params, setParams] = useSearchParams();
  const teachNow = params.get('teach') === '1';
  useEffect(() => {
    if (!teachNow || !standaloneLive || !hasTasks) return;
    setParams(current => { const next = new URLSearchParams(current); next.delete('teach'); return next; }, { replace: true });
    void startLive();
  }, [teachNow, standaloneLive, hasTasks]); // eslint-disable-line react-hooks/exhaustive-deps
  // Teach live and its history. On a phone they come last, with where a lesson starts.
  const teach: MenuItem[] = standaloneLive && canTeachLive(modeOfItem(d)) ? [{ label: liveBusy ? 'Starting…' : 'Teach live', icon: 'present', hint: phone ? 'On a computer or tablet' : 'Learners join with a code', disabled: liveBusy || !hasTasks, onClick: () => void startLive() }, { label: 'Teaching history', icon: 'history', onClick: () => navigate(`/lesson-file/${encodeURIComponent(d.id)}/history`) }] : [];
  const rows: MenuItem[] = [
      ...(undo ? [{ label: 'Undo', icon: 'undo', hint: undo.label, onClick: () => void undo.back() }, 'sep' as const] : []),
      ...(onPhonePicture ? [{ label: 'Take a picture to import a task…', icon: 'camera', hint: 'A page from a book or a worksheet', onClick: onPhonePicture }, 'sep' as const] : []),
      // Online or face-to-face is switched under the lesson's title, in the editor (one control).
      ...(!phone && teach.length ? [...teach, 'sep' as const] : []),
      ...(onWorksheet ? [{ label: 'Worksheet…', icon: 'print', hint: 'Print, PDF or Word, with an answer key', disabled: !hasTasks, onClick: onWorksheet }] : []),
      { label: 'Lesson style…', icon: 'design', hint: { adult: 'Adult', exam: 'Exam Prep', young: 'Young learner' }[style], disabled: !canEdit, onClick: () => setStyling(true) },
      ...(ai.length ? ['sep' as const, ...ai.map((t) => ({ label: t.name, icon: t.id === 'resume' ? 'history' : 'ai', disabled: t.disabled, onClick: () => t.onClick() }))] : []),
      ...(phone ? ['sep' as const, ...(onAsLearner ? [{ label: 'As a learner', icon: 'eye', onClick: onAsLearner }] : []), { label: 'Add to a class…', icon: 'classes', disabled: !hasTasks, onClick: () => setAdding(true) }, ...(d.owner === user?.uid ? [{ label: 'Make a copy', icon: 'copyall', onClick: copy }] : []), ...fileLinkRows(d), { label: 'Messages', icon: 'message', onClick: () => void beforeLive().then((ok) => { if (ok) navigate('/people'); }) }, ...(teach.length ? ['sep' as const, ...teach] : [])] : []),
  ];
  // The same rows in the lesson's menus: going live and its history in Teach, the look in Format.
  const report = useRef(onItems); report.current = onItems;
  const latest = useRef(rows); latest.current = rows;
  useEffect(() => {
    const rowsNow = rows.filter((r): r is Exclude<MenuItem, 'sep'> => r !== 'sep');
    const item = (r: Exclude<MenuItem, 'sep'>): DocumentMenuItem => ({ label: r.label, icon: r.icon, disabled: r.disabled, keys: r.hint ? [r.hint] : undefined, run: () => { const now = latest.current.find((x): x is Exclude<MenuItem, 'sep'> => x !== 'sep' && x.icon === r.icon); now?.onClick(); } });
    report.current?.({ teach: rowsNow.filter(r => r.icon === 'present' || r.icon === 'history').map(item), format: rowsNow.filter(r => r.icon === 'design').map(item) });
  }, [liveBusy, hasTasks, standaloneLive, style, canEdit]); // eslint-disable-line react-hooks/exhaustive-deps
  return <>
    {!onItems && <IconBtn icon="more" label="More" className="lf-lesson-menu" aria-haspopup="menu" onClick={event => openMenuAt(event.currentTarget, rows)} />}
    {liveError && <span role="alert" className="rll-error">{liveError}</span>}
    {adding && <CopyToClass docId={d.id} title={d.title} type={d.ltype} mode={storedModeOf(d)} onClose={() => setAdding(false)} />}
    {styling && <StyleDialog value={style} onClose={() => setStyling(false)} onSave={(v) => void updateDoc(doc(db, 'sharedDocs', d.id), { lessonStyle: v }).then(() => setStyling(false))} />}
  </>;
}

// Add to a class: a button of its own in the lesson file's bar, beside Share.
export function AddToClassButton({ d, hasTasks }: { d: SharedDoc; hasTasks: boolean }) {
  const [adding, setAdding] = useState(false);
  return <>
    <button type="button" className="btn small-btn lf-add-class" disabled={!hasTasks} data-tip={hasTasks ? 'Copy this lesson into one of your classes' : 'Add a task first'} onClick={() => setAdding(true)}><UiIcon name="classes" size={15} /> Add to a class</button>
    {adding && <CopyToClass docId={d.id} title={d.title} type={d.ltype} mode={storedModeOf(d)} onClose={() => setAdding(false)} />}
  </>;
}

// The lesson's look: Adult, Exam Prep or Young learner, on screen and on paper. In a class, the class's
// own style is used instead.
function StyleDialog({ value, onClose, onSave }: { value: LessonStyle; onClose: () => void; onSave: (v: LessonStyle) => void }) {
  const [v, setV] = useState(value);
  return (
    <Window title="Lesson style" size="lg" onClose={onClose}
      actions={<>
        <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button type="button" className="btn primary" onClick={() => onSave(v)}>Use this style</button>
      </>}
    >
      <LessonStylePicker value={v} onChange={setV} alone note="In a class, the lesson uses the class’s style." />
    </Window>
  );
}
