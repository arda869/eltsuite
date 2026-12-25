import type { ReactNode } from 'react';
import { Chevron } from './Chevron';
import '../editor/element-bar.css';

// One folding part of a settings panel, with the same row as the lesson editor's settings (PFold in ElementPanel): one open at a time.
export function Fold({ id, title, open, setOpen, children, badge }: { id: string; title: string; open: string; setOpen: (v: string) => void; children: ReactNode; /** What is set now, at the end of the row. */ badge?: ReactNode }) {
  const on = open === id;
  return (
    <section className={'el-fold' + (on ? ' on' : '')}>
      <button type="button" className="el-fold-top" aria-expanded={on} onClick={() => setOpen(on ? '' : id)}>
        <Chevron side open={on} /><b>{title}</b>{badge && <small>{badge}</small>}
      </button>
      {on && <div className="el-sec-body">{children}</div>}
    </section>
  );
}
