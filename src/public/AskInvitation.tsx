import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Window } from '../components/Window';
import { MAIL } from './EmailLink';
import './ask-invitation.css';

const EMAIL_OK = /^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/;

/**
 * “Ask for an invitation”: a short form in a window. It arrives in Super Admin → Invitation codes, where one
 * press sends the person an invitation.
 */
export function AskForInvitation({ className, children = 'Ask for an invitation' }: { className?: string; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" className={className ?? 'ask-link'} aria-haspopup="dialog" onClick={() => setOpen(true)}>{children}</button>
    {open && <Ask onClose={() => setOpen(false)} />}
  </>;
}

function Ask({ onClose }: { onClose: () => void }) {
  const [f, setF] = useState({ name: '', email: '', place: '', website: '' });
  const [tried, setTried] = useState(false);
  const [state, setState] = useState<'form' | 'sending' | 'sent' | 'problem'>('form');
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((v) => ({ ...v, [k]: e.target.value }));
  const nameOk = !!f.name.trim(), emailOk = EMAIL_OK.test(f.email.trim());
  const send = async () => {
    setTried(true);
    if (!nameOk || !emailOk || state === 'sending') return;
    setState('sending');
    try {
      // People never see the last field: only programs that fill in every box do.
      if (!f.website) await (await import('../lib/invitationRequests')).askForInvitation({ name: f.name.trim(), email: f.email.trim(), place: f.place.trim(), teaches: '', note: '' });
      setState('sent');
    } catch (problem) { console.error(problem); setState('problem'); }
  };
  if (state === 'sent') return (
    <Window size="sm" steady title="Thank you" onClose={onClose} actions={<button type="button" className="btn primary" data-autofocus="" onClick={onClose}>Close</button>}>
      <div className="ask-inv" role="status">
        <p>We have your request, {f.name.trim().split(/\s+/)[0]}.</p>
        <p>We’ll email <strong>{f.email.trim()}</strong> with your invitation when there’s a place. While you wait, have a look at the <Link to="/resources">Resource Hub</Link>.</p>
      </div>
    </Window>
  );
  return (
    <Window size="sm" steady title="Ask for an invitation" sub="Tell us who you are. We’ll email you when there’s a place." onClose={onClose} onSubmit={() => void send()} actions={<>
      <button type="button" className="btn" onClick={onClose}>Cancel</button>
      <button className="btn primary" disabled={state === 'sending'}>{state === 'sending' ? 'Sending…' : 'Send'}</button>
    </>}>
      <div className="ask-inv">
        <label className="field"><span>Your name</span>
          <input data-autofocus="" autoComplete="name" autoCapitalize="words" enterKeyHint="next" maxLength={80} value={f.name} onChange={set('name')} aria-invalid={tried && !nameOk} aria-describedby={tried && !nameOk ? 'ask-name' : undefined} />
          {tried && !nameOk && <span className="error" id="ask-name">Add your name.</span>}
        </label>
        <label className="field"><span>Email</span>
          <input type="email" autoComplete="email" enterKeyHint="next" maxLength={120} value={f.email} onChange={set('email')} aria-invalid={tried && !emailOk} aria-describedby={tried && !emailOk ? 'ask-email' : undefined} />
          {tried && !emailOk && <span className="error" id="ask-email">Check your email address.</span>}
        </label>
        <label className="field"><span>Where you teach <i>(optional)</i></span>
          <input autoComplete="organization" autoCapitalize="words" enterKeyHint="next" maxLength={120} placeholder="A school, or on your own" value={f.place} onChange={set('place')} />
        </label>
        <input className="ask-trap" tabIndex={-1} aria-hidden="true" autoComplete="off" value={f.website} onChange={set('website')} />
        {state === 'problem' && <p className="error" role="alert">We couldn’t send your request. Check your connection and try again, or write to {MAIL}.</p>}
        <p className="hint">We only use your details to reply to you. Read our <a href="/privacy" target="_blank" rel="noreferrer">privacy page</a> (opens in a new tab).</p>
      </div>
    </Window>
  );
}
