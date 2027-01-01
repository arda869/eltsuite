import { VisitedSpace } from '../../lib/followWay';
import { dayDiff } from '../../lib/days';
import { serverNow } from '../../lib/serverTime';
import { PaneTabs, type PaneTab } from '../PaneTabs';
import { RecordingNotice } from '../LessonRecording';
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { JoinHelp } from '../JoinHelp';
import { createPortal } from 'react-dom';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { postAnnouncement } from '../../lib/announce';
import { ask, tell } from '../../lib/ask';
import { leaveCall, ringPerson, useDockCall, useOpenCall, type OpenCall } from '../../lib/calls';
import { callMe, clearError, host, isOwnClass, setMic, startEngine, toggleShare, useEngine, type Tile } from '../../lib/callEngine';
import { callStartError } from '../../lib/calls';
import type { ClassDoc } from '../../lib/classes';
import { familyOf, type GroupSet } from '../../lib/groups';
import { changeGroups, endGroups, groupsNow, LIVE_SET, startGroups, tellGroup, useReady, useRooms } from '../../lib/groupRooms';
import { isLive, micsStartOff, setLive, type LiveState } from '../../lib/live';
import { isOnline, type Presence } from '../../lib/presence';
import { cachedKey, loadKey, openCopy, type AnswerDoc } from '../../lib/tasks';
import type { AnswerKey } from '../../lib/questions';
import type { Task } from '../../lib/tasks';
import { apart, arrivals, checkPlan, clockText, DEFAULT_MINUTES, firstName, groupOf, groupState, leftAlone, letterOf, LOOSE, minutesText, mixPlan, moveTo, nameList, needsTeacher, neededSheet, numberOf, planFrom, putTogether, setSheet, startable, unplaced, type Check, type People, type Plan, type PlanGroup, type Work } from '../../lib/roomPlan';
import { setSignal, type Signal } from '../../lib/session';
import { Avatar } from '../avatars';
import { TaskRenderer } from '../TaskRenderer';
import { PersonSwitch, useCallKeys, Voices } from '../CallScreen';
import { UiIcon } from '../UiIcon';
import { DoorList } from '../DoorList';
import { classRoomUrl, joinClassVideo } from '../VideoCall';
import { ClassVideo, useVideoFolded, useVideoHost, VideoSlot, whoNow } from './ClassVideo';
import { ago, AnswerLine, answerText, Btn, CallControls, Ic, Menu, rightText, RTile, Sheet, workOf, type Choice } from './parts';

// The call inside an online lesson, for the teacher: people, groups and answers beside the task, or the
// task beside the people. The call itself is lib/callEngine, outside the page, so nothing here can
// drop it: if this screen stops, the call window takes over (see Safe in ./parts).

export type Stage = 'task' | 'video' | 'board' | 'listen' | 'compare';
type Props = {
  c: ClassDoc;
  live: LiveState | null;
  itemId: string;
  tasks: Task[];
  task: Task;
  sets: GroupSet[];
  roster: { id: string; name: string }[];
  presence: Presence[];
  signals: Record<string, Signal>;
  avatars: Record<string, string>;
  taskName?: string; // what the Task tab is called while the notebook is open
  answers: ReactNode; // the live answers grid
  /** Help them join may be drawn: this teacher edits the class, and the class can't see it. */ helpJoin?: boolean;
  sharing: boolean; // the page is on a shared screen, so nothing private is drawn on it
  pane: HTMLElement | null; // where the pane goes: beside the task, or its own window
  own: boolean; // the pane is in its own window
  only?: boolean; // the teacher is editing: the class video alone, over the settings' tabs
  center: HTMLElement | null;
  strip: HTMLElement | null; // on a phone, over the task
  classOpen: boolean; // on a phone, the pane under the strip: Your class in the bar opens it too
  onClass: () => void;
  see?: { id: string } | null; // a learner whose work to open (LivePanel)
  stage: Stage;
  setStage: (s: Stage) => void;
  onNext: (taskId: string) => void;
  onAnnounce: () => void;
  onAddTime: () => void;
  onPopOut: () => void;
  tools?: ReactNode; // the class's tools, in a tab of their own
  chat?: { node: ReactNode; count: number }; // the class chat beside this lesson
  toolsNote?: ReactNode; // the time left, beside that tab's name
  record?: ReactNode; // the lesson recording button (src/components/LessonRecording.tsx)
};

const readPlan = (key: string): Plan | null => {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null') as Plan | null;
  } catch {
    return null;
  }
};
const lastSeen = (ms?: number) => {
  if (!ms) return 'Not seen in this class yet';
  const n = dayDiff(ms, Date.now());
  const d = new Date(ms);
  return 'Last seen ' + (n <= 0 ? 'today' : n === 1 ? 'yesterday' : n < 7 ? `on ${d.toLocaleDateString('en-GB', { weekday: 'long' })}` : `on ${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}`);
};
const failed = 'Something went wrong. Check your connection and try again. You’re still in the call.';

