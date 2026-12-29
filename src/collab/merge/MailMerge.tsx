import { tapWords } from '../../lib/tapWords';
import { ClassSelect } from '../../components/ClassPick';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Editor } from '@tiptap/react';
import type { JSONContent } from '@tiptap/core';
import { collection, doc, getDoc, getDocs } from 'firebase/firestore';
import * as Y from 'yjs';
import { db } from '../../lib/firebase';
import { nameChoicesOf, type OrgPolicy } from '../../lib/admin';
import { useTeacherClasses } from '../../lib/coteach';
import { WinCloseIcon } from '../../components/Window';
import { Chevron } from '../../components/Chevron';
import { fieldsIn, fillAll } from './fill';
import { insertField, lookAt } from './Field';
import { classPeople } from './people';
import { MOST, readBytes, readTable, valueOf, type People } from './table';

// Mail merge: one document filled in for each learner of a class, or each row of a table. Teachers only. The people
// and what is pasted stay in this window: nothing is kept until the teacher makes the document, and no email is sent.
type Props = { editor: Editor; doc: Y.Doc; fileId: string; title: string; me: { uid: string; name: string }; tabs: boolean; canWrite: boolean; onPdf: (c: JSONContent, title: string) => Promise<void>; onClose: () => void };

export function useMailMerge(on: boolean, p: Omit<Props, 'editor' | 'onClose'> & { editor: Editor | null }) {
  const [open, setOpen] = useState(false);
  return { open: () => setOpen(true), close: () => setOpen(false), panel: open && on && p.editor && <MailMerge {...p} editor={p.editor} onClose={() => { setOpen(false); p.editor?.commands.focus(); }} /> };
}

