import type { ReactNode } from 'react';
import { UiIcon } from '../components/UiIcon';
import './actions-panel.css';

/** One thing the Actions panel can do: an icon, a name, one line on what it does. */
export type ActionTile = {
  id: string;
  /** A UiIcon name, or a drawn mark. */
  icon: string | ReactNode;
  name: string;
  what: string;
  onClick: () => void;
  disabled?: boolean;
  /** Why it can’t be used just now, shown in place of what it does. */
  why?: string;
};

/**
 * Keeps the open Actions menu on the screen. The menu is wider than its button and the button sits on
 * the left of the bar, so the menu starts at the button and moves left only as far as it must to fit.
 * Use it as the onToggle of the menu's details.
 */
export function placeActionsMenu(menu: HTMLDetailsElement | null) {
  const panel = menu?.open ? menu.querySelector<HTMLElement>('.lesson-support-actions') : null;
  if (!menu || !panel) return;
  panel.style.right = 'auto';
  panel.style.left = '0px';
  const from = menu.getBoundingClientRect().left, width = panel.getBoundingClientRect().width, edge = 12;
  panel.style.left = Math.max(edge - from, Math.min(0, window.innerWidth - edge - width - from)) + 'px';
}

/**
 * The Actions panel: a grid of tiles for the AI jobs on a lesson. The top bar renders it inside its
 * Actions menu (`LessonEditor`, `FileLessonAi`); choosing a tile closes the menu through onChosen.
 */
export function ActionsPanel({ tiles, footnote, onChosen, label = 'Actions' }: { tiles: ActionTile[]; footnote?: ReactNode; onChosen?: () => void; label?: string }) {
  return <div className="actions-panel" role="group" aria-label={label}>
    <div className="actions-grid">
      {tiles.map(tile => <button key={tile.id} type="button" className="actions-tile" disabled={tile.disabled} aria-labelledby={`actions-name-${tile.id}`} aria-describedby={`actions-what-${tile.id}`} onClick={() => { tile.onClick(); onChosen?.(); }}>
        <span className="actions-tile-icon" aria-hidden="true">{typeof tile.icon === 'string' ? <UiIcon name={tile.icon} size={20} /> : tile.icon}</span>
        <span className="actions-tile-text">
          <strong id={`actions-name-${tile.id}`}>{tile.name}</strong>
          <span id={`actions-what-${tile.id}`}>{tile.disabled && tile.why ? tile.why : tile.what}</span>
        </span>
      </button>)}
    </div>
    {footnote && <p className="actions-footnote">{footnote}</p>}
  </div>;
}
