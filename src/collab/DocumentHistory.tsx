import { useEffect, useRef, useState } from 'react';
import type { Editor, JSONContent } from '@tiptap/react';
import { onValue, push, set, serverTimestamp, query, limitToLast } from 'firebase/database';
import { yUndoPluginKey } from 'y-prosemirror';
import { collabRef } from './provider';
import { ask } from '../lib/ask';
import { WinCloseIcon } from '../components/Window';
import { Chevron } from '../components/Chevron';
import type { Layout } from './documentLayout';

type Version = { id: string; name: string; by: string; author: string; at: number; content: string; layout: string };
// Something we can say to the teacher as it is.
class Told extends Error {}
const when = (at: number) => new Date(at).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const preview = (node: JSONContent): string => node.type === 'text' ? node.text ?? '' : (node.content ?? []).map(preview).join(node.type === 'paragraph' || node.type === 'heading' ? '' : '\n');

export function useDocumentHistory(editor: Editor | null, docKey: string, uid: string, author: string, layout: Layout, setLayout: (l: Layout) => void, enabled: boolean, canEdit: boolean, synced: boolean) {
  const [open, setOpen] = useState(false);
  const [versions, setVersions] = useState<Version[]>([]);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const dirty = useRef(false);
  const live = useRef({ layout, canEdit, synced });
  live.current = { layout, canEdit, synced };
  useEffect(() => {
    if (!enabled) return;
    return onValue(query(collabRef(docKey, 'versions'), limitToLast(50)), (snap) => {
      const all = (snap.val() ?? {}) as Record<string, Omit<Version, 'id'>>;
      setVersions(Object.entries(all).map(([id, v]) => ({ ...v, id })).sort((a, b) => b.at - a.at).slice(0, 50));
    }, () => setError('We couldn’t open the version history just now. Try again.'));
  }, [docKey, enabled]);
  const save = async (label: string) => {
    if (!editor || !live.current.canEdit || !live.current.synced) throw new Told('The document is still opening. Wait a moment, then try again.');
    const content = JSON.stringify(editor.getJSON());
    if (content.length > 500_000) throw new Told('This document is too long to keep a version of. Download a copy instead.');
    await set(push(collabRef(docKey, 'versions')), { name: label.slice(0, 100) || 'Saved version', by: uid, author, at: serverTimestamp(), content, layout: JSON.stringify(live.current.layout) });
    dirty.current = JSON.stringify(editor.getJSON()) !== content;
  };
  useEffect(() => { dirty.current = true; }, [layout]);
  useEffect(() => {
    if (!editor || !enabled) return;
    const update = () => { dirty.current = true; };
    editor.on('update', update);
    const timer = window.setInterval(() => {
      if (dirty.current && live.current.canEdit && live.current.synced) void save('Automatic version').catch(() => {});
    }, 5 * 60_000);
    return () => { editor.off('update', update); window.clearInterval(timer); };
  }, [editor, enabled, docKey]);
  const run = async (action: () => Promise<void>) => {
    setBusy(true); setError('');
    try { await action(); } catch (e) { console.error(e); setError(e instanceof Told ? e.message : 'We couldn’t do that just now. Check your connection and try again. Your document is as it was.'); } finally { setBusy(false); }
  };
  const restore = (v: Version) => run(async () => {
    if (!editor || !canEdit) return;
    const content = JSON.parse(v.content) as JSONContent;
    editor.schema.nodeFromJSON(content).check();
    if (!(await ask(`Restore “${v.name}”? The document changes for everyone it’s shared with. What it says now is kept in the list first, so you can go back to it.`, { ok: 'Restore' }))) return;
    await save('Before restoring ' + v.name);
    const undo = yUndoPluginKey.getState(editor.state)?.undoManager;
    undo?.stopCapturing();
    editor.commands.setContent(content);
    setLayout(JSON.parse(v.layout) as Layout);
    undo?.stopCapturing();
  });
  return {
    open: () => setOpen(true),
    close: () => setOpen(false),
    isOpen: open,
    panel: open && <section className="document-find document-history" role="dialog" aria-label="Version history" onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}>
      <div className="document-find-heading"><strong>Version history</strong><button type="button" className="win-x" aria-label="Close version history" data-tip="Close" onClick={() => setOpen(false)}><WinCloseIcon /></button></div>
      <p className="hint">While you write, a version is kept every five minutes. The latest 50 are here.</p>
      {canEdit && <form onSubmit={(e) => { e.preventDefault(); void run(async () => { await save(name || 'Named version'); setName(''); }); }}><label>Version name<input value={name} maxLength={100} onChange={(e) => setName(e.target.value)} /></label><button type="submit" disabled={busy || !synced}>Save version</button></form>}
      {error && <p role="alert">{error}</p>}
      {!versions.length && <p>No versions yet. The first one appears here a few minutes after you start writing.</p>}
      <ol className="document-version-list">{versions.map((v) => <li key={v.id}><strong>{v.name}</strong><small>{when(v.at)} · {v.author}</small><details><summary><Chevron side />Look at the words</summary><pre>{(() => { try { return preview(JSON.parse(v.content)); } catch { return 'We couldn’t show the words of this version.'; } })()}</pre></details>{canEdit && <button type="button" disabled={busy} onClick={() => void restore(v)}>Restore this version</button>}</li>)}</ol>
    </section>,
  };
}
