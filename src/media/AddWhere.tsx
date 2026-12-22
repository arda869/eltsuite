import { useId, useState } from 'react';
import { short } from './Timeline';

// Where new speech or a new song goes: at the playhead, or after everything else. The last choice is kept in this
// browser, for each of the two on its own.
export type Where = 'head' | 'end';
export function useAddWhere(what: 'speech' | 'song') {
  const key = 'll.addAt.' + what;
  const [where, set] = useState<Where>(() => { try { return localStorage.getItem(key) === 'end' ? 'end' : 'head'; } catch { return 'head'; } });
  return [where, (w: Where) => { set(w); try { localStorage.setItem(key, w); } catch { /* fine */ } }] as const;
}

export function AddWhere({ where, onChange, head, disabled }: { where: Where; onChange: (w: Where) => void; head: number; disabled?: boolean }) {
  const name = useId();
  return (
    <fieldset className="add-where" disabled={disabled}>
      <legend>Add it</legend>
      {([['head', `At the playhead · ${short(head)}`], ['end', 'At the end']] as const).map(([k, label]) => (
        <label key={k} className={where === k ? 'on' : ''}><input type="radio" name={name} checked={where === k} onChange={() => onChange(k)} />{label}</label>
      ))}
    </fieldset>
  );
}
