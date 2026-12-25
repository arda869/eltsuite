import { useEffect, useState, type MouseEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { APP_COLOURS } from '../components/suiteIcons';
import { AppLogo } from '../components/AppGrid';
import { UiIcon } from '../components/UiIcon';
import { getClass } from '../lib/classes';
import { Chevron } from '../components/Chevron';
import { openMenuAt, type MenuItem } from '../components/ContextMenu';
import { MessagesButton } from '../components/MessagesButton';
import { HelpMenu } from '../help/HelpMenu';
import { AccountMenu, AppsGridButton, useAppColour } from '../components/TopBar';
import './editor-bar.css';
import { DocumentMenuBar, type DocumentMenuItem } from '../components/DocumentMenuBar';
import { WinCloseIcon } from '../components/Window';

// The top bar of the Recording and Video editors, built the same way as every top bar (board 09):
// where you are on the left, the tools for this editor next (every one 36 px high, its label beside
// its icon, the main action filled, menus with the one chevron), then your things on the right.

// The top left of everything Media Editor opens, as src/identity.css builds it for a file: the app's icon,
// which goes back, then the title with its menus (File, Edit…) under it, as in a document. The small line says
// the kind and where it lives; saved is only for what is happening now.
export function EditorMark({ kind, kindName, where, saved, back, menus, children }: {
  menus?: ReactNode; // its menus (File, Edit…) under the title, as in every file; the small line is then beside the title
  kind: 'audio' | 'video';
  kindName?: string;
  where?: string;
  saved?: string;
  back: { label: string; to: string; state?: unknown; name?: string; onClick?: (e: MouseEvent) => void };
  children: ReactNode;
}) {
  useAppColour(APP_COLOURS.media);
  return (
    <span className="ed-mark">
      <Link to={back.to} state={back.state} className="suite-icon can-back" aria-label={back.name ?? back.label} data-tip={back.label} onClick={back.onClick}>
        <AppLogo k="media" size={menus ? 32 : 28} />
        <span className="suite-back" aria-hidden="true"><UiIcon name="back" size={16} /></span>
      </Link>
      <span className="ed-names">
        <span className={menus ? 'ed-top' : 'ed-stack'}>
        {children}
        <span className="ed-line">
          <span>{menus && where ? where : `${kindName ?? (kind === 'video' ? 'Video' : 'Recording')}${where ? ` · ${where}` : ''}`}</span>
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

// The one bar of the Recording editor and video mode, its zones always in this order: where you are with its menus
// under the name (File, Edit, Add and Help), anything it has to say, this mode's tools, Save, then your things.
// The shortcuts are in Help and open with ?. children: what opens under the bar.
export function EditorBar({ mark, name, menus, menusLabel, status, keys, tools, save, main, children }: {
  mark: MarkProps;
  name: ReactNode;
  menus: { label: string; items: DocumentMenuItem[] }[];
  menusLabel: string;
  status?: ReactNode;
  keys: { open: boolean; set: (f: (v: boolean) => boolean) => void; groups: KeyGroup[] };
  tools?: ReactNode;
  save?: { disabled?: boolean; tip?: string; onClick: () => void };
  main?: { label: string; icon: string; tip: string; disabled?: boolean; onClick: () => void }; // comes last and is filled, in place of Save
  children?: ReactNode;
}) {
  return (
    <div className="sx-bar">
      <EditorMark {...mark} menus={<DocumentMenuBar label={menusLabel} menus={menus} onShortcuts={() => keys.set(() => true)} />}>{name}</EditorMark>
      <span className="sx-fill" />
      {status}
      <span className="sx-tools">
        {tools}
        {save && <EditorTool primary={!main} icon="check" label="Save" tip={save.tip} disabled={save.disabled} onClick={save.onClick} />}
        {main && <EditorTool primary {...main} />}
      </span>
      <EditorBarYours />
      {keys.open && (
        <div className="sx-keys" role="dialog" aria-label="Shortcuts">
          <span className="sx-keys-h">
            <strong>Shortcuts</strong>
            <button type="button" className="sx-x" onClick={() => keys.set(() => false)} aria-label="Close" data-tip="Close (Esc)"><WinCloseIcon /></button>
          </span>
          <div className="sx-keys-grid">
            {keys.groups.map(([g, list]) => (
              <section key={g}>
                <h5>{g}</h5>
                {list.map(([k, what]) => (
                  <span key={k + what} className="sx-key">
                    <span className="sx-kbd">
                      {k.split(/ |(?<=\w)\+/).map((x, i) => (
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
  );
}
