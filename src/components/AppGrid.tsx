import { useAuth } from '../lib/auth';
import { useSuper, useAppOn, useOrgs } from '../lib/admin';

// The apps in the suite: one account, every app.
// Glyphs are SVG markup shared by the launcher, top-bar logo, tab favicon, sign-in orbit and Guide.

type App = { k: string; glyph: string; name: string; group: 'teach' | 'make' | 'share' | 'develop' | 'help' | 'run'; about: string; to?: string; soon?: boolean; teacher?: boolean; color: string; icon: JSX.Element };

export function AppGlyph({ glyph, size = 26, strokeWidth = 1.75 }: { glyph: string; size?: number; strokeWidth?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: glyph }} />
  );
}

const I = (glyph: string) => <AppGlyph glyph={glyph} size={26} strokeWidth={1.5} />;

// Shared app symbols from the app icon design reference.
export const APP_MARKS = {
  home: "<path d=\"M4.5 10.6 12 4.3l7.5 6.3v8.4a1.5 1.5 0 0 1-1.5 1.5h-3.3v-5a2.7 2.7 0 0 0-5.4 0v5H6a1.5 1.5 0 0 1-1.5-1.5z\"/>",
  classes: "<rect x=\"3.5\" y=\"4\" width=\"17\" height=\"11\" rx=\"2\"/><path d=\"M7 8.3h6.5M7 11.3h4\"/><path d=\"M8.5 15 7 20M15.5 15l1.5 5\"/>",
  timetable: "<rect x=\"3.75\" y=\"5\" width=\"16.5\" height=\"15\" rx=\"2.3\"/><path d=\"M3.75 9.6h16.5M8.3 3.2v3.4M15.7 3.2v3.4\"/><path d=\"M8 13.4h.01M12 13.4h.01M16 13.4h.01M8 16.8h.01M12 16.8h.01\" stroke-width=\"2.6\"/>",
  rooms: "<rect x=\"3\" y=\"6.3\" width=\"12.6\" height=\"11.4\" rx=\"2.6\"/><path d=\"M15.6 10.6 21 7.7v8.6l-5.4-2.9z\"/>",
  lessons: "<rect x=\"4.5\" y=\"3.5\" width=\"15\" height=\"17\" rx=\"2\"/><path d=\"M8 8h.01M8 12h.01M8 16h.01\" stroke-width=\"2.6\"/><path d=\"M11 8h5M11 12h5M11 16h3\"/>",
  collab: "<path d=\"M13.5 20.5H6.5A1.5 1.5 0 0 1 5 19V5a1.5 1.5 0 0 1 1.5-1.5h9A1.5 1.5 0 0 1 17 5v4.5\"/><path d=\"M8.3 8h5.4M8.3 11.4h3.4\"/><circle cx=\"17.3\" cy=\"14.2\" r=\"2.2\"/><path d=\"M13.4 20.5a3.9 3.9 0 0 1 7.8 0\"/>",
  design: "<circle cx=\"8.3\" cy=\"8.3\" r=\"3.8\"/><rect x=\"12.7\" y=\"12.7\" width=\"7.3\" height=\"7.3\" rx=\"1.4\"/><path d=\"M8.3 13.4l3.9 6.6H4.4z\"/><path d=\"M16.4 3.6v5.4M13.7 6.3h5.4\"/>",
  pdf: "<path d=\"M6.5 3.5h7.6L18.5 8v11a1.5 1.5 0 0 1-1.5 1.5H6.5A1.5 1.5 0 0 1 5 19V5a1.5 1.5 0 0 1 1.5-1.5z\"/><path d=\"M13.8 3.7V8.2h4.5\"/><path d=\"M8.3 12.2h7.4M8.3 15.6h4.6\"/><path d=\"M7.6 15.6h8.8\" stroke-width=\"3.4\" stroke-opacity=\".3\"/>",
  recordings: "<rect x=\"8.8\" y=\"3.5\" width=\"6.4\" height=\"10.5\" rx=\"3.2\"/><path d=\"M5.8 11.3a6.2 6.2 0 0 0 12.4 0M12 17.5v3M9 20.5h6\"/>",
  // A microphone and a play sign in one frame: recordings and videos are made in one app.
  media: "<rect x=\"5.2\" y=\"4\" width=\"4.6\" height=\"8.6\" rx=\"2.3\"/><path d=\"M3 10.4a4.5 4.5 0 0 0 9 0M7.5 14.9v4.6M5.3 19.5h4.4\"/><path d=\"M12.8 5h5.9a2.1 2.1 0 0 1 2.1 2.1v8.2a2.1 2.1 0 0 1-2.1 2.1h-5.2\"/><path d=\"M14.7 8.8v4.8l3.7-2.4z\" fill=\"currentColor\"/>",
  video: "<rect x=\"3.5\" y=\"3.8\" width=\"17\" height=\"11.4\" rx=\"2.2\"/><path d=\"M10.6 7.3v4.4l3.7-2.2z\" fill=\"currentColor\"/><path d=\"M3.5 19.5h17\"/><path d=\"M9 17.6v3.8\"/>",
  games: "<rect x=\"3\" y=\"7.5\" width=\"18\" height=\"10.5\" rx=\"5.25\"/><path d=\"M7.8 11v3.6M6 12.8h3.6\"/><circle cx=\"15.4\" cy=\"11.6\" r=\"1.05\" fill=\"currentColor\" stroke=\"none\"/><circle cx=\"17.4\" cy=\"13.9\" r=\"1.05\" fill=\"currentColor\" stroke=\"none\"/>",
  files: "<path d=\"M3.5 7.3A1.8 1.8 0 0 1 5.3 5.5h3.9l2 2.3h7.5a1.8 1.8 0 0 1 1.8 1.8v8.6a1.8 1.8 0 0 1-1.8 1.8H5.3a1.8 1.8 0 0 1-1.8-1.8z\"/><path d=\"M3.5 10.8h17\"/>",
  resourcehub: "<path d=\"M4 6.2A1.2 1.2 0 0 1 5.2 5h13.6A1.2 1.2 0 0 1 20 6.2v2.3H4z\"/><path d=\"M5 8.5h14v10.3a1.7 1.7 0 0 1-1.7 1.7H6.7A1.7 1.7 0 0 1 5 18.8z\"/><path d=\"M9.8 12h4.4\"/><path d=\"M8 3.2h8\"/>",
  messages: "<path d=\"M5.5 5h13A2 2 0 0 1 20.5 7v8a2 2 0 0 1-2 2H11l-4.5 3.3V17H5.5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z\"/><path d=\"M8.2 11h.01M12 11h.01M15.8 11h.01\" stroke-width=\"2.8\"/>",
  colleagues: "<circle cx=\"9\" cy=\"8.6\" r=\"3.1\"/><path d=\"M3.4 19.6a5.6 5.6 0 0 1 11.2 0\"/><circle cx=\"16.5\" cy=\"9.4\" r=\"2.5\"/><path d=\"M15.9 14.2a4.6 4.6 0 0 1 4.7 5.4\"/>",
  development: "<path d=\"M9.3 17.2h5.4M10.3 20.5h3.4\"/><path d=\"M12 3.5a6 6 0 0 0-3.7 10.7c.6.5 1 1.3 1 2.1v.9h5.4v-.9c0-.8.4-1.6 1-2.1A6 6 0 0 0 12 3.5z\"/><path d=\"M12 13.6v-3.3M10.2 8.9 12 10.3l1.8-1.4\"/>",
  linguistics: "<path d=\"M4 18.5 8.3 5.5h.4l4.3 13M5.7 14h5.6\"/><path d=\"M17.4 18.7c-1.9 0-3.4-1.4-3.4-3.3s1.5-3.4 3.4-3.4 3.2 1.4 3.2 3.4v3.3M20.6 12.2v2\"/>",
  guide: "<path d=\"M12 3v18M9 21h6\"/><path d=\"M12 5.5h5.8l2.2 2.2-2.2 2.2H12M12 11.5H6.2L4 13.7l2.2 2.2H12\"/>",
  superadmin: "<path d=\"M12 3.3 19 6v5.4c0 4.3-3 7.6-7 8.8-4-1.2-7-4.5-7-8.8V6z\"/><path d=\"M9.2 12.1l2 2 3.7-3.9\"/>",
  orgadmin: "<path d=\"M4.5 20.5V8.8L12 4.5l7.5 4.3v11.7\"/><path d=\"M3 20.5h18M10 20.5v-4.2h4v4.2\"/><path d=\"M8.3 11.5h1.6M14.1 11.5h1.6\"/>",
  reading: "<path d=\"M12 6.6C10 5.2 7.4 4.5 4 4.5v13.2c3.4 0 6 .7 8 2.1 2-1.4 4.6-2.1 8-2.1V4.5c-3.4 0-6 .7-8 2.1zM12 6.6v13.2\"/><path d=\"M15 5.3v5.4l1.5-1.2 1.5 1.2V4.7\"/>",
  money: "<rect x=\"3.5\" y=\"6\" width=\"17\" height=\"12\" rx=\"2\"/><circle cx=\"12\" cy=\"12\" r=\"2.6\"/><path d=\"M6.6 9.2h.01M17.4 14.8h.01\" stroke-width=\"2.6\"/>",
} as const;

