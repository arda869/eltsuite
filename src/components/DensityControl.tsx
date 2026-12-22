import type { Density } from '../lib/worksheet';

// A lesson's Density: Cozy (roomy) or Dense (closer together). One choice for screen and paper: on
// screen Dense keeps one column and sets lines and questions closer; on paper it is two columns.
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
            data-tip={v === 'cozy' ? 'Room around everything, on screen and on paper' : 'Closer together on screen and on paper, in two columns on paper'}
            onClick={() => value !== v && onChange(v)}
          >
            {v === 'cozy' ? 'Cozy' : 'Dense'}
          </button>
        ))}
      </span>
    </span>
  );
}
