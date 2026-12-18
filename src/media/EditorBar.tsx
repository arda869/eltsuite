import { useState, type ReactNode } from 'react';
import { UiIcon } from '../components/UiIcon';
import { Chevron } from '../components/Chevron';
import { openMenuAt, type MenuItem } from '../components/ContextMenu';
import { MessagesButton } from '../components/MessagesButton';
import { HelpMenu } from '../help/HelpMenu';

// The top bar of the Recording and Video editors, built the same way as every top bar (board 09):
// where you are on the left, the tools for this editor next (every one 36 px high, its label beside
// its icon, the main action filled, menus with the one chevron), then your things on the right.

type ToolProps = {
  label: string;
  icon?: string;
  iconNode?: ReactNode;
  // Icon only, with the name as a tooltip (Shortcuts, •••).
  iconOnly?: boolean;
  primary?: boolean;
  active?: boolean;
  disabled?: boolean;
  tip?: string;
  // The accessible name, when it says more than the label (Save project).
  name?: string;
  expanded?: boolean;
  onClick?: () => void;
  // A menu under the button. Its chevron turns while it is open.
  menu?: () => MenuItem[];
  className?: string;
};

export function EditorTool({ label, icon, iconNode, iconOnly, primary, active, disabled, tip, name, expanded, onClick, menu, className }: ToolProps) {
  const [open, setOpen] = useState(false);
  return (
    <button
      type="button"
      className={'sx-tool' + (iconOnly ? ' sx-tool-ic' : '') + (primary ? ' primary' : '') + (active || open ? ' on' : '') + (className ? ' ' + className : '')}
      disabled={disabled}
      aria-label={name ?? label}
      data-tip={tip ?? label}
      aria-haspopup={menu ? 'menu' : undefined}
      aria-expanded={menu ? open : expanded}
      onClick={(e) => {
        if (!menu) return onClick?.();
        setOpen(true);
        openMenuAt(e.currentTarget, menu(), () => setOpen(false));
      }}
    >
      {iconNode ?? (icon ? <UiIcon name={icon} size={16} /> : null)}
      {!iconOnly && <span className="sx-tool-l">{label}</span>}
      {menu && !iconOnly && <Chevron open={open} />}
    </button>
  );
}

// Your things, at the right end of the bar: Messages and Help, after a hairline.
export function EditorBarYours() {
  return (
    <>
      <span className="sx-dv" aria-hidden="true" />
      <span className="sx-yours">
        <MessagesButton />
        <HelpMenu />
      </span>
    </>
  );
}
