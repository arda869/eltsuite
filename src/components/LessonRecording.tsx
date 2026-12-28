import { useEffect, useRef, useState } from 'react';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import { ask, tell } from '../lib/ask';
import { useAuth } from '../lib/auth';
import { callElsewhere, moveToSpareRoom, openCallNow, type OpenCall } from '../lib/calls';
import { isOwnClass } from '../lib/callEngine';
import { db } from '../lib/firebase';
import { hasVideoRoom, modeOfItem } from '../lib/lessonMode';
import { isLive, liveRef, type LiveState } from '../lib/live';
import { askRecording, RECORDING_DAYS, recordingError, useMayRecord, useRecordingNow, type RecordingNow } from '../lib/recordings';
import './lesson-recording.css';

// Recording an online lesson, for the call controls: RecordButton (teachers), and RecordingNotice,
// which everyone in the call has the whole time a recording runs. Only the class's main room is
// recorded. Put the notice where it is always on screen: it also stops a recording when its lesson
// ends, or when the teacher who started it leaves the call.

// Group rooms are ready rooms (r-…); a class's own room is c-….
const inGroupRoom = (call: OpenCall) => !!call.group || /\/r-[a-z0-9]+/.test(call.url.split('?')[0]);

// The lesson being taught online in this class now, or null.
function useOnlineLesson(classId?: string) {
  const [live, setLive] = useState<LiveState | null>(null);
  const [online, setOnline] = useState('');
  const [, tick] = useState(0);
  useEffect(() => {
    if (!classId) return;
    const off = onSnapshot(liveRef(classId), (s) => setLive((s.data() as LiveState) ?? null), () => setLive(null));
    const t = window.setInterval(() => tick((n) => n + 1), 30000);
    return () => (off(), window.clearInterval(t));
  }, [classId]);
  const itemId = isLive(live) ? live!.itemId : '';
  useEffect(() => {
    let dead = false;
    setOnline('');
    if (classId && itemId) void getDoc(doc(db, 'classes', classId, 'items', itemId)).then((d) => !dead && setOnline(d.exists() && hasVideoRoom(modeOfItem(d.data())) ? itemId : ''), () => {});
    return () => void (dead = true);
  }, [classId, itemId]);
  return { online: online && online === itemId ? itemId : null, live, itemId };
}

const clock = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  const two = (n: number) => String(n).padStart(2, '0');
  return s >= 3600 ? `${Math.floor(s / 3600)}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`;
};
function Time({ from }: { from: number }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);
  return <span className="lrec-time">{clock(now - from)}</span>;
}

// “Record the lesson”, then the time in red and Stop. Shown to a teacher whose organisation (or a
// super admin) has turned recording on, while they teach an online lesson.
// `className` is the look of the controls it stands in; `compact` leaves only Stop.
export function RecordButton({ call, compact, className = 'ks-b' }: { call: OpenCall; compact?: boolean; className?: string }) {
  const { profile } = useAuth();
  if (profile?.role !== 'teacher' || !call.classId) return null;
  return <Button call={call} classId={call.classId} compact={compact} className={className} />;
}
function Button({ call, classId, compact, className }: { call: OpenCall; classId: string; compact?: boolean; className: string }) {
  const may = useMayRecord();
  const now = useRecordingNow(classId);
  const { online } = useOnlineLesson(classId);
  const [busy, setBusy] = useState(false);
  if (now)
    return (
      <button type="button" className={(className + ' lrec-stop').trim()} disabled={busy} onClick={() => void stop()} aria-label="Stop recording" data-tip="Stop recording">
        <i className="lrec-square" aria-hidden="true" />
        <Time from={now.at} />
        <span>{busy ? 'Stopping…' : 'Stop'}</span>
      </button>
    );
  // The small strip has room only for Stop.
  if (!may || !online || compact || inGroupRoom(call)) return null;
  async function start() {
    const yes = await ask(
      `Record this lesson? Everyone in the call sees “This lesson is being recorded” the whole time, and so does anyone who joins later. It records the main room: sound, cameras and shared screens. Group rooms are never recorded. The recording is kept with the lesson for ${RECORDING_DAYS} days, then deleted. Only the class’s teachers can watch it, until you share it.${isOwnClass(call.url) ? ' The class goes to its other video room first. The call stops for a moment and starts again by itself.' : ''}`,
      { ok: 'Start recording' },
    );
    if (!yes) return;
    setBusy(true);
    try {
      await moveToSpareRoom(); // only from our own tool, where nothing can be recorded
      await askRecording({ action: 'start', classId, id: crypto.randomUUID() });
    } catch (e) {
      void tell(recordingError(e, 'We couldn’t start the recording. Nothing was recorded. Check your connection and try again.'));
    }
    setBusy(false);
  }
  async function stop() {
    if (!now) return;
    setBusy(true);
    try {
      await askRecording({ action: 'stop', classId, id: now.id });
    } catch (e) {
      void tell(recordingError(e, 'We couldn’t stop the recording. Check your connection and choose Stop again.'));
    }
    setBusy(false);
  }
  return (
    <button type="button" className={className} disabled={busy} onClick={() => void start()} aria-label={busy ? 'Starting the recording…' : 'Record the lesson'} data-tip={busy ? 'Starting the recording…' : 'Record the lesson'}>
      <i className={'lrec-dot' + (busy ? ' busy' : '')} aria-hidden="true" />
    </button>
  );
}

// What everyone in the call sees while the main room is being recorded, late arrivals too.
export function RecordingNotice({ call }: { call: OpenCall }) {
  const now = useRecordingNow(call.classId);
  useAutoStop(call, now);
  if (!now) return null;
  return (
    <p className="lrec-notice" role="status">
      <i className="lrec-dot on" aria-hidden="true" />
      {inGroupRoom(call) ? 'The main room is being recorded. This room isn’t.' : 'This lesson is being recorded'}
    </p>
  );
}

// The teacher who started it: their screen stops it when the lesson ends, and when they leave.
// (If their computer goes to sleep, Daily and the scheduled job stop it.)
const MOVED_MS = 5000;
function useAutoStop(call: OpenCall, now: RecordingNow | null) {
  const { user } = useAuth();
  const mine = !!now && now.by === user?.uid;
  const { live } = useOnlineLesson(mine ? call.classId : undefined);
  const latest = useRef<{ classId: string; id: string } | null>(null);
  latest.current = mine && call.classId ? { classId: call.classId, id: now.id } : null;
  const ended = mine && !!live && (!live.teaching || live.itemId !== now.itemId);
  useEffect(() => {
    if (ended && latest.current) void askRecording({ action: 'stop', ...latest.current }).catch(() => {});
  }, [ended]);
  useEffect(
    () => () => {
      const r = latest.current;
      if (!r) return;
      // The window may only be changing shape, or the call moving to a group room or another tab.
      const left = () => (openCallNow() ?? callElsewhere())?.classId !== r.classId;
      const stop = () => void askRecording({ action: 'stop', ...r }).catch(() => {});
      window.setTimeout(() => (left() ? stop() : window.setTimeout(() => left() && stop(), MOVED_MS)));
    },
    [],
  );
}
