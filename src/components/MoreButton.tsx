import { useState } from 'react';
import { moreRef, openMore, type MenuItem } from './ContextMenu';
import { UiIcon } from './UiIcon';
import './class-page.css';

// The one ⋯ on a row, a topic, a learner, a post and the class. A right-click on its row (data-menu-row) opens the same list.
export function MoreButton({ label, items, disabled }: { label: string; items: (button: HTMLElement) => MenuItem[]; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <button type="button" ref={moreRef(items)} className={'icon-btn cw-more' + (open ? ' on' : '')} aria-label={label} aria-haspopup="menu" aria-expanded={open} disabled={disabled} onClick={(e) => { const b = e.currentTarget; setOpen(true); openMore(b, items(b), () => setOpen(false)); }}>
      <UiIcon name="more" size={18} />
    </button>
  );
}
