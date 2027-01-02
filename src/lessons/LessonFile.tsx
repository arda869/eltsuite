import { saidOr } from '../lib/saidOr';
import { LessonEditor } from '../lib/pages';
import { ClassPic, ClassRows } from '../components/ClassPick';
import { Chevron } from '../components/Chevron';
import { isBlankTask } from '../editor/LessonStart';
import { fetchLessonPage } from '../lib/fetchAhead';
import { tell } from '../lib/ask';
import { GETS_COPY } from '../lib/giveWords';
import { inClassesText, lessonAddress, madeRows, useMadeFrom } from '../lib/madeFrom';
import { makeThing } from '../lib/useMaking';
import '../components/lesson-seen.css';
import type { ActionTile } from '../ai/ActionsPanel';
import { canTeachLive, modeOfItem, type LessonMode } from '../lib/lessonMode';
import { Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import type { DocumentMenuItem } from '../components/DocumentMenuBar';
import type { JSONContent } from '@tiptap/react';
import { collection, doc, getDocs, onSnapshot, orderBy, query, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { addToClass, type LessonRow } from '../lib/lessonFiles';
import { type ClassDoc, type Item } from '../lib/classes';
import { allTeacherClasses, canEdit as mayEdit } from '../lib/coteach';
import { type SharedDoc } from '../lib/sharedDocs';
import { LessonStylePicker } from '../components/LessonStylePicker';
import { lessonStyleOf, type LessonStyle } from '../lib/lessonStyle';
import { useAuth } from '../lib/auth';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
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

/** `notes`: with the teacher's notes, which a learner may not read. */
export function useRows(id?: string, withNotes = true) {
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
    const stopNotes = !withNotes ? () => {} : onSnapshot(notesCol(id), snapshot => {
      notes = Object.fromEntries(snapshot.docs.map(entry => [entry.id, String(entry.get('text') ?? '')]));
      noteDocs = Object.fromEntries(snapshot.docs.map(entry => [entry.id, (entry.get('doc') as JSONContent | undefined) ?? null]));
      publish();
    }, () => { notes = {}; publish(); });
    return () => { stopRows(); stopNotes(); };
  }, [id, withNotes]);
  return rows;
}

// From anywhere a lesson file is listed (the organisation library, say): its tasks, then the class.
export function CopyToClass({ docId, title, type, mode, onClose }: { docId: string; title: string; type?: Item['type']; mode?: LessonMode; onClose: () => void }) {
  const [rows, setRows] = useState<LessonRow[] | null>(null);
  useEffect(() => { void Promise.all([getDocs(query(rowsCol(docId), orderBy('order'))), getDocs(notesCol(docId)).catch(() => null)]).then(([tasks, notes]) => {
    const noteMap = Object.fromEntries(notes?.docs.map(entry => [entry.id, { teacherNotes: String(entry.get('text') ?? ''), teacherNotesDoc: (entry.get('doc') as JSONContent | undefined) ?? null }]) ?? []);
    setRows(tasks.docs.map(entry => ({ id: entry.id, ...(entry.data() as Omit<LessonRow, 'id'>), ...(noteMap[entry.id] ?? { teacherNotes: '' }) })));
  }).catch(() => { onClose(); void tell('We couldn’t open the lesson’s tasks just now. Check your connection and try again.'); }); }, [docId]); // eslint-disable-line react-hooks/exhaustive-deps
  return rows ? <AddToClass fileId={docId} rows={rows} title={title} type={type} mode={mode} onClose={onClose} /> : null;
}