function MailMerge({ editor, doc: from, fileId, title, me, tabs, canWrite, onPdf, onClose }: Props) {
  const [source, setSource] = useState<'class' | 'table'>('class'), [people, setPeople] = useState<People | null>(null), [out, setOut] = useState<Set<number>>(new Set());
  const [cls, setCls] = useState(''), [pasted, setPasted] = useState(''), [note, setNote] = useState(''), [busy, setBusy] = useState(''), [made, setMade] = useState<{ id: string; title: string } | null>(null);
  const [showing, setShowing] = useState(false), [at, setAt] = useState(0), [, redraw] = useState(0);
  const box = useRef<HTMLElement>(null), file = useRef<HTMLInputElement>(null), asked = useRef(0);
  const { classes, error, retry } = useTeacherClasses(me.uid);
  // Your own classes, and those you teach with someone. Not one you can only look at.
  const mine = useMemo(() => classes?.filter((c) => c.status === 'active' && (c.teacherId === me.uid || c.coTeachers?.[me.uid]?.role === 'co')) ?? null, [classes, me.uid]);
  useEffect(() => { box.current?.querySelector<HTMLElement>('.mm-source button')?.focus(); }, []);
  useEffect(() => { const f = () => redraw((n) => n + 1); editor.on('update', f); return () => { editor.off('update', f); }; }, [editor]);

  const chosen = useMemo(() => people?.rows.filter((_, i) => !out.has(i)) ?? [], [people, out]);
  const now = Math.min(at, Math.max(0, chosen.length - 1)), row = showing ? chosen[now] ?? null : null;
  useEffect(() => { lookAt(editor, row); }, [editor, row]);
  useEffect(() => () => lookAt(editor, null), [editor]);
  const take = (p: People | null) => { setPeople(p); setOut(new Set()); setAt(0); setShowing(false); setMade(null); };

  const pickClass = async (id: string) => {
    const c = mine?.find((x) => x.id === id), turn = ++asked.current;
    setCls(id); take(null); setNote('');
    if (!c) return;
    setNote('One moment…');
    try {
      const [learners, org] = await Promise.all([getDocs(collection(db, 'classes', id, 'learners')), c.org ? getDoc(doc(db, 'orgs', c.org)) : null]);
      if (turn !== asked.current) return;
      const p = classPeople(c, learners.docs.map((l) => ({ id: l.id, displayName: String(l.data().displayName ?? '') })).filter((l) => l.displayName.trim()), nameChoicesOf(org?.data()?.policy as OrgPolicy | undefined), me.name);
      take(p.rows.length ? p : null);
      setNote(p.rows.length ? '' : 'No learners yet. Share the class code and they’ll be here once they join.');
    } catch { if (turn === asked.current) setNote('We couldn’t get this class’s learners. Check your connection and choose it again.'); }
  };
  const useTable = (text: string) => {
    const p = readTable(text);
    take(p);
    setNote(p ? (p.cut ? `You can merge up to ${MOST} people at a time, so the last ${p.cut} are left out.` : '') : 'We couldn’t find a table. Put the column names in the first row, then one person in each row.');
  };
  const readFile = async (f?: File) => {
    if (!f) return;
    if (f.size > 2_000_000) return setNote('That file is over 2 MB. Choose a smaller one.');
    const text = await f.arrayBuffer().then((b) => readBytes(new Uint8Array(b)), () => '');
    if (text.startsWith('PK')) return setNote('That is a spreadsheet file. Save it as CSV first, or copy its cells and paste them here.');
    useTable(text);
  };
  const swap = (s: 'class' | 'table') => { if (s === source) return; asked.current++; setSource(s); setCls(''); setPasted(''); take(null); setNote(''); };

  const used = fieldsIn(editor.getJSON()), missing = people ? used.filter((f) => valueOf(people.rows[0], f) === undefined) : [];
  const nameOf = (r: Record<string, string>) => (people ? people.fields.slice(0, source === 'table' ? 2 : 1).map((f) => r[source === 'class' && people.fields.includes('Full name') ? 'Full name' : f]).filter(Boolean).join(' ') : '') || 'No name';
  const n = chosen.length, who = `${n} ${n === 1 ? 'person' : 'people'}`, name = `${title || 'Document'} (${who})`;
  const ready = n > 0 && used.length > 0 && !busy;
  const make = async (kind: 'doc' | 'pdf') => {
    setMade(null); setNote(''); setBusy(kind === 'doc' ? 'Making the document…' : 'Making the PDF…');
    try {
      const content = fillAll(editor.getJSON(), chosen);
      if (kind === 'pdf') await onPdf(content, name);
      else { const id = await (await import('./make')).makeMerged({ from, fromId: fileId, content, schema: editor.schema, title: name, me }); setMade({ id, title: name }); }
    } catch (e) { console.error(e); setNote('We couldn’t make the merged document. Check your connection and try again. This document hasn’t changed.'); }
    setBusy('');
  };
  const step = (by: number) => { setShowing(true); setAt((now + by + n) % n); };

  return (
    <section ref={box} className="document-find mm-pane" role="dialog" aria-label="Mail merge" onKeyDown={(e) => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); onClose(); } }}>
      <div className="document-find-heading"><strong>Mail merge</strong><button type="button" className="win-x" aria-label="Close mail merge" data-tip="Close" onClick={onClose}><WinCloseIcon /></button></div>
      <div className="mm-body">
        <section className="mm-part">
          <h3>Which learners?</h3>
          <span className="seg small-seg mm-source"><button type="button" className={source === 'class' ? 'on' : ''} aria-pressed={source === 'class'} onClick={() => swap('class')}>A class</button><button type="button" className={source === 'table' ? 'on' : ''} aria-pressed={source === 'table'} onClick={() => swap('table')}>A table</button></span>
          {source === 'class' && (error && !classes ? <p className="mm-note">{error} <button type="button" className="btn small" onClick={retry}>Try again</button></p>
            : mine && !mine.length ? <p className="mm-note">No classes yet. Make one in Classes to use its learners, or use a table.</p>
            : <ClassSelect value={cls} placeholder={mine ? 'Choose a class' : 'One moment…'} disabled={!mine} classes={mine ?? []} onChange={(v) => void pickClass(v)} />)}
          {source === 'table' && !people && <>
            <textarea data-emoji="off" className="mm-paste" rows={5} aria-label="Table" value={pasted} spellCheck={false} placeholder={'First name, Course, Hours\nAna, B1 Evening, 40'} onChange={(e) => setPasted(e.target.value)} onPaste={(e) => { if (pasted) return; const t = e.clipboardData.getData('text/plain'); if (/\n./.test(t)) { e.preventDefault(); useTable(t); } }} />
            <div className="mm-row"><button type="button" className="btn small" disabled={!pasted.trim()} onClick={() => useTable(pasted)}>Use this table</button><button type="button" className="btn small" onClick={() => file.current?.click()}>Choose a CSV file</button></div>
            <p className="mm-note">Copy the cells from a spreadsheet and paste them here. Put the column names in the first row.</p>
          </>}
          <input ref={file} type="file" accept=".csv,.tsv,.txt,text/csv" hidden aria-label="CSV file" onChange={(e) => { void readFile(e.target.files?.[0]); e.target.value = ''; }} />
          {source === 'table' && people && <div className="mm-row"><span className="mm-note">{people.rows.length} {people.rows.length === 1 ? 'person' : 'people'}, {people.fields.length} {people.fields.length === 1 ? 'column' : 'columns'}</span><button type="button" className="btn small" onClick={() => { setPasted(''); take(null); setNote(''); }}>Use another table</button></div>}
          {note && <p className="mm-note" role="status">{note}</p>}
          {people && <div className="mm-people" role="group" aria-label="People">
            <label className="mm-all"><input type="checkbox" checked={!out.size} ref={(el) => { if (el) el.indeterminate = out.size > 0 && n > 0; }} onChange={() => setOut(out.size ? new Set() : new Set(people.rows.map((_, i) => i)))} /> Everyone</label>
            {people.rows.map((r, i) => <label key={i}><input type="checkbox" checked={!out.has(i)} onChange={() => setOut((o) => { const s = new Set(o); if (!s.delete(i)) s.add(i); return s; })} /> <span>{nameOf(r)}</span></label>)}
          </div>}
        </section>
        {people && <section className="mm-part">
          <h3>Fields</h3>
          <p className="mm-note">{canWrite ? tapWords('Click in the document where you want the field, then choose it here.') : 'To add fields, switch to Editing.'}</p>
          <div className="mm-fields">{people.fields.map((f) => <button key={f} type="button" className="mm-field" disabled={!canWrite} aria-label={`Add ${f}`} onMouseDown={(e) => e.preventDefault()} onClick={() => insertField(editor, f)}>{f}</button>)}</div>
          {missing.length > 0 && <p className="mm-note mm-warn" role="status">{`${missing.map((f) => `«${f}»`).join(', ')} ${missing.length === 1 ? 'isn’t' : 'aren’t'} in this ${source === 'class' ? 'class’s fields' : 'table'}, so ${missing.length === 1 ? 'it stays' : 'they stay'} as ${missing.length === 1 ? 'it is' : 'they are'}. Remove ${missing.length === 1 ? 'it' : 'them'} or add the right field.`}</p>}
        </section>}
        {people && used.length > 0 && <section className="mm-part">
          <h3>Preview</h3>
          <div className="mm-look">
            <button type="button" className="mm-step" aria-label="Previous person" data-tip="Previous" disabled={!n} onClick={() => step(-1)}><Chevron side className="mm-back" /></button>
            <span role="status">{!n ? 'Nobody chosen' : showing ? <><b>{nameOf(chosen[now])}</b> {now + 1} of {n}</> : 'Showing the fields'}</span>
            <button type="button" className="mm-step" aria-label="Next person" data-tip="Next" disabled={!n} onClick={() => step(showing ? 1 : 0)}><Chevron side /></button>
          </div>
          {showing && <button type="button" className="btn small" onClick={() => setShowing(false)}>Show the fields</button>}
        </section>}
      </div>
      <footer className="mm-foot">
        {made && <p className="mm-note" role="status">Made <a href={`/doc/${made.id}`} target="_blank" rel="noreferrer">{made.title}</a>. It’s in My Files, and only you can open it.</p>}
        {!made && <p className="mm-note" role="status">{busy || (!people ? 'Each person gets a separate page. No emails are sent.' : !used.length ? 'Add a field to the document first.' : !n ? 'Choose at least one person.' : `${who}, each starting on a new page.${tabs ? ' Only this tab is used.' : ''} No emails are sent.`)}</p>}
        <div className="mm-row"><button type="button" className="btn primary" disabled={!ready} onClick={() => void make('doc')}>Make a document</button><button type="button" className="btn" disabled={!ready} onClick={() => void make('pdf')}>Make a PDF</button></div>
      </footer>
    </section>
  );
}
