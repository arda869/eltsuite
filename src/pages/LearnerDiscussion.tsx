import { PageFrame } from '../components/PageFrame';
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../lib/auth';
import { stepUp } from '../lib/phoneWay';
import { shownName, type ClassDoc } from '../lib/classes';
import { NOT_IN_CLASS } from '../lib/joining';
import { tr } from '../lib/terms';
import { theme } from '../lib/themes';
import { useClassmates } from '../lib/learners';
import { LearnerBar } from '../components/LearnerBar';
import { discussionIsOn } from '../lib/discussion';
import { useOrgShown } from '../lib/classRules';
import { DiscussionBoard } from '../components/Discussion';
import { NoticeToasts } from '../components/NoticeToasts';

// The learner's view of the class discussion board.
export function LearnerDiscussion() {
  const { tid } = useParams();
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const classId = profile?.role === 'learner' ? profile.classId : '';
  const [c, setC] = useState<ClassDoc | null>(null);
  const classmates = useClassmates(c?.classCode), org = useOrgShown(c?.org), on = discussionIsOn(c, org);
  useEffect(() => {
    if (!classId) return;
    return onSnapshot(doc(db, 'classes', classId), (s) => s.exists() && setC({ id: s.id, ...(s.data() as Omit<ClassDoc, 'id'>) }), () => {});
  }, [classId]);
  const t = theme(c?.themeColor);
  // One step in the browser's history from the list to a discussion: “All discussions” is that step back.
  if (!user || profile?.role !== 'learner') return null;
  // classmates come from the roster (learnerId + name); their uids are not public, so mentions resolve by name to learnerIds for notices
  const people: { uid: string; name: string; learnerId?: string }[] = [...classmates.map((m) => ({ uid: m.id === profile.learnerId ? user.uid : 'l_' + m.id, name: shownName(m.name, m.id, c), learnerId: m.id })), { uid: c?.teacherId ?? 'teacher', name: 'teacher' }];
  return (
    <div className="shell" style={{ ['--accent' as string]: t.accent, ['--accent-text' as string]: t.text }}>
      <NoticeToasts classId={classId} to={profile.learnerId} link={(i, tk) => (i === 'disc' ? `/discuss/${tk}` : `/learn/${i}?task=${tk}`)} />
      <LearnerBar classId={classId} c={c} title="Discussion" on="discuss" inside={!!tid} back={tid ? { label: 'all discussions', to: '/discuss' } : { label: 'Home', to: '/' }} />
      <PageFrame kind="read">
        {c?.status === 'deleted' && <p className="placeholder">{tr(NOT_IN_CLASS)}</p>}
        {c && c.status !== 'deleted' && !on && <p className="placeholder">Discussion is off in your class now. Your teacher can turn it on again.</p>}
        {c && c.status !== 'deleted' && on && <DiscussionBoard c={c} me={{ uid: user.uid, name: profile.displayName, learnerId: profile.learnerId, teacher: false }} people={people} open={tid ?? null} onOpen={(id) => { if (id) navigate(`/discuss/${id}`); else if (!stepUp('/discuss')) navigate('/discuss', { replace: true }); }} threadLink={(id) => `/discuss/${id}`} />}
      </PageFrame>
    </div>
  );
}
