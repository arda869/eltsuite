import { CantOpen } from '../components/CantOpen';
import { PageFrame } from '../components/PageFrame';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../lib/auth';
import type { ClassDoc, Item } from '../lib/classes';
import { theme } from '../lib/themes';
import { Wordmark } from '../components/Wordmark';
import { LearnerBar } from '../components/LearnerBar';
import { NotHere } from '../components/NotHere';
import { RecapView } from '../components/Recap';
import { YOUR_TEACHER } from '../lib/teacherName';
import { loadRecap, readShared, recapId, type Recap } from '../lib/recap';

/** What a recap says for a teacher who had no name when it was made. */
const NO_NAME = 'Teacher';
// A learner reads a recap the teacher shared.
export function LearnerRecap() {
  const { itemId = '' } = useParams();
  const { user, profile } = useAuth();
  const classId = profile?.role === 'learner' ? profile.classId : '';
  const [c, setC] = useState<ClassDoc | null>(null);
  const [r, setR] = useState<Recap | null | undefined>(undefined);
  useEffect(() => {
    if (!classId) return;
    return onSnapshot(doc(db, 'classes', classId), (s) => s.exists() && setC({ id: s.id, ...(s.data() as Omit<ClassDoc, 'id'>) }), () => {});
  }, [classId]);
  useEffect(() => {
    if (!classId || !user) return;
    loadRecap(classId, recapId(itemId, user.uid)).then(setR, () => setR(null));
  }, [classId, itemId, user]);
  // The tasks lead back to the lesson while learners can open it.
  const [at, setAt] = useState('');
  useEffect(() => {
    if (!classId) return;
    let on = true; setAt('');
    getDoc(doc(db, 'classes', classId, 'items', itemId)).then((s) => { const i = s.data() as Item | undefined; if (on && i && !i.hidden && !i.locked) setAt(`/learn/${itemId}`); }, () => {});
    return () => { on = false; };
  }, [classId, itemId]);
  const t = theme(c?.themeColor);
  if (!user || profile?.role !== 'learner') return null;
  return (
    <div className="shell narrow" style={{ ['--accent' as string]: t.accent, ['--accent-text' as string]: t.text }}>
      <LearnerBar classId={classId} c={c} title="Recap" back={{ label: 'Home', to: '/' }} />
      <PageFrame kind="read" style={{ ['--read-width' as string]: '720px' }}>
        {r === undefined ? <p className="hint" role="status">One moment…</p> : r === null || r.status !== 'shared' ? <NotHere title="Your recap isn’t ready yet" home>You’ll see it here when your teacher shares it.</NotHere> : <RecapView r={{ ...r, teacherName: [NO_NAME, YOUR_TEACHER].includes(r.teacherName) && (c as (ClassDoc & { teacherName?: string }) | null)?.teacherName?.trim() || r.teacherName }} learnerLinks tasksAt={at} />}
      </PageFrame>
    </div>
  );
}

// A parent opens a recap from a private link, without signing in.
export function SharedRecap() {
  const { token = '' } = useParams();
  const [r, setR] = useState<Awaited<ReturnType<typeof readShared>> | undefined>(undefined);
  useEffect(() => {
    readShared(token).then(setR, () => setR(null));
  }, [token]);
  if (r === null) return <CantOpen title="This recap isn’t open">The teacher may not have shared it yet, or may have turned this link off. Ask them about it.</CantOpen>;
  return (
    <div className="shell narrow">
      <header className="topbar">
        <Wordmark />
      </header>
      <main>
        {r === undefined ? <p className="hint" role="status">One moment…</p> : <RecapView r={r} />}
        {r && <p className="hint" style={{ marginTop: 24 }}>
          The teacher shared this recap with you privately. Please don’t pass the link on.
        </p>}
      </main>
    </div>
  );
}
