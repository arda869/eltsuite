import { useEffect, useState, type ReactNode } from 'react';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { ask } from '../lib/ask';
import { usePhone } from '../lib/useMedia';
import { askAiYes } from '../lib/aiYes';
import { app } from '../lib/firebase';
import { saveTyping, useTyping } from './on';
import { forget } from './brain';

type Parts = { Row: (p: { title: string; hint?: string; children: ReactNode }) => ReactNode; Toggle: (p: { on: boolean; onChange: (v: boolean) => void; label: string }) => ReactNode };
type Can = { can: 'yes' | 'org' | 'plan' | 'off'; hundred?: number };
const NOT = { org: 'Your organisation doesn’t include AI for its teachers, so there are no AI suggestions. Predictive typing still works without it.', plan: 'Your plan doesn’t include AI, so there are no AI suggestions. Predictive typing still works without it.', off: 'AI suggestions are switched off for now. Predictive typing still works without them.' };
/** The second switch: suggestions from AI where the browser has none of its own. Off until the teacher turns it on. */
function AiRow({ on, save, Row, Toggle }: Parts & { on: boolean; save: (on: boolean) => void }) {
  const [can, setCan] = useState<Can | null>(null);
  useEffect(() => { let here = true; void httpsCallable<{ check: true }, Can>(getFunctions(app, 'us-central1'), 'typingSuggestion', { timeout: 20000 })({ check: true }).then(({ data }) => { if (here) setCan(data); }).catch(() => {}); return () => { here = false; }; }, []);
  if (can && can.can !== 'yes') return <Row title="AI suggestions" hint={NOT[can.can]}>{null}</Row>;
  const takes = can?.hundred ? ` About 100 suggestions take ${can.hundred < 1 ? 'less than 1' : Math.ceil(can.hundred)}% of your week’s AI.` : '';
  return <Row title="AI suggestions" hint={`Suggests new sentences too. The words just before the cursor go to our AI provider as you type. We leave out email addresses, links and names we recognise, like those of the learners in your classes and your colleagues. A name we don’t recognise may be included.${takes}`}>
    <Toggle label="AI suggestions" on={on} onChange={(v) => { if (!v) save(false); else void askAiYes().then((yes) => { if (yes) save(true); }); }} />
  </Row>;
}
/** Settings → Writing lessons: the switch for predictive typing, and clearing what it has learned. */
export function TypingSettings({ uid, Row, Toggle }: Parts & { uid: string }) {
  const phone = usePhone(), v = useTyping(uid), [said, setSaid] = useState('');
  const save = (p: Parameters<typeof saveTyping>[1]) => { setSaid(''); void saveTyping(uid, p).catch(() => setSaid('We couldn’t save that. Check your connection and try again.')); };
  const clear = async () => {
    if (!(await ask('Clear what predictive typing has learned? The sentences it has learned from you on this device go. Your lessons and documents stay as they are. You can’t undo this.', { ok: 'Clear what it has learned', danger: true }))) return;
    await forget(uid);
    setSaid('Cleared. Predictive typing starts again from common classroom instructions, and learns as you write.');
  };
  return <>
    <Row title="Predictive typing" hint={phone ? 'On a computer, suggests the rest of a word or sentence as you write titles, instructions, tasks and Collab documents. It learns from what you write there, and from your own recent lessons and Collab documents.' : 'Suggests the rest of a word or sentence as you write titles, instructions, tasks and Collab documents. Press Tab to use a suggestion, or Esc to hide it. It learns from what you write, and from your own recent lessons and Collab documents. What it learns stays on this device.'}>
      <Toggle label="Predictive typing" on={v.on !== false} onChange={(on) => save({ on })} />
    </Row>
    {v.on !== false && <AiRow on={v.ai === true} save={(ai) => save({ ai })} Row={Row} Toggle={Toggle} />}
    {!phone && <Row title="What it has learned" hint="The sentences predictive typing has learned from you on this device">
      <button type="button" className="btn small-btn" onClick={() => void clear()}>Clear what it has learned</button>
    </Row>}
    {said && <p role="status" className="hint set-foot-note">{said}</p>}
  </>;
}
