import { HelpMenu } from '../help/HelpMenu';
import { SearchLauncher } from '../search/SearchLauncher';
import { isLearnerEmail } from '../lib/learners';
import { OrgLogo } from './OrgLook';
import { AppGrid, AppLogo, SUITE_APPS, appAt, setAppFavicon } from './AppGrid';

const TILE_ICON: Record<string, string> = { settings: 'settings', notebook: 'notebook' };
import { pathApp } from './routeApp';
export { pathApp };
import { ThemeChoice } from '../lib/theme';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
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

export function TopBar({ children }: { children?: ReactNode }) {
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

  return (
    <header className="topbar suite-topbar">
      <AppMark />
      <OrgLogo />
      {children}
      <div className="right" ref={ref}>
        {user && profile && <SearchLauncher />}
        <MessagesButton />
        <HelpMenu />
        <AppGrid />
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
            <span className="menu-apps show-phone">
              <Link role="menuitem" className="menu-link" to="/" onClick={() => setOpen(false)}>
                <UiIcon name="classes" size={15} />
                Classes
              </Link>
              <Link role="menuitem" className="menu-link" to="/messages" onClick={() => setOpen(false)}>
                <UiIcon name="message" size={15} />
                Messages
              </Link>
              {profile?.role === 'teacher' && (
                <Link role="menuitem" className="menu-link" to="/my-files" onClick={() => setOpen(false)}>
                  <UiIcon name="archive" size={15} />
                  My Files
                </Link>
              )}
            </span>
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
            <ThemeChoice />
            <button role="menuitem" onClick={async () => { await signOutNow(); navigate('/', { replace: true }); }}>
              Sign out
            </button>
            <span className="menu-legal">
              <Link to="/privacy">Privacy</Link> · <Link to="/terms">Terms</Link>
            </span>
          </div>
        )}
      </div>
      {picking && <AvatarPicker classIds={classIds} onClose={() => setPicking(false)} />}
      {installing && <AppSetupDialog onClose={() => setInstalling(false)} />}
    </header>
  );
}

// Top left: the app you are in, within ELT Suite. It always goes home.
function AppMark() {
  const { pathname } = useLocation();
  // The tab shows the app's icon, as the page does.
  useEffect(() => {
    const a = appAt(pathname);
    setAppFavicon(a ? { color: a.color, glyph: a.glyph } : null);
  }, [pathname]);
  const { profile } = useAuth();
  const app = pathApp(pathname);
  // One rule for the icon: teachers see the icon of the app they are in; learners, who have no apps,
  // see ELT Suite's own mark. Settings and the notebook are not in the app list, so they get a tile
  // in the same style.
  const learner = profile?.role === 'learner';
  const listed = !!app.k && SUITE_APPS.some((a) => a.k === app.k);
  return (
    <Link to={app.to} className="suite-mark" style={{ ['--app' as string]: app.color }} aria-label={app.to === '/' ? 'ELT Suite Home' : `ELT Suite ${app.name}: go to the start of ${app.name}`} data-tip={app.to === '/' ? 'Home' : app.name}>
      {learner || !app.k ? <Mark size={28} /> : listed ? <AppLogo k={app.k} size={28} /> : <span className="app-logo" style={{ width: 28, height: 28 }} aria-hidden="true"><UiIcon name={TILE_ICON[app.k] ?? 'suite'} size={14} /></span>}
      <span>
        <span className="suite-k">ELT Suite</span>
        <b>{app.name}</b>
      </span>
    </Link>
  );
}
