import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { ADMIN_CAN, ADMIN_SEE, acceptInvite, libName, onlyAdmin, orgNow, useInvite, type Org, type OrgInvite } from '../lib/admin';
import { codeProblem, forgetCode, joinWithCode, readCode, type InviteCode } from '../lib/codes';
import { AFTER_SIGN_IN } from './SharedPage';
import { SignIn } from './SignIn';
import { InvitationIntro, InvitationOver } from '../components/InvitationIntro';
import { Chevron } from '../components/Chevron';
import { Loader } from '../components/Loader';
import { Wordmark } from '../components/Wordmark';
import { isLearnerEmail } from '../lib/learners';
import { auth } from '../lib/firebase';
import { signOut } from 'firebase/auth';

// An organisation's invitation, from the link in its email. A new teacher makes their account
// here; a teacher with one already sees what joining means and says yes or no.

export function InvitePage() {
  const { id } = useParams();
  const inv = useInvite(id);
  const { user, profile, ready } = useAuth();
  useEffect(() => {
    if (!ready || !id) return;
    try {
      if (!user) sessionStorage.setItem(AFTER_SIGN_IN, `/invite/${id}`);
      else if (sessionStorage.getItem(AFTER_SIGN_IN) === `/invite/${id}`) sessionStorage.removeItem(AFTER_SIGN_IN);
    } catch {
      /* fine */
    }
  }, [ready, user, id]);
  if (!ready || inv === undefined) return <Loader full label="Opening the invitation" />;
  if (!inv)
    return (
      <Frame>
        <h1>This invitation isn’t there any more</h1>
        <p className="hint">The admin may have taken it back. Ask them to send a new one.</p>
        <Link className="btn" to="/">
          Go to ELT Suite
        </Link>
      </Frame>
    );
  // Already answered: nothing to make here, only to sign in.
  if (!user && inv.status !== 'pending')
    return <SignIn intro={<InvitationOver title={inv.status === 'accepted' ? 'This invitation has already been used' : 'You said no to this invitation'} body={inv.status === 'accepted' ? `Sign in with ${inv.email} to go to ELT Suite.` : `Ask ${inv.byName || 'the admin'} for a new one if you change your mind.`} />} start={{ mode: 'signin', email: inv.email }} />;
  if (!user) return <SignIn intro={<About inv={inv} />} start={{ mode: inv.existing ? 'signin' : 'create', name: inv.name, email: inv.email }} />;
  return <Answer inv={inv} me={{ uid: user.uid, email: user.email ?? '', name: profile?.displayName || user.displayName || inv.name, learner: isLearnerEmail(user.email) }} />;
}

function Frame({ children, inv }: { children: React.ReactNode; inv?: OrgInvite }) {
  return (
    <div className="inv">
      <div className="inv-card">
        <span className="inv-brand">{inv?.logo ? <img src={inv.logo} alt="" /> : <Wordmark />}</span>
        {children}
      </div>
    </div>
  );
}

type Joining = Pick<OrgInvite, 'orgName'>;
function What({ inv }: { inv: Joining }) {
  return (
    <div className="inv-what">
      <span className="inv-h">In {inv.orgName}, its admins can set</span>
      <ul>
        {ADMIN_CAN.map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>
      <span className="inv-h">What they see</span>
      <p>{ADMIN_SEE}</p>
      <p>The teachers in {inv.orgName} become your colleagues, and you theirs.</p>
    </div>
  );
}

function Details({ inv }: { inv: Joining }) {
  return <details className="inv-details"><summary>What {inv.orgName} can see and set <Chevron /></summary><What inv={inv} /></details>;
}

// Beside the sign-in form, for a teacher who is not signed in yet.
function About({ inv }: { inv: OrgInvite }) {
  return (
    <InvitationIntro invitation={inv} organisation>
      <Details inv={inv} />
    </InvitationIntro>
  );
}

// The organisation this teacher is in now: undefined while it loads.
function useOrgNow(uid: string, on: boolean) {
  const [now, setNow] = useState<Org | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (!on) return;
    let over = false;
    setFailed(false);
    orgNow(uid).then((o) => !over && setNow(o), (e) => (console.error(e), !over && setFailed(true)));
    return () => void (over = true);
  }, [uid, on, tries]);
  return { now, failed, again: () => setTries((n) => n + 1) };
}

