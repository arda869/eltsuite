import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { doc, onSnapshot } from 'firebase/firestore';
import { LearnerBar } from '../components/LearnerBar';
import { PageFrame } from '../components/PageFrame';
import { useAuth } from '../lib/auth';
import type { ClassDoc } from '../lib/classes';
import { db } from '../lib/firebase';
import { theme } from '../lib/themes';

// A learner who opens a teacher's page is told whose it is, in their own bar: signing in again would change nothing.
export function ForTeachers() {
  const { profile } = useAuth();
  const classId = profile?.role === 'learner' ? profile.classId : '';
  const [c, setC] = useState<ClassDoc | null>(null);
  useEffect(() => (classId ? onSnapshot(doc(db, 'classes', classId), (s) => setC(s.exists() ? { id: s.id, ...(s.data() as Omit<ClassDoc, 'id'>) } : null), () => {}) : undefined), [classId]);
  const t = theme(c?.themeColor);
  return (
    <div className="shell" style={{ ['--accent' as string]: t.accent, ['--accent-text' as string]: t.text }}>
      <LearnerBar classId={classId} c={c} title="For teachers" back={{ label: 'Home', to: '/' }} />
      <PageFrame kind="plain">
        <div className="sp-empty">
          <h1 className="page-title">This page is for teachers</h1>
          <p className="hint">Your lessons are in your class.</p>
          <Link className="btn primary" to="/">Go to your class</Link>
        </div>
      </PageFrame>
    </div>
  );
}
