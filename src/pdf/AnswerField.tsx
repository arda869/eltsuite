import { useLayoutEffect, useRef, type ReactNode } from 'react';

// The learner's own words in an answer box on a PDF's page. They are as large as the box allows; longer ones get
// a little smaller, and after that the box scrolls. Nothing is ever drawn outside it.

const SMALLEST = 0.72;
/** The largest size, no smaller than SMALLEST of `size`, at which everything in `el` is in view. */
function useFit(size: number, watch: unknown) {
  const ref = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fits = () => el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1;
    const fit = () => {
      let at = 1;
      el.style.fontSize = `${size}px`;
      while (!fits() && at > SMALLEST) { at = Math.max(SMALLEST, at - 0.04); el.style.fontSize = `${size * at}px`; }
    };
    fit();
    let on = true;
    if (document.fonts?.status === 'loading') void document.fonts.ready.then(() => on && fit());
    return () => { on = false; };
  }, [size, watch]);
  return ref;
}

export function AnswerField({ kind, value, onChange, disabled, label, size, right, fix, shown, foot, className = '', mark }: {
  kind: 'gap' | 'writing'; value: string; onChange?: (v: string) => void; disabled?: boolean; label: string;
  /** How large the words are, in the box's own pixels. */ size: number;
  /** Marked: right or not. */ right?: boolean | null;
  /** The right answer, for one that wasn't. */ fix?: ReactNode;
  /** The answer the teacher is showing. */ shown?: ReactNode;
  foot?: ReactNode; className?: string; mark?: ReactNode;
}) {
  const ref = useFit(size, `${value}|${right}|${!!fix}|${!!shown}|${disabled}`);
  const tall = kind === 'writing';
  if (right !== undefined || shown)
    return (
      <span ref={ref as React.RefObject<HTMLSpanElement>} className={'pdf-ans-said ' + (tall ? 'tall ' : '') + className} tabIndex={0} role="group" aria-label={label}>
        <span className={'ans' + (right === false ? ' wrong' : right ? ' right' : '')}>{value || (shown ? '' : '—')}</span>
        {mark}{fix && <span className="fix">{fix}</span>}{shown && <span className="reveal-ans">{shown}</span>}
      </span>
    );
  return (
    <>
      {tall
        ? <textarea ref={ref as unknown as React.RefObject<HTMLTextAreaElement>} className={'pdf-ans-in tall ' + className} aria-label={label} value={value} disabled={disabled} autoCapitalize="sentences" placeholder={disabled ? undefined : 'Write here'} onChange={(e) => onChange?.(e.target.value)} />
        : <input ref={ref as unknown as React.RefObject<HTMLInputElement>} className={'pdf-ans-in ' + className} aria-label={label} value={value} disabled={disabled} autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} onChange={(e) => onChange?.(e.target.value)} />}
      {foot}
    </>
  );
}
