import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { rightSay } from '../../lib/rightSay';
import './question.css';

/** Under the questions in a message: one button, then the result in its place. The same in “As a learner”. */
export function QuestionFoot({ score, ready, busy = false, handIn = false, sentTo, onCheck, onAgain, children }: {
  /** The result, once the answers are checked. */
  score: { score: number; total: number } | null;
  ready: boolean; busy?: boolean;
  /** The answers go to be read, not marked: the button says so, as in a lesson. */
  handIn?: boolean;
  sentTo: string;
  onCheck: () => void; /** Left out where the answers can only be read. */ onAgain?: () => void; children?: ReactNode;
}) {
  const all = !!score?.total && score.score >= score.total;
  // The button pressed goes away: the keyboard stays here, by the result, instead of falling to the page.
  const foot = useRef<HTMLDivElement>(null), pressed = useRef(false), done = !!score;
  useLayoutEffect(() => { if (pressed.current) { pressed.current = false; foot.current?.focus({ preventScroll: true }); } }, [done]);
  return (
    <div className="aq-foot" ref={foot} tabIndex={-1}>
      {score ? (
        <>
          <span className={'aq-result' + (!score.total ? '' : all ? ' is-right' : ' is-wrong')} role="status">
            {!score.total ? `${sentTo} has your answer.` : score.total === 1 ? (all ? 'Right. Well done.' : 'Not right.') : rightSay(score.score, score.total)}
          </span>
          {onAgain && <button type="button" className="btn link small" onClick={() => { pressed.current = true; onAgain(); }}>Try again</button>}
        </>
      ) : (
        <button type="button" className="btn primary aq-go" disabled={busy || !ready} onClick={() => { pressed.current = true; onCheck(); }}>{handIn ? 'Hand in' : 'Check'}</button>
      )}
      {children}
    </div>
  );
}
