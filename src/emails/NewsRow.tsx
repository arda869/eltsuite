import { useEffect, useState, type ReactNode } from 'react';
import { doc, onSnapshot, updateDoc } from 'firebase/firestore';
import { wantsNews } from '../../functions/emails/news-default.js';
import { db } from '../lib/firebase';

/** Settings: whether this teacher gets the emails with news and tips (functions/emails/news-default.js). What they choose is kept with the time. */
export function NewsRow({ uid, Row, Toggle }: { uid: string; Row: (p: { title: string; hint?: string; children: ReactNode }) => ReactNode; Toggle: (p: { label: string; on: boolean; onChange: (v: boolean) => void }) => ReactNode }) {
  const [on, setOn] = useState<boolean | null>(null), [failed, setFailed] = useState(false), me = doc(db, 'users', uid);
  useEffect(() => onSnapshot(me, (s) => setOn(wantsNews(s.data())), () => {}), [uid]); // eslint-disable-line react-hooks/exhaustive-deps
  const choose = (v: boolean) => { setOn(v); setFailed(false); void updateDoc(me, { news: { on: v, at: Date.now(), from: 'settings' } }).catch(() => { setOn(!v); setFailed(true); }); };
  return (
    <Row title="ELT Suite news and tips" hint={failed ? 'We couldn’t save that just now. Check your connection and try again.' : 'Now and then, an email with news or a tip that fits how you use ELT Suite. Emails you need, such as sign-in links and invitations, come either way'}>
      {on !== null && <Toggle label="ELT Suite news and tips" on={on} onChange={choose} />}
    </Row>
  );
}
