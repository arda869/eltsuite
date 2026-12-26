import type { ReactNode } from 'react';

// A conversation's and a writing task's page: what the teacher writes on the left, what a learner sees on the right.
export function TwoHalves({ title, form, modes, back, setBack, children }: { title: string; form: ReactNode | null; modes: [string, string]; back: boolean; setBack: (b: boolean) => void; children: ReactNode }) {
  return (
    <div className={'xt-two' + (form ? '' : ' is-one')}>
      {form && <section aria-label={title}><h2>{title}</h2>{form}</section>}
      <aside aria-label="As a learner">
        <header><h2>As a learner</h2>
          <div className="seg" role="radiogroup" aria-label="Show">{modes.map((x, i) => <button key={x} type="button" role="radio" aria-checked={back === !!i} className={back === !!i ? 'on' : ''} onClick={() => setBack(!!i)}>{x}</button>)}</div>
        </header>
        {children}
      </aside>
    </div>
  );
}