export function LessonCall(p: Props) {
  const { c, live, itemId, tasks, task, sets, roster, presence, signals, avatars, stage, setStage } = p;
  const open = useOpenCall();
  const s = useEngine();
  const here = open?.classId === c.id;
  const visible = !!(p.pane || p.strip);
  useDockCall(c.id, here && visible);
  const note = useCallKeys(open, s);
  const [folded, setFolded] = useVideoFolded();
  const videoHost = useVideoHost(p.own);
  const [shownTab, setTab] = useState<PaneTab>('people');
  useEffect(() => { if (p.see) setTab('task'); }, [p.see]);
  const tab = shownTab === 'tools' && !p.tools ? 'people' : shownTab;
  const [now, setNow] = useState(serverNow());
  useEffect(() => {
    const t = window.setInterval(() => setNow(serverNow()), 1000);
    return () => window.clearInterval(t);
  }, []);

  // ---- who is here. One number everywhere: the learners in the lesson, as in the bar and on learners' screens.
  const hereNow = `${presence.filter((x) => x.itemId === itemId && isOnline(x)).length} here`;
  const rooms = useRooms(c.id, true);
  const ready = useReady(c.id, true);
  const running = !!live?.groupsOn && Object.values(rooms).some((r) => r.itemId === itemId);
  const people: People = useMemo(() => {
    const out: People = {};
    for (const l of roster) {
      const r = ready[l.id];
      const t = s.tiles.find((x) => x.key === l.id);
      const there = presence.some((x) => x.learnerId === l.id && x.itemId === itemId && isOnline(x));
      const room = rooms[l.id];
      const mates = Object.entries(ready).filter(([id, x]) => id !== l.id && room && rooms[id]?.group === room.group && x.inCall && x.away?.includes(l.id));
      const inIt = !!t || (!!r?.inCall && there && !mates.length);
      out[l.id] = { id: l.id, name: l.name, here: inIt, voice: r?.voice ?? 'unknown', weak: r?.net === 'weak' || t?.network === 'bad', lost: running && !!room && !inIt };
    }
    return out;
  }, [roster, ready, s.tiles, presence, rooms, running, itemId]);
  const name = (id: string) => firstName(people[id]?.name ?? '');
  const face = (id: string, size: number) => <Avatar k={avatars[id]} name={people[id]?.name} size={size} />;

  // ---- the task and its sheets
  const groupTask = (running && tasks.find((t) => t.id === live?.groupsOn?.taskId)) || task;
  const family = useMemo(() => {
    const f = familyOf(tasks, groupTask);
    return f.length > 1 && (!f[0].dist || ['same', 'role'].includes(f[0].dist.mode)) ? f : f.slice(0, 1);
  }, [tasks, groupTask]);
  const sheets = family.length;
  const mainTasks = tasks.filter((t) => t.kind !== 'section' && !(t.family && t.family !== t.id));
  const place = mainTasks.findIndex((t) => t.id === familyOf(tasks, task)[0]?.id) + 1;

  const next = mainTasks[place] && !mainTasks[place].locked ? mainTasks[place] : undefined;

  // ---- answers, for the groups' own list
  const ids = family.map((t) => t.id).join('|');
  const [docs, setDocs] = useState<AnswerDoc[]>([]);
  useEffect(() => {
    setDocs([]);
    if (!ids) return;
    return onSnapshot(query(collection(db, 'classes', c.id, 'answers'), where('taskId', 'in', ids.split('|').slice(0, 10))), (x) => setDocs(x.docs.map((d) => d.data() as AnswerDoc)), () => {});
  }, [c.id, ids]);
  // The answer keys: a class lesson keeps them apart from its tasks, for its teachers only.
  const [keys, setKeys] = useState<Record<string, AnswerKey>>({});
  useEffect(() => {
    let on = true;
    for (const id of ids.split('|').filter(Boolean)) void loadKey(c.id, itemId, id).then((k) => on && setKeys((x) => ({ ...x, [id]: k })), () => {});
    return () => void (on = false);
  }, [c.id, itemId, ids]);
  const parts = useMemo(() => family.map((t) => (t.content ? openCopy(t.content, keys[t.id] ?? cachedKey(c.id, itemId, t.id) ?? {}) : null)), [family, keys, c.id, itemId]);
  const docOf = (id: string, sheet: number | null) => docs.find((d) => d.learnerId === id && d.taskId === family[sheet ?? 0]?.id);
  const work = (id: string, sheet: number | null): Work => {
    const i = sheet ?? 0;
    const d = docOf(id, sheet);
    return workOf(parts[i]?.content, parts[i]?.key, d?.responses, d?.updatedAt?.toMillis?.());
  };

  // ---- the plan, the teacher's own until they start
  const planKey = `elt.groupPlan:${c.id}:${itemId}:${family[0]?.id ?? ''}`;
  const rosterIds = roster.map((l) => l.id);
  const first = (): Plan => {
    const saved = readPlan(planKey);
    if (saved?.groups?.length) return { ...saved, groups: planFrom({ id: saved.from, groups: saved.groups.map((g) => ({ id: g.id, name: '', members: g.seats.map((x) => x.id) })) }, sheets, rosterIds, Object.fromEntries(saved.groups.flatMap((g) => g.seats.filter((x) => x.sheet !== null).map((x) => [x.id, x.sheet as number])))).groups };
    const dist = family[0]?.dist;
    const set = sets.find((x) => x.id === dist?.groupSetId) ?? sets.find((x) => x.id !== LIVE_SET && x.groups.some((g) => g.members.length)) ?? sets.find((x) => x.id === LIVE_SET);
    return set ? planFrom(set, sheets, rosterIds, dist?.mode === 'role' ? dist.sheets : {}) : mixPlan(rosterIds.filter((id) => people[id]?.here), sheets);
  };
  const [plan, setPlanState] = useState<Plan>({ from: '', groups: [], minutes: DEFAULT_MINUTES });
  const planFor = useRef('');
  const wants = `${planKey}:${sets.length > 0}:${rosterIds.length}`;
  useEffect(() => {
    if (!rosterIds.length || planFor.current === wants) return;
    planFor.current = wants;
    setPlanState(first());
  }, [wants]); // eslint-disable-line react-hooks/exhaustive-deps
  const setPlan = (next: Plan) => {
    setPlanState(next);
    try {
      localStorage.setItem(planKey, JSON.stringify(next));
    } catch {
      /* kept on this screen only */
    }
  };
  const edit = (groups: PlanGroup[]) => setPlan({ ...plan, groups });
  const bodyRef = useRef<HTMLDivElement>(null);
  useWholeRows(bodyRef, tab === 'groups' && !running && visible);
  const [left, setLeft] = useState<string[]>([]); // notes the teacher has answered with “wait” or “leave it”
  const leftIds = (kind: 'alone' | 'late') => left.flatMap((k) => (k.startsWith(kind + ':') ? [k.slice(kind.length + 1)] : []));
  const checks = checkPlan(plan.groups, people, sheets, leftIds('alone')).filter((x) => !left.includes(checkKey(x)));

  // ---- groups that are working
  const groups = useMemo(() => groupsNow(rooms, sets.find((x) => x.id === LIVE_SET)), [rooms, sets]);
  const lesson = { classId: c.id, itemId, fam: family, tasks, sets, roster: rosterIds, people };
  const [busy, setBusy] = useState('');
  const guard = async (what: string, f: () => Promise<unknown>, message = failed) => {
    if (busy) return;
    setBusy(what);
    try {
      await f();
    } catch (e) {
      console.error(e);
      // Out of rooms or minutes: the reason, in the words it came with.
      const why = String((e as { code?: string }).code ?? '').includes('resource-exhausted') ? (e as Error).message + ' Nobody has moved.' : '';
      void tell(why || callStartError(e, message));
    } finally {
      setBusy('');
    }
  };
  // The teacher's microphone is off while groups work, and comes back as it was before them.
  const micNow = useRef(s.mic), micBefore = useRef(false);
  micNow.current = s.mic;
  const start = () =>
    guard('Opening the rooms…', async () => {
      const was = micNow.current;
      await startGroups(lesson, plan, (n) => setBusy(n === 1 ? 'Opening the room…' : `Opening ${n} rooms…`));
      setLeft([]);
      micBefore.current = was;
      setMic(false);
      setStage('board');
      setTab('groups');
    }, 'We couldn’t start the groups. Everyone is still in the main room. Try again in a moment.');
  const put = (id: string, to: string, sheet: number | null) => guard('Moving…', () => changeGroups(lesson, moveTo(groups, id, to, sheet, sheets), rooms));
  const waiting = running ? arrivals(groups, people, sheets, leftIds('late')) : [];
  // Worked out as if those who have just arrived had their place, so one place is offered once.
  const after = waiting.reduce((g, a) => moveTo(g, a.id, a.to, a.sheet, sheets), groups);
  const pairs = running ? apart(after, people, sheets, leftIds('alone')) : [];
  const alone = running ? leftAlone(after, people, sheets, leftIds('alone')) : [];
  const handIds = Object.values(signals).filter((x) => x.hand).map((x) => x.learnerId);
  const stuckIds = Object.values(signals).filter((x) => x.stuck).map((x) => x.learnerId);
  const sign = (id: string) => (handIds.includes(id) ? <span className="rm-sign"><Ic n="hand" s={14} />Hand up</span> : stuckIds.includes(id) ? <span className="rm-sign"><UiIcon name="stuck" size={14} />Stuck</span> : null);

  // ---- going to a group: one room at a time, on the same call
  const at = here ? open?.group ?? null : null;
  const [mode, setMode] = useState<'listen' | 'join'>('listen');
  const visit = async (g: PlanGroup, how: 'listen' | 'join') => {
    const url = rooms[g.seats[0].id]?.url;
    if (!url) return;
    setMode(how);
    setStage('listen');
    setTab('groups');
    void tellGroup(c.id, rooms, g.id, { name: live?.teacherName || callMe().name.split(' ')[0], mode: how }).catch(() => {});
    if (at === g.id) return void setMic(how === 'join');
    await joinClassVideo(c, true, { url, title: `Group ${numberOf(groups, g.id)}`, group: g.id }, { camOff: true, micOff: how === 'listen' });
  };
  const leaveGroup = async (to: Stage = 'board') => {
    setStage(to);
    void tellGroup(c.id, rooms, null, null).catch(() => {});
    await joinClassVideo(c, true, undefined, { micOff: true });
  };
  const micBack = async () => {
    const on = micBefore.current;
    if (at) await joinClassVideo(c, true, undefined, { micOff: !on });
    else if (on) setMic(true);
  };
  const bringBack = () =>
    guard('Bringing everyone back…', async () => {
      await endGroups(c.id, rooms);
      await micBack();
      setStage('task');
      setTab('task');
    }, 'We couldn’t bring everyone back. Check your connection and try again.');
  // A group's room that won't open never costs the teacher the call: back to the main room.
  useEffect(() => {
    if (here && at && s.status === 'error') {
      void leaveGroup();
      void tell('We couldn’t open that group’s room. You’re back in the main room, and the group is still working.');
    }
  }, [at, s.status]); // eslint-disable-line react-hooks/exhaustive-deps
  // Records left by a lesson that closed without bringing everyone back.
  useEffect(() => {
    const old = Object.values(rooms);
    if (!old.length || busy || (live?.groupsOn && old.some((r) => r.itemId === itemId))) return;
    const t = window.setTimeout(() => void endGroups(c.id, rooms).catch(() => {}), 8000);
    return () => window.clearTimeout(t);
  }, [rooms, live?.groupsOn, busy]); // eslint-disable-line react-hooks/exhaustive-deps
  // Opening the lesson again while groups work: their list, not the empty task.
  const seen = useRef(false);
  useEffect(() => {
    if (running && !seen.current) {
      if (stage === 'task') (setStage('board'), setTab('groups'));
      if (at) setStage('listen');
    }
    const ended = seen.current && !running;
    seen.current = running;
    if (!running && (stage === 'board' || stage === 'listen')) setStage('task');
    if ((ended || (!running && at)) && here && isLive(live)) void micBack();
  }, [running]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!live?.compare && stage === 'compare') setStage('task');
  }, [!live?.compare]); // eslint-disable-line react-hooks/exhaustive-deps

  const [sent, setSent] = useState('');
  const askAgain = async (g: PlanGroup, about: string) => {
    try {
      await postAnnouncement(c.id, { text: 'Look at your answer again. Is it right for everyone in your group?', to: g.seats.map((x) => x.id), chime: true, byName: live?.teacherName || callMe().name });
      setSent(g.id + about);
    } catch {
      void tell(failed);
    }
  };

  // ---- what the class looks at
  const learnersWatch = live?.show === 'teacher' && !running;
  const showTask = () => {
    void setLive(c.id, { show: 'task', sync: true, taskId: task.id }).catch(() => void tell(failed));
    setStage('task');
  };
  const videoFirst = () => {
    if (!running) void setLive(c.id, { show: 'teacher' }).catch(() => {});
    setStage('video');
  };
  const micsOff = micsStartOff(live, roster.length);
  const mics = (v: 'off' | 'on', cmd: 'mute' | 'askMic') => {
    void setLive(c.id, { mics: v }).catch(() => {});
    host(cmd);
  };

  // ---- compare two groups' answers
  const [picked, setPicked] = useState<string[]>([]);
  const shownGroups = running ? groups : lastGroups(sets, family[0]?.dist?.sheets, family, itemId);
  const answerOf = (g: PlanGroup) => {
    const best = [...g.seats].sort((a, b) => work(b.id, b.sheet).answered - work(a.id, a.sheet).answered)[0];
    return best ? answerText(parts[best.sheet ?? 0]?.content, docOf(best.id, best.sheet)?.responses) : '';
  };
  const compare = live?.compare && family.some((t) => t.id === live.compare?.taskId) ? live.compare : null;
  const showTwo = () =>
    guard('Showing…', async () => {
      const answers = picked.flatMap((id) => {
        const g = shownGroups.find((x) => x.id === id);
        return g ? [{ group: g.id, text: answerOf(g), who: g.seats.map((x) => ({ sheet: x.sheet, name: null })) }] : [];
      });
      await setLive(c.id, { compare: { taskId: family[0].id, title: family[0].title || 'Task', answers, at: Date.now() } });
      setStage('compare');
    });
  const reveal = (which?: [number, number]) => {
    if (!compare) return;
    const all = compare.answers.every((a) => a.who.every((w) => w.name));
    void setLive(c.id, {
      compare: {
        ...compare,
        answers: compare.answers.map((a, i) => ({ ...a, who: a.who.map((w, j) => (which && (which[0] !== i || which[1] !== j) ? w : { ...w, name: !which && all ? null : which && w.name ? null : name(shownGroups.find((g) => g.id === a.group)?.seats[j]?.id ?? '') })) })),
      },
    }).catch(() => void tell(failed));
  };
  const stopCompare = () => (void setLive(c.id, { compare: null }).catch(() => void tell(failed)), setStage('task'), setPicked([]));

  if (!here || !open || !visible) return here ? <Voices tiles={s.tiles} /> : null;

  const leave = async () => {
    if (running && !(await ask('Leave the video? Your groups will carry on without you. If you’ve finished, bring everyone back first.', { ok: 'Leave the video' }))) return;
    if (!running && s.tiles.some((t) => !t.local && roster.some((r) => r.id === t.key)) && !(await ask('Leave the video? The lesson goes on, and your learners stay in the video.', { ok: 'Leave the video' }))) return;
    if (at) void tellGroup(c.id, rooms, null, null).catch(() => {});
    if (s.sharing) toggleShare();
    leaveCall();
  };

  // ================================================================ pieces
  const tileName = (t: Tile) => (t.local ? 'You' : firstName(t.name));
  const handOf = (t: Tile) => !!t.key && handIds.includes(t.key);
  const hands = Object.entries(signals).filter(([, x]) => x.hand).sort(([, a], [, b]) => (a.handAt ?? 0) - (b.handAt ?? 0));
  const missing = roster.filter((l) => !people[l.id]?.here && !rooms[l.id]);
  const hereList = roster.filter((l) => people[l.id]?.here);
  const title = groupTask.title || 'This task';

  const handsPart = hands.length > 0 && (
    <section>
      <span className="rm-k rm-between">
        Hands up
        {hands.length > 1 && <button type="button" className="rm-link" onClick={() => hands.forEach(([uid]) => setSignal(c.id, uid, { hand: false }))}>Lower all</button>}
      </span>
      {hands.map(([uid, h]) => (
        <div className="rm-row" key={uid}>
          {face(h.learnerId, 28)}
          <span className="g"><b>{firstName(h.name)}</b><small>{waited(now - (h.handAt ?? now))}</small></span>
          <Btn size="sm" aria-label={`Lower ${firstName(h.name)}’s hand`} onClick={() => setSignal(c.id, uid, { hand: false })}>Lower</Btn>
        </div>
      ))}
    </section>
  );
  const missingPart = missing.length > 0 && <Missing helps={p.helpJoin ? c : undefined} list={missing} face={face} seen={(id) => { const x = presence.find((y) => y.learnerId === id); return x && x.itemId === itemId && isOnline(x) ? 'In the lesson, not in the call' : lastSeen(x?.at?.toMillis?.()); }} open={open.group ? { ...open, url: classRoomUrl(c), title: c.name } : open} now={now} />;

  // Everyone in the call: a hand, somebody stuck or a problem first.
  const about = (id: string) => {
    const x = people[id];
    // “Blocked” comes from the learner's own screen while the steps are open there (LearnerCall).
    return x?.voice === 'blocked' ? `Microphone blocked. ${name(id)} can see how to fix this.` : x?.voice === 'listening' ? 'Listening only' : x?.weak ? 'Weak connection' : '';
  };
  const turn = (id: string) => (handIds.includes(id) ? 0 : stuckIds.includes(id) ? 1 : about(id) ? 2 : 3);
  const inCall = [...hereList].sort((a, b) => turn(a.id) - turn(b.id));
  const peoplePane = (
    <>
      {handsPart}
      {!open.group && <DoorList classId={c.id} />}
      {missingPart}
      {inCall.length > 0 && (
        <section>
          <span className="rm-k">In the call</span>
          {inCall.map((l) => {
            const t = s.tiles.find((x) => x.key === l.id);
            const mic = t ? t.audio : !!ready[l.id]?.mic;
            const g = groupOf(groups, l.id);
            const why = about(l.id) || (running && g ? `Group ${numberOf(groups, g.id)}` : '');
            return (
              <div className="rm-row" key={l.id}>
                {face(l.id, 28)}
                <span className="g"><b>{name(l.id)}{sign(l.id)}</b>{why && <small className={['blocked', 'listening'].includes(people[l.id]?.voice) ? 'w' : ''}>{why}</small>}</span>
                <PersonSwitch what="mic" on={mic} name={name(l.id)} id={t?.id} />
                {t && <PersonSwitch what="cam" on={t.video} name={name(l.id)} id={t.id} />}
              </div>
            );
          })}
        </section>
      )}
    </>
  );
  // Off for the class, but somebody has turned theirs on: whose.
  const talking = s.tiles.filter((t) => !t.local && t.audio && people[t.key ?? '']).map((t) => firstName(t.name));
  const onNow = talking.length > 3 ? `${talking.length} learners’ microphones are on.` : talking.length ? `${nameList(talking.map((x) => `${x}’s`))} ${talking.length > 1 ? 'microphones are' : 'microphone is'} on.` : '';
  const micsRow = (
    <div className="rm-row rm-muted rm-foot">
      <Ic n={micsOff ? 'micOff' : 'mic'} s={16} />
      <span className="g">{!micsOff ? 'Learners join with microphones on' : onNow ? `${onNow} The others are off while you explain.` : 'Microphones are off while you explain'}</span>
      <Menu size="sm" up name="Change learners’ microphones" label="Change" chevron={false} className="end" items={[
        { k: 'off', label: 'Turn off everyone’s', go: () => mics('off', 'mute') },
        { k: 'on', label: 'Ask everyone to turn theirs on', go: () => mics('on', 'askMic') },
      ]} />
    </div>
  );

  // ---- groups, before they start
  const planList: Choice[] = [
    ...sets.filter((x) => x.groups.some((g) => g.members.length)).sort((a, b) => Number(b.id === LIVE_SET) - Number(a.id === LIVE_SET)).map((x) => ({ k: x.id, label: x.id === LIVE_SET ? 'Groups from last time' : x.name, on: plan.from === x.id, go: () => (setLeft([]), setPlan(planFrom(x, sheets, rosterIds, {}, plan.minutes))) })),
    { k: 'mix', label: 'New groups, mixed', on: !plan.from, go: () => mix() },
  ];
  const mix = () => (setLeft([]), setPlan(mixPlan(hereList.length > 1 ? hereList.map((l) => l.id) : rosterIds, sheets, plan.minutes)));
  const loose = unplaced(plan.groups, rosterIds);
  const seatMenu = (id: string, sheet: number | null, from: string | null): Choice[] => [
    ...plan.groups.filter((g) => g.id !== from).map((g) => ({ k: g.id, label: `Move to Group ${numberOf(plan.groups, g.id)}`, go: () => edit(moveTo(plan.groups, id, g.id, undefined, sheets)) })),
    { k: 'new', label: 'Move to a new group', go: () => edit(moveTo(plan.groups, id, 'new', undefined, sheets)) },
    ...(from && sheets > 1 ? family.map((_, i) => ({ k: 's' + i, label: `Give sheet ${letterOf(i)}`, on: sheet === i, line: i === 0, go: () => edit(setSheet(plan.groups, id, i)) })) : []),
    ...(from ? [{ k: 'out', label: 'Leave out of the groups', line: true, go: () => (setLeft((l) => [...l, 'alone:' + id]), edit(moveTo(plan.groups, id, null))) }] : []),
  ];
  const status = (id: string) => {
    const x = people[id];
    return !x?.here ? <span className="rm-why">Not here yet</span> : x.voice === 'blocked' ? <span className="rm-why w">Microphone blocked</span> : x.voice === 'listening' ? <span className="rm-why w">Listening only</span> : x.weak ? <span className="rm-why">Weak connection</span> : null;
  };
  const seat = (id: string, sheet: number | null, from: string | null, last: boolean) => (
    <div key={id} className={'rm-row' + (people[id]?.here ? '' : ' away')} draggable data-learner={id} onDragStart={(e) => (e.dataTransfer.setData('text/plain', id), (e.dataTransfer.effectAllowed = 'move'))}>
      {face(id, 24)}
      <span className="g">{name(id)}</span>
      {status(id)}
      <Sheet n={sheet} />
      <Menu size="dots" className="end" up={last} chevron={false} name={`Move ${name(id)}`} label={<Ic n="more" s={16} />} items={seatMenu(id, sheet, from)} />
    </div>
  );
  const drop = (to: string) => ({
    onDragOver: (e: React.DragEvent) => (e.preventDefault(), e.currentTarget.classList.add('over')),
    onDragLeave: (e: React.DragEvent) => e.currentTarget.classList.remove('over'),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      e.currentTarget.classList.remove('over');
      const id = e.dataTransfer.getData('text/plain');
      if (rosterIds.includes(id)) edit(moveTo(plan.groups, id, to, undefined, sheets));
    },
  });
  const n = (g: string) => numberOf(plan.groups, g);
  // Who gets which sheet once they are together.
  const sheetsOf = (x: { ids: string[]; moves: { id: string; sheet: number | null }[] }, from: PlanGroup[]) => {
    const of = (id: string) => (x.moves.find((m) => m.id === id) ?? groupOf(from, id)?.seats.find((s) => s.id === id))?.sheet ?? null;
    return sheets > 1 ? ` Together, ${nameList(x.ids.map((id) => `${name(id)} has sheet ${letterOf(of(id))}`))}.` : '';
  };
  const checkNote = (x: Check) => {
    const skip = () => setLeft((l) => [...l, ...(x.kind === 'apart' ? x.ids.map((id) => 'alone:' + id) : [checkKey(x)])]);
    if (x.kind === 'apart')
      return (
        <div className="rm-note" key={checkKey(x)}>
          <span><Ic n="warn" s={18} /><span><b>{nameList(x.ids.map(name))} are each alone.</b>{sheetsOf(x, plan.groups)}</span></span>
          <span className="rm-acts">
            <Btn primary size="sm" onClick={() => edit(putTogether(plan.groups, x, sheets))}>Put {nameList(x.ids.map(name))} together</Btn>
            <Btn size="sm" onClick={skip}>Keep the groups as they are</Btn>
          </span>
        </div>
      );
    if (x.kind === 'alone')
      return (
        <div className="rm-note" key={checkKey(x)}>
          <span><Ic n="warn" s={18} /><span><b>{name(x.id)} has no partner.</b>{x.move && ' '}{x.move && (x.why?.kind === 'voice' ? `${name(x.why.id)} can’t speak yet, so Group ${n(x.move.to)} needs someone else who can.` : `Group ${n(x.move.to)} can be a group of three.`)}</span></span>
          <span className="rm-acts">
            {x.move && <Btn primary size="sm" onClick={() => edit(moveTo(plan.groups, x.id, x.move!.to, x.move!.sheet, sheets))}>Move {name(x.id)} to Group {n(x.move.to)}{x.move.sheet !== null && `, sheet ${letterOf(x.move.sheet)}`}</Btn>}
            <Btn size="sm" onClick={skip}>{x.group.startsWith(LOOSE) ? `Leave ${name(x.id)} out` : x.waitFor.length ? `Wait for ${nameList(x.waitFor.map(name))}` : 'Keep the group as it is'}</Btn>
          </span>
        </div>
      );
    if (x.kind === 'missing')
      return (
        <div className="rm-note" key={checkKey(x)}>
          <span><Ic n="warn" s={18} /><span><b>Nobody here in Group {n(x.group)} has sheet {nameList(x.sheets.map(letterOf))}.</b> They need it to do this task.</span></span>
          <span className="rm-acts">
            {x.fix && <Btn primary size="sm" onClick={() => edit(setSheet(plan.groups, x.fix!.id, x.fix!.sheet))}>Give {name(x.fix.id)} sheet {letterOf(x.fix.sheet)}</Btn>}
            <Btn size="sm" onClick={skip}>Keep the group as it is</Btn>
          </span>
        </div>
      );
    return (
      <div className="rm-note" key={checkKey(x)}>
        <span><Ic n="warn" s={18} /><span><b>{nameList(x.ids.map(name))} can’t speak yet.</b> Group {n(x.group)} would be silent. Move someone there, or ask them to allow their microphones.</span></span>
        <span className="rm-acts"><Btn size="sm" onClick={skip}>Keep the group as it is</Btn></span>
      </div>
    );
  };
  const can = startable(plan.groups, people).length > 0;
  // Beside the groups' own menu, so the time is always in sight and the list keeps its room.
  const timeRow = (
      <Menu className="end rm-time" name="Change the time" label={<><Ic n="clock" s={16} />{minutesText(plan.minutes)}</>} items={[3, 5, 8, 10, 15, 20, 0].map((m) => ({ k: String(m), label: minutesText(m), on: plan.minutes === m, go: () => setPlan({ ...plan, minutes: m }) }))} />
  );
  const planPane = (
    <>
      <div className="rm-row">
        <Menu className="wide" name="Which groups" label={<span className="g">{plan.from ? (plan.from === LIVE_SET ? 'Groups from last time' : sets.find((x) => x.id === plan.from)?.name ?? 'Groups') : 'New groups, mixed'}</span>} items={planList} />
        {timeRow}
        <Btn icon="mix" onClick={mix}>Mix</Btn>
      </div>
      {!plan.groups.length && <p className="rm-soft">No groups yet. They’ll appear here when learners join, or choose Mix.</p>}
      <div className="rm-plan" role="list" aria-label="Groups">
        {plan.groups.map((g, i) => (
          <div key={g.id} className="rm-group" role="listitem" aria-label={`Group ${i + 1}`} {...drop(g.id)}>
            <span className="n">{i + 1}</span>
            <div>{g.seats.map((x) => seat(x.id, x.sheet, g.id, i > 2 && i >= plan.groups.length - 2))}</div>
          </div>
        ))}
        {loose.length > 0 && (
          <div className="rm-group" role="listitem" aria-label="Not in a group">
            <span className="n">–</span>
            <div><span className="rm-soft">Not in a group</span>{loose.map((id) => seat(id, null, null, plan.groups.length > 2))}</div>
          </div>
        )}
      </div>
    </>
  );
  const planFoot = (
    <div className="rm-foot rm-start">
      {checks.length > 0 && checkNote(checks[0])}
      {checks.length > 1 && <span className="rm-soft c">And {checks.length - 1} more {checks.length > 2 ? 'groups' : 'group'} to look at</span>}
      <Btn primary size="big" disabled={!!busy || !can} onClick={() => void start()}>{busy || 'Start groups'}</Btn>
      <span className="rm-soft c" role="status">{can ? 'Nobody moves until you press this.' : 'Learners need to join the call first.'}</span>
    </div>
  );

  // ---- groups, while they work
  const states = groups.map((g) => {
    const w = g.seats.map((x) => work(x.id, x.sheet));
    const best = [...g.seats].sort((a, b) => work(b.id, b.sheet).answered - work(a.id, a.sheet).answered)[0];
    const done = groupState(w);
    const need = needsTeacher(g, people, [...handIds, ...stuckIds]);
    const right = w.find((x) => x.right !== null)?.right ?? null;
    const typing = g.seats.find((x) => now - (work(x.id, x.sheet).at ?? 0) < 6000);
    return { g, best, done, need, right, typing, any: w.some((x) => x.answered > 0) };
  });
  const pill = (x: (typeof states)[number]) =>
    x.need === 'hand' || x.need === 'quiet' ? <span className="rm-pill need">{x.need === 'hand' && !x.g.seats.some((y) => handIds.includes(y.id)) ? <UiIcon name="stuck" size={14} /> : <Ic n={x.need === 'hand' ? 'hand' : 'warn'} s={14} />}Needs you</span> : x.need === 'alone' ? <span className="rm-pill bad">{x.g.seats.length > 1 ? 'One learner left' : 'Only one learner'}</span> : x.done === 'submitted' ? <span className="rm-pill fin">Finished</span> : x.done === 'working' ? <span className="rm-pill">Working</span> : <span className="rm-pill">No answer yet</span>;
  const elsewhere = (id: string, sheet: number | null, key: string): Choice[] => groups.filter((g) => groupOf(groups, id)?.id !== g.id).map((g) => ({ k: key + g.id, label: `Group ${numberOf(groups, g.id)}`, go: () => void put(id, g.id, sheet !== null && sheets > 1 ? neededSheet(g.seats.filter((x) => people[x.id]?.here), sheets) : sheet) }));
  const late = [
    ...waiting.map((a) => {
      const g = groups.find((x) => x.id === a.to)!;
      const num = numberOf(groups, a.to);
      const lostOne = g.seats.find((x) => people[x.id]?.lost && x.sheet === a.sheet);
      return (
        <div className="rm-note blue row" role="status" key={'late:' + a.id}>
          {face(a.id, 28)}
          <span className="g"><b>{name(a.id)} has just arrived.</b> {a.why.kind === 'sheet' ? (lostOne ? `Group ${num} has just lost its only sheet ${letterOf(a.why.sheet)}.` : `Group ${num} has no sheet ${letterOf(a.why.sheet)}.`) : a.why.kind === 'voice' ? `${name(a.why.id)} in Group ${num} can’t speak.` : `Group ${num} can be a group of three.`}</span>
          <span className="rm-acts">
            <Btn primary size="sm" disabled={!!busy} onClick={() => void put(a.id, a.to, a.sheet)}>Put {name(a.id)} in Group {num}{a.sheet !== null && `, sheet ${letterOf(a.sheet)}`}</Btn>
            <Menu size="sm" className="end" name={`Another group for ${name(a.id)}`} label="Another group" items={[...elsewhere(a.id, a.sheet, 'x'), { k: 'stay', label: 'Stay in the main room', line: true, go: () => setLeft((l) => [...l, 'late:' + a.id]) }]} />
          </span>
        </div>
      );
    }),
    ...pairs.map((x) => (
      <div className="rm-note blue row" role="status" key={'apart:' + x.ids.join()}>
        {face(x.ids[0], 28)}
        <span className="g"><b>{nameList(x.ids.map(name))} are each alone.</b>{sheetsOf(x, groups)}</span>
        <span className="rm-acts">
          <Btn primary size="sm" disabled={!!busy} onClick={() => void guard('Moving…', () => changeGroups(lesson, putTogether(groups, x, sheets), rooms))}>Put {nameList(x.ids.map(name))} together</Btn>
          <Btn size="sm" onClick={() => setLeft((l) => [...l, ...x.ids.map((id) => 'alone:' + id)])}>Keep the groups as they are</Btn>
        </span>
      </div>
    )),
    ...alone.map((a) => (
      <div className="rm-note blue row" role="status" key={'alone:' + a.id}>
        {face(a.id, 28)}
        <span className="g"><b>{name(a.id)} has no partner.</b>{a.lost.length > 0 && ` ${nameList(a.lost.map(name))} lost the connection.`}</span>
        <span className="rm-acts">
          <Btn primary size="sm" disabled={!!busy} onClick={() => void put(a.id, a.to, a.sheet)}>Move {name(a.id)} to Group {numberOf(groups, a.to)}{a.sheet !== null && `, sheet ${letterOf(a.sheet)}`}</Btn>
          <Btn size="sm" onClick={() => setLeft((l) => [...l, 'alone:' + a.id])}>{a.lost.length ? `Wait for ${nameList(a.lost.map(name))}` : 'Keep the group as it is'}</Btn>
        </span>
      </div>
    )),
  ];
  const board = (
    <div className="rm-stage rm-board">
      <header>
        <span className="g"><b className="rm-h">{title}</b><span className="rm-soft">In groups · {states.filter((x) => x.done === 'submitted').length} of {groups.length} have an answer</span></span>
        <Btn size="bar" onClick={() => setStage('task')}>Show the task</Btn>
      </header>
      {late}
      {states.map((x, i) => (
        <article key={x.g.id} className={'rm-line-row' + (x.need ? ' need' : '')} aria-label={`Group ${i + 1}`}>
          <b className="rm-num">{i + 1}</b>
          <span className="rm-who">
            {x.g.seats.map((y) => {
              const q = people[y.id];
              return (
                <span key={y.id}>
                  {face(y.id, 22)}{name(y.id)}<Sheet n={y.sheet} />
                  {sign(y.id)}
                  {q?.lost ? <small className="bad">Lost connection</small> : q?.voice === 'blocked' ? <small className="w">Microphone blocked</small> : q?.voice === 'listening' ? <small className="w">Listening only</small> : q?.weak ? <small>Weak connection</small> : null}
                </span>
              );
            })}
          </span>
          <span className="rm-ans">
            <AnswerLine content={parts[x.best?.sheet ?? 0]?.content} responses={x.best ? docOf(x.best.id, x.best.sheet)?.responses : undefined} />
            {x.typing ? <span className="rm-soft">{name(x.typing.id)} is typing…</span> : x.right === true ? <span className="rm-good"><Ic n="check" s={15} />Matches the answer key</span> : x.right === false ? <span className="rm-bad"><Ic n="warn" s={15} />Doesn’t match the answer key</span> : !x.any ? <span className="rm-soft">Nothing yet</span> : null}
          </span>
          <span className="rm-end">
            {pill(x)}
            <span className="rm-acts">
              <Btn size="sm" icon="ear" aria-label={`Listen to Group ${i + 1}`} onClick={() => void visit(x.g, 'listen')}>Listen</Btn>
              <Btn size="sm" aria-label={`Join Group ${i + 1}`} onClick={() => void visit(x.g, 'join')}>Join</Btn>
            </span>
          </span>
        </article>
      ))}
    </div>
  );
  const visited = groups.find((g) => g.id === at) ?? null;
  const others = states.filter((x) => x.g.id !== at);
  const runPane = (
    <>
      {!visited && <span className="rm-soft">You’re in the main room. Nobody in the groups can hear you. Choose Listen or Join to go to a group.</span>}
      {stage !== 'board' && !visited && !p.sharing && <Btn size="bar" icon="groups" onClick={() => setStage('board')}>See all the groups</Btn>}
      {(visited || p.strip) && (
        <section>
          <span className="rm-k">{visited ? 'Other groups' : 'Groups'}</span>
          {others.map((x) => (
            <button type="button" className="rm-other" key={x.g.id} aria-label={`Listen to Group ${numberOf(groups, x.g.id)}`} onClick={() => void visit(x.g, 'listen')}>
              <b className="rm-num">{numberOf(groups, x.g.id)}</b><span className="g">{x.g.seats.map((y) => name(y.id)).join(', ')}</span>{pill(x)}
            </button>
          ))}
        </section>
      )}
      <section className="rm-stack">
        <span className="rm-k">All groups</span>
        <Btn size="bar" icon="chat" className="l" onClick={p.onAnnounce}>Send a message</Btn>
        {live?.timer && !live.timer.up && <Btn size="bar" icon="clock" className="l" onClick={p.onAddTime}>Add 2 minutes</Btn>}
        {visited && <Btn size="bar" icon="back" className="l" disabled={!!busy} onClick={() => void bringBack()}>{busy || 'Bring everyone back'}</Btn>}
      </section>
      {!visited && live?.timer && (
        <section><span className="rm-k">What happens next</span><p className="rm-soft">Learners see “1 minute left” at 1:00. When time is up, they stay in their groups until you bring them back.</p></section>
      )}
    </>
  );
  const runFoot = visited ? (
    <div className="rm-foot rm-row">
      {mode === 'listen' ? (
        <>
          <Hold />
          <Btn size="big" icon="door" onClick={() => void visit(visited, 'join')}>Join</Btn>
        </>
      ) : (
        <Btn size="big" icon="ear" onClick={() => void visit(visited, 'listen')}>Go back to listening</Btn>
      )}
    </div>
  ) : (
    <div className="rm-foot"><Btn primary size="big" icon="back" disabled={!!busy} onClick={() => void bringBack()}>{busy || 'Bring everyone back'}</Btn></div>
  );

  const right = visited ? rightText(parts[0]?.content, parts[0]?.key) : '';
  const listen = visited && (
    <div className="rm-stage rm-listen">
      <div className="rm-note green row" role="status">
        <Ic n={mode === 'join' ? 'door' : 'ear'} s={20} />
        <span className="g">{s.status !== 'joined' ? <b>Going to Group {numberOf(groups, visited.id)}…</b> : mode === 'join' ? <><b>You’re in Group {numberOf(groups, visited.id)}.</b> They can hear you.</> : <><b>You’re listening to Group {numberOf(groups, visited.id)}.</b> They can see that you’re here. {s.mic ? 'They can hear you now.' : 'They can’t hear you.'}</>}</span>
        <Btn size="sm" onClick={() => void leaveGroup()}>{mode === 'join' ? 'Leave the group' : 'Stop listening'}</Btn>
      </div>
      {(() => {
        const x = states.find((y) => y.g.id === visited.id);
        const theirs = answerOf(visited);
        return right || x?.right !== null ? (
          <div className="rm-card rm-only"><span className="g"><b>Learners don’t see this.</b> {theirs ? <span className={x?.right === false ? 'rm-bad' : ''}>Their answer is {dot(theirs)}</span> : 'They have no answer yet.'} {right && <span className="rm-good">The right answer is {dot(right)}</span>}</span>
            {x?.right === false && <Btn size="bar" disabled={sent === visited.id + theirs} onClick={() => void askAgain(visited, theirs)}>{sent === visited.id + theirs ? 'We’ve asked them' : 'Ask them to check again'}</Btn>}</div>
        ) : null;
      })()}
      <div className="rm-sheets">
        {visited.seats.map((x) => {
          const w = work(x.id, x.sheet);
          return (
            <article key={x.id} className="rm-card" aria-label={`${name(x.id)}’s sheet`}>
              <header>{face(x.id, 28)}<b>{name(x.id)}</b><Sheet n={x.sheet} /><span className="g" /><span className="rm-soft">{people[x.id]?.lost ? 'Lost connection' : w.at ? `Typed ${ago(now - w.at)}` : 'Nothing typed yet'}</span></header>
              <VisitedSpace.Provider value={x.id}><TaskRenderer content={parts[x.sheet ?? 0]?.content ?? null} responses={docOf(x.id, x.sheet)?.responses ?? {}} results={null} disabled work classId={c.id} /></VisitedSpace.Provider>
            </article>
          );
        })}
      </div>
    </div>
  );

  // ---- video first
  const video = (
    <div className="rm-stage rm-video">
      <div className="rm-wall" style={{ ['--n' as string]: Math.min(4, Math.max(1, Math.ceil(Math.sqrt(s.tiles.length + missing.length * 0.2)))) }}>
        {s.tiles.map((t) => <RTile key={t.id} t={t} s={s} name={tileName(t)} hand={handOf(t)} face={64} />)}
        {missing.slice(0, 1).map((l) => <span key={l.id} className="rm-tile rm-switch still">{face(l.id, 40)}{missing.length === 1 ? `${name(l.id)} isn’t here yet` : `${missing.length} learners aren’t here yet`}</span>)}
      </div>
      <div className="rm-card rm-taskbar">
        <span className="rm-ico"><Ic n="doc" s={20} /></span>
        <span className="g"><b className="rm-h">{task.title || 'This task'}</b><span className="rm-soft">{place > 0 && `Task ${place} of ${mainTasks.length}`}{family.length > 1 && !running && ` · ${nameList(family.map((_, i) => letterOf(i)))} sheets`}{!running && ` · ${learnersWatch ? 'learners are still looking at you' : 'learners can see the task'}`}</span></span>
        <Btn size="bar" onClick={() => setStage('task')}>Open the task just for me</Btn>
        {!running && <Btn size="bar" primary onClick={showTask}>Show the task to the class</Btn>}
      </div>
    </div>
  );

  // ---- compare
  const compareStage = compare && (
    <div className="rm-stage">
      <header className="rm-row"><span className="g"><b className="rm-h">{compare.title}</b><span className="rm-soft">The class sees these two answers now. {compare.answers.some((a) => a.who.some((w) => w.name)) ? 'They can see the names you’ve shown.' : 'They can’t see whose they are.'}</span></span>
        <Btn size="bar" onClick={() => reveal()}>{compare.answers.every((a) => a.who.every((w) => w.name)) ? 'Hide the names' : 'Show the names'}</Btn>
        <Btn size="bar" onClick={stopCompare}>Stop showing</Btn>
      </header>
      <CompareCards compare={compare} onWho={(i, j) => reveal([i, j])} />
    </div>
  );

  // ---- answers
  const answersPane = (
    <>
      {!p.taskName && shownGroups.length > 0 && (
        <section>
          <span className="rm-k">Groups’ answers · choose two</span>
          {shownGroups.map((g, i) => {
            const text = answerOf(g);
            const on = picked.includes(g.id);
            return (
              <button type="button" key={g.id} className={'rm-pick' + (on ? ' on' : '')} aria-pressed={on} disabled={!text} onClick={() => setPicked((l) => (on ? l.filter((x) => x !== g.id) : [...l, g.id].slice(-2)))}>
                <b className="rm-num">{i + 1}</b><span className="g"><b>{text || 'No answer'}</b><small>{g.seats.map((x) => name(x.id)).join(', ')}</small></span>{on && <Ic n="check" s={18} />}
              </button>
            );
          })}
          {picked.length === 2 && !(compare && stage === 'compare') && <Btn primary size="big" className="mt" disabled={!!busy} onClick={() => void showTwo()}>Show these two to the class</Btn>}
          {!running && shownGroups.some((g) => groupState(g.seats.map((x) => work(x.id, x.sheet))) !== 'submitted') && (
            <div className="rm-row rm-muted top"><Ic n="groups" s={17} /><span className="g">{groupNames(shownGroups.flatMap((g, i) => (groupState(g.seats.map((x) => work(x.id, x.sheet))) !== 'submitted' ? [String(i + 1)] : [])))} didn’t finish. Their sheets are still open, so they can carry on.</span></div>
          )}
        </section>
      )}
      {p.answers}
    </>
  );
  const shareNote = (
    <div className="rm-stack">
      <p><b>The pane is hidden while you share your screen, so learners don’t see it.</b> Open it in a separate window to keep watching.</p>
      <Btn size="bar" icon="share" onClick={p.onPopOut}>Open in a separate window</Btn>
    </div>
  );
  const hide = p.sharing && !p.own && tab !== 'people';

  // The class video: the same pictures above every tab, for the room the teacher is in.
  const showVideo = !!p.only || stage !== 'video';
  const seats = visited && s.status === 'joined' ? visited.seats : null;
  const shownFaces = isOwnClass(open.url) ? s.tiles : s.tiles.slice(0, 11); // on our own tool a class is small, and all of it is here
  const classVideo = (
    <ClassVideo folded={folded} onFold={setFolded} now={visited ? `Group ${numberOf(groups, visited.id)} · ${whoNow(s, firstName, hereNow)}` : whoNow(s, firstName, hereNow)}
      line={visited ? (s.status === 'joined' ? `Group ${numberOf(groups, visited.id)}` : '') : running ? 'The main room' : hereNow}
      controls={p.only ? controls(true) : undefined} tools={<CallControls s={s} call={open} small plain />}>
      {visited && !seats ? <span className="rm-soft" role="status">Going to Group {numberOf(groups, visited.id)}…</span> : (
        <div className={'rm-grid' + (seats && seats.length < 3 ? ' few' : !seats && shownFaces.length > 9 ? ' many' : '')}>
          {seats?.map((x) => {
            const t = s.tiles.find((y) => y.key === x.id);
            return t ? <RTile key={x.id} t={t} s={s} name={name(x.id)} hand={handIds.includes(x.id)} sheet={x.sheet} /> : <span key={x.id} className="rm-tile"><span className="rm-off">{face(x.id, 36)}</span><span className="rm-name">{name(x.id)}</span><Sheet n={x.sheet} /><span className="rm-over"><Ic n="plug" s={13} />Not in the room</span></span>;
          })}
          {!seats && shownFaces.map((t) => <RTile key={t.id} t={t} s={s} name={tileName(t)} hand={handOf(t)} />)}
        </div>
      )}
      {!seats && s.tiles.length > shownFaces.length && <span className="rm-soft cv-more">And {s.tiles.length - shownFaces.length} more, listed in People</span>}
      {!seats && !running && !p.strip && !p.only && tab !== 'groups' && tab !== 'chat' && <button type="button" className="rm-b rm-large" onClick={videoFirst}><Ic n="grid" s={17} /><span className="g">See everyone large<small>Learners see you in a large window</small></span></button>}
    </ClassVideo>
  );

  const pane = (
    <div className="rm-pane" data-tab={tab}>
      {!p.strip && <RecordingNotice call={open} />}
      <PaneTabs tabs={['people', ...(p.chat ? ['chat' as const] : []), 'groups', 'task', ...(p.tools ? ['tools' as const] : [])]} count={p.chat?.count} tab={tab} onTab={setTab} names={p.taskName ? { task: p.taskName } : undefined} hand={handIds.length + stuckIds.length > 0} note={p.toolsNote} onPopOut={!p.own && !p.strip ? p.onPopOut : undefined} />
      {s.lost && <div className="rm-note" role="alert"><span><Ic n="plug" s={18} /><span><b>You’ve lost your connection.</b> We’re trying to reconnect you. The lesson and the answers are safe.</span></span></div>}
      {s.status === 'error' && !open.group && <div className="rm-note" role="alert"><span><Ic n="warn" s={18} /><span>{s.error || 'The call stopped.'}</span></span><span className="rm-acts"><Btn size="sm" primary onClick={() => void startEngine(open)}>Start video</Btn></span></div>}
      {s.status === 'joined' && (note || s.error) && <div className="rm-note" role="status"><span><span className="g">{note || s.error}</span>{s.error && !note && <button type="button" className="rm-link" onClick={clearError}>Close</button>}</span></div>}
      {showVideo && <VideoSlot host={videoHost} />}
      {learnersWatch && stage !== 'video' && <div className="rm-row rm-see"><Ic n="eye" s={16} /><span className="g">Learners see you in a large window</span><Btn size="sm" onClick={showTask}>Show the task</Btn></div>}
      <div className="rm-body" ref={bodyRef} role="tabpanel" aria-label={tab === 'people' ? 'People' : tab === 'chat' ? 'Chat' : tab === 'groups' ? 'Groups' : tab === 'tools' ? 'Tools' : p.taskName ?? 'Task'}>
        {s.status === 'joining' && !open.group && <span className="rm-soft" role="status">Joining the call…</span>}
        {tab === 'tools' ? p.tools : tab === 'chat' ? p.chat?.node : hide ? shareNote : tab === 'people' ? peoplePane : tab === 'groups' ? (running ? runPane : planPane) : answersPane}
      </div>
      {!hide && (tab === 'people' ? !running && micsRow : tab === 'groups' ? (running ? runFoot : planFoot) : tab === 'task' && next && !running && <div className="rm-foot"><Btn primary size="big" onClick={() => (setPicked([]), compare && stopCompare(), p.onNext(next.id))}>Next task: {next.title || 'Untitled task'}</Btn></div>)}
      {!p.strip && controls(false)}
    </div>
  );
  // “End the lesson” ends the video too, so leaving the video alone is in the menu, not a red button beside it.
  function controls(small: boolean, extra?: ReactNode) {
    return <CallControls s={s} call={open!} small={small} extra={extra} record={p.record} more={<button type="button" role="menuitem" onClick={leave}><span className="ks-tick" />Leave the video</button>} rows={[{ icon: 'leave', label: 'Leave the video', go: () => void leave() }]} />;
  }
  const stageNode = p.sharing && !p.own && (stage === 'board' || stage === 'listen') ? null : stage === 'video' ? video : stage === 'board' && running ? board : stage === 'listen' ? listen : stage === 'compare' ? compareStage : null;
  return (
    <>
      <Voices tiles={s.tiles} />
      {showVideo && createPortal(classVideo, videoHost)}
      {p.pane && createPortal(p.only ? <div className="rm-pane">{!p.own && <RecordingNotice call={open} />}<VideoSlot host={videoHost} /></div> : pane, p.pane)}
      {p.strip && createPortal(<PhoneStrip notice={<RecordingNotice call={open} />} title={visited ? `Group ${numberOf(groups, visited.id)}` : c.name} line={hands.length ? `${nameList(hands.map(([, h]) => firstName(h.name)))} ${hands.length === 1 ? 'has a hand up' : 'have hands up'}` : stuckIds.length ? `${nameList(stuckIds.map(name))} ${stuckIds.length === 1 ? 'is' : 'are'} stuck` : visited ? (mode === 'listen' ? 'Listening' : 'You’re with this group') : running ? `Groups working${live?.timer && !live.timer.up ? ` · ${clockText(live.timer.endsAt - now)}` : ''}` : hereNow} tile={s.tiles.find((t) => t.id === s.speaker) ?? s.tiles.find((t) => !t.local) ?? s.tiles[0]} s={s} label={tileName} controls={(extra) => controls(true, extra)} open={p.classOpen} onOpen={p.onClass}>{pane}</PhoneStrip>, p.strip)}
      {p.center && stageNode && createPortal(stageNode, p.center)}
    </>
  );
}

