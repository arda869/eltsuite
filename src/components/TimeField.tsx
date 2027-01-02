import { useState } from 'react';
import { byTouch } from '../lib/touch';

/** What was typed as “18:30”: 1830, 18.30, 6:30 pm and 18 are read too. Nothing when it isn't a time. */
export function readTime(words: string): string | null {
  const m = /^(\d{1,2})(?:[:. h]?(\d{2}))?\s*([ap])?\.?\s*(?:m\.?)?$/i.exec(words.trim());
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] ?? 0), half = m[3]?.toLowerCase();
  if (min > 59 || h > 23 || (half && (h < 1 || h > 12))) return null;
  if (half) h = (h % 12) + (half === 'p' ? 12 : 0);
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

// A time as every page says it, “23:59”, whatever the computer's own clock looks like. A phone keeps its own wheel.
export function TimeField({ label, value, onChange, step: every, required }: { label: string; value: string; onChange: (v: string) => void; /** What a phone's own wheel turns by, in seconds. */ step?: number; required?: boolean }) {
  const [typed, setTyped] = useState<string | null>(null);
  if (byTouch()) return <input type="time" className="time-field" step={every} required={required} aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} />;
  // A whole time counts at once, so Save never has an old one. Anything else waits until the field is left.
  const type = (words: string) => { setTyped(words); if (/^\d{2}:\d{2}$/.test(words) && readTime(words)) onChange(words); };
  const done = () => { if (typed === null) return; const t = readTime(typed); setTyped(null); if (t ?? !typed.trim()) onChange(t ?? ''); };
  const step = (by: number) => { const [h, m] = (readTime(typed ?? '') ?? value).split(':').map(Number), at = (h * 60 + m + by + 1440) % 1440; setTyped(null); onChange(`${String(Math.floor(at / 60)).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}`); };
  return <input type="text" className="time-field" placeholder="--:--" required={required} autoComplete="off" spellCheck={false} aria-label={label} value={typed ?? value} onChange={(e) => type(e.target.value)} onFocus={(e) => e.target.select()} onBlur={done}
    onKeyDown={(e) => { if (e.key === 'Enter') { if (typed !== null && typed !== value) { e.preventDefault(); done(); } /* read first: the next Enter is the window's */ } else if (value && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); step(e.key === 'ArrowUp' ? 15 : -15); } }} />;
}
