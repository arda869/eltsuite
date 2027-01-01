import { tapWords } from '../lib/tapWords';
import { Children, useEffect, useState, type ReactNode } from 'react';
import { Chevron } from '../components/Chevron';
import { NSelect } from '../components/Select';
import { RowRemove } from './rowKeys';
import { RichAttrField, RichListField } from './RichAttrField';
import type { JSONContent } from '@tiptap/react';
import { useEditorClass } from './context';
import './element-bar.css';
import './element-tab.css';
import '../communicative/card-editor.css';
import { pagesKey } from '../lib/shortcuts';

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

// A part of a panel with a name of its own, for an element whose settings need more than the usual sections (a table).
export function PSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="el-sec" aria-label={title}>
      <h3 className="el-sec-title">{title}</h3>
      <div className="el-sec-body">{children}</div>
    </section>
  );
}

// Folds the teacher left open stay open for the next thing of the same kind.
const openFolds = new Set<string>();
/** Choices that are seldom made, under one line that says what is set now. */
export function PFold({ title, now, children, name = title }: { title: string; now?: ReactNode; children: ReactNode; name?: string }) {
  const [open, setOpen] = useState(() => openFolds.has(name));
  return (
    <section className="el-fold">
      <button type="button" className="el-fold-top" aria-expanded={open} onClick={() => { openFolds[open ? 'delete' : 'add'](name); setOpen(!open); }}>
        <Chevron side open={open} /><b>{title}</b>{now && <small>{now}</small>}
      </button>
      {open && <div className="el-sec-body">{children}</div>}
    </section>
  );
}

// A checkbox row: the same everywhere.
export function PCheck({ on, mixed = false, set, children, tip, disabled }: { disabled?: boolean; /** Some of what is chosen has it and some does not. */ mixed?: boolean; on: boolean; set: (on: boolean) => void; children: ReactNode; tip?: string }) {
  return (
    <label className="el-check" data-tip={tip}>
      <input type="checkbox" ref={(el) => { if (el) el.indeterminate = mixed; }} checked={on} disabled={disabled} onChange={(e) => set(e.target.checked)} />
      <span>{children}</span>
    </label>
  );
}

/** One of a longer list, under its name. */
export function PSelect<T extends string | number>({ label, value, options, set, aria }: { label: string; value: T; options: readonly (readonly [T, string])[]; set: (v: T) => void; aria?: string }) {
  return (
    <div className="el-field">
      <span className="el-label" aria-hidden="true">{label}</span>
      <NSelect aria-label={aria ?? label} value={value} onChange={(e) => { const o = options.find(([v]) => String(v) === e.target.value); if (o) set(o[0]); }}>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </NSelect>
    </div>
  );
}

// Every list in the settings looks and works the same: a row for each thing, with its × at the end, then one
// “+ Add …” row. The keys are rowKeys' own (Tab goes on to a new row, Ctrl+Shift+Backspace removes one).
export function PRows({ label, add, onAdd, full = false, children }: { label?: string; /** “Add a question”. */ add?: string; onAdd?: () => void; full?: boolean; children: ReactNode }) {
  return (
    <div className="el-rows" role="group" aria-label={label} data-rows>
      {label && <span className="el-label" aria-hidden="true">{label}</span>}
      {children}
      {add && onAdd && <button type="button" className="el-add" data-row-add disabled={full} onClick={onAdd}>+ {add}</button>}
    </div>
  );
}
export function PRow({ n, name, label, onRemove, fixed = false, children }: { /** What its × does, when it is more than taking the row away. */ label?: string; /** Its number or letter. */ n?: ReactNode; /** What one row is, for its ×: “question”. */ name: string; onRemove?: () => void; /** It can't go: too few would be left. */ fixed?: boolean; children: ReactNode }) {
  return (
    <div className="el-row1" data-row>
      {n !== undefined && <span className="el-row-n">{n}</span>}
      <div className="el-row-in">{children}</div>
      {onRemove && <RowRemove name={name} label={label} tip={label} disabled={fixed} onRemove={onRemove} />}
    </div>
  );
}

