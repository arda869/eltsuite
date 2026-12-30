import type { CSSProperties, ReactNode } from 'react';
import type { ClassDoc } from '../lib/classes';
import { theme } from '../lib/themes';
import { CoverArt } from './Covers';
import './class-page.css';
import './next-banner.css';

/** Its room, and its shape, while it isn't known yet: what is under it stays where it is. */
export const NextComing = () => (
  <section className="ch-next is-shape" aria-hidden="true">
    <div className="ch-next-main">
      <span className="cover cw-cover-art" />
      <div className="ch-next-text"><p className="ch-when"><i /></p><h2><i /></h2><p className="ch-what"><i /></p><div className="ch-next-acts"><span className="btn" /><span className="btn" /></div></div>
    </div>
  </section>
);

// The next lesson on its class's cover: at the top of Classes, and of a class's Lessons.
export function NextBanner({ c, live, when, title, what, acts, children }: { c: ClassDoc; live?: boolean; when: ReactNode; title: string; what: ReactNode; acts: ReactNode; children?: ReactNode }) {
  const t = theme(c.themeColor);
  return (
    <section className="ch-next" style={{ ['--accent' as string]: t.accent, ['--accent-text' as string]: t.text } as CSSProperties} aria-label={live ? 'Teaching now' : 'Next lesson'}>
      <div className="ch-next-main">
        <CoverArt cover={c.cover} classId={c.id} className="cw-cover-art" />
        <div className="ch-next-text">
          <p className="ch-when">{live && <span className="live-dot" aria-hidden="true" />} {when}</p>
          <h2>{title}</h2>
          <p className="ch-what">{what}</p>
          <div className="ch-next-acts">{acts}</div>
        </div>
      </div>
      {children}
    </section>
  );
}
