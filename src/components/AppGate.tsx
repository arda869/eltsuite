import { useEffect, useState, type ReactNode } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { Link, useLocation, useMatch } from 'react-router-dom';
import { db } from '../lib/firebase';
import { useAuth } from '../lib/auth';
import { useAppSwitches, type AppSwitch } from '../lib/admin';
import { notSession } from '../lib/classes';
import { isLive, liveRef, type LiveState } from '../lib/live';
import { Loader } from './Loader';
import { PageFrame } from './PageFrame';
import { TopBar } from './TopBar';
import { SUITE_APPS, switchOf } from './AppGrid';

// An app that is turned off, for everyone, for an organisation or for one teacher, doesn't open: this stands
// round its pages and says so. Learners, guests and super admins are never stopped here. `also` is a second app
// that keeps the page open (People is Messages and Colleagues).
export function AppGate({ app, also, children }: { app: string; also?: string; children: ReactNode }) {
  const { profile } = useAuth();
  const { pathname } = useLocation();
  const { ready, of, org } = useAppSwitches();
  const mine = of(switchOf(app)), other = also ? of(also) : null;
  const on = mine.on || !!other?.on;
  // A page that was open when the app was turned off stays until the teacher leaves it, so nothing half
  // written goes.
  const here = app + pathname;
  const [kept, setKept] = useState('');
  useEffect(() => { if (ready && on) setKept(here); }, [ready, on, here]);
  const off = profile?.role === 'teacher' && ready && !on && kept !== here;
  if (!off) return <>{children}</>;
  return app === 'classes' ? <ClassStillOpen off={<AppIsOff app={app} by={mine} orgName={org?.name} />}>{children}</ClassStillOpen> : <AppIsOff app={also ? 'people' : app} by={mine} orgName={org?.name} />;
}

// With Classes off, a class being taught now still opens, after a reload too, so its learners are never left
// alone in a lesson. So does a lesson taught from Lessons, which the class screens show (lib/lessonSession.ts).
function ClassStillOpen({ off, children }: { off: ReactNode; children: ReactNode }) {
  const id = useMatch('/class/:classId/*')?.params.classId ?? '';
  const [open, setOpen] = useState<{ id: string; live?: boolean; session?: boolean }>({ id });
  useEffect(() => {
    if (!id) return;
    setOpen({ id });
    const put = (x: { live?: boolean; session?: boolean }) => setOpen((o) => ({ ...(o.id === id ? o : { id }), ...x }));
    const stops = [
      // Once it has been live here it stays open until the teacher leaves, so ending the lesson closes nothing.
      onSnapshot(liveRef(id), (s) => setOpen((o) => ({ ...(o.id === id ? o : { id }), live: (o.id === id && !!o.live) || isLive(s.data() as LiveState | undefined) })), () => put({ live: false })),
      onSnapshot(doc(db, 'classes', id), (s) => put({ session: s.exists() && !notSession(s.data()) }), () => put({ session: false })),
    ];
    return () => stops.forEach((stop) => stop());
  }, [id]);
  if (!id) return <>{off}</>;
  if (open.id !== id || open.live === undefined || open.session === undefined) return <Loader full label="" />;
  return <>{open.live || open.session ? children : off}</>;
}

function AppIsOff({ app, by, orgName }: { app: string; by: AppSwitch; orgName?: string }) {
  const name = SUITE_APPS.find((a) => a.k === app)?.name ?? 'This app';
  const forOrg = by.from === 'org' && !!orgName;
  return (
    <div className="shell">
      <TopBar title={name} path={[]} />
      <PageFrame className="nf-page">
        <h1>{name} is off {forOrg ? `for ${orgName}` : by.from === 'teacher' ? 'for you' : 'for now'}</h1>
        <p>{forOrg ? 'Your organisation’s admins choose which apps you have. If you need this app, ask an admin.' : by.from === 'teacher' ? 'If you need this app, ask the person who runs your account.' : 'ELT Suite has turned this app off for everyone.'} Your work is safe.</p>
        <Link className="btn primary" to="/">Go to Home</Link>
      </PageFrame>
    </div>
  );
}