// A choice of a few: segmented buttons with a label above.
/** One fewer, one more: the − and + of every panel, one frame 36 px high with the value between them. */
export function PStep({ value, up, down, less, more }: { value: string; up?: () => void; down?: () => void; less: string; more: string }) {
  return (
    <span className="el-step" role="group">
      <button type="button" aria-label={less} disabled={!down} onClick={down}>−</button>
      <span className="el-step-v" aria-live="polite">{value}</span>
      <button type="button" aria-label={more} disabled={!up} onClick={up}>+</button>
    </span>
  );
}

export function PSeg<T extends string>({ label, value, options, set, said }: { label: string; /** What a screen reader says for a choice whose word is also used nearby. */ said?: (label: string) => string; value: T; options: readonly (readonly [T, string])[] | { value: T; label: string }[]; set: (v: T) => void }) {
  const list = (options as readonly unknown[]).map((o) => (Array.isArray(o) ? { value: o[0] as T, label: o[1] as string } : (o as { value: T; label: string })));
  return (
    <div className="el-field">
      <span className="el-label">{label}</span>
      <span className="el-seg" role="radiogroup" aria-label={label}>
        {list.map((o) => (
          <button key={o.value} type="button" role="radio" aria-label={said?.(o.label)} aria-checked={value === o.value} className={value === o.value ? 'on' : ''} onClick={() => set(o.value)}>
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
    onKeyDown: (e: React.KeyboardEvent) => { if (!pagesKey(e)) e.stopPropagation(); },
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

// A field learners read, in the one card editor (src/communicative/CardEditor.tsx): words with their
// marks. The plain words stay in the element's own attribute; the marks go in richWords
// (src/editor/richWords.ts), so every older reader still has the words.
export function PRich({ label, field, attrs, update, placeholder, name, text, set }: { label: string; field: string; attrs: Record<string, unknown>; update: (p: Record<string, unknown>) => void; placeholder?: string; name?: string; text?: string; set?: (words: string, richWords: Record<string, JSONContent> | null) => void }) {
  return (
    <div className="el-field el-rich">
      <span className="el-label">{label}</span>
      <RichAttrField attrs={attrs} field={field} update={update} label={label} name={name} placeholder={placeholder} text={text} set={set} />
    </div>
  );
}

// A short list learners read, its parts separated by commas, in the same card editor: each part keeps its
// own marks (RichListField).
export function PRichList({ label, list, attrs, parts, others, set, placeholder }: { label: string; list: string; attrs: Record<string, unknown>; parts: string[]; others?: string[]; set: (parts: string[], richWords: Record<string, JSONContent> | null) => void; placeholder?: string }) {
  return (
    <div className="el-field el-rich">
      <span className="el-label">{label}</span>
      <RichListField attrs={attrs} list={list} parts={parts} others={others} set={set} label={label} placeholder={placeholder} />
    </div>
  );
}

// Hint and feedback, the same for every question, with their marks.
export function PNotes({ attrs, update }: { attrs: Record<string, unknown>; update: (p: Record<string, unknown>) => void }) {
  // Messages always show the right answer, so a hint would never be seen there.
  const { asking } = useEditorClass();
  return (
    <>
      {!asking && <PRich label="Hint" field="hint" attrs={attrs} update={update} placeholder="Learners see the hint when they’re wrong and can try again" />}
      <PRich label="Feedback" field="feedback" attrs={attrs} update={update} placeholder="Learners see the feedback with the correct answer when they’re wrong" />
    </>
  );
}

export function PHint({ children }: { children: ReactNode }) {
  return <p className="el-hint">{Children.map(children, (c) => (typeof c === 'string' ? tapWords(c) : c))}</p>;
}
