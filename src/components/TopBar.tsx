import { toolsMix } from '../lib/appTint';
import { HelpMenu } from '../help/HelpMenu';
import { SearchLauncher, SearchPill } from '../search/SearchLauncher';
import { strongAccent } from '../lib/lessonStyle';
import { isLearnerEmail } from '../lib/learners';
import { OrgLogo } from './OrgLook';
import { AppLogo, SUITE_APPS, appAt, setAppFavicon, useSuiteApps } from './AppGrid';

const TILE_ICON: Record<string, string> = { settings: 'settings', notebook: 'notebook' };
import { pathApp } from './routeApp';
export { pathApp };
import { ThemeChoice } from '../lib/theme';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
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
  // Inside a lesson or a document, as in Google Slides: its menus (File, Edit…) under its title, in
  // place of the path, and what sits beside the title (Saved). The icon still goes back up the path.
  menus?: ReactNode;
  beside?: ReactNode;
};

// The app a bar belongs to: its key, name, colour and start page. An app's own key (a file in /doc/…)
// wins over the address.
export function hereApp(pathname: string, appKey?: string): { k?: string; name: string; color: string; to: string } {
  const own = appKey ? SUITE_APPS.find((a) => a.k === appKey) : undefined;
  return own ? { k: own.k, name: own.name, color: own.color, to: own.to ?? '/' } : pathApp(pathname);
}

// An app's start page: its first page, with nothing after the app's name.
const isStartPage = (pathname: string, app: { to: string }, here: Here) => !here.file && !here.path && here.title === undefined && (pathname === '/' || pathname === app.to.split('?')[0]);

// apps={false}: a start page in the newer shell (My Files' Home, the Resource Hub; SOW-029 items 14 and 15)
// has no apps grid: Home, Search and the apps in your menu reach every app.
export function TopBar({ children, className, apps = true, ...here }: { children?: ReactNode; className?: string; apps?: boolean } & Here) {
  const { user, profile } = useAuth();
  const { pathname } = useLocation();
  const app = hereApp(pathname, here.app);
  const teacher = profile?.role === 'teacher';
  // Start pages: Search in the middle, then Messages, Help, the apps and you. Places keep Search at the
  // right; inside a file or lesson, Messages, Help and you (Ctrl+K still searches).
  const start = !!user && !!profile && teacher && isStartPage(pathname, app, here);
  return (
    <header className={'topbar suite-topbar' + (here.file ? ' is-file' : '') + (start ? ' is-start' : '') + (className ? ' ' + className : '')}>
      {start ? (
        <div className="bar-left">
          <AppMark {...here} />
          <OrgLogo />
          {children}
        </div>
      ) : (
        <>
          <AppMark {...here} />
          <OrgLogo />
          {children}
        </>
      )}
      {start && (
        <div className="bar-search">
          <SearchPill label={pathname === '/' ? 'Search ELT Suite' : `Search ${app.name}`} />
        </div>
      )}
      <div className="right">
        {user && profile && !here.file && !start && <SearchLauncher />}
        <MessagesButton />
        <HelpMenu />
        {start && apps && <AppsGridButton current={app.k} />}
        <AccountMenu />
      </div>
    </header>
  );
}

// Every app this person can open, as links: the same list in your menu and behind the apps grid.
function AppsList({ onPick }: { onPick: () => void }) {
  const apps = useSuiteApps();
  if (apps.length < 2) return null;
  return (
    <div className="menu-apps-list" role="group" aria-label="Apps">
      <span className="menu-label">Apps</span>
      {apps.map((a) => (
        <Link key={a.k} role="menuitem" className="menu-link menu-app" to={a.to!} onClick={onPick} onMouseEnter={a.warm} onFocus={a.warm} data-tip={a.about}>
          <AppLogo k={a.k} size={20} />
          {a.short ?? a.name}
        </Link>
      ))}
    </div>
  );
}