const dot = (t: string) => t.replace(/[.\s]+$/, '') + '.';
const checkKey = (x: Check) => (x.kind === 'alone' ? `alone:${x.id}` : `${x.kind}:${x.group}:${x.kind === 'missing' ? x.sheets.join() : x.ids.join()}`);
const groupNames = (list: string[]) => `${list.length === 1 ? 'Group' : 'Groups'} ${nameList(list)}`;
const waited = (ms: number) => (ms < 45_000 ? 'Just now' : minutesText(Math.max(1, Math.round(ms / 60_000))));
// The groups of the last breakout on this task, once everyone is back.
function lastGroups(sets: GroupSet[], given: Record<string, number> | undefined, family: Task[], itemId: string): PlanGroup[] {
  const set = sets.find((x) => x.id === LIVE_SET) as (GroupSet & { itemId?: string; taskId?: string }) | undefined;
  if (!set || set.itemId !== itemId || set.taskId !== family[0]?.id) return [];
  return set.groups.filter((g) => g.members.length).map((g) => ({ id: g.id, seats: g.members.map((id) => ({ id, sheet: family.length > 1 ? given?.[id] ?? 0 : null })) }));
}

// Your microphone is on only while this is held, with the mouse, a finger or the space bar.
function Hold() {
  const [on, setOn] = useState(false);
  const [quick, setQuick] = useState(0); // let go at once: they were not heard
  const live = useRef(false), from = useRef(0);
  useEffect(() => {
    if (!quick) return;
    const t = window.setTimeout(() => setQuick(0), 2500);
    return () => window.clearTimeout(t);
  }, [quick]);
  const set = (v: boolean) => {
    if (live.current === v) return;
    live.current = v;
    if (v) from.current = Date.now();
    setQuick(!v && Date.now() - from.current < 500 ? Date.now() : 0);
    setOn(v);
    setMic(v);
  };
  useEffect(() => () => void (live.current && setMic(false)), []);
  return (
    <Btn primary size="big" icon="talk" className={'rm-hold' + (on ? ' on' : '')} aria-pressed={on} onPointerDown={(e) => (e.currentTarget.setPointerCapture?.(e.pointerId), set(true))} onPointerUp={() => set(false)} onPointerCancel={() => set(false)} onBlur={() => set(false)} onContextMenu={(e) => e.preventDefault()} onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && (e.preventDefault(), set(true))} onKeyUp={(e) => (e.key === ' ' || e.key === 'Enter') && set(false)}>
      <span aria-live="polite">{on ? 'They can hear you' : quick ? 'Keep pressing while you talk' : 'Hold to talk'}</span>
    </Btn>
  );
}

