import { useEffect, useRef, useState } from 'react';
import { ask, tell } from '../lib/ask';
import { removeOther, useEngine } from '../lib/callEngine';
import { answerVisitor, useVisitors, VISIT, type Visitor } from '../lib/visitors';
import { Avatar } from './avatars';
import { showToast } from './Window';
import './door-list.css';

// People who came to a class's video with its link, for the class's teachers: who is waiting, and who was let in.
// The same list in a live lesson (rooms/LessonCall) and in the call's own window (CallScreen).

export function DoorList({ classId, dark }: { classId: string; dark?: boolean }) {
  const list = useVisitors(classId), [busy, setBusy] = useState('');
  const answer = async (v: Visitor, to: 'in' | 'no' | 'out') => {
    if (to === 'out' && !(await ask(`Remove ${v.name} from the video? To come back, they need to ask you again.`, { ok: 'Remove' }))) return;
    setBusy(v.id);
    try {
      await answerVisitor({ id: v.id, to });
    } catch (e) {
      console.error(e);
      const { code = '', message = '' } = e as { code?: string; message?: string };
      void tell(/precondition|exhausted|not-found|denied/.test(code) && message ? message : `We couldn’t do that just now. ${v.name} is still ${v.state === 'in' ? 'in the video' : 'waiting'}. Check your connection and try again.`);
    } finally {
      setBusy('');
    }
  };
  const waiting = list.filter((v) => v.state === 'waiting'), inside = list.filter((v) => v.state === 'in');
  if (!list.length) return null;
  const part = (title: string, of: Visitor[]) => of.length > 0 && (
    <section aria-label={title}>
      <span className="door-k">{title} · {of.length}</span>
      {of.map((v) => (
        <div className="door-row" key={v.id}>
          <Avatar name={v.name} size={28} />
          <span className="door-t"><b>{v.name}</b><small>Came with the link</small></span>
          {v.state === 'waiting' ? <>
            <button type="button" className="btn small-btn" disabled={busy === v.id} onClick={() => void answer(v, 'no')} aria-label={`Not now, ${v.name}`}>Not now</button>
            <button type="button" className="btn small-btn primary" disabled={busy === v.id} onClick={() => void answer(v, 'in')} aria-label={`Let in ${v.name}`}>Let in</button>
          </> : <button type="button" className="btn small-btn" disabled={busy === v.id} onClick={() => void answer(v, 'out')} aria-label={`Remove ${v.name}`}>Remove</button>}
        </div>
      ))}
    </section>
  );
  return <div className={'door' + (dark ? ' dark' : '')}>{part('Waiting to join', waiting)}{part('Visitors', inside)}</div>;
}

/** While a teacher is in a class's video: says that somebody is waiting, and takes out a visitor who wasn't let in. */
export function Doorkeeper({ classId }: { classId: string }) {
  const list = useVisitors(classId), s = useEngine(), told = useRef(new Set<string>());
  const waiting = list.filter((v) => v.state === 'waiting');
  useEffect(() => {
    const fresh = waiting.filter((v) => !told.current.has(v.id));
    fresh.forEach((v) => told.current.add(v.id));
    if (fresh.length) showToast(fresh.length === 1 ? `${fresh[0].name} is waiting to join` : `${fresh.length} people are waiting to join`);
  }, [waiting.map((v) => v.id).join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const uninvited = s.tiles.filter((t) => !t.local && !t.owner && (t.role ?? 'guest') === 'guest' && !list.some((v) => v.state === 'in' && VISIT + v.id === t.key)).map((t) => t.id).join();
  useEffect(() => {
    // A moment first: the list and the video don't change in the same instant.
    if (!uninvited || !s.tiles.find((t) => t.local)?.owner) return;
    const t = window.setTimeout(() => uninvited.split(',').forEach((id) => void removeOther(id)), 5000);
    return () => window.clearTimeout(t);
  }, [uninvited]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
