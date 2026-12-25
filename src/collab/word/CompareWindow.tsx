import { useEffect, useMemo, useState } from 'react';
import { readVersion } from '../versions';
import type { JSONContent } from '@tiptap/react';
import type { Schema } from '@tiptap/pm/model';
import { get, limitToLast, query } from 'firebase/database';
import { useNavigate } from 'react-router-dom';
import type * as Y from 'yjs';
import { FileIcon } from '../../components/FileIcon';
import { Window } from '../../components/Window';
import { useMyDocs } from '../../lib/sharedDocs';
import type { Layout } from '../documentLayout';
import { colorOf } from '../people';
import { collabRef } from '../provider';
import { layoutOf } from '../runningStore';
import { makeComparison, sideFrom, sideOf, type Side } from './compareRun';
import './files.css';

type Version = { id: string; name: string; author: string; at: number; content: string; layout: string; tabTitle?: string };
const when = (at: number) => new Date(at).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const times = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Tools → Compare documents: this document against another one, or against an earlier version of itself. What is
 * different is written as suggestions into a new document. */
export function CompareWindow({ doc, docKey, title, me, schema, here, onClose }: { doc: Y.Doc; docKey: string; title: string; me: { uid: string; name: string }; schema: Schema; /** The tab that is open. */ here: () => JSONContent; onClose: () => void }) {
  const go = useNavigate(), { mine, withMe, failed } = useMyDocs(me.uid);
  const [from, setFrom] = useState<'doc' | 'version'>('doc'), [q, setQ] = useState(''), [chosen, setChosen] = useState(''), [older, setOlder] = useState(true);
  const [versions, setVersions] = useState<Version[] | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [made, setMade] = useState<{ id: string; added: number; removed: number; other: number } | 'same' | null>(null);
  useEffect(() => {
    let on = true;
    get(query(collabRef(docKey, 'versions'), limitToLast(50))).then((s) => on && setVersions(Object.entries((s.val() ?? {}) as Record<string, Omit<Version, 'id'>>).map(([id, v]) => ({ ...v, id })).sort((a, b) => b.at - a.at)), () => on && setVersions([]));
    return () => { on = false; };
  }, [docKey]);
  const docs = useMemo(() => mine && withMe ? [...mine, ...withMe].filter((d) => d.kind === 'doc' && d.docKey !== docKey && d.title.toLocaleLowerCase().includes(q.trim().toLocaleLowerCase())).sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0)) : null, [mine, withMe, q, docKey]);
  const run = async () => {
    setBusy(true); setError('');
    try {
      let other: Side | null, self: Side;
      if (from === 'version') {
        const v = versions!.find((x) => x.id === chosen)!;
        self = { name: title || 'This document', doc: here(), layout: layoutOf(doc) };
        other = { name: `${v.name}, ${when(v.at)}`, doc: readVersion(v.content), layout: JSON.parse(v.layout) as Layout };
      } else {
        const d = docs!.find((x) => x.id === chosen)!;
        self = sideOf(doc, title || 'This document');
        other = await sideFrom(d.docKey, d.title);
        if (!other) { setError(`There is nothing in “${d.title}” yet. Open it once, then compare again.`); return; }
      }
      const [a, b] = older || from === 'version' ? [other, self] : [self, other];
      setMade((await makeComparison(a, b, { ...me, color: colorOf(me.uid) }, schema)) ?? 'same');
    } catch (e) { console.error(e); setError('We couldn’t compare them just now. Check your connection and try again. Neither document has changed.'); } finally { setBusy(false); }
  };
  const row = (id: string, name: string, note: string, icon?: boolean) => (
    <label key={id} className={'cc-opt wf-row' + (chosen === id ? ' on' : '')}>
      <input type="radio" name="wf-with" checked={chosen === id} onChange={() => setChosen(id)} />
      {icon && <FileIcon kind="doc" size={24} />}
      <span><b>{name}</b><span className="hint">{note}</span></span>
    </label>
  );
  const show = (x: 'doc' | 'version') => { setFrom(x); setChosen(''); setError(''); };
  const newer = older || from === 'version' ? 'this document' : 'the other document';
  return (
    <Window title="Compare documents" size="md" steady className="wf-win wf-cmp" onClose={onClose} closeDisabled={busy}
      note={made ? undefined : 'Both documents stay as they are.'}
      actions={made && made !== 'same' ? <><button type="button" className="btn" onClick={onClose}>Close</button><button type="button" className="btn primary" onClick={() => { onClose(); go(`/doc/${made.id}`); }}>Open it</button></>
        : made ? <button type="button" className="btn" onClick={() => setMade(null)}>Compare something else</button>
        : <button type="button" className="btn primary" disabled={!chosen || busy} onClick={() => void run()}>{busy ? 'Comparing…' : 'Compare'}</button>}>
      {made === 'same' ? <p className="wf-done" role="status"><b>These two are the same.</b> There was nothing to show, so we didn’t make a new document.</p>
        : made ? <div className="wf-done" role="status">
          <p><b>Your comparison is ready.</b> It’s a new document in My Files.</p>
          <ul><li>{times(made.added, 'addition', 'additions')}</li><li>{times(made.removed, 'deletion', 'deletions')}</li>{made.other > 0 && <li>{times(made.other, 'other change', 'other changes')} (how something looks, or pictures, notes and tables). They aren’t suggestions. They are as in {newer}.</li>}</ul>
          <p>Accept or reject each suggestion there, as in any document.</p>
        </div>
        : <>
          <div className="wf-tabs" role="tablist" aria-label="Compare with">
            {(['doc', 'version'] as const).map((k) => <button key={k} type="button" role="tab" id={'wf-tab-' + k} aria-selected={from === k} aria-controls="wf-list" tabIndex={from === k ? 0 : -1} onClick={() => show(k)}
              onKeyDown={(e) => { if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return; e.preventDefault(); const to = k === 'doc' ? 'version' : 'doc'; show(to); document.getElementById('wf-tab-' + to)?.focus(); }}>{k === 'doc' ? 'Another document' : 'An earlier version'}</button>)}
          </div>
          {from === 'doc' && <input className="input" type="search" aria-label="Search your Collab documents" placeholder="Search your Collab documents" value={q} onChange={(e) => { setQ(e.target.value); setChosen(''); }} />}
          <div id="wf-list" className="wf-list" role="tabpanel" aria-labelledby={'wf-tab-' + from}>
            {from === 'doc' ? docs === null ? <p className="hint">One moment…</p> : docs.length ? docs.slice(0, 100).map((d) => row(d.id, d.title, `${d.owner === me.uid ? 'Yours' : d.ownerName}${d.updatedAt?.toMillis ? ' · changed ' + when(d.updatedAt.toMillis()) : ''}`, true))
              : <p className="hint">{failed ? 'We couldn’t load your documents just now. Close this and try again.' : q ? 'No Collab document has that name.' : 'No other Collab documents yet. Make one, or upload a Word file to My Files, and it will appear here.'}</p>
              : versions === null ? <p className="hint">One moment…</p> : versions.length ? versions.map((v) => row(v.id, v.name, `${when(v.at)} · ${v.tabTitle && v.tabTitle !== 'Tab 1' ? v.tabTitle + ' · ' : ''}${v.author}`))
              : <p className="hint">No earlier versions yet. Save one in File, Version history, and it will appear here.</p>}
          </div>
          {from === 'doc' ? <fieldset className="cc wf-two"><legend>Which came first?</legend>
            <label className={'cc-opt' + (older ? ' on' : '')}><input type="radio" name="wf-first" checked={older} onChange={() => setOlder(true)} /><span><b>The other document</b></span></label>
            <label className={'cc-opt' + (older ? '' : ' on')}><input type="radio" name="wf-first" checked={!older} onChange={() => setOlder(false)} /><span><b>This document</b></span></label>
          </fieldset> : <p className="hint wf-first">We compare the version with the tab you have open.</p>}
          {error && <p className="wf-wrong" role="alert">{error}</p>}
        </>}
    </Window>
  );
}
