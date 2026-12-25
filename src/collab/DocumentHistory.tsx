import './document-history.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Editor, JSONContent } from '@tiptap/react';
import { onValue, push, set, serverTimestamp, query, limitToLast } from 'firebase/database';
import { yUndoPluginKey } from 'y-prosemirror';
import { collabRef } from './provider';
import { ask, askText } from '../lib/ask';
import { showUndo } from '../components/UndoToast';
import { WinCloseIcon } from '../components/Window';
import { MoreButton } from '../components/MoreButton';
import type { Layout } from './documentLayout';
import { compareDocs } from './word/compare';

type Version = { id: string; name: string; by: string; author: string; at: number; content: string; layout: string };
/** An earlier version standing on the page in place of the document. */
export type ShownVersion = { id: string; content: JSONContent; layout: Layout };
// Something we can say to the teacher as it is.
class Told extends Error {}
const AUTO = 'Automatic version';
const named = (v: Version) => (v.name === AUTO ? '' : v.name);
const clock = (at: number) => new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const dayOf = (at: number) => { const d = new Date(at); d.setHours(0, 0, 0, 0); return d.getTime(); };
export const dayName = (at: number, now = Date.now()) => {
  const back = Math.round((dayOf(now) - dayOf(at)) / 864e5), d = new Date(at);
  if (back === 0) return 'Today';
  if (back === 1) return 'Yesterday';
  if (back > 1 && back < 7) return d.toLocaleDateString('en-GB', { weekday: 'long' });
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', ...(d.getFullYear() === new Date(now).getFullYear() ? {} : { year: 'numeric' }) });
};
const parsed = (v: Version): ShownVersion | null => { try { return { id: v.id, content: JSON.parse(v.content) as JSONContent, layout: JSON.parse(v.layout) as Layout }; } catch { return null; } };

