import type { ReactNode, Ref } from 'react';
import { UiIcon } from './UiIcon';
import './class-tools.css';

// The class's tools while teaching live, in the Tools tab of the right-hand pane. The bar keeps only what is
// always needed: Live, Follow me and End the lesson. With the pane put away (or on a phone, or in full
// screen) the same tools open from one button in the bar. A tool with settings opens them under the tiles,
// in the same place, so nothing hangs over the task.
export type ClassTool = { id: string; icon: string; label: string; name?: string; on?: boolean; note?: ReactNode; onClick: () => void; opens?: boolean };
export function ClassTools({ tools, more, inPane, moreOpen, onMore, video, children, rootRef }: { tools: ClassTool[]; more?: ReactNode; inPane?: boolean; moreOpen: boolean; onMore: () => void; video?: ReactNode; children?: ReactNode; rootRef?: Ref<HTMLElement> }) {
  return (
    <section className="class-tools" aria-label="Class tools" ref={rootRef}>
      {!inPane && <div className="ct-head">
        <h2>Class tools</h2>
        <button type="button" className={'ct-more' + (moreOpen ? ' on' : '')} aria-label="More: edit, groups, export, shortcuts" data-tip="More" aria-expanded={moreOpen} onClick={onMore}><UiIcon name="more" size={18} /></button>
      </div>}
      {video}
      <div className="ct-tiles">
        {tools.map((t) => (
          <button key={t.id} type="button" className={'ct-tile' + (t.on ? ' on' : '')} aria-label={t.name ?? t.label} data-tip={t.name && t.name !== t.label ? t.name : undefined} aria-expanded={t.opens === undefined ? undefined : t.opens} onClick={t.onClick}>
            <UiIcon name={t.icon} size={20} />
            <span className="ct-label">{t.note ?? t.label}</span>
          </button>
        ))}
      </div>
      {children}
      {(moreOpen || inPane) && <div className="ct-list" role="group" aria-label="More">{more}</div>}
    </section>
  );
}
