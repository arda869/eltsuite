import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { isLearningTab } from '../lib/learningTab';
import { UiIcon } from './UiIcon';

// On a learner's home: a reminder when the class asks everyone to link an email.
export function AccountNudge({ uid, required }: { uid: string; required: boolean }) {
  const [need, setNeed] = useState(false);
  useEffect(() => {
    if (!required || isLearningTab()) return setNeed(false); // a teacher here as a learner keeps their email to themselves
    const google = auth.currentUser?.providerData.some((p) => p.providerId === 'google.com');
    if (google) return setNeed(false);
    getDoc(doc(db, 'users', uid)).then((s) => setNeed(!s.data()?.contactEmail), () => {});
  }, [uid, required]);
  if (!need) return null;
  return (
    <Link to="/settings" className="lh-nudge">
      <UiIcon name="person" size={16} />
      <span>
        <b>Link your email</b>
        <span className="hint">Your teacher asks everyone to link Google or an email address. Then you can sign in easily and hear about new messages.</span>
      </span>
      <span className="lh-nudge-go">Link it ›</span>
    </Link>
  );
}
