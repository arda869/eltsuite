import type { Density } from '../lib/worksheet';

// Density for printing a lesson: Cozy (one column, roomy) or Dense (two columns, closer together).
// One control, in the Paper view's bar and on the Print screen, so what you see is what prints.
export function DensityControl({ value, onChange, disabled }: { value: Density; onChange: (d: Density) => void; disabled?: boolean }) {
  return (
    <span className="density-ctl">
      <span className="density-k" aria-hidden="true">Density</span>
      <span className="sh-switch density-switch" role="radiogroup" aria-label="Density">
        {(['cozy', 'dense'] as const).map((v) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={value === v}
            className={value === v ? 'on' : ''}
            disabled={disabled}
            data-tip={v === 'cozy' ? 'One column, with room around everything' : 'Two columns, placed closer together'}
            onClick={() => value !== v && onChange(v)}
          >
            {v === 'cozy' ? 'Cozy' : 'Dense'}
          </button>
        ))}
      </span>
    </span>
  );
}
