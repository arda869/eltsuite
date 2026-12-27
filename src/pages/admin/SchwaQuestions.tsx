import { useEffect, useState } from 'react';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { ago, Empty, PageHead, Panel, plural, Setting } from './ui';

type Asked = { id: string; question: string; count: number; last: number };
// What teachers asked Schwa that no written answer covers. Our server keeps them (functions/schwa/index.js) with
// nothing about who asked; this only reads them.
export function SchwaQuestions() {
  const [list, setList] = useState<Asked[] | null>(null), [error, setError] = useState(false);
  useEffect(() => onSnapshot(query(collection(db, 'schwaQuestions'), orderBy('count', 'desc'), limit(200)), (s) => setList(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Asked, 'id'>) }))), () => setError(true)), []);
  return (
    <div className="hq-page">
      <PageHead title="Questions for Schwa" lede="What teachers asked that has no written answer yet. Emails, links and numbers are taken out, nothing says who asked, and each question goes after 90 days." />
      <Panel>
        {error ? <p className="error" role="alert">We couldn’t open the questions just now. Check your connection and try again.</p>
          : !list ? <p role="status">One moment…</p>
          : !list.length ? <Empty title="No questions waiting" text="When a teacher asks something with no answer, it appears here." />
          : list.map((q) => <Setting key={q.id} title={q.question} about={`Asked ${plural(q.count, 'time')}, last ${ago(q.last)}`} />)}
      </Panel>
    </div>
  );
}
