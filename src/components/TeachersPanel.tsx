import { saidOr } from '../lib/saidOr';
import { useMyOrg } from '../lib/admin';
import { coversOf, daysWords } from '../lib/cover';
import { CoverTeachers } from './CoverTeachers';
import { NSelect } from './Select';
import { ask } from '../lib/ask';
import { useState } from 'react';
import { useAuth } from '../lib/auth';
import type { ClassDoc } from '../lib/classes';
import { cancelInvite, changeRole, inviteTeacher, keyEmail, removeCoTeacher, roleIn, type CoRole } from '../lib/coteach';

// Co-teachers and viewers for a class (shown in Class settings to the owner).
export function TeachersPanel({ c }: { c: ClassDoc }) {
  const { user } = useAuth();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<CoRole>('co');
  const [msg, setMsg] = useState('');
  const owner = roleIn(c, user?.uid) === 'owner';
  const cos = Object.entries(c.coTeachers ?? {});
  const invites = Object.entries(c.invites ?? {});
  const org = useMyOrg(), myOrg = org && c.org === org.id && c.status === 'active' ? org : null; // cover teachers come from the class's own organisation
  if (!owner) {
    return (
      <div className="field">
        <span>Teachers</span>
        <span className="hint">
          {cos.length || coversOf(c).length ? [...cos.map(([, t]) => `${t.name} (${t.role === 'co' ? 'co-teacher' : 'viewer'})`), ...coversOf(c).map(([, x]) => `${x.name} (cover teacher, ${daysWords(x.first, x.last)})`)].join(' · ') : 'Only the class owner can invite other teachers.'}
        </span>
      </div>
    );
  }
  const invite = async () => {
    setMsg('');
    try {
      await inviteTeacher(c, email, role, (user?.displayName || 'The class owner').split(' ')[0]);
      setEmail('');
      setMsg('Invitation sent. They’ll see it on their Classes page when they sign in with that email address.');
    } catch (e) {
      setMsg(saidOr(e));
    }
  };
  return (
    <>
    <div className="field">
      <span>Teachers</span>
      <span className="hint">A co-teacher can do everything you can, including teaching live. A viewer can only look, so it suits an observer.{myOrg ? ' A cover teacher teaches the class for a few days, while you’re away.' : ' For a substitute teacher, choose co-teacher.'}</span>
      {cos.length > 0 && (
        <ul className="tp-list">
          {cos.map(([uid, t]) => (
            <li key={uid}>
              <span>
                <strong>{t.name}</strong>
              </span>
              <span style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <NSelect value={t.role} onChange={(e) => changeRole(c, uid, e.target.value as CoRole)} aria-label={`Access for ${t.name}`}>
                  <option value="co">Co-teacher</option>
                  <option value="viewer">Viewer</option>
                </NSelect>
                <button type="button" className="btn link small" onClick={() => void ask(`Remove ${t.name} from this class? They won’t be able to open the class or its chats, or read their own chats with its learners. You can add them again later.`, { ok: 'Remove teacher' }).then((ok) => { if (ok) removeCoTeacher(c, uid); })}>
                  Remove
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {invites.length > 0 && (
        <ul className="tp-list">
          {invites.map(([k, inv]) => (
            <li key={k}>
              <span>
                {keyEmail(k)} <span className="hint">· invited as {inv.role === 'co' ? 'co-teacher' : 'viewer'}, waiting</span>
              </span>
              <button type="button" className="btn link small" onClick={() => cancelInvite(c, keyEmail(k))}>
                Cancel
              </button>
            </li>
          ))}
        </ul>
      )}
      <span className="tp-invite">
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="teacher@example.com" aria-label="Email to invite" onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), invite())} />
        <NSelect value={role} onChange={(e) => setRole(e.target.value as CoRole)} aria-label="Access">
          <option value="co">Co-teacher</option>
          <option value="viewer">Viewer</option>
        </NSelect>
        <button type="button" className="btn small-btn" disabled={!email.trim()} onClick={invite}>
          Invite
        </button>
      </span>
      {msg && <span className="hint">{msg}</span>}
    </div>
    {myOrg && <CoverTeachers c={c} org={myOrg} />}
    </>
  );
}
