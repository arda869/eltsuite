import type { Kind } from './sizes';
const DRAWN = {
  phone: <><rect x="7.5" y="3" width="9" height="18" rx="2" /><path d="M11 18h2" /></>,
  tablet: <><rect x="5" y="3.5" width="14" height="17" rx="2" /><path d="M11 17.5h2" /></>,
  laptop: <><rect x="5" y="5" width="14" height="10" rx="1.5" /><path d="M2.5 18.5h19" /></>,
  turn: <><rect x="3.5" y="9.5" width="17" height="10" rx="2" /><path d="M8 5.5a5 5 0 0 1 8 0M16.4 2.8v2.9h-2.9" /></>,
};
export const DeviceIcon = ({ kind, turned, size = 18 }: { kind: Kind | 'turn'; turned?: boolean; size?: number }) => (
  <svg className="ui-icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><g transform={turned ? 'rotate(-90 12 12)' : undefined}>{DRAWN[kind]}</g></svg>
);
