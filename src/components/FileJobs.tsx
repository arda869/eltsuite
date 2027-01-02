import { useEffect, useRef, useState } from 'react';
import { clearJobs, jobsTitle, running, useJobs, type Job } from '../lib/fileJobs';
import { Chevron } from './Chevron';
import { usePhone } from '../lib/useMedia';
import { useCloseGuard } from './SaveState';
import { UiIcon } from './UiIcon';
import './file-jobs.css';

// Uploads, downloads and copies being made, at the bottom right of every page: each file with how far it is, Cancel while it can be
// stopped, and why it failed with Try again. It goes by itself a few seconds after everything worked.
const SAYS: Record<Job['state'], (j: Job) => string> = {
  waiting: () => 'Waiting',
  going: (j) => j.says ?? (j.part ? `${Math.round(j.part * 100)}%` : j.way === 'up' ? 'Uploading…' : j.way === 'copy' ? 'Making a copy…' : 'Getting it ready…'),
  done: (j) => (j.way === 'copy' && j.says) || ({ up: 'Added', down: 'Downloaded', copy: 'Copy made' })[j.way],
  failed: (j) => j.why ?? '',
  stopped: () => 'Cancelled',
};
function Mark({ j }: { j: Job }) {
  if (j.state === 'done') return <span className="fj-mark ok"><UiIcon name="check" size={14} /></span>;
  if (j.state === 'failed') return <span className="fj-mark bad" aria-hidden="true">!</span>;
  if (j.state !== 'going') return <span className="fj-mark" />;
  const len = 2 * Math.PI * 8;
  return (
    <svg className={'fj-ring' + (j.part ? '' : ' loose')} width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
      <circle cx="10" cy="10" r="8" /><circle className="on" cx="10" cy="10" r="8" strokeDasharray={len} strokeDashoffset={len * (1 - (j.part || 0.25))} />
    </svg>
  );
}
export function FileJobs() {
  const jobs = useJobs(), [small, setSmall] = useState(false), [near, setNear] = useState(false);
  const busy = jobs.some(running), bad = jobs.some((j) => j.state === 'failed');
  // On a phone it lies over the list, so once everything worked it is one short line, and soon gone.
  const line = usePhone() && !busy && !bad, last = jobs.length === 1 ? jobs[0] : undefined;
  // A file still on its way up would be lost with the window: the browser asks first.
  useCloseGuard(jobs.some((j) => j.way === 'up' && (running(j) || !!j.unkept)));
  useEffect(() => { if (bad) setSmall(false); }, [bad]);
  // “Try again” goes when it is pressed, and a button that goes says nothing about losing the focus or the pointer.
  const box = useRef<HTMLElement>(null);
  useEffect(() => setNear((was) => was && !!box.current && (box.current.matches(':hover') || box.current.contains(document.activeElement))), [jobs]);
  // Nor does a pointer that leaves from where such a button was: it is somewhere else on the page now, so it has left.
  useEffect(() => {
    if (!near) return;
    const away = (e: PointerEvent) => { const at = box.current; if (at && !at.contains(e.target as Node) && !at.contains(document.activeElement)) setNear(false); };
    document.addEventListener('pointerover', away);
    return () => document.removeEventListener('pointerover', away);
  }, [near]);
  useEffect(() => {
    if (!jobs.length || busy || bad || near) return;
    const t = window.setTimeout(clearJobs, jobs.some((j) => j.way === 'copy' && j.open) ? (line ? 8000 : 12000) : line ? 3500 : 6000); // longer to read, and there is something to press
    return () => window.clearTimeout(t);
  }, [jobs, busy, bad, near, line]);
  if (!jobs.length) return null;
  const title = jobsTitle(jobs);
  return (
    <section ref={box} className="fj" aria-label="Uploads and downloads" onPointerEnter={() => setNear(true)} onPointerLeave={() => setNear(false)} onFocus={() => setNear(true)} onBlur={() => setNear(false)}>
      <header>
        <b role="status">{title}</b>
        {line && last?.open && <button type="button" className="fj-act" onClick={last.open} aria-label={`Open ${last.name}`}>Open</button>}
        {!line && <button type="button" className="fj-btn" aria-label={small ? 'Show the files' : 'Hide the files'} aria-expanded={!small} onClick={() => setSmall(!small)}><Chevron size={16} open={small} /></button>}
        {!busy && <button type="button" className="fj-btn" aria-label="Close" onClick={() => (clearJobs(), setNear(false))}><UiIcon name="close" size={14} /></button>}
      </header>
      {!small && !line && (
        <ul>
          {jobs.map((j) => (
            <li key={j.id} data-state={j.state}>
              <Mark j={j} />
              <span className="fj-w"><b title={j.name}>{j.name}</b><small role={j.state === 'failed' ? 'alert' : undefined}>{SAYS[j.state](j)}</small></span>
              {j.state === 'failed' && j.again && <button type="button" className="fj-act" onClick={j.again} aria-label={`Try ${j.name} again`}>Try again</button>}
              {running(j) && j.stop && <button type="button" className="fj-act" onClick={j.stop} aria-label={`Cancel ${j.name}`}>Cancel</button>}
              {j.state === 'done' && j.open && <button type="button" className="fj-act" onClick={j.open} aria-label={`Open ${j.name}`}>Open</button>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
