import { useState } from 'react';

/** What the codes mean: under a learner’s marked writing, and where a teacher marks on a phone. */
export function CodeKey({ codes }: { codes: { code: string; meaning: string }[] }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="code-key">
      <button type="button" className="btn link small" onClick={() => setOpen((o) => !o)}>
        {open ? 'Hide the code key' : 'What do the codes mean?'}
      </button>
      {open && (
        <span className="code-key-list">
          {codes.map((c) => (
            <span key={c.code}>
              <strong>{c.code}</strong> {c.meaning}
            </span>
          ))}
        </span>
      )}
    </span>
  );
}
