import { useEffect, useId, useState, type ButtonHTMLAttributes } from 'react';

// One suite-owned mark: a rounded spark with a quiet orbit while work is running.
export function AiMark({ active = false, size = 20 }: { active?: boolean; size?: number }) {
  return <svg className={'ai-mark'+(active?' is-working':'')} width={size} height={size} viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path className="ai-mark-spark" d="M16 7.5c1.5 5.2 3.3 7 8.5 8.5-5.2 1.5-7 3.3-8.5 8.5-1.5-5.2-3.3-7-8.5-8.5 5.2-1.5 7-3.3 8.5-8.5Z" />
    <g className="ai-mark-orbit"><path d="M5 11a12 12 0 0 1 15-6M27 21a12 12 0 0 1-15 6"/><circle cx="25.2" cy="7.5" r="1.4" fill="currentColor" stroke="none"/><circle cx="6.8" cy="24.5" r="1.4" fill="currentColor" stroke="none"/></g>
  </svg>;
}

// What an AI action costs, shown on the button that spends it: one credit icon everywhere. Each action
// that makes something with AI is one credit; transcription and word definitions are free.
export function CreditIcon({ size = 14 }: { size?: number }) {
  return <svg className="ai-credit-icon" width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" focusable="false"><circle cx="8" cy="8" r="7" fill="currentColor" opacity=".16"/><circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" strokeWidth="1.3"/><path d="M8 4.2c.5 1.9 1.3 2.7 3.2 3.2-1.9.5-2.7 1.3-3.2 3.2-.5-1.9-1.3-2.7-3.2-3.2 1.9-.5 2.7-1.3 3.2-3.2Z" fill="currentColor"/></svg>;
}
// The badge is for the eye; the button carries the words as its description, so its name stays the action.
export function CreditCost({ credits = 1, id }: { credits?: number; id?: string }) {
  const words = `Uses ${credits} AI credit${credits === 1 ? '' : 's'}`;
  return <span className="ai-credit" title={words}><span aria-hidden="true" className="ai-credit-face"><CreditIcon />{credits}</span>{id && <span id={id} hidden>{words}</span>}</span>;
}

export function AiButton({ children, working = false, credits, className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { working?: boolean; credits?: number }) {
  const id = useId();
  const described = credits ? [props['aria-describedby'], id].filter(Boolean).join(' ') : props['aria-describedby'];
  return <button {...props} aria-describedby={described} className={'ai-button '+className}><AiMark active={working}/>{children}{credits ? <CreditCost credits={credits} id={id} /> : null}</button>;
}

// Inline working state with the time so far, so a long wait never looks stuck.
export function AiProgress({ label, detail }: { label: string; detail?: string }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => { const t = window.setInterval(() => setSeconds(s => s + 1), 1000); return () => window.clearInterval(t); }, []);
  return <div className="ai-inline-progress" role="status"><AiMark active size={26}/><div><strong>{label}</strong>{detail&&<p>{detail}</p>}</div><span className="ai-inline-elapsed" aria-hidden="true">{Math.floor(seconds/60)}:{String(seconds%60).padStart(2,'0')}</span></div>;
}
