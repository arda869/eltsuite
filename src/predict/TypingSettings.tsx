import { useState, type ReactNode } from 'react';
import { ask } from '../lib/ask';
import { saveTyping, useTyping } from './on';
import { forget } from './brain';

type Parts = { Row: (p: { title: string; hint?: string; children: ReactNode }) => ReactNode; Toggle: (p: { on: boolean; onChange: (v: boolean) => void; label: string }) => ReactNode };
/** Settings → Writing lessons: the switch for predictive typing, and clearing what it has learned. */
export function TypingSettings({ uid, Row, Toggle }: Parts & { uid: string }) {
  const v = useTyping(uid), [said, setSaid] = useState('');
  const save = (p: Parameters<typeof saveTyping>[1]) => { setSaid(''); void saveTyping(uid, p).catch(() => setSaid('We couldn’t save that. Check your connection and try again.')); };
  const clear = async () => {
    if (!(await ask('Clear what predictive typing has learned? The sentences it has learned from you on this device go. Your lessons and documents stay as they are. You can’t undo this.', { ok: 'Clear what it has learned', danger: true }))) return;
    await forget(uid);
    setSaid('Cleared. Predictive typing starts again from common classroom instructions.');
  };
  return <>
    <Row title="Predictive typing" hint="Suggests the rest of a sentence as you write titles, instructions, tasks and Collab documents. Press Tab to use a suggestion, or Esc to hide it. It learns from what you write, and what it learns stays on this device.">
      <Toggle label="Predictive typing" on={v.on !== false} onChange={(on) => save({ on })} />
    </Row>
    <Row title="What it has learned" hint="The sentences predictive typing has learned from you on this device">
      <button type="button" className="btn small-btn" onClick={() => void clear()}>Clear what it has learned</button>
    </Row>
    {said && <p role="status" className="hint set-foot-note">{said}</p>}
  </>;
}
