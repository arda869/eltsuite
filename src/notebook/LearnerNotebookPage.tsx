import { useEffect, useMemo, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../lib/auth';
import { isProxyTab } from '../lib/proxy';
import type { ClassDoc, Item, Topic } from '../lib/classes';
import { theme } from '../lib/themes';
import { LearnerBar } from '../components/LearnerBar';
import { Loader } from '../components/Loader';
import { PageFrame } from '../components/PageFrame';
import { ClassNotebook } from './ClassNotebook';
import { NOT_IN_CLASS } from '../lib/joining';
import { tr } from '../lib/terms';
import { inShownTopic } from '../lib/lessonOpen';
import { keepPlace, lessonsInOrder } from './lessons';

// The class notebook for a learner: the lessons they can see, and the sections their teacher added.
export function LearnerNotebookPage() {
  const { user, profile } = useAuth();
  const classId = profile?.role === 'learner' ? profile.classId : '';
  const [c, setC] = useState<ClassDoc | null>(null);
  const [topics, setTopics] = useState<Topic[] | null>(null);
  const [items, setItems] = useState<Item[] | null>(null);
  const [reading, setReading] = useState(false);
  const [params] = useSearchParams(), visit = useLocation().key;
  useEffect(() => {
    if (!classId) return;
    const rows = (s: { docs: { id: string; data: () => object }[] }) => s.docs.map((d) => ({ id: d.id, ...d.data() }));
    const u = [
      onSnapshot(doc(db, 'classes', classId), (s) => { if (s.exists()) setC({ id: s.id, ...(s.data() as Omit<ClassDoc, 'id'>) }); }, () => {}),
      onSnapshot(query(collection(db, 'classes', classId, 'topics'), where('hidden', '==', false)), (s) => setTopics(rows(s) as Topic[]), () => setTopics([])),
      onSnapshot(query(collection(db, 'classes', classId, 'items'), where('hidden', '==', false)), (s) => setItems(rows(s) as Item[]), () => setItems([])),
    ];
    return () => u.forEach((x) => x());
  }, [classId]);
  // A lesson in a hidden topic isn't on their list, so its section isn't either.
  const lessons = useMemo(() => lessonsInOrder(topics ?? [], (items ?? []).filter((i) => inShownTopic(topics ?? [], i))), [topics, items]);
  const away = useMemo(() => (items ?? []).filter((i) => !inShownTopic(topics ?? [], i)).map((i) => i.id), [topics, items]);
  const t = theme(c?.themeColor);
  if (!user || profile?.role !== 'learner') return null;
  return (
    <div className="shell" style={{ ['--accent' as string]: t.accent, ['--accent-text' as string]: t.text }}>
      {!reading && <LearnerBar classId={classId} c={c} title="Notebook" on="notebook" back={{ label: 'Home', to: '/' }} />}
      <PageFrame kind="plain" className="cw-page is-notebook">
        <h1 className="sr-only">Class notebook</h1>
        {c?.status === 'deleted' ? <p className="placeholder">{tr(NOT_IN_CLASS)}</p> : c ? <ClassNotebook classId={classId} me={{ uid: user.uid, name: profile.displayName, teacher: false }} lessons={lessons} away={away} lessonsReady={!!topics && !!items} archived={c.status !== 'active' || isProxyTab()}
          start={{ sid: params.get('section'), pid: params.get('page'), at: visit }} onPlace={(p) => keepPlace(p)} onReading={setReading} /> : <Loader full label="Opening the notebook" />}
      </PageFrame>
    </div>
  );
}
