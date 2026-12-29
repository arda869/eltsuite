import { DateField } from '../components/DateField';
import { tapWords } from '../lib/tapWords';
import { localDay } from '../lib/days';
import { learnerHtml } from '../lib/identity';
import { mergeAttributes, Node } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { useMemo, useState } from 'react';
import { NSelect } from '../components/Select';
import { newId } from '../lib/tasks';
import { normalise } from '../lib/questions';
import { calAttrs, calDays, calResponse, calShown, calTimes, inCell, newCalendar, onCalendar, pad, SHORT, slotLabel, timeLabel, WEEKDAYS, type CalAttrs, type CalKey, type CalResponse, type CalSlot, type CalView } from '../lib/calendar';
export * from '../lib/calendar';
import { addPost, boardKey, removePost, usePosts } from '../lib/boards';
import type { BoardMe } from '../components/Board';
import './calendar.css';
import { RichAttrField } from './RichAttrField';
import { AttrWords } from '../communicative/richText';

// A calendar in a task: a day, a week or a month, with real dates or an undated practice week.
// It can be a read-only prompt (a diary to talk about) or a question:
//  - fixed slots: the teacher sets the times; learners type an entry, or choose one, in each blank;
//  - learner-created: learners add their own events (a day, a time and what it is).
// Locked examples mix with blanks, a blank can accept more than one answer, and an
// open-ended version is reviewed rather than marked. A shared group calendar is optional.
// Each Learner A/B version is its own task, so each learner's clues stay in their own version.

import { Grid, type CellProps } from './CalendarGrid';
import { CalendarPair, PairWeeks, type PairContext } from './CalendarPair';
import { isPair, pairFree, pairIssues, pairLength, pairShared, pairSlotLabel, slotId } from '../lib/calendarPair';
import { registerElement } from './elementKinds';
import { Several } from './Several';
import { withRest } from './AtRest';
const slotsAt = <T extends { day: number; time: string }>(slots: T[], c: CellProps): T[] => slots.filter(s => inCell(s, c));

// Learners ----------------------------------------------------------------------------