export function appMark(k: string) {
  if (k === 'storyboard') return APP_MARKS.design;
  if (k === 'reading') return APP_MARKS.reading;
  return APP_MARKS[k as keyof typeof APP_MARKS];
}

// Home has its own colour, used by the top bar's mark on the home page too.
export const HOME_COLOR = '#8b3d6b';
const APPS: App[] = [
  { k: 'home', group: 'teach', name: 'Home', about: 'Your day at a glance', to: '/', color: HOME_COLOR, glyph: APP_MARKS.home, icon: I(APP_MARKS.home) },
  { k: 'classes', group: 'teach', name: 'Classes', about: 'Classes, lessons and live teaching', to: '/classes', teacher: true, color: '#c8764a', glyph: APP_MARKS.classes, icon: I(APP_MARKS.classes) },
  { k: 'files', group: 'make', name: 'My Files', about: 'Your library, lessons, documents, flashcards and reading', to: '/my-files', teacher: true, color: '#3667a6', glyph: APP_MARKS.files, icon: I(APP_MARKS.files) },
  { k: 'resourcehub', group: 'develop', name: 'Resource Hub', about: 'Curated teaching activities and printable resources', to: '/resource-hub', teacher: true, color: '#74762f', glyph: APP_MARKS.resourcehub, icon: I(APP_MARKS.resourcehub) },
  { k: 'lessons', group: 'teach', name: 'Lessons', about: 'Every lesson you make, in your classes and on its own', to: '/lessons', teacher: true, color: '#3f7a50', glyph: APP_MARKS.lessons, icon: I(APP_MARKS.lessons) },
  { k: 'collab', group: 'make', name: 'Collab', about: 'Documents written together, live', to: '/collab', teacher: true, color: '#2f6f9f', glyph: APP_MARKS.collab, icon: I(APP_MARKS.collab) },
  { k: 'development', group: 'develop', name: 'Teacher’s Companion', about: 'Reflect, plan and talk through your teaching', to: '/coach', teacher: true, color: '#a56748', glyph: APP_MARKS.development, icon: I(APP_MARKS.development) },
  { k: 'pdf', group: 'make', name: 'PDF', about: 'PDFs to write on, alone or together', to: '/pdf', teacher: true, color: '#a6463a', glyph: APP_MARKS.pdf, icon: I(APP_MARKS.pdf) },
  { k: 'design', group: 'make', name: 'Design', about: 'Posters, cards, labelled pictures and classroom games', to: '/design', teacher: true, color: '#6d5bd0', glyph: APP_MARKS.design, icon: I(APP_MARKS.design) },
  { k: 'media', group: 'make', name: 'Media Editor', about: 'Recordings and videos with scripts, for any lesson', to: '/media', teacher: true, color: '#a8473a', glyph: APP_MARKS.media, icon: I(APP_MARKS.media) },
  { k: 'messages', group: 'share', name: 'Messages', about: 'Chats with learners and colleagues', to: '/messages', color: '#7a4fa3', glyph: APP_MARKS.messages, icon: I(APP_MARKS.messages) },
  { k: 'colleagues', group: 'share', name: 'Colleagues', about: 'The teachers you work with, and what you share', to: '/colleagues', teacher: true, color: '#4f6b7a', glyph: APP_MARKS.colleagues, icon: I(APP_MARKS.colleagues) },
  { k: 'superadmin', group: 'run', name: 'Super Admin', about: 'Every teacher, organisation and app switch', to: '/admin', teacher: true, color: '#2f2e2d', glyph: APP_MARKS.superadmin, icon: I(APP_MARKS.superadmin) },
  { k: 'orgadmin', group: 'run', name: 'Organisation admin', about: 'Your organisation’s teachers, rules, branding and library', to: '/org-admin', teacher: true, color: '#5d6f80', glyph: APP_MARKS.orgadmin, icon: I(APP_MARKS.orgadmin) },
  { k: 'timetable', group: 'teach', name: 'Timetable', about: 'Your classes and meetings, week by week', to: '/timetable', teacher: true, color: '#8a6a4a', glyph: APP_MARKS.timetable, icon: I(APP_MARKS.timetable) },
  { k: 'guide', group: 'help', name: 'Guide', about: 'How ELT Suite works, with things to try', to: '/guide', teacher: true, color: '#4a7a4f', glyph: APP_MARKS.guide, icon: I(APP_MARKS.guide) },
  { k: 'rooms', group: 'teach', name: 'Rooms', about: 'Audio and video calls, and your classes’ video rooms', to: '/rooms', teacher: true, color: '#3b7f7a', glyph: APP_MARKS.rooms, icon: I(APP_MARKS.rooms) },
];
// For the sign-in page's picture of the suite.
export const SUITE_APPS: readonly Pick<App, 'k' | 'name' | 'about' | 'color' | 'glyph' | 'to' | 'teacher'>[] = APPS;

