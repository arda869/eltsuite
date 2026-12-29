import type { ReactNode } from 'react';
import { SidePaneLayout, usePanels } from '../components/SidePane';
import { useMedia } from '../lib/useMedia';
import { usedLine } from './model';
import type { HalfProps } from './TalkFile';
import './tools.css';

// The page of a writing task, a conversation or a pronunciation practice: what learners get, large, and what the teacher
// writes in the pane on the right, folded and sized as in the lesson editor. The pane has the same two steps for all
// three: the task, then the feedback. On a phone the pane and the learner's side are one under the other.

const Step = ({ n, title, children }: { n: number; title: string; children: ReactNode }) => <section className="xt-step" aria-label={title}><h2><span>{n}</span>{title}</h2>{children}</section>;

export function ToolPage({ app, d, task, feedback, back, setBack, children }: { /** Whose pane it is: folded or open is remembered for each. */ app: 'write' | 'say' | 'talk'; /** What the teacher writes, and what learners get back; null for someone who only looks. */ task: ReactNode | null; feedback: ReactNode; back: boolean; setBack: (b: boolean) => void; children: ReactNode } & Pick<HalfProps, 'd'>) {
  const panels = usePanels(`ll.toolPane.${app}`), stacked = useMedia('(max-width: 900px)');
  const see = (
    <section className="xt-see" aria-label="As a learner"><div>
      <header><h2>As a learner</h2>
        <div className="seg" role="radiogroup" aria-label="Show">{['Task', 'Feedback'].map((x, i) => <button key={x} type="button" role="radio" aria-checked={back === !!i} className={back === !!i ? 'on' : ''} onClick={() => setBack(!!i)}>{x}</button>)}</div>
      </header>
      {children}
    </div></section>
  );
  const pane = task && <div className="xt-form">
    <Step n={1} title="The task">{task}</Step>
    <Step n={2} title="Feedback for learners">{feedback}</Step>
    {!!Object.keys(d.used ?? {}).length && <p className="xt-say">Used in: {usedLine(d.used)}</p>}
  </div>;
  return (
    <div className={'xt-page side-pane-shell' + (stacked ? ' is-stacked' : '')}>
      {pane && !stacked ? <SidePaneLayout panels={panels} label="Task settings" pane={pane}>{see}</SidePaneLayout> : <>{pane}{see}</>}
    </div>
  );
}
