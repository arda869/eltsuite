import { EveryoneNames } from './players';
import { useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { NSelect } from '../components/Select';
import { collection, doc, onSnapshot } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import type { JSONContent } from '@tiptap/react';
import { GroupsDialog } from '../components/GroupsDialog';
import { useGroupSets } from '../lib/groups';
import { setLive } from '../lib/live';
import { setTaskFlags } from '../lib/tasks';
import { app, db } from '../lib/firebase';
import { useAuth } from '../lib/auth';
import { activityProgress } from './results';
import { ActivityStage } from './ActivityStage';
import { Chevron } from '../components/Chevron';
import type { PaneExtras } from './ProgressPanel';
import { useSteady } from '../lib/liveGroups';
import { AloneLine } from '../components/InteractionChoice';
import { GameBox, GameBoxOpening, GameBoxWaiting, StartIcon, useOpening } from './GameBox';
import { ACTIVITY_LABELS, configFromNode, type ActivityConfig, type ActivityItem } from './model';
import type { ActivityAction, ActivityState } from './state';
import { PAIR_PERSONAL_COMMANDS, pairShareBlocked } from './pairActivities';
import { PairRoomsSummary } from './PairStage';
import { playsAlone, wayOfSettings, type Interaction } from './way';
import { isOnline, usePresence } from '../lib/presence';
import { ask } from '../lib/ask';
import { AddTeam, StartPane, TeamName, TeamsList, TeamsSwitch } from './TeamsPane';
import { cleanTeams, firstTeams, takeTurns, TEAM_KINDS, type PlayTeam } from './playTeams';
import { useSayTeams } from './teamsOn';
import { VisitedRoom } from '../lib/teachCopies';
import { PlayWith, TeacherPlays } from '../lib/playWith';
import { PARTNER_KINDS } from './partnerKinds';
import { learnersIn, mateIn } from './playPartner';

type Room = { id: string; name: string; config: ActivityConfig; state: ActivityState; /** Learners who play on their own now: this room keeps their place. */ away?: string[] };
type LearnerView = { pending?: boolean; /** Waiting for a game between teams. */ teams?: boolean; message?: string; roomId?: string; config?: ActivityConfig; state?: ActivityState };
const call = httpsCallable<Record<string, unknown>, { seq?: number }>(getFunctions(app, 'us-central1'), 'communicativeActivity');
/** Nobody has joined: the same words as the service (functions/communicative/service.js). */
const NO_LEARNERS = 'No learners here yet. Share the code so they can join, then start the activity.';
/** Why the service said no. Something missing in the activity is put right in the lesson, so it says where. */
const whyNot = (e: unknown) => { const { message = '', details } = e as { message?: string; details?: { issues?: unknown[] } }; return details?.issues?.length ? `This activity isn’t finished. ${message} Edit the lesson, then start the activity here.` : message; };
const progress = (room: Room) => activityProgress(room.config, room.state);
/** Which room pointing belongs to (src/lib/pointAt.ts). A timer is a tool, the same one with or without a room. */
const pointRoom = (config: ActivityConfig, id?: string) => (config.kind === 'speaking' ? undefined : id);

/** How long a learner waits for a teacher who was playing with them, in milliseconds: long enough for a page to load again. */
const GONE = 6000;

/** A learner's own work: each has their own revision of it, so two learners never get in each other's way. */
const PERSONAL: string[] = ['answer','guess','opinion','summary','found','mark','claim','agree','mazeStep','mazeRestart','logicMark','clue','checkResponse','finishResponse','submitForm','passLine','snap','counterVote','gridPlace','gridDraw','gridGuess','gridBack','fishBack','back',...PAIR_PERSONAL_COMMANDS];

/** The computer player's own moves. They never hold up the person playing: a tap made while one is being saved waits for it. */
const COMPUTER: string[] = ['gridComputer', 'fishComputer'];

export function LiveActivity({ node, classId, itemId, taskId, teacher, renderItem }: { node: JSONContent; classId?: string; itemId?: string; taskId?: string; teacher?: boolean; renderItem?: (item: ActivityItem) => ReactNode }) {
  const { user } = useAuth();
  const [meta, setMeta] = useState<{ unassigned?: { id: string; name: string }[]; teams?: PlayTeam[] } | null>(null);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [view, setView] = useState<LearnerView | null>(null);
  const [selected, setSelected] = useState('');
  // The teacher opened a learner's or a group's copy in the task list: the activity shows the same one.
  const visited = useContext(VisitedRoom);
  useEffect(() => { if (teacher && visited) setSelected(visited); }, [teacher, visited]);
  // “Play with …” (lib/playWith.tsx): the teacher is a player in this learner's room, and is sent what a player is sent.
  const playing = useContext(PlayWith), teacherThere = useContext(TeacherPlays);
  const [seat, setSeat] = useState<LearnerView | null>(null);
  // What is on the class's screens now, when it is from this activity: a group's work or one learner's screen.
  const [shown, setShown] = useState<{ roomId?: string; who?: string | null } | null>(null);
  // The groups changed after someone had played: the game is kept and the teacher is offered a restart.
  const [regroup, setRegroup] = useState(false);
  const [busy, setBusy] = useState(false);
  const [robot, setRobot] = useState(false), robotMoves = useRef(false);
  // What was typed or tapped while an earlier answer was saving, and the last save's place in the run: the next
  // one goes when this screen has caught up with it.
  const [queue, setQueue] = useState<{ action: ActivityAction; run: string }[]>([]);
  const saving = useRef(false), saved = useRef({ run: '', seq: 0 });
  const [error, setError] = useState('');
  const [subscriptionTry, setSubscriptionTry] = useState(0);
  const [loaded, setLoaded] = useState(0); // 1 the run, 2 its rooms, 4 the learner's view
  const [connectionFailed, setConnectionFailed] = useState(false);
  const [groupsOpen, setGroupsOpen] = useState(false);
  const [activeGroup, setActiveGroup] = useState<string | null>(null);
  const [roster, setRoster] = useState<{id: string; uid: string; name: string}[]>([]);
  const [rosterIn, setRosterIn] = useState(false);
  // The task's Interaction and grouping (Teach live): the way the activity is done comes from them.
  const [taskWay, setTaskWay] = useState<{ interaction?: Interaction | null; grouping?: string | null; versions?: string }>({});
  // No Start step in a lesson taught live: opening the task starts the activity. `auto` is false where it
  // does not (homework, practice), and the teacher starts it there.
  const [auto, setAuto] = useState<boolean | null>(null);
  const [asked, setAsked] = useState('');
  const [tries, setTries] = useState(0);
  // Nobody else of their game is here, and the lesson isn't being taught: a learner can have a game of their own.
  const [offer, setOffer] = useState(false), [teaching, setTeaching] = useState(false);
  // Play in teams: the switch and the teams as the teacher has just set them, until the run says the same.
  const [asTeams, setAsTeams] = useState<{ on: boolean; teams?: PlayTeam[] } | null>(null), teamsBack = useRef(false), teamsSaving = useRef<Promise<unknown>>(Promise.resolve());
  const sets = useGroupSets(classId ?? '');
  const activityId = String(node.attrs?.id ?? ''), base = { classId, itemId, taskId, activityId };
  const runId = `${taskId}_${activityId}`, config = configFromNode(node, taskWay.interaction), way = wayOfSettings(config.kind, config.settings);
  const there = usePresence(classId ?? '', !!teacher && (groupsOpen || way === 'groups')).filter(p => isOnline(p) && p.itemId === itemId), here = there.map(p => p.learnerId);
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
    const one = onSnapshot(collection(db, 'classes', classId, 'learners'), snapshot => { setRoster(snapshot.docs.map(d => ({id: d.id, uid: String(d.data().authUid ?? ''), name: String(d.data().displayName ?? 'Learner')}))); setRosterIn(true); });
    const two = onSnapshot(doc(db, 'classes', classId, 'live', 'state'), snapshot => { setActiveGroup(snapshot.data()?.groupSetId ?? null); setLastTeams(snapshot.data()?.teams ?? null); setTeaching(snapshot.data()?.teaching === true && snapshot.data()?.itemId === itemId); const spot = snapshot.data()?.spotlight; setShown(spot && spot.taskId === taskId && spot.qid === activityId ? { roomId: spot.roomId, who: spot.who ?? null } : null); });
    return () => { one(); two(); };
  }, [teacher, classId, itemId, taskId, activityId]);
  useEffect(() => {
    if (!classId || !itemId || !taskId) return;
    // The task's own record; a learner who may not read it keeps the activity's own start.
    return onSnapshot(doc(db, 'classes', classId, 'items', itemId, 'tasks', taskId), s => setTaskWay({ interaction: s.data()?.interaction ?? null, grouping: s.data()?.grouping ?? null, versions: JSON.stringify(s.data()?.dist ?? null) }), () => {});
  }, [classId, itemId, taskId]);
  // Opening the task is what starts the activity, and what gives a learner who arrives later their place.
  const waiting = teacher ? (loaded & 3) === 3 && !meta : !!(loaded & 4) && (!view?.state || !view.config);
  // Asked once for each state: nothing yet, then (for a learner) a place still to be given. Several people
  // open a task at the same moment, so a learner still without a place a moment later asks again (three times at most).
  const askKey = `${runId}:${subscriptionTry}:${view?.pending ? 'place' : 'start'}:${tries}`;
  useEffect(() => {
    if (!waiting || !classId || !itemId || !taskId || !activityId || asked === askKey) return;
    setAsked(askKey);
    let again = 0;
    call({ classId, itemId, taskId, activityId, op: 'open' }).then(r => { setAuto((r.data as { auto?: boolean }).auto !== false); setOffer((r.data as { alone?: boolean }).alone === true); if (!teacher && tries < 3) again = window.setTimeout(() => setTries(n => n + 1), 1500); })
      .catch(e => {
        if (teacher) { setAuto(false); setError(whyNot(e) || 'We couldn’t start this activity. Try again.'); }
        else if (tries < 3) again = window.setTimeout(() => setTries(n => n + 1), 1200);
        // Still trying, slowly: a learner is never left waiting because of a poor connection.
        else { setAuto(false); if (tries < 20) again = window.setTimeout(() => setTries(n => n + 1), 15000); }
      });
    return () => window.clearTimeout(again);
  }, [waiting, classId, itemId, taskId, activityId, askKey, asked, tries, teacher]);
  // In pairs or groups, a learner whose partners aren't here is put with somebody who is (withSomebody, on the server):
  // asked as the activity opens, and once more in case somebody has come in since.
  const mode = view?.config?.settings.mode, alonePlay = playsAlone(config.kind), inGroup = !teacher && !!view?.state && (alonePlay ? mode !== 'individual' : mode === 'groups' && view.state.phase === 'running') ? view.roomId ?? '' : '';
  useEffect(() => {
    setOffer(false);
    if (!inGroup || !classId || !itemId || !taskId || !activityId) return;
    const ask = () => void call({ classId, itemId, taskId, activityId, op: 'open' }).then(r => setOffer((r.data as { alone?: boolean }).alone === true), () => {}), one = window.setTimeout(ask, 300), two = window.setTimeout(ask, 25000);
    return () => { window.clearTimeout(one); window.clearTimeout(two); };
  }, [inGroup, classId, itemId, taskId, activityId]);
  // Someone else started it (the first learner to come in): why it couldn’t start before no longer applies.
  const started = !!meta;
  useEffect(() => { if (started) setError(''); }, [started]);
  // When the teacher changes the Interaction, the groups or the versions, the run follows: at once while
  // nobody has played, and after that only when the teacher restarts it.
  const usedSet = sets.find(x => x.id === (taskWay.grouping ?? activeGroup));
  const basis = teacher && meta && taskWay.interaction !== undefined ? `${taskWay.interaction}|${taskWay.grouping}|${activeGroup}|${teaching}|${taskWay.versions}|${JSON.stringify(usedSet?.groups.map(g => [g.id, g.members]) ?? null)}` : '';
  const lastBasis = useRef('');
  useEffect(() => {
    if (!basis || basis === lastBasis.current) return;
    const first = !lastBasis.current; lastBasis.current = basis;
    const wait = window.setTimeout(() => void call({ classId, itemId, taskId, activityId, op: 'regroup' }).then(r => setRegroup((r.data as { played?: boolean }).played === true), () => {}), first ? 0 : 400);
    return () => window.clearTimeout(wait);
  }, [basis, classId, itemId, taskId, activityId]);
  // The teams of the last team game in this live lesson: the next one starts with them.
  const [lastTeams, setLastTeams] = useState<{ itemId: string; list: PlayTeam[] } | null>(null);
  const saidTeams = JSON.stringify(meta?.teams ?? null);
  useEffect(() => { setAsTeams(v => (v && (v.on ? JSON.stringify(v.teams) === saidTeams : saidTeams === 'null') ? null : v)); }, [saidTeams, asTeams]);
  const teams = asTeams ? (asTeams.on ? asTeams.teams : undefined) : meta?.teams;
  useSayTeams(taskId, !!teams, !!teacher && !!classId);
  // A partner has gone: whoever is left has nobody to play with, so the teacher can put them with others who are here.
  const inRoom = (r: Room) => learnersIn(r.state).filter(p => there.some(x => x.id === p.id));
  const lonely = teacher && way === 'groups' && there.length > 1 && PARTNER_KINDS.includes(config.kind) ? rooms.filter(r => !mateIn(r.state) && r.state.phase === 'running' && inRoom(r).length === 1).map(r => inRoom(r)[0]) : [];
  const steady = useSteady(lonely.map(p => p.id)), alone = lonely.filter(p => steady.includes(p.id)).slice(0, 1);
  const late = roster.filter(p => p.uid && !rooms.some(r => r.state.people.some(person => person.id === p.uid))).map(p => ({id: p.uid, name: p.name}));
  const theirs = teacher && playing && PARTNER_KINDS.includes(config.kind) && !teams ? rooms.find(r => r.state.people.some(p => p.id === playing.uid) && !r.away?.includes(playing.uid)) : undefined;
  const room = theirs ?? rooms.find(r => r.id === selected) ?? rooms[0];
  // The seat follows the switch: taken when it is on and one learner is in the room, given up when it goes off, and taken again after a
  // restart. The service refuses what no longer fits, and what has changed asks again.
  const me = user?.uid ?? '', mate = room && mateIn(room.state), seated = !!teacher && !!mate && mate.id === me, wants = !!theirs && !mate && learnersIn(theirs.state).length === 1;
  const seatedIn = seated ? room!.id : '', sits = seated && !!theirs, seatAsk = wants ? `on:${theirs!.id}:${theirs!.state.startedAt}` : seated && !playing ? `off:${room!.id}` : '';
  // Just after the page opens, who is here isn't known yet: a seat is not given up for that.
  const [seatNo, setSeatNo] = useState(''), hasPlayed = useRef(false); if (playing) hasPlayed.current = true;
  useEffect(() => {
    if (!seatAsk) return;
    let again = 0, tries = 0; const [turn, roomId] = seatAsk.split(':');
    const go = () => { call({ classId, itemId, taskId, activityId, op: 'playWith', on: turn === 'on', roomId }).catch(() => { if (++tries < 4) again = window.setTimeout(go, 1500 * tries); else setSeatNo(seatAsk); }); };
    again = window.setTimeout(go, turn === 'on' || hasPlayed.current ? 150 : 5000);
    return () => window.clearTimeout(again);
  }, [seatAsk, classId, itemId, taskId, activityId]);
  useEffect(() => {
    setSeat(null);
    if (!seatedIn || !me || !classId) return;
    return onSnapshot(doc(db, 'classes', classId, 'activities', runId, 'views', me), s => setSeat(s.exists() ? s.data() : null), () => {});
  }, [seatedIn, me, classId, runId]);
  // The learner's side: a teacher who was playing and has gone (their page closed, or they are in another task) is waited for a
  // little, and then the game goes on without them.
  const left = !teacher && !!view?.state && !!mateIn(view.state) && !teacherThere;
  useEffect(() => {
    if (!left) return;
    const go = () => { call({ classId, itemId, taskId, activityId, op: 'playWith', on: false }).catch(() => {}); };
    const first = window.setTimeout(go, GONE), then = window.setInterval(go, GONE * 3);
    return () => { window.clearTimeout(first); window.clearInterval(then); };
  }, [left, classId, itemId, taskId, activityId]);
  const opening = useOpening(teacher ? ((loaded & 3) === 3 ? !meta || !room : null) : (loaded & 4 ? !view?.state || !view.config : null));
  // One change after the other, so a new name never arrives after the team that was added next.
  function saveTeams(next: PlayTeam[] | null, replace = false): Promise<void> {
    const list = next && cleanTeams(next); if (next && !list) return Promise.resolve();
    setAsTeams({ on: !!list, teams: list ?? undefined }); setError('');
    const job = teamsSaving.current.then(async () => {
      const answer = (await call({ ...base, op: 'teams', teams: list, ...(replace ? { replace } : {}) })).data as { played?: boolean; off?: boolean; started?: boolean };
      if (answer.off) { setAuto(!!answer.started); setRegroup(false); }
      if (!answer.played) return;
      const yes = await ask(list ? 'Play in teams? This deletes the game your learners have started, with their answers. You can’t undo this.' : 'Stop playing in teams? This deletes the teams’ game and its score. You can’t undo this.', { ok: list ? 'Play in teams' : 'Stop playing in teams' });
      if (yes) void saveTeams(list, true); else setAsTeams(null);
    }).catch(e => { setAsTeams(null); setError(whyNot(e) || 'We couldn’t change the teams. Check your connection and try again.'); });
    teamsSaving.current = job;
    return job;
  }
  async function request(data: Record<string, unknown>) {
    if (saving.current) return;
    const type = (data.command as ActivityAction | undefined)?.type ?? '', computers = COMPUTER.includes(type);
    saving.current = true; robotMoves.current = computers; setRobot(computers); setBusy(true); setError('');
    try { saved.current = { run: runNow, seq: (await call({ ...base, ...data })).data.seq ?? 0 }; }
    catch (e) { if ((computers || type === 'timerElapsed') && String((e as {code?:string}).code).includes('aborted')) return; setError(whyNot(e) || 'We couldn’t update the activity. Your progress is still here. Try again.'); }
    finally { saving.current = robotMoves.current = false; setRobot(false); setBusy(false); }
  }
  // The teacher's own moves as a player go by the player's view, and their commands by the room.
  const state = teacher ? room?.state : view?.state, roomId = teacher ? room?.id : view?.roomId;
  // One run of one room: a restart starts another, and nothing waiting for the old one goes to it.
  const runNow = `${runId}:${roomId}:${state?.startedAt}`;
  const behind = () => saved.current.run === runNow && (state?.seq ?? 0) < saved.current.seq;
  const mine = (action: ActivityAction) => (!teacher || sits) && PERSONAL.includes(action.type);
  const send = (action: ActivityAction) => {
    // The computer's move is tried again on a slow connection: not when it was made and this screen hasn't seen it yet.
    if (COMPUTER.includes(action.type) && (queue.length || behind())) return;
    if ((mine(action) || (robotMoves.current && !COMPUTER.includes(action.type))) && (saving.current || queue.length || behind())) { setQueue(q => [...q, { action, run: runNow }]); return; }
    sendNow(action);
  };
  const sendNow = (action: ActivityAction) => {
    if (sits && !seat?.state) return;
    if (state && roomId) {
      const personal = mine(action);
      void request({ op: 'command', roomId, expectedSeq: state.seq, command: action, ...(sits ? { asPlayer: true } : {}),
        ...(personal ? {expectedStartedAt: state.startedAt, expectedActorRevision: state.actorRevisions?.[user?.uid ?? ''] ?? 0, ...(action.type==='agree' ? {expectedOrder: [...state.order]} : {})} : {}) });
    }
  };
  useEffect(() => {
    if (busy || !queue.length || !state || behind()) return;
    const [next, ...rest] = queue;
    setQueue(rest);
    if (next.run === runNow) sendNow(next.action);
  }, [busy, queue, state?.seq, runNow]); // eslint-disable-line react-hooks/exhaustive-deps
  /** A command of the teacher's own, while they play. */
  const host = (action: ActivityAction) => { if (state && roomId) void request({ op: 'command', roomId, expectedSeq: state.seq, command: action }); };
  if (!classId || !itemId || !taskId) return <div className="ca"><span className="eyebrow">{ACTIVITY_LABELS[config.kind]}</span><p>{config.instruction}</p><p className="hint">Save this activity in a class lesson to play it live. You can try it in the editor first.</p></div>;
  if (teacher) {
    const many = rooms.length > 1, solo = room?.config.settings.mode === 'individual';
    const shareable = ['ranking', 'survey', 'strips', 'dominoes'].includes(config.kind);
    const stop = () => void setLive(classId, { spotlight: null });
    const privateKind = !!room && ['cue', 'spot', 'taboo', 'goFish', 'ships', 'secretPicture'].includes(config.kind) && room.state.phase !== 'revealed';
    const teamed = !!room?.config.settings.playTeams;
    const canTeam = TEAM_KINDS.includes(config.kind), teamSwitch = canTeam && <TeamsSwitch on={!!teams} set={on => void saveTeams(on ? (lastTeams?.itemId === itemId && cleanTeams(lastTeams.list)) || firstTeams() : null)} back={teamsBack} />;
    const restart = () => { setRegroup(false); void request({ op: 'prepare', replace: true }); };
    const everyone = rooms.flatMap(r => learnersIn(r.state));
    const extras: PaneExtras | undefined = room && {
      top: teamSwitch,
      menu: teamed ? [{ title: 'Teams', items: [{ label: 'Change the teams', note: 'The game starts again and the teams lose their scores.', disabled: busy, onClick: () => { if (teams) void saveTeams(teams, true); } }] }] : [
        ...(many ? [{ title: 'All groups', items: (['reveal', 'end', 'reset'] as const).map(type => ({ label: type === 'reveal' ? 'Compare all' : type === 'end' ? 'End all' : 'Reset all', disabled: busy, onClick: () => void request({ op: 'allRooms', command: { type }, revisions: Object.fromEntries(rooms.map(r => [r.id, r.state.seq])) }) })) }] : []),
        { title: 'Groups', items: [
          ...(shareable ? [{ label: many ? `Show ${room.name} to the class` : 'Show to the class', disabled: busy, onClick: () => void request({ op: 'spotlight', roomId: room.id }) }] : []),
          ...(config.kind === 'opinion' ? [{ label: 'Pair opposite views', disabled: busy, onClick: () => void request({ op: 'pairOpinions' }) }] : []),
          ...(way === 'groups' || config.settings.teamScoring ? [{ label: 'Manage pairs and groups', onClick: () => setGroupsOpen(true) }] : []),
          { label: 'Restart with the current groups', note: 'The answers so far will be deleted.', disabled: busy, onClick: restart },
        ] },
      ],
      notices: <>
        {!teams && !sits && <AloneLine names={alone.map(p => p.name)} busy={busy} note={room.state.seq ? 'Their game starts again with new partners.' : ''} onFix={() => void request({ op: 'seat', learnerUid: alone[0].id })} />}
        {regroup && <div className="lr-note" role="status"><p>The pairs or groups have changed, but this game still uses the old ones.</p><button type="button" className="btn small-btn" disabled={busy} onClick={restart}>Restart with these groups</button><p className="hint">The answers so far will be deleted.</p></div>}
        {shown && <div className="lr-note" role="status"><p>{shown.who ? `Showing ${everyone.find(p => p.id === shown.who)?.name ?? 'a learner'}’s screen to the class.` : `Showing ${rooms.find(r => r.id === shown.roomId)?.name ?? 'a group'} to the class.`}</p><button type="button" className="btn small-btn" onClick={stop}>Stop showing</button></div>}
      </>,
      groups: many && !solo ? rooms.map(r => ({ id: r.id, name: r.name, people: learnersIn(r.state), progress: progress(r), done: r.state.phase === 'ended' || r.state.submitted })) : undefined,
      groupId: room.id, onGroup: setSelected,
      detail: id => {
        const team = teams?.find(t => t.id === id);
        if (teamed) return team && teams ? <TeamName team={team} set={name => void saveTeams(teams.map(t => (t.id === id ? { ...t, name } : t)))} /> : null;
        // A shared screen reaches every device, so a screen with something still private can't be shared yet.
        const blocked = pairShareBlocked(room.config, room.state, id) ?? (config.kind === 'opinion' && room.state.phase !== 'revealed' ? 'Reveal the positions before you show this screen.' : null);
        if (shown?.who === id) return <button type="button" className="btn small-btn" onClick={stop}>Stop showing</button>;
        return <><button type="button" className="btn small-btn" disabled={busy || !!blocked} onClick={() => void request({ op: 'spotlight', roomId: room.id, learnerUid: id, confirmPrivate: true })}>Show this screen to the class</button>
          {blocked ? <p className="hint" role="note">{blocked}</p> : privateKind && <p className="hint">Everyone will see this learner’s private card or picture.</p>}</>;
      },
      after: <>
        {many && solo && <label className="lr-late">See<NSelect aria-label="Learner to see" value={room.id} onChange={e => setSelected(e.target.value)}>{rooms.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</NSelect></label>}
        {teamed && teams && room.state.phase === 'running' && !room.state.board?.done && <AddTeam teams={teams} set={next => void saveTeams(next)} disabled={busy} />}
        {!teamed && late.length > 0 && <div className="lr-after" role="group" aria-label="Late learners"><h4>{solo ? 'Not started yet' : 'Without a group'}</h4>{late.map(p => solo
          ? <div className="lr-late" key={p.id}><span>{p.name}</span><button type="button" className="btn small-btn" disabled={busy} onClick={() => void request({ op: 'join', learnerUid: p.id })} aria-label={`Start for ${p.name}`}>Start</button></div>
          : many ? <label className="lr-late" key={p.id}><span>{p.name}</span><NSelect aria-label={`Group for ${p.name}`} defaultValue="" disabled={busy} onChange={e => { if (e.target.value) void request({ op: 'join', learnerUid: p.id, roomId: e.target.value }); }}><option value="">Choose a group</option>{rooms.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</NSelect></label>
          : <div className="lr-late" key={p.id}><span>{p.name}</span><button type="button" className="btn small-btn" disabled={busy} onClick={() => void request({ op: 'join', learnerUid: p.id, roomId: room.id })} aria-label={`Add ${p.name} to the game`}>Add</button></div>)}</div>}
        {(['board', 'memory', 'taboo'].includes(room.config.kind) || teamed) && room.state.people.length > 1 && room.state.phase === 'running' && <details className="lr-fold lr-after"><summary>Change the turn order<Chevron /></summary><ol className="lr-order">{room.state.people.map((p, n, all) => { const move = (step: number) => { const ids = all.map(x => x.id); [ids[n], ids[n + step]] = [ids[n + step], ids[n]]; send({ type: 'turnOrder', ids }); }; return <li key={p.id}><span>{p.name}</span><button type="button" aria-label={`Move ${p.name} earlier`} disabled={busy || n === 0} onClick={() => move(-1)}><Chevron className="is-up" /></button><button type="button" aria-label={`Move ${p.name} later`} disabled={busy || n === all.length - 1} onClick={() => move(1)}><Chevron /></button></li>; })}</ol></details>}
        {many && !sits && <details className="lr-fold lr-after"><summary>Each group’s cards<Chevron /></summary><PairRoomsSummary rooms={rooms} />{config.kind === 'ranking' && <div className="ca-ranking-comparison">{rooms.map(r => <section key={r.id}><h4>{r.name}</h4><ol>{r.state.order.map(id => <li key={id}>{r.config.items.find(i => i.id === id)?.title}</li>)}</ol><p>{r.state.agreed.length} of {r.state.people.length} agreed</p></section>)}</div>}</details>}
      </>,
    };
    // Before it starts, the reason it can't is said beside the button. Once a learner is in, having none no longer applies.
    const unstarted = !meta || !room, noneYet = rosterIn && !roster.some(p => p.uid);
    const reason = teams ? error : noneYet ? NO_LEARNERS : error === NO_LEARNERS ? '' : error, canStart = auto === false || !!teams, beside = unstarted && canStart && !connectionFailed;
    return <EveryoneNames.Provider value={everyone.map(p => p.name)}><div className="ca-live-host">
      {error && !beside && <p role="alert" className="ca-error">{error}{connectionFailed&&<button type="button" className="btn small-btn" onClick={()=>setSubscriptionTry(n=>n+1)}>Reconnect</button>}</p>}
      {groupsOpen && <GroupsDialog classId={classId} roster={roster} here={here} sets={sets} activeId={way === 'groups' ? taskWay.grouping ?? activeGroup : activeGroup} onActivate={id => void (way === 'groups' ? setTaskFlags(classId, itemId, taskId, { grouping: id }) : setLive(classId, {groupSetId: id}))} onClose={() => setGroupsOpen(false)} />}
      {unstarted ? <><div className="ca ca-start">{canStart
        ? <GameBox config={config} note={teams ? takeTurns(teams) : 'Starts for everyone in the class.'}><button type="button" className="btn primary" disabled={busy} onClick={() => void request({ op: 'prepare', ...(teams ? { teams } : {}) })}><StartIcon />{busy ? 'Starting…' : 'Start the activity'}</button>{reason && <p role="alert" className="gb-why">{reason}</p>}</GameBox>
        : <GameBox config={config} note="The activity starts when you or a learner opens this task."><GameBoxWaiting>Starting…</GameBoxWaiting></GameBox>}</div>{canTeam && canStart && <StartPane>{teamSwitch}{teams && <TeamsList teams={teams} set={next => void saveTeams(next)} />}</StartPane>}</> : <div data-point-room={pointRoom(room.config, room.id)} className={'gb-host' + (opening ? ' gb-is-opening' : '')}>{opening && <GameBoxOpening config={config} />}
        {sits && seat?.state && seat.config ? <ActivityStage key="plays" classId={classId} config={seat.config} state={seat.state} selfId={me} send={send} host={host} busy={busy && !robot} renderItem={renderItem} fit pane={extras} />
          : sits || (wants && seatNo !== seatAsk) ? <GameBox config={config}><GameBoxWaiting>One moment…</GameBoxWaiting></GameBox>
          : <ActivityStage classId={classId} config={room.config} state={room.state} selfId={me} teacher send={send} busy={busy && !robot} renderItem={renderItem} fit pane={extras} />}
      </div>}
    </div></EveryoneNames.Provider>;
  }
  if (!view?.state || !view.config) return <div className="ca ca-start" data-at={activityId}><GameBox config={config} note={view?.message || 'Keep this page open. Your activity will appear here.'}><GameBoxWaiting>{view?.pending && view.teams ? 'Waiting for your teacher to start' : view?.pending ? 'Your group is not ready yet' : auto === false ? 'Waiting for your teacher to start' : 'Getting your activity ready…'}</GameBoxWaiting></GameBox>{error && <p role="alert">{error}{connectionFailed&&<button type="button" className="btn" onClick={()=>setSubscriptionTry(n=>n+1)}>Reconnect</button>}</p>}</div>;
  const ownGame = () => { setOffer(false); void request({ op: 'alone' }); };
  return <div data-at={activityId} data-point-room={pointRoom(view.config, view.roomId)} className={'gb-host' + (opening ? ' gb-is-opening' : '')}>{opening && <GameBoxOpening config={view.config} />}{offer && inGroup && <div className="ca-own-game" role="status"><p>The others aren’t here now.</p><button type="button" className="btn primary" disabled={busy} onClick={ownGame}>Play on your own</button></div>}<ActivityStage classId={classId} config={view.config} state={view.state} selfId={user?.uid ?? ''} send={send} busy={busy && !robot} error={error} renderItem={renderItem} fit /></div>;
}
