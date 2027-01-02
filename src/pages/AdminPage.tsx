import { PageFrame } from '../components/PageFrame';
import { NSelect } from '../components/Select';
import { pageScroller, scrollPageTo } from '../lib/pageScroll';
import { usePhone } from '../lib/useMedia';
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { Link, useNavigationType, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { TopBar, type Crumb } from '../components/TopBar';
import { UiIcon } from '../components/UiIcon';
import { Chevron } from '../components/Chevron';
import { Loader } from '../components/Loader';
import { Select } from '../components/Select';
import { OrgOverview, SuperOverview } from './AdminOverview';
import { libName, useSuper, logOrg, useAccounts, useAllClasses, useAllInvites, useDrive, useOrgAccounts, useOrgClasses, useOrgInvites, useOrgLog, useOrgPictures, useOrgs, useTeachers, type Org } from '../lib/admin';
import { useInvitationRequests } from '../lib/invitationRequests';
import { WAIT_DAYS } from './admin/attention';
import { useOpenErrors, useOpenProblems, useOpenReports } from './admin/openReports';
import { daysSince, HqKicker, NotYours, plural } from './admin/ui';
import type { OrgData, Go, SuperData } from './admin/types';
import './admin.css';
import './control.css';
import './admin-plain.css';
import './admin-phone.css';


// The overview opens with the app. Load the deeper admin tools only when selected.
const SuperUsage = lazy(() => import('./admin/Usage').then((m) => ({ default: m.SuperUsage })));
const OrgAdmins = lazy(() => import('./admin/OrgPeople').then((m) => ({ default: m.OrgAdmins })));
const OrgInvites = lazy(() => import('./admin/OrgPeople').then((m) => ({ default: m.OrgInvites })));
const OrgTeachers = lazy(() => import('./admin/OrgPeople').then((m) => ({ default: m.OrgTeachers })));
const OrgClasses = lazy(() => import('./admin/OrgClasses').then((m) => ({ default: m.OrgClasses })));
const OrgBrand = lazy(() => import('./admin/OrgSettings').then((m) => ({ default: m.OrgBrand })));
const OrgRules = lazy(() => import('./admin/OrgSettings').then((m) => ({ default: m.OrgRules })));
const OrgSpace = lazy(() => import('./admin/OrgSettings').then((m) => ({ default: m.OrgSpace })));
const OrgDrives = lazy(() => import('./admin/OrgLibrary').then((m) => ({ default: m.OrgDrives })));
const OrgForms = lazy(() => import('./admin/OrgLibrary').then((m) => ({ default: m.OrgForms })));
const OrgActivity = lazy(() => import('./admin/OrgActivity').then((m) => ({ default: m.OrgActivity })));
const Emails = lazy(() => import('./admin/Emails').then((m) => ({ default: m.Emails })));
const Problems = lazy(() => import('./admin/Problems').then((m) => ({ default: m.Problems })));
const Errors = lazy(() => import('./admin/Errors').then((m) => ({ default: m.Errors })));
const SchwaQuestions = lazy(() => import('./admin/SchwaQuestions').then((m) => ({ default: m.SchwaQuestions })));
const SuperApps = lazy(() => import('./admin/Super').then((m) => ({ default: m.SuperApps })));
const SuperDefaults = lazy(() => import('./admin/Super').then((m) => ({ default: m.SuperDefaults })));
const SuperOrgs = lazy(() => import('./admin/Super').then((m) => ({ default: m.SuperOrgs })));
const SuperTeachers = lazy(() => import('./admin/Super').then((m) => ({ default: m.SuperTeachers })));
const VideoUse = lazy(() => import('./admin/VideoUse').then((m) => ({ default: m.VideoUse })));
const AiCosts = lazy(() => import('./admin/AiCosts').then((m) => ({ default: m.AiCosts })));
const AiRoutingLab = lazy(() => import('./admin/AiRoutingLab').then((m) => ({ default: m.AiRoutingLab })));
const Payments = lazy(() => import('./admin/Payments').then((m) => ({ default: m.Payments })));
const StockKeys = lazy(() => import('./admin/StockKeys').then((m) => ({ default: m.StockKeys })));
const SuperAi = lazy(() => import('./admin/SuperAi').then((m) => ({ default: m.SuperAi })));
const SuperAdmins = lazy(() => import('./admin/SuperAdmins').then((m) => ({ default: m.SuperAdmins })));
const InviteCodes = lazy(() => import('./admin/InviteCodes').then((m) => ({ default: m.InviteCodes })));
const Reports = lazy(() => import('./admin/Reports').then((m) => ({ default: m.Reports })));
const WordList = lazy(() => import('./admin/WordList').then((m) => ({ default: m.WordList })));
const BrandKit = lazy(() => import('./admin/BrandKit').then((m) => ({ default: m.BrandKit })));

// Super Admin (/admin) is for super admins (the owner, and whoever they make one): every teacher,
// organisation and switch.
// Organisation admin (/org-admin) is for an organisation's admins: their organisation only.
// Where you are lives in the address (?org=…&tab=…), so every page can be linked to and Back works.
// On a phone the address without a tab is the list of the pages, and each page has its own name in the bar and Back to
// that list. The overview is one of them there (?tab=overview).

type NavItem = { k: string; label: string; icon: string; n?: number; badge?: number; keys?: string };
const OLD: Record<string, string> = { drives: 'library' };

export function AdminPage({ mode = 'super' }: { mode?: 'super' | 'org' }) {
  const { user } = useAuth();
  const isSuper = useSuper();
  const isOwner = isSuper === true;
  const owner = mode === 'super' && isOwner;
  const orgs = useOrgs(owner, user?.email);
  const [params, setParams] = useSearchParams();
  const rawTab = params.get('tab') || 'overview';
  const tab = OLD[rawTab] ?? rawTab;
  const orgId = params.get('org') || (!owner && orgs?.length ? orgs[0].id : '');
  const org = orgs?.find((o) => o.id === orgId) ?? null;
  const go: Go = useCallback(
    (to) => {
      const n = new URLSearchParams();
      const o = to.org === undefined ? orgId : to.org;
      if (o && (owner || (orgs?.length ?? 0) > 1 || to.org)) n.set('org', o);
      if (to.tab && to.tab !== 'overview') n.set('tab', to.tab);
      for (const [k, v] of Object.entries(to)) if (!['org', 'tab', 'replace'].includes(k) && v) n.set(k, String(v));
      setParams(n, { replace: !!to.replace });
    },
    [orgId, owner, orgs?.length, setParams],
  );
  const mainRef = useRef<HTMLElement>(null);
  // A new page starts at its top. On a phone, Back finds a list where it was left.
  const phone = usePhone(), start = phone && !params.get('tab'), place = [start ? '' : tab, orgId, params.get('c')].join(), came = useNavigationType(), left = useRef(new Map<string, number>());
  useEffect(() => scrollPageTo(phone && came === 'POP' ? left.current.get(place) ?? 0 : 0), [place]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    if (!phone) return;
    const keep = (e: Event) => { if (e.target === pageScroller() || e.target === document) left.current.set(place, pageScroller().scrollTop); };
    document.addEventListener('scroll', keep, true);
    return () => document.removeEventListener('scroll', keep, true);
  }, [phone, place]);

  if (user && isSuper === null) return <Loader full label={mode === 'super' ? 'Opening Super Admin' : 'Opening Organisation admin'} />;
  if (user && mode === 'super' && !isOwner)
    return (
      <Frame>
        <NotYours title="Super Admin is only for the super admins of ELT Suite" text="You can run your own organisation from Organisation admin, if you’re one of its admins." />
      </Frame>
    );
  if (!user) return <Loader full label={mode === 'super' ? 'Opening Super Admin' : 'Opening Organisation admin'} />;
  // The owner can use the admin navigation while the organisation list arrives.
  if (owner && orgs === null) return <SuperArea orgs={null} start={start} tab={tab} params={params} go={go} mainRef={mainRef} />;
  if (orgs === null) return <Loader full label="Opening Organisation admin" />;
  if (!owner && !orgs.length)
    return (
      <Frame>
        <NotYours title="Organisation admin is for an organisation’s admins" text="Ask the person who runs your organisation in ELT Suite to add you as an admin." />
      </Frame>
    );
  if (org) return <OrgArea key={org.id} org={org} orgs={orgs} owner={owner} start={start} tab={tab} params={params} go={go} mainRef={mainRef} />;
  // Super Admin's pages are only for super admins: an admin who opens another organisation's address is told so.
  if (!owner)
    return (
      <Frame>
        <NotYours title="You’re not an admin of this organisation" text="The link may be old, or meant for another organisation. You can open your own organisation from here." to="/org-admin" go={`Open ${orgs[0].name}`} />
      </Frame>
    );
  return <SuperArea orgs={orgs} start={start} tab={tab} params={params} go={go} mainRef={mainRef} />;
}

