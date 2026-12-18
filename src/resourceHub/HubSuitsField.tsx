import { MultiSelect } from '../components/MultiSelect';
import { SUIT_ROWS, cleanSuits, type HubSuits } from './classFit';

/** Editors say which kinds of class an activity suits (tracker 3.06). Each row is the same multi-choice
 *  drop-down as Interaction; a row left empty means any. Until the tick is on, an editor hasn't checked,
 *  and teachers' cards match on the level only. */
export function HubSuitsField({ value, onChange }: { value?: HubSuits | null; onChange: (value: HubSuits | null) => void }) {
  const checked = !!value;
  const set = (key: keyof HubSuits, labels: string[]) => {
    const row = SUIT_ROWS.find(item => item.key === key)!;
    const values = row.options.filter(([, label]) => labels.includes(label)).map(([v]) => v);
    onChange(cleanSuits({ ...(value ?? {}), [key]: values }) ?? {});
  };
  return <fieldset className="rhe-suits-field">
    <legend>Which classes it suits</legend>
    <label className="rhe-tick"><input type="checkbox" checked={checked} onChange={event => onChange(event.target.checked ? value ?? {} : null)} /><span><b>An editor has checked this</b><small>{checked ? 'Teachers see “Fits” and their class’s name on the card when a class matches. Leave a row empty when any will do.' : 'Not checked yet. Teachers’ cards match on the level only and say “Suitability not checked yet”.'}</small></span></label>
    <div className="rhe-suits-rows">
      {SUIT_ROWS.map(row => {
        const picked = ((value?.[row.key] ?? []) as string[]);
        const labels = row.options.filter(([v]) => picked.includes(v)).map(([, label]) => label);
        return <label key={row.key}>{row.label}<MultiSelect label={row.label} options={row.options.map(([, label]) => label)} value={labels} placeholder={checked ? 'Any' : 'Not checked yet'} onChange={list => set(row.key, list)} /></label>;
      })}
    </div>
  </fieldset>;
}
