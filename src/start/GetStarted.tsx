import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { ask } from '../lib/ask';
import { UiIcon } from '../components/UiIcon';
import { GUIDE_EVENT, guideFor, isFinished, markStep, setGuide, setStartHidden, STEPS, useStart, type Step, type StepId } from './steps';
import './start.css';

// The Get started list on Home. `auto` are the steps Home can already see are done (a class, a
// lesson…); the rest tick themselves as they happen. `classAt` is the address of the class the steps are for.
// Finished or closed, it is gone for good. With learners in the demo class, adding one says that they don't count.
export function GetStarted({ auto, classAt, demoLearners }: { auto: Partial<Record<StepId, boolean>>; classAt?: string; demoLearners?: boolean }) {
  const { user } = useAuth();
  const s = useStart(user?.uid);
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [steps, setSteps] = useState(false);
  const show = !!s && !s.hidden && !isFinished(s.done);
  // What Home sees is kept, so a class deleted later doesn't bring the list back.
  const seen = show ? STEPS.filter((x) => auto[x.id] && !s.done[x.id]).map((x) => x.id).join() : '';
  useEffect(() => { if (seen) seen.split(',').forEach((id) => markStep(id as StepId)); }, [seen]);
  const done = (id: StepId) => !!s?.done[id] || !!auto[id];
  const next = STEPS.find((x) => !done(x.id));
  if (!show || !next) return null;
  const n = STEPS.filter((x) => done(x.id)).length, note = demoLearners && next.id === 'learners' ? ' The demo class doesn’t count.' : '';
  const go = (x: Step) => { setGuide(x.id); navigate(classAt && x.at !== undefined ? classAt + x.at : '/classes'); };
  const hide = async () => {
    if (!(await ask('Hide the Get started list? You can show it again in Settings, under Home.', { ok: 'Hide the list' }))) return;
    setBusy(true);
    try { await setStartHidden(true); } finally { setBusy(false); }
  };
  // One line at the top of Home, until it is finished or closed. All the steps come when the teacher asks for them.
  if (!steps) return (
    <section className="gs-line" aria-label="Get started">
      <span><b>New here?</b> {n} of {STEPS.length} steps done. Next: {next.title[0].toLowerCase() + next.title.slice(1)}.{note}</span>
      <button type="button" className="btn" onClick={() => go(next)}>Show me</button>
      <button type="button" className="btn quiet" aria-expanded={false} onClick={() => setSteps(true)}>All steps</button>
      <button type="button" className="btn gs-line-x" disabled={busy} aria-label="Hide Get started" data-tip="Hide Get started" onClick={() => void hide()}><UiIcon name="close" size={16} /></button>
    </section>
  );
  const r = 15, c = 2 * Math.PI * r;
  return (
    <section className="gs" aria-labelledby="gs-h">
      <header className="gs-head">
        <span className="gs-ring" aria-hidden="true">
          <svg width="40" height="40" viewBox="0 0 40 40"><circle cx="20" cy="20" r={r} className="gs-ring-bg" /><circle cx="20" cy="20" r={r} className="gs-ring-fg" strokeDasharray={c} strokeDashoffset={c * (1 - n / STEPS.length)} /></svg>
          <b>{n}</b>
        </span>
        <span className="gs-titles">
          <h2 id="gs-h">Get started</h2>
          <span>{`${n} of ${STEPS.length} done · Next: ${next.title[0].toLowerCase() + next.title.slice(1)}`}</span>
        </span>
        <button type="button" className="gs-hide" onClick={() => setSteps(false)}>Show less</button>
        <button type="button" className="gs-hide" disabled={busy} onClick={() => void hide()}>Hide</button>
      </header>
      <ol className="gs-list">
        {STEPS.map((x, i) => {
          const ok = done(x.id);
          return (
            <li key={x.id}>
              <button type="button" className={'gs-step' + (ok ? ' done' : '') + (next.id === x.id ? ' next' : '')} onClick={() => go(x)}>
                <span className="gs-tick" aria-hidden="true">{ok ? <UiIcon name="check" size={14} /> : i + 1}</span>
                <span className="gs-text"><b>{x.title}</b><span>{x.about}{next.id === x.id && note}</span></span>
                <span className="gs-go" aria-hidden="true">›</span>
                <span className="sr-only">{ok ? ' (done)' : ''}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

// The guide for the step you are trying: a line in the page, under the bar at the top, so it never covers the work. It is
// not there inside a file or a lesson. When the step is done it says so, and then it is the next step's.
export function StartGuide() {
  const { user, profile } = useAuth();
  const s = useStart(profile?.role === 'teacher' ? user?.uid : null);
  const location = useLocation();
  const navigate = useNavigate();
  const [id, setId] = useState(guideFor);
  const [small, setSmall] = useState(false);
  useEffect(() => {
    const f = () => setId(guideFor());
    window.addEventListener(GUIDE_EVENT, f);
    return () => window.removeEventListener(GUIDE_EVENT, f);
  }, []);
  const step = STEPS.find((x) => x.id === id);
  const done = !!(step && s?.done[step.id]), next = s && STEPS.find((x) => !s.done[x.id]), nextId = next?.id ?? '', here = !!s && !!step && location.pathname !== '/';
  useEffect(() => { if (done && here) { const t = window.setTimeout(() => setGuide(nextId), 5000); return () => window.clearTimeout(t); } }, [done, here, nextId]);
  if (!step || !here) return null;
  const i = STEPS.indexOf(step);
  return (
    <aside className={'gs-guide' + (small ? ' small' : '') + (done ? ' ok' : '')} aria-label={`Guide: ${step.title}`} role={done ? 'status' : undefined}>
      <span className="gs-k">{done ? <><UiIcon name="check" size={14} /> Done</> : `Step ${i + 1} of ${STEPS.length}`}</span>
      <div className="gs-gt">
        <b>{done && next ? `Next: ${next.title[0].toLowerCase() + next.title.slice(1)}` : done ? 'You’ve finished all the steps.' : step.title}</b>
        {!small && !done && step.tips.map((t) => <span key={t}>{t} </span>)}
      </div>
      <span className="gs-acts">
        {!small && !done && <button type="button" className="gs-link" onClick={() => { setGuide(''); navigate('/'); }}>Back to the list</button>}
        {!done && <button type="button" className="gs-x" aria-label={small ? 'Show the guide' : 'Make the guide smaller'} data-tip={small ? 'Show' : 'Smaller'} onClick={() => setSmall((v) => !v)}>{small ? '+' : '–'}</button>}
        <button type="button" className="gs-x" aria-label="Close the guide" data-tip="Close" onClick={() => setGuide('')}>×</button>
      </span>
    </aside>
  );
}
