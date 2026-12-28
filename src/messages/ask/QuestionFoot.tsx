import type { ReactNode } from 'react';
import './question.css';

/** Under the questions in a message: one button, then the result in its place. The same in “As a learner”. */
export function QuestionFoot({ score, ready, busy = false, handIn = false, sentTo, onCheck, onAgain, children }: {
  /** The result, once the answers are checked. */
  score: { score: number; total: number } | null;
  ready: boolean; busy?: boolean;
  /** The answers go to be read, not marked: the button says so, as in a lesson. */
  handIn?: boolean;
  sentTo: string;
  onCheck: () => void; onAgain: () => void; children?: ReactNode;
}) {
  const all = !!score?.total && score.score >= score.total;
  return (
    <div className="aq-foot">
      {score ? (
        <>
          <span className={'aq-result' + (!score.total ? '' : all ? ' is-right' : ' is-wrong')} role="status">
            {!score.total ? `${sentTo} has your answer.` : score.total === 1 ? (all ? 'Right. Well done.' : 'Not right.') : `${Math.round(score.score * 10) / 10} of ${score.total} correct`}
          </span>
          <button type="button" className="btn link small" onClick={onAgain}>Try again</button>
        </>
      ) : (
        <button type="button" className="btn primary aq-go" disabled={busy || !ready} onClick={onCheck}>{handIn ? 'Hand in' : 'Check'}</button>
      )}
      {children}
    </div>
  );
}
