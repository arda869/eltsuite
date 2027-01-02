import { CantOpen } from '../components/CantOpen';
import { APP_COLOURS } from '../components/suiteIcons';
import { useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { callLinkUrl, openCall, readCallLink, takeHandoff, useOpenCall, type CallLink, type OpenCall } from '../lib/calls';
import { callMe, DOOR, setCallMe } from '../lib/callEngine';
import { CallScreen } from '../components/CallScreen';
import { ShareOut } from '../components/ShareOut';
import { UiIcon } from '../components/UiIcon';
import { copyLink } from '../lib/shareLink';
import { usePhone } from '../lib/useMedia';
import { usePreview } from '../components/JoinPreview';
import { isVisitorCode } from '../lib/visitors';
import { JoinBox, JoinForm, JoinPage, keepName, savedName } from './JoinPage';
import { occurrences, type Occurrence, type Session } from '../lib/sessions';
import { localZone } from '../lib/tz';
import { comeBack, startsIn, VisitorCall, whenText } from './VisitorCall';
import { Mark, SuiteMark } from '../components/Wordmark';

// A call on a page of its own: eltsuite.com/call/<code> for anyone with the link (people without
// an account give their name first), and /call/here for a call moved over from another tab. A class's link has a longer
// code, and its visitors wait to be let in (VisitorCall). The page before joining is the same for all (JoinPage).

const ENDED_AFTER = 9 * 3600e3, LATE = 2 * 3600e3; // a meeting can start this long after its time
export function CallPage() {
  const { code = '' } = useParams();
  const [params] = useSearchParams();
  const { user, profile, ready } = useAuth();
  const open = useOpenCall();
  const [link, setLink] = useState<CallLink | 'no' | null | undefined>(undefined);
  const [left, setLeft] = useState<OpenCall | null>(null);
  const was = useRef<OpenCall | null>(null);
  // Moved here from another tab: it takes the call over straight away.
  useEffect(() => {
    const h = takeHandoff();
    if (h && (code === 'here' || h.code === code || params.get('go'))) openCall(h);
    if (isVisitorCode(code)) return;
    if (code !== 'here') void readCallLink(code).then(setLink, () => setLink(null));
    else setLink(null);
  }, [code]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (open) was.current = open;
    else if (was.current) setLeft(was.current);
  }, [open]);
  useEffect(() => {
    if (isVisitorCode(code)) return;
    document.title = open ? `${open.title} · ELT Suite` : 'Call · ELT Suite';
  }, [open, code]);
  if (open && !isVisitorCode(code)) return <div className="kp kp-in"><CallScreen page /></div>;
  const shell = (body: React.ReactNode) => (
    <div className="kp">
      <header className="kp-top">
        {profile?.role === 'teacher' ? (
          <Link to="/timetable" className="kp-brand" aria-label="ELT Suite Calendar: go to your calendar">
            <SuiteMark app="Calendar" color={APP_COLOURS.timetable} iconKey="timetable" />
          </Link>
        ) : (
          <Link to="/" className="kp-brand" aria-label="ELT Suite">
            <Mark size={28} />
            <span>ELT Suite</span>
          </Link>
        )}
      </header>
      <main className="kp-main">{body}</main>
    </div>
  );
  const known = user ? (profile?.role === 'learner' ? profile.displayName : user.displayName) || '' : '';
  if (isVisitorCode(code)) return ready ? <VisitorCall key={code} code={code} known={known} shell={shell} /> : shell(<div className="kp-card"><p className="hint">One moment…</p></div>);
  if (left)
    return shell(
      <div className="kp-card">
        <h1>You left the call</h1>
        <p className="hint">{left.title}</p>
        <div className="kp-acts">
          <button type="button" className="btn primary" onClick={() => (setLeft(null), openCall(left))}>
            Join again
          </button>
          {user && (
            <Link className="btn" to="/">
              Go to ELT Suite
            </Link>
          )}
        </div>
      </div>,
    );
  if (link === undefined || !ready) return shell(<div className="kp-card"><p className="hint">Opening the call…</p></div>);
  if (link === 'no') return <CantOpen title="You can’t join this call" actions={<Link className="btn primary" to="/">Go to Home</Link>}>In your class, you can only join calls with your teacher. Ask your teacher if you need help.</CantOpen>;
  // A meeting's invitation, before the meeting has started: the same page lets them in when it does.
  const soon = !!link?.sessionId && (!link.url || Date.now() - link.at > ENDED_AFTER) && Date.now() - link.at < 120 * 86400e3;
  const next = link?.when && occurrences(link.when.map((w) => ({ ...w, id: '' }) as Session), Date.now() - 12 * 3600e3, Date.now() + 800 * 86400e3).find((o) => o.start + o.s.mins * 60000 > Date.now() - LATE);
  if (soon && link?.when && !next) return <CantOpen title="This meeting is over" actions={user && <Link className="btn primary" to="/">Go to Home</Link>}>If you’re coming to another one, ask {link.byName.split(' ')[0] || 'the organiser'} for a new link.</CantOpen>;
  if (!link || (!soon && Date.now() - link.at > ENDED_AFTER))
    return (
      <CantOpen title={link ? 'This call has ended' : 'This link doesn’t open a call'} actions={user && <Link className="btn primary" to="/">Go to Home</Link>}>
        {link ? 'Ask the person who sent it for a new link.' : 'Check that you have the whole link, or ask for it again.'}
      </CantOpen>
    );
  return shell(
    <Lobby
      code={code}
      link={link}
      soon={soon}
      next={next}
      onReady={setLink}
      name={known}
      signedIn={!!user}
      onJoin={(name, mic, cam) => {
        if (!user) setCallMe({ name, role: 'guest' });
        else if (!callMe().key) setCallMe({ name, key: profile?.role === 'learner' ? profile.learnerId : user.uid, role: profile?.role === 'learner' ? 'learner' : 'teacher', avatar: profile?.avatar, photo: user.photoURL ?? undefined });
        openCall({ url: link.url, title: link.title, kind: link.kind, code, chatId: link.chatId ?? undefined, sessionId: link.sessionId ?? undefined, micOff: !mic, camOff: !cam });
      }}
    />,
  );
}

