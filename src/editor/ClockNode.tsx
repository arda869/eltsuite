import { onPhone } from '../lib/useMedia';
import { mergeAttributes, Node } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { useEffect, useRef, useState } from 'react';
import { NSelect } from '../components/Select';
import { newId } from '../lib/tasks';
import { angleOf, clockAttrs, formatTime, handAngles, moveHourHand, moveMinuteHand, newClockAttrs, parseTime, scoreClock, stepTime, timeWords, clockKeyText, type ClockKey, type ClockMode, type ClockTime } from '../lib/clock';
export * from '../lib/clock';
import './clock.css';
import { registerElement } from './elementKinds';
import { RichAttrField } from './RichAttrField';
import { AttrWords } from '../communicative/richText';
import { withRest } from './AtRest';

// The clock (4.16): an analogue clock that shows a time, or a "Set the time" question where
// learners move the hands. The hour hand moves with the minutes, as on a real clock.
// The answer stays in the answer key (questions.ts splitKey), never on a learner's device.

const C = 100; // centre of the 200 × 200 face
const R = 92;
const at = (angle: number, r: number) => { const rad = (angle * Math.PI) / 180; return { x: C + Math.sin(rad) * r, y: C - Math.cos(rad) * r }; };

type Hand = 'hour' | 'minute';

