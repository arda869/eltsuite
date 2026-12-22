import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { SETTINGS_COLOR, SUITE_APPS, appAt, setAppFavicon } from './AppGrid';

// Which app a page belongs to: its name, colour and (where it has one) its logo. The top bar's mark,
// the tab's title and the tab's icon all come from here, so they always agree.
export function pathApp(pathname: string): { k?: string; name: string; color: string; to: string } {
  const at = (k: string, name?: string, to?: string) => {
    const a = SUITE_APPS.find((x) => x.k === k) ?? SUITE_APPS.find((x) => x.k === 'classes')!;
    return { k: a.k, name: name ?? a.name, color: a.color, to: to ?? a.to ?? '/' };
  };
  const under = (...starts: string[]) => starts.some((x) => pathname.startsWith(x));
  if (under('/lessons', '/lesson-file')) return at('lessons');
  if (under('/collab')) return at('collab');
  if (under('/reading')) return at('files', 'Reading Journal', '/reading');
  if (under('/linguistics')) return at('files', 'Language investigations', '/linguistics');
  if (under('/pdf')) return at('pdf');
  if (under('/recordings', '/studio/sound')) return at('recordings');
  // Any other app in the app list (Games, say) shows its own name and logo rather than "Classes".
  const listed = appAt(pathname);
  if (listed && !['classes', 'home'].includes(listed.k) && !under('/class')) return at(listed.k);
  if (under('/my-files', '/archive', '/doc', '/library')) return at('files');
  if (under('/people', '/messages', '/colleague')) return at('people');
  if (under('/admin')) return at('superadmin');
  if (under('/org-admin')) return at('orgadmin');
  if (under('/timetable')) return at('timetable');
  if (under('/rooms')) return at('rooms');
  if (under('/settings')) return { k: 'settings', name: 'Settings', color: SETTINGS_COLOR, to: '/settings' };
  if (pathname === '/') return at('home');
  return at('classes');
}

// Each new page starts with its app's name and icon on the tab. A page with a more specific title (a
// document's name, say) sets it after this runs, so a title never outlives the page that set it.
export function RouteTitle() {
  const { pathname } = useLocation();
  const learner = useAuth().profile?.role === 'learner';
  useEffect(() => {
    const a = pathApp(pathname);
    // Pages outside the teachers' apps (learners' pages, the public site) just say ELT Suite until they set their own.
    const known = pathname !== '/' && (a.name !== 'Classes' || pathname.startsWith('/class'));
    document.title = known ? `${a.k === 'people' && learner ? 'Messages' : a.name} · ELT Suite` : 'ELT Suite';
    const listed = appAt(pathname);
    setAppFavicon(listed ? { color: listed.color, glyph: listed.glyph } : null);
  }, [pathname, learner]);
  return null;
}

