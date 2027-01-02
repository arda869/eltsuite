import { saidOr } from '../lib/saidOr';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { I } from '../components/CallScreen';
import { Chevron } from '../components/Chevron';
import { showToast } from '../components/Window';
import { ask, tell } from '../lib/ask';
import { callMe, engineState, noteInCall, raiseHand, type EngineState } from '../lib/callEngine';
import { canMake, leaveSeat, sentTo, setCallTeacher, takeSeat, teachPath, type CallTeaching, type OnNow } from '../lib/callLesson';
import type { OpenCall } from '../lib/calls';
import { FRAME, HAND } from '../lib/callSeat';
import { lessonSessionApi } from '../lib/lessonSession';
import { teachNeedsRoom } from '../lib/lessonRoom';
import { useDismiss } from '../lib/useDismiss';
import type { Tile } from '../lib/callEngine';
import './call-lesson.css';

const TeachPicker = lazy(() => import('./TeachPicker').then((m) => ({ default: m.TeachPicker })));

/** Ends what is on in the call. The lesson's own page asks when it is open here, so what was changed in it can be kept. */
export async function stopTeaching(on: OnNow, way: CallTeaching['way'], open: () => void) {
  if (!window.dispatchEvent(new Event('call-lesson-stop', { cancelable: true }))) return;
  if (way === 'class') return open(); // its End button is on the lesson's page
  if (!(await ask(`Stop teaching “${on.title}”? Everyone goes back to the call, and the call goes on. Learners can’t answer any more.`, { ok: 'Stop teaching' }))) return;
  await lessonSessionApi('end', { classId: on.classId }).catch((e) => tell(`We couldn’t stop it. ${saidOr(e, 'Check your connection and try again.')}`));
}

/** Choosing what to teach, from wherever the button is. */
export function useTeach(call: OpenCall | null, t: CallTeaching) {
  const navigate = useNavigate(), [picking, setPicking] = useState(false);
  const go = (at: { classId: string; itemId: string }) => {
    setPicking(false);
    sentTo(at.classId);
    navigate(teachPath(at, true) + (t.way === 'class' ? '&stay=1' : ''));
  };
  return {
    pick: () => { if (!teachNeedsRoom()) setPicking(true); },
    stop: () => void (t.on && stopTeaching(t.on, t.way, () => navigate(teachPath(t.on!, false)))),
    open: () => void (t.on && navigate(teachPath(t.on, false))),
    window: picking && call && t.lead ? <Suspense fallback={null}><TeachPicker call={call} t={t} onClose={() => setPicking(false)} onStarted={go} /></Suspense> : null,
  };
}

/** The button in a call's bar. Once something is on, it opens a short menu: choose something else, or stop. */
export function TeachButton({ t, teach, compact, light }: { t: CallTeaching; teach: ReturnType<typeof useTeach>; compact?: boolean; light?: boolean }) {
  const [open, setOpen] = useState(false), ref = useDismiss<HTMLSpanElement>(open, () => setOpen(false));
  if (!t.lead || compact) return null;
  const cls = light ? '' : 'ks-b ks-teach', size = light ? 19 : 20;
  if (!t.on) return <button type="button" className={cls} onClick={teach.pick} aria-label="Teach live: choose a lesson, a game or a file" data-tip="Teach a lesson, a game or a file">
    <I n="teach" s={size} />{!light && <span>Teach live</span>}
  </button>;
  const row = (icon: string, label: string, go: () => void) => <button type="button" role="menuitem" onClick={() => { setOpen(false); go(); }}><span className="ks-tick"><I n={icon} s={15} /></span>{label}</button>;
  return <span className={'ks-moreanchor' + (light ? ' rm-more ks-light' : '')} ref={ref}>
    <button type="button" className={cls + ' on'} aria-haspopup="menu" aria-expanded={open} aria-label="Teaching live" data-tip="Teaching live" onClick={() => setOpen((v) => !v)}><I n="teach" s={size} />{!light && <><span>Teaching</span><Chevron open={open} size={14} /></>}</button>
    {open && <span className="ks-menu up" role="menu">
      {t.way === 'call' && <span className="ks-k">{t.on.title}</span>}
      {!light && row('tab', 'Go to what’s on', teach.open)}
      {row('teach', 'Teach something else…', teach.pick)}
      {row('stop', 'Stop teaching', teach.stop)}
    </span>}
  </span>;
}

