import { useEffect, useState, type ReactNode } from 'react';
import { Select } from '../components/Select';
import { TEXT_COLORS } from '../lib/textColours';
import { cellCss, FITS, LINE_WEIGHTS, PALETTE, reactCss, resolveTable, TABLE_STYLES, tone, type Fit, type Line, type LineStyle, type TableLike } from '../lib/tableModel';
import { registerElement, useElementChoice, type ElementProps } from './elementKinds';
import { PCheck, PSection, PSeg } from './ElementPanel';
import { addLines, canMerge, canSort, canSplitTable, cellValue, chosenCells, clearLook, CM, columnWidthNow, deleteLines, evenColumns, evenRows, headingOn, merge, partChosen, rowHeightNow, setBorders, setCells, setColumnWidth, setFit, setLook, setRowHeight, setTable, setTableWidth, choose, sortRows, splitInto, splitTable, tableHere, tableWidthNow, toCm, toggleHeading, type BorderPart, type Part } from './tableOps';

// A table's settings, in its tab beside the page (ElementTab.tsx), the same in lessons and in Collab.

/** A palette of round or square swatches with “No colour” and any other colour. */
export function PColour({ label, value, rows, set, custom, none = 'No colour' }: { label: string; value: string; rows: { key: string; label: string; css: string }[][]; set: (key: string) => void; custom?: string; none?: string | null }) {
  const own = /^#[0-9a-f]{6}$/i.test(value) && !rows.flat().some((c) => c.key === value);
  return (
    <div className="el-field">
      <span className="el-label">{label}</span>
      <div className="tp-colours" role="radiogroup" aria-label={label}>
        {rows.flat().map((c) => <button key={c.key} type="button" role="radio" aria-checked={value === c.key} aria-label={c.label} data-tip={c.label} className={value === c.key ? 'on' : ''} style={{ background: c.css }} onClick={() => set(c.key)} />)}
      </div>
      <span className="tp-colour-end">
        {none && <button type="button" className={'btn' + (value ? '' : ' on')} aria-pressed={!value} onClick={() => set('')}>{none}</button>}
        <label className="custom-colour">Another colour<input type="color" aria-label={`${label}: another colour`} className={own ? 'on' : ''} value={own ? value : custom ?? '#2f5fa8'} onChange={(e) => set(e.target.value)} /></label>
      </span>
    </div>
  );
}
const CELL_ROWS = PALETTE.map((row) => row.map((c) => ({ ...c, css: tone(c.key)! })));
const INK_ROWS = [TEXT_COLORS.filter((c) => !['navy', 'rose', 'orange', 'grey'].includes(c.key)).map((c) => ({ key: c.key, label: c.label, css: c.c }))];
const LINE_ROWS = [[['ink', 'Black'], ['grey-4', 'Grey'], ['line', 'Light grey'], ['white', 'White'], ['accent-4', 'Class colour'], ['accent-3', 'Class colour, medium'], ['sky-4', 'Blue'], ['rose-4', 'Red']].map(([key, label]) => ({ key, label, css: tone(key)! }))];

/** A length in centimetres. It is set when the teacher leaves the box or presses Enter. */
function Cm({ label, px, set, disabled, least = 0.2 }: { label: string; px: number | null; set: (px: number) => void; disabled?: boolean; least?: number }) {
  const shown = px === null ? '' : String(toCm(px));
  const [v, setV] = useState(shown), [typing, setTyping] = useState(false);
  useEffect(() => { if (!typing) setV(shown); }, [shown, typing]);
  const keep = () => { setTyping(false); const n = Number(v.replace(',', '.')); if (v !== shown && Number.isFinite(n) && n >= least) set(n * CM); else setV(shown); };
  return (
    <label className="el-field">
      <span className="el-label">{label}</span>
      <span className="tp-cm"><input inputMode="decimal" value={v} disabled={disabled} placeholder="Mixed" onFocus={(e) => { setTyping(true); e.target.select(); }} onChange={(e) => setV(e.target.value)} onBlur={keep} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); (e.target as HTMLInputElement).blur(); } }} /><i>cm</i></span>
    </label>
  );
}

// A small table in each style, drawn by the same code as the real ones.
function Mini({ look, attrs, heading }: { look: string; attrs: Record<string, unknown>; heading: boolean }) {
  const P = [{ type: 'paragraph' }];
  const t = resolveTable({ type: 'table', attrs: { ...attrs, look, lines: 'all', padY: 0, padX: 0 }, content: [0, 1, 2, 3].map((r) => ({ type: 'tableRow', content: [0, 1, 2].map(() => ({ type: r === 0 && heading ? 'tableHeader' : 'tableCell', content: P })) })) } as TableLike);
  return <table className="tp-mini" aria-hidden="true"><tbody>{t.rows.map((r, i) => <tr key={i}>{r.cells.map((c) => <td key={c.c} style={{ ...reactCss(cellCss(c)), padding: 0 }}><i style={c.bold ? { height: 3 } : undefined} /></td>)}</tr>)}</tbody></table>;
}

