import { useState } from 'react';
import { useAuth } from '../lib/auth';
import { whichApp } from '../lib/native';
import { LEARN, MAIN } from '../lib/site';
import { JoinFrame } from '../pages/JoinParts';

/** A learner in the teachers' app, or a teacher in the learners' app: which app they need, and the way to it. The address is
 * the website's: the phone opens the right app if it is there, and the website if it isn't. */
export function WrongApp() {
  const { user, signOutNow } = useAuth(), learner = whichApp() === 'learner';
  const [error, setError] = useState('');
  return (
    <JoinFrame teacher={false}>
      <div className="jn-step">
        <h1>{learner ? 'This app is for learners' : 'This app is for teachers'}</h1>
        <p>{learner ? (user ? 'You have a teacher account. Use the ELT Suite app to teach.' : 'Teachers use the ELT Suite app.') : 'Learners use the ELT Suite Learner app. Your class code and PIN work there.'}</p>
        {error && <p className="jn-error" role="alert">{error}</p>}
        <a className="btn primary jn-go" href={learner ? MAIN + '/signin' : LEARN + '/join'} target="_blank" rel="noreferrer">{learner ? 'Open ELT Suite' : 'Open ELT Suite Learner'}</a>
        {user ? <button type="button" className="jn-link jn-stay" onClick={() => { setError(''); signOutNow().then(() => window.location.replace('/')).catch((e) => { console.error(e); setError('We couldn’t sign you out. Check your connection and try again.'); }); }}>Sign out</button>
          : <a className="jn-link jn-stay" href="/" onClick={(e) => { e.preventDefault(); window.location.replace('/'); }}>{learner ? 'I’m a learner' : 'I’m a teacher'}</a>}
      </div>
    </JoinFrame>
  );
}
