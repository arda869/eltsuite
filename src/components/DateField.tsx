import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { dateSaid, dateWords, dayComesFirst, isDay, monthName, monthWeeks, plusDays, plusMonths, quickDates, readDate } from '../lib/dateWords';
import { localDay } from '../lib/days';
import { useLeaving } from '../lib/leaving';
import { useMedia, usePhone } from '../lib/useMedia';
import { Select } from './Select';
import { UiIcon } from './UiIcon';
import { fieldsIn, Window } from './Window';
import './date-field.css';

// The one date box in ELT Suite: the date in words (“Fri 2 January”), which can be typed, and a calendar under it
// with one-tap choices; on a phone the calendar is a sheet. `value` is “2027-01-02”, or empty for no date.
// What is typed is read by lib/dateWords.ts: 2 January, 02/01/2027, Friday.
export type DateFieldProps = {
  /** What the date is for: the box's name, and the calendar's. */
  label: string;
  value: string;
  /** `at` comes with a choice that has a time of its own (the class's next lesson). */
  onChange: (day: string, at?: number) => void;
  min?: string;
  max?: string;
  required?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
  /** Which one-tap choices: something to come, a date that may be past, or none. */
  quick?: 'plan' | 'today' | 'none';
  /** When the class has its next lesson (`useNextLesson` in lib/sessions.ts). */
  next?: number;
  id?: string;
  className?: string;
  inputProps?: { [data: `data-${string}`]: string | boolean | undefined };
  /** The calendar is there from the start (a date in a line of text that was pressed). */
  startOpen?: boolean;
  /** What the box says while it has no date. */
  empty?: string;
  /** Focus has left the box and its calendar, or a day was chosen from it. */
  onDone?: () => void;
  onKeyDown?: (e: KeyboardEvent) => void;
};

export function DateField({ label, value, onChange, min, max, required, disabled, autoFocus, quick, next, id, className = '', inputProps, startOpen, empty = 'Choose a date', onDone, onKeyDown }: DateFieldProps) {
  const uid = useId().replace(/:/g, '');
  const input = useRef<HTMLInputElement>(null), pop = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<string | null>(null); // what is being typed; null: the date in words
  const [bad, setBad] = useState(''); // what was typed and couldn't be read
  const [open, setOpen] = useState<false | 'look' | 'in'>(startOpen ? 'look' : false); // look: the cursor is still in the box
  const phone = usePhone(), touch = useMedia('(pointer: coarse)');
  const dayFirst = useMemo(() => dayComesFirst(), []);
  const read = (text: string, whole = false) => readDate(text, { dayFirst, max, whole });
  const out = !!value && draft === null && ((!!min && value < min) || (!!max && value > max));
  const said = bad ? `We couldn’t read “${bad}” as a date. Try “2 January”, or choose it from the calendar.`
    : out ? (min && value < min ? `The first day you can choose is ${dateWords(min)}.` : `The last day you can choose is ${dateWords(max!)}.`) : '';
  // A form holds back a date that can't be used, as it did with the browser's own box.
  useEffect(() => { input.current?.setCustomValidity(said); }, [said]);
  // The date was changed from somewhere else: the box says that one.
  useEffect(() => { if (value && draft !== null && read(draft) !== value) { setDraft(null); setBad(''); } }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  const typed = (text: string) => {
    setDraft(text);
    setBad('');
    const day = read(text, true);
    if (text.trim() ? day && day !== value : value) onChange(day);
  };
  // The words are settled when the teacher leaves the box or presses Enter. True: something changed or can't be read.
  const settle = () => {
    if (draft === null) return false;
    const day = read(draft), unread = !!draft.trim() && !day;
    if (unread) setBad(draft.trim().slice(0, 40)); else setDraft(null);
    if (day !== value) onChange(day);
    return unread || day !== value;
  };
  const back = () => input.current?.focus({ preventScroll: true });
  const close = () => { setOpen(false); back(); };
  const choose = (day: string, at?: number) => { setDraft(null); setBad(''); onChange(day, at); close(); onDone?.(); };
  const left = () => { setOpen(false); onDone?.(); };
  const key = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' && !e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); settle(); setOpen('in'); }
    else if (e.key === 'Enter') { if (settle() || open) { e.preventDefault(); setOpen(false); } }
    else if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); setOpen(false); }
    onKeyDown?.(e);
  };
  const month = <Month value={isDay(value) ? value : ''} min={min} max={max} quick={quick} next={next} clear={!required && !!value} enter={open === 'in'} onPick={choose} />;
  return (
    <span className={'df ' + className}>
      <span className="df-box">
        <input ref={input} id={id} type="text" role="combobox" aria-haspopup="dialog" aria-expanded={!!open} aria-controls={open ? uid + 'c' : undefined} aria-label={label} aria-invalid={!!said || undefined} aria-describedby={said ? uid + 'e' : undefined}
          autoComplete="off" spellCheck={false} inputMode={touch ? 'none' : undefined} placeholder={empty} required={required} disabled={disabled} autoFocus={autoFocus} data-day={value} {...inputProps}
          value={draft ?? (value && dateWords(value))}
          onChange={(e) => typed(e.target.value)}
          onClick={() => !open && setOpen('look')}
          onFocus={(e) => !touch && draft === null && e.currentTarget.select()}
          onBlur={(e) => { settle(); if (!(open && phone) && !pop.current?.contains(e.relatedTarget)) left(); }}
          onKeyDown={key} />
        <UiIcon name="calendar" size={16} />
      </span>
      {said && <span id={uid + 'e'} className="df-err" role="alert">{said}</span>}
      {open && (phone
        ? <Window size="xs" contained="keys" title={label.replace(/: day$/, '')} className="df-window" box={{ id: uid + 'c' }} onClose={close}>{month}</Window>
        : <Pop at={input} box={pop} id={uid + 'c'} label={`Calendar: ${label}`} onClose={close} onLeave={left}>{month}</Pop>)}
    </span>
  );
}

