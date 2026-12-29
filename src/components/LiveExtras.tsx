import { clockText } from '../lib/roomPlan';
import { lockKeys } from '../lib/keys';
import { LearnerNews } from './LearnerNews';
import { TaskRenderer } from './TaskRenderer';
import { ActivityStage } from '../communicative/ActivityStage';
import { IconBtn, UiIcon } from './UiIcon';
import { useDismiss } from '../lib/useDismiss';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { acknowledge, chime, lessonOver, useAnnouncements } from '../lib/announce';
import { clearSignal, setSignal, useMySignal, type Reaction } from '../lib/session';
import type { LiveState } from '../lib/live';
import { serverNow } from '../lib/serverTime';
import { OVER_FOR, useLastMinute } from '../lib/liveTimer';
import { Icon } from '../editor/Icons';

// Live extras learners and the teacher see during a lesson.

export const REACTIONS: { key: Reaction; icon: string; label: string }[] = [
  { key: 'thumbsup', icon: 'thumbsup', label: 'Got it' },
  { key: 'heart', icon: 'heart', label: 'Love it' },
  { key: 'laugh', icon: 'laugh', label: 'Funny' },
  { key: 'wow', icon: 'wow', label: 'Wow' },
  { key: 'clap', icon: 'clap', label: 'Well done' },
];

// The time over the whole board, for a class at the back of the room. A click or Escape brings the small one back.
function BigTime({ children, tone, onClose }: { children: string; tone: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null), close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    ref.current?.showModal();
    // Escape is only for this: not for leaving full screen too, where the browser lets a page have the key.
    lockKeys(['Escape']);
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close.current(); } };
    window.addEventListener('keydown', key, true);
    return () => { window.removeEventListener('keydown', key, true); lockKeys(); };
  }, []);
  // On the page itself: in the task it would be drawn as much larger as the task is.
  return createPortal(
    <dialog ref={ref} className={'timer-fill' + tone} aria-label="Timer" onCancel={(e) => { e.preventDefault(); onClose(); }} onKeyDown={(e) => e.stopPropagation()}>
      <button type="button" autoFocus aria-label="Make the timer small again" onClick={onClose}>
        <span role="timer" aria-live="off" style={{ ['--n' as string]: children.length }}>{children}</span>
      </button>
    </dialog>, document.body);
}

const MinuteSaid = ({ said }: { said: boolean }) => <span className="sr-only" role="status">{said ? 'One minute left' : ''}</span>;