const BORDERS: [BorderPart, string, string][] = [
  ['all', 'All borders', 'M3 3h14v14H3zM10 3v14M3 10h14'], ['outside', 'Outside borders', 'M3 3h14v14H3z'], ['inside', 'Inside borders', 'M10 3v14M3 10h14'], ['insideH', 'Lines between rows', 'M3 10h14'], ['insideV', 'Lines between columns', 'M10 3v14'],
  ['top', 'Top border', 'M3 3h14'], ['bottom', 'Bottom border', 'M3 17h14'], ['left', 'Left border', 'M3 3v14'], ['right', 'Right border', 'M17 3v14'], ['none', 'No borders', ''],
];
// The line to draw with is the teacher's own tool: it stays as it was set for the next table.
let pen: Line = { w: 1, s: 'solid', c: 'ink' };

function TablePanel({ editor, node }: ElementProps) {
  const choice = useElementChoice();
  const [line, setLine0] = useState(pen);
  const setLine = (p: Partial<Line>) => { pen = { ...line, ...p }; setLine0(pen); };
  const [split, setSplit] = useState({ cols: 2, rows: 1 });
  const t = tableHere(editor.state);
  if (!t) return null;
  const a = node.attrs, fit = (a.fit as Fit | null) ?? 'content', part = partChosen(editor.state), heading = headingOn(node);
  const value = (name: string) => (cellValue(t, name) ?? '') as string, many = chosenCells(t).length;
  const B = (label: string, run: () => void, disabled = false): ReactNode => <button type="button" className="btn" disabled={disabled} onClick={run}>{label}</button>;
  const pad = (a.padY ?? null) === null && (a.padX ?? null) === null ? 'normal' : a.padY === 3 && a.padX === 6 ? 'tight' : a.padY === 14 && a.padX === 18 ? 'roomy' : 'own';
  const shown = [...(line.w && !LINE_WEIGHTS.includes(line.w) ? [line.w] : []), ...LINE_WEIGHTS];
  return (
    <div className="tp-panel">
      <PSection title="Rows and columns">
        <PSeg label="Select" value={(part ?? '') as Part} options={[['cell', 'Cell'], ['row', 'Row'], ['column', 'Column'], ['table', 'Table']]} set={(p) => choose(editor, p)} />
        <div className="tp-two">
          {choice('Add a row')}{choice('Add a column')}
          {B('Row above', () => addLines(editor, 'row', false))}{B('Column left', () => addLines(editor, 'column', false))}
          {B('Delete row', () => deleteLines(editor, 'row'))}{B('Delete column', () => deleteLines(editor, 'column'))}
          {B('Sort A to Z', () => sortRows(editor), !canSort(t))}{B('Sort Z to A', () => sortRows(editor, true), !canSort(t))}
          {B('Merge cells', () => merge(editor), !canMerge(editor))}{B('Split table', () => splitTable(editor), !canSplitTable(t))}
        </div>
        <div className="tp-split" role="group" aria-label="Split the cell">
          <label className="el-field"><span className="el-label">Columns</span><input type="number" min={1} max={10} value={split.cols} onChange={(e) => setSplit({ ...split, cols: Math.max(1, Math.min(10, Number(e.target.value) || 1)) })} onKeyDown={(e) => e.stopPropagation()} /></label>
          <label className="el-field"><span className="el-label">Rows</span><input type="number" min={1} max={10} value={split.rows} onChange={(e) => setSplit({ ...split, rows: Math.max(1, Math.min(10, Number(e.target.value) || 1)) })} onKeyDown={(e) => e.stopPropagation()} /></label>
          {B('Split cell', () => splitInto(editor, split.cols, split.rows), many !== 1 || split.cols * split.rows < 2)}
        </div>
      </PSection>
      <PSection title="Size">
        <PSeg label="Table width" value={fit} options={FITS} set={(f) => setFit(editor, f)} />
        <div className="tp-two">
          <Cm label="Column width" px={columnWidthNow(editor)} set={(px) => setColumnWidth(editor, px)} />
          <Cm label="Width of the table" px={tableWidthNow(editor)} set={(px) => setTableWidth(editor, px)} />
          <Cm label="Row height" px={rowHeightNow(editor)} set={(px) => setRowHeight(editor, px)} />
          <span className="el-field"><span className="el-label" aria-hidden="true">&nbsp;</span>{B('Fit the words', () => setRowHeight(editor, null))}</span>
          {B('Even out columns', () => evenColumns(editor))}{B('Even out rows', () => evenRows(editor))}
        </div>
        <PSeg label="Place on the page" value={((a.tableAlign as string) ?? 'left') as 'left' | 'center' | 'right'} options={[['left', 'Left'], ['center', 'Centre'], ['right', 'Right']]} set={(v) => setTable(editor, { tableAlign: v === 'left' ? null : v, ...(fit === 'page' && v !== 'left' ? { fit: 'content' } : {}) })} />
      </PSection>
      <PSection title="Table style">
        <div className="tp-styles" role="radiogroup" aria-label="Table style">
          {TABLE_STYLES.map((s) => { const on = ((a.look as string) ?? 'simple') === s.key; return <button key={s.key} type="button" role="radio" aria-checked={on} className={on ? 'on' : ''} onClick={() => setLook(editor, s.key)}><Mini look={s.key} attrs={a} heading={heading} /><span>{s.label}</span></button>; })}
        </div>
        <div className="tp-ticks">
          <PCheck on={heading} set={() => toggleHeading(editor)}>Heading row</PCheck>
          <PCheck on={!!a.striped} set={(v) => setTable(editor, { striped: v })}>Banded rows</PCheck>
          <PCheck on={!!a.firstCol} set={(v) => setTable(editor, { firstCol: v || null })}>First column</PCheck>
          <PCheck on={!!a.bandCols} set={(v) => setTable(editor, { bandCols: v || null })}>Banded columns</PCheck>
          <PCheck on={!!a.lastCol} set={(v) => setTable(editor, { lastCol: v || null })}>Last column</PCheck>
        </div>
      </PSection>
      <PSection title={part === 'table' ? 'All the cells' : many > 1 ? `The ${many} chosen cells` : 'This cell'}>
        <PColour label="Cell colour" value={value('bg')} rows={CELL_ROWS} set={(k) => setCells(editor, { bg: k })} custom="#e8f0e6" />
        <PColour label="Text colour" value={value('ink')} rows={INK_ROWS} set={(k) => setCells(editor, { ink: k || null })} none="Usual colour" />
        <PSeg label="Across the cell" value={(value('align') || 'left') as 'left'} options={[['left', 'Left'], ['center', 'Centre'], ['right', 'Right']] as never} set={(v) => setCells(editor, { align: v })} />
        <PSeg label="Up and down the cell" value={(value('valign') || 'top') as 'top'} options={[['top', 'Top'], ['middle', 'Middle'], ['bottom', 'Bottom']] as never} set={(v) => setCells(editor, { valign: v })} />
      </PSection>
      <PSection title="Borders">
        <div className="tp-two">
          <span className="el-field"><span className="el-label">Line</span><Select label="Line" value={line.s} options={[{ v: 'solid', label: 'Solid' }, { v: 'dashed', label: 'Dashed' }, { v: 'dotted', label: 'Dotted' }, { v: 'double', label: 'Double' }]} onChange={(v) => setLine({ s: v as LineStyle })} /></span>
          <span className="el-field"><span className="el-label">Weight</span><Select label="Weight" value={String(line.w)} search={false} options={shown.map((w) => ({ v: String(w), label: `${w} pt` }))} onChange={(v) => setLine({ w: Number(v) })} /></span>
        </div>
        <PColour label="Line colour" value={line.c} rows={LINE_ROWS} set={(k) => setLine({ c: k || 'ink' })} none={null} custom="#262420" />
        <div className="el-field">
          <span className="el-label">Put the line on</span>
          <div className="tp-borders" role="group" aria-label="Put the line on">
            {BORDERS.map(([k, label, d]) => <button key={k} type="button" aria-label={label} data-tip={label} onClick={() => setBorders(editor, k, line)}><svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" aria-hidden="true"><path d="M3 3h14v14H3zM10 3v14M3 10h14" strokeWidth="1" strokeDasharray="1 2" opacity=".55" /><path d={d} strokeWidth="2" strokeLinecap="square" /></svg></button>)}
          </div>
        </div>
      </PSection>
      <PSection title="Space in the cells">
        <PSeg label="Room around the words" value={pad as 'normal'} options={[['tight', 'Tight'], ['normal', 'Normal'], ['roomy', 'Roomy']] as never} set={(v) => setTable(editor, (v as string) === 'tight' ? { padY: 3, padX: 6 } : (v as string) === 'roomy' ? { padY: 14, padX: 18 } : { padY: null, padX: null })} />
        <div className="tp-two">
          <Cm label="Above and below" px={(a.padY as number | null) ?? 7} least={0} set={(px) => setTable(editor, { padY: Math.round(px), padX: a.padX ?? 10 })} />
          <Cm label="Left and right" px={(a.padX as number | null) ?? 10} least={0} set={(px) => setTable(editor, { padX: Math.round(px), padY: a.padY ?? 7 })} />
        </div>
        <button type="button" className="btn" onClick={() => clearLook(editor)}>Clear the colours and borders</button>
      </PSection>
      <PSection title="On paper">
        <PCheck on={heading && a.repeatHeader !== false} set={(v) => setTable(editor, { repeatHeader: v })} disabled={!heading}>Repeat the heading row on each page</PCheck>
      </PSection>
    </div>
  );
}

registerElement('table', {
  name: 'Table',
  within: true,
  placesChoices: true,
  choices: ({ editor }) => [
    { type: 'button', label: 'Add a row', tip: 'Add a row below this one', run: () => void addLines(editor, 'row', true) },
    { type: 'button', label: 'Add a column', tip: 'Add a column to the right', run: () => void addLines(editor, 'column', true) },
  ],
  Panel: TablePanel,
});
