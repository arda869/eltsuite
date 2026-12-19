import { HelpMenu } from '../help/HelpMenu';
import { SearchLauncher } from '../search/SearchLauncher';
import { isLearnerEmail } from '../lib/learners';
import { OrgLogo } from './OrgLook';
import { AppLogo, SUITE_APPS, appAt, setAppFavicon, useSuiteApps } from './AppGrid';

const TILE_ICON: Record<string, string> = { settings: 'settings', notebook: 'notebook' };
import { pathApp } from './routeApp';
export { pathApp };
import { ThemeChoice } from '../lib/theme';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Fragment } from 'react';
import { useAuth } from '../lib/auth';
import { Mark } from './Wordmark';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { Avatar } from './avatars';
import { AvatarPicker } from './AvatarPicker';
import { MessagesButton } from './MessagesButton';
import { UiIcon } from './UiIcon';
import { TextSizePanel } from './TextSizeControl';
import { AppSetupDialog } from './AppSetup';
import { isStandalone } from '../lib/push';
import { STATUS_SETS, setMyStatus, statusOf, useMySet, useStatus } from '../lib/status';

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

// A place on the way to here: a word in the small line above the title, and where it goes.
export type Crumb = { label: string; to: string };
// What the top left says about this place. Left out, it says what the address says: an app's start
// page is “ELT Suite” above the app's name.
export type Here = {
  title?: ReactNode; // the big line: this place's name (a file's title can be an input to rename it)
  path?: Crumb[]; // the small line: the way here, after ELT Suite. Its last crumb is where the icon goes.
  file?: boolean; // inside a file or lesson: no Search button (Ctrl+K still opens it)
  app?: string; // the app whose icon shows, when the address doesn't say (a file in /doc/…)
  note?: ReactNode; // a few words after the path, such as whose file it is and what you can do
};

export function TopBar({ children, className, ...here }: { children?: ReactNode; className?: string } & Here) {
  const { user, profile } = useAuth();
  return (
    <header className={'topbar suite-topbar' + (here.file ? ' is-file' : '') + (className ? ' ' + className : '')}>
      <AppMark {...here} />
      <OrgLogo />
      {children}
      <div className="right">
        {user && profile && !here.file && <SearchLauncher />}
        <MessagesButton />
        <HelpMenu />
        <AccountMenu />
      </div>
    </header>
  );
}

