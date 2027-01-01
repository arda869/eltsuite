import type { ReactNode } from 'react';
import './the-answer.css';

// After Check, one rule for every kind of question: green and a tick are only for what the learner got right themselves.
// An answer they didn't give is in ink, with these words beside it.
export const TheAnswer = ({ children, inLine = false }: { children?: ReactNode; /** A choice inside a sentence: the words would read as part of it, so only a screen reader says them. */ inLine?: boolean }) => inLine ? <span className="sr-only">, <span>The answer</span></span> : <span className="the-answer"><span>The answer</span>{children && <> <b>{children}</b></>}</span>;

/** Words or lines in a text that the learner didn't find have a broken line: this says what it means. */
export const BrokenLine = ({ children = 'The answer' }: { children?: ReactNode }) => <span className="the-answer is-note"><i aria-hidden="true" />{children}</span>;

export const TICK = (
  <svg className="tick" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-label="right">
    <path d="M5 12l5 5 9-10" />
  </svg>
);

/** One marked answer in a line. `right`: null when a teacher marks it. `fix`: the right answer, when it may be shown. */
export function Marked({ given, right, fix, says = false }: { given: ReactNode; right: boolean | null; fix?: ReactNode; /** The answer has a line of its own, so the words are always there. */ says?: boolean }) {
  if (right === false && fix && !given) return <><span className="sr-only">No answer. </span><span className="ans none"><TheAnswer /></span><span className="fix">{fix}</span></>;
  return (
    <>
      <span className={right === null ? 'ans' : right ? 'ans right' : 'ans wrong'}>{given || '—'}</span>
      <span className="sr-only">{right === null ? (given ? 'Your teacher will check this one.' : 'No answer.') : right ? 'Right.' : 'Not right.'}{right === false && fix && !says ? ' The answer is' : ''}</span>
      {right === true ? TICK : right === false && fix && (says ? <span className="fix-line"><TheAnswer /><span className="fix">{fix}</span></span> : <span className="fix">{fix}</span>)}
    </>
  );
}
