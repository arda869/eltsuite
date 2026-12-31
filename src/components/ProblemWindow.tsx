import { useEffect, useRef, useState } from 'react';
import { PLACES } from '../../functions/errors/clean.js';
import { useAuth } from '../lib/auth';
import { closeUnlessTyped } from '../lib/ask';
import { onProblem, openProblem, problemFacts, sendProblem, shortRef, type ProblemFacts } from '../lib/problem';
import { isProxyTab } from '../lib/proxy';
import { Window } from './Window';
import './report.css';

/** On a page that couldn't open. Learners tell their teacher, so they don't see it. */
export function ProblemButton() {
  const { profile } = useAuth();
  return profile?.role === 'teacher' && !isProxyTab() ? <button type="button" className="btn" onClick={openProblem}>Report a problem</button> : null;
}
export function ProblemHost() {
  const [facts, setFacts] = useState<ProblemFacts | null>(null);
  useEffect(() => { onProblem(() => void problemFacts().then(setFacts)); return () => onProblem(null); }, []);
  return facts && <ProblemWindow facts={facts} onClose={() => setFacts(null)} />;
}

function ProblemWindow({ facts, onClose }: { facts: ProblemFacts; onClose: () => void }) {
  const { user, profile } = useAuth(), [text, setText] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState(''), [sent, setSent] = useState(false), done = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (sent) done.current?.focus(); }, [sent]);
  const send = async () => {
    if (busy || text.trim().length < 3) return;
    setBusy(true); setError('');
    try { await sendProblem(text.trim(), facts); setSent(true); }
    catch (e) {
      const { code = '', message = '' } = e as { code?: string; message?: string };
      setError(/unauthenticated|resource-exhausted|invalid-argument|permission-denied/.test(code) && message ? message : 'We couldn’t send your report. Check your connection and try again. What you wrote is still here.');
      setBusy(false);
    }
  };
  if (sent) return (
    <Window size="sm" className="rpw" title="Your report is sent" onClose={onClose} initial=".rpw-ok" actions={<button type="button" className="btn primary rpw-ok" onClick={onClose}>Close</button>}>
      <p ref={done} tabIndex={-1} role="status">Thank you. The ELT Suite team has your report. If we write back, the answer comes to {user?.email}.</p>
    </Window>
  );
  const what: [string, string][] = [
    ['Page', PLACES[facts.place] ?? PLACES.other],
    ['Time', new Date(facts.at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })],
    ['Browser', facts.browser], ['Screen', facts.screen],
    ['Version', facts.build ? new Date(facts.build).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : 'Not known'],
    ...(facts.error ? [['Error', shortRef(facts.error)] as [string, string]] : []),
    ['From', [profile?.displayName, user?.email].filter(Boolean).join(', ')],
  ];
  return (
    <Window size="sm" className="rpw" title="Report a problem" onClose={() => void closeUnlessTyped(!!text.trim(), onClose)} outsideCloses={!text.trim()} initial="textarea" onSubmit={() => void send()}
      actions={<><button type="button" className="btn" onClick={() => void closeUnlessTyped(!!text.trim(), onClose)}>Cancel</button><button type="submit" className="btn primary" disabled={busy || text.trim().length < 3}>{busy ? 'Sending…' : 'Send report'}</button></>}>
      <label className="field rpw-note rpw-what"><span>What happened?</span><textarea rows={4} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} aria-describedby="rpw-not" /></label>
      <p className="hint" id="rpw-not">Don’t write learners’ names, their work or their messages.</p>
      <section className="rpw-with" aria-labelledby="rpw-with"><h3 id="rpw-with">What we send with your report</h3><dl>{what.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></section>
      {error && <p className="error" role="alert">{error}</p>}
    </Window>
  );
}
