import './editor-pane.css';
import type { ReactNode } from 'react';
import { UiIcon } from '../components/UiIcon';

// The rows of the pane at the right of a recording and a video: a setting with its value and its slider, a choice of
// two or three, a switch, and the things to do with what was clicked.
export const Row = ({ label, value, children }: { label: string; value: string; children: ReactNode }) => <label className="sx-set"><span>{label}</span><b>{value}</b>{children}</label>;
export const Choice = ({ label, names, value, onPick, off }: { label: string; names: string[]; value: number; onPick: (i: number) => void; off?: boolean }) => (
  <div className="sx-set"><span>{label}</span>
    <span className="seg small-seg" role="group" aria-label={label}>{names.map((l, i) => <button key={l} type="button" disabled={off} aria-pressed={value === i} className={value === i ? 'on' : ''} onClick={() => onPick(i)}>{l}</button>)}</span>
  </div>
);
export const Flip = ({ label, on, set }: { label: string; on: boolean; set: (v: boolean) => void }) => <label className="switch-row"><span>{label}</span><input type="checkbox" role="switch" checked={on} onChange={(e) => set(e.target.checked)} /></label>;
export const Do = ({ children, icon, off, danger, onClick }: { children: ReactNode; icon: ReactNode; off?: boolean; danger?: boolean; onClick: () => void }) => (
  <button type="button" className={'sx-do' + (danger ? ' danger' : '')} disabled={off} onClick={onClick}>{typeof icon === 'string' ? <UiIcon name={icon} size={16} /> : icon}{children}</button>
);
