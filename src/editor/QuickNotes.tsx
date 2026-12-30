import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { ask } from '../lib/ask';
import { usePhone } from '../lib/useMedia';
import { PhoneSheet } from '../components/phone/PhoneSheet';
import { deleteNote, NOTE_MAX, saveNote, watchNotes, type PrivateNote } from '../lib/privateNotes';
import { WinCloseIcon, showToast } from '../components/Window';
import './quick-notes.css';

// A quick note to yourself while teaching, and those notes again in the lesson afterwards. The page decides where the
// box may stand: never on the page the class sees, nor while the screen is shared. What was written before is never
// listed while teaching.
export function QuickNote({ classId, itemId, uid, draft, doc: page = document }: { classId: string; itemId: string; uid: string; /** What is typed so far, kept when the box is put away. */ draft: { current: string }; doc?: Document }) {
  const [text, setText] = useState(draft.current), [state, setState] = useState<'' | 'saving' | 'saved' | 'error'>('');
  const field = useRef<HTMLTextAreaElement>(null), here = useRef(true);
  useEffect(() => { here.current = true; field.current?.focus({ preventScroll: page !== document }); return () => { here.current = false; }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const type = (v: string) => { draft.current = v; setText(v); if (state !== 'saving') setState(''); };
  const save = () => {
    const words = text.trim();
    if (!words) return;
    type(''); setState('saving'); field.current?.focus();
    saveNote(classId, itemId, uid, words).then(() => { if (here.current) setState((s) => (s === 'saving' ? 'saved' : s)); }, () => {
      draft.current = [words, draft.current].filter(Boolean).join('\n');
      if (here.current) { setText(draft.current); setState('error'); } else showToast('We couldn’t save your note just now. Open Note to yourself to try again. Your words are still there.');
    });
  };
  const keys = (e: KeyboardEvent) => { e.stopPropagation(); if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); save(); } };
  return <section className="quick-note" aria-label="Note to yourself">
    <label>Note to yourself<textarea ref={field} rows={3} maxLength={NOTE_MAX} value={text} placeholder="Go over “since” and “for” next time" onChange={(e) => type(e.target.value)} onKeyDown={keys} /></label>
    <span className="quick-note-foot">
      <small role={state === 'error' ? 'alert' : 'status'}>{state === 'saving' ? 'Saving…' : state === 'saved' ? 'Your note is saved with this lesson.' : state === 'error' ? 'We couldn’t save your note just now. Check your connection and try again. Your words are still here.' : 'Only you can read this note.'}</small>
      <button type="button" className="btn primary" disabled={!text.trim()} onClick={save}>Save note</button>
    </span>
  </section>;
}

/** The notes from a lesson, for the teacher who wrote them: a line under the list of tasks, and the list in the pane. */
export function useQuickNotes({ classId, itemId, uid, on }: { classId: string; itemId: string; uid?: string; on: boolean }) {
  const [notes, setNotes] = useState<PrivateNote[]>([]), [open, setOpen] = useState(false);
  useEffect(() => {
    setNotes([]);
    if (!on || !uid) return void setOpen(false);
    return watchNotes(classId, itemId, uid, setNotes, () => setNotes([]));
  }, [classId, itemId, uid, on]);
  const close = () => setOpen(false);
  return {
    count: notes.length, open: () => setOpen(true), close,
    panel: on && open ? <NoteList classId={classId} notes={notes} onClose={close} /> : null,
  };
}
const when = (at: number) => new Date(at).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
function NoteList({ classId, notes, onClose }: { classId: string; notes: PrivateNote[]; onClose: () => void }) {
  const x = useRef<HTMLButtonElement>(null), phone = usePhone();
  useEffect(() => { if (phone) return; const from = document.activeElement as HTMLElement | null; x.current?.focus(); return () => { if (from?.isConnected) from.focus(); }; }, []);
  const remove = async (n: PrivateNote) => {
    if (!await ask('Delete this note? You can’t undo this.', { ok: 'Delete note', danger: true })) return;
    x.current?.focus();
    deleteNote(classId, n.id).catch(() => showToast('We couldn’t delete the note just now. Check your connection and try again.'));
  };
  const list = <>
    <p className="document-check-summary">{notes.length ? 'From teaching this lesson. Only you can read these notes.' : 'No notes yet. While you teach this lesson, open Note to yourself in the class tools. Your note will appear here.'}</p>
    {notes.length > 0 && <ul className="document-check-list">
      {notes.map((n) => <li key={n.id} className="document-check-item"><small>{when(n.at)}</small><span className="quick-note-text">{n.text}</span><span className="document-check-actions"><button type="button" onClick={() => void remove(n)}>Delete</button></span></li>)}
    </ul>}
  </>;
  if (phone) return <PhoneSheet title="Notes to yourself" className="doc-sheet is-document-check" onClose={onClose}><section className="document-check lesson-check">{list}</section></PhoneSheet>;
  return <section className="document-find document-check lesson-check" role="dialog" aria-label="Notes to yourself" onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); onClose(); } }}>
    <div className="document-find-heading"><strong>Notes to yourself</strong><button ref={x} type="button" className="win-x" aria-label="Close your notes" data-tip="Close" onClick={onClose}><WinCloseIcon /></button></div>
    {list}
  </section>;
}
