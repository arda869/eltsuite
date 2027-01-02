import { useState, type ReactNode } from 'react';
import { UiIcon } from './UiIcon';
import { NSelect } from './Select';
import { PeoplePicker, PersonRow, Window, showToast, type PersonOption } from './Window';
import { copyText } from '../lib/copyText';
import { ShareOut } from './ShareOut';
import './share.css';

// One share window for everything in ELT Suite (board 08, row 54), on the shared window: the kicker
// “Share”, the title “Share ‘name’”, one search for the people to add (chips for the
// chosen), the people with access and what each can do, general access, then Copy link and Done.

export function ShareShell({ name, say = 'Share', onClose, link, linkNote, onEmail, actions, children }: {
  name: string;
  /** What the window is for, before the name: “Send” where something is given to people to do. */
  say?: string;
  onClose: () => void;
  // The link to copy: a string, or a function that makes it (sharing first if it has to).
  link?: string | (() => Promise<string>);
  linkNote?: string;
  /** Opens the email window (components/EmailMaterial). */
  onEmail?: () => void;
  // While people are picked, the buttons that share with them stand where Done is.
  actions?: ReactNode;
  children: ReactNode;
}) {
  const [copyError, setCopyError] = useState('');
  const copy = async () => {
    setCopyError('');
    try {
      const url = typeof link === 'function' ? await link() : link;
      if (!url) return;
      await copyText(url);
      showToast(linkNote || 'Link copied');
    } catch {
      setCopyError('We couldn’t copy the link. Try again.');
    }
  };
  return (
    <Window
      title={<>{say} “{name}”</>}
      label={`${say} “${name}”`}
      onClose={onClose}
      size="md"
      steady
      className="s2"
      bodyClassName="s2-body"
      note={copyError && <span className="s2-msg err" role="alert">{copyError}</span>}
      actions={<>
        {link && <button type="button" className="btn s2-copy" onClick={() => void copy()}><UiIcon name="link" size={16} /> Copy link</button>}
        {link && <ShareOut link={link} title={name} className="btn s2-copy" onSaid={setCopyError} />}
        {onEmail && <button type="button" className="btn s2-copy" onClick={onEmail}><UiIcon name="mail" size={16} /> Send an email</button>}
        {actions ?? <button type="button" className="btn primary s2-done" onClick={onClose}>Done</button>}
      </>}
    >
      {children}
    </Window>
  );
}

export type Pick = PersonOption;

// The “Add people” field: the shared people picker, opening under the field while it is in use,
// with what the chosen people can do at the end of the field.
export function AddPeople({ placeholder, options, picked, onPick, onUnpick, roleSelect, loading, here, unfound }: {
  placeholder: string;
  options: Pick[];
  picked: Pick[];
  onPick: (p: Pick) => void;
  onUnpick: (key: string) => void;
  roleSelect?: ReactNode;
  loading?: boolean;
  here?: string[];
  unfound?: (q: string) => ReactNode;
}) {
  return (
    <PeoplePicker
      popup
      label={placeholder}
      placeholder={placeholder + '…'}
      options={options}
      picked={picked}
      onPick={onPick}
      onUnpick={onUnpick}
      loading={loading}
      here={here}
      unfound={unfound}
      field={picked.length > 0 ? roleSelect : undefined}
    />
  );
}

// One person (or class) with access, and what they can do.
export function AccessRow({ face, name, sub, right }: { face: ReactNode; name: string; sub?: string; right?: ReactNode }) {
  return <PersonRow face={face} name={name} sub={sub} right={right} />;
}

// A role menu that also removes the person, as in the familiar share windows.
export function RoleMenu<K extends string>({ value, roles, onChange, onRemove, label }: { value: K; roles: { k: K; label: string }[]; onChange?: (k: K) => void; onRemove?: () => void; label: string }) {
  if (!onChange && !onRemove) return <span className="s2-fixed">{roles.find((r) => r.k === value)?.label}</span>;
  return (
    <NSelect className="s2-sel" aria-label={label} value={value} onChange={(e) => (e.target.value === '__remove' ? onRemove?.() : onChange?.(e.target.value as K))}>
      {roles.map((r) => <option key={r.k} value={r.k}>{r.label}</option>)}
      {onRemove && <option value="__remove">Remove access</option>}
    </NSelect>
  );
}

// General access: who can open it with the link, as a row like the people above it.
export function GeneralAccess({ open, children, about }: { open: boolean; children: ReactNode; about: string }) {
  return (
    <section className="s2-gen">
      <h3 className="wn-label">General access</h3>
      <div className={'s2-gen-row' + (open ? ' open' : '')}>
        <span className="s2-gen-ic"><UiIcon name={open ? 'link' : 'lock'} size={16} /></span>
        <span className="s2-gen-c">
          <span className="s2-gen-sel">{children}</span>
          <span className="s2-gen-about">{about}</span>
        </span>
      </div>
    </section>
  );
}
