import { UiIcon } from '../components/UiIcon';
import { FeedbackBand, TryNext } from '../feedback/Given';
import type { SayAttrs, SayBack } from './model';

/** What a learner reads about one recording: what was clear, the chosen words for a mark, and what to work on. */
export function BackBand({ a, back }: { a: SayAttrs; back: SayBack }) {
  const right = back.words?.filter((w) => w.ok).length ?? 0, mark = a.feedback.kind === 'mark' && back.words?.length ? `${right} of ${back.words.length}` : undefined;
  if (!back.clear && !mark && a.feedback.kind !== 'areas') return null;
  return <FeedbackBand mark={mark} areas={a.feedback.kind === 'areas' ? a.feedback.areas : []}>{back.clear}</FeedbackBand>;
}
export function BackWords({ back }: { back: SayBack }) {
  return !back.words?.length ? null : <dl className="sy-score">{back.words.map((w) => <div key={w.word} className={w.ok ? 'ok' : ''}><dt>{w.word}</dt><dd>{w.ok ? <><UiIcon name="check" size={16} /><span className="sr-only">Clear</span></> : 'Not yet'}</dd></div>)}</dl>;
}
export function BackWork({ a, back }: { a: SayAttrs; back: SayBack }) {
  return <>
    {back.work.length > 0 && <TryNext title="Work on this">{back.work.map((w, i) => <span key={i} className="sy-point">{w.text}</span>)}</TryNext>}
    {a.feedback.kind !== 'mark' && back.heard && <p className="sy-heard"><b>What a listener might hear</b>“{back.heard}”</p>}
  </>;
}
