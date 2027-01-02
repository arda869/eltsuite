import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { BOX_W } from './PdfStack';

// The learner's own words in an answer box on a PDF's page. They are as large as the box allows; longer ones get
// a little smaller. For an answer too long even for that the box grows over the page: a gap to the side, and a tall
// box or a marked answer down. Nothing anybody wrote is ever cut off.

const SMALLEST = 0.72;
/** The largest size, no smaller than SMALLEST of `size`, at which everything in `el` is in view. */
function useFit(size: number, watch: unknown) {
  const ref = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    // A wrong answer gives way to the right one beside it, so its own words are looked at too.
    const whole = (e: Element) => e.scrollWidth <= e.clientWidth + 1, fits = () => whole(el) && el.scrollHeight <= el.clientHeight + 1 && [...el.querySelectorAll('.ans')].every(whole);
    const fit = () => {
      const box = el.closest<HTMLElement>('.pdf-box'), page = el.closest<HTMLElement>('.pdf-stack');
      let at = 1;
      el.style.fontSize = `${size}px`;
      el.classList.remove('long');
      for (const k of ['--ans-w', '--ans-h', '--ans-x']) box?.style.removeProperty(k);
      while (!fits() && at > SMALLEST) { at = Math.max(SMALLEST, at - 0.04); el.style.fontSize = `${size * at}px`; }
      if (fits() || !box || !page || !box.offsetWidth) return;
      // In the box's own pixels: how much of the page there is on each side of it.
      const b = box.getBoundingClientRect(), p = page.getBoundingClientRect(), k = b.width / box.offsetWidth, right = (p.right - b.left) / k - 12, left = (b.left - p.left) / k - 12;
      const wide = box.offsetWidth, high = box.offsetHeight, grow = (w: number, h: number) => { box.style.setProperty('--ans-w', `${w}px`); box.style.setProperty('--ans-h', `${h}px`); };
      let w = wide;
      if (!el.classList.contains('tall')) {
        const need = Math.ceil([...el.children].reduce((n, c) => n + c.scrollWidth + size, 0) || el.scrollWidth) + size;
        w = Math.max(wide, Math.min(need, right + Math.max(0, left), BOX_W * 0.7));
        if (w > right) box.style.setProperty('--ans-x', `${right - w}px`);
      }
      grow(w, high);
      el.classList.add('long');
      if (el instanceof HTMLInputElement) return;
      grow(w, Math.max(high, Math.min(el.scrollHeight + 4, (p.bottom - b.top) / k - 12)));
    };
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
