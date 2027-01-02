import { isProxyTab } from '../lib/proxy';
import { openProblem } from '../lib/problem';
import { WeekBars, useWeekAmounts } from './WeekBars';
import { wearAppColour } from '../lib/appTint';
import { useBackCloses } from '../lib/touch';
import { SearchLauncher, SearchPill } from '../search/SearchLauncher';
import { strongAccent } from '../lib/lessonStyle';
import { isLearnerEmail } from '../lib/learners';
import { OrgLogo } from './OrgLook';
import type { IconName } from './suiteIcons';
import { AppLogo, IconTile, SUITE_APPS, appAt, setAppFavicon, useSuiteApps } from './AppGrid';

const TILE_ICON: Record<string, string> = { settings: 'settings', notebook: 'notebook' };
import { pathApp } from './routeApp';
export { pathApp };
import { ThemeChoice } from '../lib/theme';
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Fragment } from 'react';
import { useAuth } from '../lib/auth';
import { Mark } from './Wordmark';
import { Avatar } from './avatars';
import { LearnerBar } from './LearnerBar';
import { MessagesButton } from './MessagesButton';
import { SchwaSpot } from '../schwa/SchwaSpot';
import { onPeople } from './messagesList';
import { UiIcon } from './UiIcon';
import { PhoneBack } from './phone/PhoneBack';
import { AccountPanel } from './phone/AccountPanel';
import { TeacherPlaces } from './phone/TeacherPlaces';
import { usePhone } from '../lib/useMedia';
import { Chevron } from './Chevron';
import { useLeaving } from '../lib/leaving';
import { TextSizePanel } from './TextSizeControl';
import { AppSetupDialog } from './AppSetup';
import { isStandalone } from '../lib/push';
import { STATUS_SETS, setMyStatus, statusOf, useMySet, useStatus } from '../lib/status';

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

const StartGuide = lazy(() => import('../start/GetStarted').then((m) => ({ default: m.StartGuide })));

// A place on the way to here: a word in the small line above the title, and where it goes.
export type Crumb = { label: string; to: string; state?: unknown };
// What the top left says about this place. Left out, it says what the address says: an app's start
// page is “ELT Suite” above the app's name.
export type Here = {
  title?: ReactNode; // the big line: this place's name (a file's title can be an input to rename it)
  path?: Crumb[]; // the small line: the way here, after ELT Suite. Its last crumb is where the icon goes.
  noApps?: boolean; // teaching live: no apps grid
  file?: boolean; // inside a file or lesson: no Search button (Ctrl+K still opens it)
  app?: string; // the app whose icon shows, when the address doesn't say (a file in /doc/…)
  onUp?: () => void; // on a phone, the arrow closes what is open over this place (a learner, over a class's reports)
  kicker?: ReactNode; // in place of the path: teaching from a phone, “Live · 6 here”
  note?: ReactNode; // a few words after the path, such as whose file it is and what you can do
  // Inside a lesson or a document, as in Google Slides: its menus (File, Edit…) under its title, in
  // place of the path, and what sits beside the title (Saved). The icon still goes back up the path.
  menus?: ReactNode;
  beside?: ReactNode;
  // A file that has an app of its own inside another's list (a flashcard set in My Files): its icon and colour.
  look?: { icon: IconName; colour: string };
  end?: ReactNode; // teaching live: “End the lesson”, before you
  heading?: boolean; // the title is this page's heading: nothing else on it is one (a lesson being written)
  short?: boolean; // a lesson on a phone: Messages is in its ••• menu, so its name has room
};

// The app a bar belongs to: its key, name, colour and start page. An app's own key (a file in /doc/…)
// wins over the address.
export function hereApp(pathname: string, appKey?: string): { k?: string; name: string; color: string; to: string } {
  const own = appKey ? SUITE_APPS.find((a) => a.k === appKey) : undefined;
  return own ? { k: own.k, name: own.name, color: own.color, to: own.to ?? '/' } : pathApp(pathname);
}

