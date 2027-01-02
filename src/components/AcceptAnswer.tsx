import { useState } from 'react';
import { acceptAnswer, type GapAt } from '../lib/acceptAnswer';
import { tr } from '../lib/terms';
import { showUndo } from './UndoToast';
import { showToast } from './Window';

/** Beside a wrong answer to a gap, in Reports and where work is marked: it is right too, for everyone who wrote it. */
export function AcceptAnswer({ classId, itemId, places, text, onDone }: { classId: string; itemId: string; places: GapAt[]; text: string; /** `on`: false when it was undone. */ onDone?: (on: boolean) => void }) {
  const [busy, setBusy] = useState(false);
  const fail = (e: unknown) => { console.error(e); showToast('We couldn’t change the right answers just now. Check your connection and try again. Nothing has changed.'); };
  const accept = async () => {
    setBusy(true);
    try {
      const { added, learners, undo } = await acceptAnswer(classId, itemId, places, text);
      onDone?.(true);
      if (!added) showToast(`“${text}” is already one of the right answers.`);
      else showUndo(`“${text}” is a right answer now. ${tr(learners === 1 ? '1 learner wrote it, and their work is marked again.' : `${learners} learners wrote it, and their work is marked again.`)}`, () => undo().then(() => onDone?.(false), fail));
    } catch (e) { fail(e); } finally { setBusy(false); }
  };
  return <button type="button" className="btn small-btn" disabled={busy} aria-label={`Accept “${text}” as a right answer`} onClick={() => void accept()}>{busy ? 'Saving…' : 'Accept this answer'}</button>;
}