// The calendar under the box, or over it where there is more room; always whole on the screen.
function Pop({ at, box, id, label, onClose, onLeave, children }: { at: RefObject<HTMLInputElement | null>; box: RefObject<HTMLDivElement>; id: string; label: string; onClose: () => void; onLeave: () => void; children: ReactNode }) {
  const [place, setPlace] = useState({ left: 0, top: 0 });
  const leave = useRef(onLeave);
  leave.current = onLeave;
  const view = at.current?.ownerDocument.defaultView ?? window;
  useLeaving(box, true);
  useLayoutEffect(() => {
    const put = () => {
      const r = at.current?.getBoundingClientRect(), el = box.current;
      if (!r || !el) return;
      if (r.bottom < 0 || r.top > view.innerHeight) return leave.current();
      const w = el.offsetWidth, h = el.offsetHeight, under = r.bottom + 6, over = r.top - 6 - h;
      const top = under + h <= view.innerHeight - 8 ? under : over >= 8 ? over : view.innerHeight - h - 8;
      setPlace({ left: Math.max(8, Math.min(r.left, view.innerWidth - w - 8)), top: Math.max(8, top) });
    };
    put();
    const press = (e: Event) => { const t = e.target as Node; if (!box.current?.contains(t) && !at.current?.contains(t)) leave.current(); };
    view.addEventListener('scroll', put, true);
    view.addEventListener('resize', put);
    view.document.addEventListener('mousedown', press);
    return () => { view.removeEventListener('scroll', put, true); view.removeEventListener('resize', put); view.document.removeEventListener('mousedown', press); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const host = at.current?.closest('dialog, [role="dialog"], .dz, .vx, .sx') ?? view.document.body;
  return createPortal(
    <div ref={box} id={id} className="df-pop" role="dialog" aria-label={label} style={place}
      // The cursor stays where it is when something here is pressed, so the box is not left.
      onMouseDown={(e) => e.preventDefault()}
      onClick={(e) => e.stopPropagation()}
      onBlur={(e) => { const to = e.relatedTarget; if (to && !e.currentTarget.contains(to) && to !== at.current) onLeave(); }}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.defaultPrevented) return;
        if (e.key === 'Escape') { e.preventDefault(); onClose(); }
        if (e.key !== 'Tab') return;
        // Tab goes round the calendar; Escape or a day goes back to the box.
        const all = fieldsIn(e.currentTarget), end = e.shiftKey ? all[0] : all.at(-1);
        if (view.document.activeElement === end) { e.preventDefault(); (e.shiftKey ? all.at(-1) : all[0])?.focus(); }
      }}>
      {children}
    </div>, host);
}