// The apps grid is on every teacher's bar: start pages, places, files and lessons. Teaching live has none
// (`noApps`), and on a phone a file's bar has no room for it (identity.css).
export function TopBar({ children, className, ...here }: { children?: ReactNode; className?: string } & Here) {
  const { user, profile } = useAuth();
  const { pathname } = useLocation();
  const app = hereApp(pathname, here.app);
  const teacher = profile?.role === 'teacher';
  // Start pages and places: Search in the middle, then Messages, the apps and you. Inside a file or lesson,
  // the same without Search (Ctrl+K still searches). Learners have a small Search button.
  const start = !!user && !!profile && teacher && !here.file;
  // On a phone they are along the bottom (TeacherPlaces): the bar keeps Search, Schwa and you.
  const below = usePhone() && start;
  // A learner's bar is the same on every page (LearnerBar.tsx).
  if (user && profile?.role === 'learner') return <LearnerBar classId={profile.classId} title={here.title ?? app.name} back={here.onUp && here.path?.length ? { label: here.path[here.path.length - 1].label, onClick: here.onUp } : undefined} on={onPeople(pathname) ? 'messages' : null}>{children}</LearnerBar>;
  return (<>
    <header className={'topbar suite-topbar' + (here.file ? ' is-file' : '') + (start ? ' is-start' : '') + (!teacher && children ? ' has-tabs' : '') + (className ? ' ' + className : '')}>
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
          <SearchPill />
        </div>
      )}
      <div className="right">
        {user && profile && !here.file && !start && <SearchLauncher />}
        {teacher && !here.file && !here.noApps && <SchwaSpot start />}
        {!here.short && !below && <MessagesButton />}
        {teacher && !!user && !here.noApps && !below && <AppsGridButton current={app.k} />}
        {here.end}
        <AccountMenu />
      </div>
    </header>
    {start && <Suspense fallback={null}><StartGuide /></Suspense>}
    {below && !here.noApps && <TeacherPlaces none={here.app === 'home' && pathname !== '/'} />}
  </>);
}

// Every app this person can open, as large tiles behind the apps grid.
function AppsList({ onPick, current }: { onPick: () => void; current?: string }) {
  const apps = useSuiteApps();
  if (apps.length < 2) return null;
  const tools = apps.filter((a) => a.group === 'tools');
  const tiles = (list: typeof apps, size: number) => list.map((a) => (
        <Link key={a.k} role="menuitem" className={'menu-link menu-app' + (a.k === current ? ' is-here' : '')} aria-current={a.k === current ? 'page' : undefined} to={a.to!} onClick={onPick} onMouseEnter={a.warm} onFocus={a.warm} data-tip={a.about}>
          <AppLogo k={a.k} size={size} />
          <span>{a.name}</span>
        </Link>
      ));
  return <>
    <div className="menu-apps-list is-tiles" role="group" aria-label="Apps">{tiles(apps.filter((a) => a.group !== 'tools'), 52)}</div>
    {tools.length > 0 && <div className="menu-tools"><p id="menu-tools-h" aria-hidden="true">Extra tools</p><div className="menu-apps-list is-tiles is-tools" role="group" aria-label="Extra tools">{tiles(tools, 44)}</div></div>}
  </>;
}