type QuestionProps = {
  attrs: Record<string, unknown>; value: unknown; onChange?: (v: CalResponse) => void; disabled?: boolean;
  result?: CalKey | null; hideAnswers?: boolean; me?: BoardMe; num?: React.ReactNode; pair?: PairContext;
};
export function CalendarQuestion(props: QuestionProps) {
  // Find a time together has its own learner view: one private week per learner.
  if (isPair(props.attrs)) return <CalendarPair attrs={props.attrs} value={props.value} onChange={props.onChange} disabled={props.disabled} ctx={props.pair} num={props.num} />;
  return <CalendarSlots {...props} />;
}
function CalendarSlots({ attrs, value, onChange, disabled, result, hideAnswers, me, num }: QuestionProps) {
  const a = calShown(calAttrs(attrs));
  const v = calResponse(value);
  const [adding, setAdding] = useState<CellProps | null>(null);
  const [draft, setDraft] = useState('');
  const shared = a.shared && a.mode === 'create' && !!me?.classId && !!me?.taskId;
  const key = shared ? boardKey(me!.taskId, 'cal-' + a.id) : '';
  const posts = usePosts(me?.classId ?? '', key, shared);
  const save = (next: CalResponse['cal']) => onChange?.({ cal: next });
  const isRight = (slot: CalSlot) => { const ans = result?.slots[slot.id]?.filter(x => x.trim()); if (!ans?.length) return null; const given = normalise(String(v.s[slot.id] ?? '')); return !!given && ans.some(x => normalise(x) === given); };
  const add = () => {
    if (!adding || !draft.trim()) { setAdding(null); return; }
    const ev = { id: newId(), day: adding.day, time: adding.time, text: draft.trim().slice(0, 200) };
    if (shared && me) void addPost(me.classId, key, { ...(me.itemId ? { itemId: me.itemId } : {}), text: ev.text, byUid: me.uid, byName: me.name, teacher: !!me.teacher, ...({ day: ev.day, time: ev.time } as object) } as never);
    save({ ...v, e: [...v.e, ev] });
    setAdding(null); setDraft('');
  };
  const sharedEvents: { id: string; day: number; time: string; text: string; by: string; mine: boolean }[] = (posts ?? []).map(p => ({ id: p.id, day: Number((p as unknown as { day?: number }).day ?? -1), time: String((p as unknown as { time?: string }).time ?? ''), text: p.text, by: p.byName, mine: p.byUid === me?.uid }));
  const canAdd = a.mode === 'create' && !disabled && !!onChange;
  const cell = (c: CellProps) => (
    <>
      {slotsAt(a.slots, c).map(slot => {
        if (!slot.blank || slot.example) return <span key={slot.id} className={'cal-ev' + (slot.example ? ' example' : '')}>{slot.example ? slot.answers?.[0] ?? slot.text : slot.text}</span>;
        const right = isRight(slot);
        const shown = v.s[slot.id] ?? '';
        const label = `Your answer for ${slotLabel(a, slot.day, slot.time)}`;
        return (
          <span key={slot.id} className={'cal-blank' + (right === true ? ' right' : right === false ? ' wrong' : '')}>
            {slot.options?.length
              ? <NSelect value={shown} disabled={disabled} aria-label={label} onChange={e => save({ ...v, s: { ...v.s, [slot.id]: e.target.value } })}><option value="">Choose…</option>{slot.options.map(o => <option key={o} value={o}>{o}</option>)}</NSelect>
              : <input value={shown} disabled={disabled} aria-label={label} placeholder="…" maxLength={120} onChange={e => save({ ...v, s: { ...v.s, [slot.id]: e.target.value } })} />}
            {right === false && !hideAnswers && result?.slots[slot.id]?.[0] && <small className="cal-key">{result.slots[slot.id].filter(x => x.trim()).join(' / ')}</small>}
          </span>
        );
      })}
      {!shared && slotsAt(v.e, c).map(ev => <span key={ev.id} className="cal-ev mine">{ev.text}{canAdd && <button type="button" aria-label={`Remove ${ev.text}`} onClick={() => save({ ...v, e: v.e.filter(x => x.id !== ev.id) })}>×</button>}</span>)}
      {shared && slotsAt(sharedEvents, c).map(ev => <span key={ev.id} className={'cal-ev mine' + (ev.mine ? '' : ' theirs')} title={ev.by ? `Added by ${ev.by}` : undefined}>{ev.text}{ev.mine && canAdd && <button type="button" aria-label={`Remove ${ev.text}`} onClick={() => { void removePost(me!.classId, key, ev.id); save({ ...v, e: v.e.filter(x => !(x.day === ev.day && x.time === ev.time && x.text === ev.text)) }); }}>×</button>}</span>)}
      {canAdd && (adding?.day === c.day && adding.time === c.time
        ? <span className="cal-new"><input autoFocus value={draft} maxLength={200} aria-label={`New event, ${slotLabel(a, c.day, c.time)}`} placeholder="What is it?" onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(); } if (e.key === 'Escape') setAdding(null); }} onBlur={add} /></span>
        : <button type="button" className="cal-add" aria-label={`Add an event, ${slotLabel(a, c.day, c.time)}`} onClick={() => { setAdding(c); setDraft(''); }}>+</button>)}
    </>
  );
  return (
    <div className={'cal-q cal-mode-' + a.mode}>
      {(a.title || num) && <div className="cal-title">{num}{a.title && <strong><AttrWords attrs={attrs} field="title" text={a.title} /></strong>}</div>}
      {a.mode !== 'read' && <p className="cal-how">{a.mode === 'slots' ? 'Fill in the empty slots.' : shared ? 'Add the events you agree. Your group sees them too.' : tapWords('Click a time to add an event.')}</p>}
      <Grid a={a} renderCell={cell} />
      {result && !hideAnswers && result.expect.length > 0 && !result.review && <p className="cal-keyline">Agreed: {result.expect.filter(ex => !result.off?.includes(ex.id)).map(ex => ex.at.filter(at => onCalendar(a, at, true)).map(at => slotLabel(a, at.day, at.time)).join(' or ')).join('; ')}</p>}
    </div>
  );
}

// Teachers ----------------------------------------------------------------------------

const COMMAS = /[,;\n]/;

