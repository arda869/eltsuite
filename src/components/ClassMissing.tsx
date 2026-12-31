import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ProblemButton } from './ProblemWindow';

/** In place of a class or a lesson that isn't there, under the bar: what happened, and the way back. */
export function ClassMissing({ title, children, detail, onRetry, back }: { title: string; children: ReactNode; detail?: string; onRetry?: () => void; back: { label: string; to: string } }) {
  return (
    <div className="class-missing">
      <h1 className="page-title">{title}</h1>
      <p className="hint">{children}</p>
      {detail && <span className="hint small">{detail}</span>}
      <span style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {onRetry && <button type="button" className="btn" onClick={onRetry}>Try again</button>}
        <Link to={back.to} className="btn primary">{back.label}</Link>
        <ProblemButton />
      </span>
    </div>
  );
}
