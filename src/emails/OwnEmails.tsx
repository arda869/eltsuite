import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { collection, onSnapshot } from 'firebase/firestore';
import { saysPlan, type OwnEmail } from '../../functions/emails/own-def.js';
import { askText } from '../lib/ask';
import { db } from '../lib/firebase';
import { Panel, plural } from '../pages/admin/ui';
import { own, saidBy, STATE } from './ownCalls';

/** Super Admin → Emails: the emails the owner makes. Each opens on its own page (OwnEmail.tsx). */
export function OwnEmails() {
  const [list, setList] = useState<(OwnEmail & { id: string })[] | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState(false), navigate = useNavigate();
  useEffect(() => {
    void own({ do: 'open' }).catch(() => {}); // the examples, the first time
    return onSnapshot(collection(db, 'ownEmails'), (s) => setList(s.docs.map((d) => ({ id: d.id, ...(d.data() as OwnEmail) })).filter((e) => e.state !== 'deleting').sort((a, b) => Number(b.state === 'on') - Number(a.state === 'on') || (b.madeAt ?? 0) - (a.madeAt ?? 0) || a.id.localeCompare(b.id))), () => setError('We couldn’t open your emails. Check your connection and open the page again.'));
  }, []);
  const make = async () => { const name = await askText('What is this email called? Only super admins see this name.', '', { ok: 'Make the email', check: (v) => (v.trim() ? '' : 'Give the email a name.') }); if (!name?.trim()) return; setBusy(true); setError(''); try { navigate(`/admin/own-email/${(await own<{ id: string }>({ do: 'make', name })).id}`); } catch (e) { setError(saidBy(e, 'We couldn’t make the email. Check your connection and try again.')); setBusy(false); } };
  return (
    <Panel title="Your emails" className="em-own" action={<button type="button" className="btn primary" disabled={busy} onClick={() => void make()}>Make an email</button>}>
      {error && <p className="error" role="alert">{error}</p>}
      {list && !list.length && <p className="em-noown">No emails yet. Make one to write to teachers: everyone, or only those your filters choose.</p>}
      <ul>{(list ?? []).map((e) => <li key={e.id}><Link to={`/admin/own-email/${e.id}`}>
        <span><b>{e.name}</b><span>{saysPlan(e.plan)[0]}{e.plan.steps.length > 1 ? `. ${e.plan.steps.length} emails` : ''}</span></span>
        <em className={e.state === 'on' ? '' : 'is-first is-kept'}>{STATE[e.state]}{e.counts.sent ? `, ${plural(e.counts.sent, 'email')} sent` : ''}</em>
      </Link></li>)}</ul>
    </Panel>
  );
}