// You, at the right of every bar: your status, the apps, settings and signing out.
export function AccountMenu() {
  const navigate = useNavigate();
  const { user, profile, signOutNow } = useAuth();
  const [open, setOpen] = useState(false);
  const [picking, setPicking] = useState(false);
  const [reading, setReading] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [classIds, setClassIds] = useState<string[]>([]);
  useEffect(() => {
    if (!user || profile?.role !== 'teacher') return;
    const u1 = onSnapshot(query(collection(db, 'classes'), where('teacherId', '==', user.uid)), (s) => setClassIds((cur) => [...new Set([...cur, ...s.docs.map((d) => d.id)])]), () => {});
    const u2 = onSnapshot(query(collection(db, 'classes'), where('teacherIds', 'array-contains', user.uid)), (s) => setClassIds((cur) => [...new Set([...cur, ...s.docs.map((d) => d.id)])]), () => {});
    return () => (u1(), u2());
  }, [user, profile?.role]);
  const ref = useRef<HTMLDivElement>(null);
  const isTeacher = profile?.role === 'teacher';
  const mine = useStatus(isTeacher && user ? [user.uid] : [])[user?.uid ?? ''];
  const set = useMySet();
  const dot = statusOf(mine ? { ...mine, set } : undefined).dot;
  const apps = useSuiteApps();
  // Learners sign in with an address made for them: they see their name and class, not that address.
  const learnerAcct = isLearnerEmail(user?.email);
  const name = (learnerAcct ? (profile as { displayName?: string } | null)?.displayName : '') || user?.displayName || (learnerAcct ? 'Learner' : user?.email?.split('@')[0]) || '';

  const ME = 'account';
  // Only one menu at the top is open at a time: opening one closes the other.
  useEffect(() => {
    if (!open) return;
    window.dispatchEvent(new CustomEvent('top-menu', { detail: ME }));
    const other = (e: Event) => (e as CustomEvent).detail !== ME && setOpen(false);
    window.addEventListener('top-menu', other);
    return () => window.removeEventListener('top-menu', other);
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);
  if (!user) return null;

  return (
    <div className="account-anchor" ref={ref}>
        <button className="avatar" aria-label="Account" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          {profile?.avatar ? <Avatar k={profile.avatar} size={32} /> : user?.photoURL ? <img src={user.photoURL} alt="" referrerPolicy="no-referrer" /> : initials(name)}
          {isTeacher && mine && <span className={'pz pz-' + dot} aria-hidden="true" />}
        </button>
        {open && (
          <div className="menu" role="menu">
            <div className="who">
              <strong>{name}</strong>
              <span className="hint">{learnerAcct ? 'Learner' : user?.email}</span>
            </div>
            {isTeacher && (
              <div className="menu-status" role="group" aria-label="Your status">
                {STATUS_SETS.map((o) => (
                  <button key={o.k} type="button" role="menuitemradio" aria-checked={set === o.k} className={'menu-link' + (set === o.k ? ' on' : '')} onClick={() => setMyStatus(o.k)} data-tip={o.hint}>
                    <span className={'pz-i pz-' + (o.k === 'auto' ? 'online' : o.k === 'hidden' ? 'off' : o.k === 'teaching' ? 'class' : o.k)} aria-hidden="true" />
                    {o.label}
                  </button>
                ))}
              </div>
            )}
            {/* Every app, one step away from any screen: there is no separate Apps button. */}
            {apps.length > 1 && (
              <div className="menu-apps-list" role="group" aria-label="Apps">
                <span className="menu-label">Apps</span>
                {apps.map((a) => (
                  <Link key={a.k} role="menuitem" className="menu-link menu-app" to={a.to!} onClick={() => setOpen(false)} onMouseEnter={a.warm} onFocus={a.warm} data-tip={a.about}>
                    <AppLogo k={a.k} size={20} />
                    {a.short ?? a.name}
                  </Link>
                ))}
              </div>
            )}
            <Link role="menuitem" className="menu-link" to="/settings" onClick={() => setOpen(false)}>
              <UiIcon name="settings" size={15} />
              Settings
            </Link>
            {/* Text size and reading live here on every screen, not as a separate button in the bar. */}
            <button type="button" role="menuitem" className="menu-link" aria-expanded={reading} onClick={() => setReading((v) => !v)}>
              <UiIcon name="textSize" size={15} />
              Text size and reading
            </button>
            {reading && <TextSizePanel inline />}
            {/* On a phone: put the app on the home screen, so it opens like any other app. */}
            {!isStandalone() && (
              <span className="show-phone">
                <button role="menuitem" className="menu-link" onClick={() => (setInstalling(true), setOpen(false))}>
                  <UiIcon name="import" size={15} />
                  Add to your home screen
                </button>
              </span>
            )}
            <ThemeChoice inMenu />
            <button role="menuitem" onClick={async () => { await signOutNow(); navigate('/', { replace: true }); }}>
              Sign out
            </button>
            {/* Everything in a menu is a menu item, the legal links too. */}
            <span className="menu-legal" role="group" aria-label="Privacy and terms">
              <Link role="menuitem" to="/privacy">Privacy</Link> · <Link role="menuitem" to="/terms">Terms</Link>
            </span>
          </div>
        )}
      {picking && <AvatarPicker classIds={classIds} onClose={() => setPicking(false)} />}
      {installing && <AppSetupDialog onClose={() => setInstalling(false)} />}
    </div>
  );
}

// Top left, one way everywhere: the app's icon, then a small line with the way here above this place's
// name. The icon goes up one step, to the last place in the small line; Home shows ELT Suite's mark.
export function AppMark({ title, path, file, app: appKey, note }: Here) {
  const { pathname, state } = useLocation();
  // The tab shows the app's icon, as the page does.
  useEffect(() => {
    const a = appAt(pathname);
    setAppFavicon(a ? { color: a.color, glyph: a.glyph } : null);
  }, [pathname]);
  const { profile } = useAuth();
  const own = appKey ? SUITE_APPS.find((a) => a.k === appKey) : undefined;
  const app = own ? { k: own.k, name: own.name, color: own.color, to: own.to ?? '/' } : pathApp(pathname);
  // Learners, who have no apps, see ELT Suite's own mark and go home. Settings and the notebook are
  // not in the app list, so they get a tile in the same style.
  const learner = profile?.role === 'learner';
  const home = pathname === '/';
  const listed = !!app.k && SUITE_APPS.some((a) => a.k === app.k);
  // A file opened from somewhere says so (“from” in the link's state); otherwise its app's start.
  const from = (state as { from?: Crumb } | null)?.from;
  const way: Crumb[] = learner ? [] : path ?? (home || pathname === app.to.split('?')[0] ? [] : [{ label: app.name, to: app.to }]);
  const trail = from && file && !learner ? [from] : way;
  const up: Crumb = trail.length ? trail[trail.length - 1] : { label: 'Home', to: '/' };
  const name = title ?? (home ? 'Home' : app.name);
  const icon = learner || !app.k || home ? <Mark size={28} /> : listed ? <AppLogo k={app.k} size={28} /> : <span className="app-logo" style={{ width: 28, height: 28 }} aria-hidden="true"><UiIcon name={TILE_ICON[app.k] ?? 'suite'} size={14} /></span>;
  const back = !home && !learner;
  return (
    <div className={'suite-mark' + (home ? ' is-home' : '')} style={{ ['--app' as string]: app.color }}>
      <Link to={learner ? '/' : up.to} className={'suite-icon' + (back ? ' can-back' : '')} aria-label={home || learner ? 'ELT Suite Home' : `Back to ${up.label}`} data-tip={home ? 'Home' : learner ? 'Home' : `Back to ${up.label}`}>
        {icon}
        {back && <span className="suite-back" aria-hidden="true"><UiIcon name="back" size={16} /></span>}
      </Link>
      <span className="suite-names">
        <nav className="suite-path" aria-label="Breadcrumb">
          {trail.length ? trail.map((c, i) => (
            <Fragment key={c.to + i}>
              {i > 0 && <span className="suite-sep" aria-hidden="true">·</span>}
              <Link to={c.to}>{c.label}</Link>
            </Fragment>
          )) : home ? <span className="suite-k">ELT Suite</span> : <Link className="suite-k" to="/">ELT Suite</Link>}
          {note && <span className="suite-note">{note}</span>}
        </nav>
        <b className="suite-title">{name}</b>
      </span>
    </div>
  );
}
