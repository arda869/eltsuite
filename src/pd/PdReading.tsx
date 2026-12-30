import { Opening, useDrawn } from '../components/Opening';
import { copyText } from '../lib/copyText';
import './reading-editor.css';
import { useEffect, useRef, useState } from 'react';
import type { JSONContent } from '@tiptap/react';
import { collection, deleteDoc, doc, getDocs, onSnapshot, orderBy, query, setDoc, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { newId } from '../lib/tasks';
import { TaskEditor } from '../editor/TaskEditor';
import { CITE_STYLES, SOURCE_TYPES, inText, piecesText, reference, shortName, sortKey, type CiteStyle, type Person, type Source, type SourceType } from '../lib/cite';
import { newSharedDoc, type SharedDoc } from '../lib/sharedDocs';
import { ask } from '../lib/ask';
import { Select } from '../components/Select';
import { Chevron } from '../components/Chevron';

// PD reading: the sources a teacher reads for professional development, each with its full
// reference in the citation style they choose, and notes, page by page if they like.
// Documents can cite any of these sources; the reference list is made for them.

export type Section = { id: string; page: string; content: JSONContent | null };
export type Chapter = { id: string; title: string; notes?: JSONContent | null; rows?: Section[] };
// Notes are kept one of four ways: one page of notes; lines with page numbers (a ruled notebook,
// the page in the margin); chapters, each with its notes; or chapters with page lines inside.
export type ReadSource = Source & { order: number; paged?: boolean; chapters?: boolean; parts?: Chapter[]; notes?: JSONContent | null; sections?: Section[] };

// Turning chapters or page numbers off keeps everything: chapter titles become headings, and
// each page line a bullet point that starts with its page.
const blocksOf = (c?: JSONContent | null): JSONContent[] => (c?.content ?? []).filter((b) => !(b.type === 'paragraph' && !b.content?.length));
const asDoc = (blocks: JSONContent[]): JSONContent => ({ type: 'doc', content: blocks.length ? blocks : [{ type: 'paragraph' }] });
const heading = (t: string): JSONContent => ({ type: 'heading', attrs: { level: 3 }, content: [{ type: 'text', text: t }] });
function rowsToBullets(rows: Section[]): JSONContent[] {
  const out: JSONContent[] = [];
  let items: JSONContent[] = [];
  const flush = () => {
    if (items.length) out.push({ type: 'bulletList', content: items });
    items = [];
  };
  for (const r of rows) {
    const blocks = blocksOf(r.content);
    if (!r.page.trim() && !blocks.length) continue;
    // A line that is only a heading (a chapter title) stays a heading.
    if (!r.page.trim() && blocks.length === 1 && blocks[0].type === 'heading') {
      flush();
      out.push(blocks[0]);
      continue;
    }
    const label: JSONContent[] = r.page.trim() ? [{ type: 'text', text: `p. ${r.page.trim()}`, marks: [{ type: 'bold' }] }] : [];
    const first = blocks[0]?.type === 'paragraph' ? blocks.shift()! : null;
    const lead: JSONContent = { type: 'paragraph', content: [...label, ...(label.length && first?.content?.length ? [{ type: 'text', text: '  ' }] : []), ...(first?.content ?? [])] };
    if (!lead.content?.length) delete lead.content;
    items.push({ type: 'listItem', content: [lead, ...blocks] });
  }
  flush();
  return out;
}
const oneRow = (content: JSONContent | null = null): Section => ({ id: newId(), page: '', content });
const srcCol = (id: string) => collection(db, 'sharedDocs', id, 'sources');

export function useSources(fileId?: string) {
  const [list, setList] = useState<ReadSource[] | null>(null);
  useEffect(() => {
    if (!fileId) return;
    return onSnapshot(
      query(srcCol(fileId), orderBy('order')),
      (s) => setList(s.docs.map((d) => ({ ...(d.data() as ReadSource), id: d.id }))),
      () => setList([]),
    );
  }, [fileId]);
  return list;
}

// Every source in every PD reading file the teacher can open, for citing in documents.
export async function allSources(files: SharedDoc[]): Promise<{ file: SharedDoc; src: ReadSource }[]> {
  const out: { file: SharedDoc; src: ReadSource }[] = [];
  await Promise.all(
    files
      .filter((f) => f.kind === 'pd')
      .map(async (f) => {
        const s = await getDocs(srcCol(f.id)).catch(() => null);
        s?.docs.forEach((d) => out.push({ file: f, src: { ...(d.data() as ReadSource), id: d.id } }));
      }),
  );
  return out.sort((a, b) => sortKey(a.src).localeCompare(sortKey(b.src)));
}

/** Keeps a source in a Reading Journal: the one given, or a new one when the teacher has none yet. */
export async function keepSource(file: SharedDoc | undefined, me: { uid: string; name: string }, s: Omit<ReadSource, 'id'>): Promise<ReadSource> {
  const fileId = file?.id ?? (await newSharedDoc(me, 'pd', 'Reading Journal')), id = newId();
  await setDoc(doc(srcCol(fileId), id), JSON.parse(JSON.stringify(s)));
  return { ...s, id };
}

export function Ref({ s, style, n }: { s: Source; style: CiteStyle; n?: number }) {
  return (
    <span className="pd-ref">
      {reference(s, style, n).map((p, i) => (p.i ? <i key={i}>{p.t}</i> : <span key={i}>{p.t}</span>))}
    </span>
  );
}

export const blank = (): Omit<ReadSource, 'id'> => ({ order: Date.now(), type: 'book', authors: [{ first: '', last: '' }], year: '', title: '' });

function PeopleInput({ label, list, onChange }: { label: string; list: Person[]; onChange: (p: Person[]) => void }) {
  return (
    <div className="pd-people">
      <span className="pd-k">{label}</span>
      {list.map((p, i) => (
        <span key={i} className="pd-person">
          <input value={p.first} placeholder="First name" onChange={(e) => onChange(list.map((x, k) => (k === i ? { ...x, first: e.target.value } : x)))} aria-label={`${label} ${i + 1}, first name`} />
          <input value={p.last} placeholder="Surname" onChange={(e) => onChange(list.map((x, k) => (k === i ? { ...x, last: e.target.value } : x)))} aria-label={`${label} ${i + 1}, surname`} />
          {list.length > 1 && (
            <button type="button" className="icon-btn" aria-label="Remove" onClick={() => onChange(list.filter((_, k) => k !== i))}>
              ×
            </button>
          )}
        </span>
      ))}
      <button type="button" className="btn link small" onClick={() => onChange([...list, { first: '', last: '' }])}>
        + Add another
      </button>
    </div>
  );
}

export function SourceForm({ init, style, onSave, onCancel }: { init: Omit<ReadSource, 'id'> & { id?: string }; style: CiteStyle; onSave: (s: Omit<ReadSource, 'id'> & { id?: string }) => void; onCancel: () => void }) {
  const [s, setS] = useState(init);
  const set = (p: Partial<ReadSource>) => setS((x) => ({ ...x, ...p }));
  // Only the title is needed; everything else makes the reference complete.
  const f = (k: keyof Source, label: string, ph = '', wide = false, need = false) => (
    <label className={'pd-f' + (wide ? ' wide' : '')}>
      <span className="pd-k">
        {label}
        {!need && <em className="pd-opt">optional</em>}
      </span>
      <input value={String(s[k] ?? '')} placeholder={ph} onChange={(e) => set({ [k]: e.target.value } as Partial<ReadSource>)} />
    </label>
  );
  const t = s.type;
  return (
    <div className="pd-form">
      <span className="pd-kinds" role="radiogroup" aria-label="Kind of source">
        {SOURCE_TYPES.map((x) => (
          <button key={x.k} type="button" role="radio" aria-checked={t === x.k} className={'pd-kind' + (t === x.k ? ' on' : '')} onClick={() => set({ type: x.k as SourceType })}>
            <SourceArt t={x.k} />
            <span>{x.label}</span>
          </button>
        ))}
      </span>
      <div className="pd-grid">
        {f('title', t === 'chapter' ? 'Chapter title' : t === 'article' ? 'Article title' : 'Title', '', true, true)}
        {f('year', 'Year', '2006')}
      </div>
      <PeopleInput label="Authors" list={s.authors.length ? s.authors : [{ first: '', last: '' }]} onChange={(authors) => set({ authors })} />
      <div className="pd-grid">
        {f('org', 'Or an organisation as author', 'Cambridge Assessment English', true)}
        {t === 'web' && f('date', 'Day and month', '14 March')}
        {t === 'chapter' && f('bookTitle', 'Book title', '', true)}
        {(t === 'book' || t === 'chapter' || t === 'report') && f('edition', 'Edition', '3')}
        {(t === 'book' || t === 'chapter' || t === 'report') && f('publisher', 'Publisher', 'Cambridge University Press')}
        {(t === 'book' || t === 'chapter' || t === 'report') && f('place', 'City', 'Cambridge')}
        {t === 'article' && f('journal', 'Journal', 'ELT Journal', true)}
        {t === 'article' && f('volume', 'Volume', '51')}
        {t === 'article' && f('issue', 'Issue', '2')}
        {(t === 'article' || t === 'chapter') && f('pages', 'Pages', '281–318')}
        {t === 'web' && f('site', 'Website', 'British Council TeachingEnglish', true)}
        {f('doi', 'DOI', '10.1093/elt/ccx001')}
        {f('url', 'Web address', 'https://…', true)}
        {t === 'web' && f('accessed', 'Accessed', '27 October 2026')}
      </div>
      {t === 'chapter' && <PeopleInput label="Editors" list={s.editors?.length ? s.editors : [{ first: '', last: '' }]} onChange={(editors) => set({ editors })} />}
      <div className="pd-preview">
        <span className="pd-k">{CITE_STYLES.find((x) => x.k === style)?.label}</span>
        <Ref s={{ ...s, id: '' } as Source} style={style} />
        <span className="hint">In the text: {inText({ ...s, id: '' } as Source, style, '12')}</span>
      </div>
      <span className="pd-form-acts">
        {!s.title.trim() && <span className="hint">Add a title to save</span>}
        <button type="button" className="btn" onClick={onCancel}>
          Cancel
        </button>
        <button type="button" className="btn primary" disabled={!s.title.trim()} onClick={() => onSave({ ...s, authors: s.authors.filter((a) => a.last.trim() || a.first.trim()), editors: s.editors?.filter((a) => a.last.trim()) })}>
          Save the source
        </button>
      </span>
    </div>
  );
}

function NoteBox({ value, onSave, placeholder }: { value: JSONContent | null | undefined; onSave: (v: JSONContent) => void; placeholder: string }) {
  const t = useRef(0);
  const [key] = useState(() => newId());
  // The note saves itself a moment after typing stops; leaving the page before then still saves it.
  const pending = useRef<JSONContent | null>(null);
  const saveRef = useRef(onSave);
  saveRef.current = onSave;
  const flush = () => {
    window.clearTimeout(t.current);
    const v = pending.current;
    if (!v) return;
    pending.current = null;
    try { saveRef.current(v); } catch { pending.current = v; }
  };
  useEffect(() => () => flush(), []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="pd-note">
      <TaskEditor
        key={key}
        label={placeholder}
        content={value ?? { type: 'doc', content: [{ type: 'paragraph' }] }}
        onChange={(c) => {
          pending.current = c;
          window.clearTimeout(t.current);
          t.current = window.setTimeout(flush, 700);
        }}
        handles={false}
        compact
        placeholder={placeholder}
      />
    </div>
  );
}

// The kind of source, as a small symbol.
const TYPE_D: Record<string, string> = {
  book: 'M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5zM5 19.5A1.5 1.5 0 0 0 6.5 21H19',
  chapter: 'M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5zM9 8h6M9 11h6',
  article: 'M6 3h9l4 4v14H6zM9 10h7M9 13.5h7M9 17h5',
  web: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3.5 12h17M12 3c2.5 2.6 3.6 5.6 3.6 9s-1.1 6.4-3.6 9c-2.5-2.6-3.6-5.6-3.6-9S9.5 5.6 12 3z',
  report: 'M6 3h12v18H6zM9 15v2M12 12v5M15 9v8',
};
// A small drawing of each kind of source: grey, in the accent colour when chosen.
function SourceArt({ t }: { t: SourceType }) {
  const soft = { fill: 'currentColor', opacity: 0.14 };
  const line = { stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  return (
    <svg width="64" height="44" viewBox="0 0 64 44" aria-hidden="true">
      {t === 'book' && (
        <>
          <rect x="18" y="5" width="28" height="34" rx="3" {...soft} />
          <rect x="18" y="5" width="28" height="34" rx="3" {...line} />
          <path d="M23 5v34" {...line} />
          <path d="M29 13h12M29 18h9" {...line} />
          <path d="M39 5v11l3-2.2 3 2.2V5" fill="currentColor" opacity="0.55" />
        </>
      )}
      {t === 'chapter' && (
        <>
          <path d="M32 11c-5-3-12-4-20-3v27c8-1 15 0 20 3 5-3 12-4 20-3V8c-8-1-15 0-20 3z" {...soft} />
          <path d="M32 11c-5-3-12-4-20-3v27c8-1 15 0 20 3M32 11c5-3 12-4 20-3v27c-8-1-15 0-20 3M32 11v27" {...line} />
          <path d="M37 16h10M37 21h10M37 26h7" {...line} />
          <rect x="16" y="15" width="11" height="9" rx="1.5" fill="currentColor" opacity="0.5" />
          <path d="M16 29h11" {...line} />
        </>
      )}
      {t === 'article' && (
        <>
          <rect x="16" y="4" width="32" height="36" rx="2.5" {...soft} />
          <rect x="16" y="4" width="32" height="36" rx="2.5" {...line} />
          <rect x="20" y="8" width="24" height="5" rx="1" fill="currentColor" opacity="0.5" />
          <path d="M20 18h10M20 22h10M20 26h10M20 30h10M20 34h7M34 18h10M34 22h10M34 26h10M34 30h10M34 34h6" {...line} strokeWidth={1.2} />
        </>
      )}
      {t === 'web' && (
        <>
          <rect x="10" y="7" width="44" height="31" rx="3.5" {...soft} />
          <rect x="10" y="7" width="44" height="31" rx="3.5" {...line} />
          <path d="M10 14h44" {...line} />
          <circle cx="14.5" cy="10.5" r="1" fill="currentColor" />
          <circle cx="18" cy="10.5" r="1" fill="currentColor" />
          <rect x="15" y="18" width="16" height="12" rx="1.5" fill="currentColor" opacity="0.5" />
          <path d="M35 19h14M35 23h14M35 27h10M15 34h34" {...line} strokeWidth={1.2} />
        </>
      )}
      {t === 'report' && (
        <>
          <rect x="17" y="4" width="30" height="36" rx="2.5" {...soft} />
          <rect x="17" y="4" width="30" height="36" rx="2.5" {...line} />
          <path d="M22 10h14" {...line} />
          <path d="M22 32V24M28 32V18M34 32v-5M40 32V15" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" opacity="0.6" />
          <path d="M21 35h22" {...line} strokeWidth={1.2} />
        </>
      )}
    </svg>
  );
}
function TypeIcon({ t, size = 16 }: { t: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={TYPE_D[t] ?? TYPE_D.book} />
    </svg>
  );
}
function Switch({ on, label, hint, disabled, onClick }: { on: boolean; label: string; hint: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} className={'pd-switch' + (on ? ' on' : '')} disabled={disabled} onClick={onClick} data-tip={hint}>
      <span className="pd-switch-k" aria-hidden="true" />
      {label}
    </button>
  );
}

// Lines with a page number: a ruled notebook, the page left of the red line, the note right of it.
// A longer note makes its line taller, so it still sits between two rules.
function PageLines({ rows, canEdit, onChange }: { rows: Section[]; canEdit: boolean; onChange: (r: Section[]) => void }) {
  const [blank] = useState(oneRow);
  const list = rows.length ? rows : [blank];
  const next = () => String((parseInt(list[list.length - 1]?.page, 10) || 0) + 1 || '');
  return (
    <div className="pd-ruled">
      {list.map((r, i) => (
        <div key={r.id} className="pd-line">
          <input className="pd-line-p" value={r.page} placeholder="p." disabled={!canEdit} onChange={(e) => onChange(list.map((x, k) => (k === i ? { ...x, page: e.target.value } : x)))} aria-label={`Page, line ${i + 1}`} />
          <NoteBox value={r.content} placeholder={i ? '' : 'Your note on this page'} onSave={(c) => onChange(list.map((x, k) => (k === i ? { ...x, content: c } : x)))} />
          {canEdit && list.length > 1 && (
            <button type="button" className="icon-btn pd-line-x" aria-label={`Remove line ${i + 1}`} onClick={() => onChange(list.filter((_, k) => k !== i))}>
              ×
            </button>
          )}
        </div>
      ))}
      {canEdit && (
        <button type="button" className="pd-line-add" onClick={() => onChange([...list, { ...oneRow(), page: next() }])}>
          + Next line
        </button>
      )}
    </div>
  );
}

function Notes({ cur, canEdit, patch }: { cur: ReadSource; canEdit: boolean; patch: (p: Partial<ReadSource>) => void }) {
  const chapters = !!cur.chapters;
  const pages = !!cur.paged;
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const parts: Chapter[] = chapters ? (cur.parts?.length ? cur.parts : [{ id: 'c1', title: 'Chapter 1', notes: cur.notes, rows: cur.sections }]) : [{ id: 'all', title: '', notes: cur.notes, rows: cur.sections }];
  const store = (next: Chapter[], ch = chapters, pg = pages) =>
    patch(ch ? { chapters: true, paged: pg, parts: next, notes: null, sections: [] } : { chapters: false, paged: pg, parts: [], notes: next[0]?.notes ?? null, sections: next[0]?.rows ?? [] });
  const setPart = (i: number, p: Partial<Chapter>) => store(parts.map((x, k) => (k === i ? { ...x, ...p } : x)));
  // Switching a setting on or off, keeping what was written.
  const turn = async (what: 'chapters' | 'pages') => {
    let ch = chapters;
    let pg = pages;
    let next = parts;
    if (what === 'pages') {
      if (pg) {
        if (!(await ask('Turn off page numbers? Each line becomes a bullet point that starts with its page number, like “p. 12 …”.', { ok: 'Turn off page numbers' }))) return;
        next = next.map((p) => ({ ...p, notes: asDoc([...blocksOf(p.notes), ...rowsToBullets(p.rows ?? [])]), rows: [] }));
      } else next = next.map((p) => ({ ...p, rows: (p.rows?.length ? p.rows : [oneRow(blocksOf(p.notes).length ? p.notes! : null)]), notes: null }));
      pg = !pg;
    } else {
      if (ch) {
        if (!(await ask('Turn off chapters? Each chapter title becomes a heading in your notes.', { ok: 'Turn off chapters' }))) return;
        next = pg
          ? [{ id: 'all', title: '', rows: next.flatMap((p) => [...(p.title.trim() ? [oneRow(asDoc([heading(p.title.trim())]))] : []), ...(p.rows ?? [])]) }]
          : [{ id: 'all', title: '', notes: asDoc(next.flatMap((p) => [...(p.title.trim() ? [heading(p.title.trim())] : []), ...blocksOf(p.notes)])) }];
      } else next = [{ ...next[0], id: newId(), title: 'Chapter 1' }];
      ch = !ch;
    }
    store(next, ch, pg);
  };
  const body = (p: Chapter, i: number) =>
    pages ? (
      <PageLines rows={p.rows ?? []} canEdit={canEdit} onChange={(r) => setPart(i, { rows: r })} />
    ) : (
      <NoteBox key={cur.id + p.id} value={p.notes} placeholder={chapters ? 'Your notes on this chapter' : 'Your notes on this source: key ideas, quotations with their pages, and ideas for your teaching'} onSave={(c) => setPart(i, { notes: c })} />
    );
  return (
    <section className="pd-notes">
      <span className="pd-notes-h">
        <b>Notes</b>
        <span className="pd-switches">
          <Switch on={chapters} label="Chapters" hint="Notes under chapter titles that open and close" disabled={!canEdit} onClick={() => void turn('chapters')} />
          <Switch on={pages} label="Page numbers" hint="Page numbers in the margin, with your notes beside them" disabled={!canEdit} onClick={() => void turn('pages')} />
        </span>
      </span>
      {chapters ? (
        <div className="pd-chapters">
          {parts.map((p, i) => {
            const shut = closed.has(p.id);
            return (
              <section key={p.id} className={'pd-ch' + (shut ? ' shut' : '')}>
                <span className="pd-ch-h">
                  <button type="button" className="pd-ch-fold" aria-expanded={!shut} aria-label={shut ? `Open ${p.title || 'this chapter'}` : `Fold ${p.title || 'this chapter'}`} onClick={() => setClosed((s) => { const n = new Set(s); if (n.has(p.id)) n.delete(p.id); else n.add(p.id); return n; })}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
                  </button>
                  <input className="pd-ch-t" value={p.title} placeholder="Chapter title" disabled={!canEdit} onChange={(e) => setPart(i, { title: e.target.value })} aria-label={`Chapter ${i + 1} title`} />
                  {canEdit && parts.length > 1 && (
                    <button type="button" className="icon-btn" aria-label={`Remove ${p.title || 'this chapter'}`} onClick={() => void ask(`Remove “${p.title || 'this chapter'}” and its notes? You can’t undo this.`, { ok: 'Remove chapter' }).then((ok) => ok && store(parts.filter((_, k) => k !== i)))}>
                      ×
                    </button>
                  )}
                </span>
                {!shut && <div className="pd-ch-b">{body(p, i)}</div>}
              </section>
            );
          })}
          {canEdit && (
            <button type="button" className="btn small-btn pd-ch-add" onClick={() => store([...parts, { id: newId(), title: `Chapter ${parts.length + 1}`, notes: null, rows: [] }])}>
              + Add a chapter
            </button>
          )}
        </div>
      ) : (
        body(parts[0], 0)
      )}
    </section>
  );
}

const authorLine = (s: Source) => (s.org ? s.org : s.authors.map((a) => [a.first, a.last].filter(Boolean).join(' ')).filter(Boolean).join(', ')) || 'No author';

export function PdReading({ d, canEdit }: { d: SharedDoc & { pd?: { style?: CiteStyle } }; canEdit: boolean }) {
  const list = useSources(d.id);
  const style: CiteStyle = d.pd?.style ?? 'apa';
  const [sel, setSel] = useState('');
  const [q, setQ] = useState('');
  const [copied, setCopied] = useState('');
  const [editing, setEditing] = useState<(Omit<ReadSource, 'id'> & { id?: string }) | null>(null);
  const [fresh, setFresh] = useState('');
  const [showRef, setShowRef] = useState(false);
  useEffect(() => {
    if (list && !sel && list[0]) setSel(list[0].id);
  }, [list, sel]);
  const cur = list?.find((x) => x.id === sel);
  const save = async (s: Omit<ReadSource, 'id'> & { id?: string }) => {
    const id = s.id || newId();
    const { id: _, ...rest } = s;
    void _;
    await setDoc(doc(srcCol(d.id), id), JSON.parse(JSON.stringify(rest)), { merge: true });
    setSel(id);
    setEditing(null);
    setFresh('');
  };
  const patch = (p: Partial<ReadSource>) => cur && void updateDoc(doc(srcCol(d.id), cur.id), JSON.parse(JSON.stringify(p)));
  const copy = (what: string, text: string) => {
    void copyText(text);
    setCopied(what);
    window.setTimeout(() => setCopied(''), 1400);
  };
  useDrawn(!!list);
  if (!list) return <Opening kind="pd" />;
  const words = q.trim().toLowerCase();
  const shown = [...list].sort((a, b) => sortKey(a).localeCompare(sortKey(b))).filter((s) => !words || `${shortName(s)} ${s.title} ${authorLine(s)} ${s.year}`.toLowerCase().includes(words));
  // A new source opens at once: the details at the top, the notes ready underneath.
  const startNew = async (t: SourceType = 'book') => {
    const id = newId();
    const { ...rest } = { ...blank(), type: t };
    await setDoc(doc(srcCol(d.id), id), JSON.parse(JSON.stringify(rest)));
    setEditing(null);
    setSel(id);
    setFresh(id);
  };
  return (
    <div className="pd">
      <aside className="pd-side" aria-label="Sources">
        <div className="pd-side-top">
          <span className="pd-side-h">
            <b>Sources</b>
            <span className="hint">{list.length}</span>
          </span>
          {canEdit && (
            <button type="button" className="btn small-btn primary" onClick={() => void startNew()}>
              + Add
            </button>
          )}
        </div>
        {list.length > 4 && <input className="pd-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search your reading" aria-label="Search your reading" />}
        <nav className="pd-list">
          {shown.map((s) => (
            <button key={s.id} type="button" className={'pd-item' + (s.id === sel && !editing ? ' on' : '')} onClick={() => (setSel(s.id), setEditing(null), setFresh(''))}>
              <span className="pd-item-ic">
                <TypeIcon t={s.type} />
              </span>
              <span className="pd-item-t">
                <b>{shortName(s)}</b>
                <span>{s.title || 'Untitled'}</span>
              </span>
            </button>
          ))}
          {!list.length && <span className="hint pd-none">Your books, chapters, articles and web pages will be here.</span>}
        </nav>
        <div className="pd-style">
          <span className="pd-k">Citation style</span>
          <Select label="Citation style" value={style} disabled={!canEdit} search options={CITE_STYLES.map((c) => ({ v: c.k, label: c.label, hint: c.about }))} onChange={(v) => void updateDoc(doc(db, 'sharedDocs', d.id), { pd: { style: v } })} />
        </div>
      </aside>
      <main className="pd-main">
        {editing ? (
          <div className="pd-sheet">
            <span className="pd-sheet-h">
              <b>{editing.id ? 'Edit the details' : 'A new source'}</b>
              <span className="hint">Fill in the details you have. The reference below is written as you type.</span>
            </span>
            <SourceForm init={editing} style={style} onSave={(s) => void save(s)} onCancel={() => setEditing(null)} />
          </div>
        ) : cur ? (
          <article className="pd-reading">
            {fresh === cur.id && canEdit ? (
              <div className="pd-sheet pd-newsheet">
                <SourceForm key={cur.id} init={cur} style={style} onSave={(x) => void save(x)} onCancel={() => setFresh('')} />
              </div>
            ) : (
            <header className="pd-cover pd-slim">
              <span className="pd-slim-row">
                <span className="pd-slim-t">
                  <span className="pd-type">
                    <TypeIcon t={cur.type} size={13} /> {SOURCE_TYPES.find((x) => x.k === cur.type)?.label}
                    {cur.year ? ` · ${cur.year}` : ''}
                  </span>
                  <h1 className="pd-title">{cur.title || 'Untitled'}</h1>
                  <span className="pd-by">{authorLine(cur)}</span>
                </span>
                <span className="pd-slim-acts">
                  <button type="button" className="btn small-btn pd-intext" onClick={() => copy('in', inText(cur, style))} data-tip="Copy the citation for the text">
                    {copied === 'in' ? 'Copied' : inText(cur, style)}
                  </button>
                  <button type="button" className={'btn small-btn' + (showRef ? ' on' : '')} aria-expanded={showRef} onClick={() => setShowRef(!showRef)}>
                    Reference <Chevron open={showRef} />
                  </button>
                  {canEdit && (
                    <button type="button" className="btn small-btn" onClick={() => setEditing(cur)}>
                      Edit
                    </button>
                  )}
                  {canEdit && (
                    <button type="button" className="btn link small" onClick={() => void ask(`Delete ${shortName(cur)} and its notes? You can’t undo this.`, { ok: 'Delete reading' }).then((ok) => ok && void deleteDoc(doc(srcCol(d.id), cur.id)).then(() => setSel('')))}>
                      Delete
                    </button>
                  )}
                </span>
              </span>
              {showRef && (
                <div className="pd-cite-box">
                  <span className="pd-k">Reference · {CITE_STYLES.find((x) => x.k === style)?.label}</span>
                  <Ref s={cur} style={style} />
                  <span className="pd-cite-acts">
                    <button type="button" className="btn small-btn" onClick={() => copy('ref', piecesText(reference(cur, style)))}>
                      {copied === 'ref' ? 'Copied' : 'Copy the reference'}
                    </button>
                  </span>
                </div>
              )}
            </header>
            )}
            <Notes cur={cur} canEdit={canEdit} patch={patch} />
          </article>
        ) : (
          <div className="pd-empty">
            <span className="pd-empty-ic">
              <TypeIcon t="book" size={34} />
            </span>
            <strong>Start your reading list</strong>
            <span className="hint">Add what you read for a course or your own development. Each source gets a reference in the style you choose, ready to cite in your Collab documents.</span>
            {canEdit && (
              <span className="pd-empty-acts">
                {(['book', 'chapter', 'article', 'web'] as SourceType[]).map((t) => (
                  <button key={t} type="button" className="pd-start" onClick={() => void startNew(t)}>
                    <TypeIcon t={t} size={22} />
                    <span>{SOURCE_TYPES.find((x) => x.k === t)?.label}</span>
                  </button>
                ))}
              </span>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
