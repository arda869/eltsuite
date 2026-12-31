import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { CantOpen } from '../components/CantOpen';
import { Loader } from '../components/Loader';
import { useAuth } from '../lib/auth';
import { EmailLink, mail } from '../public/EmailLink';
import { dirOf, firstOf } from '../../functions/surveys/languages.js';
import { Answering } from './Answering';
import { usePage, useSay } from './pageWords';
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

/** The same in the language of the person who comes, when the survey is in it. */
const SHUT_LINES: Partial<Record<Shut, string>> = { closed: 'closed', date: 'closed', full: 'closed', done: 'answered', paused: 'paused' };
function ShutPage({ look, open, actions }: { look: Look & { open: false }; open: boolean; actions?: React.ReactNode }) {
  const line = SHUT_LINES[look.why], code = (line && look.about?.langs && (firstOf(look.about.langs, navigator.languages) || look.about.langs[0])) || 'en', say = useSay(code), [title, words] = SHUT[look.why];
  if (!say) return <p className="sr-only" role="status">One moment…</p>;
  if (!line || code === 'en') return <CantOpen account={!open && look.why === 'gone'} title={title} actions={actions}>{words}</CantOpen>;
  return <div lang={code} dir={dirOf(code)} style={{ display: 'contents' }}><CantOpen title={say.t(line)} actions={actions && <span lang="en" dir="ltr">{actions}</span>}>{say.t(line + 'Text')}</CantOpen></div>;
}
/** Under a survey anyone can open. */
function Foot() {
  const { two, t } = usePage(), [before, after = ''] = t('madeWith').split('ELT Suite');
  return <><p>{two('passwords')}</p><p>{before}<a href="/" target="_blank" rel="noopener" lang="en">ELT Suite</a>{after} <a href="/privacy" target="_blank" rel="noopener">{two('privacy')}</a> · <EmailLink href={mail('A survey to check', [`The survey: ${location.href}`, '', 'What is wrong with it?', ''])} title="Report this survey" hint="Tell us what is wrong with this survey. We’ll look at it and stop it if we need to.">{two('report')}</EmailLink></p></>;
}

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
  const { ready, user } = useAuth(), nav = useNavigate(), [qs] = useSearchParams();
  // Whoever comes by a link doesn't wait for their account. When it is known a moment later, the server is asked once more for
  // who they are, and the page they are on already stays as it is until then.
  const asked = useRef(''), here = useRef(false), of = JSON.stringify([door, again]);
  useEffect(() => {
    if (!open && !ready) return;
    let on = true;
    if (asked.current !== of || !open) { here.current = false; setLook(null); setLost(''); }
    asked.current = of;
    lookIn(door).then((l) => { if (!on) return; here.current = true; setLost(''); setLook((was) => (JSON.stringify(was) === JSON.stringify(l) ? was : l)); document.title = `${l.about?.title || 'Survey'} · ELT Suite`; }, (e) => on && !here.current && setLost(whyNot(e, 'Check your connection and try again.')));
    return () => void (on = false);
  }, [door, open, open || ready, user?.uid, again]); // eslint-disable-line react-hooks/exhaustive-deps
  const load = useCallback((m: string) => doorPicture(door)(m), [door]), place = placeOf(door, user?.uid), had = useMemo(() => unsentFor(place, look), [look]); // eslint-disable-line react-hooks/exhaustive-deps

  if (lost) return <CantOpen title="We couldn’t open this survey" actions={<button type="button" className="btn primary" onClick={() => setAgain((n) => n + 1)}>Try again</button>}>{lost}</CantOpen>;
  if (!look) return <><Loader full label="" /><p className="sr-only" role="status">One moment…</p></>;
  if (!look.open) {
    return <ShutPage look={look} open={open} actions={open ? undefined : look.why === 'yours' && 'id' in door ? <button type="button" className="btn primary" onClick={() => nav(`/doc/${door.id}`)}>Open the survey</button> : <button type="button" className="btn primary" onClick={() => nav('/')}>Go to Home</button>} />;
  }
  const { about, survey } = look;
  return (
    <main className="svy-main"><Answering survey={survey} about={about} words={look.words} lang={qs.get('lang') ?? undefined} load={load} asksName={look.asksName} mine={look.mine} done={open ? undefined : { label: 'done', go: () => nav('/') }}
      foot={open ? <Foot /> : undefined}
      unsent={{ had, keep: (u) => keepUnsent(place, look, u), drop: () => dropUnsent(place), short: open }} changeable={!open && !about.anonymous}
      onSend={sendTo(door, look, once)} /></main>
  );
}
