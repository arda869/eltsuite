import { settingsWords } from '../lib/useMedia';
import { Enlarge } from '../components/Enlarge';
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react';
import { Avatar } from '../components/avatars';
import { PeoplePicker, WinHead, type PersonOption } from '../components/Window';
import { useClassAvatars } from '../lib/avatars';
import { ProgressPanel, type PaneCommand, type PaneExtras } from './ProgressPanel';
import { ActivitySide, usePhone, FitBox, MainAction, PlayerPiece, PlayersRow, PromptCard, pieceLetters, playerColour, playerColours, useCalled, useFitFrame } from './players';
import { whatNow } from './whatNow';
import { KEYS_SAY, notForGame, useGameKeys, useKeyPressed } from '../lib/gameKeys';
import { carry, mayCarry } from '../lib/touch';
import { keyed } from '../minigames/together';
import { useTaskInteraction } from './wayContext';
import type { JSONContent } from '@tiptap/core';
import { useActivitySideSlot } from './sideSlot';
import { createPortal } from 'react-dom';
import { LanguageMaze, LogicGrid, FormCompletion } from './ResponseActivities';
import { InlineActivityContent } from './InlineActivityContent';
import { FieldWords, MainWords, listWords } from './richText';
import { startFinishLine } from './startFinish';
import { SpotSurface } from './SpotSurface';
import './december-activities.css';
import { NSelect } from '../components/Select';
import { DominoTable } from './Dominoes';
import { BoardIcon, Die3D } from './BoardPieces';
import { BoardDrawing } from './BoardDrawing';
import { zoomOf } from '../lib/zoom';
import { serverNow } from '../lib/serverTime';
import { chime } from '../lib/announce';
import { useLastMinute } from '../lib/liveTimer';
import { useClassTimer, type TimerRun } from './classTimer';
import { cardWonBy } from './sameCard';
import { GuessChart } from './GuessChart';
import { bidNext, PairStage } from './PairStage';
import { PAIR_REVEAL_LABEL } from './pairActivities';
import { PassWrite } from './PassWriteStage';
import { Tiles } from './TileBoard';
import { Snap } from './SnapStage';
import { Counters } from './CountersStage';
import { FishHands, GoFish } from './GoFishStage';
import { isGrid } from './gridgame/game';
import { GridPane } from './gridgame/GridPane';
import { GridSheet } from './gridgame/GridSheet';
import { GridStage } from './gridgame/GridStage';
import { useImageSrc } from '../lib/imageSrc';
import { ACTIVITY_LABELS, boardMoverOf, boardStyleOf, boardSpecialLabel, configFromNode, dominoTiles, plainText, type ActivityConfig, type ActivityPicture, type ActivityItem, type Participant } from './model';
import { GameBox, GameBoxOpening, GameBoxWaiting, useOpening } from './GameBox';
import { CarryOn } from './PlayOn';
import { currentPerson, learnerCallVisibility, nextRoller, opinionsShown, surveyCounts, type ActivityAction, type ActivityState } from './state';

