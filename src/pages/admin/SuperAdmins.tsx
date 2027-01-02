import { useState } from 'react';
import { useAuth } from '../../lib/auth';
import { ask } from '../../lib/ask';
import { addSuperAdmin, removeSuperAdmin, useSuperAdmins } from '../../lib/admin';
import { OWNER_EMAIL } from '../../lib/phonAudio';
import { askMakeSuper } from './superAsk';
import type { SuperData } from './types';
import { Empty, PageHead, Panel, Who, ago, useNote } from './ui';

// Who runs ELT Suite: the owner, always, and the accounts a super admin has made super admins.
// A super admin can do everything the owner can here, including making and removing others.
export function SuperAdmins({ d }: { d: SuperData }) {
  const { user, profile } = useAuth();
  const list = useSuperAdmins(true);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [toast, say] = useNote();
  const me = { uid: user?.uid ?? '', name: (profile?.role === 'teacher' ? profile.displayName : '') || user?.displayName || user?.email || 'A super admin' };
  const clean = email.trim().toLowerCase();
  const valid = /^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(clean);
  // Whose address it is. Somebody has to have an account first, so a wrong letter never gives everything away.
  const teacherOf = (e: string) => d.teachers.find((t) => (t.email ?? '').trim().toLowerCase() === e), found = valid ? teacherOf(clean) : undefined;
  const schoolOf = (uid?: string) => d.orgs.find((o) => !!uid && o.id === d.accounts[uid]?.org)?.name ?? '';
  const nobody = valid && !found && !d.loading;
  const already = clean === OWNER_EMAIL || !!list?.some((s) => s.email === clean);
  const add = async () => {
    if (!found || already || busy) return;
    if (!(await askMakeSuper({ name: found.name, email: clean }, schoolOf(found.uid)))) return;
    setBusy(true);
    try {
      await addSuperAdmin(clean, found.name ?? '', me);
      setEmail('');
      say(`${found.name || clean} is a super admin. They see Super Admin the next time they open ELT Suite.`);
    } catch {
      say('We couldn’t add this super admin. Check your connection and try again.');
    }
    setBusy(false);
  };
  const remove = async (e: string) => {
    const who = teacherOf(e)?.name || list?.find((s) => s.email === e)?.name || e;
    if (!(await ask(e === user?.email?.toLowerCase() ? 'Stop being a super admin yourself? You’ll lose Super Admin straight away.' : `Stop ${who} being a super admin?`, { ok: 'Remove', danger: true }))) return;
    await removeSuperAdmin(e).then(() => say(`${who} is no longer a super admin.`), () => say('We couldn’t remove this super admin. Check your connection and try again.'));
  };
  return (
    <div className="hq-page">
      <PageHead title="Super admins" lede="The people who run ELT Suite. They can see and change everything here, and add other super admins. They sign in with this email, which must be verified (Google, or a confirmed email)." />
      <Panel title="Make someone a super admin">
        <div className="hq-addrow">
          <input className="hq-in" name="email" type="email" autoComplete="off" placeholder="Their email" aria-label="Their email" value={email} onChange={(e) => setEmail(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void add()} />
          <button type="button" className="btn primary" disabled={!found || already || busy} onClick={() => void add()}>
            Add
          </button>
        </div>
        {clean && already ? <span className="hint" role="status">They’re already a super admin.</span>
          : found ? <span className="hint" role="status">{[found.name || clean, schoolOf(found.uid)].filter(Boolean).join(', ')}</span>
          : nobody && <span className="hint" role="status">Nobody on ELT Suite has this email. Check the spelling. If they’re new, they make an account first.</span>}
      </Panel>
      <Panel title="Super admins">
        <ul className="hq-supers">
          <li>
            <Who name="The owner of ELT Suite" sub={OWNER_EMAIL} />
            <span className="hq-tag quiet">Always</span>
          </li>
          {list === null ? null : !list.length ? (
            <li>
              <Empty title="Nobody else yet" text="Add someone above to help run ELT Suite." />
            </li>
          ) : (
            list.map((s) => [s, s.name || teacherOf(s.email)?.name || ''] as const).map(([s, name]) => (
              <li key={s.email}>
                <Who name={name || s.email} sub={[name ? s.email : '', s.byName ? `added by ${s.byName}${s.at ? ', ' + ago(s.at) : ''}` : ''].filter(Boolean).join(' · ')} />
                <button type="button" className="btn small-btn" onClick={() => void remove(s.email)}>
                  Remove
                </button>
              </li>
            ))
          )}
        </ul>
      </Panel>
      {toast}
    </div>
  );
}