/** The organiser makes a person a teacher for this call, or a learner again. */
export async function changePart(call: OpenCall, t: CallTeaching, x: Tile) {
  const now = !!t.teachers[x.key!], first = x.name.split(' ')[0];
  if (now && t.on?.by === x.key && !(await ask(`Make ${first} a learner? What ${first} is teaching, “${t.on!.title}”, stops for everyone. The call goes on.`, { ok: 'Make a learner' }))) return;
  await setCallTeacher(call, x.key!, !now).catch((e) => tell(`We couldn’t change that. ${saidOr(e, 'Check your connection and try again.')}`));
}
export function PartButton({ call, t, x }: { call: OpenCall; t: CallTeaching; x: Tile }) {
  const [busy, setBusy] = useState(false);
  if (!canMake(t, x)) return null;
  const label = t.teachers[x.key!] ? 'Make a learner' : 'Make a teacher';
  return <button type="button" className="ks-part" disabled={busy} aria-label={`${label}: ${x.name}`} onClick={() => { setBusy(true); void changePart(call, t, x).finally(() => setBusy(false)); }}>{busy ? 'One moment…' : label}</button>;
}
/** Said once to the organiser, when somebody here can’t be made a teacher. */
export const partNote = (t: CallTeaching, tiles: Tile[]) => (t.organising && tiles.some((x) => !x.local && x.role !== 'teacher') ? 'Only people signed in with a teacher account can be made a teacher.' : '');

const AWAY_MS = 2 * 60_000;
declare const __BUILD__: string;
// Journeys don't wait two minutes.
const awayFor = () => (__BUILD__ === 'dev' && Number(localStorage.getItem('ll.callAway'))) || AWAY_MS;
/** Where this person should be: a teacher of the call at the lesson, everybody else with it beside the call. Says so when that changes. */
export function useCallPart(call: OpenCall | null, s: EngineState, t: CallTeaching): { show: OnNow | null } {
  const navigate = useNavigate();
  const say = (words: string) => (document.querySelector('.ks:not(.ks-mini)') ? noteInCall(words) : showToast(words, true));
  const here = t.way === 'call' ? t.on : null;
  // Made a teacher, or a learner again.
  const was = useRef<{ call: string; lead: boolean } | null>(null), key = `${t.organiser} ${call?.chatId ?? call?.sessionId ?? call?.code ?? ''}`;
  useEffect(() => {
    if (t.way !== 'call' || !t.organiser) return;
    const before = was.current;
    was.current = { call: key, lead: t.lead };
    if (!before || before.call !== key || before.lead === t.lead || t.organising) return;
    say(t.lead ? 'You’re a teacher in this call now. You can choose what to teach.' : 'You’re a learner in this call now.');
    if (!t.lead && /^\/class\//.test(window.location.pathname)) navigate('/', { replace: true });
  }, [key, t.way, t.lead]); // eslint-disable-line react-hooks/exhaustive-deps
  // A teacher goes to what is on, once for each thing. They can look at something else and come back.
  useEffect(() => {
    if (!here || !t.lead || sentTo() === here.classId) return;
    sentTo(here.classId);
    navigate(teachPath(here, false));
  }, [here?.classId, t.lead]); // eslint-disable-line react-hooks/exhaustive-deps
  // One way to put a hand up: a learner's hand goes on into the lesson, and everybody's comes down in the call.
  useEffect(() => {
    if (!here) return;
    const now = engineState(), mine = now.tiles.find((x) => x.local);
    if (!mine || !now.hands[mine.id]) return;
    if (!t.lead) try { sessionStorage.setItem(HAND, '1'); } catch { /* they can put it up again */ }
    raiseHand(false);
  }, [here?.classId]); // eslint-disable-line react-hooks/exhaustive-deps
  // Nobody here to teach it: it waits a little, then the call is a plain call until a teacher is back.
  const led = s.tiles.some((x) => x.key && (x.key === t.organiser || !!t.teachers[x.key])) || s.status !== 'joined' || s.lost;
  const [away, setAway] = useState(false);
  useEffect(() => {
    if (led || !here) return setAway(false);
    const id = window.setTimeout(() => setAway(true), awayFor());
    return () => window.clearTimeout(id);
  }, [led, !!here]);
  const show = here && !t.lead && !away ? here : null;
  const last = useRef('');
  useEffect(() => {
    const before = last.current;
    last.current = show?.classId ?? '';
    if (before && !show) { if (!away) leaveSeat(); /* their place waits with the lesson while nobody teaches it */ if (!t.lead) say(away ? 'Nobody is teaching now, so you’re back in the call.' : 'Your teacher has finished. You’re back in the call.'); }
  }, [show?.classId]); // eslint-disable-line react-hooks/exhaustive-deps
  return { show };
}

/** What is being taught, inside the call, for everybody who takes part as a learner. */
export function LessonFrame({ on }: { on: OnNow }) {
  const [at, setAt] = useState(''), [error, setError] = useState(''), [tries, setTries] = useState(0);
  useEffect(() => {
    let live = true;
    setError('');
    void takeSeat(on, callMe().name || 'Learner').then(() => live && setAt(`/learn/${encodeURIComponent(on.itemId)}`), (e) => live && setError(saidOr(e)));
    return () => void (live = false);
  }, [on.classId, tries]); // eslint-disable-line react-hooks/exhaustive-deps
  return <section className="ks-lesson" aria-label={on.title}>
    {at ? <iframe name={FRAME} title={on.title} src={at} allow="microphone; camera; autoplay; fullscreen; clipboard-write" />
      : <div className="ks-wait" role="status">{error ? <><span>{error}</span><button type="button" className="ks-pill primary" onClick={() => setTries((n) => n + 1)}>Try again</button></> : `Opening “${on.title}”…`}</div>}
  </section>;
}
