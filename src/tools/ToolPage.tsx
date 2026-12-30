import { useState, type ReactNode } from 'react';
import { PhoneFoot, PhoneSheet, usePhone } from '../components/phone';
import { SidePaneLayout, usePanels } from '../components/SidePane';
import { UiIcon } from '../components/UiIcon';
import { useMedia } from '../lib/useMedia';
import { usedLine } from './model';
import type { HalfProps } from './TalkFile';
import './tools.css';

// The page of a writing task, a conversation or a pronunciation practice: what learners get, large, and what the teacher
// writes in the pane on the right, folded and sized as in the lesson editor. The pane has the same two steps for all
// three: the task, then the feedback. In a narrow window the pane and the learner's side are one
// under the other; on a phone the page is the settings, and what learners get opens over it.

const Step = ({ n, title, children }: { n: number; title: string; children: ReactNode }) => <section className="xt-step" aria-label={title}><h2><span>{n}</span>{title}</h2>{children}</section>;

export function ToolPage({ app, d, task, feedback, back, setBack, children }: { /** Whose pane it is: folded or open is remembered for each. */ app: 'write' | 'say' | 'talk'; /** What the teacher writes, and what learners get back; null for someone who only looks. */ task: ReactNode | null; feedback: ReactNode; back: boolean; setBack: (b: boolean) => void; children: ReactNode } & Pick<HalfProps, 'd'>) {
  const panels = usePanels(`ll.toolPane.${app}`), stacked = useMedia('(max-width: 900px)'), phone = usePhone(), [seeing, setSeeing] = useState(false);
  const sides = <div className="seg" role="radiogroup" aria-label="Show">{['Task', 'Feedback'].map((x, i) => <button key={x} type="button" role="radio" aria-checked={back === !!i} className={back === !!i ? 'on' : ''} onClick={() => setBack(!!i)}>{x}</button>)}</div>;
  const see = (
    <section className="xt-see" aria-label="As a learner"><div>
      <header><h2>As a learner</h2>{sides}</header>
      {children}
    </div></section>
  );
  const pane = task && <div className="xt-form">
    <Step n={1} title="The task">{task}</Step>
    <Step n={2} title="Feedback for learners">{feedback}</Step>
    {!!Object.keys(d.used ?? {}).length && <p className="xt-say">Used in: {usedLine(d.used)}</p>}
  </div>;
  if (phone && pane) return (
    <>
      <div className="xt-page">{pane}</div>
      <PhoneFoot label="This task"><button type="button" className="btn primary" aria-haspopup="dialog" onClick={() => setSeeing(true)}><UiIcon name="eye" size={20} /> As a learner</button></PhoneFoot>
      {seeing && <PhoneSheet title="As a learner" className="xt-seen" onClose={() => setSeeing(false)}>{sides}<div className="xt-see">{children}</div></PhoneSheet>}
    </>
  );
  return (
    <div className={'xt-page side-pane-shell' + (stacked ? ' is-stacked' : '')}>
      {pane && !stacked ? <SidePaneLayout panels={panels} label="Task settings" pane={pane}>{see}</SidePaneLayout> : <>{pane}{see}</>}
    </div>
  );
}
