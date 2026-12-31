import { useEffect, useId, useState, type ReactNode } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { ClassDoc } from '../lib/classes';
import { learnOrigin } from '../lib/site';
import { PinButton } from './PinButton';
import './join-help.css';

/** While teaching, a learner who isn't here: the three things they need to sign in. The page draws it only where the class
 *  can't see it, and only for a teacher who may edit the class, as the rules for PINs ask (`secrets` in firestore.rules). */
export function JoinHelp({ c, id, name, row }: { c: ClassDoc; id: string; name: string; /** Their row, with the button in it. */ row: (button: ReactNode) => ReactNode }) {
  const [open, setOpen] = useState(false), panel = useId();
  return <>
    {row(<button type="button" className="btn small-btn jh-open" aria-expanded={open} aria-controls={open ? panel : undefined} aria-label={open ? `Close how ${name} joins` : `Help them join: ${name}`} onClick={() => setOpen(!open)}>{open ? 'Close' : 'Help them join'}</button>)}
    {open && <HowIn id={panel} c={c} learner={id} name={name} />}
  </>;
}

function HowIn({ id, c, learner, name }: { id: string; c: ClassDoc; learner: string; name: string }) {
  const [secret, setSecret] = useState<{ pin?: string; own?: boolean; kind?: string } | null | undefined>(undefined), [shown, setShown] = useState(false);
  useEffect(() => onSnapshot(doc(db, 'classes', c.id, 'secrets', learner), (s) => setSecret(s.exists() ? s.data() : null), () => setSecret(null)), [c.id, learner]);
  const own = secret?.own ? (secret.kind === 'password' ? 'password' : 'PIN') : undefined;
  return (
    <div id={id} className="jh" role="group" aria-label={`How ${name} joins`}>
      <dl>
        <div><dt>Website</dt><dd>{learnOrigin().replace(/^https?:\/\//, '')}/join</dd></div>
        <div><dt>Class code</dt><dd>{c.classCode}</dd></div>
        <div><dt>Name to choose</dt><dd>{name}</dd></div>
        <div><dt>{own === 'password' ? 'Password' : 'PIN'}</dt><dd>{secret === undefined ? 'One moment…' : secret ? <PinButton name={name} pin={secret.pin} own={own} on={shown} onPress={() => setShown(!shown)} /> : 'We couldn’t get the PIN. Look in Learners.'}</dd></div>
      </dl>
      <p>{own ? `${name.split(' ')[0]} chose this ${own}, so we can’t show it.` : 'Check that the class can’t see your screen before you show the PIN.'}</p>
    </div>
  );
}
