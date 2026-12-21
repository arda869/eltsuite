import { comboOf, keyFor, label, useKeys } from '../lib/shortcuts';
import { markStep } from '../start/steps';
import { lazy, Suspense, useEffect, useState } from 'react';
import { UiIcon } from '../components/UiIcon';
import { useAuth } from '../lib/auth';
import './search.css';

const SearchPalette = lazy(() => import('./SearchPalette').then((m) => ({ default: m.SearchPalette })));
export const OPEN_SEARCH = 'elt-open-search';
// Anywhere in the app: open search, with words already typed if given.
export const openSearch = (q = '') => window.dispatchEvent(new CustomEvent(OPEN_SEARCH, { detail: q }));

// Ctrl+K (⌘K) everywhere, and the search window, mounted once for the whole app: inside files, where
// the bar has no Search button, the keys still open it.
export function SearchHost() {
  const { user, profile } = useAuth();
  return user && profile ? <SearchHostOn key={user.uid} /> : null;
}
function SearchHostOn() {
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => { if (open !== null) markStep('search'); }, [open]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (comboOf(e) !== keyFor('search')) return;
      // In text being edited (a task, a document), the editor takes Ctrl/⌘K for a link first.
      if (e.defaultPrevented) return;
      e.preventDefault(); setOpen((o) => (o === null ? '' : null));
    };
    const ask = (e: Event) => setOpen(String((e as CustomEvent<string>).detail ?? ''));
    window.addEventListener('keydown', key);
    window.addEventListener(OPEN_SEARCH, ask);
    return () => { window.removeEventListener('keydown', key); window.removeEventListener(OPEN_SEARCH, ask); };
  }, []);
  return open !== null ? <Suspense fallback={null}><SearchPalette initial={open} onClose={() => setOpen(null)} /></Suspense> : null;
}

// The search button in the top bar, on start pages and places.
export function SearchLauncher() {
  const keys = useKeys();
  return (
    <button type="button" className="sp-launch" onClick={() => openSearch()} aria-label="Search everything" data-tip={`Search everything (${label(keys.search || 'Mod+K')})`}>
      <UiIcon name="search" size={16} />
      <span className="sp-launch-label">Search</span>
      <kbd>{label(keys.search || 'Mod+K')}</kbd>
    </button>
  );
}

// On an app's start page, Search sits in the middle of the bar as a white pill with its shortcut. On a
// phone it gives way to a round search button. It opens the same search as Ctrl+K.
export function SearchPill({ label: words }: { label: string }) {
  const keys = useKeys();
  const combo = label(keys.search || 'Mod+K');
  return (
    <button type="button" className="sp-pill" onClick={() => openSearch()} aria-label={words} data-tip={`${words} (${combo})`}>
      <UiIcon name="search" size={16} />
      <span className="sp-pill-label">{words}</span>
      <kbd>{combo}</kbd>
    </button>
  );
}
