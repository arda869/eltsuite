import { AppLogo } from './AppGrid';

// ELT Suite: a rounded tile with an E drawn from lines (like the lines of a lesson),
// then the name in Karla ExtraBold, as in the brand kit (Super Admin → Brand kit). The tile takes
// the organisation's colour (--brand, set by OrgLook); the name is always ink.
export const MARK = (fill = '#d98f63') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" rx="12" fill="${fill}"/><rect x="14" y="12" width="5.5" height="24" rx="2.75" fill="#fff"/><rect x="14" y="12" width="21" height="5.5" rx="2.75" fill="#fff"/><rect x="14" y="21.25" width="15" height="5.5" rx="2.75" fill="#fff"/><rect x="14" y="30.5" width="21" height="5.5" rx="2.75" fill="#fff"/></svg>`;

export function Mark({ size = 26 }: { size?: number }) {
  return (
    <svg className="wm-mark" width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <rect width="48" height="48" rx="12" fill="#d98f63" style={{ fill: 'var(--brand, #d98f63)' }} />
      <rect x="14" y="12" width="5.5" height="24" rx="2.75" fill="#fff" />
      <rect x="14" y="12" width="21" height="5.5" rx="2.75" fill="#fff" />
      <rect x="14" y="21.25" width="15" height="5.5" rx="2.75" fill="#fff" />
      <rect x="14" y="30.5" width="21" height="5.5" rx="2.75" fill="#fff" />
    </svg>
  );
}

export function Wordmark({ big = false }: { big?: boolean }) {
  return (
    <span className={'wordmark' + (big ? ' big' : '')} role="img" aria-label="ELT Suite">
      <Mark size={big ? 64 : 26} />
      <span aria-hidden="true" className="wm-name">ELT Suite</span>
    </span>
  );
}

// The suite's mark with the app's name, for pages that open in their own tab: built as the top left of
// every bar (TopBar's AppMark), with the way here (“ELT Suite”, or where it goes back to) above the name.
// Inside a link that goes back, the icon shows a back arrow on hover.
export function SuiteMark({ app, color = '#d98f63', dark = false, iconKey, path, back }: { app: string; color?: string; dark?: boolean; iconKey?: string; path?: string; back?: boolean }) {
  return (
    <span className={'suite-mark' + (dark ? ' dark' : '')} style={{ ['--app' as string]: color }}>
      <span className={'suite-icon' + (back ? ' can-back' : '')}>
        {iconKey ? <AppLogo k={iconKey} size={28} /> : <Mark size={28} />}
        {back && <span className="suite-back" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M10 6 4 12l6 6M4.5 12H20" /></svg></span>}
      </span>
      <span className="suite-names">
        <span className="suite-path"><span className="suite-k">{path ?? 'ELT Suite'}</span></span>
        <b className="suite-title">{app}</b>
      </span>
    </span>
  );
}