function CouldNotCheck({ again }: { again: () => void }) {
  return (
    <Frame>
      <h1>We couldn’t open the invitation</h1>
      <p className="hint">Check your connection and try again. The invitation is still there.</p>
      <button type="button" className="btn primary" onClick={again}>
        Try again
      </button>
    </Frame>
  );
}

// A teacher is in one organisation at a time: what joining this one means for the one they are in.
function Moving({ from, email }: { from: Org; email: string }) {
  return (
    <div className="inv-what">
      <span className="inv-h">What you leave</span>
      <ul>
        <li>{libName(from)}, and what you put in it stays there</li>
        <li>{from.name}’s logo, apps and space</li>
        <li>Your colleagues at {from.name}: you’re not in the same organisation any more</li>
        {from.adminEmails.includes(email.toLowerCase()) && <li>Being one of its admins</li>}
      </ul>
      <span className="inv-h">What you keep</span>
      <p>Your account, your classes and learners, your lessons and your files. The admins of {from.name} can still see the classes you made there, and their class lists.</p>
    </div>
  );
}

function Answer({ inv, me }: { inv: OrgInvite; me: { uid: string; email: string; name: string; learner: boolean } }) {
  const nav = useNavigate();
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const mine = me.email.toLowerCase() === inv.email;
  const asking = inv.status === 'pending' && mine && !me.learner;
  const { now: from, failed, again } = useOrgNow(me.uid, asking);
  if (inv.status !== 'pending')
    return (
      <Frame inv={inv}>
        <h1>{inv.status === 'accepted' ? `You’re in ${inv.orgName}` : 'You said no to this invitation'}</h1>
        <p className="hint">{inv.status === 'accepted' ? 'You can use its shared folders now, and its logo is on your worksheets.' : `Ask ${inv.byName || 'the admin'} for a new one if you change your mind.`}</p>
        <Link className="btn primary" to="/">
          Go to ELT Suite
        </Link>
      </Frame>
    );
  if (!mine || me.learner)
    return (
      <Frame inv={inv}>
        <h1>This invitation is for {inv.email}</h1>
        <p className="hint">You’re signed in as {me.email || 'a learner'}. Sign out, then sign in with {inv.email}.</p>
        <button type="button" className="btn primary" onClick={() => void signOut(auth)}>
          Sign out
        </button>
      </Frame>
    );
  if (failed) return <CouldNotCheck again={again} />;
  if (from === undefined && !busy) return <Loader full label="Opening the invitation" />;
  if (from?.id === inv.org && !busy)
    return (
      <Frame inv={inv}>
        <h1>You’re already in {inv.orgName}</h1>
        <p className="hint">There’s nothing to do here.</p>
        <Link className="btn primary" to="/">
          Go to ELT Suite
        </Link>
      </Frame>
    );
  if (from && onlyAdmin(from, me.email))
    return (
      <Frame inv={inv}>
        <h1>You’re the only admin of {from.name}</h1>
        <p>
          Joining {inv.orgName} means leaving {from.name}, and then nobody could run it. Make another teacher an admin there first, then open this invitation again. It stays open for you.
        </p>
        <span className="inv-acts">
          <Link className="btn" to="/">
            Not now
          </Link>
          <Link className="btn primary" to={`/org-admin?org=${from.id}&tab=admins`}>
            Choose another admin
          </Link>
        </span>
      </Frame>
    );
  const yes = async () => {
    setBusy('yes');
    setError('');
    try {
      await acceptInvite(inv, me, from);
      nav('/', { replace: true });
    } catch (e) {
      console.error(e);
      setError('We couldn’t do that just now. Check your connection and try again, or ask the admin for a new invitation.');
      setBusy('');
    }
  };
  const no = () => nav('/');

  return (
    <Frame inv={inv}>
      <span className="eyebrow">An invitation</span>
      <h1>{from ? `Leave ${from.name} and join ${inv.orgName}?` : `Join your colleagues at ${inv.orgName}?`}</h1>
      <p>
        {inv.byName || 'An admin'} would like you to join {inv.orgName}
        {inv.title ? `, as ${inv.title}` : ''}
        {inv.admin ? ', and to be one of its admins' : ''}. Sharing lessons and folders with your colleagues there takes one step, and your classes, lessons and files stay yours.
      </p>
      {from && <p>You’re in {from.name} now, and a teacher can be in one organisation at a time. If you join {inv.orgName}, you leave {from.name}.</p>}
      {from && <Moving from={from} email={me.email} />}
      <Details inv={inv} />
      {error && (
        <span className="error" role="alert">
          {error}
        </span>
      )}
      <span className="inv-acts">
        <button type="button" className="btn" disabled={!!busy} onClick={() => void no()}>
          {busy === 'no' ? 'One moment…' : 'Not now'}
        </button>
        <button type="button" className="btn primary" disabled={!!busy} onClick={() => void yes()}>
          {busy === 'yes' ? 'Joining…' : from ? `Leave and join ${inv.orgName}` : `Join ${inv.orgName}`}
        </button>
      </span>
    </Frame>
  );
}