// Countdown everyone sees. A calm change says its last minute has come. The teacher's, on the board, fills the board when it is clicked.
export function TimerChip({ timer, onStop, onAdd }: { timer?: LiveState['timer']; onStop?: () => void; onAdd?: () => void }) {
  const [now, setNow] = useState(serverNow());
  const rang = useRef(false);
  const [big, setBig] = useState(false);
  useEffect(() => { if (!timer) setBig(false); }, [!timer]);
  const small = (ring: ReactNode, body: ReactNode) => (onStop ? <button type="button" className="timer-grow" aria-label="Make the timer fill the board" data-tip="Fill the board" onClick={() => setBig(true)}>{ring}{body}</button> : <>{ring}{body}</>);
  const large = (text: string, tone = '') => big && <BigTime tone={tone} onClose={() => setBig(false)}>{text}</BigTime>;
  useEffect(() => {
    if (!timer) return;
    rang.current = false;
    const t = window.setInterval(() => setNow(serverNow()), 250);
    return () => window.clearInterval(t);
  }, [timer?.endsAt]); // eslint-disable-line react-hooks/exhaustive-deps
  const minute = useLastMinute(timer?.total ?? 0, timer && !timer.up ? timer.endsAt - now : null, () => chime(true));
  if (!timer) return null;
  if (timer.up) {
    const el = Math.max(0, Math.floor((now - (timer.startedAt ?? now)) / 1000));
    const C2 = 2 * Math.PI * 20;
    const h = Math.floor(el / 3600);
    const mm = Math.floor((el % 3600) / 60);
    return (
      <div className="timer-card up" role="timer" aria-live="off" aria-label={`${mm} minutes ${el % 60} seconds so far`}>
        {small(
          <svg className="timer-ring" width="52" height="52" viewBox="0 0 48 48" aria-hidden="true">
            <circle cx="24" cy="24" r="20" fill="none" stroke="var(--track)" strokeWidth="5" />
            <circle cx="24" cy="24" r="20" fill="none" stroke="currentColor" strokeWidth="5" strokeDasharray={`${((el % 60) / 60) * C2} ${C2}`} transform="rotate(-90 24 24)" strokeLinecap="round" />
          </svg>,
          <span className="timer-body">
            <span className="timer-text">{h ? `${h}:${String(mm).padStart(2, '0')}` : mm}:{String(el % 60).padStart(2, '0')}</span>
            <span className="timer-sub">counting up</span>
          </span>,
        )}
        {large(clockText(el * 1000))}
        {onStop && (
          <span className="timer-acts">
            <button type="button" onClick={onStop} data-tip="Stop" aria-label="Stop">
              <UiIcon name="close" size={16} />
            </button>
          </span>
        )}
      </div>
    );
  }
  const left = Math.max(0, timer.endsAt - now);
  if (left === 0 && !rang.current) {
    rang.current = true;
    chime();
  }
  // The teacher's stays a little longer, to give a minute more.
  if (left === 0 && now - timer.endsAt > (onAdd ? OVER_FOR : 15000)) return null;
  const s = Math.ceil(left / 1000);
  const pct = timer.total ? Math.min(1, left / (timer.total * 1000)) : 0;
  const C = 2 * Math.PI * 20;
  return (
    <div className={'timer-card' + (left === 0 ? ' done' : s <= 10 ? ' soon' : minute.on ? ' minute' : '')} role="timer" aria-live="off" aria-label={left === 0 ? 'Time is up' : `${Math.floor(s / 60)} minutes ${s % 60} seconds left`}>
      {small(
        <svg className="timer-ring" width="52" height="52" viewBox="0 0 48 48" aria-hidden="true">
          <circle cx="24" cy="24" r="20" fill="none" stroke="var(--track)" strokeWidth="5" />
          <circle cx="24" cy="24" r="20" fill="none" stroke="currentColor" strokeWidth="5" strokeDasharray={`${pct * C} ${C}`} transform="rotate(-90 24 24)" strokeLinecap="round" style={{ transition: 'stroke-dasharray 0.25s linear' }} />
          {left === 0 && <path d="M17 24.5l5 5 9-10" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />}
        </svg>,
        <span className="timer-body">
          <span className="timer-text">{left === 0 ? 'Time’s up' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`}</span>
          <span className="timer-sub">{left === 0 ? 'Well done' : minute.on ? 'last minute' : `of ${Math.round(timer.total / 60) >= 1 ? `${Math.round(timer.total / 60)} min` : `${timer.total} s`}`}</span>
        </span>,
      )}
      {large(left === 0 ? 'Time’s up' : clockText(left), left === 0 ? ' done' : s <= 10 ? ' soon' : minute.on ? ' minute' : '')}
      <MinuteSaid said={minute.said} />
      {(onAdd || onStop) && (
        <span className="timer-acts">
          {onAdd && (
            <button type="button" className="timer-more" onClick={onAdd} aria-label="+1 minute" data-tip={left > 0 ? 'Give everyone a minute more' : 'Start again with one minute'}>
              +1 min
            </button>
          )}
          {onStop && (
            <button type="button" onClick={onStop} data-tip="Stop the timer" aria-label="Stop the timer">
              <UiIcon name="close" size={16} />
            </button>
          )}
        </span>
      )}
    </div>
  );
}

// Teacher: choose any length (minutes and seconds) or count up.
export function TimerMenu({ timer, running, up, onStart, onCountUp, onAdd, onStop }: { timer?: LiveState['timer']; running: boolean; up: boolean; onStart: (secs: number) => void; onCountUp: () => void; onAdd: () => void; onStop: () => void }) {
  const saved = (() => {
    try {
      return Number(localStorage.getItem('ll.timerSecs')) || 300;
    } catch {
      return 300;
    }
  })();
  const [mode, setMode] = useState<'down' | 'up'>('down');
  const [min, setMin] = useState(Math.floor(saved / 60));
  const [sec, setSec] = useState(saved % 60);
  const total = min * 60 + sec;
  const clampMin = (v: number) => Math.max(0, Math.min(180, Math.round(v) || 0));
  const start = (secs = total) => {
    if (secs <= 0) return;
    setMin(Math.floor(secs / 60));
    setSec(secs % 60);
    try {
      localStorage.setItem('ll.timerSecs', String(secs));
    } catch {
      /* ignore */
    }
    onStart(secs);
  };
  const quick = (
    <span className="tm-quick" role="group" aria-label="Start a timer">
      {[1, 2, 5, 10].map((m) => <button key={m} type="button" className="btn small-btn" onClick={() => start(m * 60)}>{m} min</button>)}
    </span>
  );
  // While it runs, the time and what changes it stand where Start was, so nobody starts it again by mistake.
  if (running) return (
    <div className="timer-menu" role="dialog" aria-label="Timer">
      {quick}
      <span className="timer-running">
        <TimerLeft timer={timer} quiet />
        {!up && <button type="button" className="btn" onClick={onAdd}>+1 min</button>}
        <button type="button" className="btn primary" aria-label={`Stop the ${up ? 'stopwatch' : 'timer'}`} onClick={onStop}>Stop</button>
      </span>
    </div>
  );
  return (
    <div className="timer-menu" role="dialog" aria-label="Timer">
      <span className="seg small-seg" role="tablist">
        <button type="button" role="tab" aria-selected={mode === 'down'} className={mode === 'down' ? 'on' : ''} onClick={() => setMode('down')}>
          Count down
        </button>
        <button type="button" role="tab" aria-selected={mode === 'up'} className={mode === 'up' ? 'on' : ''} onClick={() => setMode('up')}>
          Count up
        </button>
      </span>
      {mode === 'down' ? (
        <>
          {quick}
          <div className="tm-set">
            <span className="tm-unit">
              <button type="button" aria-label="One minute less" onClick={() => setMin((m) => clampMin(m - 1))}>
                −
              </button>
              <input aria-label="Minutes" inputMode="numeric" value={String(min)} onChange={(e) => setMin(clampMin(Number(e.target.value.replace(/\D/g, ''))))} onKeyDown={(e) => e.key === 'Enter' && start()} />
              <button type="button" aria-label="One minute more" onClick={() => setMin((m) => clampMin(m + 1))}>
                +
              </button>
              <span className="tm-lab">min</span>
            </span>
            <span className="tm-colon">:</span>
            <span className="tm-unit">
              <button type="button" aria-label="Fifteen seconds less" onClick={() => (sec >= 15 ? setSec(sec - 15) : min > 0 ? (setMin(min - 1), setSec(sec + 45)) : setSec(0))}>
                −
              </button>
              <input aria-label="Seconds" inputMode="numeric" value={String(sec).padStart(2, '0')} onChange={(e) => setSec(Math.min(59, Number(e.target.value.replace(/\D/g, '').slice(-2)) || 0))} onKeyDown={(e) => e.key === 'Enter' && start()} />
              <button type="button" aria-label="Fifteen seconds more" onClick={() => (sec + 15 >= 60 ? (setMin(clampMin(min + 1)), setSec(sec + 15 - 60)) : setSec(sec + 15))}>
                +
              </button>
              <span className="tm-lab">sec</span>
            </span>
          </div>
          <button type="button" className="btn primary block" disabled={total <= 0} onClick={() => start()}>
            Start {min ? `${min} min` : ''}
            {sec ? ` ${sec} s` : ''}
          </button>
        </>
      ) : (
        <>
          <span className="hint">Everyone sees a stopwatch counting up from 0:00. Useful for “How long does it take you?”</span>
          <button type="button" className="btn primary block" onClick={onCountUp}>
            Start counting up
          </button>
        </>
      )}
    </div>
  );
}

export function PickedBanner({ picked, me, onClose }: { picked?: LiveState['picked']; me?: string; onClose?: () => void }) {
  const [now, setNow] = useState(serverNow());
  const [hidden, setHidden] = useState<number | null>(null);
  useEffect(() => {
    if (!picked) return;
    const t = window.setInterval(() => setNow(serverNow()), 500);
    return () => window.clearInterval(t);
  }, [picked?.at]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!picked || now - picked.at > 8000 || hidden === picked.at) return null;
  const mine = picked.learnerId === me;
  return (
    <div className={'picked-banner' + (mine ? ' mine' : '')} role="status">
      <span className="picked-name">{picked.name.split(' ')[0]}</span>
      <span>{mine ? 'It’s your turn.' : 'is next'}</span>
      <button type="button" className="picked-x" aria-label={onClose ? 'Close for everyone' : 'Close'} title={onClose ? 'Close for everyone' : 'Close'} onClick={() => (setHidden(picked.at), onClose?.())}>
        <UiIcon name="close" size={16} />
      </button>
    </div>
  );
}

// One answer shown to the whole class, without the learner's name.
export function SpotlightCard({ spotlight, taskId, onClose }: { spotlight?: LiveState['spotlight']; taskId: string; onClose?: () => void }) {
  if (!spotlight || spotlight.taskId !== taskId) return null;
  return (
    <div className="spotlight" role="status">
      <span className="eyebrow">{spotlight.activity?'Let’s look at this screen together':'Let’s look at this answer together'}</span>
      <p className="spotlight-text">{spotlight.text || '(no answer)'}</p>
      {spotlight.activity&&<ActivityStage {...spotlight.activity} busy send={()=>{}} renderItem={item=><TaskRenderer content={{type:'doc',content:item.content??[]}} responses={{}} disabled classId={spotlight.activity?.classId}/>}/>}
      {onClose && (
        <button type="button" className="btn small-btn" onClick={onClose}>
          Stop showing
        </button>
      )}
    </div>
  );
}

// The time for the teacher: on the Tools tab, or on the Class tools button when the pane is put away. It rings
// at the end, as it does for the class (`quiet` where the large timer on the class's screen rings already).
/** The time left in the teacher's own bars and panes. `quiet`: another clock on this screen rings and speaks. */
export function TimerLeft({ timer, quiet }: { timer?: LiveState['timer']; quiet?: boolean }) {
  const [now, setNow] = useState(serverNow());
  const rang = useRef<number | null>(null);
  const over = !!timer && !timer.up && timer.endsAt <= now;
  useEffect(() => {
    if (!timer || !over || rang.current === timer.endsAt) return;
    rang.current = timer.endsAt;
    if (!quiet && now - timer.endsAt < 5000) chime();
  }, [over, timer?.endsAt]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const t = window.setInterval(() => setNow(serverNow()), 500);
    return () => window.clearInterval(t);
  }, []);
  const minute = useLastMinute(timer?.total ?? 0, timer && !timer.up ? timer.endsAt - now : null, () => { if (!quiet) chime(true); });
  if (!timer) return null;
  if (over) return now - timer.endsAt < OVER_FOR ? <b className="timer-left last" role="timer">Time’s up</b> : null;
  const text = clockText(timer.up ? now - (timer.startedAt ?? now) : timer.endsAt - now);
  return <><b className={'timer-left' + (!timer.up && timer.endsAt - now <= 10_000 ? ' last' : minute.on ? ' minute' : '')} role="timer" aria-label={timer.up ? `${text} so far` : `${text} left`}>{text}</b>{!quiet && <MinuteSaid said={minute.said} />}</>;
}

// Learner: raise a hand, say "I'm stuck", or send a quick reaction.
// The live bar's place: bottom left on a computer. On a phone it is a row of the lesson, under
// Previous, Check and Next, so it never lies over them. --live-h tells that row how high to sit.

export function LiveDock({ className = '', children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current, column = el?.parentElement;
    if (!el || !column) return;
    const measure = () => { column.style.setProperty('--live-h', `${el.offsetHeight}px`); column.style.setProperty('--live-w', `${el.offsetWidth}px`); };
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    measure();
    return () => { watch.disconnect(); column.style.removeProperty('--live-h'); column.style.removeProperty('--live-w'); };
  }, []);
  return <div ref={ref} className={'live-float' + (className ? ' ' + className : '')}>{children}</div>;
}

export function SignalBar({ classId, uid, name, learnerId }: { classId: string; uid?: string; name: string; learnerId: string }) {
  const me = useMySignal(classId, uid);
  const [open, setOpen] = useState(false);
  const reactRef = useDismiss<HTMLSpanElement>(open, () => setOpen(false));
  // Leaving the lesson, or its end, puts the hand down: it was for this lesson.
  const up = useRef(false);
  up.current = !!me?.hand || !!me?.stuck;
  useEffect(() => () => { if (uid && up.current) void clearSignal(classId, uid); }, [classId, uid]);
  if (!uid) return null;
  const send = (p: Parameters<typeof setSignal>[2]) => setSignal(classId, uid, { name, learnerId, ...p });
  return (
    <div className="signal-bar" role="group" aria-label="Tell your teacher">
      <button type="button" className="sig-btn" aria-pressed={!!me?.hand} data-tip={me?.hand ? 'Put your hand down' : 'Your teacher sees it'} onClick={() => send({ hand: !me?.hand, handAt: serverNow() })}><UiIcon name="hand" size={20} /><span>Hand up</span></button>
      <button type="button" className="sig-btn" aria-pressed={!!me?.stuck} data-tip={me?.stuck ? 'Press when you’re OK' : 'Tell your teacher'} onClick={() => send({ stuck: !me?.stuck, stuckAt: serverNow() })}><UiIcon name="stuck" size={20} /><span>I’m stuck</span></button>
      <span className="sig-react" ref={reactRef}>
        <IconBtn icon="react" label="Send a reaction" aria-expanded={open} active={open} onClick={() => setOpen((o) => !o)} />
        {open && (
          <span className="sig-pop">
            {REACTIONS.map((r) => (
              <button key={r.key} type="button" title={r.label} aria-label={r.label} onClick={() => (send({ reaction: r.key, reactionAt: serverNow() }), setOpen(false))}>
                <Icon name={r.icon} size="22" />
              </button>
            ))}
          </span>
        )}
      </span>
    </div>
  );
}

// Learner: a message from the teacher, on a line under the bar until “Got it”; the newest first. During an exam only
// those sent with a sound show; the others wait until it is over. One sent in a live lesson goes when the lesson ends.
export function AnnouncementCards({ classId, learnerId, exam, live }: { classId: string; learnerId: string; exam?: boolean; live: LiveState | null | undefined }) {
  const list = useAnnouncements(classId, true);
  const seen = useRef<Set<string>>(new Set());
  const first = useRef(true);
  const mine = list.filter((a) => (a.to === 'all' || (Array.isArray(a.to) && a.to.includes(learnerId))) && (!a.acks?.[learnerId] || (a.remindAt ?? 0) > (a.acks?.[learnerId] ?? 0)) && !lessonOver(a, live));
  useEffect(() => {
    const fresh = mine.filter((a) => !seen.current.has(a.id + ':' + (a.remindAt ?? 0)));
    fresh.forEach((a) => seen.current.add(a.id + ':' + (a.remindAt ?? 0)));
    if (!first.current && fresh.some((a) => a.chime)) chime();
    if (list.length) first.current = false;
  });
  const now = exam ? mine.filter((a) => a.chime) : mine, a = now[0];
  if (!a) return null;
  return (
    <LearnerNews label="From your teacher" mark={<UiIcon name="announce" size={18} />} actions={<>
      {a.link && /^https:\/\//.test(a.link) && <a className="btn small-btn" href={a.link} target="_blank" rel="noopener noreferrer">Open the link</a>}
      <button type="button" className="btn small-btn primary" onClick={() => acknowledge(classId, a.id, learnerId)}>Got it</button>
    </>}>
      <b>{a.text}</b>
      {now.length > 1 && <span className="hint">{now.length - 1} more</span>}
    </LearnerNews>
  );
}
