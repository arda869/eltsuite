import { useState } from 'react';
import { ChangeName } from './ChangeName';

/** One quiet line on Home for a teacher whose account has no name. It stops nothing, and goes as soon as there is one. */
export function AddYourName() {
  const [open, setOpen] = useState(false);
  return (
    <section className={'gs-line hm-noname' + (open ? ' is-open' : '')} aria-label="Your name">
      {open ? <ChangeName name="" label="What should learners call you?" about="Learners see this name in lessons and messages." onClose={() => setOpen(false)} /> : <>
        <span><b>Add your name.</b> Until you do, learners see “Your teacher”.</span>
        <button type="button" className="btn" onClick={() => setOpen(true)}>Add your name</button>
      </>}
    </section>
  );
}
