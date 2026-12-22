import { useEffect, useState } from 'react';
import { ask, onBackdrop, tell } from '../lib/ask';
import { tr } from '../lib/terms';
import { askRecording, RECORDING_DAYS, recordingError, shareRecording, useMayRecord, useRecordings, type Recording } from '../lib/recordings';
import { IconBtn, UiIcon } from './UiIcon';
import './lesson-recording.css';

// The recordings of a class's online lessons: for its teachers on the class and on each lesson
// (watch, share with the class, delete), and for learners, those shared with them (watch).

const day = (t: number) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
const when = (t: number) => `${new Date(t).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}, ${new Date(t).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit' })}`;
const length = (s: number) => (s < 60 ? 'under a minute' : `${Math.round(s / 60)} ${Math.round(s / 60) === 1 ? 'minute' : 'minutes'}`);

// The file opens from an address made for this person, that stops working after a few hours.
function Watch({ r, onClose }: { r: Recording; onClose: () => void }) {
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    let dead = false;
    askRecording<{ url: string }>({ action: 'link', classId: r.classId, id: r.id }).then((d) => !dead && setUrl(d.url), (e) => !dead && setError(recordingError(e, 'We couldn’t open the recording. Check your connection and try again.')));
    return () => void (dead = true);
  }, [r.classId, r.id]);
  return (
    <div className="scrim" {...onBackdrop(onClose)}>
      <div className="dialog lrec-watch" role="dialog" aria-modal="true" aria-label={r.title}>
        <div className="lrec-watch-h">
          <h2>{r.title}</h2>
          <IconBtn icon="close" label={tr('Close')} onClick={onClose} />
        </div>
        {error ? <p className="error" role="alert">{error}</p> : url ? <video src={url} controls autoPlay playsInline controlsList="nodownload" onError={() => setError('We couldn’t play the recording. Close it and open it again.')} /> : <p className="hint" role="status">{tr('One moment…')}</p>}
      </div>
    </div>
  );
}

function Row({ r, named, onWatch }: { r: Recording; named: boolean; onWatch: () => void }) {
  const [busy, setBusy] = useState(false);
  const share = async (on: boolean) => {
    if (on && !(await ask(`Share this recording with the class? Everyone in the class can watch it until ${day(r.expiresAt)}, or until you stop sharing it. They can see and hear everyone who was in the main room.`, { ok: 'Share' }))) return;
    await shareRecording(r.id, on).catch(() => tell('We couldn’t save that just now. Check your connection and try again.'));
  };
  const remove = async () => {
    if (!(await ask(`Delete this recording? It goes for you${r.shared ? ' and for the class' : ' and the class’s other teachers'}. The lesson and the learners’ answers stay. You can’t undo this.`, { ok: 'Delete recording', danger: true }))) return;
    setBusy(true);
    try {
      await askRecording({ action: 'delete', classId: r.classId, id: r.id });
    } catch (e) {
      setBusy(false);
      void tell(recordingError(e, 'We couldn’t delete the recording just now. It’s still here. Try again in a moment.'));
    }
  };
  const ready = r.status === 'ready';
  return (
    <li className="lrec-row">
      <span className="lrec-row-t">
        <b>{named ? r.title : when(r.startedAt)}</b>
        <span className="hint">
          {named ? `${when(r.startedAt)} · ` : ''}
          {r.status === 'recording' ? 'Recording now' : r.status === 'processing' ? 'Getting ready. This can take a few minutes.' : `${length(r.seconds)} · by ${r.byName}`}
        </span>
        {r.status !== 'recording' && <span className="hint">Will be deleted on {day(r.expiresAt)}</span>}
      </span>
      {ready && (
        <span className="lrec-row-acts">
          <label className="lrec-share">
            <input type="checkbox" className="switch" role="switch" checked={r.shared} onChange={(e) => void share(e.target.checked)} />
            Shared with the class
          </label>
          <button type="button" className="btn small-btn" onClick={onWatch} aria-label={`Watch ${r.title}, ${when(r.startedAt)}`}>
            Watch
          </button>
          <IconBtn icon="trash" label="Delete the recording" onClick={() => !busy && void remove()} />
        </span>
      )}
    </li>
  );
}

// The teacher's list, on the class (all its lessons) or on one lesson. Nothing shows until there is
// a recording, or this teacher may make one.
export function LessonRecordings({ classId, itemId }: { classId: string; itemId?: string }) {
  const may = useMayRecord();
  const all = useRecordings(classId);
  const [watch, setWatch] = useState<Recording | null>(null);
  const waiting = (all ?? []).some((r) => r.status === 'processing');
  useEffect(() => {
    if (!waiting) return;
    const check = () => void askRecording({ action: 'check', classId }).catch(() => {});
    check();
    const t = window.setInterval(check, 30000);
    return () => window.clearInterval(t);
  }, [waiting, classId]);
  const list = (all ?? []).filter((r) => !itemId || r.itemId === itemId);
  if (!all || (!list.length && !may)) return null;
  return (
    <>
      {list.length ? (
        <ul className="lrec-list">
          {list.map((r) => (
            <Row key={r.id} r={r} named={!itemId} onWatch={() => setWatch(r)} />
          ))}
        </ul>
      ) : (
        <p className="hint">No recordings yet. While you teach {itemId ? 'this lesson' : 'a lesson'} online, choose Record the lesson in the call. It appears here when you stop, and is kept for {RECORDING_DAYS} days.</p>
      )}
      {watch && <Watch r={watch} onClose={() => setWatch(null)} />}
    </>
  );
}
export const useHasRecordings = (classId: string) => {
  const may = useMayRecord();
  const all = useRecordings(classId);
  return may || !!all?.length;
};

export function ClassRecordings({ classId }: { classId: string }) {
  const has = useHasRecordings(classId);
  if (!has) return null;
  return (
    <section className="lrec-panel" aria-labelledby="lrec-h">
      <h2 id="lrec-h">Lesson recordings</h2>
      <LessonRecordings classId={classId} />
    </section>
  );
}

export function LessonRecordingsDialog({ classId, itemId, onClose }: { classId: string; itemId: string; onClose: () => void }) {
  return (
    <div className="scrim" {...onBackdrop(onClose)}>
      <div className="dialog" role="dialog" aria-modal="true" aria-label="Lesson recordings">
        <div className="lrec-watch-h">
          <h2>Lesson recordings</h2>
          <IconBtn icon="close" label="Close" onClick={onClose} />
        </div>
        <LessonRecordings classId={classId} itemId={itemId} />
      </div>
    </div>
  );
}

// For learners: only what their teacher has shared.
export function SharedRecordings({ classId }: { classId: string }) {
  const list = useRecordings(classId, true);
  const [watch, setWatch] = useState<Recording | null>(null);
  if (!list?.length) return null;
  return (
    <section className="recaps lh-card">
      <h2 style={{ fontSize: 16 }}>{tr('Lesson recordings')}</h2>
      <ul className="recap-list">
        {list.map((r) => (
          <li key={r.id}>
            <button type="button" className="lrec-open" onClick={() => setWatch(r)}>
              <UiIcon name="video" size={16} />
              <span className="lrec-row-t">
                <b>{r.title}</b>
                <span className="hint">
                  {day(r.startedAt)} · {tr('You can watch it until')} {day(r.expiresAt)}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {watch && <Watch r={watch} onClose={() => setWatch(null)} />}
    </section>
  );
}
