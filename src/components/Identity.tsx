import { Window } from './Window';
import { showUndo } from './UndoToast';
import { createContext, useContext, useId, useMemo, useState } from 'react';
import { IDENTITY_COLOURS, cleanIdentity, newIdentityId, refText, resolveRef, type ActivityIdentity, type RefAttrs, type RefTarget, type RefView } from '../lib/identity';
import { iconSvg, searchIcons } from '../lib/identityIcons';
import './identity.css';

// The lesson a reference is read in: the activities it can point at and the versions this
// activity has. Without one (a message, a copy on its own), references show their last label.
// strict: the editor, where a reference whose target has gone is flagged. Elsewhere it shows its
// last label quietly (a learner may simply not see the target yet).
export type RefsValue = { targets: RefTarget[] | null; versions: string[]; here?: string; strict?: boolean };
export const RefsContext = createContext<RefsValue>({ targets: null, versions: [] });
export const useRefs = () => useContext(RefsContext);

export function Svg({ icon, size = '1em', stroke = 1.9 }: { icon: string; size?: string; stroke?: number }) {
  const html = iconSvg(icon, size, stroke);
  return html ? <span className="aid-ic" aria-hidden="true" dangerouslySetInnerHTML={{ __html: html }} /> : null;
}

// The Learner A / B sign: the letter in a circle. A is solid, B an outline, others a double outline.
export function VersionSign({ v }: { v: string }) {
  return <span className="vsign" data-v={v}>{v}</span>;
}
// “Learner A”, “Version B”: the word, then the letter in its circle. The letter is shown once.
export function VersionName({ word, v }: { word: 'Learner' | 'Version'; v: string }) {
  return <span className="vname">{word} <VersionSign v={v} /></span>;
}

// The identity above a task heading.
export function IdentityMark({ identity, onClick }: { identity?: ActivityIdentity | null; onClick?: () => void }) {
  if (!identity) return null;
  const body = <>{identity.icon && <Svg icon={identity.icon} size="1.15em" stroke={2} />}<span>{identity.name}</span></>;
  return onClick ? (
    <button type="button" className="aid-mark" style={{ ['--aid' as string]: identity.colour }} onClick={onClick} title="Change the label">{body}</button>
  ) : (
    <span className="aid-mark" style={{ ['--aid' as string]: identity.colour }}>{body}</span>
  );
}

// An inline reference, at the size and baseline of a question number.
export function RefChip({ view, onClick, editing }: { view: RefView; onClick?: () => void; editing?: boolean }) {
  const text = refText(view);
  const tip = view.missing ? 'This activity is no longer in the lesson. Choose another or remove the reference.' : view.title ? `${text}: ${view.title}` : text;
  const inner = view.version ? (
    <span className="aref-t"><VersionName word="Learner" v={view.version} /></span>
  ) : (
    <>{view.icon && <Svg icon={view.icon} size="1.05em" stroke={2.1} />}<span className="aref-t">{view.label}{view.n ? <> <b>{view.n}</b></> : null}</span></>
  );
  const cls = 'aref' + (view.version ? ' aref-v' : '') + (view.icon ? ' has-icon' : '') + (view.missing ? ' is-missing' : '') + (editing ? ' is-editing' : '');
  const style = view.colour && !view.missing ? { ['--aid' as string]: view.colour } : undefined;
  return onClick ? (
    <button type="button" className={cls} style={style} title={tip} aria-label={view.missing ? `${text}, missing` : text} onClick={onClick}>{inner}</button>
  ) : (
    <span className={cls} style={style} title={tip}>{inner}</span>
  );
}

export function useRefView(attrs: RefAttrs) {
  const { targets, strict } = useRefs();
  return useMemo(() => {
    const v = resolveRef(attrs, targets);
    return v.missing && !strict ? { ...v, missing: false, id: undefined } : v;
  }, [attrs, targets, strict]);
}

// ----------------------------------------------------------------------------- choosing an identity

// The labels most teachers want, ready to press.
const READY: ActivityIdentity[] = [
  { id: 'aid-speaking', name: 'Speaking', colour: '#a1531b', icon: 'speaking' },
  { id: 'aid-listening', name: 'Listening', colour: '#7a4fa3', icon: 'listening' },
  { id: 'aid-reading', name: 'Reading', colour: '#1f6aa5', icon: 'reading' },
  { id: 'aid-writing', name: 'Writing', colour: '#a83f6b', icon: 'writing' },
  { id: 'aid-grammar', name: 'Grammar', colour: '#4a55a8', icon: 'grammar' },
  { id: 'aid-vocabulary', name: 'Vocabulary', colour: '#2d7a4b', icon: 'vocabulary' },
];
const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

type DialogProps = {
  value: ActivityIdentity | null | undefined;
  used: ActivityIdentity[]; // identities already in this lesson, to reuse
  /** The task’s title, for the preview. */
  title?: string;
  /** How many tasks have this task’s label, this one included. */
  count?: number;
  onSave: (identity: ActivityIdentity | null, scope: 'here' | 'all') => void;
  onClose: () => void;
};

/** A task's label. It opens on the labels that are ready and the ones this lesson has: one press puts one on.
 * “Make a label” and “Change this label” open the name, the colour and the icon in the same window. */
