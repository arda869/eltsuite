import { useEffect, useState, type RefObject } from 'react';
import type { QRef } from '../lib/questions';
import { fmt } from '../lib/exam';

// Exam Prep on screen: the pieces that dress a task like an exam paper and, in exam mode, like a test
// on a computer. Presentation only: exam mode itself (start, timer, flags, hand-in) is src/lib/exam.ts.

/** “Part 2  Questions 1–4”, over the task, as on the printed paper. */
export function ExamPartLine({ n, count }: { n: number; count: number }) {
  if (!n) return null;
  return (
    <div className="x-part">
      <b className="x-part-n">Part {n}</b>
      {count > 0 && <i className="x-part-qs">{count === 1 ? 'Question 1' : `Questions 1–${count}`}</i>}
    </div>
  );
}

/** The time left, top right, with a clock. */
export function ExamClock({ left }: { left: number | null }) {
  return (
    <span className={'x-clock' + (left !== null && left < 60000 ? ' soon' : '')} role="timer">
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 21a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15zM12 9.5v4l2.5 1.5M9.5 2.5h5" />
      </svg>
      {left !== null ? `${fmt(left)} left` : 'No time limit'}
    </span>
  );
}

/**
 * The task's questions along the foot: answered, the one you're on and flagged. Tap a number to go to
 * its question. The flags are the ones learners set on the question numbers.
 */
export function ExamQuestionList({ qs, answered, flags, body }: { qs: QRef[]; answered: (id: string) => boolean; flags: string[]; body: RefObject<HTMLElement> }) {
  const [current, setCurrent] = useState<string | null>(null);
  useEffect(() => {
    const el = body.current;
    if (!el) return;
    const on = (e: FocusEvent) => {
      const q = (e.target as Element | null)?.closest?.('[data-qid]')?.getAttribute('data-qid');
      if (q) setCurrent(q);
    };
    el.addEventListener('focusin', on);
    return () => el.removeEventListener('focusin', on);
  }, [body]);
  if (!qs.length) return null;
  let at = 1;
  const go = (id: string) => {
    const q = body.current?.querySelector(`[data-qid="${CSS.escape(id)}"]`);
    if (!q) return;
    q.scrollIntoView({ block: 'center', behavior: 'smooth' });
    const field = (q.matches('input, textarea, button, select') ? q : q.querySelector('input:not([type=hidden]), textarea, button, select, [tabindex]')) as HTMLElement | null;
    field?.focus({ preventScroll: true });
    setCurrent(id);
  };
  return (
    <nav className="x-qlist" aria-label="Questions">
      {qs.map((q) => {
        const from = at;
        at += Math.max(1, q.rows);
        const label = q.rows > 1 ? `${from}–${from + q.rows - 1}` : String(from);
        const done = answered(q.id);
        const flagged = flags.includes(q.id);
        const here = current === q.id;
        return (
          <button key={q.id} type="button" className={'x-q' + (done ? ' done' : '') + (here ? ' here' : '') + (flagged ? ' flagged' : '')} aria-current={here ? 'step' : undefined}
            aria-label={`Question ${label}${done ? ', answered' : ', not answered'}${flagged ? ', flagged' : ''}. Go to it`} onClick={() => go(q.id)}>
            {label}
          </button>
        );
      })}
    </nav>
  );
}