function CalendarView({ node, updateAttributes, selected }: NodeViewProps) {
  const a = calAttrs(node.attrs);
  const [sel, setSel] = useState<string | null>(null);
  const [tab, setTab] = useState<'setup' | 'key'>('setup');
  const [orAt, setOrAt] = useState<string | null>(null); // the agreed time the next + gives another time for
  const slot = a.slots.find(s => s.id === sel);
  const set = (p: Partial<CalAttrs>) => updateAttributes(p);
  const setSlots = (slots: CalSlot[]) => set({ slots });
  const patch = (p: Partial<CalSlot>) => slot && setSlots(a.slots.map(s => (s.id === slot.id ? { ...s, ...p } : s)));
  const stop = (e: React.KeyboardEvent) => e.stopPropagation();
  const addAt = (c: CellProps) => { const s: CalSlot = { id: newId(), day: c.day, time: c.time, text: '', blank: a.mode === 'slots', locked: true }; setSlots([...a.slots, s]); setSel(s.id); };
  const agree = (c: CellProps) => {
    const at = { day: c.day, time: c.time }, to = a.expect.find(x => x.id === orAt);
    setOrAt(null);
    if (!to) set({ expect: [...a.expect, { id: newId(), at: [at], answers: [] }] });
    else if (!to.at.some(x => x.day === at.day && x.time === at.time)) set({ expect: a.expect.map(x => (x.id === to.id ? { ...x, at: [...x.at, at] } : x)) });
  };
  // Events and blanks a change of hours, days or view has left off the calendar.
  const hidden = a.slots.filter(s => !onCalendar(a, s));
  const days = useMemo(() => calDays(a), [a.view, a.start, a.days, a.weekday]); // eslint-disable-line react-hooks/exhaustive-deps
  const times = calTimes(a);
  const pair = isPair(a);
  const cell = (c: CellProps) => (
    <>
      {slotsAt(a.slots, c).map(s => (
        <button key={s.id} type="button" className={'cal-ev cal-edit-ev' + (s.blank ? ' blank' : '') + (s.example ? ' example' : '') + (sel === s.id ? ' on' : '')} onClick={() => setSel(s.id)}>
          {s.blank && a.mode === 'read' ? s.answers?.find(x => x.trim()) || 'Blank' : s.blank ? (s.example ? s.answers?.[0] || 'Example' : s.answers?.filter(x => x.trim()).join(' / ') || 'Blank') : s.text || 'Event'}
          {s.blank && a.mode !== 'read' && <small>{s.example ? 'example' : 'learners'}</small>}
        </button>
      ))}
      {tab === 'key' && a.mode === 'create' && a.expect.some(ex => ex.at.some(at => at.day === c.day && at.time === c.time)) && <span className="cal-agreed">Agreed</span>}
      <button type="button" className="cal-add" aria-label={`Add to ${slotLabel(a, c.day, c.time)}`} onClick={() => (tab === 'key' && a.mode === 'create' ? agree(c) : addAt(c))}>+</button>
    </>
  );
  return (
    <NodeViewWrapper className={'block-node cal-node' + (selected ? ' is-selected' : '')} contentEditable={false}>
      <RichAttrField attrs={node.attrs} field="title" text={a.title} update={updateAttributes} className="cal-title-in" label="Calendar title" placeholder="Title, for example: My week" />
      <div className="cal-settings">
        <label>View<NSelect value={a.view} onChange={e => set({ view: e.target.value as CalView })}><option value="day">Day</option><option value="week">Week</option>{!pair && <option value="month">Month</option>}</NSelect></label>
        <label>Dates<NSelect value={a.start ? 'dated' : 'undated'} onChange={e => set({ start: e.target.value === 'dated' ? localDay() : '' })}><option value="undated">{a.view === 'month' ? 'Undated (five weeks)' : 'Undated practice week'}</option><option value="dated">Real dates</option></NSelect></label>
        {a.start && <label>{a.view === 'month' ? 'Month of' : 'Starts on'}<DateField label={a.view === 'month' ? 'Month of' : 'Starts on'} required quick="today" value={a.start} onChange={d => d && set({ start: d })} onKeyDown={stop} /></label>}
        {pair && <label className="cal-pair-len">Meeting<span>{pairLength(a.step)}, one slot</span></label>}
        {a.view === 'week' && <label>Days<NSelect value={String(a.days)} onChange={e => set({ days: Number(e.target.value) })}><option value="5">Five (Monday to Friday)</option><option value="7">Seven</option></NSelect></label>}
        {a.view === 'day' && !a.start && <label>Day<NSelect value={String(a.weekday)} onChange={e => set({ weekday: Number(e.target.value) })}>{WEEKDAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}</NSelect></label>}
        {a.view !== 'month' && <>
          <label>From<NSelect value={String(a.from)} onChange={e => set({ from: Number(e.target.value) })}>{Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{timeLabel(`${pad(h)}:00`)}</option>)}</NSelect></label>
          <label>To<NSelect value={String(a.to)} onChange={e => set({ to: Number(e.target.value) })}>{Array.from({ length: 24 }, (_, h) => h + 1).map(h => <option key={h} value={h}>{h === 24 ? 'midnight' : timeLabel(`${pad(h)}:00`)}</option>)}</NSelect></label>
          <label>Every<NSelect value={String(a.step)} onChange={e => set({ step: Number(e.target.value) })}><option value="60">Hour</option><option value="30">Half hour</option></NSelect></label>
        </>}
        {a.mode === 'create' && <label className="check-row"><input type="checkbox" checked={a.shared} onChange={e => set({ shared: e.target.checked })} /> Shared group calendar</label>}
        {a.mode === 'create' && <label className="check-row"><input type="checkbox" checked={a.review} onChange={e => set({ review: e.target.checked })} /> No right answer: you read the answers yourself</label>}
      </div>
      {a.mode === 'create' && !a.review && (
        <span className="seg small-seg cal-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'setup'} className={tab === 'setup' ? 'on' : ''} onClick={() => setTab('setup')}>What learners see</button>
          <button type="button" role="tab" aria-selected={tab === 'key'} className={tab === 'key' ? 'on' : ''} onClick={() => setTab('key')}>Agreed times (answer key)</button>
        </span>
      )}
      {pair ? <PairSetup a={a} onChange={free => set({ pair: { free } })} /> : <>
      <Grid a={a} renderCell={cell} className="cal-editing" />
      {hidden.length > 0 && tab === 'setup' && <div className="cal-hidden" role="status">
        <span className="hint">{hidden.length === 1 ? 'This event isn’t on the calendar, so learners don’t see it. Choose the event to move or delete it.' : 'These events aren’t on the calendar, so learners don’t see them. Choose an event to move or delete it.'}</span>
        {hidden.map(s => <button key={s.id} type="button" className={'cal-ev cal-edit-ev' + (s.blank ? ' blank' : '') + (sel === s.id ? ' on' : '')} onClick={() => setSel(s.id)}>{(s.blank ? s.answers?.find(x => x.trim()) || 'Blank' : s.text || 'Event')}<small>{slotLabel(a, s.day, s.time)}</small></button>)}
      </div>}
      {slot && tab === 'setup' ? (
        <div className="cal-slot-edit">
          <strong>{slotLabel(a, slot.day, slot.time)}</strong>
          <span className="seg small-seg">
            <button type="button" className={!slot.blank ? 'on' : ''} onClick={() => patch({ blank: false, example: false })}>Event</button>
            <button type="button" className={slot.blank ? 'on' : ''} onClick={() => patch({ blank: true })} disabled={a.mode === 'read'}>Blank for learners</button>
          </span>
          {!slot.blank
            ? <><input autoFocus value={slot.text} placeholder="What is it? For example: Busy, Dentist, Free" aria-label="Event" onChange={e => patch({ text: e.target.value })} onKeyDown={stop} />{a.mode === 'create' && <label className="check-row"><input type="checkbox" checked={slot.locked !== false} onChange={e => patch({ locked: e.target.checked })} /> Locked</label>}</>
            : <>
              <Several key={'a' + slot.id} autoFocus value={slot.answers ?? []} placeholder="Answers that count, separated by commas" label="Answers" split={COMMAS} set={answers => patch({ answers })} onKeyDown={stop} />
              <Several key={'o' + slot.id} value={slot.options ?? []} placeholder="Choices to pick from (optional), separated by commas" label="Choices" split={COMMAS} set={options => patch({ options })} onKeyDown={stop} />
              <label className="check-row"><input type="checkbox" checked={!!slot.example} onChange={e => patch({ example: e.target.checked })} /> Show as an example</label>
            </>}
          <label className="cal-move">Move to<NSelect value={`${slot.day}|${a.view === 'month' ? '' : slot.time}`} onChange={e => { const [d, t] = e.target.value.split('|'); patch({ day: Number(d), time: t }); }}>{!onCalendar(a, slot) && <option value={`${slot.day}|${slot.time}`} disabled>Choose a time…</option>}{days.flatMap((d, i) => times.map(t => <option key={`${i}|${t}`} value={`${i}|${t}`}>{[a.view === 'month' ? d.label : d.short, timeLabel(t)].filter(Boolean).join(', ')}</option>))}</NSelect></label>
          <button type="button" className="btn link small" onClick={() => (setSlots(a.slots.filter(s => s.id !== slot.id)), setSel(null))}>Delete</button>
        </div>
      ) : tab === 'key' && a.mode === 'create' ? (
        <div className="cal-key-edit">
          {a.expect.length ? a.expect.map((ex, n) => (
            <div key={ex.id} className="cal-expect">
              <b>{n + 1}</b>
              <span>{ex.at.map(at => slotLabel(a, at.day, at.time)).join(' or ')}{!ex.at.some(at => onCalendar(a, at, true)) && <small className="hint"> Not on the calendar, so not marked.</small>}</span>
              <Several value={ex.answers} placeholder="What it says (optional), for example: Rehearsal" label="Accepted event names" split={COMMAS} set={answers => set({ expect: a.expect.map(x => x.id === ex.id ? { ...x, answers } : x) })} onKeyDown={stop} />
              <button type="button" className="btn link small" aria-pressed={orAt === ex.id} onClick={() => setOrAt(orAt === ex.id ? null : ex.id)}>Or another time</button>
              <button type="button" className="btn link small" onClick={() => set({ expect: a.expect.filter(x => x.id !== ex.id) })}>Delete</button>
            </div>
          )) : null}
          <span className="hint" role="status">{orAt ? tapWords('Now click + at the other time. Learners can agree on either one.') : tapWords('Click + at each time learners should agree on. To accept one of two times, press “Or another time”, then + at the other one.')}</span>
        </div>
      ) : (
        <span className="hint cal-hint">{a.mode === 'read' ? tapWords('Click + to add an event. Learners can see the calendar but not change it.') : a.mode === 'slots' ? tapWords('Click + to add an event or a blank. Blanks can accept more than one answer, or offer choices.') : tapWords('Click + to add a locked example. Learners add their own events at any time.')}</span>
      )}
      </>}
    </NodeViewWrapper>
  );
}

