import '../icons.css';
import { APP_COLOURS, TOOL_COLOURS, iconMarkup, tabIcon, type IconName } from './suiteIcons';
import { useAuth } from '../lib/auth';
import { useSuper, useAppOn, useOrgs } from '../lib/admin';

// The apps in the suite: one account, every app.
// only: 'learner' is not in a teacher's list; 'site' is in no list (People took over Colleagues, and
// Messages for teachers), but the public pages still show it by its name.
// Each app's shape and colour are in suiteIcons.ts, shared by the launcher, the top bar, the tab and sign-in.

type App = { k: string; icon: IconName; name: string; group: 'teach' | 'make' | 'share' | 'develop' | 'run' | 'tools'; about: string; to?: string; soon?: boolean; teacher?: boolean; only?: 'learner' | 'site'; needs?: string; color: string };

// Home has its own colour, used by the top bar's mark on the home page too.
export const HOME_COLOR = APP_COLOURS.home;
// Settings has a bar but isn't in the app list.
export const SETTINGS_COLOR = '#6b6560';
const APPS: App[] = [
  { k: 'home', icon: 'home', group: 'teach', name: 'Home', about: 'Your day at a glance', to: '/', color: HOME_COLOR },
  { k: 'classes', icon: 'classes', group: 'teach', name: 'Classes', about: 'Classes, lessons and live teaching', to: '/classes', teacher: true, color: APP_COLOURS.classes },
  { k: 'files', icon: 'files', group: 'make', name: 'My Files', about: 'Your library, lessons, documents, flashcards and reading', to: '/my-files', teacher: true, color: APP_COLOURS.files },
  { k: 'resourcehub', icon: 'resourcehub', group: 'develop', name: 'Resource Hub', about: 'Curated teaching activities and printable resources', to: '/resource-hub', teacher: true, color: APP_COLOURS.resourcehub },
  { k: 'minigames', icon: 'minigames', group: 'develop', name: 'Minigames', about: 'Short games made from your own words and clues', to: '/minigames', teacher: true, color: APP_COLOURS.minigames },
  { k: 'lessons', icon: 'lessons', group: 'teach', name: 'Lessons', about: 'Every lesson you make, in your classes and on its own', to: '/lessons', teacher: true, color: APP_COLOURS.lessons },
  { k: 'collab', icon: 'collab', group: 'make', name: 'Collab', about: 'Documents written together, live', to: '/collab', teacher: true, color: APP_COLOURS.collab },
  { k: 'pdf', icon: 'pdf', group: 'make', name: 'PDF', about: 'PDFs to write on, alone or together', to: '/pdf', teacher: true, color: APP_COLOURS.pdf },
  { k: 'media', icon: 'media', group: 'make', name: 'Media Editor', about: 'Recordings and videos with scripts, for any lesson', to: '/media', teacher: true, color: APP_COLOURS.media },
  { k: 'people', icon: 'people', group: 'share', name: 'People', about: 'Your colleagues, your learners and your chats', to: '/people', teacher: true, color: APP_COLOURS.people },
  { k: 'messages', icon: 'messages', group: 'share', name: 'Messages', about: 'Chats with your teacher and classmates', to: '/people', only: 'learner', color: APP_COLOURS.people },
  { k: 'colleagues', icon: 'colleagues', group: 'share', name: 'Colleagues', about: 'The teachers you work with, and what you share', to: '/people?show=colleagues', teacher: true, only: 'site', color: '#4f6b7a' },
  { k: 'superadmin', icon: 'superadmin', group: 'run', name: 'Super Admin', about: 'Every teacher, organisation and app switch', to: '/admin', teacher: true, color: APP_COLOURS.superadmin },
  { k: 'orgadmin', icon: 'orgadmin', group: 'run', name: 'Organisation admin', about: 'Your organisation’s teachers, rules, branding and library', to: '/org-admin', teacher: true, color: APP_COLOURS.orgadmin },
  { k: 'timetable', icon: 'timetable', group: 'teach', name: 'Calendar', about: 'Your classes and meetings, your video rooms and calls', to: '/timetable', teacher: true, color: APP_COLOURS.timetable },
  // Extra tools: small tools for one job, under the apps in the grid. They are always there for teachers, with no switch
  // of their own; what they make is kept in My Files, so they go with it (`needs`).
  { k: 'flashcards', icon: 'flash', group: 'tools', name: 'Flashcards', about: 'Sets of cards to practise, print and play in class', to: '/flashcards', teacher: true, needs: 'files', color: TOOL_COLOURS.flashcards },
  { k: 'writing', icon: 'writefeedback', group: 'tools', name: 'Writing feedback', about: 'Set a writing task, then read what learners write', to: '/writing-feedback', teacher: true, needs: 'files', color: TOOL_COLOURS.writing },
  { k: 'maps', icon: 'mapmaker', group: 'tools', name: 'Map maker', about: 'Maps and plans for lessons and exam practice', to: '/map-maker', teacher: true, needs: 'files', color: TOOL_COLOURS.maps },
  { k: 'charts', icon: 'chartmaker', group: 'tools', name: 'Chart maker', about: 'Charts and tables from your own figures', to: '/chart-maker', teacher: true, needs: 'files', color: TOOL_COLOURS.charts },
  { k: 'talks', icon: 'aitalk', group: 'tools', name: 'AI conversation', about: 'Learners talk to an AI partner about a situation you choose', to: '/ai-conversation', teacher: true, needs: 'files', color: TOOL_COLOURS.talks },
  { k: 'pronunciation', icon: 'pronounce', group: 'tools', name: 'Pronunciation', about: 'Learners practise saying words, then record a sentence for you', to: '/pronunciation', teacher: true, needs: 'files', color: TOOL_COLOURS.pronunciation },
];
/** The switch an app goes by: an extra tool has none of its own. */
export const switchOf = (k: string) => APPS.find((a) => a.k === k)?.needs ?? k;
// For the sign-in page's picture of the suite.
export const SUITE_APPS: readonly Pick<App, 'k' | 'name' | 'about' | 'color' | 'icon' | 'to' | 'teacher' | 'only'>[] = APPS;

