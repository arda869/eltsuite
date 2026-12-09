import { useMemo, useState } from 'react';
import { useLibTasks, type LibTask } from '../lib/libtasks';
import { FileIcon } from './FileIcon';
import { AddWindow } from './AddWindow';
import { NSelect } from './Select';
import './work-windows.css';

export function LibraryPicker({ uid, onPick, onPickMany, onClose }: { uid: string; onPick?: (task: LibTask) => void | Promise<void>; onPickMany?: (tasks: LibTask[]) => void | Promise<void>; onClose: () => void }) {
  const list = useLibTasks(uid);
  const [q, setQ] = useState(''), [folder, setFolder] = useState(''), [kind, setKind] = useState('');
  const [picked, setPicked] = useState<string[]>([]), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const folders = useMemo(() => [...new Set((list ?? []).map(task => task.folder).filter(Boolean))].sort(), [list]);
  const kinds = useMemo(() => [...new Set((list ?? []).flatMap(task => task.kinds ?? []))].sort(), [list]);
  const shown = (list ?? []).filter(task => (!folder || task.folder === folder) && (!kind || task.kinds?.includes(kind)) && `${task.title} ${task.instructions}`.toLocaleLowerCase().includes(q.trim().toLocaleLowerCase())).sort((a, b) => b.updatedAt - a.updatedAt);
  const add = async () => {
    const tasks = (list ?? []).filter(task => picked.includes(task.id));
    if (!tasks.length || busy) return;
    setBusy(true); setError('');
    try { if (onPickMany) await onPickMany(tasks); else if (onPick) await onPick(tasks[0]); } catch (e) { setError(e instanceof Error ? e.message : 'Could not add the task. Try again.'); } finally { setBusy(false); }
  };
  return <AddWindow title="Library" sources={[{k:'library',label:'Resource library',icon:'books',about:'Choose tasks to add to this lesson.'}]} source="library" onSource={() => {}} onClose={() => !busy && onClose()} status={error || `${shown.length} ${shown.length === 1 ? 'task' : 'tasks'} · ${picked.length} selected`} options={<div className="library-options"><span className="hint">Added tasks stay linked to your library. You can break the link later.</span><button type="button" className="btn" disabled={busy} onClick={onClose}>Cancel</button><button type="button" className="btn primary" disabled={!picked.length || busy} onClick={() => void add()}>{busy ? 'Adding…' : `Add ${picked.length || ''} ${picked.length === 1 ? 'task' : 'tasks'}`}</button></div>}>
    <div className="library-toolbar"><input aria-label="Search tasks" className="ma-search" type="search" value={q} placeholder="Search tasks" onChange={e => setQ(e.target.value)}/>{folders.length > 0 && <NSelect aria-label="Folder" value={folder} onChange={e => setFolder(e.target.value)}><option value="">All folders</option>{folders.map(f => <option key={f} value={f}>{f}</option>)}</NSelect>}{kinds.length > 0 && <NSelect aria-label="Task type" value={kind} onChange={e => setKind(e.target.value)}><option value="">All types</option>{kinds.map(k => <option key={k} value={k}>{k.replace(/([a-z])([A-Z])/g, '$1 $2')}</option>)}</NSelect>}</div>
    <div className="library-task-list">{list === null ? <p className="hint" role="status">Opening the library…</p> : shown.length === 0 ? <p className="hint">{list.length ? 'Nothing matches. Try another search.' : 'No tasks in your library yet. Save a task to the library to use it again.'}</p> : shown.map(task => <button type="button" className="library-task-row" key={task.id} aria-pressed={picked.includes(task.id)} disabled={busy} onClick={() => setPicked(current => current.includes(task.id) ? current.filter(id => id !== task.id) : onPickMany ? [...current,task.id] : [task.id])}><FileIcon kind="task" size={28} label={false}/><span><strong>{task.title}</strong><small>{task.instructions.slice(0,120) || 'No instructions'}</small><small>{[task.folder, task.uses.length ? `Used in ${task.uses.length} ${task.uses.length === 1 ? 'lesson' : 'lessons'}` : 'Not used yet'].filter(Boolean).join(' · ')}</small></span><span aria-hidden="true">{picked.includes(task.id) ? '✓' : '+'}</span></button>)}</div>
  </AddWindow>;
}
