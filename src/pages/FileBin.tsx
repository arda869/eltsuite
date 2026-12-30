import { rowsWillMove } from '../lib/rowMotion';
import { useState } from 'react';
import { archiveRestore, formatBytes, requestArchivePurge, type ArchiveItem } from '../lib/archive';
import { requestDocPurge, restoreSharedDoc, type SharedDoc } from '../lib/sharedDocs';
import { ask, tell } from '../lib/ask';
import { FileIcon, type FileKind } from '../components/FileIcon';
import { MoreButton } from '../components/MoreButton';
import { RowSwipe, usePhone } from '../components/phone';

// Where a restored file goes back to.
const place = (folder?: string) => ['My Files', ...(folder ?? '').split('/').filter(Boolean)].join(' › ');

export function FileBin({ uid, docs, items, label = 'Recycle bin' }: { uid: string; docs: SharedDoc[]; items: ArchiveItem[]; label?: string }) {
  const [busy, setBusy] = useState(false), phone = usePhone();
  const rows = [
    ...docs.filter((d) => d.deletedAt && !d.purgeRequestedAt).map((d) => ({ id: d.id, name: d.title, kind: d.kind as FileKind, size: d.size || 0, from: d.folder ? 'a shared folder' : place(d.path), at: d.deletedAt!, restore: () => restoreSharedDoc(d), purge: () => requestDocPurge(d.id) })),
    ...items.filter((i) => i.deletedAt && !i.purgeRequestedAt).map((i) => ({ id: 'a:' + i.id, name: i.name, kind: i.kind as FileKind, size: i.size || 0, from: place(i.folder), at: i.deletedAt!, restore: () => archiveRestore(uid, i), purge: () => requestArchivePurge(uid, i.id) })),
  ].sort((a, b) => b.at - a.at);
  const run = async (fn: () => Promise<unknown>) => { setBusy(true); rowsWillMove('.file-bin-list > li'); try { await fn(); } catch (e) { void tell(e instanceof Error ? e.message : 'We couldn’t change the recycle bin. Try again.'); } finally { setBusy(false); } };
  const purge = (r: (typeof rows)[number]) => void ask(`Permanently delete “${r.name}”? You can’t undo this.`, { ok: 'Delete permanently', danger: true }).then((ok) => { if (ok) return run(r.purge); });
  const empty = async () => {
    if (!(await ask(`Permanently delete ${rows.length} ${rows.length === 1 ? 'file' : 'files'}? You can’t undo this.`, { ok: 'Empty recycle bin', danger: true }))) return;
    await run(async () => { for (const r of rows) await r.purge(); });
  };
  return <>
    <div className="ma-head"><div className="ma-head-text"><h1 className="page-title">{label}</h1><p className="hint">Files stay here for 30 days, then we delete them for good. Until then they still use your space.</p></div><button className="btn danger" disabled={busy || !rows.length} onClick={() => void empty()}>Empty recycle bin</button></div>
    {!rows.length ? <div className="ma-empty"><strong>Your recycle bin is empty</strong><span className="hint">Files you delete stay here for 30 days, so you can restore them.</span></div> : <div className="ma-swipes">{phone && <RowSwipe />}<ul className="file-bin-list">{rows.map((r) => <li key={r.id} data-menu-row={phone || undefined}><FileIcon kind={r.kind} size={28} /><span className="file-bin-title"><b>{r.name}</b><span className="hint">{formatBytes(r.size)} · From {r.from} · {Math.max(0, 30 - Math.floor((Date.now() - r.at) / 864e5))} days left</span></span><button className="btn small-btn" disabled={busy} onClick={() => void run(r.restore)}>Restore</button>{phone
      ? <MoreButton label={`More for ${r.name}`} disabled={busy} items={() => [{ label: 'Restore', icon: 'undo', onClick: () => void run(r.restore) }, 'sep', { label: 'Delete permanently', icon: 'trash', swipe: 'Delete', danger: true, onClick: () => purge(r) }]} />
      : <button className="btn small-btn danger" disabled={busy} aria-label={`Permanently delete ${r.name}`} onClick={() => purge(r)}>Delete permanently</button>}</li>)}</ul></div>}
  </>;
}
