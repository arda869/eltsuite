// The two kinds of setting in a printing window: something to include, and a choice of a few.
export function PrintTick({ label, about, on, onChange }: { label: string; about?: string; on: boolean; onChange: () => void }) {
  return (
    <label className="ws-tick">
      <input type="checkbox" className="ws-switch" checked={on} onChange={onChange} />
      <span>{label}{about && <small>{about}</small>}</span>
    </label>
  );
}
export function PrintChoice<T extends string | boolean>({ name, said, value, set, all }: { name: string; said: string; value: T; set: (v: T) => void; all: [T, string][] }) {
  return (
    <div className="ws-row">
      <span aria-hidden="true">{name}</span>
      <span className="sh-switch" role="radiogroup" aria-label={said}>
        {all.map(([v, words]) => <button key={String(v)} type="button" role="radio" aria-checked={value === v} className={value === v ? 'on' : ''} onClick={() => set(v)}>{words}</button>)}
      </span>
    </div>
  );
}
