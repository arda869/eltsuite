import './document-history.css';
import './doc-sheet.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Editor, JSONContent } from '@tiptap/react';
import { onValue, push, set, serverTimestamp, query, limitToLast } from 'firebase/database';
import { ySyncPluginKey, yUndoPluginKey } from 'y-prosemirror';
import type { Transaction } from '@tiptap/pm/state';
import { collabRef } from './provider';
import { ask, askText } from '../lib/ask';
import { showUndo } from '../components/UndoToast';
import { WinCloseIcon } from '../components/Window';
import { MoreButton } from '../components/MoreButton';
import { PhoneMain } from '../components/phone/PhoneMain';
import { PhoneSheet } from '../components/phone/PhoneSheet';
import { UiIcon } from '../components/UiIcon';
import { useBackCloses } from '../lib/touch';
import { usePhone } from '../lib/useMedia';
import type { Layout } from './documentLayout';
import { compareDocs } from './word/compare';
import { addTab, readTabs, type DocTab } from './tabs';
import { blankText, keepFirst, packVersion, putTabText, readVersion, sameText, tabText } from './versions';
import type * as Y from 'yjs';

type Version = { id: string; name: string; by: string; author: string; at: number; content: string; layout: string; /** The tab it is of. Older versions don’t say. */ tab?: string; tabTitle?: string };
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
const parsed = (v: Version): ShownVersion | null => { try { return { id: v.id, content: readVersion(v.content), layout: JSON.parse(v.layout) as Layout }; } catch { return null; } };

