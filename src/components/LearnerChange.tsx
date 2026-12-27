import { useMemo, useState, type FormEvent } from 'react';
import { looseName } from '../../functions/learning/learner-name.js';
import type { ClassDoc } from '../lib/classes';
import { canEdit, useTeacherClasses } from '../lib/coteach';
import { changeProblem, moveLearner, renameLearner, type Learner } from '../lib/learners';
import { LEARNER_NAME_MAX } from '../lib/joining';
import { tr } from '../lib/terms';
import { Select } from './Select';
import { Window } from './Window';

// Two small windows from a learner's menu: a new name, and a place in another of the teacher's classes.
// The work is done in one write by functions/learners/change.js.

export function RenameLearner({ c, learner, learners, onClose }: { c: ClassDoc; learner: Learner; learners: Learner[]; onClose: () => void }) {
  const [name, setName] = useState(learner.displayName);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const next = name.trim().replace(/\s+/g, ' ');
  async function save(e: FormEvent) {
    e.preventDefault();
    if (busy || !next) return;
    if (next === learner.displayName) return onClose();
    if (learners.some((l) => l.id !== learner.id && looseName(l.displayName) === looseName(next))) return setError(tr(`There is already a learner called ${next} in this class. Use a surname initial to tell them apart.`));
    setBusy(true);
    setError('');
    try {
      await renameLearner(c.id, learner.id, next);
      onClose();
    } catch (err) {
      console.error(err);
      setError(tr(changeProblem(err) || 'We couldn’t change the name just now. Check your connection and try again.'));
      setBusy(false);
    }
  }
  return (
    <Window size="sm" title={`Change ${learner.displayName}’s name`} onClose={() => { if (!busy) onClose(); }} note={error ? <span className="error" role="alert">{error}</span> : undefined} actions={<>
      <button type="button" className="btn" disabled={busy} onClick={onClose}>Cancel</button>
      <button type="submit" form="lr-name" className="btn primary" disabled={busy || !next}>{busy ? 'Saving…' : 'Save'}</button>
    </>}>
      <form id="lr-name" className="lr-form" onSubmit={save}>
        <label className="field">
          Name
          <input value={name} maxLength={LEARNER_NAME_MAX} autoComplete="off" data-autofocus onFocus={(e) => e.target.select()} onChange={(e) => (setError(''), setName(e.target.value))} />
        </label>
        <span className="hint">They sign in with the new name from now on. Their PIN and their work stay the same.</span>
      </form>
    </Window>
  );
}

export function MoveLearner({ c, learner, uid, onClose, onMoved }: { c: ClassDoc; learner: Learner; uid: string; onClose: () => void; onMoved: (to: ClassDoc, name: string, pin: string) => void }) {
  const { classes, error: unread } = useTeacherClasses(uid);
  const others = useMemo(() => classes?.filter((x) => x.id !== c.id && x.status === 'active' && canEdit(x, uid)).sort((a, b) => a.name.localeCompare(b.name)), [classes, c.id, uid]);
  const [chosen, setChosen] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const first = learner.displayName.split(' ')[0];
  const to = others?.find((x) => x.id === chosen) ?? (others?.length === 1 ? others[0] : undefined);
  async function move() {
    if (busy || !to) return;
    setBusy(true);
    setError('');
    try {
      const done = await moveLearner(c.id, learner.id, to.id);
      onMoved(to, done.name, done.pin);
    } catch (err) {
      console.error(err);
      setError(tr(changeProblem(err) || `We couldn’t move ${first} just now. Check your connection and try again.`));
      setBusy(false);
    }
  }
  return (
    <Window size="sm" title={`Move ${learner.displayName} to another class`} onClose={() => { if (!busy) onClose(); }} note={error ? <span className="error" role="alert">{error}</span> : undefined} actions={<>
      <button type="button" className="btn" disabled={busy} onClick={onClose}>{others?.length === 0 ? 'Close' : 'Cancel'}</button>
      {others?.length !== 0 && <button type="button" className="btn primary" disabled={busy || !to} onClick={() => void move()}>{busy ? 'Moving…' : `Move ${first}`}</button>}
    </>}>
      {others?.length === 0 ? <p className="lr-how">You have no other class to move them to. Make one in Classes, then come back here.</p>
        : !others && unread ? <p className="lr-how">{unread}</p> : (
        <div className="lr-form">
          <div className="field">
            <span>Class</span>
            <Select value={to?.id ?? ''} options={(others ?? []).map((x) => ({ v: x.id, label: x.name }))} onChange={(v) => (setError(''), setChosen(v))} label="Class" placeholder={others ? 'Choose a class' : 'One moment…'} disabled={busy} />
          </div>
          <span className="hint">Their work so far stays in {c.name}, where you can still see it.</span>
          <span className="hint">They can’t sign in to {c.name} any more. They get a new class code and a new PIN, which you see next.</span>
        </div>
      )}
    </Window>
  );
}