// One menu at the top is open at a time; a click outside or Escape closes it.
function useTopMenu(me: string, open: boolean, setOpen: (v: boolean) => void, ref: RefObject<HTMLElement>, back?: RefObject<HTMLElement>) {
  useEffect(() => {
    if (!open) return;
    window.dispatchEvent(new CustomEvent('top-menu', { detail: me }));
    const other = (e: Event) => (e as CustomEvent).detail !== me && setOpen(false);
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); back?.current?.focus(); } };
    window.addEventListener('top-menu', other);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('top-menu', other);
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open, me, setOpen, ref, back]);
}

// The apps grid, on start pages only (never inside a file or lesson): nine small tiles in the apps'
// colours, this app's full and the others lighter. It opens the same list of apps as your menu.
export function AppsGridButton({ current }: { current?: string }) {
  const apps = useSuiteApps();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useTopMenu('apps', open, setOpen, ref, button);
  if (apps.length < 2) return null;
  const nine = apps.slice(0, 9);
  const here = apps.find((a) => a.k === current);
  if (here && !nine.includes(here)) nine[nine.length - 1] = here;
  return (
    <div className="apps-grid-anchor" ref={ref}>
      <button ref={button} type="button" className="apps-grid-btn" aria-label="All apps" aria-haspopup="menu" aria-expanded={open} data-tip="All apps" onClick={() => setOpen((o) => !o)}>
        <span className="apps-grid" aria-hidden="true">
          {nine.map((a) => <i key={a.k} className={a.k === current ? 'on' : ''} style={{ background: a.color }} />)}
        </span>
      </button>
      {open && (
        <div className="menu apps-grid-menu" role="menu" aria-label="All apps">
          <AppsList onPick={() => setOpen(false)} />
        </div>
      )}
    </div>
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
            {/* Every app, one step away from any screen: the same list as the apps grid on start pages. */}
            <AppsList onPick={() => setOpen(false)} />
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
export function AppMark({ title, path, file, app: appKey, note, menus, beside }: Here) {
  const { pathname, state } = useLocation();
  // The tab shows the app's icon, as the page does.
  useEffect(() => {
    const a = appAt(pathname);
    setAppFavicon(a ? { color: a.color, glyph: a.glyph } : null);
  }, [pathname]);
  const { profile } = useAuth();
  const app = hereApp(pathname, appKey);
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
  // The bar takes the app's colour (src/identity.css): a light tint, its lines a little deeper, and the
  // main button and open items in the deep shade, which white text on it reads against at 4.5:1.
  useAppColour(learner ? null : app.color);
  return (<>
    <div className={'suite-mark' + (home ? ' is-home' : '') + (menus !== undefined ? ' has-menus' : '')} style={{ ['--app' as string]: app.color }}>
      <Link to={learner ? '/' : up.to} className={'suite-icon' + (back ? ' can-back' : '')} aria-label={home || learner ? 'ELT Suite Home' : `Back to ${up.label}`} data-tip={home ? 'Home' : learner ? 'Home' : `Back to ${up.label}`}>
        {icon}
        {back && <span className="suite-back" aria-hidden="true"><UiIcon name="back" size={16} /></span>}
      </Link>
      {menus !== undefined ? (
        <span className="suite-names">
          <span className="suite-line">
            <b className="suite-title">{name}</b>
            {beside}
            {note && <span className="suite-note">{note}</span>}
          </span>
        </span>
      ) : <span className="suite-names">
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
      </span>}
    </div>
    {/* A file's menus (File, Edit, View…) are a row of their own under the title row, across the bar. */}
    {menus !== undefined && <div className="suite-menu-row suite-menus">{menus}</div>}
  </>);
}

// The app's colour for the bar and the start page's side list, on the page root so both can use it.
// Learners, who have no apps, keep the plain bar.
export function useAppColour(color: string | null) {
  useLayoutEffect(() => {
    const root = document.documentElement;
    if (!color) return;
    root.style.setProperty('--app-c', color);
    root.style.setProperty('--app-deep', strongAccent(color));
    // Every app's tools bar at the same strength (src/lib/appTint.ts).
    root.style.setProperty('--tools-mix', `${(toolsMix(color) * 100).toFixed(1)}%`);
    root.dataset.appBar = '';
    return () => {
      root.style.removeProperty('--app-c');
      root.style.removeProperty('--app-deep');
      root.style.removeProperty('--tools-mix');
      delete root.dataset.appBar;
    };
  }, [color]);
}