export function useDocumentHistory(editor: Editor | null, docKey: string, uid: string, author: string, layout: Layout, setLayout: (l: Layout) => void, enabled: boolean, canEdit: boolean, synced: boolean) {
  const [open, setOpen] = useState(false);
  const [versions, setVersions] = useState<Version[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [at, setAt] = useState('');
  const [marked, setMarked] = useState(true);
  const dirty = useRef(false);
  const list = useRef<HTMLDivElement>(null);
  const live = useRef({ layout, canEdit, synced });
  live.current = { layout, canEdit, synced };
  const close = () => { setOpen(false); setAt(''); };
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
    await set(push(collabRef(docKey, 'versions')), { name: label.slice(0, 100) || AUTO, by: uid, author, at: serverTimestamp(), content, layout: JSON.stringify(live.current.layout) });
    dirty.current = JSON.stringify(editor.getJSON()) !== content;
  };
  useEffect(() => { dirty.current = true; }, [layout]);
  useEffect(() => {
    if (!editor || !enabled) return;
    const update = () => { dirty.current = true; };
    editor.on('update', update);
    const timer = window.setInterval(() => {
      if (dirty.current && live.current.canEdit && live.current.synced) void save(AUTO).catch(() => {});
    }, 5 * 60_000);
    return () => { editor.off('update', update); window.clearInterval(timer); };
  }, [editor, enabled, docKey]);
  // Esc puts the document back on the page, then closes the list.
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => { if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('.wn-back, .ctx-menu')) return; e.preventDefault(); if (at) setAt(''); else close(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [open, at]);
  const run = async (action: () => Promise<void>) => {
    setBusy(true); setError('');
    try { await action(); } catch (e) { console.error(e); setError(e instanceof Told ? e.message : 'We couldn’t do that just now. Check your connection and try again. Your document is as it was.'); } finally { setBusy(false); }
  };
  const put = (content: JSONContent, look: Layout) => {
    const undo = yUndoPluginKey.getState(editor!.state)?.undoManager;
    undo?.stopCapturing();
    editor!.commands.setContent(content);
    setLayout(look);
    undo?.stopCapturing();
  };
  const restore = (v: Version) => run(async () => {
    const old = parsed(v);
    if (!editor || !canEdit || !old) return;
    editor.schema.nodeFromJSON(old.content).check();
    if (!(await ask(`Restore the version from ${dayName(v.at).replace(/^(To|Ye)/, (x) => x.toLowerCase())} at ${clock(v.at)}? The document changes for everyone it’s shared with. What it says now is kept in this list.`, { ok: 'Restore' }))) return;
    await save(`Before you restored ${clock(v.at)}`);
    const now = editor.getJSON(), look = live.current.layout;
    put(old.content, old.layout);
    setAt('');
    showUndo('The earlier version is back.', async () => put(now, look));
  });
  const name = async (v?: Version) => {
    const label = await askText(v ? 'What do you want to call this version?' : 'What do you want to call the document as it is now?', v ? named(v) : '', { ok: v ? 'Save the name' : 'Save version' });
    if (label === null) return;
    await run(async () => { if (v) await set(collabRef(docKey, `versions/${v.id}/name`), label.trim().slice(0, 100) || AUTO); else await save(label.trim()); });
  };
  const cur = versions.find((v) => v.id === at) ?? null;
  const before = cur ? versions[versions.indexOf(cur) + 1] ?? null : null;
  // What this version changed, beside the one kept before it.
  const shown = useMemo<(ShownVersion & { changes: number }) | null>(() => {
    const v = cur && parsed(cur), b = before && parsed(before);
    if (!v) return null;
    if (!b) return { ...v, changes: 0 };
    try { const c = compareDocs(b.content, v.content, { by: cur.by, name: cur.author, color: '#2f5db3' }); return { ...v, content: marked ? c.doc : v.content, changes: c.added + c.removed }; } catch { return { ...v, changes: 0 }; }
  }, [cur?.id, before?.id, marked, versions]);
  // The page moves to the first thing that changed.
  useEffect(() => { if (!shown) return; const id = window.setTimeout(() => (document.querySelector('.cd-view [data-was]') ?? document.querySelector('.cd-view'))?.scrollIntoView({ block: 'center' }), 60); return () => window.clearTimeout(id); }, [shown?.id]);
  const days = [...new Map(versions.map((v) => [dayOf(v.at), dayName(v.at)])).entries()];
  const move = (e: React.KeyboardEvent) => {
    const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    const all = [...(list.current?.querySelectorAll<HTMLButtonElement>('.dh-pick') ?? [])], i = all.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0) return;
    e.preventDefault();
    all[i + step]?.focus(); all[i + step]?.click();
  };
  return {
    open: () => setOpen(true),
    close,
    isOpen: open,
    shown: open ? shown : null,
    /** Stands where the toolbar does while an earlier version is on the page. */
    bar: open && cur && shown && <div className="ne-bar cd-bar cd-pagebar single-toolbar dh-bar" role="region" aria-label="The version on the page">
      <span className="dh-bar-t"><b>{named(cur) || `${dayName(cur.at)}, ${clock(cur.at)}`}</b><small>{named(cur) ? `${dayName(cur.at)}, ${clock(cur.at)} · ` : ''}{cur.author}</small></span>
      {before && <label className="dh-marks"><input type="checkbox" className="switch" checked={marked} onChange={(e) => setMarked(e.target.checked)} />Show what changed{shown.changes ? <em>{shown.changes}</em> : null}</label>}
      <button type="button" className="btn" onClick={() => setAt('')}>Back to now</button>
      {canEdit && <button type="button" className="btn primary" disabled={busy} onClick={() => void restore(cur)}>Restore this version</button>}
    </div>,
    panel: open && <section className="dh" role="dialog" aria-label="Version history">
      <header className="dh-h"><h2>Version history</h2><button type="button" className="win-x" aria-label="Close version history" data-tip="Close" onClick={close}><WinCloseIcon /></button></header>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="dh-list" ref={list} onKeyDown={move}>
        <div className={'dh-row' + (at ? '' : ' on')}>
          <button type="button" className="dh-pick" aria-pressed={!at} onClick={() => setAt('')}><b>Now</b><small>The document as it is</small></button>
          {canEdit && <button type="button" className="btn small-btn dh-keep" disabled={busy || !synced} onClick={() => void name()}>Save version</button>}
        </div>
        {days.map(([day, label]) => <section key={day} aria-label={label}>
          <h3>{label}</h3>
          {versions.filter((v) => dayOf(v.at) === day).map((v) => <div key={v.id} className={'dh-row' + (at === v.id ? ' on' : '')} data-menu-row>
            <button type="button" className="dh-pick" aria-pressed={at === v.id} onClick={() => setAt(v.id)}>
              <b>{named(v) || clock(v.at)}</b><small>{named(v) ? clock(v.at) + ' · ' : ''}{v.author}</small>
            </button>
            {canEdit && <MoreButton label={`More for ${named(v) || clock(v.at)}`} items={() => [
              { label: named(v) ? 'Change the name…' : 'Name this version…', icon: 'rename', onClick: () => void name(v) },
              { label: 'Restore this version…', icon: 'history', onClick: () => void restore(v) },
            ]} />}
          </div>)}
        </section>)}
      </div>
      <p className="dh-foot">{versions.length ? 'A version is kept every five minutes while you write. The latest 50 stay.' : 'No earlier versions yet. One is kept every five minutes while you write.'}</p>
    </section>,
  };
}