// One menu at the top is open at a time; a click outside or Escape closes it.
function useTopMenu(me: string, open: boolean, setOpen: (v: boolean) => void, ref: RefObject<HTMLElement>, back?: RefObject<HTMLElement>) {
  useBackCloses(open, () => setOpen(false));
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

// The arrow keys move among the tiles as they stand, Home and End go to the first and the last, and a letter to the next
// app that starts with it. Opened from the keyboard, the first app is chosen at once.
function useTileKeys(menu: RefObject<HTMLElement>, open: boolean, first: boolean) {
  useEffect(() => {
    if (!open) return;
    const tiles = () => [...(menu.current?.querySelectorAll<HTMLElement>('.menu-app') ?? [])];
    if (first) tiles()[0]?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const all = tiles(), at = all.indexOf(document.activeElement as HTMLElement);
      const go = (el?: HTMLElement) => { if (el) (e.preventDefault(), e.stopPropagation(), el.focus()); };
      if (e.key === 'Home') return go(all[0]);
      if (e.key === 'End') return go(all.at(-1));
      if (/^Arrow/.test(e.key) && at < 0) return go(all[0]);
      if (e.key === 'ArrowRight') return go(all[(at + 1) % all.length]);
      if (e.key === 'ArrowLeft') return go(all[(at - 1 + all.length) % all.length]);
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        const way = e.key === 'ArrowDown' ? 1 : -1, me = all[at].getBoundingClientRect();
        const next = all.map((el) => ({ el, r: el.getBoundingClientRect() })).filter(({ r }) => (r.top - me.top) * way > 4)
          .sort((a, b) => (a.r.top - b.r.top) * way || Math.abs(a.r.left - me.left) - Math.abs(b.r.left - me.left))[0];
        return go(next?.el ?? all[at]);
      }
      if (e.key.length === 1 && /\S/.test(e.key) && at >= 0) go([...all.slice(at + 1), ...all.slice(0, at + 1)].find((el) => el.textContent!.trim().toLowerCase().startsWith(e.key.toLowerCase())));
    };
    document.addEventListener('keydown', key, true);
    return () => document.removeEventListener('keydown', key, true);
  }, [menu, open, first]);
}

// The apps grid: nine small tiles in the apps' colours, this app's full and the others lighter. It opens
// every app as a large tile.
export function AppsGridButton({ current }: { current?: string }) {
  const apps = useSuiteApps();
  const [open, setOpen] = useState(false);
  const [byKey, setByKey] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useTopMenu('apps', open, setOpen, ref, button);
  const menu = useRef<HTMLDivElement>(null);
  useLeaving(menu, open);
  useTileKeys(menu, open, byKey);
  if (apps.length < 2) return null;
  const nine = apps.slice(0, 9);
  const here = apps.find((a) => a.k === current);
  if (here && !nine.includes(here)) nine[nine.length - 1] = here;
  return (
    <div className="apps-grid-anchor" ref={ref}>
      <button ref={button} type="button" className="apps-grid-btn" aria-label="All apps" aria-haspopup="menu" aria-expanded={open} data-tip="All apps" onClick={(e) => (setByKey(e.detail === 0), setOpen((o) => !o))}>
        <span className="apps-grid" aria-hidden="true">
          {nine.map((a) => <i key={a.k} className={a.k === current ? 'on' : ''} style={{ background: a.color }} />)}
        </span>
      </button>
      {open && (
        <div ref={menu} className="menu apps-grid-menu" role="menu" aria-label="All apps">
          <AppsList current={current} onPick={() => setOpen(false)} />
        </div>
      )}
    </div>
  );
}

// A status's dot; Automatic shows what it is now.
const StatusDot = ({ k, dot }: { k: string; dot?: string }) => <span className={'pz-i pz-' + (k === 'auto' ? dot ?? 'online' : k === 'hidden' ? 'off' : k === 'teaching' ? 'class' : k)} aria-hidden="true" />;

