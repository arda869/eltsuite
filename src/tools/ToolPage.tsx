import type { ReactNode } from 'react';
import { SidePaneLayout, usePanels } from '../components/SidePane';
import { useMedia } from '../lib/useMedia';
import './tools.css';

// A conversation's, a writing task's and a pronunciation practice's page: what learners get, large, and what the teacher
// writes in the pane on the right, folded and sized as in the lesson editor. On a phone the two are one under the other.

export function ToolPage({ app, title, label, form, modes, back, setBack, children }: { /** Whose pane it is: folded or open is remembered for each. */ app: 'write' | 'say' | 'talk'; title: string; /** The pane's name, on its fold button. */ label: string; form: ReactNode | null; modes: [string, string]; back: boolean; setBack: (b: boolean) => void; children: ReactNode }) {
  const panels = usePanels(`ll.toolPane.${app}`), stacked = useMedia('(max-width: 900px)');
  const see = (
    <section className="xt-see" aria-label="As a learner"><div>
      <header><h2>As a learner</h2>
        <div className="seg" role="radiogroup" aria-label="Show">{modes.map((x, i) => <button key={x} type="button" role="radio" aria-checked={back === !!i} className={back === !!i ? 'on' : ''} onClick={() => setBack(!!i)}>{x}</button>)}</div>
      </header>
      {children}
    </div></section>
  );
  const pane = form && <section className="xt-form" aria-label={title}><h2>{title}</h2>{form}</section>;
  return (
    <div className={'xt-page side-pane-shell' + (stacked ? ' is-stacked' : '')}>
      {pane && !stacked ? <SidePaneLayout panels={panels} label={label} pane={pane}>{see}</SidePaneLayout> : <>{pane}{see}</>}
    </div>
  );
}