type Put = { c: ClassDoc; itemId?: string };
function AddToClass({ fileId, rows, title, type, mode, onClose }: { fileId: string; rows: LessonRow[]; title: string; type?: Item['type']; mode?: LessonMode; onClose: () => void }) {
  const { user } = useAuth(), navigate = useNavigate(), made = useMadeFrom(fileId);
  const [classes, setClasses] = useState<ClassDoc[] | null>(null);
  const [selected, setSelected] = useState<string[]>(() => rows.map(row => row.id));
  const chosen = rows.filter(row => selected.includes(row.id));
  const taskCount = chosen.filter(row => row.kind === 'task').length, hides = type !== 'flashcards';
  // Nothing to do in it yet: learners would open an empty page.
  const empty = rows.every((row) => row.kind === 'section' || isBlankTask(row));
  useEffect(() => void (user && allTeacherClasses(user.uid).then((l) => setClasses(l.filter((c) => c.status === 'active' && mayEdit(c, user.uid))))), [user]);
  const [targets, setTargets] = useState<string[]>([]), picked = (classes ?? []).filter((c) => targets.includes(c.id));
  // The first class is ticked to begin with, never one that has this lesson already: adding it again makes a second one.
  const touched = useRef(false), has = made.map((m) => m.classId).join();
  useEffect(() => { if (classes?.length && !touched.current) setTargets(classes.filter((c) => !has.split(',').includes(c.id)).slice(0, 1).map((c) => c.id)); }, [classes, has]);
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [put, setPut] = useState<Put[] | null>(null);
  // One class: its own lesson opens. Several: this window stays, and says where each one is.
  const one = async (c: ClassDoc) => {
    setBusy(true); setError('');
    const ok = await makeThing({ kind: 'lesson', sub: mode, line: `Making ${c.name}’s lesson…`, thing: 'lesson', where: c.name, opens: fetchLessonPage, failed: () => setError('We couldn’t add the lesson, so it isn’t in the class. The lesson here hasn’t changed. Check your connection and try again.') },
      async () => lessonAddress({ classId: c.id, itemId: await addToClass(fileId, chosen, c, title, type, mode) }), (to) => { navigate(to); showToast(`You’re now in ${c.name}’s lesson.${hides ? ' It’s hidden from learners until you show it or teach it live.' : ''}`, true); });
    if (ok) onClose(); else setBusy(false);
  };
  const several = async (list: Put[]) => {
    setBusy(true); setError('');
    const done = [...list];
    for (const [i, x] of done.entries()) if (!x.itemId) { try { done[i] = { c: x.c, itemId: await addToClass(fileId, chosen, x.c, title, type, mode) }; } catch (e) { console.error(e); } }
    setPut(done); setBusy(false);
  };
  const go = () => void (picked.length === 1 ? one(picked[0]) : several(picked.map((c) => ({ c }))));
  if (empty) return (
    <Window size="sm" title="There’s nothing to add yet" onClose={onClose} actions={<button type="button" className="btn primary" onClick={onClose}>Close</button>}>
      <p>“{title}” is empty, so learners would have nothing to do. Write a task in the lesson first, then add the lesson to a class.</p>
    </Window>
  );
  if (put) {
    const missing = put.filter((x) => !x.itemId), there = put.length - missing.length;
    return (
      <Window size="sm" title={there ? `“${title}” is in ${there} ${there === 1 ? 'class' : 'classes'}` : 'We couldn’t add the lesson'} sub={there && hides ? 'Each class has a lesson of its own. They’re hidden from learners until you show them or teach them live.' : there ? 'Each class has a lesson of its own.' : undefined} onClose={onClose} closeDisabled={busy}
        actions={<>{missing.length > 0 && <button type="button" className="btn" disabled={busy} onClick={() => void several(put)}>{busy ? 'Adding…' : 'Try again'}</button>}<button type="button" className="btn primary" disabled={busy} onClick={onClose}>Done</button></>}>
        <ul className="lf-put">{put.map(({ c, itemId }) => <li key={c.id}><ClassPic c={c} /><b>{c.name}</b>{itemId ? <Link className="btn" to={lessonAddress({ classId: c.id, itemId })} onClick={onClose} aria-label={`Open the lesson in ${c.name}`}>Open</Link> : <span className="error" role="alert">We couldn’t add it here.</span>}</li>)}</ul>
      </Window>
    );
  }
  // Two columns that each scroll on their own, so a long lesson or many classes never push the
  // buttons off the screen.
  return (
    <Window steady size="lg" className="lf-add" bodyClassName="lf-add__body" kicker={title} title="Add to a class" sub={GETS_COPY} onClose={onClose} closeDisabled={busy}
      note={error ? <span className="lf-copy-error" role="alert">{error}</span> : !taskCount ? <span className="lf-copy-error" role="alert">Choose at least one task to copy.</span> : `${taskCount} ${taskCount === 1 ? 'task' : 'tasks'}${hides ? ' · hidden from learners until you show the lesson' : ''}`}
      actions={<><button type="button" className="btn" disabled={busy} onClick={onClose}>Cancel</button><button type="button" className="btn primary" disabled={busy || !taskCount || !picked.length} onClick={go}>{busy ? 'Adding…' : picked.length === 1 ? `Add to ${picked[0].name}` : picked.length ? `Add to ${picked.length} classes` : 'Add to a class'}</button></>}>
      <section className="lf-add__col" aria-labelledby="lf-add-tasks">
        <div className="lf-add__head"><h3 id="lf-add-tasks">Tasks to copy</h3><span className="lf-copy-all"><button type="button" className="btn link small" onClick={() => setSelected(rows.map(row => row.id))}>Select all</button><button type="button" className="btn link small" onClick={() => setSelected([])}>Clear</button></span></div>
        <div className="lf-copy-tasks">{rows.map((row, index) => <label key={row.id}><input type="checkbox" checked={selected.includes(row.id)} onChange={event => setSelected(current => event.target.checked ? [...current, row.id] : current.filter(id => id !== row.id))} /><span>{row.kind === 'section' ? 'Section' : `Task ${rows.slice(0, index + 1).filter(item => item.kind === 'task').length}`}</span><strong>{row.title || (row.kind === 'section' ? 'Untitled section' : 'Untitled task')}</strong></label>)}</div>
      </section>
      <section className="lf-add__col" aria-labelledby="lf-add-class">
        <div className="lf-add__head"><h3 id="lf-add-class">Class</h3></div>
        <div className="lf-classes">
          {classes === null ? <span className="hint">Opening your classes…</span>
            : classes.length ? <ClassRows many label="Class" classes={classes} picked={targets} disabled={busy} line={(id) => (made.some((m) => m.classId === id) ? 'Has a lesson from this file already' : undefined)} onPick={(id) => (touched.current = true, setTargets((t) => (t.includes(id) ? t.filter((x) => x !== id) : [...t, id])))} />
            : <span className="hint">No classes yet. Make a class in Classes, then add the lesson to it.</span>}
        </div>
      </section>
    </Window>
  );
}