export function useDocumentHistory(editor: Editor | null, docKey: string, uid: string, author: string, layout: Layout, setLayout: (l: Layout) => void, enabled: boolean, canEdit: boolean, synced: boolean, doc: Y.Doc, tab: string, tabs: DocTab[], openTab: (id: string) => void, /** Somebody else is in the document now. */ others: () => boolean) {
  const [open, setOpen] = useState(false);
  const [versions, setVersions] = useState<Version[]>([]), known = useRef<Version[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [at, setAt] = useState('');
  const [marked, setMarked] = useState(true);
  const [tooLong, setTooLong] = useState(false);
  // The tabs written in since a version of them was kept.
  const dirty = useRef(new Set<string>());
  // The tabs this person has changed since they opened the document, and what waits for the versions to be read.
  const wrote = useRef(new Set<string>()), waiting = useRef<(() => void)[]>([]);
  const list = useRef<HTMLDivElement>(null);
  const live = useRef({ layout, canEdit, synced, editor, tab, others });
  live.current = { layout, canEdit, synced, editor, tab, others };
  const nameOf = (id?: string) => tabs.find((t) => t.id === id)?.title;
  const close = () => { setOpen(false); setAt(''); };
  useEffect(() => {
    if (!enabled) return;
    return onValue(query(collabRef(docKey, 'versions'), limitToLast(50)), (snap) => {
      const all = (snap.val() ?? {}) as Record<string, Omit<Version, 'id'>>;
      setVersions((known.current = Object.entries(all).map(([id, v]) => ({ ...v, id })).sort((a, b) => b.at - a.at).slice(0, 50)));
      waiting.current.splice(0).forEach((f) => f());
    }, () => setError('We couldn’t open the version history. Try again.'));
  }, [docKey, enabled]);
  const textOf = (id: string) => { const l = live.current; if (id === l.tab && l.editor && !l.editor.isDestroyed) return l.editor.getJSON(); const json = tabText(doc, id); try { return l.editor ? l.editor.schema.nodeFromJSON(json).toJSON() as JSONContent : json; } catch { return json; } };
  const save = async (label: string, id = tab, content = JSON.stringify(textOf(id))) => {
    if (!live.current.editor || !live.current.canEdit || !live.current.synced) throw new Told('We’re still opening the document. Wait a moment, then try again.');
    const kept = packVersion(content);
    setTooLong(kept === null);
    if (kept === null) throw new Told('This tab is too long, so we can’t save a version. Download a copy, or move part of it to another document.');
    const title = readTabs(doc).find((t) => t.id === id)?.title ?? '';
    await set(push(collabRef(docKey, 'versions')), { name: label.slice(0, 100) || AUTO, by: uid, author, at: serverTimestamp(), content: kept, layout: JSON.stringify(live.current.layout), tab: id, tabTitle: title });
    if (JSON.stringify(textOf(id)) === content) dirty.current.delete(id);
  };
  const latest = (id: string) => known.current?.find((v) => (v.tab ?? 'default') === id);
  // The text as it was left last time is always in the list: kept as they leave, and, should that not have happened (the
  // window was closed, or the connection was gone), before the first change of the next visit.
  useEffect(() => {
    if (!editor || !enabled) return;
    const first = ({ transaction: t }: { transaction: Transaction }) => {
      if (!t.docChanged || t.getMeta('collab-ok') || wrote.current.has(tab) || !live.current.synced || !live.current.canEdit || (t.getMeta(ySyncPluginKey) as { isChangeOrigin?: boolean } | undefined)?.isChangeOrigin) return;
      wrote.current.add(tab);
      const was = JSON.stringify(t.before.toJSON()), look = () => { if (keepFirst(was, latest(tab), live.current.others())) void save('Before new changes', tab, was).catch(() => {}); };
      if (known.current) look(); else waiting.current.push(look);
    };
    editor.on('transaction', first);
    return () => { editor.off('transaction', first); };
  }, [editor, enabled, docKey, tab]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!enabled) return;
    const leave = () => {
      const now = new Set(readTabs(doc).map((t) => t.id));
      for (const id of wrote.current) if (now.has(id)) { const text = textOf(id), json = JSON.stringify(text); if (!blankText(text) && !sameText(latest(id)?.content, json)) void save(AUTO, id, json).catch(() => {}); }
    };
    window.addEventListener('pagehide', leave);
    return () => { window.removeEventListener('pagehide', leave); leave(); wrote.current.clear(); waiting.current.length = 0; known.current = null; };
  }, [docKey, doc, enabled]); // eslint-disable-line react-hooks/exhaustive-deps
  /** Whether a version of this tab can be kept now. */
  const canKeep = (id: string) => live.current.canEdit && live.current.synced && packVersion(JSON.stringify(textOf(id))) !== null;
  useEffect(() => { dirty.current.add(live.current.tab); }, [layout]);
  useEffect(() => {
    if (!editor || !enabled) return;
    const update = () => { dirty.current.add(tab); };
    editor.on('update', update);
    return () => { editor.off('update', update); };
  }, [editor, enabled, docKey, tab]);
  useEffect(() => {
    if (!enabled) return;
    const timer = window.setInterval(() => {
      if (!live.current.canEdit || !live.current.synced) return;
      const now = new Set(readTabs(doc).map((t) => t.id));
      for (const id of [...dirty.current]) if (now.has(id)) void save(AUTO, id).catch(() => {}); else dirty.current.delete(id);
    }, 5 * 60_000);
    return () => window.clearInterval(timer);
  }, [enabled, docKey, doc]); // eslint-disable-line react-hooks/exhaustive-deps
  // Esc puts the document back on the page, then closes the list.
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => { if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('.wn-back, .ctx-menu')) return; e.preventDefault(); if (at) setAt(''); else close(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [open, at]);
  const run = async (action: () => Promise<void>) => {
    setBusy(true); setError('');
    try { await action(); } catch (e) { console.error(e); setError(e instanceof Told ? e.message : 'Something went wrong. Check your connection and try again. Your document is safe.'); } finally { setBusy(false); }
  };
  const put = (id: string, content: JSONContent, look: Layout) => {
    const e = live.current.editor;
    if (!e) return;
    if (id !== live.current.tab || e.isDestroyed) { putTabText(doc, id, e.schema, content); setLayout(look); return; }
    const undo = yUndoPluginKey.getState(e.state)?.undoManager;
    undo?.stopCapturing();
    e.commands.setContent(content);
    setLayout(look);
    undo?.stopCapturing();
  };
  const restore = (v: Version) => run(async () => {
    const old = parsed(v);
    if (!editor || !canEdit || !old) return;
    editor.schema.nodeFromJSON(old.content).check();
    const when = `${dayName(v.at).replace(/^(To|Ye)/, (x) => x.toLowerCase())} at ${clock(v.at)}`;
    // Its tab has been removed since: the text comes back in a tab of its own, and nothing is replaced.
    if (v.tab && !readTabs(doc).some((t) => t.id === v.tab)) {
      const title = v.tabTitle || 'Earlier version';
      if (!(await ask(`Restore “${title}” from ${when}? That tab was deleted, so we’ll put its text in a new tab. The rest of the document stays as it is.`, { ok: 'Restore the text' }))) return;
      const id = addTab(doc, title, tab);
      putTabText(doc, id, editor.schema, old.content);
      setAt('');
      openTab(id);
      return;
    }
    // An older version doesn’t say which tab it is of: it goes where the teacher is, and the question says so.
    const id = v.tab ?? tab, several = readTabs(doc).length > 1;
    const what = several ? `Restoring replaces the text of the tab “${nameOf(id)}” for everyone who can open the document. Your other tabs keep their text. The current text stays in this list.${v.tab ? '' : ' We don’t know which tab this version belongs to, so check that you have the right one open.'}` : 'Restoring changes the document for everyone who can open it. The current text is kept in this list.';
    if (!(await ask(`Restore the version from ${when}? ${what}`, { ok: 'Restore' }))) return;
    await save(`Before you restored ${clock(v.at)}`, id);
    const now = textOf(id), look = live.current.layout;
    put(id, old.content, old.layout);
    setAt('');
    showUndo('The earlier version is back.', async () => put(id, now, look));
  });
  const name = async (v?: Version) => {
    const label = await askText(v ? 'What do you want to call this version?' : 'Name the current version', v ? named(v) : '', { ok: v ? 'Save the name' : 'Save version' });
    if (label === null) return;
    await run(async () => { if (v) await set(collabRef(docKey, `versions/${v.id}/name`), label.trim().slice(0, 100) || AUTO); else await save(label.trim()); });
  };
  const cur = versions.find((v) => v.id === at) ?? null;
  // The one kept before it, of the same tab.
  const before = cur ? versions.slice(versions.indexOf(cur) + 1).find((v) => v.tab === cur.tab) ?? null : null;
  const of = (v: Version) => { const t = v.tab ? nameOf(v.tab) ?? (v.tabTitle ? `${v.tabTitle} (removed)` : '') : ''; return t && (tabs.length > 1 || !nameOf(v.tab)) ? `${t} · ` : ''; };
  const pick = (v: Version) => { setAt(v.id); if (v.tab && v.tab !== tab && nameOf(v.tab)) openTab(v.tab); };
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
  // On a phone the list is a sheet. The version chosen takes the whole screen, and Back brings the list again.
  const phone = usePhone();
  useBackCloses(phone && open && !!at, () => setAt(''));
  const rows = <div className="dh-list" ref={list} onKeyDown={move}>
        <div className={'dh-row' + (at ? '' : ' on')}>
          <button type="button" className="dh-pick" aria-pressed={!at} onClick={() => setAt('')}><b>Now</b><small>Current version</small></button>
          {canEdit && <button type="button" className="btn small-btn dh-keep" disabled={busy || !synced} onClick={() => void name()}>Save version</button>}
        </div>
        {days.map(([day, label]) => <section key={day} aria-label={label}>
          <h3>{label}</h3>
          {versions.filter((v) => dayOf(v.at) === day).map((v) => <div key={v.id} className={'dh-row' + (at === v.id ? ' on' : '')} data-menu-row>
            <button type="button" className="dh-pick" aria-pressed={at === v.id} onClick={() => pick(v)}>
              <b>{named(v) || clock(v.at)}</b><small>{named(v) ? clock(v.at) + ' · ' : ''}{of(v)}{v.author}</small>
            </button>
            {canEdit && <MoreButton label={`More for ${named(v) || clock(v.at)}`} items={() => [
              { label: named(v) ? 'Change the name…' : 'Name this version…', icon: 'rename', onClick: () => void name(v) },
              { label: 'Restore this version…', icon: 'history', onClick: () => void restore(v) },
            ]} />}
          </div>)}
        </section>)}
      </div>;
  const foot = tooLong ? 'This tab is now too long, so we can’t keep new versions. Download a copy, or move part of it to another document.' : versions.length ? 'We save a version every five minutes while you write, and one when you leave. The list shows the latest 50.' : 'No earlier versions yet. We save one every five minutes while you write, and one when you leave.';
  return {
    open: () => setOpen(true),
    close,
    canKeep,
    keep: save,
    isOpen: open,
    shown: open ? shown : null,
    /** No version of what is open can be kept: the page says so. */
    tooLong,
    /** Stands where the toolbar does while an earlier version is on the page. */
    bar: open && cur && shown && (phone ? <>
      <header className="dh-top pho-head" role="region" aria-label="The version on the page">
        <button type="button" className="pho-back" aria-label="Back to the version history" onClick={() => setAt('')}><UiIcon name="back" size={22} /></button>
        <span className="pho-names"><b>{named(cur) || `${dayName(cur.at)}, ${clock(cur.at)}`}</b><small>{named(cur) ? `${dayName(cur.at)}, ${clock(cur.at)} · ` : ''}{of(cur)}{cur.author}</small></span>
        {before && shown.changes > 0 && <button type="button" className="dh-what" aria-pressed={marked} onClick={() => setMarked(!marked)}>Show changes</button>}
      </header>
      {canEdit && !busy && <PhoneMain icon="history" label="Restore" onClick={() => void restore(cur)} />}
    </> : <div className="ne-bar cd-bar cd-pagebar single-toolbar dh-bar" role="region" aria-label="The version on the page">
      <span className="dh-bar-t"><b>{named(cur) || `${dayName(cur.at)}, ${clock(cur.at)}`}</b><small>{named(cur) ? `${dayName(cur.at)}, ${clock(cur.at)} · ` : ''}{of(cur)}{cur.author}</small></span>
      {before && <label className="dh-marks"><input type="checkbox" className="switch" checked={marked} onChange={(e) => setMarked(e.target.checked)} />Show what changed{shown.changes ? <em>{shown.changes}</em> : null}</label>}
      <button type="button" className="btn" onClick={() => setAt('')}>Back to the current version</button>
      {canEdit && <button type="button" className="btn primary" disabled={busy} onClick={() => void restore(cur)}>Restore this version</button>}
    </div>),
    panel: open && (phone ? !at && <PhoneSheet title="Version history" className="dh-sheet" onClose={close}>
      {error && <p className="error" role="alert">{error}</p>}
      {rows}
      <p className="dh-foot">{foot}</p>
    </PhoneSheet> : <section className="dh" role="dialog" aria-label="Version history">
      <header className="dh-h"><h2>Version history</h2><button type="button" className="win-x" aria-label="Close version history" data-tip="Close" onClick={close}><WinCloseIcon /></button></header>
      {error && <p className="error" role="alert">{error}</p>}
      {rows}
      <p className="dh-foot">{foot}</p>
    </section>),
  };
}
