import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { hasActivityKey, mazeFinish, mazeStart, type ActivityConfig, type ActivityItem } from './model';
import type { ActivityAction, ActivityState } from './state';

type Props = { c: ActivityConfig; s: ActivityState; person: string; teacher: boolean; canAct: boolean; send: (a: ActivityAction) => void; body: (i: ActivityItem) => ReactNode };

export function LanguageMaze({ c, s, person, teacher, canAct, send, body }: Props) {
  const path = s.phase === 'revealed' ? c.settings.mazePath ?? [] : s.paths?.[person] ?? [];
  const result = s.responseChecks?.[person], cols = c.settings.mazeCols ?? 5;
  const grid = useRef<HTMLDivElement>(null);
  return <div className="ca-maze-wrap"><p className="hint">Start at Start. Move to touching cells{c.settings.mazeDiagonal ? ', including diagonals' : ' above, below, left or right'}. Select an earlier step to go back.</p>
    <div ref={grid} className="ca-maze" style={{ '--maze-cols': cols } as CSSProperties} aria-label="Language maze">{c.items.map((item, n) => {
      const selected = path.includes(item.id), start = item.id === mazeStart(c), finish = item.id === mazeFinish(c);
      return <button key={item.id} type="button" data-maze-cell={n} className={`${selected ? 'on' : ''} ${result?.fields[item.id] === false ? 'wrong' : ''}`} aria-pressed={selected} disabled={!canAct || teacher} onClick={() => send({ type: 'mazeStep', itemId: item.id })} onKeyDown={e => {
        const step = ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols } as Record<string, number>)[e.key];
        if (step === undefined) return; e.preventDefault(); const to = n + step;
        if (to >= 0 && to < c.items.length && (Math.abs(step) !== 1 || Math.floor(to / cols) === Math.floor(n / cols))) grid.current?.querySelector<HTMLButtonElement>(`[data-maze-cell="${to}"]`)?.focus();
      }}>{(start || finish) && <small>{start ? 'Start' : 'Finish'}</small>}<span>{body(item)}</span>{selected && <span className="ca-maze-step" aria-label={`Step ${path.indexOf(item.id) + 1}`}>{path.indexOf(item.id) + 1}</span>}</button>;
    })}</div><div className="ca-response-footer"><span role="status">{result?.message || `${path.length} ${path.length === 1 ? 'step' : 'steps'} taken`}</span>{!teacher && <button className="btn small-btn" type="button" disabled={!canAct || !path.length} onClick={() => send({ type: 'mazeRestart' })}>Start again</button>}</div></div>;
}

export function LogicGrid({ c, s, person, teacher, canAct, send, body }: Props) {
  const marks = s.logicMarks?.[person] ?? {}, result = s.responseChecks?.[person], revealed = s.phase === 'revealed';
  const rows = c.settings.logicRows ?? [], cols = c.settings.logicColumns ?? [];
  return <><p className="hint">Select a cell to cycle through blank, × (no) and ● (yes). Select a clue when you have used it.</p><div className="ca-logic"><div className="ca-logic-scroll"><table><thead><tr><th scope="col">{c.settings.formTitle || 'Match'}</th>{cols.map((col, n) => <th scope="col" key={n}>{col}</th>)}</tr></thead><tbody>{rows.map((row, r) => <tr key={r}><th scope="row">{row}</th>{cols.map((col, k) => {
    const id = `${r}:${k}`, mark = revealed && c.settings.logicSolution?.length ? c.settings.logicSolution[r] === k ? 'yes' : 'x' : marks[id];
    return <td key={k}><button type="button" className={`${mark ?? ''} ${result?.fields[id] === false ? 'wrong' : ''}`} disabled={!canAct || teacher} aria-label={`${row}, ${col}: ${mark === 'yes' ? 'yes' : mark === 'x' ? 'no' : 'blank'}`} onClick={() => send({ type: 'logicMark', row: r, col: k })}>{mark === 'yes' ? '●' : mark === 'x' ? '×' : <span aria-hidden="true">·</span>}</button></td>;
  })}</tr>)}</tbody></table></div><section className="ca-logic-clues"><h4>Clues</h4><ol>{c.items.map(item => <li key={item.id}><button className={s.usedClues?.[person]?.includes(item.id) ? 'used' : ''} type="button" disabled={!canAct || teacher} aria-pressed={!!s.usedClues?.[person]?.includes(item.id)} onClick={() => send({ type: 'clue', itemId: item.id })}>{body(item)}</button></li>)}</ol></section></div><div className="ca-response-footer">{!teacher && <button type="button" className="btn primary small-btn" disabled={!canAct} onClick={() => send({ type: 'checkResponse' })}>{hasActivityKey(c) ? 'Check the grid' : 'Finish'}</button>}<span role="status">{result?.message}</span></div></>;
}