export function IdentityDialog({ value, used, title = '', count = 1, onSave, onClose }: DialogProps) {
  const [making, setMaking] = useState<'new' | 'change' | null>(null);
  const [name, setName] = useState(''), [colour, setColour] = useState(IDENTITY_COLOURS[4].v), [icon, setIcon] = useState(''), [q, setQ] = useState('');
  const colourId = useId();
  const list = searchIcons(q), groups = [...new Set(list.map((i) => i.group))];
  const change = making === 'change' && value;
  const open = (from: ActivityIdentity | null) => { setName(from?.name ?? ''); setColour(from?.colour ?? IDENTITY_COLOURS[4].v); setIcon(from?.icon ?? ''); setQ(''); setMaking(from ? 'change' : 'new'); };
  const save = (scope: 'here' | 'all') => {
    // Changed on this task only, it becomes a label of its own, so the other tasks keep theirs.
    const v = cleanIdentity({ id: change && (scope === 'all' || count < 2) ? change.id : newIdentityId(), name, colour, icon });
    if (v) onSave(v, change ? scope : 'here');
  };
  const takeOff = () => { onSave(null, 'here'); if (value) showUndo('Label taken off.', () => onSave(value, 'here')); };
  const own = used.filter((u) => !READY.some((r) => r.id === u.id));
  const ready = READY.filter((r) => !own.some((u) => sameName(u.name, r.name))).map((r) => used.find((u) => u.id === r.id) ?? r);
  const row = (labels: ActivityIdentity[]) => labels.map((u) => {
    const on = u.id === value?.id;
    return <button key={u.id} type="button" className={'aid-pick' + (on ? ' on' : '')} aria-pressed={on} style={{ ['--aid' as string]: u.colour }} onClick={() => (on ? onClose() : onSave(u, 'here'))}>{u.icon && <Svg icon={u.icon} size="20px" stroke={1.8} />}<span>{u.name}</span></button>;
  });

  if (!making) return (
    <Window key="aid" steady title="Label" className="aid-dialog" contained="keys" onClose={onClose}
      note={value && <button type="button" className="btn" onClick={takeOff}>Take the label off</button>}
      actions={value && <button type="button" className="btn" onClick={() => open(value)}>Change “{value.name}”…</button>}>
      <p className="aid-lead">Say what kind of task this is. The label shows beside its title.</p>
      {own.length > 0 && <section className="aid-set" aria-label="In this lesson"><h3>In this lesson</h3><div className="aid-picks">{row(own)}</div></section>}
      <section className="aid-set" aria-label="Ready to use">{own.length > 0 && <h3>Ready to use</h3>}<div className="aid-picks">{row(ready)}
        <button type="button" className="aid-pick is-new" onClick={() => open(null)}><span>+ Make a label</span></button></div></section>
    </Window>
  );
  const preview = cleanIdentity({ id: 'preview', name: name || 'Your label', colour, icon });
  return (
    <Window key="aid" steady title={change ? 'Change this label' : 'Make a label'} className="aid-dialog" contained="keys" onClose={onClose} onSubmit={() => save('all')}
      note={<button type="button" className="btn" onClick={() => setMaking(null)}>Back</button>}
      actions={<>
        {change && count > 1 && <button type="button" className="btn" disabled={!name.trim()} onClick={() => save('here')}>Only on this task</button>}
        <button type="submit" className="btn primary" disabled={!name.trim()}>{!change ? 'Use this label' : count > 1 ? `Change it on all ${count} tasks` : 'Change the label'}</button>
      </>}>
      <div className="aid-preview" aria-label="How it looks"><b>{title.trim() || 'Task title'}</b>{preview && <IdentityMark identity={preview} />}</div>
      <label className="aid-field">
        <span className="aid-cap">Name</span>
        <input className="input" value={name} maxLength={40} autoFocus placeholder="Role play" onChange={(e) => setName(e.target.value)} />
      </label>
      <div className="aid-field">
        <span className="aid-cap" id={colourId}>Colour</span>
        <div className="aid-colours" role="radiogroup" aria-labelledby={colourId}>
          {IDENTITY_COLOURS.map((c) => (
            <button key={c.v} type="button" role="radio" aria-checked={colour === c.v} aria-label={c.label} title={c.label} className={'aid-swatch' + (colour === c.v ? ' on' : '')} style={{ ['--aid' as string]: c.v }} onClick={() => setColour(c.v)} />
          ))}
        </div>
      </div>
      <div className="aid-field aid-icons-field">
        <div className="aid-icons-top">
          <span className="aid-cap">Icon</span>
          <input className="input aid-search" type="search" value={q} placeholder="Find an icon" aria-label="Find an icon" onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()} />
        </div>
        <div className="aid-icons" style={{ ['--aid' as string]: colour }}>
          {!q && <button type="button" className={'aid-icon none' + (!icon ? ' on' : '')} aria-pressed={!icon} onClick={() => setIcon('')}>No icon</button>}
          {groups.map((g) => (
            <div key={g} className="aid-icon-group" role="group" aria-label={g}>
              <span className="aid-group-cap">{g}</span>
              <div className="aid-icon-row">
                {list.filter((i) => i.group === g).map((i) => (
                  <button key={i.key} type="button" className={'aid-icon' + (icon === i.key ? ' on' : '')} aria-pressed={icon === i.key} title={i.label} onClick={() => setIcon(i.key)}>
                    <Svg icon={i.key} size="22px" stroke={1.8} />
                    <span className="aid-icon-l">{i.label}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
          {!list.length && <p className="hint">No icons match “{q}”. Try a shorter word.</p>}
        </div>
      </div>
    </Window>
  );
}
