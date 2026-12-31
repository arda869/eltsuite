import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { CantOpen } from '../components/CantOpen';
import { useAuth } from '../lib/auth';
import { EmailLink, mail } from '../public/EmailLink';
import { DashHead } from './DashHead';
import { ReadBlocks, sayOf } from './Blocks';
import { surveyColour } from './colour';
import { boardAt, whyNot, type Door, type SharedBoard } from './store';

// A survey's dashboard as it is shared: to read and to print. The server draws it from its maker's own blocks and sends only
// the totals that are on them (functions/surveys/core.js, boardFor).

export function LinkDashboard() { const { token = '' } = useParams(); return <View door={useMemo(() => ({ token }), [token])} open />; }
export function SharedDashboard() { const { id = '' } = useParams(); return <View door={useMemo(() => ({ id }), [id])} />; }

function View({ door, open = false }: { door: Door; open?: boolean }) {
  const [got, setGot] = useState<SharedBoard | null>(null), [lost, setLost] = useState(''), [again, setAgain] = useState(0), { ready, user } = useAuth(), nav = useNavigate();
  useEffect(() => {
    if (!open && !ready) return;
    let on = true; setLost('');
    boardAt(door).then((g) => { if (!on) return; setGot(g); if (g.open) document.title = `${g.about.title} · ELT Suite`; }, (e) => on && setLost(whyNot(e, 'Check your connection and try again.')));
    return () => void (on = false);
  }, [door, open, ready, user?.uid, again]);
  if (lost) return <CantOpen title="We couldn’t open this dashboard" actions={<button type="button" className="btn primary" onClick={() => setAgain((n) => n + 1)}>Try again</button>}>{lost}</CantOpen>;
  if (!got) return <p className="sr-only" role="status">One moment…</p>;
  if (!got.open) return got.why === 'yours' && 'id' in door
    ? <CantOpen title="This is your dashboard" actions={<button type="button" className="btn primary" onClick={() => nav(`/doc/${door.id}?tab=dashboard`)}>Open your dashboard</button>}>Open the survey to change it.</CantOpen>
    : <CantOpen account={!open} title="You can’t open this dashboard" actions={open ? undefined : <button type="button" className="btn primary" onClick={() => nav('/')}>Go to Home</button>}>The link may be old, or it was shared with other people. Ask the person who sent it.</CantOpen>;
  const { about, board, reading, round } = got, day = (t: number) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }), from = day(round.at), till = round.till ? day(round.till) : '';
  const dates = !round.till ? `Open since ${from}` : from === till ? from : `${from} to ${till}`;
  const form = reading?.form ?? {}, ink = surveyColour(about.colour, form.look);
  return (
    <div className="dshv">
      <header><div>{about.logo && <img src={about.logo} alt={about.org} />}<div><p>{[about.by, about.org, about.anonymous ? 'Anonymous answers' : ''].filter(Boolean).join(' · ')}</p></div><button type="button" className="btn" onClick={() => window.print()}>Print</button></div></header>
      <main className="dsh"><div className="dsh-page">
        <DashHead as="h1" small title={about.title} survey={form} tone={ink} end={!!round.till} when={[round.of > 1 ? `Round ${round.n}` : '', dates].filter(Boolean).join(' · ')} {...(reading?.all ? { n: reading.n, of: got.filtered ? (reading.n === 1 ? 'person’s answers here' : 'people’s answers here') : reading.n === 1 ? 'person answered' : 'people answered' } : {})} />
        {[...(got.filtered ? ['These are some of the answers: the person who shared this has filtered them.'] : []), ...sayOf(reading, board)].map((t) => <p key={t} className="dsh-say">{t}</p>)}
        <ReadBlocks board={board} reading={reading} colour={ink} />
      </div></main>
      <footer><p>Made with <a href="/" target="_blank" rel="noopener">ELT Suite</a>. <a href="/privacy" target="_blank" rel="noopener">Privacy</a> · <EmailLink href={mail('A dashboard to check', [`The dashboard: ${location.href}`, '', 'What is wrong with it?', ''])} title="Report this dashboard" hint="Tell us what is wrong with this dashboard. We’ll look at it and stop it if we need to.">Report this dashboard</EmailLink></p></footer>
    </div>
  );
}
