import { useState } from 'react';
import { leafOf } from '../lib/archive';
import { makeFolder } from '../lib/newFolder';
import { Window } from './Window';
import { DestinationPicker } from './WorkWindows';

// Move to a folder of My Files: one window, for My Files and for the File menu of an open file.
export function MoveDialog({ uid, folders, names, count, from, onClose, onMove }: { uid: string; folders: string[]; names: string[]; count: number; from: string | null; onClose: () => void; onMove: (to: string) => void }) {
  const [to,setTo] = useState(from ?? ''), [error,setError] = useState('');
  const [made,setMade] = useState<string[]>([]);
  const all = [...new Set([...folders,...made])].sort();
  const create = async () => {
    setError('');
    try {
      const path = await makeFolder(uid, all, to);
      if (path) { setMade(current => [...current,path]); setTo(path); }
    } catch { setError('We couldn’t make the folder. Check your connection and try again.'); }
  };
  return <Window title={count === 1 ? 'Move to a folder' : `Move ${count} items to a folder`} label="Move" onClose={onClose} size="md" steady className="wn-dest ma-move-win"
    head={<>{names.slice(0,3).map((n, i) => <span key={i} className="wn-chip ma-move-chip">{n}</span>)}{names.length > 3 && <span className="wn-chip ma-move-chip">and {names.length - 3} more</span>}</>}
    note={<>Move to <b>My Files{to ? ` / ${to}` : ''}</b></>}
    actions={<><button type="button" className="btn" onClick={onClose}>Cancel</button><button type="button" className="btn primary" disabled={from !== null && to === from} onClick={() => onMove(to)}>Move here</button></>}>
    <DestinationPicker label="Folders" items={[{id:'',label:'My Files',detail:'My Files',icon:'archive'},...all.map(folder => ({id:folder,label:leafOf(folder),detail:'My Files / ' + folder,icon:'folder'}))]} selected={to} onSelect={setTo} breadcrumbs={<>My Files{to ? ' / ' + to : ''}</>} onNewFolder={() => void create()}/>
    {error && <p className="error" role="alert">{error}</p>}
  </Window>;
}