// The groups' list ends between two learners, never half way through one: what is left over goes under it.
function useWholeRows(ref: React.RefObject<HTMLDivElement>, on: boolean) {
  useEffect(() => {
    const el = ref.current;
    if (!el || !on) return;
    const fit = () => {
      if (el.scrollTop > 0) return;
      const had = parseFloat(el.style.marginBottom) || 0, end = el.getBoundingClientRect().bottom + had;
      const rows = [...el.querySelectorAll('.rm-plan .rm-row')].map((r) => r.getBoundingClientRect().bottom);
      const more = rows.some((b) => b > end), last = Math.max(0, ...rows.filter((b) => b <= end - 2));
      const gap = more && last ? Math.max(0, Math.floor(end - last - 2)) : 0;
      if (gap !== had) el.style.marginBottom = gap ? `${gap}px` : '';
      el.classList.toggle('more', more);
    };
    fit();
    const see = new ResizeObserver(fit);
    see.observe(el);
    const list = el.querySelector('.rm-plan');
    if (list) see.observe(list);
    return () => (see.disconnect(), (el.style.marginBottom = ''), el.classList.remove('more'));
  });
}

function Missing({ list, face, seen, open, now, helps }: { /** The class, where a teacher may see how each learner signs in. */ helps?: ClassDoc; list: { id: string; name: string }[]; face: (id: string, size: number) => ReactNode; seen: (id: string) => string; open: OpenCall; now: number }) {
  const [rang, setRang] = useState<Record<string, number>>({});
  const [all, setAll] = useState(false);
  const calling = (id: string) => now - (rang[id] ?? 0) < 45_000;
  const ring = (id: string) => {
    setRang((r) => ({ ...r, [id]: serverNow() }));
    void ringPerson(id, { url: open.url, title: open.title, kind: open.kind, classId: open.classId ?? null, code: open.code ?? null, byName: callMe().name }).catch(() => (setRang((r) => ({ ...r, [id]: 0 })), void tell('We couldn’t make this call. Try again.')));
  };
  return (
    <section>
      <span className="rm-k rm-between">Not here yet{list.length > 1 && ` · ${list.length}`}{list.length > 1 && <button type="button" className="rm-link" onClick={() => list.filter((l) => !calling(l.id)).forEach((l) => ring(l.id))}>Call everyone</button>}</span>
      {(all ? list : list.slice(0, 4)).map((l) => (
        <Fragment key={l.id}>
        <div className="rm-row">
          {face(l.id, 28)}
          <span className="g"><b>{firstName(l.name)}</b><small>{seen(l.id)}</small></span>
          <Btn size="sm" icon="phone" disabled={calling(l.id)} aria-label={calling(l.id) ? `Calling ${firstName(l.name)}` : `Call ${firstName(l.name)}`} onClick={() => ring(l.id)}>{calling(l.id) ? 'Calling…' : 'Call'}</Btn>
        </div>
        {helps && <JoinHelp c={helps} id={l.id} name={l.name} row={(button) => <div className="jh-under">{button}</div>} />}
        </Fragment>
      ))}
      {list.length > 4 && !all && <button type="button" className="rm-link" onClick={() => setAll(true)}>Show {list.length - 4} more</button>}
    </section>
  );
}