// On a phone a press anywhere on a setting's row turns its switch, whatever window the row is in.
const pressRow = (e: MouseEvent) => {
  const t = e.target as Element, on = t.closest('.hq-set, .hq-supers li')?.querySelectorAll<HTMLButtonElement>('[role=switch]');
  if (on?.length === 1 && !t.closest('button, a, input, select, textarea, label, summary')) on[0].click();
};
function Frame({ children, title, path }: { children: ReactNode; /** On a phone: this place's name, and the way here. */ title?: string; path?: Crumb[] }) {
  const phone = usePhone();
  return (
    <div className="shell" onClick={phone ? pressRow : undefined}>
      {phone && title ? <TopBar title={title} path={path} /> : <TopBar />}
      <PageFrame as="div" kind="plain">{children}</PageFrame>
    </div>
  );
}

function Nav({ label, items, groups, tab, go, top, start }: { /** On a phone: this is the whole screen, a row for each page. */ start?: boolean; label: string; items?: NavItem[]; groups: [string, NavItem[]][]; tab: string; go: Go; top?: ReactNode }) {
  const [find, setFind] = useState(''), navigate = useNavigate();
  const open = (k: string) => (start ? navigate({ search: hrefFor(k, true) }) : go({ tab: k }));
  const words = find.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const hit = (i: NavItem) => words.every((w) => (i.label + ' ' + (i.keys ?? '')).toLowerCase().includes(w));
  const all = [...(items ?? []), ...groups.flatMap(([, l]) => l)];
  const found = words.length ? all.filter(hit) : null;
  const link = (i: NavItem) => (
    <Link key={i.k} to={{ search: hrefFor(i.k, start) }} className={'hq-nav-i' + (!start && tab === i.k ? ' on' : '')} aria-current={!start && tab === i.k ? 'page' : undefined} onClick={(e) => { if (start) return; e.preventDefault(); setFind(''); go({ tab: i.k }); }}>
      <span className="hq-nav-ic" aria-hidden="true"><UiIcon name={i.icon} size={15} /></span>
      <span className="hq-nav-l">{i.label}</span>
      {i.badge ? (
        <span className="hq-nav-b">
          {i.badge}
          <span className="hq-sr"> waiting more than a week</span>
        </span>
      ) : i.n !== undefined ? (
        <span className="hq-nav-n">{i.n}</span>
      ) : null}
      {start && <Chevron side size={12} />}
    </Link>
  );
  const ref = useRef<HTMLElement>(null);
  // On a phone the menu is a row that scrolls: keep the page you are on in view.
  useEffect(() => {
    const nav = ref.current;
    const on = nav?.querySelector<HTMLElement>('.hq-nav-i.on');
    if (nav && on && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = Math.max(0, on.offsetLeft - 24);
  }, [tab]);
  return (
    <aside className={'hq-side' + (start ? ' is-start' : '')}>
      {top}
      <label className="hq-jump">
        <UiIcon name="search" size={15} />
        <input value={find} onChange={(e) => setFind(e.target.value)} placeholder={start ? 'Find a page' : 'Jump to…'} enterKeyHint={start ? 'go' : undefined} aria-label={`Jump to a page in ${label}`} onKeyDown={(e) => { if (e.key === 'Escape') setFind(''); if (e.key === 'Enter' && found?.[0]) { setFind(''); open(found[0].k); } }} />
        {find && <button type="button" onClick={() => setFind('')} aria-label="Clear"><UiIcon name="close" size={13} /></button>}
      </label>
      <label className="hq-mobile-nav"><NSelect aria-label="Admin section" value={tab} onChange={e=>go({tab:e.target.value})}>{items?.map(i=><option key={i.k} value={i.k}>{i.label}</option>)}{groups.map(([g,list])=>g?<optgroup key={g} label={g}>{list.map(i=><option key={i.k} value={i.k}>{i.label}</option>)}</optgroup>:list.map(i=><option key={i.k} value={i.k}>{i.label}</option>))}</NSelect></label>
      <nav className="hq-nav" aria-label={label} ref={ref}>
        {found ? (
          found.length ? <div className="hq-nav-g">{found.map(link)}</div> : <p className="hq-nav-none">No page called “{find.trim()}”.</p>
        ) : (
          <>
            {items?.map(link)}
            {groups.map(([g, list]) => (
              <div key={g || 'main'} className="hq-nav-g">
                {g && <span className="hq-nav-h">{g}</span>}
                {list.map(link)}
              </div>
            ))}
          </>
        )}
      </nav>
    </aside>
  );
}
// The address a menu item goes to, for opening it in a new tab.
const hrefFor = (tab: string, always = false) => {
  const p = new URLSearchParams(window.location.search);
  const o = p.get('org');
  const n = new URLSearchParams();
  if (o) n.set('org', o);
  if (always || tab !== 'overview') n.set('tab', tab);
  const s = n.toString();
  return s ? '?' + s : '';
};

// ------------------------------------------------------------------ the whole of ELT Suite
function SuperArea({ orgs, start, tab, params, go, mainRef }: { orgs: Org[] | null; start: boolean; tab: string; params: URLSearchParams; go: Go; mainRef: React.RefObject<HTMLElement> }) {
  const teachers = useTeachers(true);
  const accounts = useAccounts(true);
  const classes = useAllClasses(true);
  const invites = useAllInvites(true);
  const asking = (useInvitationRequests(true) ?? []).filter((r) => !r.invited);
  const reports = useOpenReports(), errors = useOpenErrors(), problems = useOpenProblems();
  const d: SuperData = { asking, teachers: teachers ?? [], accounts, orgs: orgs ?? [], classes: classes ?? [], invites, loading: orgs === null || teachers === null || classes === null };
  const items: NavItem[] = [
    { k: 'overview', label: 'Overview', icon: 'home', keys: 'home start dashboard worth a look' },
    { k: 'activity', label: 'Activity', icon: 'timer', keys: 'usage sign-ins logins recent' },
    { k: 'teachers', label: 'Teachers', icon: 'person', n: teachers?.length, keys: 'accounts people plans pause space trainers' },
    { k: 'orgs', label: 'Organisations', icon: 'groups', n: orgs?.length, keys: 'schools org institutions' },
    { k: 'codes', label: 'Invitations', icon: 'link', n: asking.length || undefined, keys: 'invite join sign up' },
    { k: 'reports', label: 'Reports', icon: 'flag', n: reports || undefined, keys: 'report message block rude words filter safety safeguarding' },
    { k: 'errors', label: 'Errors', icon: 'info', n: errors || undefined, keys: 'broken faults bugs crash alerts something went wrong' },
    { k: 'problems', label: 'Problems from teachers', icon: 'message', n: problems || undefined, keys: 'report a problem teachers told us feedback help support' },
    { k: 'supers', label: 'Super admins', icon: 'lock', keys: 'owner access admins' },
    { k: 'ai', label: 'AI usage and access', icon: 'board', keys: 'allowance weekly percent credits who can use ai' },
    { k: 'ai-costs', label: 'AI costs', icon: 'poll', keys: 'money spend price budget' },
    { k: 'ai-routing', label: 'AI models', icon: 'sync', keys: 'routing lab models providers keys compare' },
    { k: 'ai-keys', label: 'AI keys', icon: 'key', keys: 'api key keys claude anthropic openai chatgpt google gemini elevenlabs deepseek runway microsoft azure speech region pronunciation providers' },
    { k: 'apps', label: 'Apps', icon: 'suite', keys: 'features switch on off product rooms video call groups lesson' },
    { k: 'video-use', label: 'Use of video', icon: 'video', keys: 'calls daily cost minutes group one-to-one hours lessons money' },
    { k: 'emails', label: 'Emails', icon: 'mail', keys: 'email templates words invitation password reset announcement subject chips edit' },
    { k: 'schwa', label: 'Questions for Schwa', icon: 'help', keys: 'help answers tips no answer asked' },
    { k: 'defaults', label: 'Sounds for everyone', icon: 'music', keys: 'voices samples sound effects studio minutes' },
    { k: 'keys', label: 'Keys', icon: 'key', keys: 'gif gifs giphy stock pictures videos keys api pexels pixabay safe search' },
    { k: 'payments', label: 'Payments', icon: 'bank', keys: 'paddle money subscriptions prices sandbox live webhook plans' },
    { k: 'brand', label: 'Brand kit', icon: 'picture', keys: 'logo colours fonts' },
  ];
  const groupKeys: [string,string[]][] = [['People and access',['teachers','orgs','codes','reports','supers']],['AI',['ai','ai-costs','ai-routing','ai-keys']],['Product',['errors','problems','emails','apps','video-use','schwa','defaults','keys','payments','brand']]];
  const groups: [string,NavItem[]][] = groupKeys.map(([label,keys])=>[label,keys.map(k=>items.find(i=>i.k===k)!)]);
  // ?tab=stock is Keys with its stock part open.
  const known = tab === 'stock' ? 'keys' : items.some((i) => i.k === tab) ? tab : 'overview';
  const phone = usePhone();
  return (
    <Frame title={start ? undefined : items.find((i) => i.k === known)?.label} path={[{ label: 'Super Admin', to: '/admin' }]}>
      <div className="hq">
        {(start || !phone) && <Nav
          start={start}
          label="Super Admin"
          items={items.filter(i=>i.k==='overview'||i.k==='activity')}
          groups={groups}
          tab={known}
          go={go}
          top={
            <>
              {!phone && orgs && orgs.length > 0 && <div className="hq-side-switch"><label className="hq-nav-h">Open an organisation</label><Select value="" options={[{v:'',label:'Open an organisation…'},...orgs.map(o=>({v:o.id,label:o.name}))]} onChange={v=>v&&go({org:v,tab:'overview'})} label="Open an organisation" search /></div>}

            </>
          }
        />}
        {!start && <main className="hq-main" ref={mainRef}>
          <HqKicker.Provider value={known === 'overview' ? '' : groupKeys.find(([, k]) => k.includes(known))?.[0] ?? ''}>
          <Suspense fallback={<Loader label="Opening this section" />}>
          {orgs === null ? <div className="hq-page"><h1 className="hq-title">Super Admin</h1><p role="status">Opening your organisations…</p></div> : known === 'overview' && <SuperOverview d={d} go={go} />}
          {orgs !== null && <>
          {known === 'teachers' && <SuperTeachers d={d} go={go} params={params} />}
          {known === 'codes' && <InviteCodes orgs={orgs} />}
          {known === 'reports' && <Reports orgs={d.orgs} wordsToo={(count) => <WordList count={count} />} />}
          {known === 'orgs' && <SuperOrgs d={d} go={go} params={params} />}
          {known === 'ai-costs' && <AiCosts />}
          {known === 'video-use' && <VideoUse teachers={teachers ?? []} />}
          {(known === 'ai-routing' || known === 'ai-keys') && <AiRoutingLab atKeys={known === 'ai-keys'} />}
          {known === 'keys' && <StockKeys open={tab === 'stock'} onOpen={(v) => go({ tab: v ? 'stock' : 'keys', replace: true })} />}
          {known === 'payments' && <Payments teachers={teachers ?? []} go={go} />}
          {known === 'ai' && <SuperAi key={params.get('t') ?? ''} who={params.get('t') ?? ''} teachers={teachers ?? []} accounts={accounts} loading={teachers === null} />}
          {known === 'apps' && <SuperApps d={d} />}
          {known === 'errors' && <Errors go={go} open={params.get('e') ?? ''} />}
          {known === 'problems' && <Problems go={go} open={params.get('p') ?? ''} />}
          {known === 'emails' && <Emails />}
          {known === 'schwa' && <SchwaQuestions />}
          {known === 'defaults' && <SuperDefaults />}
          {known === 'activity' && <SuperUsage teachers={teachers ?? []} />}
          {known === 'supers' && <SuperAdmins d={d} />}
          {known === 'brand' && <BrandKit />}
          </>}
          </Suspense>
          </HqKicker.Provider>
        </main>}
      </div>
    </Frame>
  );
}

// ------------------------------------------------------------------ one organisation
function OrgArea({ org, orgs, owner, start, tab, params, go, mainRef }: { org: Org; orgs: Org[]; owner: boolean; start: boolean; tab: string; params: URLSearchParams; go: Go; mainRef: React.RefObject<HTMLElement> }) {
  const { user, profile } = useAuth();
  const classes = useOrgClasses(org);
  const accounts = useOrgAccounts(org);
  const invites = useOrgInvites(org);
  const log = useOrgLog(org);
  const folders = useDrive(org);
  const pics = useOrgPictures(org);
  // The owner, inside an organisation, also sees every teacher, to add one who has an account.
  const allTeachers = useTeachers(owner);
  const allAccounts = useAccounts(owner);
  const me = { uid: user?.uid ?? '', name: profile?.displayName || user?.displayName || user?.email || 'An admin' };
  const note = useCallback((what: string, detail = '') => void logOrg(org.id, me, what, detail), [org.id, me.uid, me.name]); // eslint-disable-line react-hooks/exhaustive-deps
  const d: OrgData = { org, orgs, owner, classes: classes ?? [], accounts, invites, log: log ?? [], folders: folders ?? [], pics, me, note, allTeachers: allTeachers ?? [], allAccounts, loading: classes === null };
  const active = (classes ?? []).filter((c) => c.status === 'active');
  const waiting = invites.filter((i) => i.status === 'pending');
  const old = waiting.filter((i) => daysSince(i.at) >= WAIT_DAYS).length;
  const reports = useOpenReports(org.id);
  const groups: [string, NavItem[]][] = [
    [
      '',
      [
        { k: 'overview', label: 'Overview', icon: 'home', keys: 'home start worth a look getting ready' },
        { k: 'activity', label: 'Activity', icon: 'bell', keys: 'log history changes recent' },
      ],
    ],
    [
      'People',
      [
        { k: 'teachers', label: 'Teachers', icon: 'person', n: Object.keys(org.teachers).length, keys: 'people staff space trainers tags' },
        { k: 'invites', label: 'Invitations', icon: 'message', n: waiting.length, badge: old, keys: 'invite codes join email' },
        { k: 'reports', label: 'Reports', icon: 'flag', n: reports || undefined, keys: 'report message block rude safety safeguarding' },
        { k: 'admins', label: 'Admins', icon: 'lock', n: org.adminEmails.length, keys: 'access run manage' },
      ],
    ],
    [
      'Teaching',
      [
        { k: 'classes', label: 'Classes', icon: 'classes', n: active.length, keys: 'learners levels groups' },
        { k: 'library', label: libName(org), icon: 'folder', keys: 'library shared folders files drive resources' },
        ...(org.allow?.trainers ? [{ k: 'forms', label: 'Training forms', icon: 'task', n: Object.keys(org.ttForms ?? {}).length }] : []),
      ],
    ],
    [
      'Your organisation',
      [
        { k: 'rules', label: 'Rules', icon: 'settings', keys: 'policy settings privacy emails names levels links ai' },
        { k: 'brand', label: 'Branding', icon: 'picture', keys: 'logo brand' },
        { k: 'space', label: 'Plan and limits', icon: 'archive', keys: 'space storage gb limits minutes calls' },
      ],
    ],
  ];
  // Invitation codes are part of Invitations now; old links still open them.
  const known = tab === 'codes' ? 'invites' : groups.some(([, l]) => l.some((i) => i.k === tab)) ? tab : 'overview';
  // On a phone: the organisation's pages, one of them, and one class over its Classes.
  const phone = usePhone(), base = owner ? '/admin' : '/org-admin', query = owner || orgs.length > 1 ? `?org=${org.id}` : '';
  const cls = known === 'classes' ? d.classes.find((c) => c.id === params.get('c')) : undefined, page = groups.flatMap(([, l]) => l).find((i) => i.k === known)?.label ?? '';
  const way: Crumb[] = [...(owner ? [{ label: 'Super Admin', to: '/admin' }, { label: 'Organisations', to: '/admin?tab=orgs' }] : []), ...(start ? [] : [{ label: org.name, to: base + query }]), ...(cls ? [{ label: 'Classes', to: `${base}${query ? query + '&' : '?'}tab=classes${params.get('f') ? '&f=' + params.get('f') : ''}` }] : [])];
  return (
    <Frame title={start ? org.name : cls?.name ?? page} path={way}>
      <div className="hq">
        {(start || !phone) && <Nav
          start={start}
          label={`${org.name} admin`}
          groups={groups}
          tab={known}
          go={go}
          top={
            <>
              {owner && !phone && (
                <Link to={{ search: '' }} className="hq-back" onClick={(e) => (e.preventDefault(), go({ org: '', tab: 'orgs' }))}>
                  <Chevron side size={12} className="hq-back-chev" /> Super Admin
                </Link>
              )}
              {!phone && <div className="hq-side-id">
                {org.brand?.logo ? <img className="hq-side-logo" src={org.brand.logo} alt="" /> : <span className="hq-side-mark org" aria-hidden="true">{org.name.slice(0, 1)}</span>}
                <span>
                  <b title={org.name}>{org.name}</b>
                  <span>{plural(Object.keys(org.teachers).length, 'teacher')}</span>
                </span>
              </div>}
              {!owner && orgs.length > 1 && (
                <div className="hq-side-switch">
                  <Select value={org.id} options={orgs.map((o) => ({ v: o.id, label: o.name }))} onChange={(v) => go({ org: v, tab: 'overview' })} label="Organisation" />
                </div>
              )}
            </>
          }
        />}
        {!start && <main className="hq-main" ref={mainRef}>
          <HqKicker.Provider value={known === 'overview' ? '' : groups.find(([, l]) => l.some((i) => i.k === known))?.[0] ?? ''}>
          <Suspense fallback={<Loader label="Opening this section" />}>
          {known === 'overview' && <OrgOverview d={d} go={go} />}
          {known === 'activity' && <OrgActivity d={d} params={params} go={go} />}
          {known === 'teachers' && <OrgTeachers d={d} params={params} go={go} />}
          {known === 'invites' && <OrgInvites d={d} params={params} go={go} />}
          {known === 'reports' && <Reports org={{ id: org.id, name: org.name }} />}
          {known === 'admins' && <OrgAdmins d={d} />}
          {known === 'classes' && <OrgClasses d={d} params={params} go={go} />}
          {known === 'library' && <OrgDrives d={d} />}
          {known === 'forms' && <OrgForms d={d} />}
          {known === 'rules' && <OrgRules d={d} />}
          {known === 'brand' && <OrgBrand d={d} />}
          {known === 'space' && <OrgSpace d={d} go={go} />}
          </Suspense>
          </HqKicker.Provider>
        </main>}
      </div>
    </Frame>
  );
}
