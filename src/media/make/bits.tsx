import { useId, useState, type ReactNode } from 'react';
import { Chevron } from '../../components/Chevron';

// Small parts both kinds share: a field with its name above it, a group that opens, a heading in the pane.
export const Field = ({ label, children }: { label: string; children: ReactNode }) => <label className="mks-f"><span>{label}</span>{children}</label>;
export function More({ label = 'More settings', children, start = false }: { label?: string; children: ReactNode; start?: boolean }) {
  const [open, setOpen] = useState(start), id = useId();
  return <>
    <button type="button" className="mks-more" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}><span>{label}</span><Chevron open={open} /></button>
    {open && <div className="mks-group" id={id}>{children}</div>}
  </>;
}
export const Head = ({ children, end }: { children: ReactNode; end?: ReactNode }) => <div className="mks-h"><h3>{children}</h3>{end}</div>;
export const Rule = () => <div className="mks-rule" />;
