import { useLeaving } from '../lib/leaving';
import { useState, useRef } from 'react';
import { tipOf } from '../lib/shortcuts';
import { useDismiss } from '../lib/useDismiss';
import { Chevron } from './Chevron';
import { UiIcon } from './UiIcon';

// The teacher's button under a task that shows its answers to the class: all of them, or one at a time.
export function ShowAnswers({ shown, total, some, onShow, onHide }: { shown: number; total: number; some: boolean; onShow: (n: number) => void; onHide: () => void }) {
  const [open, setOpen] = useState(false);
  const [single, setSingle] = useState(false);
  const ref = useDismiss<HTMLSpanElement>(open, () => setOpen(false)), menu = useRef<HTMLSpanElement>(null);
  useLeaving(menu, open);
  const all = shown < 0 || shown >= total;
  const next = single && !all;
  const showNext = () => onShow(all ? 1 : Math.min(total, shown + 1));
  const go = (act: () => void) => () => { setOpen(false); act(); };
  return (
    <span className="show-answers menu-anchor" ref={ref} role="group" aria-label="Answers">
      <button type="button" className="btn" data-tip={next ? tipOf('Show the next answer', 'nextAnswer') : some ? tipOf('Hide the answers', 'hideAnswers') : undefined} onClick={next ? showNext : some ? () => { setSingle(false); onHide(); } : () => onShow(-1)}>
        <UiIcon name={next ? 'revealOne' : some ? 'hideAnswers' : 'revealAll'} size={16} />
        <span>{next ? 'Show the next answer' : some ? 'Hide the answers' : 'Show the answers'}</span>
      </button>
      <button type="button" className="btn sa-more" aria-label="More ways to show the answers" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}><Chevron open={open} /></button>
      {open && (
        <span ref={menu} className="menu" role="menu">
          {total > 1 && <button type="button" role="menuitem" onClick={go(() => { setSingle(true); showNext(); })}>One at a time<span className="hint">{shown > 0 && !all ? `${shown} of ${total} shown` : 'Start with the first answer'}</span></button>}
          {!all && (some || single) && <button type="button" role="menuitem" onClick={go(() => { setSingle(false); onShow(-1); })}>Show all answers</button>}
          {next && some && <button type="button" role="menuitem" onClick={go(() => { setSingle(false); onHide(); })}>Hide the answers</button>}
        </span>
      )}
    </span>
  );
}
