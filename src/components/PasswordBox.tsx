import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type InputHTMLAttributes } from 'react';
import './password-box.css';

/** The one box a password is typed in, everywhere. Show is in the box, off at first. `wrong`: what was typed wasn't right,
 *  so it is selected the next time they come to the box, and typing replaces it. `take`: they come to it at once. */
export const PasswordBox = forwardRef<HTMLInputElement, { label: string; wrong?: unknown; take?: boolean } & Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'aria-label'>>(function PasswordBox({ label, wrong, take = false, onFocus, onMouseUp, ...rest }, out) {
  const [seen, setSeen] = useState(false), box = useRef<HTMLInputElement>(null), again = useRef(''), pressed = useRef(false);
  useImperativeHandle(out, () => box.current!);
  useEffect(() => {
    const el = box.current; if (!wrong || !el?.value) return;
    again.current = el.value;
    if (take) { el.focus(); el.select(); }
  }, [wrong]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <span className="pass-in">
      <input {...rest} ref={box} type={seen ? 'text' : 'password'} aria-label={label} spellCheck={false} autoCapitalize="none" autoCorrect="off"
        onFocus={(e) => { if (again.current && e.target.value === again.current) { e.target.select(); pressed.current = true; } again.current = ''; onFocus?.(e); }}
        onKeyDown={(e) => { pressed.current = false; rest.onKeyDown?.(e); }}
        // The press that brought them here would put the cursor among the letters again.
        onMouseUp={(e) => { if (pressed.current) e.preventDefault(); pressed.current = false; onMouseUp?.(e); }} />
      <button type="button" aria-label={seen ? 'Hide the password' : 'Show the password'} disabled={rest.disabled} onClick={() => setSeen(!seen)}>{seen ? 'Hide' : 'Show'}</button>
    </span>
  );
});
