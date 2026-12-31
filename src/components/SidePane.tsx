import type { ReactNode } from 'react';
import { PanelToggle, usePanels } from './PanelToggles';
import { WinCloseIcon } from './Window';
import { PaneResizer, usePaneWidths } from './PaneResizer';
import '../editor/lesson-editor-shell.css';
import { usePhone } from '../lib/useMedia';
import { PhoneSheet } from './phone/PhoneSheet';
import './side-pane.css';

// The settings on the right of a file, exactly as in the lesson editor: the same divider to drag, the
// same handle on it to fold the pane away, the same movement, width and padding. The width is one for
// every app on this device; folded or open is remembered for each (usePanels with its own key).
// The page around it takes the class side-pane-shell, so a narrow window lays the pane over the page
// as it does in a lesson (src/cohesion.css). On a phone it is a sheet from the bottom, opened by a button at the page's
// foot (<PhoneFoot>), and the page stays in sight above it.

export type SidePanels = ReturnType<typeof usePanels>;
export { usePanels };

export function SidePaneLayout<T extends string>({ panels, label, tabs, tab, onTab, pane, sheet: high, outline, children }: {
  panels: SidePanels; label: string; tabs?: [T, string][]; tab?: T; onTab?: (t: T) => void; pane: ReactNode; /** How high its sheet is on a phone. */ sheet?: string; /** A list down the left, as the lesson editor has its tasks: folded, dragged wider and laid over a narrow page the same way. Not on a phone. */ outline?: { label: string; list: ReactNode }; children: ReactNode;
}) {
  const panes = usePaneWidths();
  const what = label[0].toLowerCase() + label.slice(1), sheet = usePhone() && panels.compact;
  const tabRow = tabs && (
    <div className={'tabs side-tabs' + (panels.compact && !sheet ? ' with-close' : '')} role="tablist" aria-label={label}>
      {tabs.map(([k, name]) => <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => onTab?.(k)}>{name}</button>)}
    </div>
  );
  if (sheet) return (
    <div className="lesson-editor-shell lesson-layout no-left no-right" data-sheet-open={panels.right || undefined}>
      <div className="center-col">{children}</div>
      {panels.right && (
        <PhoneSheet title={label} clear className="side-sheet" style={high ? { ['--sheet-h' as string]: high } : undefined} onClose={panels.toggleRight}>
          {tabRow}
          <div className="lesson-settings__panel" key={tab}>{pane}</div>
        </PhoneSheet>
      )}
    </div>
  );
  return (
    <div className={'lesson-editor-shell lesson-layout' + panels.cls} style={panes.style}>
      {outline && <nav className="task-list side-outline" aria-label={outline.label}>{outline.list}</nav>}
      {outline && panels.left && !panels.compact && <PaneResizer side="left" label={`Resize ${outline.label.toLowerCase()}`} width={panes.widths.left} onWidth={(w) => panes.set('left', w)} onReset={() => panes.reset('left')} />}
      <div className="center-col">
        {outline && <div className="panel-toggles"><PanelToggle side="left" open={panels.left} onClick={panels.toggleLeft} label={'the ' + outline.label[0].toLowerCase() + outline.label.slice(1)} /></div>}
        <div className="panel-toggles"><PanelToggle side="right" open={panels.right} onClick={panels.toggleRight} label={'the ' + what} /></div>
        {children}
      </div>
      {panels.right && !panels.compact && <PaneResizer side="right" width={panes.widths.right} onWidth={(w) => panes.set('right', w)} onReset={() => panes.reset('right')} />}
      <aside className="task-side folds" aria-label={label}>
        <div className="lesson-settings">
          {panels.compact && <button type="button" className="win-x side-close" aria-label={`Close ${what}`} data-tip="Close" onClick={panels.toggleRight}><WinCloseIcon /></button>}
          {tabRow}
          <div className="lesson-settings__panel" key={tab}>{pane}</div>
        </div>
      </aside>
    </div>
  );
}
