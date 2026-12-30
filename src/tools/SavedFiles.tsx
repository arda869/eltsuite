import { useEffect, useState } from 'react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { UiIcon } from '../components/UiIcon';
import { Window } from '../components/Window';
import { FigureCanvas } from '../figures/FigureCanvas';
import type { Figure } from '../figures/figures';
import { useAuth } from '../lib/auth';
import { db } from '../lib/firebase';
import type { SharedDoc } from '../lib/sharedDocs';
import { TOOL, talkOf, sayIn, toolMissing, writeOf, type ToolKind } from './model';
import '../feedback/feedback.css';
import './tools.css';

// One of the teacher's saved files, to use in a lesson or in another file: their own maps, charts, conversations and
// writing tasks. A copy is taken, so the file stays as it is.

type Kinds = ToolKind[];
export function useSavedFiles(kinds: SharedDoc['kind'][]): SharedDoc[] | null | 'error' {
  const { user } = useAuth();
  const [list, setList] = useState<SharedDoc[] | null | 'error'>(null);
  useEffect(() => {
    if (!user) return;
    let on = true;
    void getDocs(query(collection(db, 'sharedDocs'), where('owner', '==', user.uid))).then((s) => on && setList(s.docs.map((x) => ({ ...(x.data() as SharedDoc), id: x.id })).filter((x) => kinds.includes(x.kind) && !x.deletedAt)
      .sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0))), () => on && setList('error'));
    return () => void (on = false);
  }, [user?.uid, kinds.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  return list;
}
const things: Record<ToolKind, string> = { map: 'maps', chart: 'charts', talk: 'conversations', write: 'writing tasks', say: 'practices' };

export function SavedFiles({ kinds, title, onPick, onClose }: { kinds: Kinds; title: string; onPick: (d: SharedDoc) => void; onClose: () => void }) {
  const list = useSavedFiles(kinds);
  const [chosen, setChosen] = useState('');
  const d = Array.isArray(list) ? list.find((x) => x.id === chosen) : undefined;
  const line = (x: SharedDoc) => (x.kind === 'talk' ? talkOf(x.tool).scenario : x.kind === 'write' ? writeOf(x.tool).prompt : x.kind === 'say' ? sayIn(x.tool).text : TOOL[x.kind as ToolKind].thing.replace(/^./, (c) => c.toUpperCase()));
  return (
    <Window title={title} size="md" steady onClose={onClose} actions={<button type="button" className="btn primary" disabled={!d} onClick={() => d && onPick(d)}>Use this one</button>}>
      {list === null ? <p className="xt-wait" role="status">One moment…</p> : list === 'error' ? <p className="xt-lack" role="alert">We couldn’t open your files. Check your connection and try again.</p>
        : !list.length ? <p className="xt-lack">No {kinds.map((k) => things[k]).join(' or ')} {TOOL[kinds[0]].app === 'files' ? 'in My Files. Close this, then draw your own or start from a ready-made one.' : `yet. Make one in ${TOOL[kinds[0]].name}, under Extra tools.`}</p>
        : <div className="xt-lessons xt-saved" role="radiogroup" aria-label={title}>{list.map((x) => {
            const lack = toolMissing(x.kind as ToolKind, x.tool) || ((x.kind === 'map' || x.kind === 'chart') && !x.tool?.figure ? 'Nothing on it yet' : '');
            return <button key={x.id} type="button" role="radio" aria-checked={chosen === x.id} disabled={!!lack} onClick={() => setChosen(x.id)}>
              {x.tool?.figure && <i aria-hidden="true"><FigureCanvas figure={x.tool.figure} /></i>}<span><b>{x.title}</b><small>{lack || line(x)}</small></span>{chosen === x.id && <UiIcon name="check" size={18} />}</button>;
          })}</div>}
    </Window>
  );
}
export function SavedFigures({ kinds = ['chart', 'map'], onPick, onClose }: { kinds?: Kinds; onPick: (f: Figure) => void; onClose: () => void }) {
  return <SavedFiles kinds={kinds} title={kinds.length > 1 ? 'Your charts and maps' : `Your ${things[kinds[0]]}`} onPick={(d) => onPick(d.tool!.figure!)} onClose={onClose} />;
}