// An app's own logo: its symbol, white, on a square of its colour. Shown top left in the app.
// White symbols on a coloured tile look heavier than the same line on paper, so the tile's lines
// are light: about 1.1 px at every size, a little more only where the tile is tiny.
export const appLogoStroke = (size: number) => size <= 22 ? 1.8 : size <= 30 ? 1.5 : 1.4;

export function AppLogo({ k, size = 30 }: { k: string; size?: number }) {
  const a = APPS.find((x) => x.k === (k === 'storyboard' ? 'design' : k));
  if (!a) return null;
  return (
    <span className="app-logo" style={{ width: size, height: size, ['--app' as string]: a.color }} aria-hidden="true">
      <AppGlyph glyph={a.glyph} size={Math.round(size * 0.5)} strokeWidth={appLogoStroke(size)} />
    </span>
  );
}

// Teaching first, then the apps you make and keep materials in, then where ideas come from, then people.
// Help and running ELT Suite come last.
const ORDER = ['home', 'classes', 'lessons', 'timetable', 'rooms', 'collab', 'design', 'pdf', 'media', 'files', 'resourcehub', 'development', 'messages', 'colleagues', 'guide', 'superadmin', 'orgadmin'];
const rank = (k: string) => (ORDER.indexOf(k) + 1 || 99);

