import { useLayoutEffect, useRef, type CSSProperties, type TextareaHTMLAttributes } from 'react';

// Where the browser can do it, the box follows its words by itself: also when a look arrives and its letters are larger.
const ITSELF = typeof CSS !== 'undefined' && CSS.supports('field-sizing', 'content');

/** A box for text that is always as high as its words, so writing on a page looks like the page. */
export function Grow({ onText, oneLine = false, onKeyDown, rows = 1, style, ...rest }: { onText: (t: string) => void; /** Enter doesn't start a new line. */ oneLine?: boolean } & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'onChange'>) {
  const box = useRef<HTMLTextAreaElement>(null);
  const fit = () => { const el = box.current; if (!el || ITSELF) return; el.style.height = 'auto'; el.style.height = el.scrollHeight + el.offsetHeight - el.clientHeight + 'px'; };
  useLayoutEffect(fit, [rest.value]);
  useLayoutEffect(() => { const el = box.current; if (!el || ITSELF) return; let wide = el.clientWidth; const ro = new ResizeObserver(() => { if (el.clientWidth !== wide) { wide = el.clientWidth; fit(); } }); ro.observe(el); void document.fonts?.ready.then(fit); return () => ro.disconnect(); }, []);
  // Its height is this one's alone: the suite's own (lib/autogrow.ts) would set it again a moment later, and the page would move.
  return <textarea ref={box} rows={rows} data-autogrow="off" style={{ minHeight: 0, ...(ITSELF && { fieldSizing: 'content' }), ...style } as CSSProperties} {...rest} onKeyDown={(e) => { if (oneLine && e.key === 'Enter') e.preventDefault(); onKeyDown?.(e); }} onChange={(e) => onText(oneLine ? e.target.value.replace(/\s*\n\s*/g, ' ') : e.target.value)} />;
}
