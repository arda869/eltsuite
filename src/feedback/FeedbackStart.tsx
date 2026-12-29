import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChoiceWindow, type Choice } from '../components/ChoiceWindow';
import { IconTile } from '../components/AppGrid';
import { TOOL_COLOURS } from '../components/suiteIcons';
import type { FeedbackKind } from '../tools/model';
import type { ToolNews } from '../tools/news';
import './feedback-start.css';

// The top of AI Language Feedback: what waits to be checked, as that is today's job, then Writing and Speaking. Speaking
// asks how learners will speak, as a conversation and a practice are made in different ways. Under it come the ready-made tasks and the list (AppFiles).

const HOW: Choice<'talk' | 'say'>[] = [
  { k: 'talk', name: 'A conversation', about: 'Learners talk with an AI partner in a situation you choose.', icon: 'aitalk' },
  { k: 'say', name: 'Pronunciation', about: 'Learners listen, practise and record. You give feedback on how they say the words.', icon: 'pronounce' },
];
const WAITS: [FeedbackKind, string, string][] = [['write', 'text', 'texts'], ['talk', 'conversation', 'conversations'], ['say', 'recording', 'recordings']];
const listed = (all: string[]) => (all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`);

export function FeedbackStart({ waiting, onMake, onNear }: { /** Each task with something to check, in the order of the list. */ waiting: { kind: FeedbackKind; waits: NonNullable<ToolNews['waits']> }[]; onMake: (kind: FeedbackKind) => void; onNear?: () => void }) {
  const [asking, setAsking] = useState(false);
  const counts = WAITS.map(([kind, one, many]) => [waiting.filter((x) => x.kind === kind).reduce((n, x) => n + x.waits.n, 0), one, many] as const).filter(([n]) => n), all = counts.reduce((n, c) => n + c[0], 0);
  return (
    <>
      {all > 0 && <section className="fbs-due" aria-labelledby="fbs-d">
        <h2 id="fbs-d">To check</h2>
        <p>{listed(counts.map(([n, one, many]) => `${n} ${n === 1 ? one : many}`))}</p>
        <Link className="btn" to={waiting[0].waits.to}>{all === 1 ? 'Check now' : 'Start checking'}</Link>
      </section>}
      <div className="fbs" onPointerEnter={onNear} onFocus={onNear}>
        <section aria-labelledby="fbs-w"><IconTile className="fbs-pic" icon="writefeedback" colour={TOOL_COLOURS.feedback} size={96} />
          <div><h2 id="fbs-w">Writing</h2><p>Learners write. AI suggests comments, and you check them before learners see them.</p>
            <button type="button" className="btn primary" onClick={() => onMake('write')}>Make a writing task</button></div>
        </section>
        <section aria-labelledby="fbs-s"><IconTile className="fbs-pic" icon="aitalk" colour={TOOL_COLOURS.feedback} size={96} />
          <div><h2 id="fbs-s">Speaking</h2><p>Learners talk or record themselves. You give feedback on their language and pronunciation.</p>
            <button type="button" className="btn primary" aria-haspopup="dialog" onClick={() => setAsking(true)}>Make a speaking task</button></div>
        </section>
      </div>
      {asking && <ChoiceWindow title="How will learners speak?" colour={TOOL_COLOURS.feedback} choices={HOW} onPick={(k) => { setAsking(false); onMake(k); }} onClose={() => setAsking(false)} />}
    </>
  );
}
