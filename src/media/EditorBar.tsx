import { useEffect, useState, type MouseEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { APP_COLOURS } from '../components/suiteIcons';
import { AppLogo, Shape } from '../components/AppGrid';
import { UiIcon } from '../components/UiIcon';
import { getClass } from '../lib/classes';
import { Chevron } from '../components/Chevron';
import { openMenuAt, type MenuItem } from '../components/ContextMenu';
import { MessagesButton } from '../components/MessagesButton';
import { HelpMenu } from '../help/HelpMenu';
import { AccountMenu, AppsGridButton, useWindowColour } from '../components/TopBar';

// The top bar of the Recording and Video editors, built the same way as every top bar (board 09):
// where you are on the left, the tools for this editor next (every one 36 px high, its label beside
// its icon, the main action filled, menus with the one chevron), then your things on the right.

// The top left of everything Media Editor opens, as src/identity.css builds it for a file: the app's icon,
// which goes back, then a tile for the kind (a microphone or a screen with a play sign), then the title
// above one small line: the kind, where it lives and whether it is saved.
export function EditorMark({ kind, kindName, where, saved, back, menus, children }: {
  menus?: ReactNode; // its menus (File, Edit…) under the title, as in every file; the small line is then beside the title
  kind: 'audio' | 'video';
  kindName?: string;
  where?: string;
  saved?: string;
  back: { label: string; to: string; state?: unknown; name?: string; onClick?: (e: MouseEvent) => void };
  children: ReactNode;
}) {
  // The windows opened here take the Media Editor's colour; the dark workspace keeps its own.
  useWindowColour(APP_COLOURS.media);
  return (
    <span className="ed-mark">
      <Link to={back.to} state={back.state} className="suite-icon can-back" aria-label={back.name ?? back.label} data-tip={back.label} onClick={back.onClick}>
        <AppLogo k="media" size={28} />
        <span className="suite-back" aria-hidden="true"><UiIcon name="back" size={16} /></span>
      </Link>
      <span className="ed-kind" data-kind={kind} aria-hidden="true"><Shape icon={kind} size={20} /></span>
      <span className="ed-names">
        <span className={menus ? 'ed-top' : 'ed-stack'}>
        {children}
        <span className="ed-line">
          <span>{kindName ?? (kind === 'video' ? 'Video' : 'Recording')}{where ? ` · ${where}` : ''}</span>
          {saved && <span role="status">{' · '}{saved}</span>}
        </span>
        </span>
        {menus && <div className="sx-menus">{menus}</div>}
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

// Your things, at the right end of the bar, as inside every file: Messages, Help, the apps and you.
export function EditorBarYours() {
  return (
    <>
      <span className="sx-dv" aria-hidden="true" />
      <span className="sx-yours">
        <MessagesButton />
        <HelpMenu />
        <AppsGridButton current="media" />
        <AccountMenu />
      </span>
    </>
  );
}

export type KeyGroup = [string, [string, string][]];
type MarkProps = Omit<Parameters<typeof EditorMark>[0], 'children'>;

// The one bar of the Recording editor and video mode, its zones always in this order: where you are, anything
// it has to say, Shortcuts, this mode's tools, Save, •••, then your things. Video mode's menus (File, Edit,
// Add, Help) have a row of their own under it, as inside a lesson or a document. children: what opens under
// the bar (the card that asks how to save).
export function EditorBar({ mark, name, menus, status, keys, tools, save, more, children }: {
  mark: MarkProps;
  name: ReactNode;
  menus?: ReactNode;
  status?: ReactNode;
  keys: { open: boolean; set: (f: (v: boolean) => boolean) => void; groups: KeyGroup[] };
  tools: ReactNode;
  save: { disabled?: boolean; tip?: string; onClick: () => void };
  more: { label: string; menu: () => MenuItem[] };
  children?: ReactNode;
}) {
  return (
    <>
      <div className="sx-bar">
        <EditorMark {...mark} menus={menus}>{name}</EditorMark>
        {status}
        <span className="sx-fill" />
        <span className="sx-tools">
          <EditorTool iconOnly icon="keyboard" label="Shortcuts" tip="Shortcuts (?)" active={keys.open} expanded={keys.open} onClick={() => keys.set((v) => !v)} />
          {tools}
          <EditorTool primary icon="check" label="Save" tip={save.tip} disabled={save.disabled} onClick={save.onClick} />
          <EditorTool iconOnly icon="more" label={more.label} menu={more.menu} />
        </span>
        <EditorBarYours />
        {keys.open && (
          <div className="sx-keys" role="dialog" aria-label="Shortcuts">
            <span className="sx-keys-h">
              <strong>Shortcuts</strong>
              <button type="button" className="sx-x" onClick={() => keys.set(() => false)} aria-label="Close">
                ×
              </button>
            </span>
            <div className="sx-keys-grid">
              {keys.groups.map(([g, list]) => (
                <section key={g}>
                  <h5>{g}</h5>
                  {list.map(([k, what]) => (
                    <span key={k + what} className="sx-key">
                      <span className="sx-kbd">
                        {k.split(' ').map((x, i) => (
                          <kbd key={i}>{x}</kbd>
                        ))}
                      </span>
                      <span>{what}</span>
                    </span>
                  ))}
                </section>
              ))}
            </div>
          </div>
        )}
        {children}
      </div>
    </>
  );
}
