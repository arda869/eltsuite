import { byTouch } from '../lib/touch';
import type { ReactNode } from 'react';
import { Window } from '../components/Window';
import './map-window.css';

// What a chart's and a map's editor stand in: a window over a lesson, or a page of their own (Chart maker, Map maker).
// The page saves by itself, so it has no Done; its buttons stand in one row at the top.
export function FigureFrame({ page, title, className, bodyClassName, headActions, note, actions, initial, onClose, children }: {
  page?: boolean; title: string; className: string; bodyClassName: string; headActions: ReactNode; note?: ReactNode; actions: ReactNode; initial?: 'window'; onClose: () => void; children: ReactNode;
}) {
  if (!page) return <Window title={title} steady className={className} bodyClassName={bodyClassName} contained="keys" outsideCloses={false} initial={initial ?? (byTouch() ? 'window' : undefined)} onClose={onClose} headActions={headActions} note={note} actions={actions}>{children}</Window>;
  return (
    <section className={`wn is-page ${className}`} aria-label={title}>
      <div className="fig-page-bar">{headActions}{note}</div>
      <div className={'wn-body ' + bodyClassName}>{children}</div>
    </section>
  );
}
