import { useEffect, useState, type MouseEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { APP_MARKS, AppGlyph, AppLogo, appLogoStroke } from '../components/AppGrid';
import { UiIcon } from '../components/UiIcon';
import { getClass } from '../lib/classes';
import { Chevron } from '../components/Chevron';
import { openMenuAt, type MenuItem } from '../components/ContextMenu';
import { MessagesButton } from '../components/MessagesButton';
import { HelpMenu } from '../help/HelpMenu';

// The top bar of the Recording and Video editors, built the same way as every top bar (board 09):
// where you are on the left, the tools for this editor next (every one 36 px high, its label beside
// its icon, the main action filled, menus with the one chevron), then your things on the right.

// The top left of everything Media Editor opens, as src/identity.css builds it for a file: the app's icon,
// which goes back, then a tile for the kind (a microphone or a screen with a play sign), then the title
// above one small line: the kind, where it lives and whether it is saved.
export function EditorMark({ kind, kindName, where, saved, back, children }: {
  kind: 'audio' | 'video';
  kindName?: string;
  where?: string;
  saved?: string;
  back: { label: string; to: string; state?: unknown; name?: string; onClick?: (e: MouseEvent) => void };
  children: ReactNode;
}) {
  return (
    <span className="ed-mark">
      <Link to={back.to} state={back.state} className="suite-icon can-back" aria-label={back.name ?? back.label} data-tip={back.label} onClick={back.onClick}>
        <AppLogo k="media" size={28} />
        <span className="suite-back" aria-hidden="true"><UiIcon name="back" size={16} /></span>
      </Link>
      <span className="ed-kind" data-kind={kind} aria-hidden="true"><AppGlyph glyph={kind === 'video' ? APP_MARKS.video : APP_MARKS.recordings} size={17} strokeWidth={appLogoStroke(36)} /></span>
      <span className="ed-names">
        {children}
        <span className="ed-line">
          <span>{kindName ?? (kind === 'video' ? 'Video' : 'Recording')}{where ? ` · ${where}` : ''}</span>
          {saved && <span role="status">{' · '}{saved}</span>}
        </span>
      </span>
    </span>
  );
}

// Where a recording or a video lives, in words: its class, or My Files.
export function useMediaPlace(classId: string) {
  const mine = !classId || classId.startsWith('user:');
  const [name, setName] = useState('');
  useEffect(() => {
    setName('');
    if (mine) return;
    let on = true;
    void getClass(classId).then((c) => on && setName(c?.name ?? ''), () => {});
    return () => void (on = false);
  }, [classId, mine]);
  return mine ? 'My Files' : name;
}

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
