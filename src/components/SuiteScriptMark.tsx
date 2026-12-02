import { useId } from 'react';

// The SuiteScript mark: a glowing S between code brackets, on a deep ink tile. One drawing, used
// wherever SuiteScript appears (the code editor, the whole-task editor, menus and the guide), so it
// always looks the same.
export function SuiteScriptMark({ size = 28, name = false, label }: { size?: number; name?: boolean; label?: string }) {
  const id = useId().replace(/:/g, '');
  return (
    <span className="ss-mark" aria-hidden={label ? undefined : true} aria-label={label} role={label ? 'img' : undefined}>
      <svg width={size} height={size} viewBox="0 0 32 32">
        <defs>
          <linearGradient id={`${id}t`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#2b3550" /><stop offset="1" stopColor="#151b2b" /></linearGradient>
          <linearGradient id={`${id}s`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffd27a" /><stop offset=".55" stopColor="#ff8f6b" /><stop offset="1" stopColor="#e0559a" /></linearGradient>
        </defs>
        <rect width="32" height="32" rx="9" fill={`url(#${id}t)`} />
        <rect x=".5" y=".5" width="31" height="31" rx="8.5" fill="none" stroke="#fff" strokeOpacity=".12" />
        <path d="M21 10.2c-1-1.6-2.9-2.6-5.1-2.6-3 0-5.2 1.7-5.2 4 0 5.3 10.9 3.1 10.9 8.5 0 2.4-2.3 4.1-5.4 4.1-2.5 0-4.6-1.1-5.5-2.9" fill="none" stroke={`url(#${id}s)`} strokeWidth="2.9" strokeLinecap="round" />
        {size >= 20 && <path d="M6.2 13.2 3.8 16l2.4 2.8M25.8 13.2l2.4 2.8-2.4 2.8" fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />}
      </svg>
      {name && <span className="ss-mark-name">SuiteScript</span>}
    </span>
  );
}
