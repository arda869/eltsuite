import { DateField } from '../components/DateField';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { hasActivityKey, type ActivityConfig, type ActivityItem } from './model';
export { LanguageMaze } from './MazeBoard';
import type { ActivityAction, ActivityState } from './state';

type Props = { c: ActivityConfig; s: ActivityState; person: string; teacher: boolean; canAct: boolean; send: (a: ActivityAction) => void; body: (i: ActivityItem) => ReactNode };

export function LogicGrid({ c, s, person, teacher, canAct, send, body }: Props) {
  const marks = s.logicMarks?.[person] ?? {}, result = s.responseChecks?.[person], revealed = s.phase === 'revealed';
  const rows = c.settings.logicRows ?? [], cols = c.settings.logicColumns ?? [];
  return <><p className="hint">Tap a square: once for no (×), twice for yes (●). Tap a clue when you’ve used it.</p><div className="ca-logic"><div className="ca-logic-scroll"><table><thead><tr><th scope="col" data-typed-box=""><span data-typed="-1:formTitle">{c.settings.formTitle || 'Match'}</span></th>{cols.map((col, n) => <th scope="col" key={n} data-typed-box=""><span data-typed={`-1:col-${n}`}>{col}</span></th>)}</tr></thead><tbody>{rows.map((row, r) => <tr key={r}><th scope="row" data-typed-box=""><span data-typed={`-1:row-${r}`}>{row}</span></th>{cols.map((col, k) => {
    const id = `${r}:${k}`, mark = revealed && c.settings.logicSolution?.length ? c.settings.logicSolution[r] === k ? 'yes' : 'x' : marks[id];
    return <td key={k}><button type="button" className={`${mark ?? ''} ${mark && result?.fields[id] === false ? 'wrong' : ''}`} disabled={!canAct || teacher} aria-label={`${row}, ${col}: ${mark === 'yes' ? 'yes' : mark === 'x' ? 'no' : 'blank'}`} onClick={() => send({ type: 'logicMark', row: r, col: k })}>{mark === 'yes' ? '●' : mark === 'x' ? '×' : <span aria-hidden="true">·</span>}</button></td>;
  })}</tr>)}</tbody></table></div><section className="ca-logic-clues"><h4>Clues</h4><ol>{c.items.map(item => <li key={item.id}><button data-typed-item={`${item.id}:title`} className={s.usedClues?.[person]?.includes(item.id) ? 'used' : ''} type="button" disabled={!canAct || teacher} aria-pressed={!!s.usedClues?.[person]?.includes(item.id)} onClick={() => send({ type: 'clue', itemId: item.id })}>{body(item)}</button></li>)}</ol></section></div><div className="ca-response-footer">{!teacher && <button type="button" className="btn primary small-btn" disabled={!canAct} onClick={() => send({ type: 'checkResponse' })}>{hasActivityKey(c) ? 'Check the grid' : 'Finish'}</button>}<span role="status">{result?.message}</span></div></>;
}

export function FormCompletion({ c, s, person, teacher, canAct, send, body }: Props) {
  const [values, setValues] = useState<Record<string, string>>(s.answers[person] ?? {});
  // What this screen last sent, so leaving a box unchanged sends nothing and a change back is still sent.
  const sent = useRef<Record<string, string>>({});
  useEffect(() => { sent.current = {}; setValues(s.answers[person] ?? {}); }, [person, c.id, s.phase, s.startedAt]); // eslint-disable-line react-hooks/exhaustive-deps -- a new seat, a reset or a restart starts with that saved response
  const save = (id: string, value: string) => { if (value !== (sent.current[id] ?? s.answers[person]?.[id] ?? '')) { sent.current[id] = value; send({ type: 'answer', itemId: id, value }); } };
  const result = s.responseChecks?.[person];
  const change = (item: ActivityItem, value: string, now = true) => { setValues(v => ({ ...v, [item.id]: value })); if (now) save(item.id, value); };
  const display = teacher ? s.answers[person] ?? {} : values;
  return <form className="ca-form" onSubmit={e => { e.preventDefault(); if (canAct && !teacher) { sent.current = { ...values }; send({ type: 'submitForm', values }); } }}>
    {c.settings.formTitle && <h3>{c.settings.formTitle}</h3>}<div className="ca-form-fields" style={{ '--form-cols': c.settings.formColumns ?? 1 } as CSSProperties}>{c.items.map(item => {
      const kind = item.fieldKind ?? 'short', value = display[item.id] ?? '', inputId = `${c.id}-${person}-${item.id}`, wrong = result?.fields[item.id] === false;
      let selected: string[] = []; if (kind === 'tick') try { selected = JSON.parse(value || '[]'); } catch { selected = []; }
      const locked = !canAct || teacher;
      return <fieldset key={`${person}:${item.id}`} className={`${item.fullWidth || kind === 'long' ? 'full' : ''} ${wrong ? 'wrong' : ''}`}><legend>{item.title}{item.required === false && <small>Optional</small>}</legend>{item.picture && <div className="ca-form-picture">{body({ ...item, title: '', content: [] })}</div>}
        {kind === 'long' ? <textarea aria-label={item.title} id={inputId} rows={4} maxLength={5000} value={value} disabled={locked} onChange={e => change(item, e.target.value, false)} onBlur={() => !teacher && save(item.id, value)} />
          : ['choice', 'tick', 'rating'].includes(kind) ? <div className={`ca-form-options ${kind === 'rating' ? 'rating' : ''}`}>{(kind === 'rating' ? ['1', '2', '3', '4', '5'] : item.options ?? []).map(option => <label key={option}><input type={kind === 'tick' ? 'checkbox' : 'radio'} name={inputId} value={option} checked={kind === 'tick' ? selected.includes(option) : value === option} disabled={locked} onChange={e => change(item, kind === 'tick' ? JSON.stringify(e.target.checked ? [...selected, option] : selected.filter(x => x !== option)) : option)} /><span>{option}</span></label>)}</div>
          : kind === 'date' ? <DateField label={item.title} id={inputId} quick="none" value={value} disabled={locked} onChange={d => change(item, d)} />
          : <input aria-label={item.title} id={inputId} type="text" maxLength={1000} value={value} disabled={locked} onChange={e => change(item, e.target.value, false)} onBlur={() => !teacher && save(item.id, value)} />}
        {item.question && <small>{item.question}</small>}{wrong && <small className="ca-field-feedback">Check this answer.</small>}
      </fieldset>;
    })}</div><div className="ca-response-footer">{!teacher && <button type="submit" className="btn primary small-btn" disabled={!canAct} onMouseDown={e => e.preventDefault()}>{hasActivityKey(c) ? 'Check' : 'Send my answers'}</button>}<span role="status">{result?.message ?? ''}</span></div>
  </form>;
}
