import { UiIcon } from '../components/UiIcon';
import { useEffect, useLayoutEffect, useState } from 'react';

// Light, dark, or the same as the device. Kept on this device.
export type ThemePref = 'light' | 'dark' | 'auto';
const KEY = 'll.theme';
const mq = () => window.matchMedia('(prefers-color-scheme: dark)');
export function themePref(): ThemePref {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : 'auto';
  } catch {
    return 'auto';
  }
}
let lightPages = 0;
export function applyTheme(p = themePref()) {
  const dark = !lightPages && (p === 'dark' || (p === 'auto' && mq().matches));
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  // The browser's bar (and a phone's status bar) takes the page's own colour, in the theme chosen here.
  requestAnimationFrame(() => {
    const metas = document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]');
    const colour = getComputedStyle(document.body).backgroundColor;
    if (!colour || colour === 'rgba(0, 0, 0, 0)') return;
    metas.forEach((m, i) => (i === 0 ? (m.removeAttribute('media'), (m.content = colour)) : m.remove()));
  });
}
export function startTheme() {
  applyTheme();
  mq().addEventListener('change', () => applyTheme());
  // A change in another tab or window applies here at once.
  window.addEventListener('storage', (e) => e.key === KEY && (applyTheme(), listeners.forEach((f) => f(themePref()))));
}
// The public pages (home, Tour, pricing, sign-in, Trust) are always light. While one is open nothing of the
// dark theme reaches it; the app goes back to the teacher's choice when it closes.
export function useAlwaysLight() {
  useLayoutEffect(() => {
    lightPages += 1;
    applyTheme();
    return () => {
      lightPages -= 1;
      applyTheme();
    };
  }, []);
}
const listeners = new Set<(p: ThemePref) => void>();
export function useThemePref(): [ThemePref, (p: ThemePref) => void] {
  const [p, setP] = useState<ThemePref>(themePref);
  useEffect(() => applyTheme(p), [p]);
  useEffect(() => {
    listeners.add(setP);
    return () => void listeners.delete(setP);
  }, []);
  return [
    p,
    (v) => {
      try {
        localStorage.setItem(KEY, v);
      } catch {
        /* fine */
      }
      listeners.forEach((f) => f(v));
      setP(v);
    },
  ];
}

// The three choices, for account menus.
/** Light, dark or the device's choice. In a menu (your menu in the bar) the choices are menu items. */
export function ThemeChoice({ inMenu = false }: { inMenu?: boolean }) {
  const [p, set] = useThemePref();
  return (
    <span className="theme-choice" role={inMenu ? 'group' : 'radiogroup'} aria-label="Appearance">
      <span className="hint">{inMenu && <UiIcon name="design" size={15} />}Appearance</span>
      <span className="seg small-seg">
        {(
          [
            ['light', 'Light'],
            ['dark', 'Dark'],
            ['auto', 'Device'],
          ] as const
        ).map(([k, l]) => (
          <button key={k} type="button" role={inMenu ? 'menuitemradio' : 'radio'} aria-checked={p === k} className={p === k ? 'on' : ''} onClick={() => set(k)}>
            {l}
          </button>
        ))}
      </span>
    </span>
  );
}
