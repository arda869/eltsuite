import { useMemo } from 'react';
import { creditLines, CREDITS_TITLE, creditsIn } from '../lib/pictureCredits';
import './pictureCredits.css';

/** Who made the pictures of a lesson, in small print at its end. Nothing when no picture asks for it.
 *  contents: the lesson's tasks (or anything else with pictures), in order. */
export function PictureCredits({ contents, className = '', lines: own }: { contents: readonly unknown[]; className?: string; /** false in a Collab document. */ lines?: boolean }) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const lines = useMemo(() => creditLines(contents.flatMap((c) => creditsIn(c, { lines: own !== false }))), [own, ...contents]);
  if (!lines.length) return null;
  return (
    <section className={('pic-credits ' + className).trim()} aria-label={CREDITS_TITLE}>
      <strong>{CREDITS_TITLE}</strong>
      <ul>
        {lines.map((line, i) => <li key={i}>{line.map((p, k) => (p.url ? <a key={k} href={p.url} target="_blank" rel="noreferrer">{p.t}</a> : <span key={k}>{p.t}</span>))}</li>)}
      </ul>
    </section>
  );
}