// Fetch an app's code as the pointer reaches its tile, before navigation starts.
// Route-level lazy loading still keeps apps out of the initial Home download.
const appModules: Record<string, () => Promise<unknown>> = {
  home: () => import('../pages/HomePage'),
  classes: () => import('../pages/TeacherHome'),
  timetable: () => import('../pages/TimetablePage'),
  rooms: () => import('../pages/RoomsPage'),
  lessons: () => import('../pages/AppFiles'),
  collab: () => import('../pages/AppFiles'),
  design: () => import('../pages/AppFiles'),
  pdf: () => import('../pages/AppFiles'),
  development: () => import('../coach/TeacherCompanionPage'),
  media: () => import('../pages/AppFiles'),
  files: () => import('../pages/MediaArchive'),
  resourcehub: () => import('../resourceHub/ResourceHubPage'),
  messages: () => import('../pages/MessagesPage'),
  colleagues: () => import('../pages/ColleaguesPage'),
  superadmin: () => import('../pages/AdminPage'),
  orgadmin: () => import('../pages/AdminPage'),
  guide: () => import('../pages/GuidePage'),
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
  if (pathname === '/observations') return APPS.find(a => a.k === 'collab') ?? null;
  return APPS.filter((a) => a.to && a.to !== '/' && (pathname === a.to || pathname.startsWith(a.to + '/'))).sort((a, b) => b.to!.length - a.to!.length)[0] ?? null;
}
// The tab's icon: the app's own symbol, white on its colour.
let firstIcon = '';
export function setAppFavicon(a: { color: string; glyph: string } | null) {
  const link = document.querySelector<HTMLLinkElement>('link[rel~="icon"]');
  if (!link) return;
  if (!firstIcon) firstIcon = link.href;
  if (!a) return void (link.href = firstIcon);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="${a.color}"/><g transform="translate(8 8) scale(.666667)" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">${a.glyph}</g></svg>`;
  link.href = 'data:image/svg+xml,' + encodeURIComponent(svg);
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
  const show = (k: string) => (k === 'home' ? true : k === 'superadmin' ? owner : k === 'orgadmin' ? !!adminOf?.length : on(k));
  const groupRank = (g: App['group']) => ['teach', 'make', 'develop', 'share', 'help', 'run'].indexOf(g);
  return APPS.filter((a) => a.to && (teacher || (!a.teacher && !a.soon)) && show(a.k)).sort((x, y) => groupRank(x.group) - groupRank(y.group) || rank(x.k) - rank(y.k)).map((a) => ({ ...a, warm: () => warmApp(a.k) }));
}