// Before joining: your camera and microphone, and your name. A meeting that hasn't started is asked about every few seconds.
function Lobby({ code, link, soon, next, onReady, name: known, signedIn, onJoin }: { code: string; link: CallLink; soon: boolean; /** Its next time. */ next?: Occurrence; onReady: (l: CallLink) => void; name: string; signedIn: boolean; onJoin: (name: string, mic: boolean, cam: boolean) => void }) {
  const [name, setName] = useState(() => known || savedName());
  const [waits, setWaits] = useState(false), phone = usePhone();
  const [room] = useState(() => link.url || DOOR); // one preview, also when the meeting starts meanwhile
  const p = usePreview({ url: room, title: link.title, kind: link.kind, code });
  const join = () => {
    if (!signedIn) keepName(name.trim());
    if (soon) return setWaits(true);
    onJoin(name.trim(), p.mic, p.cam);
  };
  useEffect(() => {
    if (!soon) return void (waits && join());
    const t = window.setInterval(() => void readCallLink(code).then((l) => { if (l && l !== 'no' && l.url && Date.now() - l.at < ENDED_AFTER) onReady(l); }, () => {}), 8000);
    return () => window.clearInterval(t);
  }, [code, soon]); // eslint-disable-line react-hooks/exhaustive-deps
  const first = link.byName.split(' ')[0] || 'the organiser', what = link.sessionId ? 'meeting' : 'call';
  return (
    <JoinPage p={p} name={name} kicker={link.sessionId ? 'Online meeting' : link.kind === 'video' ? 'Video call' : 'Audio call'} title={link.title} when={next ? whenText({ start: next.start, mins: next.s.mins, tz: next.s.tz || localZone() }, first) : `${link.byName} invited you`} on={!soon}
      status={soon ? startsIn(next?.start, 'meeting') : 'On now'} foot={`This ${what} keeps a record of who was there.`}
      act={waits && soon ? <JoinBox title="You’re ready" acts={<button type="button" className="btn" onClick={() => setWaits(false)}>Leave</button>}>{comeBack(next?.start) ? 'Come back then.' : 'Stay on this page.'} You’ll join when {first} starts the meeting.</JoinBox>
        : <JoinForm name={name} setName={setName} fixed={signedIn} go={soon ? 'Join when the meeting starts' : 'Join'} onJoin={join} />}
      after={phone && <><button type="button" className="btn" onClick={() => void copyLink(callLinkUrl(code))}><UiIcon name="link" size={16} /> Copy link</button><ShareOut link={callLinkUrl(code)} title={link.title} /></>} />
  );
}
