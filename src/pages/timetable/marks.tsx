import type { CSSProperties } from 'react';
import type { GridEv } from './TimeGrid';

// What sessions are drawn with on a phone: a piece of their class's paper.
/** A meeting has no class, and so no colour of its own: warm grey, in light and dark. */
const MEETING = '#8a8277';
export const paperOf = (ev: Pick<GridEv, 'color' | 'deep'>): CSSProperties => ({ '--ev': ev.color, '--evs': ev.color.startsWith('#') ? ev.color : MEETING, ...(ev.deep ? { '--evd': ev.deep } : {}) }) as CSSProperties;
/** The class covers' cut-paper hills, along the foot of something. */
export function Hills() {
  return (
    <svg className="ttb-hills" viewBox="0 88 600 112" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 120 C100 90 200 150 300 120 S500 90 600 120 V200 H0z" />
      <path d="M0 150 C120 125 220 175 330 148 S520 125 600 150 V200 H0z" />
      <path d="M0 175 C110 160 240 195 360 172 S530 160 600 178 V200 H0z" />
    </svg>
  );
}
/** No lesson chosen for it yet: an empty page. One mark, on the hours and in a list. */
export const NoLesson = () => <svg className="ttb-bare" viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true"><rect x="2.75" y="1.75" width="10.5" height="12.5" rx="2.5" strokeDasharray="2.5 2.4" /></svg>;
/** A day's sessions, as small strips of their classes' colours: three at most. */
export const Strips = ({ of }: { of: GridEv[] }) => <i className="ttb-strips" aria-hidden="true">{of.slice(0, 3).map((e) => <b key={e.key} className={'ttb-strip-b' + (e.off ? ' off' : '')} style={paperOf(e)} />)}</i>;
export const many = (n: number) => (n ? `${n} ${n === 1 ? 'session' : 'sessions'}` : 'nothing on');
