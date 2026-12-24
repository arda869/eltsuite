import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

// Where a link leads when what it opens isn't there, or isn't there yet: what happened, what to do, and one way on.
export function NotHere({ title, children, home, action }: { title: string; children?: ReactNode; /** For a learner who is signed in: a button to their class. */ home?: boolean; action?: ReactNode }) {
  return (
    <section className="paper-lesson-card" role="status">
      <h1 className="page-title">{title}</h1>
      {children && <p>{children}</p>}
      {(home || action) && <span className="paper-lesson-acts">{home && <Link className="btn primary" to="/">Go to my class</Link>}{action}</span>}
    </section>
  );
}
