import { useEffect, useMemo, useRef, useState } from 'react';
import '../../communicative/activities.css';
import '../../minigames/minigames.css';
import '../../minigames/simple.css';
import { GoFish } from '../../communicative/GoFishStage';
import { GridStage } from '../../communicative/gridgame/GridStage';
import { configFromNode } from '../../communicative/model';
import { configForLearner, initialActivity, stateForLearner, transition, type ActivityAction, type ActivityState } from '../../communicative/state';
import { pictureOf } from '../../minigames/worlds';
import { MiniStyle } from '../../minigames/together';
import { Guide, type TableKind } from '../../minigames/guide/Guide';
import { withFiles } from '../files';
import { TABLE_GAMES } from '../tableGames';
import { data, keep, open } from './shell';

// Go fish, Battleships or Secret picture downloaded on its own: one learner against the computer, at the app's own table.

const ME = 'me', c = configFromNode(withFiles(data.table) as NonNullable<typeof data.table>, 'own');
const deal = (): ActivityState => transition(c, initialActivity(c, [{ id: ME, name: 'You' }]), { type: 'start' }, { id: 'file', teacher: true }, Date.now());
const about = TABLE_GAMES[c.kind];

function Game() {
  const [kept] = useState(() => keep.read<ActivityState>('table')), [s, setS] = useState<ActivityState>(() => kept ?? deal()), [inside, setInside] = useState(false);
  // The computer's move and the learner's can come one straight after the other: each starts from the newest state.
  const now = useRef(s); now.current = s;
  const send = (a: ActivityAction) => { try { now.current = transition(c, now.current, a, { id: ME, teacher: false }, Date.now()); setS(now.current); keep.write('table', now.current); } catch { /* it isn't its turn any more */ } };
  const start = (fresh: boolean) => { if (fresh) { now.current = deal(); setS(now.current); } keep.write('table', now.current); setInside(true); };
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (inside) box.current?.focus({ preventScroll: true }); }, [inside]);
  const mine = useMemo(() => ({ c: configForLearner(c, s, ME), s: stateForLearner(c, s, ME) }), [s]);
  if (!inside) return <div className="mini is-table" data-look={data.look} data-game={c.kind} role="group" aria-label={data.title}>
    <div className="mini-back" aria-hidden="true"><img src={pictureOf(c.kind as never, data.look)} alt="" /></div>
    <div className="mini-cover"><div className="mini-card">
      <h3>{data.title}</h3>
      <p>You play the computer.</p>
      <Guide game={c.kind as TableKind}>{about.how}</Guide>
      <div className="mini-row"><button type="button" className="mini-go" onClick={() => start(false)}><svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l12.5-7.5z" /></svg>{kept ? 'Carry on' : 'Play'}</button>{kept && <button type="button" className="mini-other" onClick={() => start(true)}>Start again</button>}</div>
    </div></div>
  </div>;
  const props = { ...mine, selfId: ME, teacher: false, canAct: s.phase === 'running', send, classId: '', drive: true };
  return <div className="ca" data-fit="" ref={box} tabIndex={-1}>{c.kind === 'goFish' ? <GoFish {...props} colours={{ [ME]: 0 }} /> : <GridStage {...props} />}</div>;
}
open(<MiniStyle.Provider value={data.look}><Game /></MiniStyle.Provider>);
