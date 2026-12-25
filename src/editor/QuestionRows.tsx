import { useState, type ReactNode } from 'react';
import { Chevron } from '../components/Chevron';
import { PRow, PRows } from './ElementPanel';

// The questions of a reflection or a questionnaire, in its settings: a row for each, its words on one line.
// Press a row to open it; one is open at a time. The last row adds a question, and opens it.
export function QuestionRows({ items, add, onAdd, onRemove, onMove, children }: { items: { id: string; words: string; kind: string }[]; /** “Add a question”. */ add: string; onAdd: () => void; onRemove: (i: number) => void; onMove: (from: number, to: number) => void; children: (i: number) => ReactNode }) {
  const [open, setOpen] = useState<number | null>(items.length === 1 && !items[0].words.trim() ? 0 : null);
  return (
    <PRows label="Questions" add={add} onAdd={() => { onAdd(); setOpen(items.length); }}>
      {items.map((q, i) => (
        <PRow key={q.id} name="question" onRemove={() => { onRemove(i); setOpen(null); }}>
          <div className={'el-q' + (open === i ? ' is-open' : '')}>
            <button type="button" className="el-q-top" aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}>
              <Chevron side open={open === i} />
              <span><b>{q.words.trim() || 'New question'}</b><small>{q.kind}</small></span>
            </button>
            {open === i && (
              <div className="el-q-body">
                {children(i)}
                {items.length > 1 && (
                  <span className="el-two">
                    <button type="button" className="btn small-btn" disabled={i === 0} onClick={() => { onMove(i, i - 1); setOpen(i - 1); }}>Move up</button>
                    <button type="button" className="btn small-btn" disabled={i === items.length - 1} onClick={() => { onMove(i, i + 1); setOpen(i + 1); }}>Move down</button>
                  </span>
                )}
              </div>
            )}
          </div>
        </PRow>
      ))}
    </PRows>
  );
}

/** The answers learners choose from: a box a row. */
export function OptionRows({ label = 'Answers', options, min = 2, placeholder = 'Answer', set, beside, onRemoved }: { label?: string; options: string[]; min?: number; placeholder?: string; set: (options: string[]) => void; /** Something at the end of each row (its points). */ beside?: (i: number) => ReactNode; onRemoved?: (i: number, options: string[]) => void }) {
  return (
    <PRows label={label} add="Add an answer" onAdd={() => set([...options, ''])}>
      {options.map((o, k) => (
        <PRow key={k} name="answer" fixed={options.length <= min} onRemove={() => { const next = options.filter((_, j) => j !== k); if (onRemoved) onRemoved(k, next); else set(next); }}>
          <span className="el-crit">
            <span><input aria-label={`Answer ${k + 1}`} value={o} placeholder={`${placeholder} ${k + 1}`} onChange={(e) => set(options.map((x, j) => (j === k ? e.target.value : x)))} /></span>
            {beside && <span className="is-n">{beside(k)}</span>}
          </span>
        </PRow>
      ))}
    </PRows>
  );
}

export function moved<T>(list: T[], from: number, to: number) {
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}
