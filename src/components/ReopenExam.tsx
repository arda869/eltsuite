import { useState } from 'react';
import { loadMyRun, minutesLeftOf, reopenExam, type ExamRun, type ExamScope } from '../lib/exam';
import { minutesFrom } from '../lib/examResults';
import { tell } from '../lib/ask';
import { Window } from './Window';

// Opens one learner's handed-in exam again: where the teacher reads their answers, and in Reports.
export function ReopenExam({ classId, scope, itemId, uid, name, small, onOpened }: { classId: string; scope: ExamScope; itemId: string; uid: string; name: string; small?: boolean; onOpened?: () => void }) {
  const [run, setRun] = useState<ExamRun | null>(null);
  const [minutes, setMinutes] = useState(''), [why, setWhy] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const left = run && scope.minutes ? minutesLeftOf(run, scope.minutes) : 0;
  const start = async () => {
    const now = await loadMyRun(classId, scope.id, uid).catch(() => undefined);
    if (!now) return void tell('We couldn’t open this exam just now. Check your connection and try again.');
    if (!now.submittedMs) return void tell(`${name}’s exam is already open again.`);
    setError(''); setWhy(''); setMinutes(String((scope.minutes && minutesLeftOf(now, scope.minutes)) || 10)); setRun(now);
  };
  const open = async () => {
    const time = scope.minutes ? minutesFrom(minutes) : null;
    if (scope.minutes && !time) return setError('Choose how many minutes they get, from 1 to 600.');
    setBusy(true); setError('');
    try {
      await reopenExam(classId, scope.id, itemId, { learnerUid: uid, submittedMs: run!.submittedMs!, minutes: time ?? null, why: why.trim() });
      setRun(null);
      onOpened?.();
    } catch (e) {
      console.error(e);
      setError((e as { code?: string }).code === 'functions/failed-precondition' ? `${name} has handed it in again since you looked. Close this and open the exam once more.` : 'We couldn’t open the exam just now. Check your connection and try again. Nothing has changed.');
    } finally { setBusy(false); }
  };
  return <>
    <button type="button" className={'btn' + (small ? ' small-btn' : '')} aria-label={`Open ${name}’s exam again`} onClick={() => void start()}>Open again</button>
    {run && <Window title={`Open ${name}’s exam again?`} size="sm" className="exam-reopen" onClose={() => setRun(null)} closeDisabled={busy} onSubmit={() => void open()} actions={<>
      <button type="button" className="btn" disabled={busy} onClick={() => setRun(null)}>Cancel</button>
      <button type="submit" className="btn primary" disabled={busy}>{busy ? 'Opening…' : 'Open the exam again'}</button>
    </>}>
      <ul>
        <li>{name}’s answers come back, and {name} can change them.</li>
        <li>Marks and comments you’ve given stay. Only the class’s teachers can see them. The rest is marked again when {name} hands in.</li>
        {scope.released && <li>{name}’s result is hidden again until you release it. {name} may have seen the right answers already.</li>}
      </ul>
      {scope.minutes && <label className="field"><span>Minutes to finish</span>
        <input inputMode="numeric" value={minutes} onChange={(e) => { setMinutes(e.target.value); setError(''); }} />
        <small className="hint">{left ? `${name} had ${left} ${left === 1 ? 'minute' : 'minutes'} left.` : `${name} had no time left.`} The time starts when you open the exam.</small></label>}
      <label className="field"><span>Why, if you like. {name} sees this</span>
        <input value={why} maxLength={300} onChange={(e) => setWhy(e.target.value)} /></label>
      <p className="hint">You can’t undo this.</p>
      {error && <p className="error" role="alert">{error}</p>}
    </Window>}
  </>;
}
