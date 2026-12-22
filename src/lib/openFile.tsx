import { useCallback, useRef, useEffect, type MouseEvent, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, type LinkProps, type Location } from 'react-router-dom';
import { pathApp } from '../components/routeApp';

// Opening a file, one way everywhere: a click opens it in this tab; Ctrl or ⌘ and a click, or the middle
// button, opens a new one. The file is told where it was opened from, so the mark at its top left goes back there.

// state is what the place needs to show itself again (the words searched for, say).
export type From = { label: string; to: string; state?: unknown };

// Where we are now, as a place to come back to. A page with places of its own (a folder) gives its name.
export const placeOf = (l: Location, label?: string): From => ({ label: label ?? pathApp(l.pathname).name, to: l.pathname + l.search, ...(l.state ? { state: l.state } : {}) });

export type Click = Pick<MouseEvent, 'metaKey' | 'ctrlKey' | 'button'> | null | undefined;
export const newTab = (e: Click) => !!e && (e.metaKey || e.ctrlKey || e.button === 1);

export function useOpenFile(label?: string) {
  const at = useLocation();
  const navigate = useNavigate();
  // A file being made or uploaded opens when it is ready, unless the teacher has gone somewhere else.
  const here = useRef(true);
  useEffect(() => { here.current = true; return () => void (here.current = false); }, []);
  const from = placeOf(at, label);
  const now = useRef(from);
  now.current = from;
  return useCallback((to: string, e?: Click) => {
    if (newTab(e)) return void window.open(to, '_blank');
    if (here.current) navigate(to, { state: { from: now.current } });
  }, [navigate]);
}

// The same as a link: the browser gives it Ctrl click, the middle button and its own menu.
export function FileLink({ to, label, children, ...rest }: Omit<LinkProps, 'to' | 'state'> & { to: string; label?: string; children: ReactNode }) {
  const at = useLocation();
  return <Link {...rest} to={to} state={{ from: placeOf(at, label) }}>{children}</Link>;
}
