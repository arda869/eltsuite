import { useState, type ReactNode } from 'react';
import type { ClassDoc } from '../lib/classes';
import { theme } from '../lib/themes';
import { CoverArt } from './Covers';
import { Select, type Option } from './Select';
import { UiIcon } from './UiIcon';
import './class-pick.css';

// “Which class?” is asked one way everywhere: a row for each class, with its cover, its name, and its level and
// learners. ClassRows is the list; where there is only room for a drop-down, ClassSelect has the same rows in it.

export type PickClass = Pick<ClassDoc, 'id' | 'name'> & Partial<Pick<ClassDoc, 'level' | 'learnerCount' | 'cover' | 'themeColor'>>;

export const learnersOf = (c: PickClass) => (c.learnerCount === 1 ? '1 learner' : `${c.learnerCount ?? 0} learners`);
export const classLine = (c: PickClass) => [c.level, learnersOf(c)].filter(Boolean).join(' · ');
export const ClassPic = ({ c }: { c: PickClass }) => <span className="cls-pic" aria-hidden="true" style={{ ['--accent' as string]: theme(c.themeColor).accent }}><CoverArt cover={c.cover} classId={c.id} /></span>;

export function ClassRows({ classes, picked, onPick, label, many = false, disabled, line }: { /** In place of a class’s level and learners. */ line?: (id: string) => string | undefined; classes: PickClass[]; picked: string[]; onPick: (id: string) => void; label: string; /** More than one can be chosen. */ many?: boolean; disabled?: boolean }) {
  const [q, setQ] = useState('');
  const find = q.trim().toLowerCase(), shown = find ? classes.filter((c) => `${c.name} ${c.level ?? ''}`.toLowerCase().includes(find)) : classes;
  return <div className="cls-rows">
    {classes.length > 7 && <label className="cls-find"><UiIcon name="search" size={16} /><input type="search" value={q} placeholder="Search your classes" aria-label="Search your classes" onChange={(e) => setQ(e.target.value)} /></label>}
    <div className="cls-list" role="group" aria-label={label}>
      {shown.map((c) => { const on = picked.includes(c.id); return <ClassRow key={c.id} c={c} on={on} line={line?.(c.id)} disabled={disabled} onClick={() => onPick(c.id)} {...(many ? { role: 'checkbox', 'aria-checked': on } : { 'aria-pressed': on })} />; })}
      {!shown.length && <p className="hint">No matches. Try another name.</p>}
    </div>
  </div>;
}

/** One class. `line` in place of its level and learners; `end` in place of the tick. */
export function ClassRow({ c, on, line, end, className = '', ...rest }: { c: PickClass; on: boolean; line?: string; end?: ReactNode } & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'type'>) {
  return <button type="button" className={`cls-row${on ? ' on' : ''} ${className}`.trim()} {...rest}>
    <ClassPic c={c} /><span className="cls-t"><b>{c.name}</b><small>{line ?? classLine(c)}</small></span>
    <span className="cls-end" aria-hidden="true">{on ? <UiIcon name="check" size={18} /> : end}</span>
  </button>;
}

/** The same rows in a drop-down. `first` and `last` are the choices that aren't a class (“No class”). */
export function ClassSelect({ classes, value, onChange, label = 'Class', placeholder = 'Choose a class', first, last, note, ...rest }: {
  classes: PickClass[]; value: string; onChange: (id: string) => void; label?: string; placeholder?: string; first?: string; last?: string; /** A word after a class's line, such as “this class”. */ note?: (c: PickClass) => string | undefined;
  disabled?: boolean; className?: string; caption?: ReactNode;
}) {
  const none = (name: string): Option<string> => ({ v: '', label: name });
  return <Select value={value} label={label} placeholder={placeholder} onChange={onChange} listWidth={280} {...rest}
    options={[...(first ? [none(first)] : []), ...classes.map((c): Option<string> => ({ v: c.id, label: c.name, hint: [classLine(c), note?.(c)].filter(Boolean).join(' · '), pic: <ClassPic c={c} /> })), ...(last ? [none(last)] : [])]} />;
}