// An organisation's invitation code, for a teacher who already has an account: from the code's link (/?code=),
// from Settings, or typed on the sign-in page before signing in to an account they had.
export function CodeAnswer({ code, me }: { code: string; me: { uid: string; email: string; name: string } }) {
  const nav = useNavigate();
  const [c, setC] = useState<InviteCode | null | undefined>(undefined);
  const [tries, setTries] = useState(0);
  const [lost, setLost] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let over = false;
    setLost(false);
    readCode(code).then((x) => !over && setC(x), (e) => (console.error(e), !over && setLost(true)));
    return () => void (over = true);
  }, [code, tries]);
  const org = useOrgNow(me.uid, !!c?.org);
  const leave = () => (forgetCode(), nav('/', { replace: true }));
  const Home = () => (
    <button type="button" className="btn primary" onClick={leave}>
      Go to ELT Suite
    </button>
  );
  if (lost || org.failed) return <CouldNotCheck again={() => (setTries((n) => n + 1), org.again())} />;
  if (c === undefined) return <Loader full label="Opening the invitation" />;
  if (!c)
    return (
      <Frame>
        <h1>We couldn’t find this code</h1>
        <p className="hint">Check the code and try again. It looks like ABCD-EF23. Or ask the person who sent it for a new one.</p>
        <Home />
      </Frame>
    );
  // A code to make an account, or one they have already used: they are where it leads.
  if (!busy && (!c.org || c.usedBy?.[me.uid])) return <Used />;
  if (org.now === undefined) return <Loader full label="Opening the invitation" />;
  if (!busy && org.now?.id === c.org) return <Used />;
  const name = c.orgName || 'this organisation';
  if (org.now)
    return (
      <Frame>
        <h1>You’re already in {org.now.name}</h1>
        <p>
          A code is for teachers who aren’t in an organisation yet. To move to {name}, ask its admin to invite {me.email} instead. The invitation says what you leave and what you keep, and you decide there.
        </p>
        <Home />
      </Frame>
    );
  const problem = codeProblem(c, me.email);
  if (problem && !busy)
    return (
      <Frame>
        <h1>You can’t join with this code</h1>
        <p className="hint">{problem} Ask whoever gave it to you for a new one.</p>
        <Home />
      </Frame>
    );
  const yes = async () => {
    setBusy(true);
    setError('');
    try {
      await joinWithCode(c, me);
      leave();
    } catch (e) {
      console.error(e);
      const refused = ['permission-denied', 'not-found'].includes((e as { code?: string }).code ?? '');
      setError(refused ? `This code couldn’t add you to ${name}. It may have no places left, or not be in ELT Suite any more. Ask whoever gave you the code.` : 'We couldn’t do that just now. Check your connection and try again.');
      setBusy(false);
    }
  };
  return (
    <Frame>
      <span className="eyebrow">An invitation</span>
      <h1>Join your colleagues at {name}?</h1>
      <p>Sharing lessons and folders with your colleagues there takes one step. Your account, classes, lessons and files stay yours.</p>
      <Details inv={{ orgName: name }} />
      {error && (
        <span className="error" role="alert">
          {error}
        </span>
      )}
      <span className="inv-acts">
        <button type="button" className="btn" disabled={busy} onClick={leave}>
          Not now
        </button>
        <button type="button" className="btn primary" disabled={busy} onClick={() => void yes()}>
          {busy ? 'Joining…' : `Join ${name}`}
        </button>
      </span>
    </Frame>
  );
}
function Used() {
  useEffect(forgetCode, []);
  return <Navigate to="/" replace />;
}