// You, at the right of every bar: your name, your status, settings and signing out. The apps have their own button beside it.
export function AccountMenu() {
  const navigate = useNavigate();
  const { user, profile, signOutNow } = useAuth();
  const [open, setOpen] = useState(false);
  const [reading, setReading] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [installing, setInstalling] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const isTeacher = profile?.role === 'teacher';
  const mine = useStatus(isTeacher && user ? [user.uid] : [])[user?.uid ?? ''];
  const set = useMySet();
  // Its place is there as the menu opens; the figures fill in.
  const week = useWeekAmounts(isTeacher ? user?.uid : undefined, open);
  const dot = statusOf(mine ? { ...mine, set } : undefined).dot;
  // Learners sign in with an address made for them: they see their name and class, not that address.
  const learnerAcct = isLearnerEmail(user?.email);
  const name = (learnerAcct ? (profile as { displayName?: string } | null)?.displayName : '') || user?.displayName || (learnerAcct ? 'Learner' : '');

  const menu = useRef<HTMLDivElement>(null), phone = usePhone(); // on a phone the sheet closes itself (PhoneSheet)
  useLeaving(menu, open && !phone);
  const ME = 'account';
  useBackCloses(open && !phone, () => setOpen(false));
  // Only one menu at the top is open at a time: opening one closes the other.
  useEffect(() => {
    if (!open) return;
    window.dispatchEvent(new CustomEvent('top-menu', { detail: ME }));
    const other = (e: Event) => (e as CustomEvent).detail !== ME && setOpen(false);
    window.addEventListener('top-menu', other);
    return () => window.removeEventListener('top-menu', other);
  }, [open]);
  useEffect(() => {
    if (!open || phone) return;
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
  }, [open, phone]);
  if (!user) return null;

  return (
    <div className="account-anchor" ref={ref}>
        <button className="avatar" aria-label="Account" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          {profile?.avatar ? <Avatar k={profile.avatar} size={32} /> : user?.photoURL ? <img src={user.photoURL} alt="" referrerPolicy="no-referrer" /> : initials(name || user.email || '')}
          {isTeacher && mine && <span className={'pz pz-' + dot} aria-hidden="true" />}
        </button>
        {open && (
          <AccountPanel box={menu} className="account-menu" onClose={() => setOpen(false)}>
            {/* You: your name, address and picture, which open in Settings. */}
            <Link role="menuitem" className="menu-link menu-you" to="/settings#set-group-you" onClick={() => setOpen(false)}>
              <span className="menu-face" aria-hidden="true">{profile?.avatar ? <Avatar k={profile.avatar} size={40} /> : user?.photoURL ? <img src={user.photoURL} alt="" referrerPolicy="no-referrer" /> : initials(name || user.email || '')}</span>
              <span>
                <strong>{name || 'Add your name'}</strong>
                <span className="hint">{learnerAcct ? 'Learner' : user?.email}</span>
              </span>
            </Link>
            {isTeacher && (
              <div className="menu-status" role="group" aria-label="Your status">
                <button type="button" role="menuitem" className="menu-link" aria-expanded={choosing} onClick={() => setChoosing((v) => !v)}>
                  <StatusDot k={set} dot={dot} />
                  Status
                  <span className="menu-now">{STATUS_SETS.find((o) => o.k === set)?.label}</span>
                  <Chevron open={choosing} />
                </button>
                {choosing && STATUS_SETS.map((o) => (
                  <button key={o.k} type="button" role="menuitemradio" aria-checked={set === o.k} className={'menu-link menu-set' + (set === o.k ? ' on' : '')} onClick={() => { setMyStatus(o.k); setChoosing(false); }}>
                    <StatusDot k={o.k} />
                    <span>{o.label}<span className="hint">{o.hint}</span></span>
                    {set === o.k && <UiIcon name="check" size={15} />}
                  </button>
                ))}
              </div>
            )}
            {week.list.length > 0 && (
              <Link role="menuitem" className="menu-link menu-week" to="/settings#set-group-plan" onClick={() => setOpen(false)}>
                <WeekBars {...week} />
              </Link>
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
            {reading && <TextSizePanel inline more={<Link role="menuitem" className="menu-link" to="/settings#set-text-size-and-reading" onClick={() => setOpen(false)}>More in Settings</Link>} />}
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
            {isTeacher && !isProxyTab() && (
              <button type="button" role="menuitem" className="menu-link" onClick={() => { setOpen(false); openProblem(); }}>
                <UiIcon name="flag" size={15} />
                Report a problem
              </button>
            )}
            <button role="menuitem" onClick={async () => { await signOutNow(); navigate('/', { replace: true }); }} className="menu-link">
              <UiIcon name="signOut" size={15} />
              Sign out
            </button>
            {/* Everything in a menu is a menu item, the small links too. */}
            <span className="menu-legal" role="group" aria-label={isTeacher ? 'Contact, privacy and terms' : 'Privacy and terms'}>
              {isTeacher && <><Link role="menuitem" to="/contact">Contact us</Link> · </>}<Link role="menuitem" to="/privacy">Privacy</Link> · <Link role="menuitem" to="/terms">Terms</Link>
            </span>
          </AccountPanel>
        )}
      {installing && <AppSetupDialog onClose={() => setInstalling(false)} />}
    </div>
  );
}

// Top left, one way everywhere: the app's icon, then a small line with the way here above this place's
// name. The icon goes up one step, to the last place in the small line; Home shows ELT Suite's mark.
export function AppMark({ title, path, file, app: appKey, note, menus, beside, look, kicker, onUp, heading }: Here) {
  const { pathname, state } = useLocation();
  // The tab shows the app's icon, as the page does.
  useEffect(() => {
    const a = appAt(pathname);
    setAppFavicon(a ? { color: a.color, icon: a.icon } : null);
  }, [pathname]);
  const { user, profile } = useAuth();
  const app = hereApp(pathname, appKey);
  // Learners and visitors, who have no apps, see ELT Suite's own mark and go home. Settings and the notebook are
  // not in the app list, so they get a tile in the same style.
  const learner = !user || profile?.role === 'learner';
  const home = pathname === '/';
  const listed = !!app.k && SUITE_APPS.some((a) => a.k === app.k);
  // A file opened from somewhere says so (“from” in the link's state); otherwise its app's start.
  const from = (state as { from?: Crumb } | null)?.from;
  const way: Crumb[] = learner ? [] : path ?? (home || pathname === app.to.split('?')[0] || (title ?? app.name) === app.name ? [] : [{ label: app.name, to: app.to }]);
  const trail = from && file && !learner ? [from] : way;
  const up: Crumb = trail.length ? trail[trail.length - 1] : { label: 'Home', to: '/' };
  const name = title ?? (home ? 'Home' : app.name);
  const icon = learner || !app.k || home ? <Mark size={28} /> : look ? <IconTile icon={look.icon} colour={look.colour} size={28} /> : listed ? <AppLogo k={app.k} size={28} /> : <span className="app-logo" style={{ width: 28, height: 28 }} aria-hidden="true"><UiIcon name={TILE_ICON[app.k] ?? 'suite'} size={14} /></span>;
  const back = !home && !learner;
  // The bar takes the app's colour (src/identity.css): a light tint, its lines a little deeper, and the
  // main button and open items in the deep shade, which white text on it reads against at 4.5:1.
  useAppColour(learner ? null : look?.colour ?? app.color);
  const mark = useRef<HTMLDivElement>(null);
  useMenusFit(mark, menus !== undefined);
  // On a phone every open place (a class, a lesson, a file; for a learner, a file) has the thin arrow up one step, and
  // the name of where it goes above its own. An app's start keeps its icon.
  const handheld = usePhone() && !!user && !home && (!!file || (!learner && trail.length > 0));
  return (<>
    <div ref={mark} className={'suite-mark' + (home ? ' is-home' : '') + (menus !== undefined ? ' has-menus' : '')} style={user ? { ['--app' as string]: look?.colour ?? app.color } : undefined}>
      {handheld ? onUp ? <PhoneBack label={up.label} onClick={onUp} /> : <PhoneBack label={up.label} to={up.to} state={learner ? undefined : up.state} /> : <Link to={learner ? '/' : up.to} state={learner ? undefined : up.state} className={'suite-icon' + (back ? ' can-back' : '')} aria-label={home || learner ? 'ELT Suite Home' : `Back to ${up.label}`} data-tip={home ? 'Home' : learner ? 'Home' : `Back to ${up.label}`}>
        {icon}
        {back && <span className="suite-back" aria-hidden="true"><UiIcon name="back" size={16} /></span>}
      </Link>}
      {menus !== undefined ? (
        <span className="suite-names">
          {handheld && <span className="suite-up">{up.label}</span>}
          <span className="suite-line">
            <b className="suite-title" {...(heading ? { role: 'heading', 'aria-level': 1 } : {})}>{name}</b>
            {beside}
            {note && <span className="suite-note">{note}</span>}
          </span>
        </span>
      ) : <span className="suite-names">
        {handheld ? <span className="suite-path">{kicker ?? <span className="suite-k">{up.label}</span>}{note && <span className="suite-note">{note}</span>}</span> : <nav className="suite-path" aria-label="Breadcrumb">
          {kicker ?? (trail.length ? trail.map((c, i) => (
            <Fragment key={c.to + i}>
              {i > 0 && <span className="suite-sep" aria-hidden="true">·</span>}
              <Link to={c.to} state={c.state}>{c.label}</Link>
            </Fragment>
          )) : home ? <span className="suite-k">ELT Suite</span> : <Link className="suite-k" to="/">ELT Suite</Link>)}
          {note && <span className="suite-note">{note}</span>}
        </nav>}
        <b className="suite-title" {...(heading ? { role: 'heading', 'aria-level': 1 } : {})}>{name}</b>
      </span>}
    </div>
    {/* A file's menus (File, Edit, View…) are a row of their own under the title row, across the bar. */}
    {menus !== undefined && <div className="suite-menu-row suite-menus">{menus}</div>}
  </>);
}

// Do a file's menus fit under its name, beside the buttons at the right? Where they don't (a narrow window,
// several people in the document), the bar gives them a line of their own (data-top-tall, src/identity.css).
function useMenusFit(mark: RefObject<HTMLDivElement>, on: boolean) {
  useLayoutEffect(() => {
    const bar = mark.current?.parentElement, row = bar?.querySelector<HTMLElement>(':scope > .suite-menu-row');
    if (!on || !bar || !row) return;
    const root = document.documentElement;
    const lefts = (el: Element): number[] => {
      if (el === mark.current || el === row) return [];
      const r = el.getBoundingClientRect();
      if (getComputedStyle(el).display === 'contents') return [...el.children].flatMap(lefts);
      return r.width > 0 && r.height > 0 ? [r.left] : [];
    };
    const fit = () => {
      const menu = row.querySelector<HTMLElement>('.document-menubar');
      if (!menu || !bar.offsetWidth) return;
      const last = menu.lastElementChild?.getBoundingClientRect(), first = menu.firstElementChild?.getBoundingClientRect();
      const width = last && first ? last.right - first.left : 0;
      const end = bar.getBoundingClientRect().left + 52 + width + 12;
      root.toggleAttribute('data-top-tall', end > Math.min(...[...bar.children].flatMap(lefts), Infinity));
    };
    const ro = new ResizeObserver(fit), mo = new MutationObserver(fit);
    ro.observe(bar);
    mo.observe(bar, { childList: true, subtree: true });
    fit();
    return () => { ro.disconnect(); mo.disconnect(); root.removeAttribute('data-top-tall'); };
  }, [mark, on]);
}

/** The colour of the windows opened from a place without the coloured bar (the Media Editor's dark workspace). */
export function useWindowColour(color: string) {
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--win-c', color);
    root.style.setProperty('--win-deep', strongAccent(color));
    return () => {
      root.style.removeProperty('--win-c');
      root.style.removeProperty('--win-deep');
    };
  }, [color]);
}

// The app's colour for the bar and the start page's side list, on the page root so both can use it.
// Learners, who have no apps, keep the plain bar.
export function useAppColour(color: string | null) {
  // Every app's tools bar at the same strength.
  useLayoutEffect(() => (color ? wearAppColour(color) : undefined), [color]);
}