const HEADS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** One-tap choices and a month. Arrow keys move by a day or a week, Home and End to the ends of the week, Page Up
 * and Page Down by a month (with Shift by a year), Enter chooses. */
function Month({ value, min = '', max = '', quick, next, clear, enter, onPick }: { value: string; min?: string; max?: string; quick?: 'plan' | 'today' | 'none'; next?: number; clear?: boolean; enter?: boolean; onPick: (day: string, at?: number) => void }) {
  const today = localDay(), id = useId();
  const within = (d: string) => (min && d < min ? min : max && d > max ? max : d);
  const [on, setOn] = useState(() => within(value || today)); // the day the keyboard is on; its month is shown
  const grid = useRef<HTMLTableElement>(null), go = useRef(!!enter);
  useEffect(() => { if (value) setOn(value); }, [value]); // typed in the box: the calendar follows
  useEffect(() => { if (enter) grid.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus({ preventScroll: true }); }, [enter]);
  useEffect(() => { if (go.current) grid.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus({ preventScroll: true }); go.current = false; }, [on]);
  const month = on.slice(0, 7), year = +on.slice(0, 4);
  const free = (d: string) => (!min || d >= min) && (!max || d <= max);
  const show = (n: number) => setOn(within(plusMonths(on, n)));
  const before = !min || month > min.slice(0, 7), after = !max || month < max.slice(0, 7);
  const from = Math.max(min ? +min.slice(0, 4) : 1900, year - 100), to = Math.min(max ? +max.slice(0, 4) : 9999, Math.max(year, +today.slice(0, 4)) + 10);
  const keys = (e: KeyboardEvent) => {
    const weekday = (new Date(`${on}T12:00`).getDay() + 6) % 7;
    const to = { ArrowLeft: () => plusDays(on, -1), ArrowRight: () => plusDays(on, 1), ArrowUp: () => plusDays(on, -7), ArrowDown: () => plusDays(on, 7), Home: () => plusDays(on, -weekday), End: () => plusDays(on, 6 - weekday), PageUp: () => plusMonths(on, e.shiftKey ? -12 : -1), PageDown: () => plusMonths(on, e.shiftKey ? 12 : 1) }[e.key];
    if (!to || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    go.current = true;
    setOn(within(to()));
  };
  const choices = quickDates({ kind: quick, today, next, min, max });
  return (
    <div className="df-cal">
      {(choices.length > 0 || clear) && <div className="df-quick" role="group" aria-label="Quick choices">
        {choices.map((q) => <button key={q.key} type="button" aria-pressed={q.day === value} onClick={() => onPick(q.day, q.at)}>{q.label}{q.hint && <small> {q.hint}</small>}</button>)}
        {clear && <button type="button" onClick={() => onPick('')}>No date</button>}
      </div>}
      <div className="df-head">
        <button type="button" className="df-step" aria-label="The month before" disabled={!before} onClick={() => show(-1)}><Arrow back /></button>
        <b id={id} aria-live="polite">{monthName(on)}<span className="sr-only"> {year}</span></b>
        <Select label="Year" className="df-year" listWidth={96} search={false} value={String(year)} options={Array.from({ length: Math.max(1, to - from + 1) }, (_, i) => ({ v: String(from + i), label: String(from + i) }))} onChange={(y) => setOn(within(plusMonths(on, (+y - year) * 12)))} />
        <button type="button" className="df-step" aria-label="The month after" disabled={!after} onClick={() => show(1)}><Arrow /></button>
      </div>
      <table ref={grid} role="grid" aria-labelledby={id} onKeyDown={keys}>
        <thead><tr>{HEADS.map((d, i) => <th key={d} scope="col" abbr={LONG[i]}>{d}</th>)}</tr></thead>
        <tbody>
          {monthWeeks(on).map((week) => <tr key={week[0]}>{week.map((d) => (
            <td key={d} role="gridcell" aria-selected={d === value}>
              <button type="button" tabIndex={d === on ? 0 : -1} data-autofocus={d === on || undefined} data-d={d} className={d.slice(0, 7) === month ? '' : 'other'} aria-label={dateSaid(d)} aria-current={d === today ? 'date' : undefined} disabled={!free(d)} onClick={() => onPick(d)}>{+d.slice(8)}</button>
            </td>
          ))}</tr>)}
        </tbody>
      </table>
    </div>
  );
}
const Arrow = ({ back }: { back?: boolean }) => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={back ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} /></svg>;