/** The clock face. With onChange, both hands can be dragged and moved with the keyboard. */
export function ClockFace({ time, onChange, step = 5, numbers = true, label = 'Clock', state }: {
  time: ClockTime; onChange?: (t: ClockTime) => void; step?: number; numbers?: boolean; label?: string; state?: 'right' | 'wrong' | null;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<Hand | null>(null);
  const live = useRef(time);
  live.current = time;
  const { hour, minute } = handAngles(time);
  const pointer = (e: React.PointerEvent) => {
    const box = svg.current?.getBoundingClientRect();
    if (!box) return null;
    const dx = e.clientX - (box.left + box.width / 2), dy = e.clientY - (box.top + box.height / 2);
    return { angle: angleOf(dx, dy), near: Math.hypot(dx, dy) / (box.width / 2) };
  };
  const turn = (hand: Hand, angle: number) => onChange?.(hand === 'minute' ? moveMinuteHand(live.current, angle, step) : moveHourHand(live.current, angle));
  const down = (e: React.PointerEvent, hand?: Hand) => {
    if (!onChange) return;
    const p = pointer(e);
    if (!p) return;
    e.preventDefault();
    e.stopPropagation();
    // A hand grabbed is the hand moved; a tap on the face moves the hour hand near the middle
    // and the minute hand near the edge.
    const h: Hand = hand ?? (p.near < 0.55 ? 'hour' : 'minute');
    setDrag(h);
    svg.current?.setPointerCapture?.(e.pointerId);
    turn(h, p.angle);
  };
  const move = (e: React.PointerEvent) => { if (!drag) return; const p = pointer(e); if (p) turn(drag, p.angle); };
  const up = (e: React.PointerEvent) => { if (!drag) return; setDrag(null); svg.current?.releasePointerCapture?.(e.pointerId); };
  const key = (hand: Hand) => (e: React.KeyboardEvent) => {
    if (!onChange) return;
    const by = hand === 'hour' ? 60 : step;
    const moves: Record<string, number> = { ArrowUp: by, ArrowRight: by, ArrowDown: -by, ArrowLeft: -by, PageUp: hand === 'hour' ? 180 : 15, PageDown: hand === 'hour' ? -180 : -15 };
    if (!(e.key in moves)) return;
    e.preventDefault();
    e.stopPropagation();
    onChange(stepTime(time, moves[e.key]));
  };
  const handEl = (hand: Hand) => {
    const angle = hand === 'hour' ? hour : minute;
    const tip = at(angle, hand === 'hour' ? 50 : 74);
    // The knobs sit inside the ring of numbers, so a hand never hides the number it points at.
    const grab = at(angle, hand === 'hour' ? 32 : 50);
    const words = timeWords(time);
    return (
      <g
        className={'ck-hand ck-' + hand + (drag === hand ? ' dragging' : '')}
        {...(onChange ? { role: 'slider', tabIndex: 0, 'aria-label': hand === 'hour' ? `${label}: hour hand` : `${label}: minute hand`, 'aria-valuemin': 0, 'aria-valuemax': hand === 'hour' ? 11 : 59, 'aria-valuenow': hand === 'hour' ? time.h : time.m, 'aria-valuetext': words, onKeyDown: key(hand), onPointerDown: (e: React.PointerEvent) => down(e, hand) } : { 'aria-hidden': true })}
      >
        <line className="ck-hit" x1={C} y1={C} x2={tip.x} y2={tip.y} />
        <line className="ck-stick" x1={C} y1={C} x2={tip.x} y2={tip.y} />
        {onChange && <circle className="ck-knob" cx={grab.x} cy={grab.y} r={hand === 'hour' ? 7 : 8} />}
      </g>
    );
  };
  return (
    <svg
      ref={svg}
      className={'ck-face' + (onChange ? ' movable' : '') + (state ? ' ' + state : '')}
      viewBox="0 0 200 200"
      role={onChange ? 'group' : 'img'}
      aria-label={onChange ? label : `${label}: ${timeWords(time)}`}
      onPointerDown={onChange ? (e) => down(e) : undefined}
      onPointerMove={onChange ? move : undefined}
      onPointerUp={onChange ? up : undefined}
      onPointerCancel={onChange ? up : undefined}
    >
      <circle className="ck-rim" cx={C} cy={C} r={R} />
      {Array.from({ length: 60 }, (_, i) => { const big = i % 5 === 0; const a = at(i * 6, big ? 79 : 83), b = at(i * 6, 88); return <line key={i} className={big ? 'ck-tick big' : 'ck-tick'} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />; })}
      {handEl('hour')}
      {handEl('minute')}
      {/* Numbers are drawn over the hands, each on a little of the face, so they can always be read. */}
      {numbers && Array.from({ length: 12 }, (_, i) => { const p = at((i + 1) * 30, 66); return <text key={i} className="ck-num" x={p.x} y={p.y} textAnchor="middle" dominantBaseline="central">{i + 1}</text>; })}
      <circle className="ck-cap" cx={C} cy={C} r={5} />
    </svg>
  );
}

/** A learner's clock: shows a time, or (in "set" mode) the learner sets it. The value is "3:30". */
export function ClockQuestion({ attrs, value, onChange, disabled, result, revealed, hideAnswers, num }: {
  attrs: Record<string, unknown>; value: unknown; onChange?: (v: string) => void; disabled?: boolean;
  result?: ClockKey | null; revealed?: boolean; hideAnswers?: boolean; num?: React.ReactNode;
}) {
  const a = clockAttrs(attrs);
  const set = a.mode === 'set';
  const given = set ? parseTime(value) : null;
  // When the teacher shows the answer to the class, a clock nobody has set shows the answer itself.
  const answer = set && revealed && result && !given ? parseTime(result.answer) : null;
  const shown = answer ?? given ?? parseTime(a.time) ?? { h: 0, m: 0 };
  const score = set && result && !answer ? scoreClock(result, value) : null;
  const state = score && score.max ? (score.got ? 'right' : 'wrong') : null;
  const canMove = set && !disabled && !!onChange;
  return (
    <div className={'ck-q ck-mode-' + a.mode + (state ? ' ' + state : '')} data-qid={set && a.id ? a.id : undefined}>
      {(a.prompt || num) && <p className="ck-prompt">{num}{a.prompt && <span><AttrWords attrs={attrs} field="prompt" text={a.prompt} /></span>}</p>}
      <div className="ck-wrap">
        <ClockFace time={shown} step={a.step} numbers={a.numbers} label={set ? 'Your clock' : 'Clock'} state={state} onChange={canMove ? (t) => onChange!(formatTime(t)) : undefined} />
        {a.digital && <span className="ck-digital" aria-live="polite">{set && !given && !answer ? '–:––' : formatTime(shown)}</span>}
      </div>
      {/* Hands nobody has moved are not an answer yet, so twelve o’clock needs a way to say it. */}
      {canMove && !given && <p className="ck-how">Move the hands to set the time. <button type="button" className="btn link small" onClick={() => onChange!(formatTime(shown))}>Keep it at {timeWords(shown)}</button></p>}
      {(answer || state === 'wrong' && !hideAnswers) && result && <p className="ck-key">The answer: {clockKeyText(result)}</p>}
      {state === 'right' && <p className="ck-right">That’s right: {timeWords(shown)}.</p>}
    </div>
  );
}

// Teachers ----------------------------------------------------------------------------

function TimeInput({ value, onChange, label, placeholder }: { value: string; onChange: (v: string) => void; label: string; placeholder: string }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return (
    <input
      className="ck-time-in"
      value={draft}
      aria-label={label}
      placeholder={placeholder}
      inputMode="numeric"
      maxLength={5}
      onKeyDown={(e) => e.stopPropagation()}
      onChange={(e) => { setDraft(e.target.value); const t = parseTime(e.target.value); if (t) onChange(formatTime(t)); else if (!e.target.value.trim()) onChange(''); }}
      onBlur={() => setDraft(value)}
    />
  );
}

function ClockView({ node, updateAttributes, selected }: NodeViewProps) {
  const a = clockAttrs(node.attrs);
  const set = a.mode === 'set';
  const shownText = set ? a.answer : a.time;
  const shown = parseTime(shownText) ?? { h: 0, m: 0 };
  const put = (v: string) => updateAttributes(set ? { answer: v } : { time: v || '12:00' });
  return (
    <NodeViewWrapper className={'block-node ck-node' + (selected ? ' is-selected' : '')} contentEditable={false}>
      <RichAttrField attrs={node.attrs} field="prompt" text={a.prompt} update={updateAttributes} className="ck-prompt-in" label="What learners do" placeholder={set ? 'What learners do, for example: Show half past three.' : 'Text above the clock (optional), for example: What time does Sam get up?'} />
      <div className="ck-edit">
        <div className="ck-wrap">
          <ClockFace time={shown} step={a.step} numbers={a.numbers} label={set ? 'Answer clock' : 'Clock'} onChange={(t) => put(formatTime(t))} />
        </div>
        <div className="ck-settings">
          <label>{set ? 'Answer (answer key)' : 'Time'}<TimeInput value={shownText} onChange={put} label={set ? 'Answer time' : 'Time shown'} placeholder="3:30" /></label>
          <span className="ck-words">{set && !a.answer ? 'No answer yet. Learners’ times won’t be marked.' : timeWords(shown)}</span>
          {set && a.answer && <button type="button" className="btn link small" onClick={() => updateAttributes({ answer: '' })}>Clear the answer</button>}
          <label>Minute hand<NSelect value={String(a.step)} onChange={(e) => updateAttributes({ step: Number(e.target.value) })}><option value="5">Moves in fives</option><option value="1">Hands move minute by minute</option></NSelect></label>
          <label className="check-row"><input type="checkbox" checked={a.numbers} onChange={(e) => updateAttributes({ numbers: e.target.checked })} /> Show numbers</label>
          <label className="check-row"><input type="checkbox" checked={a.digital} onChange={(e) => updateAttributes({ digital: e.target.checked })} /> Show the digital time</label>
        </div>
      </div>
      <span className="hint ck-hint">{(set ? 'Drag the hands or type the time to set the answer. Learners start at twelve o’clock and move the hands.' : 'Drag the hands or type the time. Learners see the clock, but can’t move it.').replace(/^Drag/, onPhone() ? 'Move' : 'Drag')}</span>
    </NodeViewWrapper>
  );
}

export const ClockNode = Node.create({
  name: 'clock',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes: () => ({ ...Object.fromEntries(Object.entries(newClockAttrs('set')).map(([k, v]) => [k, { default: v }])), id: { default: null } }),
  parseHTML: () => [{ tag: 'div[data-clock]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-clock': '' })],
  addNodeView: () => ReactNodeViewRenderer(withRest(ClockView, 'Clock')),
});

/** A new clock: "show" for a clock to read, "set" for a Set the time question. */
export const newClock = (mode: ClockMode) => ({ type: 'clock', attrs: { ...newClockAttrs(mode), id: 'ck' + newId() } });

registerElement('clock', {
  ownStart: true,
  name: (n) => (clockAttrs(n.attrs).mode === 'set' ? 'Set the time' : 'Clock'),
  choices: ({ node, update }) => {
    const a = clockAttrs(node.attrs);
    return [
      { type: 'seg', label: 'What learners do', value: a.mode, options: [{ value: 'show', label: 'Show a time' }, { value: 'set', label: 'Learners set the time' }], set: (k) => update(k === 'set'
        // The time shown becomes the answer, and learners' hands start at twelve, never at the answer.
        ? { mode: 'set', time: '12:00', ...(a.answer ? {} : { answer: a.time !== '12:00' ? a.time : '' }) }
        : { mode: 'show', ...(a.answer ? { time: a.answer } : {}) }) },
    ];
  },
});
