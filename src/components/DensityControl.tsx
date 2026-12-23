import type { Density } from '../lib/worksheet';

// A lesson's Density: Cozy (roomy) or Dense (closer together). One choice for screen and paper: on
// screen Dense keeps one column and sets lines and questions closer; on paper it is two columns.
// One control, in the Paper view's bar and on the Print screen, so what you see is what prints; the
// lesson's View menu has the same two, in the same words, for a lesson that is only taught on screen.
export const DENSITY: { v: Density; label: string; what: string }[] = [
  { v: 'cozy', label: 'Cozy', what: 'Room around everything, on screen and on paper' },
  { v: 'dense', label: 'Dense', what: 'Closer together on screen and on paper, in two columns on paper' },
];
export function DensityControl({ value, onChange, disabled }: { value: Density; onChange: (d: Density) => void; disabled?: boolean }) {
  return (
    <span className="density-ctl">
      <span className="density-k" aria-hidden="true">Density</span>
      <span className="sh-switch density-switch" role="radiogroup" aria-label="Density">
        {DENSITY.map(({ v, label, what }) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={value === v}
            className={value === v ? 'on' : ''}
            disabled={disabled}
            data-tip={what}
            onClick={() => value !== v && onChange(v)}
          >
            {label}
          </button>
        ))}
      </span>
    </span>
  );
}