/** Find a time together: the two weeks, where they meet, and what still needs changing. */
function PairSetup({ a, onChange }: { a: CalAttrs; onChange: (free: { A: string[]; B: string[] }) => void }) {
  const free = pairFree(a), issues = pairIssues(a, free), shared = pairShared(free);
  return (
    <>
      <span className="hint cal-hint">{tapWords('Click a time to make it free or busy for each learner. Leave exactly one time when both are free. Each learner sees only their own week. They’ve finished when both confirm the same time.')}</span>
      <PairWeeks a={a} onChange={onChange} />
      <p className={'cal-pair-check' + (issues.length ? ' issue' : '')} role="status">{issues.length ? issues[0] : `Both learners are free on ${pairSlotLabel(a, shared[0])}. This time is the answer.`}</p>
    </>
  );
}

export const CalendarNode = Node.create({
  name: 'calendar',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes: () => ({ ...Object.fromEntries(Object.entries(newCalendar().attrs).map(([k, v]) => [k, { default: v }])), pair: { default: null } }),
  parseHTML: () => [{ tag: 'div[data-calendar]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-calendar': '' })],
  addNodeView: () => ReactNodeViewRenderer(withRest(CalendarView, 'Calendar')),
});

// Paper --------------------------------------------------------------------------------

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
/** The printed calendar: hairline rows, the day names in the label face, blanks as lines to write on. */
const SCISSORS = '<span class="scissors"><svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M8.6 7.6 20 18M8.6 16.4 20 6"/></svg></span>';
/** Find a time together on paper: two cut-out cards (dashed, the same size), Learner A's on top, scissors between. */
function pairPaperHtml(a: CalAttrs, title: string): string {
  const days = calDays(a), times = calTimes(a), free = pairFree(a);
  const card = (role: 'A' | 'B') => `<div class="cal-pp-card"><p class="cal-pp-head"><b class="cal-pp-role">${learnerHtml(role)}</b> Find a time to meet your partner for ${pairLength(a.step)}. Ask and answer. Don’t show your partner this card.</p><table class="cal-p-week"><thead><tr><th></th>${days.map(d => `<th>${esc(a.view === 'day' ? d.label : d.short)}</th>`).join('')}</tr></thead><tbody>${times.map(t => `<tr><th>${esc(timeLabel(t))}</th>${days.map((_, i) => free[role].includes(slotId(i, t)) ? '<td class="cal-pp-free">Free</td>' : '<td class="cal-pp-busy">Busy</td>').join('')}</tr>`).join('')}</tbody></table><p class="cal-pp-write">We agreed: <span></span></p></div>`;
  return `<div class="cal-p cal-pp">${title}${card('A')}<div class="cal-pp-cut" aria-hidden="true">${SCISSORS}</div>${card('B')}</div>`;
}

