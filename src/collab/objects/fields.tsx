import { useState } from 'react';
import { PX_PER_CM } from '../documentLayout';

const cm = (px: number) => Math.round((px / PX_PER_CM) * 100) / 100;
/** A length in centimetres, kept in the document's px. It changes as it is typed. */
export function CmField({ label, value, min = 0, max, set, step = 0.25 }: { label: string; value: number; min?: number; max: number; step?: number; set: (px: number) => void }) {
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <label className="el-field"><span className="el-label">{label}</span>
      <span className="tp-cm"><input type="number" step={step} min={cm(min)} max={cm(max)} value={typed ?? cm(value)} aria-label={`${label}, in centimetres`} onKeyDown={(e) => { if (e.key !== 'Escape') e.stopPropagation(); }}
        onChange={(e) => { const t = e.target.value; setTyped(t); const px = Number(t) * PX_PER_CM; if (t.trim() && Number.isFinite(px) && px >= min - 1 && px <= max + 1) set(Math.round(px * 10) / 10); }} onBlur={() => setTyped(null)} /><i aria-hidden="true">cm</i></span>
    </label>
  );
}
export function NumField({ label, value, unit, min, max, step = 1, set }: { label: string; value: number; unit: string; min: number; max: number; step?: number; set: (n: number) => void }) {
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <label className="el-field"><span className="el-label">{label}</span>
      <span className="tp-cm"><input type="number" step={step} min={min} max={max} value={typed ?? value} aria-label={`${label}, in ${unit === '°' ? 'degrees' : unit}`} onKeyDown={(e) => { if (e.key !== 'Escape') e.stopPropagation(); }}
        onChange={(e) => { const t = e.target.value; setTyped(t); const n = Number(t); if (t.trim() && Number.isFinite(n) && n >= min && n <= max) set(n); }} onBlur={() => setTyped(null)} /><i aria-hidden="true">{unit}</i></span>
    </label>
  );
}
