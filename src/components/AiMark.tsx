import { useEffect, useId, useRef, type ButtonHTMLAttributes } from 'react';
import { aiWeekMoved, pct, useAiUses, usesWords, type AiUse } from '../ai/week';

// One suite-owned mark: a rounded spark with a quiet orbit while work is running.
export function AiMark({ active = false, size = 20 }: { active?: boolean; size?: number }) {
  return <svg className={'ai-mark'+(active?' is-working':'')} width={size} height={size} viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path className="ai-mark-spark" d="M16 7.5c1.5 5.2 3.3 7 8.5 8.5-5.2 1.5-7 3.3-8.5 8.5-1.5-5.2-3.3-7-8.5-8.5 5.2-1.5 7-3.3 8.5-8.5Z" />
    <g className="ai-mark-orbit"><path d="M5 11a12 12 0 0 1 15-6M27 21a12 12 0 0 1-15 6"/><circle cx="25.2" cy="7.5" r="1.4" fill="currentColor" stroke="none"/><circle cx="6.8" cy="24.5" r="1.4" fill="currentColor" stroke="none"/></g>
  </svg>;
}

// What an AI action costs, shown on the button that spends it: one credit icon everywhere. Each action
// that makes something with AI is one credit; transcription and word definitions are free.
// A dark disc with the suite's spark in gold. It has its own colours, so it looks the same on a white, a
// coloured and a dark button.
export function CreditIcon({ size = 16 }: { size?: number }) {
  return <svg className="ai-credit-icon" width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" focusable="false"><circle cx="8" cy="8" r="8" fill="#262420"/><path d="M8 3c.75 2.95 2.05 4.25 5 5-2.95.75-4.25 2.05-5 5-.75-2.95-2.05-4.25-5-5 2.95-.75 4.25-2.05 5-5Z" fill="#ffd25e"/></svg>;
}
// The badge is for the eye; the button carries the words as its description, so its name stays the action.
const creditWords = (credits = 1) => `Uses ${credits} AI credit${credits === 1 ? '' : 's'}`;
export function CreditCost({ credits = 1, id }: { credits?: number; id?: string }) {
  const words = creditWords(credits);
  return <span className="ai-credit" title={words}><span aria-hidden="true" className="ai-credit-face"><CreditIcon />{credits}</span>{id && <span id={id} hidden>{words}</span>}</span>;
}

/** `uses`: the jobs the button starts (functions/ai/weekly-estimates.js). With the weekly allowance on it shows about
 * how much of the week they take, and can't be pressed when they don't fit; until then it shows `credits`. */
export function AiButton({ children, working = false, credits, uses, className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { working?: boolean; credits?: number; uses?: AiUse | AiUse[] }) {
  const id = useId(), week = useAiUses(listOf(uses)), was = useRef(working);
  useEffect(() => { if (was.current && !working) aiWeekMoved(); was.current = working; }, [working]);
  const old = !week.on && !!credits, stopped = !!week.stop && !working;
  const described = [props['aria-describedby'], old || stopped || week.percent !== null ? id : ''].filter(Boolean).join(' ') || undefined;
  return <>
    <button data-tip={old ? creditWords(credits) : undefined} {...props} disabled={props.disabled || stopped} aria-describedby={described} className={'ai-button '+className}><AiMark active={working}/>{children}
      {old ? <CreditCost credits={credits} id={id} />
        : week.percent !== null && week.said ? <span id={id} hidden>{stopped ? week.words : usesWords(week.percent)}</span>
        : week.percent !== null ? <span className="ai-credit is-week" title={stopped ? week.words : usesWords(week.percent)}><span aria-hidden="true">{week.percent > 100 ? 'Over a week' : week.percent < 1 ? '<1%' : pct(week.percent)}</span><span id={id} hidden>{stopped ? week.words : usesWords(week.percent)}</span></span>
        : stopped ? <span id={id} hidden>{week.words}</span> : null}
    </button>
    {stopped && !week.inFoot && <span className="aw-why">{week.words}</span>}
  </>;
}
const listOf = (uses?: AiUse | AiUse[]): AiUse[] => (uses === undefined ? [] : typeof uses === 'string' ? [uses] : typeof uses[1] === 'number' ? [uses as AiUse] : uses as AiUse[]);