/** html: fields with their marks, already printed (the title), in place of the plain words. */
export function calendarPaperHtml(attrs: Record<string, unknown>, n?: number, html: Record<string, string> = {}): string {
  const a = calShown(calAttrs(attrs));
  const days = calDays(a), times = calTimes(a);
  const cell = (day: number, time: string) => slotsAt(a.slots, { day, time }).map(s => s.blank && !s.example
    ? `<span class="cal-p-blank">${s.options?.length ? `<small>${esc(s.options.join(' / '))}</small>` : ''}</span>`
    : `<span class="cal-p-ev${s.example ? ' ex' : ''}">${esc(s.example ? s.answers?.[0] ?? s.text : s.text)}</span>`).join('');
  const title = a.title || n ? `<p class="cal-p-title">${n ? `<b class="qn">${n}</b> ` : ''}${html.title ?? esc(a.title)}</p>` : '';
  if (isPair(a) && a.view !== 'month') return pairPaperHtml(a, title);
  if (a.view === 'month') {
    return `<div class="cal-p">${title}<table class="cal-p-month"><thead><tr>${SHORT.map(d => `<th>${d}</th>`).join('')}</tr></thead><tbody>${Array.from({ length: days.length / 7 }, (_, w) => `<tr>${days.slice(w * 7, w * 7 + 7).map((d, i) => `<td class="${d.outside ? 'out' : ''}"><b>${esc(d.short)}</b>${cell(w * 7 + i, '')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }
  return `<div class="cal-p">${title}<table class="cal-p-week"><thead><tr><th></th>${days.map(d => `<th>${esc(a.view === 'day' ? d.label : d.short)}</th>`).join('')}</tr></thead><tbody>${times.map(t => `<tr><th>${esc(timeLabel(t))}</th>${days.map((_, i) => `<td>${cell(i, t)}</td>`).join('')}</tr>`).join('')}</tbody></table>${a.mode === 'create' ? '<p class="cal-p-how">Write your events in the calendar.</p>' : ''}</div>`;
}

registerElement('calendar', {
  ownStart: true,
  name: 'Calendar',
  choices: ({ node, update }) => {
    const a = calAttrs(node.attrs);
    const pair = isPair(a);
    return [
      {
        type: 'select',
        label: 'What learners do',
        value: pair ? 'pair' : a.mode,
        options: [{ value: 'read', label: 'Read only' }, { value: 'slots', label: 'Fill the slots' }, { value: 'create', label: 'Add events' }, { value: 'pair', label: 'Find a time together' }],
        set: (v) => update(v === 'pair' ? { mode: 'slots', view: a.view === 'month' ? 'week' : a.view, pair: { free: pairFree(a) } } : { mode: v, pair: a.pair ? { free: pairFree(a), off: true } : null }),
      },
    ];
  },
});
