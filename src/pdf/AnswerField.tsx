import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { fitWords } from './fitWords';

// The learner's own words in an answer box on a PDF's page. They are as large as the box allows; longer ones get
// a little smaller. For an answer too long even for that the box grows over the page: a gap to the side, and a tall
// box or a marked answer down. Nothing anybody wrote is ever cut off.

/** The largest size, no smaller than SMALLEST of `size`, at which everything in `el` is in view. */
function useFit(size: number, watch: unknown) {
  const ref = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => fitWords(el, size);
    fit();
    let on = true;
    if (document.fonts?.status === 'loading') void document.fonts.ready.then(() => on && fit());
    return () => { on = false; };
  }, [size, watch]);
  return ref;
}

export function AnswerField({ kind, value, onChange, disabled, label, size, spell = false, right, fix, shown, foot, className = '', mark }: {
  kind: 'gap' | 'writing'; value: string; onChange?: (v: string) => void; disabled?: boolean; label: string;
  /** The teacher lets learners have their spelling checked; without it nothing helps and nothing is changed. */ spell?: boolean;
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
        ? <textarea ref={ref as unknown as React.RefObject<HTMLTextAreaElement>} className={'pdf-ans-in tall ' + className} aria-label={label} value={value} disabled={disabled} spellCheck={spell} autoComplete="off" autoCorrect="off" autoCapitalize={spell ? 'sentences' : 'none'} placeholder={disabled ? undefined : 'Write here'} onChange={(e) => onChange?.(e.target.value)} />
        : <input ref={ref as unknown as React.RefObject<HTMLInputElement>} className={'pdf-ans-in ' + className} aria-label={label} value={value} disabled={disabled} autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} onChange={(e) => onChange?.(e.target.value)} />}
      {foot}
    </>
  );
}
