import { rowsWillMove } from '../lib/rowMotion';
import { useState } from 'react';
import { archiveRestore, formatBytes, requestArchivePurge, type ArchiveItem } from '../lib/archive';
import { requestDocPurge, restoreSharedDoc, type SharedDoc } from '../lib/sharedDocs';
import { ask, tell } from '../lib/ask';
import { FileIcon, type FileKind } from '../components/FileIcon';
import { MoreButton } from '../components/MoreButton';
import { RowSwipe, usePhone } from '../components/phone';
import { saidOr } from '../lib/saidOr';

// Where a restored file goes back to.
const place = (folder?: string) => ['My Files', ...(folder ?? '').split('/').filter(Boolean)].join(' › ');

export function FileBin({ uid, docs, items, label = 'Recently deleted' }: { uid: string; docs: SharedDoc[]; items: ArchiveItem[]; label?: string }) {
  const [busy, setBusy] = useState(false), phone = usePhone();
  const rows = [
    ...docs.filter((d) => d.deletedAt && !d.purgeRequestedAt).map((d) => ({ id: d.id, name: d.title, kind: d.kind as FileKind, size: d.size || 0, from: d.folder ? 'a shared folder' : place(d.path), at: d.deletedAt!, restore: () => restoreSharedDoc(d), purge: () => requestDocPurge(d.id) })),
    ...items.filter((i) => i.deletedAt && !i.purgeRequestedAt).map((i) => ({ id: 'a:' + i.id, name: i.name, kind: i.kind as FileKind, size: i.size || 0, from: place(i.folder), at: i.deletedAt!, restore: () => archiveRestore(uid, i), purge: () => requestArchivePurge(uid, i.id) })),
  ].sort((a, b) => b.at - a.at);
  const run = async (fn: () => Promise<unknown>) => { setBusy(true); rowsWillMove('.file-bin-list > li'); try { await fn(); } catch (e) { void tell(saidOr(e, 'We couldn’t change this list just now. Check your connection and try again.')); } finally { setBusy(false); } };
  const purge = (r: (typeof rows)[number]) => void ask(`Delete “${r.name}” for good? You can’t undo this.`, { ok: 'Delete for good', danger: true }).then((ok) => { if (ok) return run(r.purge); });
  const empty = async () => {
    if (!(await ask(`Delete ${rows.length === 1 ? 'the file' : `all ${rows.length} files`} here for good? You can’t undo this.`, { ok: 'Delete for good', danger: true }))) return;
    await run(async () => { for (const r of rows) await r.purge(); });
  };
  return <>
    <div className="ma-head"><div className="ma-head-text"><h1 className="page-title">{label}</h1><p className="hint">Files stay here for 30 days, then we delete them for good. Until then they still use your space.{label === 'Recently deleted' && ' A lesson you deleted in a class is in that class: open the class, then Recently deleted.'}</p></div><button className="btn danger" disabled={busy || !rows.length} onClick={() => void empty()}>Delete all for good</button></div>
    {!rows.length ? <div className="ma-empty"><strong>Nothing here</strong><span className="hint">Files you delete stay here for 30 days, so you can restore them.</span></div> : <div className="ma-swipes">{phone && <RowSwipe />}<ul className="file-bin-list">{rows.map((r) => <li key={r.id} data-menu-row={phone || undefined}><FileIcon kind={r.kind} size={28} /><span className="file-bin-title"><b>{r.name}</b><span className="hint">{formatBytes(r.size)} · From {r.from} · {Math.max(0, 30 - Math.floor((Date.now() - r.at) / 864e5))} days left</span></span><button className="btn small-btn" disabled={busy} onClick={() => void run(r.restore)}>Restore</button>{phone
      ? <MoreButton label={`More for ${r.name}`} disabled={busy} items={() => [{ label: 'Restore', icon: 'undo', onClick: () => void run(r.restore) }, 'sep', { label: 'Delete for good', icon: 'trash', swipe: 'Delete', danger: true, onClick: () => purge(r) }]} />
      : <button className="btn small-btn danger" disabled={busy} aria-label={`Delete ${r.name} for good`} onClick={() => purge(r)}>Delete for good</button>}</li>)}</ul></div>}
  </>;
}