// Two answers side by side: the teacher's stage and the learners' card.
export function CompareCards({ compare, onWho }: { compare: NonNullable<LiveState['compare']>; onWho?: (answer: number, who: number) => void }) {
  return (
    <div className="rm-two">
      {compare.answers.map((a, i) => (
        <div className="rm-card" key={a.group}>
          <span className="rm-k">{i ? 'Second answer' : 'First answer'}</span>
          <div className="rm-big">{a.text || 'No answer'}</div>
          {a.who.map((w, j) => (
            <div className="rm-whose" key={j}>
              <span className="g">{w.sheet !== null ? 'Learner' : `Learner ${j + 1}`}</span><Sheet n={w.sheet} />
              {w.name ? <b>{w.name}</b> : onWho ? null : <span className="rm-soft">?</span>}
              {onWho && <Btn size="bar" icon={w.name ? undefined : 'eye'} aria-label={`${w.name ? 'Hide' : 'Show'} who learner ${j + 1} of the ${i ? 'second' : 'first'} answer is`} onClick={() => onWho(i, j)}>{w.name ? 'Hide' : 'Show'}</Btn>}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

// On a phone the call is a narrow strip over the task; the pane opens under it.
function PhoneStrip({ open, onOpen, notice, title, line, tile, s, label, controls, children }: { open: boolean; onOpen: () => void; notice: ReactNode; title: string; line: string; tile?: Tile; s: ReturnType<typeof useEngine>; label: (t: Tile) => string; controls: (extra: ReactNode) => ReactNode; children: ReactNode }) {
  return (
    <div className="rm-strip teacher">
      {notice}
      <div className="rm-strip-top">
        {tile && <RTile t={tile} s={s} name={label(tile)} face={40} />}
        <div className="rm-st">
          <span><b>{title}</b></span>
          <span className="rm-soft">{line}</span>
          {controls(<button type="button" className={open ? 'on' : ''} aria-expanded={open} aria-label="People, groups and answers" onClick={onOpen}><Ic n="groups" s={17} /></button>)}
        </div>
      </div>
      {open && <div className="rm-sheet-under">{children}</div>}
    </div>
  );
}
