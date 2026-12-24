import { AppLogo } from './AppGrid';
import { Mark } from './Mark';

export { MARK, Mark, Wordmark } from './Mark';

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
