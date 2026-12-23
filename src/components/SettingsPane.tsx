import type { ComponentProps, ReactNode } from 'react';
import { ElementTabs } from '../editor/ElementTab';
import './settings-pane.css';

// The pane at the right of a page being written: the page's own settings and the chosen item's, as tabs. The lesson
// editor and Collab use this one, with the same divider (PaneResizer.tsx), the same button that folds it away
// (PanelToggles.tsx) and the same slide (panel-motion.css), in a `.lesson-layout`.
export const PANE_WIDTHS = { left: 220, right: 300 };
type Props = { label: string; /** Stands in place of the tabs until it is closed (a document's version history). */ front?: ReactNode; /** Stands over the tabs, whichever is open (the class video). */ above?: ReactNode; /** Escape on the tabs: back to the writing. */ leave?: () => void } & ComponentProps<typeof ElementTabs>;
export function SettingsPane({ label, front, above, off, leave, ...tabs }: Props) {
  return (
    <aside className={'task-side folds' + (front ? ' has-front' : '')} aria-label={label} onKeyDown={leave && ((e) => { if (e.key === 'Escape' && !e.defaultPrevented && (e.target as Element).closest('.el-tabs')) { e.preventDefault(); leave(); } })}>
      {front}
      {above}
      <ElementTabs {...tabs} off={off || !!front} />
    </aside>
  );
}
