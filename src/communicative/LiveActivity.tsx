import { useEffect, useState, type ReactNode } from 'react';
import { collection, doc, onSnapshot } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import type { JSONContent } from '@tiptap/react';
import { GroupsDialog } from '../components/GroupsDialog';
import { useGroupSets } from '../lib/groups';
import { setLive } from '../lib/live';
import { app, db } from '../lib/firebase';
import { useAuth } from '../lib/auth';
import { activityProgress } from './results';
import { ActivityStage, RoomOverview } from './ActivityStage';
import { GameBox, GameBoxOpening, GameBoxWaiting, StartIcon, useOpening } from './GameBox';
import { ACTIVITY_LABELS, configFromNode, type ActivityConfig, type ActivityItem } from './model';
import type { ActivityAction, ActivityState } from './state';
import { PAIR_PERSONAL_COMMANDS, pairShareBlocked } from './pairActivities';
import { PairRoomsSummary } from './PairStage';

type Room = { id: string; name: string; config: ActivityConfig; state: ActivityState };
type LearnerView = { pending?: boolean; message?: string; roomId?: string; config?: ActivityConfig; state?: ActivityState };
const call = httpsCallable<Record<string, unknown>, { seq?: number }>(getFunctions(app, 'us-central1'), 'communicativeActivity');
const progress = (room: Room) => activityProgress(room.config, room.state);
export function LiveActivity({ node, classId, itemId, taskId, teacher, renderItem }: { node: JSONContent; classId?: string; itemId?: string; taskId?: string; teacher?: boolean; renderItem?: (item: ActivityItem) => ReactNode }) {
  const { user } = useAuth();
  const [meta, setMeta] = useState<{ unassigned?: { id: string; name: string }[] } | null>(null);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [view, setView] = useState<LearnerView | null>(null);
  const [selected, setSelected] = useState('');
  const [showing, setShowing] = useState('');
  const [screenPerson, setScreenPerson] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [subscriptionTry, setSubscriptionTry] = useState(0);
  const [loaded, setLoaded] = useState(0); // 1 the run, 2 its rooms, 4 the learner's view
  const [connectionFailed, setConnectionFailed] = useState(false);
  const [groupsOpen, setGroupsOpen] = useState(false);
  const [activeGroup, setActiveGroup] = useState<string | null>(null);
  const [roster, setRoster] = useState<{id: string; uid: string; name: string}[]>([]);
  // Who goes first: set here, before starting, for games played in turns (it was in the lesson editor).
  const [turnOrder, setTurnOrder] = useState<string[] | null>(null);
  const sets = useGroupSets(classId ?? '');
  const activityId = String(node.attrs?.id ?? ''), base = { classId, itemId, taskId, activityId };
  const runId = `${taskId}_${activityId}`, config = configFromNode(node);
  useEffect(() => {
    setRooms([]); setView(null); setMeta(null); setError('');setConnectionFailed(false);setLoaded(0);
    if (!classId || !itemId || !taskId || !activityId || !user?.uid) return;
    const run = doc(db, 'classes', classId, 'activities', runId);
    const failed = () => {setView(null);setConnectionFailed(true);setError('We couldn’t open this activity. Check your connection and try again.');};
    if (teacher) {
      const one = onSnapshot(run, s => { setMeta(s.exists() ? s.data() : null); setLoaded(n => n | 1); }, failed);
      const two = onSnapshot(collection(run, 'rooms'), s => { setRooms(s.docs.map(d => ({ id: d.id, ...d.data() } as Room))); setLoaded(n => n | 2); }, failed);
      return () => { one(); two(); };
    }
    return onSnapshot(doc(run, 'views', user.uid), s => { setView(s.exists() ? s.data() : null); setLoaded(n => n | 4); }, failed);
  }, [classId, itemId, taskId, activityId, runId, user?.uid, teacher, subscriptionTry]);
  useEffect(() => {
    if (!teacher || !classId) return;
    const one = onSnapshot(collection(db, 'classes', classId, 'learners'), snapshot => setRoster(snapshot.docs.map(d => ({id: d.id, uid: String(d.data().authUid ?? ''), name: String(d.data().displayName ?? 'Learner')}))));
    const two = onSnapshot(doc(db, 'classes', classId, 'live', 'state'), snapshot => setActiveGroup(snapshot.data()?.groupSetId ?? null));
    return () => { one(); two(); };
  }, [teacher, classId]);
  const late = roster.filter(p => p.uid && !rooms.some(r => r.state.people.some(person => person.id === p.uid))).map(p => ({id: p.uid, name: p.name}));
  const room = rooms.find(r => r.id === selected) ?? rooms[0];
  const opening = useOpening(teacher ? ((loaded & 3) === 3 ? !meta || !room : null) : (loaded & 4 ? !view?.state || !view.config : null));
  async function request(data: Record<string, unknown>) {
    if (busy) return;
    setBusy(true); setError('');
    try { await call({ ...base, ...data }); }
    catch (e) { if ((data.command as ActivityAction | undefined)?.type==='timerElapsed' && String((e as {code?:string}).code).includes('aborted')) return; setError((e as Error).message || 'We couldn’t update the activity. Your current progress is still here. Try again.'); }
    finally { setBusy(false); }
  }
  const send = (action: ActivityAction) => {
    const state = teacher ? room?.state : view?.state, roomId = teacher ? room?.id : view?.roomId;
    if (state && roomId) {
      const personal = !teacher && ['answer','opinion','summary','found','mark','claim','agree','mazeStep','mazeRestart','logicMark','clue','checkResponse','finishResponse','submitForm','passLine','snap','counterVote',...PAIR_PERSONAL_COMMANDS].includes(action.type);
      void request({ op: 'command', roomId, expectedSeq: state.seq, command: action,
        ...(personal ? {expectedStartedAt: state.startedAt, expectedActorRevision: state.actorRevisions?.[user?.uid ?? ''] ?? 0, ...(action.type==='agree' ? {expectedOrder: [...state.order]} : {})} : {}) });
    }
  };
  // A shared screen reaches every device, so a screen with something still private can't be shared yet.
  const shareBlocked = room ? pairShareBlocked(room.config, room.state, room.state.people.some(p => p.id === screenPerson) ? screenPerson : room.state.people[0]?.id ?? '') : null;
  if (!classId || !itemId || !taskId) return <div className="ca"><span className="eyebrow">{ACTIVITY_LABELS[config.kind]}</span><p>{config.instruction}</p><p className="hint">Save this activity in a class lesson to play it live. You can try it in its editor.</p></div>;
  if (teacher) return <div className="ca-live-host">
    {error && <p role="alert" className="ca-error">{error}{connectionFailed&&<button type="button" className="btn small-btn" onClick={()=>setSubscriptionTry(n=>n+1)}>Reconnect</button>}</p>}
    {(config.settings.mode === 'groups'||config.settings.teamScoring) && <button type="button" className="btn small-btn" onClick={() => setGroupsOpen(true)}>Manage pairs and groups</button>}
    {groupsOpen && <GroupsDialog classId={classId} roster={roster} sets={sets} activeId={activeGroup} onActivate={id => void setLive(classId, {groupSetId: id})} onClose={() => setGroupsOpen(false)} />}
    {!meta || !room ? <div className="ca ca-start"><GameBox config={config} note="Uses the class roster and the pairs or groups chosen in Teach live.">{(() => { if (!['board', 'memory', 'taboo'].includes(config.kind) || config.settings.turnOrder === 'random' || roster.length < 2) return null; const ids = turnOrder ?? config.settings.turnOrderIds ?? [], people = [...ids.map(id => roster.find(p => p.id === id)).filter((p): p is {id: string; uid: string; name: string} => !!p), ...roster.filter(p => !ids.includes(p.id))]; const move = (n: number, step: number) => { const next = people.map(p => p.id), to = n + step; if (to < 0 || to >= next.length) return; [next[n], next[to]] = [next[to], next[n]]; setTurnOrder(next); }; return <details className="ca-turn-setup"><summary>Set the turn order</summary><ol className="ca-turn-order">{people.map((p, n) => <li key={p.id}><span>{p.name}</span><button type="button" className="btn small-btn" aria-label={`Move ${p.name} earlier`} disabled={n === 0} onClick={() => move(n, -1)}>↑</button><button type="button" className="btn small-btn" aria-label={`Move ${p.name} later`} disabled={n === people.length - 1} onClick={() => move(n, 1)}>↓</button></li>)}</ol></details>; })()}<button type="button" className="btn primary" disabled={busy} onClick={() => void request({ op: 'prepare', ...(turnOrder ? { turnOrderIds: turnOrder } : {}) })}><StartIcon />{busy ? 'Starting…' : 'Start the activity'}</button></GameBox></div> : <div className={'gb-host' + (opening ? ' gb-is-opening' : '')}>{opening && <GameBoxOpening config={config} />}
      <RoomOverview rooms={rooms.map(r => ({ id: r.id, name: r.name, people: r.state.people, done: r.state.phase === 'ended' || r.state.submitted, progress: progress(r), shareable:['ranking','survey','strips','dominoes'].includes(r.config.kind) }))} onShow={id => { setSelected(id); if (['ranking','survey','strips','dominoes'].includes(config.kind)) { setShowing(id); void request({op:'spotlight',roomId:id}); } }} />
      {showing && <div className="ca-showing" role="status"><span><i aria-hidden="true" /> Showing {rooms.find(r => r.id === showing)?.name ?? 'a group'} to the class</span><button type="button" className="btn small-btn" onClick={() => { setShowing(''); void setLive(classId, { spotlight: null }); }}>Stop showing</button></div>}
      {rooms.length > 1 && <div className="lp-rooms" role="tablist" aria-label="Activity rooms">{rooms.map(r => <button type="button" key={r.id} role="tab" aria-selected={r.id === room.id} className={r.id === room.id ? 'on' : ''} onClick={() => setSelected(r.id)}>{r.name}</button>)}</div>}
      {late.length > 0 && <div className="ca-room"><b>{config.settings.mode === 'individual' ? 'Start for late learners' : 'Choose a group for late learners'}</b>{late.map(p => config.settings.mode === 'individual' ? <button type="button" className="btn small-btn" key={p.id} disabled={busy} onClick={() => void request({ op: 'join', learnerUid: p.id })}>Start for {p.name}</button> : <label key={p.id}>{p.name}<select aria-label={`Group for ${p.name}`} defaultValue="" disabled={busy} onChange={e => { if (e.target.value) void request({ op: 'join', learnerUid: p.id, roomId: e.target.value }); }}><option value="">Choose a group</option>{rooms.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>)}</div>}
      {rooms.length > 1 && <div className="ca-run" aria-label="All groups"><span>All groups</span>{(['reveal', 'end', 'reset'] as const).map(type => <button type="button" className="btn small-btn" disabled={busy} key={type} onClick={() => void request({op:'allRooms',command:{type},revisions:Object.fromEntries(rooms.map(r => [r.id,r.state.seq]))})}>{type === 'reveal' ? 'Compare all' : type === 'end' ? 'End all' : 'Reset all'}</button>)}</div>}
      {config.kind === 'opinion' && <button type="button" className="btn" disabled={busy} onClick={() => void request({op:'pairOpinions'})}>Pair opposite views</button>}
      {rooms.length > 1 && <PairRoomsSummary rooms={rooms} />}
      {config.kind === 'ranking' && rooms.length > 1 && <div className="ca-ranking-comparison">{rooms.map(r => <section key={r.id}><h4>{r.name}</h4><ol>{r.state.order.map(id => <li key={id}>{r.config.items.find(i => i.id === id)?.title}</li>)}</ol><p>{r.state.agreed.length} of {r.state.people.length} agreed</p></section>)}</div>}
      <div className="ca-share-screen"><label className="ca-setting">Learner’s screen<select value={room.state.people.some(p=>p.id===screenPerson)?screenPerson:room.state.people[0]?.id??''} onChange={e=>setScreenPerson(e.target.value)}>{room.state.people.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label><button type="button" className="btn small-btn" disabled={busy||!!shareBlocked} onClick={()=>void request({op:'spotlight',roomId:room.id,learnerUid:screenPerson||room.state.people[0]?.id,confirmPrivate:true})}>{['cue','spot','taboo'].includes(config.kind)&&room.state.phase!=='revealed'?'Share private screen with class':'Share screen with class'}</button>{['cue','spot','taboo'].includes(config.kind)&&room.state.phase!=='revealed'&&<p className="hint">This makes the selected learner’s private card or picture visible to everyone in the class.</p>}{shareBlocked&&<p className="hint" role="note">{shareBlocked}</p>}</div>
      <ActivityStage classId={classId} config={room.config} state={room.state} selfId={user?.uid ?? ''} teacher send={send} busy={busy} renderItem={renderItem} />
      <button type="button" className="btn small-btn" disabled={busy} onClick={() => void request({ op: 'prepare', replace: true })}>Restart with the current groups</button>
    </div>}
  </div>;
  if (!view?.state || !view.config) return <div className="ca ca-start"><GameBox config={config} note={view?.message || 'Keep this page open. Your activity will appear here.'}><GameBoxWaiting>{view?.pending ? 'Your group is not ready yet' : 'Waiting for your teacher to start'}</GameBoxWaiting></GameBox>{error && <p role="alert">{error}{connectionFailed&&<button type="button" className="btn" onClick={()=>setSubscriptionTry(n=>n+1)}>Reconnect</button>}</p>}</div>;
  return <div className={'gb-host' + (opening ? ' gb-is-opening' : '')}>{opening && <GameBoxOpening config={view.config} />}<ActivityStage classId={classId} config={view.config} state={view.state} selfId={user?.uid ?? ''} send={send} busy={busy} error={error} renderItem={renderItem} /></div>;
}
