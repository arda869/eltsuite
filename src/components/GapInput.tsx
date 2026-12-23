import { useLayoutEffect, useRef, type InputHTMLAttributes } from 'react';

/** The line a learner types an answer on. It is as long as what they wrote, measured in the letters as they
 *  are drawn, and never shorter than an empty one (`min` letters). Empty ones are all alike, so their length
 *  gives nothing away. */
export function GapInput({ min = 6, value, className = '', ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, 'size' | 'value'> & { min?: number; value: string }) {
  const ref = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      el.style.width = '';
      if (!value) return;
      const empty = el.offsetWidth, edges = el.offsetWidth - el.clientWidth, font = parseFloat(getComputedStyle(el).fontSize) || 16;
      el.style.minWidth = '0'; el.style.width = '0';
      const text = el.scrollWidth + edges + font / 4; // room for the cursor
      el.style.minWidth = '';
      if (empty) el.style.width = `${Math.max(empty, text) / font}em`; // em: it grows with larger text
    };
    fit();
    let on = true;
    if (document.fonts?.status === 'loading') void document.fonts.ready.then(() => on && fit());
    return () => { on = false; };
  }, [value, className, min]);
  return <input {...rest} ref={ref} className={('gap-input ' + className).trim()} value={value} size={min} placeholder=" " autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} style={{ maxWidth: '100%' }} />;
}
