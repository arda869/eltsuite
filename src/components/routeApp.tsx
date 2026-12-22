import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { HOME_COLOR, appAt, setAppFavicon } from './AppGrid';

// Which app a page belongs to: its name, colour and (where it has one) its logo. The top bar's mark,
// the tab's title and the tab's icon all come from here, so they always agree.
export function pathApp(pathname: string): { k?: string; name: string; color: string; to: string } {
  const own = pathname.startsWith('/development') || pathname.startsWith('/coach') ? { k: 'development', name: 'Teacher’s Companion', color: '#a56748', to: '/coach' } : pathname.startsWith('/lessons') ? { k: 'lessons', name: 'Lessons', color: '#3f7a50', to: '/lessons' } : pathname.startsWith('/collab') ? { k: 'collab', name: 'Collab', color: '#2f6f9f', to: '/collab' } : pathname.startsWith('/reading') ? { k: 'files', name: 'Reading Journal', color: '#3667a6', to: '/reading' } : pathname.startsWith('/linguistics') ? { k: 'development', name: 'Development Studio', color: '#a56748', to: '/linguistics' } : pathname.startsWith('/pdf') ? { k: 'pdf', name: 'PDF', color: '#a6463a', to: '/pdf' } : pathname === '/storyboard' || pathname.startsWith('/design') ? { k: 'design', name: 'Design', color: '#6d5bd0', to: '/design' } : pathname.startsWith('/recordings') || pathname.startsWith('/studio/sound') ? { k: 'recordings', name: 'Recordings', color: '#a8473a', to: '/recordings' } : null;
  if (own) return own;
  // Any other app in the app list (Games, say) shows its own name and logo rather than "Classes".
  const listed = appAt(pathname);
  if (listed && !['classes', 'home'].includes(listed.k) && !pathname.startsWith('/class')) return { k: listed.k, name: listed.name, color: listed.color, to: listed.to ?? '/' };
  const at = (name: string, color: string, to: string, k?: string) => ({ name, color, to, k });
  if (pathname.startsWith('/my-files') || pathname.startsWith('/archive') || pathname.startsWith('/doc') || pathname.startsWith('/library')) return at('My Files', '#3667a6', '/my-files', 'files');
  if (pathname.startsWith('/messages')) return at('Messages', '#7a4fa3', '/messages', 'messages');
  if (pathname.startsWith('/colleague')) return at('Colleagues', '#4f6b7a', '/colleagues', 'colleagues');
  if (pathname.startsWith('/admin')) return at('Super Admin', '#2f2e2d', '/admin', 'superadmin');
  if (pathname.startsWith('/org-admin')) return at('Organisation admin', '#5d6f80', '/org-admin', 'orgadmin');
  if (pathname.startsWith('/timetable')) return at('Timetable', '#8a6a4a', '/timetable', 'timetable');
  if (pathname.startsWith('/guide')) return at('Guide', '#4a7a4f', '/guide', 'guide');
  if (pathname.startsWith('/rooms')) return at('Rooms', '#3b7f7a', '/rooms', 'rooms');
  if (pathname.startsWith('/settings')) return at('Settings', '#6b6560', '/settings', 'settings');
  if (pathname.startsWith('/notebook')) return at('Notebook', '#a8701f', '/notebook', 'notebook');
  if (pathname === '/') return at('Home', HOME_COLOR, '/', 'home');
  return at('Classes', '#c8764a', '/classes', 'classes');
}

// Each new page starts with its app's name and icon on the tab. A page with a more specific title (a
// document's name, say) sets it after this runs, so a title never outlives the page that set it.
export function RouteTitle() {
  const { pathname } = useLocation();
  useEffect(() => {
    const a = pathApp(pathname);
    // Pages outside the teachers' apps (learners' pages, the public site) just say ELT Suite until they set their own.
    const known = pathname !== '/' && (a.name !== 'Classes' || pathname.startsWith('/class'));
    document.title = known ? `${a.name} · ELT Suite` : 'ELT Suite';
    const listed = appAt(pathname);
    setAppFavicon(listed ? { color: listed.color, glyph: listed.glyph } : null);
  }, [pathname]);
  return null;
}

