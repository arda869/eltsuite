import { useEffect, useState, type ReactNode } from 'react';
import { Chevron } from '../components/Chevron';

// The one Settings panel every element in a task uses (opened from its bar, src/editor/ElementBar.tsx).
// Its sections always come in this order, and only when the element has something for them.
export const PANEL_SECTIONS = [
  ['answer', 'Answer'],
  ['help', 'Help'],
  ['look', 'Look'],
  ['paper', 'On paper'],
  ['sound', 'Sound'],
  ['more', 'More'],
] as const;
type Key = (typeof PANEL_SECTIONS)[number][0];

export function ElementPanel({ moreOpen = false, ...parts }: Partial<Record<Key, ReactNode>> & { moreOpen?: boolean }) {
  const shown = PANEL_SECTIONS.filter(([k]) => !!parts[k]);
  const onlyMore = shown.length === 1 && shown[0][0] === 'more';
  const [more, setMore] = useState(moreOpen || onlyMore);
  return (
    <>
      {shown.map(([k, title]) =>
        k === 'more' && !onlyMore ? (
          <section key={k} className="el-sec el-sec-more">
            <button type="button" className="el-more-toggle" aria-expanded={more} onClick={() => setMore((v) => !v)}>
              More <Chevron open={more} />
            </button>
            {more && <div className="el-sec-body">{parts[k]}</div>}
          </section>
        ) : (
          <section key={k} className="el-sec" aria-label={title}>
            <h3 className="el-sec-title">{title}</h3>
            <div className="el-sec-body">{parts[k]}</div>
          </section>
        ),
      )}
    </>
  );
}

// A checkbox row: the same everywhere.
export function PCheck({ on, set, children, tip }: { on: boolean; set: (on: boolean) => void; children: ReactNode; tip?: string }) {
  return (
    <label className="el-check" data-tip={tip}>
      <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} />
      <span>{children}</span>
    </label>
  );
}

// A choice of a few: segmented buttons with a label above.
export function PSeg<T extends string>({ label, value, options, set }: { label: string; value: T; options: readonly (readonly [T, string])[] | { value: T; label: string }[]; set: (v: T) => void }) {
  const list = (options as readonly unknown[]).map((o) => (Array.isArray(o) ? { value: o[0] as T, label: o[1] as string } : (o as { value: T; label: string })));
  return (
    <div className="el-field">
      <span className="el-label">{label}</span>
      <span className="el-seg" role="radiogroup" aria-label={label}>
        {list.map((o) => (
          <button key={o.value} type="button" role="radio" aria-checked={value === o.value} className={value === o.value ? 'on' : ''} onClick={() => set(o.value)}>
            {o.label}
          </button>
        ))}
      </span>
    </div>
  );
}

// A labelled text box. `commit` runs as you type, so nothing waits for a button.
export function PField({ label, value, set, placeholder, area = false, rows = 3, aria, inputMode, mono = false }: { label: string; value: string; set: (v: string) => void; placeholder?: string; area?: boolean; rows?: number; aria?: string; inputMode?: 'numeric' | 'text'; mono?: boolean }) {
  const [v, setV] = useState(value);
  // Follow changes made elsewhere (undo, someone else) while this box isn't being typed in.
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    if (!typing) setV(value);
  }, [value, typing]);
  const common = {
    value: v,
    placeholder,
    'aria-label': aria ?? label,
    spellCheck: !mono,
    onFocus: () => setTyping(true),
    onBlur: () => setTyping(false),
    onKeyDown: (e: React.KeyboardEvent) => e.stopPropagation(),
  };
  return (
    <label className="el-field">
      <span className="el-label">{label}</span>
      {area ? (
        <textarea {...common} rows={rows} onChange={(e) => (setV(e.target.value), set(e.target.value))} />
      ) : (
        <input {...common} inputMode={inputMode} onChange={(e) => (setV(e.target.value), set(e.target.value))} />
      )}
    </label>
  );
}

// Hint and feedback, the same for every question.
export function PNotes({ hint, feedback, update }: { hint: string; feedback: string; update: (p: { hint?: string; feedback?: string }) => void }) {
  return (
    <>
      <PField label="Hint" value={hint} placeholder="Shown when it’s wrong and they can try again" set={(v) => update({ hint: v })} />
      <PField label="Feedback" value={feedback} placeholder="Shown with the correct answer when it’s wrong" set={(v) => update({ feedback: v })} />
    </>
  );
}

export function PHint({ children }: { children: ReactNode }) {
  return <p className="el-hint">{children}</p>;
}