// A shape from suiteIcons.ts, in the tones of --app (src/icons.css).
export const Shape = ({ icon, size = '100%' }: { icon: IconName; size?: number | string }) => <svg className="si" viewBox="0 0 48 48" width={size} height={size} aria-hidden="true" dangerouslySetInnerHTML={{ __html: iconMarkup(icon) }} />;

// A shape on its pale tile. On a tiny tile it takes up more of it.
export function IconTile({ icon, colour, size = 30, className = '' }: { icon: IconName; colour: string; size?: number; className?: string }) {
  return <span className={('app-logo ' + className).trim()} style={{ width: size, height: size, ['--app' as string]: colour }} aria-hidden="true"><Shape icon={icon} size={size <= 24 ? '76%' : size < 48 ? '70%' : '62%'} /></span>;
}
// An app's own logo. Shown top left in the app, in the apps grid and in search.
export function AppLogo({ k, size = 30 }: { k: string; size?: number }) {
  const a = APPS.find((x) => x.k === k);
  return a ? <IconTile icon={a.icon} colour={a.color} size={size} /> : null;
}

// Teaching first, then the apps you make and keep materials in, then where ideas and games come from, then people.
// Running ELT Suite comes last.
const ORDER = ['home', 'classes', 'lessons', 'timetable', 'files', 'collab', 'pdf', 'media', 'resourcehub', 'minigames', 'people', 'messages', 'superadmin', 'orgadmin', 'flashcards', 'writing', 'maps', 'charts', 'talks', 'pronunciation'];
const rank = (k: string) => (ORDER.indexOf(k) + 1 || 99);

// Fetch an app's code as the pointer reaches its tile, before navigation starts.
// Route-level lazy loading still keeps apps out of the initial Home download.
const appModules: Record<string, () => Promise<unknown>> = {
  home: () => import('../pages/HomePage'),
  classes: () => import('../pages/TeacherHome'),
  timetable: () => import('../pages/TimetablePage'),
  lessons: () => import('../pages/AppFiles'),
  collab: () => import('../pages/AppFiles'),
  pdf: () => import('../pages/AppFiles'),
  media: () => import('../pages/AppFiles'),
  files: () => import('../pages/MediaArchive'),
  resourcehub: () => import('../resourceHub/ResourceHubPage'),
  minigames: () => import('../pages/AppFiles'),
  writing: () => import('../pages/AppFiles'),
  maps: () => import('../pages/AppFiles'),
  charts: () => import('../pages/AppFiles'),
  talks: () => import('../pages/AppFiles'),
  pronunciation: () => import('../pages/AppFiles'),
  people: () => import('../pages/people/PeoplePage'),
  messages: () => import('../pages/people/PeoplePage'),
  superadmin: () => import('../pages/AdminPage'),
  orgadmin: () => import('../pages/AdminPage'),
};
const warmedApps = new Set<string>();
const warmApp = (key: string) => {
  if (warmedApps.has(key)) return;
  const load = appModules[key];
  if (!load) return;
  warmedApps.add(key);
  void load().catch(() => warmedApps.delete(key));
};

// The app a page belongs to, for the tab's icon.
export function appAt(pathname: string) {
  return APPS.filter((a) => a.to && a.to !== '/' && (pathname === a.to || pathname.startsWith(a.to + '/'))).sort((a, b) => b.to!.length - a.to!.length)[0] ?? null;
}
// The tab's icon: the app's own logo.
let firstIcon = '';
export function setAppFavicon(a: { color: string; icon: IconName } | null) {
  const link = document.querySelector<HTMLLinkElement>('link[rel~="icon"]');
  if (!link) return;
  if (!firstIcon) firstIcon = link.href;
  if (!a) return void (link.href = firstIcon);
  link.href = 'data:image/svg+xml,' + encodeURIComponent(tabIcon(a.icon, a.color));
}

// The apps this person can open, in the suite's order. The account menu lists them: there is no
// separate Apps button, and Home, Search (Ctrl+K) and this list reach every app.
export function useSuiteApps() {
  const { user, profile } = useAuth();
  const teacher = profile?.role === 'teacher';
  const on = useAppOn();
  // Super Admin is for super admins; Organisation admin, for the admins of an organisation.
  const owner = useSuper() === true;
  const adminOf = useOrgs(false, teacher ? user?.email : null);
  const show = (k: string) => (k === 'home' ? true : k === 'superadmin' ? owner : k === 'orgadmin' ? !!adminOf?.length : k === 'people' ? on('messages') || on('colleagues') : on(switchOf(k)));
  const groupRank = (g: App['group']) => ['teach', 'make', 'develop', 'share', 'run', 'tools'].indexOf(g);
  return APPS.filter((a) => a.to && (teacher ? !a.only : !a.teacher && !a.soon) && show(a.k)).sort((x, y) => groupRank(x.group) - groupRank(y.group) || rank(x.k) - rank(y.k)).map((a) => ({ ...a, warm: () => warmApp(a.k) }));
}
