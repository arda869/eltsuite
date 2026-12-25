import { useEffect, useRef, useState } from 'react';

/** A few words in one box, separated by commas. It keeps what was typed until the box is left. */
export function Several({ label, value, set, placeholder, split = /[|,]/, ...rest }: { label: string; value: string[]; set: (v: string[]) => void; placeholder: string; split?: RegExp } & Pick<React.InputHTMLAttributes<HTMLInputElement>, 'autoFocus' | 'onKeyDown'>) {
  const [t, setT] = useState(value.join(', '));
  const typing = useRef(false);
  useEffect(() => { if (!typing.current) setT(value.join(', ')); }, [value]);
  return <input {...rest} aria-label={label} value={t} placeholder={placeholder} onFocus={() => { typing.current = true; }} onChange={(e) => { setT(e.target.value); set(e.target.value.split(split).map((x) => x.trim()).filter(Boolean)); }} onBlur={() => { typing.current = false; setT(value.join(', ')); }} />;
}