export type ActivityStageProps = {
  /** In the lesson editor: what an activity with nothing to show yet says, in place of the learners' waiting line. */
  emptyNote?: string;
  /** Keep the learner tracking inside the activity (a preview window), not in the right-hand pane. */
  progressHere?: boolean;
  config: ActivityConfig; state: ActivityState; selfId: string; teacher?: boolean;
  send: (action: ActivityAction) => void; busy?: boolean; error?: string;
  renderItem?: (item: ActivityItem) => ReactNode; classId?: string;
  /** Lay the activity out in the room its frame has, so nothing scrolls (a lesson taught live). */
  fit?: boolean;
  /** What the live teaching pane shows with the learners: the commands for groups, notices, sharing a screen. */
  pane?: PaneExtras;
  /** The teacher plays with one learner: this screen is a player's, and the commands in the pane are sent with this. */
  host?: (action: ActivityAction) => void;
};
const MediaClass = createContext('');
const vars = (v: Record<string, string | number>) => v as CSSProperties;
const initials = (name: string) => name.split(/\s+/).map(w => w[0]).slice(0, 2).join('');
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export function Picture({ item, givesWay }: { item: ActivityItem; /** It is drawn smaller to leave the words their room (FitBox), and keeps its place while it loads. */ givesWay?: boolean }) {
  const src = useImageSrc(useContext(MediaClass), item.picture?.src ?? '');
  const layout = item.picture?.layout && item.picture.layout !== 'above' ? item.picture.layout : '';
  const img = useRef<HTMLImageElement & HTMLSpanElement>(null);
  // The card holding the picture is marked, so its style needs no :has() rule. An unanchored one made
  // the browser restyle every element on the page at each change, which slowed opening any task.
  useLayoutEffect(() => {
    const card = img.current?.parentElement;
    if (!card || !layout) return;
    card.dataset.pic = layout;
    return () => { delete card.dataset.pic; };
  }, [layout, src]);
  const cls = `ca-pic${layout && ` pl-${layout}`}`, gives = givesWay ? '' : undefined;
  // Its place is kept while it loads, so the card a learner is reading doesn't change under them.
  if (!src && givesWay && item.picture?.src) return <span ref={img} className={cls} data-gives-way="" role="img" aria-label={item.picture.alt} />;
  return src ? <img ref={img} className={cls} data-gives-way={gives} src={src} alt={item.picture?.alt} style={{ objectFit: item.picture?.fit ?? 'cover', objectPosition: item.picture?.position ?? '50% 50%' }} /> : null;
}
function SpotPicture({ picture }: { picture: ActivityPicture }) { const url = useImageSrc(useContext(MediaClass), picture.src); if (!picture.src) return <p className="ca-spot-none">{settingsWords('No picture yet. Add one on the right.')}</p>; return url ? <img className="pic" src={url} alt={picture.alt} style={{width:'100%',height:'100%',maxWidth:'none',maxHeight:'none',margin:0,objectFit:picture.fit ?? 'cover',objectPosition:picture.position ?? '50% 50%'}} /> : <p role="status">Loading your picture…</p>; }
function Useful({ text, item }: { text?: string; item?: ActivityItem }) {
  const lines = (text ?? '').split('\n').filter(Boolean);
  return text?.trim() ? <div className="ca-useful"><span>Useful language</span><ul>{(item ? listWords(item, 'useful', lines, /\s*·\s*|\n/) : lines).map((line, n) => <li key={n}>{line}</li>)}</ul></div> : null;
}
function Private({ children, label }: { children: ReactNode; label?: string }) {
  return <div className="ca-private">{label && <div className="ca-private-band"><svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V6a4 4 0 0 1 8 0v4" /></svg>{label}</div>}{children}</div>;
}
/** A card one player holds; in teams it is on the class board for all to see, so it doesn't say it is private. */
function CardFor({ teams, label, children }: { teams: boolean; label: string; children: ReactNode }) { return teams ? <>{children}</> : <Private label={label}>{children}</Private>; }
function Wait({ title, children }: { title: string; children: ReactNode }) { return <div className="ca-wait"><b>{title}</b><span>{children}</span></div>; }

// Speaking timer, 2026-11 feedback: just a timer. The teacher chooses whether it counts up or down and who
// it is for; anyone with it on their screen can start it. Each screen keeps its own time, so a learner's
// or a group's timer never waits for the network. The whole class's timer is the teacher's: once they start it
// in a live lesson (`run`, `onRun`), every learner's screen follows it.
function fmt(total: number) { const t = Math.max(0, Math.round(total)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; }
// The timer is a classroom tool, not an activity: just the timer and its own controls, with no game box,
// players or progress, and nothing started for the class.
type TimerProps = { config: ActivityConfig; teacher: boolean; run?: TimerRun; onRun?: (timer: TimerRun) => void };
export function TimerTool({ config: c, teacher, classId = '' }: { config: ActivityConfig; teacher: boolean; classId?: string }) {
  const { run, onRun } = useClassTimer(classId, c.id, teacher);
  return <section className={`ca ca-kind-speaking ${c.settings.timerSize === 'inline' ? 'ca-inline' : 'ca-timer-only'} ca-pal-${c.settings.colours ?? 'class'}`} aria-label={ACTIVITY_LABELS[c.kind]}><SimpleTimer config={c} teacher={teacher} run={run} onRun={onRun} /></section>;
}
/** A timer in a task, outside a live activity: its caption follows the task's Interaction when the page knows it. */
export function TimerNode({ node, teacher, classId = '' }: { node: JSONContent; teacher: boolean; classId?: string }) {
  return <TimerTool config={configFromNode(node, useTaskInteraction())} teacher={teacher} classId={classId} />;
}
export function SimpleTimer({ config: c, teacher, run, onRun }: TimerProps) {
  const down = c.settings.timerDirection !== 'up', total = c.settings.seconds ?? 60;
  const scope = c.settings.timerFor ?? (c.settings.mode === 'individual' ? 'individual' : c.settings.mode === 'groups' ? 'group' : 'class');
  const tell = scope === 'class' ? onRun : undefined, follows = scope === 'class' && !teacher && !!run;
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [banked, setBanked] = useState(0);
  const [now, setNow] = useState(Date.now());
  const audio = useRef<AudioContext | null>(null), rang = useRef(false);
  const elapsed = banked + (startedAt === null ? 0 : (now - startedAt) / 1000);
  const shown = down ? Math.max(0, total - elapsed) : elapsed;
  const finished = down && shown <= 0;
  useEffect(() => { if (startedAt === null) return; const tick = window.setInterval(() => setNow(Date.now()), 200); return () => window.clearInterval(tick); }, [startedAt]);
  useEffect(() => {
    if (!finished || rang.current) return;
    rang.current = true; setBanked(total); setStartedAt(null);
    const context = audio.current; if (!context || context.state !== 'running') return;
    const tone = context.createOscillator(), gain = context.createGain();
    tone.type = 'sine'; tone.frequency.value = 523.25;
    gain.gain.setValueAtTime(0, context.currentTime); gain.gain.linearRampToValueAtTime(0.12, context.currentTime + 0.03); gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.65);
    tone.connect(gain); gain.connect(context.destination); tone.start(); tone.stop(context.currentTime + 0.7);
  }, [finished, total]);
  // Its last minute: a calm change and, where the timer has its sound, one soft note.
  const minute = useLastMinute(total, down && startedAt !== null ? shown * 1000 : null, () => { if (audio.current?.state === 'running') chime(true); });
  useEffect(() => () => { void audio.current?.close(); }, []);
  // The shared timer, on this device's clock: a learner's screen follows it, and the teacher's picks it up again after a reload.
  useEffect(() => {
    if (scope !== 'class' || !run) return;
    rang.current = false; setBanked(run.banked); setNow(Date.now());
    setStartedAt(run.startedAt === null ? null : Date.now() - Math.max(0, serverNow() - run.startedAt));
  }, [scope, run?.startedAt, run?.banked]); // eslint-disable-line react-hooks/exhaustive-deps
  const start = () => { try { audio.current ??= new AudioContext(); void audio.current.resume(); } catch { /* no sound on this device */ } if (finished) { setBanked(0); rang.current = false; } setNow(Date.now()); setStartedAt(Date.now()); tell?.({ startedAt: serverNow(), banked: finished ? 0 : banked }); };
  const pause = () => { setBanked(elapsed); setStartedAt(null); tell?.({ startedAt: null, banked: elapsed }); };
  const reset = () => { setBanked(0); setStartedAt(null); rang.current = false; tell?.({ startedAt: null, banked: 0 }); };
  const who = scope === 'class' ? (teacher ? 'Whole-class timer' : 'Timer') : scope === 'group' ? (teacher ? 'Group timer · each group starts its own' : 'Your group’s timer') : (teacher ? 'Learner timer · each learner starts their own' : 'Your timer');
  const progress = down ? 100 * shown / Math.max(1, total) : 100 * ((elapsed % 60) / 60);
  const ending = down && shown <= 10 && !finished && startedAt !== null;
  // One line: sits in the flow of a lesson like a sentence. The teacher chooses it in the timer settings.
  if (c.settings.timerSize === 'inline') return <div className={`ca-timer-line ${finished ? 'done' : ''} ${ending ? 'soon' : minute.on ? 'minute' : ''} ${startedAt !== null ? 'live' : ''}`}>
    <span className="sr-only" role="status">{minute.said ? 'One minute left' : ''}</span>
    <span className="ca-tl-who">{who}</span>
    <b className="ca-tl-time" role="timer" aria-live="off">{fmt(shown)}</b>
    <span className="ca-tl-track" aria-hidden="true"><span style={vars({ '--p': `${progress}%` })} /></span>
    {finished ? <span role="status" className="ca-tl-end">Time’s up</span> : <small className="ca-tl-from">{minute.on ? 'last minute' : down ? `from ${fmt(total)}` : 'counting up'}</small>}
    {!follows && <span className="ca-tl-actions">{startedAt === null ? <button type="button" className="ca-tl-btn primary" onClick={start} aria-label={finished ? 'Start again' : elapsed > 0 ? 'Carry on' : 'Start'}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" /></svg></button> : <button type="button" className="ca-tl-btn primary" onClick={pause} aria-label="Pause"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" /></svg></button>}<button type="button" className="ca-tl-btn" disabled={elapsed === 0} onClick={reset} aria-label="Back to the start" data-tip="Back to the start"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 6v12" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /><path d="M18 6.5v11L10 12z" /></svg></button></span>}
  </div>;
  return <div className={`ca-timer ${finished ? 'done' : ''} ${ending ? 'soon' : minute.on ? 'minute' : ''}`}>
    <span className="sr-only" role="status">{minute.said ? 'One minute left' : ''}</span>
    <span className="eyebrow">{who}</span>
    <div className="ca-ring-timer ca-timer-face" style={vars({ '--p': progress })}><svg viewBox="0 0 36 36" aria-hidden="true"><circle className="t" cx="18" cy="18" r="15.9155" /><circle className="f" cx="18" cy="18" r="15.9155" /></svg><b role="timer" aria-live="off">{fmt(shown)}</b><small>{minute.on ? 'last minute' : down ? `from ${fmt(total)}` : 'counting up'}</small></div>
    {finished && <p role="status" className="ca-timer-end">Time’s up.</p>}
    {!follows && <div className="ca-timer-actions">{startedAt === null ? <button type="button" className="btn primary" onClick={start}>{finished ? 'Start again' : elapsed > 0 ? 'Carry on' : 'Start'}</button> : <button type="button" className="btn primary" onClick={pause}>Pause</button>}<button type="button" className="btn" disabled={elapsed === 0} onClick={reset}>Reset</button></div>}
  </div>;
}

// A coin like a real one: a head in profile on one side, a large 1 on the other, both inside a beaded rim.
export function CoinFace({ face }: { face: 'heads' | 'tails' }) {
  return <svg className="ca-coin-face" viewBox="0 0 64 64" aria-hidden="true">
    <circle cx="32" cy="32" r="27.5" fill="none" stroke="currentColor" strokeOpacity=".55" strokeWidth="1.4" strokeDasharray="0.1 3.6" strokeLinecap="round" />
    {face === 'heads'
      ? <g fill="currentColor" transform="translate(32 33) scale(1.2) translate(-32 -33)"><path d="M27.6 48.5c.6-2.6.2-4.6-1.2-6.4-1.9.2-3.7-.3-4.5-1.6-.6-1 .1-1.9-.3-2.7-.6-.4-1.6-.6-1.4-1.5.2-.8 1.3-1.2 1.2-2-.9-.6-2.4-1-2.1-2.2.5-1.6 2.6-2.6 3.1-4.6.7-5.6 4.5-9.4 10.4-9.7 6.8-.3 11.4 4.4 11.4 10.6 0 3.8-1.6 6.6-4 8.6l.9 4.2c1.4 1.4 3.4 2.4 5.6 2.9v4.4z" /><path d="M31 18.8c2.6-1.4 6.8-1.2 9.4 1.4M33.3 23.2c2.3-1 5-.5 6.9 1.2M35.3 27.9c1.6-.4 3.2 0 4.4 1" fill="none" stroke="var(--coin-hi, #f6e7b4)" strokeWidth="1.3" strokeLinecap="round" /></g>
      : <g><g transform="translate(32 32)" fill="currentColor" fillOpacity=".6">{[-150, -128, -106, -84, -62, 150, 128, 106, 84, 62].map(a => <ellipse key={a} cx="0" cy="-19.5" rx="3.3" ry="1.45" transform={`rotate(${a}) rotate(${a < 0 ? 20 : -20} 0 -19.5)`} />)}</g><text x="32" y="44" textAnchor="middle" fill="currentColor" style={{ font: '800 32px/1 var(--serif)' }}>1</text></g>}
  </svg>;
}

// How long a square's words are, so the type can shrink to fit a small square or a long question.

export function ActivityStage({ config: c, state: s, selfId, teacher = false, send, busy = false, error, renderItem, classId = '', progressHere = false, fit = false, pane, host, emptyNote }: ActivityStageProps) {
  // The teacher plays with the one learner (playPartner.ts): this is a player's screen, and the pane keeps their commands.
  const leads = teacher || !!host, run = host ?? send;
  const [now, setNow] = useState(Date.now());
  const opening = useOpening(teacher ? null : s.phase === 'ready');
  const progressRoot = useRef<HTMLDivElement>(null);
  const paneSlot = useActivitySideSlot(progressRoot), side = progressHere ? null : paneSlot;
  const avatars = useClassAvatars();
  const called = useCalled(s.people), keysUsed = useKeyPressed();
  const avatar = (p: Participant, size = 28) => p.letter ? <PlayerPiece player={p} colour={colours[p.id]} size={size} /> : <Avatar k={avatars.byLearner[p.learnerId ?? p.id]} name={p.name} size={size} />;
  const [reason, setReason] = useState(s.opinions[selfId]?.reason ?? '');
  const [position, setPosition] = useState(s.opinions[selfId]?.value ?? 50);
  const [dropped, setDropped] = useState(false);
  // A restart starts with an empty line.
  useEffect(() => { setReason(s.opinions[selfId]?.reason ?? ''); setPosition(s.opinions[selfId]?.value ?? 50); setDropped(false); }, [c.id, s.startedAt]); // eslint-disable-line react-hooks/exhaustive-deps
  // Ordering (strips, dominoes, ranking): the order changes here straight away, and every move glides.
  const [localOrder, setLocalOrder] = useState<string[] | null>(null);
  const order = localOrder ?? s.order;
  useEffect(() => setLocalOrder(null), [s.order.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  const flipBox = useRef<HTMLElement>(null);
  const firstSeq = useRef<number | null>(null), phone = usePhone();
  // Every kind lays itself out in the room its frame has (players.tsx: useFitFrame, FitBox).
  useFitFrame(flipBox, fit);
  const colours = playerColours(s.people);
  const [hostKey, setHostKey] = useState(false); // the answers of an auction or a crossword, on the teacher's own screen
  const lastSquare = useRef<{ who: string; at: number } | null>(null);
  const lastRects = useRef(new Map<string, DOMRect>());
  useLayoutEffect(() => {
    const els = [...(flipBox.current?.querySelectorAll<HTMLElement>('[data-flip]') ?? [])];
    const next = new Map<string, DOMRect>();
    for (const el of els) {
      const key = el.dataset.flip!, r = el.getBoundingClientRect(), was = lastRects.current.get(key), z = zoomOf(el);
      next.set(key, r);
      if (was && (Math.abs(was.top - r.top) > 1 || Math.abs(was.left - r.left) > 1) && !window.matchMedia('(prefers-reduced-motion: reduce)').matches)
        el.animate([{ transform: `translate(${(was.left - r.left) / z}px, ${(was.top - r.top) / z}px)` }, { transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.2,.8,.2,1)' });
    }
    lastRects.current = next;
  }, [order.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  const [chosenName, setChosenName] = useState<string | null>(null);
  const [pictureTab, setPictureTab] = useState(0);
  const [inspected, setInspected] = useState('');
  const [positions, setPositions] = useState(s.positions);
  const displayedPositions = useRef(s.positions);
  const [rolling, setRolling] = useState(false);
  const [tumble, setTumble] = useState(1);
  const [dragging, setDragging] = useState('');
  const [dropAt, setDropAt] = useState(-1);
  useEffect(() => {
    if (s.endsAt === null || s.phase !== 'running') return;
    const tick = window.setInterval(() => setNow(Date.now()), 250); return () => window.clearInterval(tick);
  }, [s.endsAt, s.phase]);
  useEffect(() => { setChosenName(null); setInspected(''); }, [c.id]);
  useEffect(() => {
    if (c.kind !== 'board') return;
    const target=s.positions;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || s.phase === 'ready') {displayedPositions.current=target;setPositions(target);return;}
    if (JSON.stringify(displayedPositions.current) === JSON.stringify(target)) return;
    const tick=window.setInterval(()=>{
      const next=Object.fromEntries(Object.entries(target).map(([id,end])=>{const start=displayedPositions.current[id]??0;return [id,start===end?end:start+Math.sign(end-start)];}));
      displayedPositions.current=next;setPositions(next);
      if (Object.entries(target).every(([id,end])=>next[id]===end)) window.clearInterval(tick);
    },260);
    return ()=>window.clearInterval(tick);
  }, [c.kind,s.positions,s.phase]);
  // Each roll or flip tumbles, even when it lands on the same face as the last one.
  const rollKey = s.die === null ? '' : String(s.lastRollSeq ?? `${s.die}:${s.coin ?? ''}:${JSON.stringify(s.positions)}`);
  useEffect(()=>{
    if(c.kind!=='board'||!rollKey||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    setRolling(true);const spin=window.setInterval(()=>setTumble(t=>boardMoverOf(c.settings.mover)==='coin'?t+1:1+Math.floor(Math.random()*6)),85);const timer=window.setTimeout(()=>{window.clearInterval(spin);setRolling(false);},900);return ()=>{window.clearInterval(spin);window.clearTimeout(timer);};
  },[c.kind,rollKey,c.settings.mover]);
  const active = currentPerson(s), myTurn = teacher || active?.id === selfId;
  // The players are teams the teacher plays for: a learner's screen only looks on.
  const teams = !!c.settings.playTeams;
  const running = s.phase === 'running', canAct = running && !busy;
  // A learner's own boxes and choices stay open while an earlier one saves: what is done meanwhile goes next
  // (LiveActivity). The teacher's commands wait for each other.
  const open = teacher ? canAct : running;
  const remaining = s.endsAt === null ? null : Math.max(0, Math.ceil((s.endsAt - now) / 1000));
  const respondent = teacher ? (s.people.find(p => p.id === inspected) ?? s.people[0])?.id ?? '' : selfId;
  const gameKeys = useGameKeys(flipBox, running, s.phase !== 'ready');
  const itemById = (id: string) => c.items.find(i => i.id === id);
  const body = (item: ActivityItem) => <><Picture item={item} />{item.title && item.title.replace(/\s/g, '') !== plainText(item.content).replace(/\s/g, '') && <span><FieldWords item={item} field="title" text={item.title} classId={classId} /></span>}{renderItem ? renderItem(item) : item.content?.length ? <InlineActivityContent content={item.content} classId={classId} /> : item.title}</>;
  const move = (from: number, to: number) => {
    if (!canAct || from < 0 || to < 0 || to >= order.length || from === to) return;
    const ids = [...order]; const [id] = ids.splice(from, 1); ids.splice(to, 0, id);
    // Moves at once on this screen; the shared order follows.
    setLocalOrder(ids); send({ type: 'order', ids });
  };
  // With the keyboard: the arrows go from one to the next, Enter or Space picks it up, the arrows then move it, Enter puts it
  // down and Escape puts everything back as it was.
  const [lifted, setLifted] = useState<{ id: string; was: string[] } | null>(null), [liftSaid, setLiftSaid] = useState('');
  const liftOf = (id: string, n: number, name: string) => ({ 'data-lift': '', 'data-lifted': lifted?.id === id || undefined, tabIndex: canAct ? 0 : -1, 'aria-label': `${n + 1}: ${name}`, 'aria-describedby': `keys-${c.id}`,
    onBlur: () => { if (lifted?.id === id) window.setTimeout(() => { const now = document.activeElement; if (now && now !== document.body && !now.matches('[data-lifted]') && now !== flipBox.current) setLifted(null); }, 60); },
    onKeyDown: (e: ReactKeyboardEvent<HTMLElement>) => {
      if (e.target !== e.currentTarget || !canAct || notForGame(e)) return;
      const up = lifted?.id === id, step = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[e.key], taken = () => { e.preventDefault(); e.stopPropagation(); };
      if (e.key === 'Enter' || e.key === ' ') { taken(); keyed(e.currentTarget); setLifted(up ? null : { id, was: order }); setLiftSaid(up ? `${name} is now ${n + 1} of ${order.length}.` : `You picked up ${name}. Use the arrow keys to move it. Then press Enter.`); }
      else if (e.key === 'Escape' && up) { taken(); setLocalOrder(lifted.was); send({ type: 'order', ids: lifted.was }); setLifted(null); setLiftSaid(`${name} is back where it was.`); }
      else if (step && up) { taken(); if (n + step >= 0 && n + step < order.length) { keyed(e.currentTarget, { moved: true }); move(n, n + step); setLiftSaid(`${n + step + 1} of ${order.length}`); } }
      else if (step) { const next = flipBox.current?.querySelector<HTMLElement>(`[data-flip="${CSS.escape(order[n + step] ?? '')}"]`); taken(); next?.focus(); }
    } });
  // With a finger: the grip or the number goes at once, the rest of it after a moment's hold.
  const ordering = useRef({ order, move });
  ordering.current = { order, move };
  const byFinger = (id: string) => (e: React.PointerEvent<HTMLElement>) => canAct && !(e.target as Element).closest('button, a, input, textarea, audio, video') && carry(e, {
    hold: (e.target as Element).closest('.ca-strip-grip, .ca-rank-n, .n') ? 0 : 200, onto: '[data-lift]', within: e.currentTarget.parentElement,
    drop: (to) => { const { order: now, move: go } = ordering.current; if (to) go(now.indexOf(id), now.indexOf(to.dataset.flip ?? '')); },
  });
  const orderControls = (index: number, label: string) => <span className="ca-move-tools"><button type="button" aria-label={`Move ${label} up`} disabled={!canAct || index === 0} onClick={() => move(index, index - 1)}>↑</button><button type="button" aria-label={`Move ${label} down`} disabled={!canAct || index === order.length - 1} onClick={() => move(index, index + 1)}>↓</button></span>;
  const ranked = () => <div className={c.settings.layout === 'diamond' ? 'ca-diamond ca-diamond-live' : 'ca-rank'} ref={mayCarry}>{order.map((id, n) => {
    const item = itemById(id); if (!item) return null;
    return <div key={id} data-flip={id} role="group" {...liftOf(id, n, item.title || plainText(item.content))} className={`ca-rank-item ${dragging === id ? 'lift' : ''} ${dropAt === n && dragging !== id ? 'drop' : ''}`} draggable={canAct} onPointerDown={byFinger(id)} onDragStart={e => { e.dataTransfer.setData('text/plain', id); e.dataTransfer.effectAllowed = 'move'; setDragging(id); }} onDragEnd={() => { setDragging(''); setDropAt(-1); }} onDragOver={e => { e.preventDefault(); if (dropAt !== n) setDropAt(n); }} onDrop={e => { e.preventDefault(); move(order.indexOf(e.dataTransfer.getData('text/plain')), n); setDragging(''); setDropAt(-1); }}><span className="ca-rank-n">{n + 1}</span><span>{body(item)}</span>{orderControls(n, item.title || `item ${n + 1}`)}</div>;
  })}</div>;
  const agreement = <div className="ca-agreement-card"><div className="ca-agree">{s.people.map(p => <span key={p.id} className={s.agreed.includes(p.id) ? 'yes' : 'wait'} title={`${p.name}: ${s.agreed.includes(p.id) ? 'agrees' : 'waiting'}`}>{avatar(p)}</span>)}</div><p role="status">{s.submitted ? 'Everyone has agreed.' : `${s.agreed.length} of ${s.people.length} have agreed.`}</p>{!teacher && <button type="button" className="btn primary small-btn" disabled={!canAct || s.agreed.includes(selfId)} onClick={() => send({ type: 'agree' })}>{s.agreed.includes(selfId) ? 'Agreed' : 'We agree'}</button>}</div>;
  // Whose turn it is shows in the side (the players row and the line under the card), never in a strip above.
  const takesTurns = ['memory', 'taboo', 'snap', 'counters'].includes(c.kind) || (c.kind === 'dominoes' && c.settings.dominoPlay === 'hands');

  let inner: ReactNode;
  // Beside whose turn it is: carrying on without somebody who has gone.
  const without = !teacher && !teams ? <CarryOn key={`carry:${s.startedAt ?? 0}`} c={c} s={s} selfId={selfId} canAct={canAct} send={send} /> : undefined;
  switch (c.kind) {
    case 'board': {
      const style = boardStyleOf(c.settings.boardStyle);
      const roller = nextRoller(c, s), canRoll = (teacher || roller === selfId) && running && !busy && !rolling;
      const roll = () => { if (canRoll) send({ type: 'roll', die: 0 }); };
      const coinGame = boardMoverOf(c.settings.mover) === 'coin';
      const verb = coinGame ? 'Flip' : 'Roll';
      // With a coin, the coin is the button: it spins, then lands on heads or tails.
      const face = rolling ? (tumble % 2 ? 'heads' : 'tails') : s.coin ?? 'heads';
      const coin = <button type="button" aria-keyshortcuts="Space" className={`ca-coin ${rolling ? 'rolling' : ''} ${canRoll ? 'ready' : ''}`} data-face={face} disabled={!canRoll} onClick={roll} aria-label={canRoll ? 'Flip the coin' : s.die === null || !s.coin ? 'Coin' : `Coin: ${s.coin === 'tails' ? '1' : 'the head'}`}><CoinFace face={face} /></button>;
      // The die is the button: click it (or the button beside it) to roll. It tumbles, then lands.
      const die = coinGame ? coin : <Die3D face={s.die ?? 1} rollKey={rollKey} disabled={!canRoll} onRoll={roll} label={canRoll ? (s.die === null ? 'Roll the die' : `Roll the die. The last roll was ${s.die}`) : s.die === null ? 'Die' : `Die: ${s.die}`} />;
      const landedAt = s.die !== null && !rolling && active && (positions[active.id] ?? 0) === (s.positions[active.id] ?? 0) ? s.positions[active.id] ?? -1 : -1;
      // The card shows the square the player has landed on, once their piece has got there.
      const moving = rolling || JSON.stringify(positions) !== JSON.stringify(s.positions);
      if (!moving && active) lastSquare.current = { who: active.id, at: s.positions[active.id] ?? 0 };
      const shown = lastSquare.current ?? { who: active?.id ?? '', at: 0 }, square = c.items[shown.at];
      const special = square?.special;
      const card = square ? <PromptCard number={shown.at + 1} numberLabel="Square" quiet={s.die === null} changeKey={`${shown.who}:${shown.at}:${s.die === null ? '' : rollKey}`} icon={special ? <BoardIcon special={special} /> : undefined}>
        {special ? <span>{boardSpecialLabel(square)}{(special === 'start' || special === 'finish') && <small>{startFinishLine(square)}</small>}</span> : body(square)}
      </PromptCard> : null;
      const rollerPerson = s.people.find(p => p.id === roller);
      const turnOf = !running ? undefined : canRoll ? rollerPerson : active;
      const winner = s.people.find(p => (s.positions[p.id] ?? 0) >= c.items.length - 1);
      const action = <MainAction
        label={canRoll ? (teacher && rollerPerson ? `${teams || roller === active?.id ? verb : `Next: ${verb.toLowerCase()}`} for ${called.player(rollerPerson)}` : verb) : undefined}
        rest={s.phase === 'ended' ? (winner ? <><b>{winner.id === selfId ? 'You' : called.player(winner)}</b> finished first</> : <>The game has ended</>) : canRoll || !running || !active ? undefined : roller === selfId ? <>You {verb.toLowerCase()} next</> : active.id === selfId && rollerPerson ? <><b>{called.player(rollerPerson)}</b> {verb.toLowerCase()}s next</> : <span className="mact-playing"><b>{called.player(active)}</b> is playing</span>}>{die}</MainAction>;
      inner = <div className={`ca-board-wrap bg bg-${style}`}>
        <div className="bg-board"><BoardDrawing c={c} people={s.people} positions={positions} colours={colours} activeId={active?.id} landedAt={landedAt}
          openAt={running && !moving && s.die !== null ? shown.at : -1} words={(item, text) => <MainWords item={item} text={text} classId={classId} />} picture={item => <Picture item={item} />} /></div>
        <ActivitySide label="This turn" players={<PlayersRow people={s.people} colours={colours} activeId={running ? active?.id : undefined} selfId={teacher ? undefined : selfId} />} card={card} action={action} carry={without}
          turn={{ who: turnOf, name: turnOf && called.player(turnOf), colour: turnOf && colours[turnOf.id], self: !teacher && turnOf?.id === selfId, said: teams && teacher && canRoll }} />
      </div>;
      break;
    }
    case 'bingo': {
      const size = c.settings.gridSize ?? 4;
      const card = s.cards[selfId];
      const currentCall = itemById(s.currentCall ?? '');
      const callVisibility = learnerCallVisibility(c);
      const callBody = (item: ActivityItem) => <span className="ca-callbody"><span className="ca-call-word">{body(item)}</span>{item.call?.trim() && item.call !== item.title && <small className="ca-call-text"><FieldWords item={item} field="call" text={item.call} classId={classId} /></small>}</span>;
      // Learners hear or read the call, never the word itself: finding the word is the game.
      const learnerCall = (item: ActivityItem) => <span className="ca-call-text">{item.call?.trim() || 'Listen to your teacher'}</span>;
      inner = <>{teacher && <><div className="ca-call"><span className="eyebrow">Current call · {s.called.length} of {c.items.length}</span><div className="ca-call-now">{currentCall ? callBody(currentCall) : 'Start the first call'}</div><button type="button" className="btn primary" disabled={!canAct || s.called.length === c.items.length} onClick={() => { const available = c.items.filter(i => !s.called.includes(i.id)); if (available.length) send({ type: 'call', itemId: '' }); }}>Draw a call</button></div><div className="ca-calls ca-call-pool">{c.items.map((item, n) => <div key={item.id} className={`ca-call-choice ${s.called.includes(item.id) ? 'on' : ''}`}><span className="ca-call-number">{n + 1}</span>{callBody(item)}<button type="button" className="btn small-btn" aria-label={item.call || item.title || plainText(item.content) || `Call ${n + 1}`} disabled={!canAct || s.called.includes(item.id)} onClick={() => send({ type: 'call', itemId: item.id })}>{s.called.includes(item.id) ? 'Called ✓' : 'Call'}</button></div>)}</div><details className="ca-bingo-review" open={Object.keys(s.claims).length>0}><summary>Check a learner’s card</summary><label className="ca-setting">Learner<NSelect value={respondent} onChange={e=>setInspected(e.target.value)}>{s.people.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</NSelect></label><div className="ca-bingo" style={vars({'--size':size})}>{(s.cards[respondent]??[]).map((id,n)=>{const marked=id==='__free__'||s.marked[respondent]?.includes(id),called=id==='__free__'||s.called.includes(id);return <div key={n} className={`ca-cell ${marked?'on':''} ${marked&&!called?'uncalled':''}`}>{id==='__free__'?'Free':itemById(id)?body(itemById(id)!):''}<small>{marked?(called?'Marked · called':'Marked · not called'):called?'Called':'Not called'}</small></div>;})}</div></details><div className="ca-claims">{Object.entries(s.claims).map(([id, claim]) => <p key={id}><b>{s.people.find(p => p.id === id)?.name}</b>: {claim.valid ? 'Bingo checked' : 'Not yet — check the marked squares'}</p>)}</div></>}{!teacher && card && <><div className="ca-bingo" style={vars({ '--size': size })}>{card.map((id, n) => <div key={n} role="button" tabIndex={canAct && id !== '__free__' ? 0 : -1} className={`ca-cell ${(s.marked[selfId] ?? []).includes(id) || id === '__free__' ? 'on' : ''}`} aria-disabled={!canAct || id === '__free__'} aria-label={id === '__free__' ? 'Free square' : itemById(id)?.title || plainText(itemById(id)?.content) || `Square ${n + 1}`} aria-pressed={(s.marked[selfId] ?? []).includes(id) || id === '__free__'} onClick={e => { if (canAct && id !== '__free__' && !(e.target as HTMLElement).closest('button, a, input, select, textarea, audio, video')) send({ type: 'mark', itemId: id }); }} onKeyDown={e => { if (e.target === e.currentTarget && canAct && id !== '__free__' && ['Enter', ' '].includes(e.key)) { e.preventDefault(); keyed(e.currentTarget); send({ type: 'mark', itemId: id }); } }}>{id === '__free__' ? 'Free' : itemById(id) ? body(itemById(id)!) : ''}</div>)}</div>{callVisibility === 'current' && s.currentCall && <div className="ca-say ca-learner-call"><span className="eyebrow">Listen</span>{currentCall && learnerCall(currentCall)}</div>}<button type="button" className="btn primary ca-go" disabled={!canAct} onClick={() => send({ type: 'claim' })}>Bingo</button>{s.claims[selfId] && <p role="status">{s.claims[selfId].valid ? 'Your card has a winning pattern. Your teacher can check it now.' : 'Not yet. Listen to the calls and check your marked squares.'}</p>}</>}{!teacher && callVisibility === 'list' && s.called.length > 0 && <div className="ca-calls" aria-label="Calls so far">{s.called.map(id => itemById(id)).filter((item): item is ActivityItem => !!item).map(item=><span key={item.id}>{learnerCall(item)}</span>)}</div>}{!teacher && !card && <Wait title="Your card is not ready">Your teacher will add you to this game.</Wait>}</>;
      break;
    }
    case 'strips':
      // Torn paper strips you drag into order. Keyboard: liftOf, above.
      inner = <><ol className={`ca-strips ca-torn ${dragging ? 'is-dragging' : ''}`} aria-label="Story strips" ref={mayCarry}>{order.map((id, n) => {
        const item = itemById(id); if (!item) return null;
        return <li key={id} data-flip={id} className={`ca-strip ${dragging === id ? 'lift' : ''} ${dropAt === n && dragging !== id ? 'drop' : ''} ${s.checked && s.correct ? 'ok' : ''}`} {...liftOf(id, n, item.title || plainText(item.content))} draggable={canAct} onPointerDown={byFinger(id)} onDragStart={e => { e.dataTransfer.setData('text/plain', id); e.dataTransfer.effectAllowed = 'move'; setDragging(id); }} onDragEnd={() => { setDragging(''); setDropAt(-1); }} onDragOver={e => { e.preventDefault(); if (dropAt !== n) setDropAt(n); }} onDrop={e => { e.preventDefault(); move(order.indexOf(e.dataTransfer.getData('text/plain')), n); setDragging(''); setDropAt(-1); }}><span className="ca-strip-grip" aria-hidden="true"><i /><i /><i /><i /><i /><i /></span><span className="ca-strip-text">{body(item)}</span></li>;
      })}</ol>{agreement}<button type="button" className="btn ca-go" disabled={!canAct} onClick={() => send({ type: 'check' })}>Check the order</button>{s.checked && <p role="status">{s.correct ? 'The order is correct.' : 'Not quite. Move the strips and try again.'}</p>}</>;
      break;
    case 'dominoes':
      if ((c.settings.dominoPlay === 'hands' || c.settings.dominoPlay === 'team' || c.settings.dominoPlay === 'solo') && s.line && s.hands) {
        // Taking turns, as a team or on your own: the line on the table, then your own tiles in a tray.
        const play = c.settings.dominoPlay;
        const tileOf = (id: string) => { const item = itemById(id); if (!item) return null; const t = item.dominoRight ? { left: item.title, leftPicture: item.picture, right: item.dominoRight.text, rightPicture: item.dominoRight.picture } : dominoTiles(c.items).find((x) => x.id === id); return t ? { item, t } : null; };
        const faceOf = (id: string) => { const x = tileOf(id); return x ? { a: <><Picture item={{ ...x.item, picture: x.t.leftPicture }} />{x.t.left}</>, b: <><Picture item={{ ...x.item, picture: x.t.rightPicture }} />{x.t.right}</>, label: `${x.t.left} | ${x.t.right}` } : null; };
        const viewing = teacher || teams ? (play === 'hands' ? active?.id ?? '' : respondent) : selfId;
        const mine = s.hands[viewing] ?? [];
        const line = play === 'solo' ? s.lines?.[viewing] ?? s.line : s.line;
        const myGo = canAct && !teacher ? (play === 'hands' ? myTurn : true) : canAct && teacher && play === 'hands';
        const left = mine.length;
        const title = <b>{teams && active ? running ? `${active.name}’s tiles` : 'The line' : play === 'solo' ? (teacher ? `${s.people.find(p => p.id === viewing)?.name ?? 'Learner'}’s line` : 'Build the whole line') : play === 'team' ? 'Build the line together' : 'Take turns'}</b>;
        const status = <span className="hint">{teacher && play !== 'hands' ? <label className="ca-setting">See<NSelect value={viewing} onChange={e => setInspected(e.target.value)}>{s.people.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</NSelect></label> : `${left} ${left === 1 ? 'tile' : 'tiles'} left${play === 'hands' && myGo && !teams ? ' · your turn' : play === 'team' ? ' · place yours whenever they fit' : ''}`}</span>;
        inner = <>
          <DominoTable line={line} hand={mine} faceOf={faceOf} canPlace={myGo} onPlace={(id, end) => send({ type: 'place', tileId: id, end })} error={error} title={title} status={status} empty={teams && !running ? 'All the tiles are on the table.' : !teacher && play !== 'solo' && !s.finished?.includes(selfId) && s.people.length > 1 ? 'There weren’t enough tiles for everyone. Help your group.' : undefined} />
          {play === 'hands' && myGo && (!teacher || teams) && <button type="button" className="btn small-btn dm-pass" onClick={() => send({ type: 'pass' })}>No tile fits · pass</button>}
          {(teacher || play === 'team') && <div className="dm-team">{s.people.map(p => <span key={p.id} className={active?.id === p.id && play === 'hands' ? 'now' : ''}><span className="avatar c" style={vars({ '--c': playerColour(colours[p.id]) })}>{pieceLetters(p)}</span>{p.name} · {(s.hands![p.id]?.length ?? 0) === 0 ? 'done' : `${s.hands![p.id]?.length} left`}</span>)}</div>}
          {s.correct && <p role="status" className="dm-done">{play === 'solo' ? 'Everyone has finished their line.' : 'The line is complete. Well done, everyone.'}</p>}
          {play === 'solo' && !teacher && !mine.length && !s.correct && <p role="status" className="dm-done">Your line is complete.</p>}
        </>;
        break;
      }
      inner = <><div className={c.kind === 'dominoes' ? 'ca-chain' : 'ca-strips'} ref={mayCarry}>{order.map((id, n) => {
        const item = itemById(id); if (!item) return null;
        const tile = item.dominoRight ? {left:item.title,leftPicture:item.picture,right:item.dominoRight.text,rightPicture:item.dominoRight.picture} : dominoTiles(c.items).find(t => t.id === id)!;
        return <div data-flip={id} role="group" {...liftOf(id, n, c.kind === 'dominoes' ? `${tile.left} | ${tile.right}` : item.title || plainText(item.content))} className={c.kind === 'dominoes' ? 'ca-domino' : 'ca-strip'} key={id} draggable={canAct} onPointerDown={byFinger(id)} onDragStart={e => e.dataTransfer.setData('text/plain', id)} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); move(order.indexOf(e.dataTransfer.getData('text/plain')), n); }}><span className="n">{n + 1}</span>{c.kind === 'dominoes' ? <><span><Picture item={{...item,picture:tile.leftPicture}}/>{tile.left}</span><span><Picture item={{...item,picture:tile.rightPicture}}/>{tile.right}</span></> : <span>{body(item)}</span>}{orderControls(n, item.title || `strip ${n + 1}`)}</div>;
      })}</div><button type="button" className="btn primary ca-go" disabled={!canAct} onClick={() => send({ type: 'check' })}>Check the order</button>{s.checked && <p role="status">{s.correct ? 'The order is correct.' : 'Check the order and try again.'}</p>}</>;
      break;
    case 'memory': {
      const two = c.settings.memoryLayout === 'two';
      // The number of columns that leaves the fullest last row, as wide as tall or wider (16 cards as 4 × 4, 12 as 4 × 3, 20 as 5 × 4).
      const columnsFor = (n: number) => { let best = Math.max(1, Math.ceil(Math.sqrt(n))), most = -1; for (let k = best; k <= Math.max(best, 7); k++) { const full = n % k === 0 ? 1 : (n % k) / k; if (full > most + 1e-9) { most = full; best = k; } } return best; };
      const renderCards = (side?: 'a' | 'b') => { const ids = s.deck.filter(id => !side || (s.deckSides?.[id] ?? s.deckMap?.[id]?.side) === side); return <div className="ca-memory" data-keys="" style={{ ['--mc-cols' as string]: columnsFor(ids.length) }}>{ids.map((id, n) => {
        const face = s.deckMap?.[id] ?? { itemId: id.slice(0, -2), side: s.deckSides?.[id] ?? (id.endsWith(':b') ? 'b' : 'a') }, item = itemById(face.itemId), won = cardWonBy(s, id), up = !!won || s.faceUp.includes(id);
        const sameGroup = two && s.faceUp.length === 1 && (s.deckSides?.[s.faceUp[0]] ?? s.deckMap?.[s.faceUp[0]]?.side) === face.side;
        return <button type="button" key={id} className={`ca-mcard ${up ? 'up' : ''} ${won ? 'won' : ''}`} disabled={!canAct || !myTurn || up || s.faceUp.length === 2 || sameGroup} aria-label={up ? `${item?.title ?? ''}: ${face.side === 'b' ? item?.match ?? '' : 'first half'}` : `Turn over ${side ? `group ${side.toUpperCase()} ` : ''}card ${n + 1}`} onClick={() => send({ type: 'flip', cardId: id })}>{up ? <span className="face" data-fit-words="">{face.side === 'b' ? <>{item && <Picture item={{ ...item, picture: item.matchPicture }} />}{item?.match}</> : item ? body(item) : ''}{won && <small title={`Matched by ${s.people.find(p => p.id === won)?.name ?? ''}`}><span className="sr-only">Matched by </span>{s.people.filter(p => p.id === won).map(p => called.player(p))}</small>}</span> : <span className="pk-back" aria-hidden="true">{n + 1}</span>}</button>;
      })}</div>; };
      inner = <>{two ? <><p className="hint">Turn over one card from each group.</p><div className="ca-memory-groups">{(['a', 'b'] as const).map(side => <section key={side}><h4>Group {side.toUpperCase()}</h4>{renderCards(side)}</section>)}</div></> : renderCards()}{s.faceUp.length === 2 && myTurn && <button type="button" className="btn primary ca-go" aria-keyshortcuts="Space" disabled={busy} onClick={() => send({ type: 'settle' })}>Turn back and change turns</button>}</>;
      break;
    }
    case 'cue':
      inner = c.items.length ? <>{teacher && c.items.length > 1 && <div className="ca-deal">
        <div className="ca-deal-head"><b>Who gets which card</b><span className="ca-deal-acts">
          <button type="button" className="btn small-btn" disabled={busy || !s.people.length} onClick={() => send({ type: 'assign', assignments: Object.fromEntries(s.people.map((p, i) => [p.id, [c.items[i % c.items.length].id]])) })}>Deal in turn</button>
          <button type="button" className="btn small-btn" disabled={busy || !s.people.length} onClick={() => { const ids = c.items.map((it) => it.id).sort(() => Math.random() - .5); send({ type: 'assign', assignments: Object.fromEntries(s.people.map((p, i) => [p.id, [ids[i % ids.length]]])) }); }}>Shuffle and deal</button>
          <NSelect className="ca-deal-all" value="" disabled={busy} aria-label="Give everyone the same card" onChange={e => { if (e.target.value) send({ type: 'assign', assignments: Object.fromEntries(s.people.map(p => [p.id, [e.target.value]])) }); }}><option value="">Same card for everyone…</option>{c.items.map((item, n) => <option key={item.id} value={item.id}>{item.title || item.picture?.alt || `Card ${n + 1}`}</option>)}</NSelect>
        </span></div>
        {s.people.length ? <div className="ca-deal-rows">{s.people.map(p => <div key={p.id} className="ca-deal-row"><span className="avatar c" style={vars({ '--c': playerColour(colours[p.id]) })}>{initials(p.name)}</span><b className="ca-deal-name">{p.name}</b><span className="ca-deal-cards" role="radiogroup" aria-label={`Card for ${p.name}`}>{c.items.map((item, n) => { const on = s.assignments[p.id]?.[0] === item.id; return <button key={item.id} type="button" role="radio" aria-checked={on} className={`ca-deal-chip ${on ? 'on' : ''}`} disabled={busy} onClick={() => send({ type: 'assign', assignments: { ...s.assignments, [p.id]: [item.id] } })}><small>{item.cardType === 'secret' ? 'Secret' : item.cardType ?? 'Character'}</small>{item.title || item.picture?.alt || `Card ${n + 1}`}</button>; })}</span></div>)}</div> : <p className="hint">Learners appear here as they join. Then deal the cards.</p>}
      </div>}{(() => { const one = c.items.length === 1 && (teacher || c.settings.sameCard); const face = (item: ActivityItem) => <div className="ca-cue"><span className="eyebrow accent">{item.cardType === 'secret' ? 'Secret objective' : item.cardType ?? 'Character'}</span><div className="ca-cue-title"><FieldWords item={item} field="title" text={item.title} classId={classId} /></div><div className="ca-cue-text"><Picture item={item} givesWay/>{renderItem ? renderItem(item) : <p><MainWords item={item} text={plainText(item.content)} classId={classId} /></p>}</div><Useful text={item.useful || c.settings.useful} item={item.useful ? item : undefined} /></div>; return <div className={'ca-cues' + (one ? ' ca-cues-one' : '')}>{c.items.map(item => one ? <div key={item.id} className="ca-cue-open">{face(item)}</div> : <Private key={item.id} label={teacher ? `${s.people.filter(p => s.assignments[p.id]?.includes(item.id)).map(p => p.name).join(', ') || 'Not assigned'} · ${item.cardType ?? 'character'}` : s.phase === 'revealed' ? undefined : 'Only you can see this'}>{face(item)}</Private>)}</div>; })()}</> : <Wait title="Your card is on its way">Your teacher will give you a role.</Wait>;
      break;
    case 'ranking':
      inner = <>{ranked()}<Useful text={c.settings.useful} />{agreement}</>;
      break;
    case 'opinion':
      {
        // Learners drop a pin: tap or click the line where you stand. Keyboard: focus the line, use the arrow keys.
        const nameOf = (id: string) => c.settings.showNames === false ? 'A learner' : s.people.find(p => p.id === id)?.name ?? '';
        const saved = s.opinions[selfId];
        const drop = (e: ReactMouseEvent<HTMLDivElement>) => { if (teacher || !canAct || locked) return; const r = e.currentTarget.getBoundingClientRect(); setPosition(Math.round(Math.max(0, Math.min(100, (e.clientX - r.left) / r.width * 100)))); setDropped(true); };
        const nudge = (e: ReactKeyboardEvent<HTMLDivElement>) => { if (teacher || !canAct || locked) return; const step = e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -5 : e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 5 : 0; if (step) { e.preventDefault(); setPosition(v => Math.max(0, Math.min(100, v + step))); setDropped(true); } };
        const locked = !teacher && !!saved && c.settings.pinMove === false;
        const others = Object.entries(s.opinions).filter(([id]) => teacher || (id !== selfId && opinionsShown(c, s, selfId)));
        const mine = !teacher && (dropped || saved);
        inner = <><div className="ca-statement">{c.items[0] ? body(c.items[0]) : null}</div>
          {!teacher && <p className="ca-drop-hint">{locked ? 'Your pin is saved.' : saved && !dropped ? 'This is your pin. Tap the line to move it.' : 'Put your pin on the line to show what you think.'}{!opinionsShown(c, s, selfId) ? ' Other pins appear later.' : ''}</p>}
          <div className={`ca-line-wrap ${!teacher && canAct && !locked ? 'can-drop' : ''}`} onClick={drop} onKeyDown={nudge} {...(!teacher ? { role: 'slider', tabIndex: canAct ? 0 : -1, 'aria-label': 'Your pin on the line', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': position, 'aria-valuetext': `${position}% towards ${c.settings.highLabel || 'Strongly agree'}` } : {})}>
            <div className="ca-line">{others.map(([id, value], n) => <span key={id} className="ca-mark" style={vars({ '--x': `${value.value}%` })}><span className="ca-pin" style={vars({ '--c': playerColour(colours[id] ?? n) })} title={nameOf(id)}>{c.settings.showNames === false ? '•' : initials(nameOf(id))}</span><span className="sr-only">{nameOf(id)}: {value.value}%. {value.reason}</span></span>)}
              {mine && <span key={position} className={`ca-mark me ${dropped ? 'dropped' : ''}`} style={vars({ '--x': `${position}%` })}><span className="ca-pin" style={vars({ '--c': playerColour(colours[selfId]) })}>{initials(nameOf(selfId) || 'Me')}</span></span>}</div>
            <div className="ca-ends"><span>{c.settings.lowLabel || 'Strongly disagree'}</span><span>{c.settings.highLabel || 'Strongly agree'}</span></div></div>
          {teacher && Object.keys(s.opinions).length > 0 && <ol className="ca-opinion-list">{Object.entries(s.opinions).sort((a, b) => a[1].value - b[1].value).map(([id, o]) => <li key={id} style={vars({ '--c': playerColour(colours[id]) })}><span className="ca-pin"><span>{initials(nameOf(id))}</span></span><b>{nameOf(id)}</b><span className="ca-opinion-where">{o.value <= 20 ? c.settings.lowLabel || 'Strongly disagree' : o.value >= 80 ? c.settings.highLabel || 'Strongly agree' : o.value < 45 ? `Leans towards ${(c.settings.lowLabel || 'Strongly disagree').toLowerCase()}` : o.value > 55 ? `Leans towards ${(c.settings.highLabel || 'Strongly agree').toLowerCase()}` : 'In the middle'}</span>{o.reason && <q>{o.reason}</q>}</li>)}</ol>}
          {!teacher && <>{c.settings.askReason && <input className="ca-reason" aria-label="Your reason (optional)" placeholder="Give a reason (optional)" value={reason} disabled={!open} onChange={e => setReason(e.target.value)} />}{!locked && <button type="button" className="btn primary ca-go" disabled={!canAct || !mine} onClick={() => { send({ type: 'opinion', value: position, reason }); setDropped(false); }}>Save my position</button>}</>}</>;
      }
      break;
    case 'survey':
      inner = <div>{c.items.map(item => { const counts = surveyCounts(s, item.id); return <section key={item.id}><h4 className="ca-say">{body(item)}</h4>{!teacher && <div className="ca-opts" role="radiogroup" data-keys="" aria-label={item.title || plainText(item.content)}>{item.options?.map((option, k) => <button key={option} type="button" className={`ca-opt ca-radio ${s.answers[selfId]?.[item.id] === option ? 'on' : ''}`} role="radio" aria-checked={s.answers[selfId]?.[item.id] === option} disabled={!open} onClick={() => send({ type: 'answer', itemId: item.id, value: option })}><i aria-hidden="true" />{listWords(item, 'options', item.options ?? [], /;|\n/, classId)[k]}</button>)}</div>}{(teacher || s.answers[selfId]?.[item.id]) ? <div className="ca-bars">{item.options?.map(option => <div className="ca-bar" key={option}><span>{option}</span><span className="tq-bar"><span style={vars({ '--v': `${100 * (counts[option] ?? 0) / Math.max(1, s.people.length)}%` })} /></span><b>{counts[option] ?? 0}</b></div>)}</div> : <p className="hint">Choose your answer to see the class results.</p>}</section>; })}<p className="hint">Write two sentences about the most common answers.</p>{!teacher ? <label className="ca-setting">Your summary<textarea key={`${selfId}:${s.startedAt}`} rows={3} maxLength={2500} defaultValue={s.summaries?.[selfId] ?? ''} disabled={!open} onBlur={e => send({type:'summary',text:e.target.value})} /></label> : <section aria-label="Learner summaries">{s.people.map(p => <p key={p.id}><b>{p.name}:</b> {s.summaries?.[p.id] || 'No summary yet'}</p>)}</section>}</div>;
      break;
    case 'guessChart':
      inner = <GuessChart c={c} s={s} selfId={selfId} teacher={teacher} canAct={open} send={send} respondent={respondent} onInspect={setInspected} />;
      break;
    case 'findSomeone':
      inner = <><div className="ca-fsw-progress"><span>{Object.values(s.answers[respondent] ?? {}).filter(Boolean).length} of {c.items.length} names found</span><progress value={Object.values(s.answers[respondent] ?? {}).filter(Boolean).length} max={c.items.length} /></div>{teacher && <label className="ca-setting">View a learner’s grid<NSelect value={respondent} onChange={e => setInspected(e.target.value)}>{s.people.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</NSelect></label>}<div className={`ca-fsw ${c.settings.layout==='grid'?'ca-fsw-grid':''}`}>{c.items.map(item => <div key={item.id} className={`ca-fsw-row ${s.answers[respondent]?.[item.id] ? 'done' : ''}`}><span className="ca-fsw-q">{body(item)}{item.question && <small><FieldWords item={item} field="question" text={item.question} classId={classId} /></small>}</span><button className="ca-fsw-name" type="button" disabled={!running || teacher} onClick={() => setChosenName(item.id)}>{(() => { const person = s.people.find(p => p.id === s.answers[respondent]?.[item.id]); return person ? <>{avatar(person, 24)}<span>{person.name}</span><span aria-hidden="true">✓</span></> : 'Add a name'; })()}</button>{c.settings.showFollowUp && <label className="ca-fsw-detail">{item.followUp ? <FieldWords item={item} field="followUp" text={item.followUp} classId={classId} /> : 'One extra detail'}<input aria-label={`Extra detail for ${item.title}`} key={`${respondent}:${s.startedAt}`} maxLength={500} defaultValue={s.details[respondent]?.[item.id] ?? ''} disabled={teacher || !running || !s.answers[respondent]?.[item.id]} onBlur={e => send({ type: 'answer', itemId: item.id, value: s.answers[respondent][item.id], detail: e.target.value })} /></label>}</div>)}</div>{chosenName && <div className="ca-sheet ca-names" role="dialog" aria-label="Choose a classmate" onKeyDown={e => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); e.stopPropagation(); setChosenName(null); } }}><WinHead id="ca-names-title" kicker="Choose a classmate" title="Who did you ask?" onClose={() => setChosenName(null)} /><PeoplePicker single autoFocus={window.matchMedia('(pointer: fine)').matches} label="Search a name" placeholder="Search a name…" empty="No classmates here yet." options={s.people.filter(p => p.id !== selfId).map(p => { const used = c.settings.nameOnce && Object.entries(s.answers[respondent] ?? {}).some(([id, value]) => id !== chosenName && value === p.id); const selected = s.answers[respondent]?.[chosenName] === p.id; return { key: p.id, name: p.name, face: avatar(p, 28), kind: 'person', sub: used ? 'Already on your grid' : undefined, meta: selected ? <span className="ca-name-check">Chosen</span> : undefined, disabled: !!used } satisfies PersonOption; })} onPick={p => { send({ type: 'answer', itemId: chosenName, value: p.key }); setChosenName(null); }} /></div>}{teacher && <section className="ca-class-summary"><h4>Class summary</h4>{c.items.map((item,n) => { const ids = [...new Set(Object.values(s.answers).map(answers => answers[item.id]).filter(Boolean))]; return <p key={item.id}><b>{(item.title||item.picture?.alt||`Prompt ${n+1}`).replace(/[.?!]+$/,'')}</b> · {ids.length ? ids.map(id => s.people.find(p => p.id === id)?.name ?? 'Classmate').join(', ') : <span className="hint">No names yet</span>}</p>; })}</section>}</>;
      break;
    case 'spot': {
      const versions = c.settings.versions ?? [], version = versions[pictureTab] ?? versions[0];
      const comparing = s.phase === 'revealed';
      const showPicture = (v: NonNullable<typeof version>, n: number) => <Private key={n} label={teacher || comparing ? v.name : 'Only you can see this'}>{comparing ? <div className="ca-spot"><SpotPicture picture={v.picture} />{c.settings.differences?.map(d => <span key={d.id} className="ca-ring answer" style={{ left: `${d.x}%`, top: `${d.y}%` }}><span className="sr-only">{d.label}</span></span>)}</div> : <SpotSurface label={v.picture.alt || v.name} enabled={canAct && !teacher} points={s.foundPoints?.[respondent] ?? {}} onMark={(x, y) => send({ type: 'found', x, y })}><SpotPicture picture={v.picture} /></SpotSurface>}{!comparing && <Enlarge below name={v.picture.alt || v.name} view={<SpotPicture picture={v.picture} />} />}</Private>;
      inner = <>{!comparing && versions.length > 1 && <div className="seg" aria-label="Picture version">{versions.map((v, n) => <button type="button" key={n} className={pictureTab === n ? 'on' : ''} onClick={() => setPictureTab(n)}>{v.name}</button>)}</div>}{comparing ? <div className="ca-picture-comparison">{versions.map(showPicture)}</div> : version ? showPicture(version, pictureTab) : <Wait title="Your picture is on its way">Your teacher will give you a version.</Wait>}<p className="ca-found" role="status">{plural(Object.keys(s.foundPoints?.[respondent] ?? {}).length, 'mark')} · {plural(s.found[respondent]?.length ?? 0, 'difference')} found</p>{!teacher && !comparing && <p className="sr-only">Tap the picture to mark a difference. Tap a circle to remove it. With a keyboard, use the arrow keys and Enter. Hold Shift for smaller steps.</p>}</>;
      break;
    }
    case 'taboo': {
      const item = teacher ? c.items[s.cardIndex] : c.items[0];
      if (s.phase === 'ended') { inner = <Wait title="The game has finished">Well done.</Wait>; break; }
      inner = myTurn && item ? <CardFor teams={teams} label={teacher ? `${active?.name ?? 'Describer'}’s card` : 'Only you can see this'}><div className="ca-taboo"><div className="ca-taboo-word"><small>Describe this word</small><MainWords item={item} text={item.title} classId={classId} /></div><Picture item={item} /><ul>{listWords(item, 'taboo', item.taboo ?? [], /,|;|\n/, classId).map((word, k) => <li key={k}>{word}</li>)}</ul><div className="ca-taboo-actions"><button type="button" className="btn primary" aria-keyshortcuts="G" disabled={!canAct || remaining === 0} onClick={() => send({ type: 'gotIt' })}>Got it</button><button type="button" className="btn" aria-keyshortcuts="S" disabled={!canAct || remaining === 0} onClick={() => send({ type: 'skip' })}>Skip</button></div></div></CardFor> : teams ? <Wait title={`${active?.name ?? 'A team'} is playing`}>The word is on the class board.</Wait> : <Wait title={`Listen to ${active?.name ?? 'the describer'}`}>Guess the word. The describer keeps the card hidden.</Wait>;
      // Teams: the teacher passes the turn on where the class is looking, as soon as the time is up.
      if (teams && teacher && running && remaining === 0) inner = <>{inner}<div className="ca-pass"><p role="status">Time’s up.</p><button type="button" className="btn primary" aria-keyshortcuts="Space" disabled={busy} onClick={() => send({ type: 'swap' })}>{`Start ${s.people[(s.turn + 1) % s.people.length]?.name ?? 'the next team'}’s turn`}</button></div></>;
      if (!teacher && !teams && running && remaining === 0) inner = <>{inner}<div className="ca-pass"><p role="status">Time’s up.</p><button type="button" className="btn primary" disabled={busy} onClick={() => send({ type: 'swap' })}>Next describer</button></div></>;
      break;
    }
    case 'languageMaze': case 'logicGrid': case 'formFill': {
      const Response = c.kind === 'languageMaze' ? LanguageMaze : c.kind === 'logicGrid' ? LogicGrid : FormCompletion;
      inner = <Response c={c} s={s} person={respondent} teacher={teacher} canAct={open} send={send} body={body} />; break;
    }
    case 'passWrite':
      inner = <PassWrite c={c} s={s} selfId={selfId} teacher={teacher} canAct={canAct} send={send} />; break;
    case 'tiles':
      inner = <Tiles c={c} s={s} teacher={teacher} canAct={canAct} send={send} />; break;
    case 'snap':
      inner = <Snap c={c} s={s} selfId={selfId} teacher={teacher} canAct={canAct} send={send} />; break;
    case 'counters':
      inner = <Counters c={c} s={s} selfId={selfId} teacher={teacher} canAct={canAct} send={send} />; break;
    case 'goFish':
      inner = <GoFish key={s.startedAt ?? 0} c={c} s={s} selfId={selfId} teacher={teacher} canAct={canAct} send={send} classId={classId} colours={colours} drive={!host && (!teacher || !pane)} />; break;
    case 'ships': case 'secretPicture':
      // Before the sides are dealt there is no board to draw, only the sentences on it.
      inner = s.phase !== 'running' && !s.grid?.sides.a.who.length ? <GridSheet c={c} /> : <GridStage key={s.startedAt ?? 0} c={c} s={s} selfId={selfId} teacher={teacher} canAct={canAct} send={send} classId={classId} drive={!host && (!teacher || !pane)} />; break;
    case 'speaking':
      inner = null; // drawn on its own, below
      break;
    case 'sealedBids': case 'compareAccounts': case 'findPartner': case 'caseConference': case 'backToBoard': case 'pairedCrossword': case 'hangman':
      inner = <PairStage c={c} s={s} selfId={selfId} teacher={teacher} canAct={canAct} send={send} body={body} picture={picture => <SpotPicture picture={picture} />} avatar={avatar} Private={Private} Wait={Wait} inPane={!!side} showKey={hostKey} onShowKey={setHostKey} />;
      break;
  }
  // A timer is just the timer, large or in the line: no game box, no header, no waiting for the teacher to press Start.
  if (c.kind === 'speaking') return <TimerTool config={c} teacher={teacher} classId={classId} />;
  // The teacher's commands: the one next step, then Reset and End. In a lesson taught live they sit in the
  // right-hand pane with the learners; in a preview, with no pane, they are under the activity.
  const upNext: PaneCommand | undefined = (c.kind === 'cue' && c.items.length < 2 && running) ? undefined : (!running||['cue','spot','opinion','strips','dominoes','memory','bingo','ranking','languageMaze','logicGrid','formFill','passWrite','tiles','snap','goFish','ships','secretPicture'].includes(c.kind)||c.kind in PAIR_REVEAL_LABEL) ? { label: s.phase === 'ready' ? 'Start' : running ? (['cue','spot'].includes(c.kind)?'Compare versions':c.kind==='opinion'?'Reveal positions':['strips','dominoes'].includes(c.kind)?'Show correct order':c.kind==='memory'?'Reveal cards':c.kind==='bingo'?'Reveal calls':c.kind==='ranking'?'Compare rankings':c.kind==='passWrite'?'Show the stories':c.kind==='tiles'?'Show the answer':c.kind==='snap'?'Show the groups':c.kind==='goFish'?'Show all the families':c.kind==='ships'?'Show both seas':c.kind==='secretPicture'?'Show both pictures':PAIR_REVEAL_LABEL[c.kind as keyof typeof PAIR_REVEAL_LABEL]??'Show results') : 'Play again', disabled: busy, onClick: () => run({ type: s.phase === 'ready' ? 'start' : running ? 'reveal' : 'reset' }) } : undefined;
  // In teams the class reads this screen, so what shows the answers is never the button that is easy to press: it is in the ••• menu.
  // Back to the board after its last word: there is nothing left to give away, and the next thing is another game.
  const played = teams && running && !!s.board?.done;
  const tells = teams && running && !played ? upNext : undefined, nextStep: PaneCommand | undefined = played ? { label: 'Play again', disabled: busy, onClick: () => run({ type: 'reset' }) } : tells ? undefined : upNext;
  const commands: PaneCommand[] = [...(tells ? [{ ...tells, note: 'The class sees the answers, and the game stops.' }] : []), { label: 'Reset', disabled: busy, onClick: () => run({ type: 'reset' }) }, ...(running ? [{ label: 'End', disabled: busy, onClick: () => run({ type: 'end' }) }] : []), ...(c.kind === 'taboo' && s.phase !== 'ready' ? [{ label: teams ? 'Go to the next team' : 'Swap roles', disabled: busy, onClick: () => run({ type: 'swap' }) }] : [])];
  // An auction, a word on the board and a crossword have steps of their own inside a round.
  const bid = c.kind === 'sealedBids' && running ? bidNext(s) : null, word = c.kind === 'backToBoard' && running && s.board && !s.board.done ? s.board : null;
  const guesser = word && s.people.find(p => p.id === word.guesser)?.name;
  const stepNow: PaneCommand | undefined = bid ? { label: bid.label, disabled: busy, onClick: () => run({ type: 'bidStep', step: bid.step }) }
    : word ? word.shown === false ? { label: 'Show the word', disabled: busy || !guesser, onClick: () => run({ type: 'boardShow', at: word.at }) } : { label: guesser ? `${guesser} got it` : 'Got it', disabled: busy, onClick: () => run({ type: 'boardGot', at: word.at }) }
    // On their own screen a teacher who runs it has this button beside the charts.
    : host && c.kind === 'guessChart' && running && s.round === 0 ? { label: 'Swap the charts', disabled: busy, onClick: () => run({ type: 'swap' }) } : undefined;
  const stepMore: PaneCommand[] = [...(word && word.shown !== false ? [{ label: 'Skip', disabled: busy, onClick: () => run({ type: 'boardSkip', at: word.at }) }] : []),
    ...((c.kind === 'sealedBids' || c.kind === 'pairedCrossword') && running && !host ? [{ label: hostKey ? 'Hide the answers' : 'Show the answers', note: 'On your screen only', onClick: () => setHostKey(v => !v) }] : [])];
  // Nothing goes above the activity. A closed pane is opened again from the edge of the screen. Only where there
  // is no such pane at all (a preview) do the commands follow the activity, under it.
  const noPane = leads && !side;
  const paneHere = noPane && pane ? <div className="ca-run ca-run-groups">
    {pane.groups && pane.groups.length > 1 && <label className="ca-run-see"><span>See</span><NSelect value={pane.groupId ?? ''} onChange={e => pane.onGroup?.(e.target.value)}>{pane.groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</NSelect></label>}
    {(pane.menu ?? []).flatMap(section => section.items).map(item => <button type="button" className="btn small-btn" key={item.label} disabled={item.disabled} title={item.note} onClick={item.onClick}>{item.label}</button>)}
    {teams && pane.top}{pane.notices}{pane.after}
  </div> : null;
  // One shell for every kind: the activity itself, and beside it who is playing, what to do now and the one
  // main action. No line of labels and no turn strip above it. The board game draws its own side.
  const isBoard = c.kind === 'board', grid = isGrid(c.kind);
  // Go fish fills the room it has by itself, like the board; the sets shown afterwards are laid out like the others.
  const ownRoom = isBoard || (c.kind === 'goFish' && s.phase !== 'revealed') || (grid && !!s.grid?.sides.a.who.length);
  const waiting = !teacher && s.phase === 'ready';
  const showScores = Object.keys(s.scores).length > 0 && c.settings.scoring !== false && !['snap', 'counters', 'board', 'goFish', 'ships', 'secretPicture'].includes(c.kind);
  const withSide = !isBoard && c.kind !== 'goFish' && !grid && !waiting && (!teacher || (takesTurns && !!active && s.phase !== 'ready'));
  const what = withSide ? whatNow(c, s, selfId, teacher) : null;
  // Play has begun once something has happened after this screen first showed it running.
  if (running && firstSeq.current === null) firstSeq.current = s.seq; else if (!running) firstSeq.current = null;
  const begun = firstSeq.current !== null && s.seq > firstSeq.current;
  const finished = s.completed?.includes(selfId);
  const sideRest = !running ? undefined : takesTurns && active ? (active.id === selfId ? <><b>Your turn</b></> : <><b>{called.player(active)}</b> is playing</>) : finished && !host ? <>Wait for your teacher.</> : undefined;
  const sideTime = remaining !== null && running ? <span className="as-time" role="timer" aria-label={`${remaining} seconds remaining`}>{remaining}s</span> : null;
  const sideGo = !teacher && c.kind === 'cue' && running ? <button type="button" className="btn primary as-go" disabled={busy || finished} onClick={() => send({ type: 'finishResponse' })}>{finished ? 'Finished' : 'I’ve finished'}</button> : null;
  const sideAction = sideRest || sideTime || sideGo ? <MainAction rest={sideRest}>{sideTime}{sideGo}</MainAction> : undefined;
  const stageSide = withSide && what ? <ActivitySide label="Your activity" brief begun={begun} carry={without}
    players={<PlayersRow people={s.people} colours={colours} activeId={takesTurns && running ? active?.id : undefined} selfId={selfId} />}
    card={<PromptCard kicker={what.kicker} quiet guide changeKey={what.text}><span>{what.text}</span>{running && !phone && KEYS_SAY[c.kind] && (teacher || !teams) && <small className="ca-keys" id={`keys-${c.id}`}>With a keyboard: {teams && c.kind === 'snap' ? 'Press the number of the team that calls Snap, and T to turn a card.' : KEYS_SAY[c.kind]}</small>}{showScores && <ul className="as-scores" aria-label="Scores">{Object.entries(s.scores).map(([id, score]) => <li key={id}><span>{s.people.find(p => p.id === id)?.name ?? c.settings.teamNames?.[id] ?? id}</span><b>{score}</b></li>)}</ul>}</PromptCard>}
    said={phone ? sideRest : undefined} action={phone ? (sideTime || sideGo ? <MainAction>{sideTime}{sideGo}</MainAction> : undefined) : sideAction} /> : null;
  // Taught live, others see what a learner points at (src/lib/pointAt.ts), but not a choice they can't see yet.
  const ownChoice = s.phase !== 'revealed' && (c.kind === 'opinion' ? c.settings.pinsVisible !== 'always' : ['survey', 'guessChart', 'sealedBids', 'ships', 'secretPicture'].includes(c.kind));
  return <MediaClass.Provider value={classId}><section ref={flipBox} data-point-own={ownChoice || undefined} className={`ca ca-kind-${c.kind} ca-pal-${c.settings.colours ?? 'class'}`} aria-label={ACTIVITY_LABELS[c.kind]} tabIndex={s.phase !== 'ready' ? -1 : undefined} onKeyDown={gameKeys}>
    {error && <p role="alert" className="ca-error">{error}</p>}
    <div ref={progressRoot} className={'ca-fit-main' + (stageSide ? ' ca-with-side' : '')}><div className={'ca-stage-main gb-host' + (opening ? ' gb-is-opening' : '')}>{opening && <GameBoxOpening config={c} />}{waiting ? <GameBox config={c} note={emptyNote ? undefined : 'Keep this activity open. It will start here.'}><GameBoxWaiting>{emptyNote ?? 'Waiting for your teacher to start'}</GameBoxWaiting></GameBox> : ownRoom ? inner : <FitBox on={fit} className={teacher ? 'fb-teacher' : 'fb-learner'}>{inner}</FitBox>}</div>{stageSide}{leads && side && createPortal(<ProgressPanel plays={!!host} config={c} state={s} selected={respondent} onSelect={setInspected} extras={{ ...pane, next: stepNow ?? nextStep, more: stepMore, menu: [{ items: [...(stepNow && nextStep ? [nextStep] : []), ...commands] }, ...(pane?.menu ?? [])], ...(grid && !host ? { after: <><GridPane c={c} s={s} busy={busy} send={send} />{pane?.after}</> } : {}), ...(c.kind === 'goFish' && !host ? { after: <><FishHands c={c} s={s} colours={colours} busy={busy} send={send} classId={classId} />{pane?.after}</> } : {}) }} />, side)}</div>
    {noPane && <div className="ca-run"><span className={`ca-state ${running ? 'live' : ''}`}><i aria-hidden="true" />{s.phase === 'ready' ? 'Ready' : running ? 'Running' : s.phase === 'revealed' ? 'Comparing' : 'Ended'}</span>{commands.filter(x => x.label !== 'Swap roles').map(x => <button type="button" className="btn small-btn" key={x.label} disabled={x.disabled} onClick={x.onClick}>{x.label}</button>)}{nextStep && <button type="button" className="btn primary ca-next" disabled={nextStep.disabled} onClick={nextStep.onClick}>{nextStep.label}</button>}{commands.filter(x => x.label === 'Swap roles').map(x => <button type="button" className="btn" key={x.label} disabled={x.disabled} onClick={x.onClick}>{x.label}</button>)}</div>}
    {paneHere}
    {s.phase === 'ended' && (isBoard || stageSide ? <p role="status" className="sr-only">This activity has ended.</p> : <p role="status" className="ca-ended">This activity has ended.</p>)}
    {showScores && !stageSide && <ul className="as-scores as-scores-foot" aria-label="Scores">{Object.entries(s.scores).map(([id, score]) => <li key={id}><span>{s.people.find(p => p.id === id)?.name ?? c.settings.teamNames?.[id] ?? id}</span><b>{score}</b></li>)}</ul>}
    <span className="sr-only" aria-live="polite">{s.phase === 'ready' ? 'The activity hasn’t started yet. ' : s.phase === 'running' ? 'The activity has started. ' : s.phase === 'revealed' ? 'Look at the answers together. ' : ''}{active && running && (takesTurns || c.kind === 'board') ? `${active.name}’s turn.` : ''}{c.kind === 'board' && s.die !== null && active ? ` ${active.name} ${boardMoverOf(c.settings.mover) === 'coin' ? `got ${s.coin === 'tails' ? 'tails and moves 2' : 'heads and moves 1'}` : `rolled ${s.die}`}.` : ''}{s.submitted ? 'Everyone has agreed.' : ''}</span>
    {keysUsed && running && !phone && (teacher || !teams) && ['board', 'goFish', 'ships', 'secretPicture'].includes(c.kind) && <p className="ca-keys">With a keyboard: {KEYS_SAY[c.kind]}</p>}
    <span className="sr-only" aria-live="polite">{liftSaid}</span>
  </section></MediaClass.Provider>;
}