/** Beside an open lesson file's name: the classes that have a lesson made from it, and the way there. On a phone it is a line under the bar. */
export function InClasses({ fileId, line = false }: { fileId: string; line?: boolean }) {
  const made = useMadeFrom(fileId), navigate = useNavigate(), says = inClassesText(made);
  if (!made.length) return null;
  const to = lessonAddress(made[0]), choose = (e: React.MouseEvent<HTMLElement>) => openMenuAt(e.currentTarget, madeRows(made, navigate));
  const way = (className: string, words: ReactNode) => made.length === 1 ? <Link className={className} to={to} aria-label={`${says}. Open the class’s lesson`} data-tip="Open the class’s lesson">{words}</Link> : <button type="button" className={className} aria-haspopup="menu" aria-label={line ? `${says}. Open the class’s lesson` : undefined} onClick={choose}>{words}</button>;
  return line ? <div className="lesson-seen-line"><span><UiIcon name="classes" size={18} />{says}</span>{way('btn', 'Open')}</div>
    : way('lesson-seen', <><UiIcon name="classes" size={16} /><span>{says}</span>{made.length > 1 && <Chevron size={12} />}</>);
}

// A lesson file opens in the same lesson editor as a class lesson (pages/LessonEditor). The file page
// keeps its own top bar; the editor puts its controls into it.
export function LessonFile({ d, canEdit, headerSlot, viewSlot, menuSlot, besideSlot, addSlot, onShare }: { addSlot?: HTMLElement | null; onShare?: () => void; d: SharedDoc; canEdit: boolean; headerSlot?: HTMLElement | null; viewSlot?: HTMLElement | null; menuSlot?: HTMLElement | null; besideSlot?: HTMLElement | null }) {
  return <Suspense fallback={<Opening kind="lesson" sub={d.mode ?? d.ltype} />}><LessonEditor file={d} canEdit={canEdit} headerSlot={headerSlot} viewSlot={viewSlot} menuSlot={menuSlot} besideSlot={besideSlot} addSlot={addSlot} onShare={onShare} /></Suspense>;
}

