import { POPOUT_SIZES, type PopoutSize } from './LivePopout';
import './popout-size.css';

const LABEL: Record<PopoutSize, string> = { compact: 'Compact', standard: 'Standard', wide: 'Wide' };
const SHAPE: Record<PopoutSize, string> = { compact: 'M3 10h18v5H3z', standard: 'M7 3h10v18H7z', wide: 'M2 5h20v14H2zM12 5v14' };
export const SUITE_POPOUT_SIZES = { compact: { width: 400, height: 112 }, standard: { width: 640, height: 720 }, wide: { width: 1040, height: 760 } };
export const LIVE_POPOUT_SIZES = { compact: { width: 380, height: 150 }, standard: { width: 480, height: 720 }, wide: { width: 980, height: 680 } };

/** Compact, standard or wide: one switch for every window that pops out. */
export function PopoutSizeSwitch({ value, onChange }: { value: PopoutSize; onChange: (size: PopoutSize) => void }) {
  return <span className="popout-size" role="radiogroup" aria-label="Window size">
    {POPOUT_SIZES.map(size => <button key={size} type="button" role="radio" aria-checked={value === size} aria-label={LABEL[size]} data-tip={LABEL[size]} onClick={() => onChange(size)}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true"><path d={SHAPE[size]} /></svg>
    </button>)}
  </span>;
}
