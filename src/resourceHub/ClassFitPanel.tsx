import type { FitLine } from './classFit';

/** The fit line's mark: a drawn tick when it fits, an “i” when it doesn't quite. */
export function FitMark({ tone }: { tone: FitLine['tone'] }) {
  return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{tone === 'fits' ? <path d="m5 12.5 4.5 4.5L19 7.5" /> : <><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.5v.5" /></>}</svg>;
}
