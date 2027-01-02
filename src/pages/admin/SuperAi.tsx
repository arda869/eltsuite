import { AiUsage } from './AiUsage';
import { AiWeekSettings } from './AiWeek';
import { useEffect, useState } from 'react';
import { collection, doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useAuth } from '../../lib/auth';
import type { Account, Teacher } from '../../lib/admin';
import { aiByHand, aiGrant, hasAi, planGivesAi, type AiGrant } from '../../../functions/ai/access.js';
import { Empty, PageHead, Panel, Switch, Who } from './ui';

/** Where a teacher's access comes from, when it isn't their plan. */
export const aiByHandWords = (grant: AiGrant | undefined, a: Account | undefined) => { const hand = aiByHand(grant); return hand === null || hand === planGivesAi(a) ? '' : hand ? 'Turned on by hand. It stays on when the plan changes.' : 'Turned off by hand. Their plan has AI.'; };

/** One teacher's access to the lesson assistant: here and in the teacher's panel. */
export function AiAccess({ t, a, grant, onSaid }: { t: Teacher; a: Account | undefined; grant: AiGrant | undefined; onSaid: (note: string, error?: boolean) => void }) {
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const change = async (enabled: boolean) => {
    if (!user || busy) return;
    setBusy(true); onSaid('');
    try {
      await setDoc(doc(db, 'aiPilot', t.uid), { ...aiGrant(enabled, a), updatedBy: user.uid, updatedAt: serverTimestamp() });
      onSaid(`AI access turned ${enabled ? 'on' : 'off'} for ${t.name || t.email}.`);
    } catch { onSaid('We couldn’t change this setting. Check your connection and try again.', true); }
    finally { setBusy(false); }
  };
  return <Switch on={hasAi(grant, a)} disabled={busy} onChange={(v) => void change(v)} label={`AI access for ${t.email}`} />;
}

export function SuperAi({ teachers, accounts, loading, who }: { teachers: Teacher[]; accounts: Record<string, Account>; loading: boolean; who?: string }) {
  const [grants, setGrants] = useState<Record<string, AiGrant> | null>(null);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [search, setSearch] = useState('');
  useEffect(() => onSnapshot(collection(db, 'aiPilot'), snapshot => {
    setGrants(Object.fromEntries(snapshot.docs.map(d => [d.id, d.data() as AiGrant])));
    setError('');
  }, () => { setGrants(null); setError('We couldn’t load the access settings. Refresh the page to try again.'); }), []);
  const visible = teachers.filter(t => `${t.name} ${t.email}`.toLowerCase().includes(search.trim().toLowerCase()));
  return <div className="hq-page">
    <PageHead title="AI usage and access" lede="Set each teacher’s AI allowances and choose who can use the lesson assistant." />
    <AiWeekSettings />
    <AiUsage who={who} />
    <Panel title="Lesson assistant access and budget">
      <p>Teachers with access share the monthly limit for all teachers together (above). When it’s used up, the assistant stops until next month, but they can still open saved plans. Super admins have no limit, and their use is counted separately.</p>
      <p className="hint">The plans with AI turn it on by themselves. If you turn access off, teachers can’t ask for anything new. A request that has already started may finish.</p>
    </Panel>
    <Panel title="Teacher access">
      <input className="hq-in" type="search" aria-label="Find a teacher" placeholder="Search by name or email" value={search} onChange={e => setSearch(e.target.value)} />
      {error && <p role="alert">{error}</p>}
      <p role="status">{note}</p>
      {loading || grants === null ? <p>{error ? 'We couldn’t load who has access. Reload the page to try again.' : 'One moment…'}</p> : !visible.length ? <Empty title="No matching teachers" text="Try a different name or email." /> :
        <ul className="hq-supers">{visible.map(t => <li key={t.uid}>
          <Who name={t.name || t.email} sub={[t.email, aiByHandWords(grants[t.uid], accounts[t.uid])].filter(Boolean).join(' · ')} />
          <AiAccess t={t} a={accounts[t.uid]} grant={grants[t.uid]} onSaid={(m, bad) => { setError(bad ? m : ''); setNote(bad ? '' : m); }} />
        </li>)}</ul>}
    </Panel>
  </div>;
}
