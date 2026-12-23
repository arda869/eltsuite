import { useState } from 'react';
import { NSelect } from '../components/Select';
import type { Mixed } from './textLook';

// The fields of a document's pane: a choice, and an amount in points or centimetres.
export const TEXT_ALIGN = [['left', 'Left', 'alignLeft', 'L'], ['center', 'Centre', 'alignCentre', 'E'], ['right', 'Right', 'alignRight', 'R'], ['justify', 'Justify', 'alignJustify', 'J']] as const;
export function Pick({ label, aria = label, value, options, set }: { label: string; aria?: string; value: Mixed<string>; options: readonly (readonly [string, string])[]; set: (v: string) => void }) {
  return (
    <span className="el-field"><span className="el-label">{label}</span>
      <NSelect aria-label={aria} value={value ?? 'mixed'} onChange={(e) => set(e.target.value)}>
        {value === undefined && <option value="mixed" disabled>Mixed</option>}
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </NSelect>
    </span>
  );
}
// A number the paragraph changes to as you type it. Empty: as the document has it, or, with a selection, several.
export function Amount({ label, aria = label, unit, value, min = 0, max, step, disabled, set }: { label: string; aria?: string; unit: 'pt' | 'cm'; value: Mixed<number | null>; min?: number; max: number; step: number; disabled?: boolean; set: (v: number | null) => void }) {
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <label className="el-field"><span className="el-label">{label}</span>
      <span className="tp-cm"><input type="number" min={min} max={max} step={step} disabled={disabled} value={typed ?? value ?? ''} placeholder={value === undefined ? 'Mixed' : 'Auto'} aria-label={`${aria}, in ${unit === 'pt' ? 'points' : 'centimetres'}`}
        onChange={(e) => { const t = e.target.value; setTyped(t); if (!t.trim()) { if (unit === 'pt' && !e.target.validity.badInput) set(null); return; } const n = Number(t); if (Number.isFinite(n) && n >= min && n <= max) set(n); }} onBlur={() => setTyped(null)} /><i aria-hidden="true">{unit}</i></span>
    </label>
  );
}
