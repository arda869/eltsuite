import './pane-tabs.css';
import { WinCloseIcon } from './Window';
import type { ReactNode } from 'react';
import './rooms/rooms.css';

// The tabs of the right-hand pane while teaching live, with or without a call: People, Chat (an online lesson), Groups (in a call),
// Task and Tools. A dot says a hand is up or somebody is stuck; the time left stands on Tools, so it is seen from any tab.
export type PaneTab = 'people' | 'chat' | 'groups' | 'task' | 'tools';
const NAMES: Record<PaneTab, string> = { people: 'People', chat: 'Chat', groups: 'Groups', task: 'Task', tools: 'Tools' };
export function PaneTabs({ tabs, tab, onTab, names, hand, count = 0, note, onPopOut, onClose, popLabel = 'Open in a separate window' }: { /** On a phone, where the pane lies over the task. */ onClose?: () => void; tabs: PaneTab[]; tab: PaneTab; onTab: (t: PaneTab) => void; names?: Partial<Record<PaneTab, string>>; hand?: boolean; /** Messages waiting in the class chat. */ count?: number; note?: ReactNode; onPopOut?: () => void; popLabel?: string }) {
  return (
    <div className="rm-tabs">
      <div className="rm-tablist" role="tablist" aria-label="In this lesson" onKeyDown={(e) => {
        const by = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (!by) return;
        e.preventDefault();
        const next = tabs[(tabs.indexOf(tab) + by + tabs.length) % tabs.length];
        onTab(next);
        e.currentTarget.querySelector<HTMLElement>(`[data-tab="${next}"]`)?.focus();
      }}>
        {tabs.map((k) => (
          <button key={k} type="button" role="tab" data-tab={k} aria-label={k === 'chat' && count ? `Chat, ${count} new` : names?.[k] ?? NAMES[k]} aria-selected={tab === k} tabIndex={tab === k ? 0 : -1} className={tab === k ? 'on' : ''} onClick={() => onTab(k)}>{names?.[k] ?? NAMES[k]}{k === 'tools' && note ? <> {note}</> : null}{k === 'chat' && count > 0 && tab !== 'chat' && <span className="lc-n" aria-hidden="true">{count > 9 ? '9+' : count}</span>}{k === 'people' && hand && <i role="img" aria-label="Someone needs you" />}</button>
        ))}
      </div>
      <span className="g" />
      {onClose && <button type="button" className="pop" aria-label="Back to the task" data-tip="Back to the task" onClick={onClose}><WinCloseIcon /></button>}
      {onPopOut && <button type="button" className="pop" aria-label={popLabel} data-tip={popLabel} onClick={onPopOut}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M13 5h6v6M19 5l-8 8M10 5H6a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-4" /></svg></button>}
    </div>
  );
}
