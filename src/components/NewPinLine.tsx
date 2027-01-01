import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { newPinSeen } from '../lib/learners';
import { MySecretDialog } from './MySecretDialog';
import { UiIcon } from './UiIcon';

/** One line for a learner whose teacher gave them a new PIN in place of the one they chose: on every page outside a lesson, also
 *  where they are still signed in. It goes when they close it or choose their own again. */
export function NewPinLine({ uid, classId, classCode, learnerId }: { uid: string; classId: string; classCode?: string; learnerId: string }) {
  const [given, setGiven] = useState(false), [choosing, setChoosing] = useState(false);
  useEffect(() => onSnapshot(doc(db, 'users', uid), (s) => setGiven(!!s.data()?.newPin), () => {}), [uid]);
  return <>
    {given && <div className="new-pin" role="status">
      <p><UiIcon name="lock" size={18} /><span>Your teacher gave you a new PIN. Your old one does not work now. You can choose your own again in Account.</span></p>
      <span>
        {classCode && <button type="button" className="btn" onClick={() => setChoosing(true)}>Choose my own PIN</button>}
        <button type="button" className="icon-btn" aria-label="Close" onClick={() => { setGiven(false); void newPinSeen(uid).catch(() => {}); }}><UiIcon name="close" size={18} /></button>
      </span>
    </div>}
    {choosing && classCode && <MySecretDialog classId={classId} classCode={classCode} learnerId={learnerId} onClose={() => setChoosing(false)} />}
  </>;
}
