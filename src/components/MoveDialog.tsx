import { useState } from 'react';
import { leafOf } from '../lib/archive';
import { makeFolder } from '../lib/newFolder';
import { Window } from './Window';
import { DestinationPicker } from './WorkWindows';
import { whoWillSee } from '../lib/folderAccess';
import { canAddTo, useFolders, type DocKind, type SharedFolder } from '../lib/sharedDocs';

const SHARED = 'shared:';
// Move to a folder of My Files, or to a shared folder: one window, for My Files and for the File menu of an open file.
export function MoveDialog({ uid, folders, names, count, from, kinds, onClose, onMove, onShare }: { /** What kinds of file they are. null: something among them can't be in a shared folder. */ kinds: DocKind[] | null; onShare: (to: SharedFolder) => void; uid: string; folders: string[]; names: string[]; count: number; from: string | null; onClose: () => void; onMove: (to: string) => void }) {
  const [to,setTo] = useState(from ?? ''), [error,setError] = useState('');
  const [made,setMade] = useState<string[]>([]);
  const all = [...new Set([...folders,...made])].sort();
  const { mine, withMe } = useFolders(uid), shared = [...(mine ?? []), ...(withMe ?? [])].filter((f) => canAddTo(f, uid)).sort((a, b) => a.name.localeCompare(b.name));
  const into = to.startsWith(SHARED) ? shared.find((f) => SHARED + f.id === to) : undefined;
  const create = async () => {
    setError('');
    try {
      const path = await makeFolder(uid, all, into ? '' : to);
      if (path) { setMade(current => [...current,path]); setTo(path); }
    } catch { setError('We couldn’t make the folder. Check your connection and try again.'); }
  };
  return <Window title={count === 1 ? 'Move to a folder' : `Move ${count} items to a folder`} label="Move" onClose={onClose} size="md" steady className="wn-dest ma-move-win"
    head={<>{names.slice(0,3).map((n, i) => <span key={i} className="wn-chip ma-move-chip">{n}</span>)}{names.length > 3 && <span className="wn-chip ma-move-chip">and {names.length - 3} more</span>}</>}
    note={into ? <span aria-live="polite">{whoWillSee(into, kinds ?? [], uid)}</span> : <>Move to <b>My Files{to ? ` / ${to}` : ''}</b>{!kinds && shared.length > 0 && '. Pictures, sounds, videos and folders can’t move to a shared folder. Open the shared folder and upload them there.'}</>}
    actions={<><button type="button" className="btn" onClick={onClose}>Cancel</button><button type="button" className="btn primary" disabled={from !== null && to === from} onClick={() => (into ? onShare(into) : onMove(to))}>Move here</button></>}>
    <DestinationPicker label="Folders" items={[{id:'',label:'My Files',detail:'My Files',icon:'archive'},...all.map(folder => ({id:folder,label:leafOf(folder),detail:'My Files / ' + folder,icon:'folder'})),...(kinds ? shared : []).map(f => ({id:SHARED + f.id,label:f.name,detail:f.owner === uid ? 'Your shared folder' : `${f.ownerName}’s shared folder`,icon:'groups'}))]} selected={to} onSelect={setTo} breadcrumbs={into ? <>Shared / {into.name}</> : <>My Files{to ? ' / ' + to : ''}</>} onNewFolder={() => void create()}/>
    {error && <p className="error" role="alert">{error}</p>}
  </Window>;
}