// The lesson file's ••• menu: teaching it live with a code or QR code, its teaching history, the
// worksheet, its look. Adding it to a class is its own button. Only a lesson file has these; a class lesson is taught from its class.
// `onItems`: the lesson's menus show these rows (Teach and Format), so there's no ••• button; the
// windows still open from here.
export type FileMenuRows = { teach: DocumentMenuItem[]; format: DocumentMenuItem[] };
export function FileLessonMenu({ d, canEdit, hasTasks, beforeLive, onItems, phone = false, ai = [], onPhonePicture, onAsLearner, undo, own = [] }: { /** The rows every lesson menu has (lib/lessonMenu.ts). */ own?: MenuItem[]; /** On a phone: the lesson as a learner has it. */ onAsLearner?: () => void; /** The last task moved or deleted, while it can be taken back. */ undo?: { label: string; back: () => Promise<void> } | null; /** On a phone: take a picture of a page and import a task from it. */ onPhonePicture?: () => void; /** On a phone the bar keeps the lesson's name: what stood in it is here, with what AI can do. */ phone?: boolean; ai?: ActionTile[]; d: SharedDoc; canEdit: boolean; hasTasks: boolean; beforeLive: () => Promise<boolean>; onItems?: (rows: FileMenuRows) => void }) {
  const navigate = useNavigate();
  const [liveBusy, setLiveBusy] = useState(false);
  const [liveError, setLiveError] = useState('');
  const [styling, setStyling] = useState(false);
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
    catch (cause) { setLiveError(saidOr(cause)); }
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
  // Teach live and its history. On a phone they come last, with where a lesson starts.
  const teach: MenuItem[] = standaloneLive && canTeachLive(modeOfItem(d)) ? [{ label: liveBusy ? 'Starting…' : 'Teach live', icon: 'present', hint: phone ? 'On a computer or tablet' : 'Learners join with a code', disabled: liveBusy || !hasTasks, onClick: () => void startLive() }, { label: 'Teaching history', icon: 'history', onClick: () => navigate(`/lesson-file/${encodeURIComponent(d.id)}/history`) }] : [];
  const rows: MenuItem[] = [
      ...(undo ? [{ label: 'Undo', icon: 'undo', hint: undo.label, onClick: () => void undo.back() }, 'sep' as const] : []),
      ...(onPhonePicture ? [{ label: 'Take a picture to import a task…', icon: 'camera', hint: 'A page from a book or a worksheet', onClick: onPhonePicture }, 'sep' as const] : []),
      // Online or face-to-face is switched under the lesson's title, in the editor (one control).
      ...(!phone && teach.length ? [...teach, 'sep' as const] : []),
      { label: 'Lesson style…', icon: 'design', hint: { adult: 'Adult', exam: 'Exam Prep', young: 'Young learner' }[style], disabled: !canEdit, onClick: () => setStyling(true) },
      ...(ai.length ? ['sep' as const, ...ai.map((t) => ({ label: t.name, icon: t.id === 'resume' ? 'history' : 'ai', disabled: t.disabled, onClick: () => t.onClick() }))] : []),
      ...(phone ? ['sep' as const, ...(onAsLearner ? [{ label: 'As a learner', icon: 'eye', onClick: onAsLearner }] : []), { label: 'Messages', icon: 'message', onClick: () => void beforeLive().then((ok) => { if (ok) navigate('/people'); }) }, ...(own.length ? ['sep' as const, ...own] : []), ...(teach.length ? ['sep' as const, ...teach] : [])] : own.length ? ['sep' as const, ...own] : []),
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
    {!onItems && <IconBtn icon="more" label="More" className="lf-lesson-menu" data-called={d.title || 'Untitled lesson'} aria-haspopup="menu" onClick={event => openMenuAt(event.currentTarget, rows)} />}
    {liveError && <span role="alert" className="rll-error">{liveError}</span>}
    {styling && <StyleDialog value={style} onClose={() => setStyling(false)} onSave={(v) => void updateDoc(doc(db, 'sharedDocs', d.id), { lessonStyle: v }).then(() => setStyling(false))} />}
  </>;
}

/** What you do with a lesson file: last in its bar, and filled on your own. An empty lesson says why it can't go yet, in the window. */
export const AddToClassButton = ({ mine, onAdd }: { mine: boolean; onAdd: () => void }) => <button type="button" className={'btn lf-add-class' + (mine ? ' primary' : '')} onClick={onAdd}><UiIcon name="classes" size={16} /><span>Add to a class</span></button>;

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