export function FormCompletion({ c, s, person, teacher, canAct, send, body }: Props) {
  const [values, setValues] = useState<Record<string, string>>(s.answers[person] ?? {});
  useEffect(() => setValues(s.answers[person] ?? {}), [person, c.id, s.phase]); // A new seat or a reset starts with that saved response.
  const result = s.responseChecks?.[person];
  const change = (item: ActivityItem, value: string, save = true) => { setValues(v => ({ ...v, [item.id]: value })); if (save) send({ type: 'answer', itemId: item.id, value }); };
  const display = teacher ? s.answers[person] ?? {} : values;
  return <form className="ca-form" onSubmit={e => { e.preventDefault(); if (canAct && !teacher) send({ type: 'submitForm', values }); }}>
    {c.settings.formTitle && <h3>{c.settings.formTitle}</h3>}<div className="ca-form-fields" style={{ '--form-cols': c.settings.formColumns ?? 1 } as CSSProperties}>{c.items.map(item => {
      const kind = item.fieldKind ?? 'short', value = display[item.id] ?? '', inputId = `${c.id}-${person}-${item.id}`, wrong = result?.fields[item.id] === false;
      let selected: string[] = []; if (kind === 'tick') try { selected = JSON.parse(value || '[]'); } catch { selected = []; }
      const locked = !canAct || teacher;
      return <fieldset key={`${person}:${item.id}`} className={`${item.fullWidth || kind === 'long' ? 'full' : ''} ${wrong ? 'wrong' : ''}`}><legend>{item.title}{item.required === false && <small>Optional</small>}</legend>{item.picture && <div className="ca-form-picture">{body({ ...item, title: '', content: [] })}</div>}
        {kind === 'long' ? <textarea aria-label={item.title} id={inputId} rows={4} maxLength={5000} value={value} disabled={locked} onChange={e => change(item, e.target.value, false)} onBlur={() => !teacher && send({ type: 'answer', itemId: item.id, value })} />
          : ['choice', 'tick', 'rating'].includes(kind) ? <div className={`ca-form-options ${kind === 'rating' ? 'rating' : ''}`}>{(kind === 'rating' ? ['1', '2', '3', '4', '5'] : item.options ?? []).map(option => <label key={option}><input type={kind === 'tick' ? 'checkbox' : 'radio'} name={inputId} value={option} checked={kind === 'tick' ? selected.includes(option) : value === option} disabled={locked} onChange={e => change(item, kind === 'tick' ? JSON.stringify(e.target.checked ? [...selected, option] : selected.filter(x => x !== option)) : option)} /><span>{option}</span></label>)}</div>
          : <input aria-label={item.title} id={inputId} type={kind === 'date' ? 'date' : 'text'} maxLength={1000} value={value} disabled={locked} onChange={e => change(item, e.target.value, false)} onBlur={() => !teacher && send({ type: 'answer', itemId: item.id, value })} />}
        {item.question && <small>{item.question}</small>}{wrong && <small className="ca-field-feedback">Check this answer.</small>}
      </fieldset>;
    })}</div><div className="ca-response-footer">{!teacher && <button type="submit" className="btn primary small-btn" disabled={!canAct} onMouseDown={e => e.preventDefault()}>{hasActivityKey(c) ? 'Save and check' : 'Submit form'}</button>}<span role="status">{result?.message || (!teacher ? 'Your answers are saved as you leave each field.' : '')}</span></div>
  </form>;
}
