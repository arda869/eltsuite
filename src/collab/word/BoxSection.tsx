import { useState } from 'react';
import type { Editor } from '@tiptap/react';
import { PSection, PSeg } from '../../editor/ElementPanel';
import { LINES, PAD, WIDTHS, type Line } from '../box';
import { Amount, Pick } from '../paneFields';
import { boxNow, clearBox, setBox, type SideChoice } from './paragraphBox';

// Borders and shading in a document's pane: which side, its line, and the colour behind the words.
const SIDE = [['all', 'All'], ['t', 'Top'], ['r', 'Right'], ['b', 'Bottom'], ['l', 'Left']] as const;
export const LINE_COLOURS = [['#262420', 'Ink'], ['#8a857c', 'Grey'], ['#a4473b', 'Red'], ['#b26a1f', 'Orange'], ['#3f7d54', 'Green'], ['#2f5fa8', 'Blue'], ['#7a4b94', 'Purple']] as const;
export const FILLS = [['#f1efea', 'Light grey'], ['#fbf1c9', 'Yellow'], ['#fae3d4', 'Orange'], ['#f8dfe0', 'Pink'], ['#dfeee0', 'Green'], ['#dfe8f5', 'Blue'], ['#ebe2f2', 'Purple']] as const;
export function BoxSection({ editor }: { editor: Editor }) {
  const [side, setSide] = useState<SideChoice>('all'), now = boxNow(editor, side), edge = now.edge;
  const mixed = edge === undefined, widths = edge && !WIDTHS.includes(edge.w) ? [...WIDTHS, edge.w].sort((a, b) => a - b) : WIDTHS;
  return (
    <PSection title="Borders and shading">
      <PSeg label="Side" value={side} options={SIDE} said={(l) => (l === 'All' ? 'All sides' : l + ' side')} set={setSide} />
      <div className="tp-two">
        <Pick label="Line" value={mixed ? undefined : edge?.s ?? 'none'} options={[['none', 'None'], ...LINES.map((l) => [l.k, l.label] as [string, string])]} set={(v) => setBox(editor, side, { edge: v === 'none' ? null : { s: v as Line } })} />
        <Pick label="Thickness" value={mixed ? undefined : String(edge?.w ?? 1)} options={widths.map((w) => [String(w), `${w} pt`])} set={(v) => setBox(editor, side, { edge: { w: Number(v) } })} />
      </div>
      <ColourRow label="Border colour" list={LINE_COLOURS} value={edge?.c ?? ''} set={(c) => setBox(editor, side, { edge: { c } })} />
      <ColourRow label="Shading" list={FILLS} value={now.fill ?? ''} none="No shading" set={(fill) => setBox(editor, 'all', { fill })} />
      {now.any && <>
        <Amount label="Space inside" unit="pt" value={now.pad === null ? PAD : now.pad} max={48} step={1} set={(pad) => setBox(editor, 'all', { pad })} />
        <button type="button" className="btn small-btn ghost tp-clear" onClick={() => clearBox(editor)}>Remove borders and shading</button>
      </>}
    </PSection>
  );
}
/** A row of colours, any other colour, and none where that is a choice. */
export function ColourRow({ label, list, value, set, none }: { label: string; list: readonly (readonly [string, string])[]; value: string } & ({ none: string; set: (c: string | null) => void } | { none?: undefined; set: (c: string) => void })) {
  return (
    <div className="el-field"><span className="el-label">{label}</span>
      <span className="el-swatches"><span className="hl-swatches" role="radiogroup" aria-label={label}>
        {list.map(([c, name]) => <button key={c} type="button" role="radio" aria-checked={value === c} aria-label={name} title={name} className={'hl-sw' + (value === c ? ' on' : '')} style={{ background: c }} onClick={() => set(c)} />)}
        <label className="custom-colour" title="Custom colour">Custom<input type="color" aria-label={`Custom ${label.toLowerCase()}`} value={value || '#2f5fa8'} onChange={(e) => set(e.target.value)} /></label>
        {none && <button type="button" className="hl-none" title={none} aria-label={none} onClick={() => (set as (c: null) => void)(null)}>×</button>}
      </span></span>
    </div>
  );
}
