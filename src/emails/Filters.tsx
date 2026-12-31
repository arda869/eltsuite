import { Select } from '../components/Select';
import { WinCloseIcon } from '../components/Window';
import { FIELD, FIELDS, freshRule, isGroup, MADE_WORDS, MOST_DEEP, PLAN_WORDS, zoneName, type Group, type Rule } from '../../functions/emails/filters.js';

// Who gets an email: filters, and groups of them inside each other. What they mean is in functions/emails/filters.js, for the app
// and for our server.

export type Choices = { orgs: { id: string; name: string }[]; zones: string[]; noZone: number; unlessSaid: boolean; news: number; teachers: number };
const opts = (o: Record<string, string>) => Object.entries(o).map(([v, label]) => ({ v, label }));
const UNITS = [{ v: 'day', label: 'days' }, { v: 'week', label: 'weeks' }, { v: 'month', label: 'months' }];

export function Num({ value, set, label, least = 0, most = 9999 }: { value: number; set: (n: number) => void; label: string; least?: number; most?: number }) {
  return <input className="hq-in oe-num" type="number" inputMode="numeric" min={least} max={most} aria-label={label} value={Number.isFinite(value) ? value : ''} onChange={(e) => set(Math.min(most, Math.max(0, Math.floor(Number(e.target.value) || 0))))} onBlur={() => value < least && set(least)} />;
}

function Line({ r, set, remove, choices, at }: { r: Rule; set: (r: Rule) => void; remove: () => void; choices: Choices | null; at: string }) {
  const f = FIELD[r.f], valued = f.kind === 'plan' || f.kind === 'made' || f.kind === 'tz' || (f.kind === 'org' && (r.op === 'is' || r.op === 'not'));
  const values = f.kind === 'plan' ? opts(PLAN_WORDS) : f.kind === 'made' ? opts(MADE_WORDS) : f.kind === 'tz' ? (choices?.zones ?? (r.v ? [r.v] : [])).map((z) => ({ v: z, label: zoneName(z) })) : (choices?.orgs ?? []).map((o) => ({ v: o.id, label: o.name }));
  const op = (k: string) => set({ ...r, op: k, ...(f.kind === 'org' ? { v: k === 'is' || k === 'not' ? r.v ?? '' : undefined } : {}) });
  return (
    <div className="oe-rule" role="group" aria-label={at}>
      <Select className="oe-f" label={`${at}: what`} value={r.f} options={FIELDS.map((x) => ({ v: x.k, label: x.label }))} search={false} onChange={(k) => set(freshRule(k))} />
      <Select className="oe-op" label={`${at}: how`} value={r.op} options={f.ops.map(([v, label]) => ({ v, label }))} search={false} onChange={op} />
      {r.n !== undefined && <Num label={`${at}: number`} value={r.n} least={f.kind === 'ago' ? 1 : 0} set={(n) => set({ ...r, n })} />}
      {f.kind === 'ago' && <Select className="oe-u" listWidth={120} label={`${at}: days, weeks or months`} value={r.u ?? 'day'} options={UNITS} onChange={(u) => set({ ...r, u })} />}
      {f.kind === 'ago' && r.op === 'before' && <span className="oe-w">ago</span>}
      {f.kind === 'many' && <span className="oe-w">{f.of![r.n === 1 ? 0 : 1]}</span>}
      {f.kind === 'made' && <span className="oe-w">made</span>}
      {valued && <Select className="oe-v" label={`${at}: which`} value={r.v ?? ''} options={values} placeholder="Choose…" onChange={(v) => set({ ...r, v })} />}
      <button type="button" className="icon-btn oe-x" aria-label={`Remove ${at.toLowerCase()}`} data-tip="Remove" onClick={remove}><WinCloseIcon /></button>
      {f.about && <span className="oe-about">{f.about}{f.kind === 'tz' && choices?.noZone ? ` ${choices.noZone} of ${choices.teachers} have none.` : ''}</span>}
    </div>
  );
}

const HOW = [{ v: 'all', label: 'all of these' }, { v: 'any', label: 'any of these' }, { v: 'none', label: 'none of these' }] as const;
/** `start` is where a first filter begins. */
export function Filters({ g, set, choices, deep = 1, at = '', start = 'classes', none = 'No filters: every teacher.' }: { g: Group; set: (g: Group) => void; choices: Choices | null; deep?: number; at?: string; start?: string; none?: string }) {
  const put = (i: number, x: Rule | Group | null) => set({ ...g, of: x ? g.of.map((y, n) => (n === i ? x : y)) : g.of.filter((_, n) => n !== i) });
  return (
    <div className={'oe-group' + (deep > 1 ? ' is-in' : '')} role="group" aria-label={at ? `Group ${at}` : 'Filters'}>
      {!g.of.length && deep === 1 && <p className="oe-none">{none}</p>}
      {(g.of.length > 1 || g.q === 'none' || deep > 1) && <div className="oe-how"><span>{deep > 1 ? 'They match' : 'Teachers who match'}</span><Select label={at ? `Group ${at}: how many must be true` : 'How many must be true'} value={g.q} options={[...HOW]} listWidth={140} onChange={(q) => set({ ...g, q })} /></div>}
      {g.of.map((x, i) => {
        const name = `${at ? at + '.' : ''}${i + 1}`;
        return isGroup(x)
          ? <div key={`${i}-${g.of.length}`} className="oe-inner"><Filters g={x} set={(y) => put(i, y)} choices={choices} deep={deep + 1} at={name} /><button type="button" className="icon-btn oe-x" aria-label={`Remove group ${name}`} data-tip="Remove the group" onClick={() => put(i, null)}><WinCloseIcon /></button></div>
          : <Line key={`${i}-${g.of.length}`} r={x} set={(y) => put(i, y)} remove={() => put(i, null)} choices={choices} at={`Filter ${name}`} />;
      })}
      <div className="oe-adds">
        <button type="button" className="btn small-btn" onClick={() => set({ ...g, of: [...g.of, freshRule(start)] })}>Add a filter</button>
        {deep < MOST_DEEP && g.of.length > 0 && <button type="button" className="btn small-btn" onClick={() => set({ ...g, of: [...g.of, { q: 'any', of: [freshRule('plan')] }] })}>Add a group</button>}
        {deep === 1 && g.of.length === 1 && g.q !== 'none' && <button type="button" className="btn small-btn link" onClick={() => set({ ...g, q: 'none' })}>Everyone except these</button>}
      </div>
    </div>
  );
}
