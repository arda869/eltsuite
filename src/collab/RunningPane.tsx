import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { NSelect } from '../components/Select';
import { SidePanel } from '../components/SidePanel';
import { PCheck, PSection } from '../editor/ElementPanel';
import { onPhone } from '../lib/useMedia';
import { chooseElement, frontElementTab, useElementTab } from '../editor/elementTabCore';
import '../editor/table.css';
import { PX_PER_CM, pageMetrics } from './documentLayout';
import { FIELDS, NUMBER_FORMATS, isEmptyRun, startOf, type FieldKind, type NumberFormat, type Part } from './running';
import { insertFields } from './RunField';
import { runLabel, type RunHeads } from './RunningHeads';

// The settings of headers and footers, at the right while you write one: what you can add, how pages are numbered,
// which pages differ, and how far from the paper's edge they are. They stand where an element's settings do: a tab
// of the document's pane, or, on a narrow screen, the same panel (SidePanel.tsx).
export function RunningPane({ hf, docked = false }: { hf: RunHeads; /** The page has the pane at the right: this is a tab of it, and nothing while it is closed. */ docked?: boolean }) {
  const { at, layout, editor } = hf, tab = useElementTab(), owner = useRef({}).current;
  const part: Part = at?.part ?? 'header', page = at?.page ?? 0, run = hf.pageRun(page);
  const title = runLabel(layout, part, page, run.own[part] ? run.section : -1);
  // Its tab, until a table in the header is chosen; then the table's, and this one again after it.
  useEffect(() => { chooseElement(owner, title); frontElementTab(true); return () => chooseElement(owner, null); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Asked for with its button while a table in the header is chosen: its tab again.
  useEffect(() => { if (hf.optionsAsked) { chooseElement(owner, title); frontElementTab(true); } }, [hf.optionsAsked]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (tab.owner === owner) chooseElement(owner, title);
    else if (tab.name === null) { chooseElement(owner, title); frontElementTab(true); }
  }, [tab.owner, tab.name, title]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!at) return null;
  const back = () => { hf.setPane(false); editor?.view.focus(); };
  const keys = { onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); back(); } } }, label = 'Header and footer options';
  const body = <RunningOptions hf={hf} page={at.page} part={part} empty={isEmptyRun(hf.running[hf.keyAt(part, at.page)])} />;
  if (!tab.host) return docked ? null : createPortal(<SidePanel {...keys} title={title} label={label} asked onClose={back}>{body}</SidePanel>, document.body);
  return tab.owner === owner && tab.front ? createPortal(<div {...keys} className="el-win in-tab" role="group" aria-label={label}>{body}</div>, tab.host) : null;
}

/** Everything there is to choose for a header or footer. */
export function RunningOptions({ hf, page, part, empty }: { hf: RunHeads; page: number; part: Part; empty: boolean }) {
  const { layout, editor } = hf, run = hf.pageRun(page), other: Part = part === 'header' ? 'footer' : 'header';
  const add = (...parts: (FieldKind | { text: string })[]) => { if (editor) insertFields(editor, parts); };
  const set = hf.setLayout;
  const button = (label: string, onClick: () => void, disabled = false) => <button key={label} type="button" className="btn" disabled={disabled} onClick={onClick}>{label}</button>;
  return (
    <div className="el-win-body">
      <div className="el-panel"><div className="el-panel-in tp-panel run-pane">
        <PSection title="Add">
          <div className="tp-two">
            {button('Page number', () => add('page'))}
            {button('Page 1 of 4', () => add({ text: 'Page ' }, 'page', { text: ' of ' }, 'pages'))}
            {FIELDS.filter((f) => f.k !== 'page' && (f.k !== 'author' || hf.ctx.author) && (f.k !== 'logo' || hf.ctx.logo)).map((f) => button(f.label, () => add(f.k)))}
          </div>
          <p className="hint">{onPhone() ? 'Each field is added at your cursor.' : 'Each field is added at your cursor. Press Tab for the centre, and again for the right.'}</p>
        </PSection>
        <PSection title="Page numbers">
          <div className="tp-two">
            <span className="el-field"><span className="el-label">Style</span><NSelect aria-label="Page number style" value={layout.numberFormat ?? 'n'} onChange={(e) => set({ numberFormat: e.target.value as NumberFormat })}>{NUMBER_FORMATS.map((f) => <option key={f.k} value={f.k}>{f.label}</option>)}</NSelect></span>
            <Num label="First page number" value={startOf(layout)} max={9999} onValue={(pageNumberStart) => set({ pageNumberStart })} />
          </div>
        </PSection>
        <PSection title="Pages that differ">
          <PCheck on={!!layout.firstDifferent} set={(on) => set({ firstDifferent: on })}>Different first page</PCheck>
          <PCheck on={!!layout.evenDifferent} set={(on) => set({ evenDifferent: on })}>Different odd and even pages</PCheck>
          {run.section >= 0 && <PCheck on={!run.own[part]} set={(on) => hf.setSame(part, on)}>Same as the previous section</PCheck>}
        </PSection>
        <PSection title="Distance from the edge">
          <div className="tp-two"><Distance hf={hf} part="header" /><Distance hf={hf} part="footer" /></div>
        </PSection>
        <PSection title={part === 'header' ? 'This header' : 'This footer'}>
          {button(`Go to the ${other}`, () => hf.start({ page, part: other }))}
          {button(`Remove this ${part}`, () => { editor?.chain().focus().clearContent(true).run(); }, empty)}
        </PSection>
      </div></div>
    </div>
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
    <label className="el-field"><span className="el-label">{label}</span>
      <span className="tp-cm"><input type="number" min={0} max={max} step={step} value={typed ?? value} aria-label={unit ? `${label}, in ${unit === 'cm' ? 'centimetres' : 'inches'}` : label}
        onChange={(e) => { setTyped(e.target.value); const n = Number(e.target.value); if (e.target.value.trim() && Number.isFinite(n) && n >= 0 && n <= max) onValue(step === 1 ? Math.round(n) : n); }} onBlur={() => setTyped(null)} />{unit && <i aria-hidden="true">{unit}</i>}</span>
    </label>
  );
}
