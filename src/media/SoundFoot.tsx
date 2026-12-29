import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { placeKey } from '../lib/recordingPart';
import { goToPlayer } from './goToPlayer';
import { classMedia, learnerMayPlay, onClassMedia } from '../lib/liveAudio';
import { CatchButton, type Catch } from './CaughtUi';
import { BackIcon, PlayIcon } from './SlimRow';
import { dropSounds, keepSounds, onSoundNow, openSounds, soundNow, type Sound } from './sounds';

// While a lesson’s recording plays and its player is out of sight (the learner is at the questions, or at another task), a
// thin bar stands on the task’s foot: Play, back 5 seconds, its name, which goes back to it, and close. It belongs to the
// foot, so it is never over the keyboard, a call or the foot’s own buttons, and the task’s words can scroll clear of it.

const JUST = 120_000; // a sound that was paused stays at hand this long
const here = (s: Sound, now = Date.now()) => s.st.playing || s.st.starting || (s.stoppedAt > 0 && now - s.stoppedAt < JUST && s.at < s.end - 0.05);

/** In a lesson’s page. open: the tasks whose sounds may go on: not one that is locked, hidden or handed in. */
export function useLessonSounds(itemId: string, open: string[]) {
  const list = open.join('|'), may = useMemo(() => new Set(list.split('|')), [list]), now = useRef(may);
  now.current = may;
  useEffect(() => {
    const mine = (s: Sound) => s.itemId === itemId && now.current.has(s.taskId) && here(s);
    keepSounds(mine);
    // The lesson is left: its sound stops.
    return () => { if (dropSounds(mine)) window.setTimeout(() => soundNow()?.left()); };
  }, [itemId]);
  // The teacher locked or hid its task: it stops.
  useEffect(() => { const s = soundNow(); if (s && s.itemId === itemId && s.taskId && !may.has(s.taskId)) { s.pause(); s.forget(); } }, [may, itemId]);
}

/** On the foot of the task that is open. onOpen: show a task. */
export function SoundFoot({ itemId, onOpen }: { itemId: string; onOpen: (taskId: string) => void }) {
  const version = useSyncExternalStore(onSoundNow, nowKey), s = soundNow();
  const [shut, setShut] = useState(''), [, later] = useState(0);
  const on = !!s && s.itemId === itemId && !!s.taskId && !s.st.seen && here(s), paused = on && !s!.st.playing && !s!.st.starting;
  useEffect(() => { if (s?.st.playing) setShut(''); }, [s, s?.st.playing]);
  useEffect(() => { if (!paused) return; const t = window.setTimeout(() => later((n) => n + 1), JUST); return () => window.clearTimeout(t); }, [paused, version]);
  // Only the teacher’s device plays, and the player here is out of sight: the button to mark a moment stays at hand.
  const media = useSyncExternalStore(onClassMedia, classMedia), mine = media ? openSounds().find((x) => x.mediaId === media && x.itemId === itemId) : undefined, unseen = useSyncExternalStore(mine?.subscribe ?? NONE, () => !!mine && !mine.st.seen);
  if (mine && unseen && mine.memo.caught) return <div className="sf" role="group" aria-label="The recording"><button type="button" className="sf-name" onClick={() => goToPlayer(placeKey(media, mine.part))} data-tip="Back to the recording"><span>{mine.name || 'Recording'}</span></button><CatchButton {...(mine.memo.caught as Catch)} /></div>;
  if (!on || shut === s!.key) return null;
  return <Bar s={s!} onClose={() => { s!.pause(); setShut(s!.key); }} onBack={() => { onOpen(s!.taskId); goToPlayer(placeKey(s!.mediaId, s!.part)); }} />;
}
const NONE = () => () => {};
const nowKey = () => { const s = soundNow(); return s ? `${s.key}|${s.version}` : ''; };

function Bar({ s, onClose, onBack }: { s: Sound; onClose: () => void; onBack: () => void }) {
  const bar = useRef<HTMLDivElement>(null), playing = s.st.playing || s.st.starting, name = s.name || 'Recording';
  const stop = s.rules.open, wait = s.follows && !learnerMayPlay(), at = stop ? s.rules.points.indexOf(stop) + 1 : 0;
  useEffect(() => s.on((t) => bar.current?.style.setProperty('--at', String(s.end ? Math.min(1, Math.max(0, (t - s.from) / (s.end - s.from))) : 0))), [s]);
  return (
    <div className="sf" ref={bar} role="group" aria-label="The recording">
      {!wait && <button type="button" className={'mp-play' + (s.st.starting ? ' starting' : '')} disabled={s.spent && !playing} onClick={stop ? onBack : s.toggle} aria-label={stop ? `Back to question ${at}` : `${playing ? 'Pause' : 'Play'} ${name}`}><i><PlayIcon playing={playing} /></i></button>}
      {!wait && !s.fixed && <button type="button" className="mp-b" aria-label="Back 5 seconds" data-tip="Back 5 seconds" onClick={() => s.seek(s.at - 5)}><BackIcon /></button>}
      <button type="button" className="sf-name" onClick={onBack} data-tip="Back to the recording"><span>{stop ? `Question ${at} is waiting` : name}</span></button>
      {!!s.memo.caught && !stop && <CatchButton {...(s.memo.caught as Catch)} />}
      {!wait && <button type="button" className="mp-b" aria-label="Close" data-tip="Stop and close" onClick={onClose}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg></button>}
    </div>
  );
}
