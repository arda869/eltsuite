import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { CantOpen } from '../components/CantOpen';
import { useAuth } from '../lib/auth';
import { EmailLink, mail } from '../public/EmailLink';
import { Answering } from './Answering';
import { keepUnsent, unsentFor } from './unsent';
import { dropUnsent, placeOf } from './unsentPlaces';
import { doorPicture, lookIn, sendTo, whyNot, type Door, type Look, type Shut } from './store';

// What a survey's link opens, for anyone, without an account (/survey/…), and the same survey for somebody who is signed in
// and was asked (/surveys/…/answer). The server says whether it is open and what they may see (functions/surveys/core.js).

const SHUT: Record<Shut, [string, string]> = {
  gone: ['You can’t open this survey', 'The link may be old, or the survey is for other people. Ask the person who sent it.'],
  yours: ['This is your survey', 'You can’t answer your own survey. Choose Preview on its page to see it as others do.'],
  done: ['You’ve answered this survey', 'Thank you. There’s nothing more to do.'],
  closed: ['This survey is closed', 'It isn’t taking answers now. Thank you for coming.'],
  paused: ['This survey is closed for now', 'You can answer it when your teacher opens it again.'],
  date: ['This survey is closed', 'The last day to answer has passed. Thank you for coming.'],
  proxy: ['This survey is anonymous', 'Only the learner can see whether they’ve answered it.'],
  full: ['This survey is closed', 'It has all the answers it needs. Thank you for coming.'],
};

export function LinkSurvey() {
  const { token = '' } = useParams();
  return <SurveyDoor door={useMemo(() => ({ token }), [token])} open />;
}
export function AskedSurvey() {
  const { id = '' } = useParams(), [qs] = useSearchParams(), classId = qs.get('c') ?? undefined;
  return <SurveyDoor door={useMemo(() => ({ id, ...(classId ? { classId } : {}) }), [id, classId])} />;
}

function SurveyDoor({ door, open = false }: { door: Door; /** Anyone may be here. */ open?: boolean }) {
  const [look, setLook] = useState<Look | null>(null), [lost, setLost] = useState(''), [again, setAgain] = useState(0), [once] = useState(() => crypto.randomUUID());
  const { ready, user } = useAuth(), nav = useNavigate();
  useEffect(() => {
    if (!open && !ready) return;
    let on = true;
    setLook(null); setLost('');
    lookIn(door).then((l) => { if (!on) return; setLook(l); document.title = `${l.about?.title || 'Survey'} · ELT Suite`; }, (e) => on && setLost(whyNot(e, 'Check your connection and try again.')));
    return () => void (on = false);
  }, [door, open, ready, user?.uid, again]);
  const load = useCallback((m: string) => doorPicture(door)(m), [door]), place = placeOf(door, user?.uid), had = useMemo(() => unsentFor(place, look), [look]); // eslint-disable-line react-hooks/exhaustive-deps

  if (lost) return <CantOpen title="We couldn’t open this survey" actions={<button type="button" className="btn primary" onClick={() => setAgain((n) => n + 1)}>Try again</button>}>{lost}</CantOpen>;
  if (!look) return <p className="sr-only" role="status">One moment…</p>;
  if (!look.open) {
    const [title, words] = SHUT[look.why];
    return <CantOpen account={!open && look.why === 'gone'} title={title} actions={open ? undefined : look.why === 'yours' && 'id' in door ? <button type="button" className="btn primary" onClick={() => nav(`/doc/${door.id}`)}>Open the survey</button> : <button type="button" className="btn primary" onClick={() => nav('/')}>Go to Home</button>}>{words}</CantOpen>;
  }
  const { about, survey } = look;
  return (
    <main className="svy-main"><Answering survey={survey} about={about} load={load} asksName={look.asksName} mine={look.mine} done={open ? undefined : { label: 'Done', go: () => nav('/') }}
      foot={open ? <><p>Never give passwords in a survey.</p><p>Made with <a href="/" target="_blank" rel="noopener">ELT Suite</a>. <a href="/privacy" target="_blank" rel="noopener">Privacy</a> · <EmailLink href={mail('A survey to check', [`The survey: ${location.href}`, '', 'What is wrong with it?', ''])} title="Report this survey" hint="Tell us what is wrong with this survey. We’ll look at it and stop it if we need to.">Report this survey</EmailLink></p></> : undefined}
      unsent={{ had, keep: (u) => keepUnsent(place, look, u), drop: () => dropUnsent(place), short: open }} changeable={!open && !about.anonymous}
      onSend={sendTo(door, look, once)} /></main>
  );
}
