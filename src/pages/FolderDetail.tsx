import { tapWords } from '../lib/tapWords';
import { Fragment } from 'react';
import { FolderIcon } from '../components/FileIcon';
import { UiIcon } from '../components/UiIcon';
import { formatBytes, leafOf, type ArchiveItem } from '../lib/archive';
import type { LibTask } from '../lib/libtasks';

// My Files' pane on the right for a chosen folder. Apart from the task's (LibraryParts.tsx), which needs the task editor.

export const ChainIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true">
    <path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" />
    <path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" />
  </svg>
);

export function FolderDetail({ path, items, tasks, folders, onOpen, onRename, onDownload, onDelete, onClose, here, locked, extra = [] }: { path: string; items: ArchiveItem[]; tasks: LibTask[]; folders: string[]; onOpen: () => void; onRename: () => void; onDownload: () => void; onDelete: () => void; onClose: () => void; here?: boolean; locked?: boolean; extra?: [string, number][] }) {
  const size = items.reduce((s, i) => s + (i.size || 0), 0);
  const by = (k: string) => items.filter((i) => i.kind === k).length;
  const rows: [string, number][] = [
    ['Pictures', by('image')],
    ['Recordings', by('audio')],
    ['Videos', by('video')],
    ['Tasks', tasks.length],
    ...extra,
    ['Folders', folders.length],
  ];
  const name = path ? leafOf(path) : 'My Files';
  return (
    <aside className="ma-detail" aria-label={name}>
      <div className="ma-detail-head">
        <span className="pop-type">{here ? 'You’re in' : 'Folder'}</span>
        <button type="button" className="ma-x big" onClick={onClose} aria-label="Close">
          ×
        </button>
      </div>
      <div className="lt-folder" onDoubleClick={here ? undefined : onOpen}>
        <FolderIcon size={64} locked={locked} />
        <b>{name}</b>
        <span className="hint">{!path ? 'Everything you keep' : path.includes('/') ? 'My Files › ' + path.split('/').slice(0, -1).join(' › ') : 'In My Files'}</span>
        {locked && <span className="hint">This folder follows your class. To move or rename a lesson, do it in the class.</span>}
      </div>
      <span className="ma-detail-acts">
        {!here && (
          <button type="button" className="btn small-btn primary" onClick={onOpen}>
            Open
          </button>
        )}
        {path && (
          <button type="button" className="btn small-btn" onClick={onRename}>
            <UiIcon name="edit" size={14} /> Rename
          </button>
        )}
        <button type="button" className="btn small-btn" onClick={onDownload} disabled={!items.length && !tasks.length}>
          <UiIcon name="import" size={14} /> Download
        </button>
      </span>
      <dl className="ma-facts">
        {rows.map(([l, n]) => (
          <Fragment key={l}>
            <dt>{l}</dt>
            <dd>{n}</dd>
          </Fragment>
        ))}
        <dt>Space</dt>
        <dd>{formatBytes(size)}</dd>
      </dl>
      {path && !locked && (
        <button type="button" className="btn link ma-remove" onClick={onDelete}>
          <UiIcon name="trash" size={14} /> Delete the folder
        </button>
      )}
      {here && <span className="hint ma-here-tip">{tapWords('Click a file to see more about it here. Double-click opens it.')}</span>}
    </aside>
  );
}
