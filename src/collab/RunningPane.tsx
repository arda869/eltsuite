import { useState } from 'react';
import { NSelect } from '../components/Select';
import { UiIcon } from '../components/UiIcon';
import { PX_PER_CM, pageMetrics } from './documentLayout';
import { FIELDS, NUMBER_FORMATS, isEmptyRun, startOf, type FieldKind, type NumberFormat, type Part } from './running';
import { insertFields } from './RunField';
import { runLabel, type RunHeads } from './RunningHeads';

// The settings of headers and footers, in the panel on the right while you write one: what you can
// add, how pages are numbered, which pages differ, and how far from the paper's edge they are.
export function RunningPane({ hf }: { hf: RunHeads }) {
  const { at, layout, editor } = hf;
  if (!at) return null;
  const part = at.part, other: Part = part === 'header' ? 'footer' : 'header', run = hf.pageRun(at.page);
  const add = (...parts: (FieldKind | { text: string })[]) => { if (editor) insertFields(editor, parts); };
  const set = hf.setLayout;
  const back = () => { hf.setPane(false); editor?.view.focus(); };
  return (
    <aside className="cd-side run-pane" aria-label="Header and footer options" onKeyDown={(e) => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); back(); } }}>
      <div className="run-pane-head">
        <b>{runLabel(layout, part, at.page, run.own[part] ? run.section : -1)}</b>
        <button type="button" className="win-btn" aria-label="Close the options" data-tip="Close" onClick={back}><UiIcon name="close" size={17} /></button>
      </div>
      <section aria-labelledby="run-add">
        <h3 id="run-add">Add</h3>
        <div className="run-adds">
          <button type="button" className="btn small-btn" onClick={() => add('page')}>Page number</button>
          <button type="button" className="btn small-btn" onClick={() => add({ text: 'Page ' }, 'page', { text: ' of ' }, 'pages')}>Page 1 of 4</button>
          {FIELDS.filter((f) => f.k !== 'page' && (f.k !== 'author' || hf.ctx.author) && (f.k !== 'logo' || hf.ctx.logo)).map((f) => <button key={f.k} type="button" className="btn small-btn" onClick={() => add(f.k)}>{f.label}</button>)}
        </div>
        <p className="hint">They go where your cursor is. Press Tab for the centre, and again for the right.</p>
      </section>
      <section aria-labelledby="run-numbers">
        <h3 id="run-numbers">Page numbers</h3>
        <div className="run-row"><span>Style</span><NSelect aria-label="Page number style" value={layout.numberFormat ?? 'n'} onChange={(e) => set({ numberFormat: e.target.value as NumberFormat })}>{NUMBER_FORMATS.map((f) => <option key={f.k} value={f.k}>{f.label}</option>)}</NSelect></div>
        <Num label="Start at" value={startOf(layout)} max={9999} onValue={(pageNumberStart) => set({ pageNumberStart })} />
      </section>
      <section aria-labelledby="run-pages">
        <h3 id="run-pages">Pages that differ</h3>
        <label className="run-check"><input type="checkbox" checked={!!layout.firstDifferent} onChange={(e) => set({ firstDifferent: e.target.checked })} />Different first page</label>
        <label className="run-check"><input type="checkbox" checked={!!layout.evenDifferent} onChange={(e) => set({ evenDifferent: e.target.checked })} />Different odd and even pages</label>
        {run.section >= 0 && <label className="run-check"><input type="checkbox" checked={!run.own[part]} onChange={(e) => hf.setSame(part, e.target.checked)} />Same as the section before</label>}
      </section>
      <section aria-labelledby="run-place">
        <h3 id="run-place">Distance from the edge</h3>
        <Distance hf={hf} part="header" />
        <Distance hf={hf} part="footer" />
      </section>
      <section className="run-end">
        <button type="button" className="btn" onClick={() => hf.start({ page: at.page, part: other })}>Go to the {other}</button>
        <button type="button" className="btn" disabled={isEmptyRun(hf.running[hf.keyAt(part, at.page)])} onClick={() => { editor?.chain().focus().clearContent(true).run(); }}>Remove this {part}</button>
      </section>
    </aside>
  );
}

const unitNow = () => { try { return localStorage.getItem('cd.marginUnit') === 'in' ? 'in' : 'cm'; } catch { return 'cm'; } };
function Distance({ hf, part }: { hf: RunHeads; part: Part }) {
  const unit = unitNow(), per = unit === 'in' ? 96 : PX_PER_CM, most = pageMetrics(hf.layout).h / 4;
  return <Num label={part === 'header' ? 'Header from the top' : 'Footer from the bottom'} unit={unit} step={unit === 'in' ? 0.1 : 0.25} value={Math.round((hf.distance[part] / per) * 100) / 100} max={Math.floor((most / per) * 10) / 10} onValue={(v) => hf.setLayout({ [part + 'Distance']: v * per })} />;
}
// A number that changes the page as soon as it makes sense, and goes back to the last one when it doesn't.
function Num({ label, unit, value, max, step = 1, onValue }: { label: string; unit?: string; value: number; max: number; step?: number; onValue: (n: number) => void }) {
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <label className="run-row"><span>{label}</span>
      <span className="run-num"><input type="number" min={0} max={max} step={step} value={typed ?? value} aria-label={unit ? `${label}, in ${unit === 'cm' ? 'centimetres' : 'inches'}` : label}
        onChange={(e) => { setTyped(e.target.value); const n = Number(e.target.value); if (e.target.value.trim() && Number.isFinite(n) && n >= 0 && n <= max) onValue(step === 1 ? Math.round(n) : n); }} onBlur={() => setTyped(null)} />{unit && <small aria-hidden="true">{unit}</small>}</span>
    </label>
  );
}
