import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { STOP_URL } from '../../functions/emails/news-default.js';
import { Wordmark } from '../components/Wordmark';
import '../components/cant-open.css';

/** The link at the end of each email with news and tips. Nobody has to sign in, and nothing changes until the button is pressed: some mail programs open every link to check it. */
export default function NewsStop() {
  const [q] = useSearchParams(), [at, setAt] = useState<'ask' | 'busy' | 'done' | 'wrong' | 'failed'>(q.get('u') && q.get('k') ? 'ask' : 'wrong');
  const stop = async () => { setAt('busy'); try { const r = await fetch(`${STOP_URL}?${new URLSearchParams({ u: q.get('u') ?? '', k: q.get('k') ?? '', e: q.get('e') ?? '' })}`, { method: 'POST' }); setAt(r.ok ? 'done' : r.status === 404 ? 'wrong' : 'failed'); } catch { setAt('failed'); } };
  const [title, words] = at === 'done' ? ['You won’t get these emails any more', 'We’ve switched off ELT Suite news and tips for you. You can switch them on again in Settings.']
    : at === 'wrong' ? ['This link isn’t complete', 'Open the link in the email again, or switch off ELT Suite news and tips in Settings.']
    : ['Stop ELT Suite news and tips?', 'You’ll still get the emails you need, such as sign-in links and invitations.'];
  return (
    <div className="shell cant-open-page"><main><div className="cant-open" aria-live="polite">
      <Wordmark />
      <h1>{title}</h1>
      <p>{words}</p>
      {at === 'failed' && <p role="alert">We couldn’t stop them just now. Check your connection and try again.</p>}
      <div className="cant-open-acts">{at === 'done' || at === 'wrong' ? <Link className="btn" to="/settings#set-emails-from-elt-suite">Open Settings</Link> : <button type="button" className="btn primary" disabled={at === 'busy'} onClick={() => void stop()}>{at === 'busy' ? 'One moment…' : 'Stop these emails'}</button>}</div>
    </div></main></div>
  );
}
