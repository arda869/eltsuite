import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ShareOut } from '../../components/ShareOut';
import { UiIcon } from '../../components/UiIcon';
import type { Org } from '../../lib/admin';
import { usePhone } from '../../lib/useMedia';
import { ask } from '../../lib/ask';
import { colleagueLink, dropLink, makeColleagueLink } from '../../lib/sharing';
import { when } from './book';

// "Made 3 days ago", "Made today", "Made on 12 Oct".
const made = (t: number) => {
  const w = when(t);
  return 'Made ' + (/^(Today|Yesterday|\d+ days ago)$/.test(w) ? w.toLowerCase() : 'on ' + w);
};

// Inviting a colleague: a link they open to say yes.
export function Invite({ uid, me, org, links, admin }: { uid: string; me: { name: string; email: string }; org: Org | null; links: { id: string; at: number }[]; admin: boolean }) {
  const phone = usePhone();
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState('');
  const [err, setErr] = useState('');
  const copy = (t: string) =>
    void navigator.clipboard
      ?.writeText(colleagueLink(t, me.name))
      .then(() => (setCopied(t), window.setTimeout(() => setCopied(''), 1800)))
      .catch(() => {});
  const end = async (t: string) => {
    if (!(await ask('Turn off this link? Nobody else will be able to join.', { ok: 'End link', cancel: 'Keep it' }))) return;
    setErr('');
    try { await dropLink(t); } catch { setErr('We couldn’t turn off the link. Check your connection and try again.'); }
  };
  const make = async () => {
    setBusy(true);
    setErr('');
    try {
      copy(await makeColleagueLink({ uid, ...me }));
    } catch {
      setErr('We couldn’t make the link. Try again.');
    } finally {
      setBusy(false);
    }
  };
  if (org?.outside === 'org')
    return (
      <div className="pp-invite">
        <p className="hint">{org.name} only allows colleagues from inside the organisation. Everyone in {org.name} is already here.</p>
        {admin && <AdminNote org={org} />}
      </div>
    );
  const [fresh, ...older] = links;
  const steps = (
    <ol className="pp-steps">
      <li>
        <b>Make a link</b>
        <span className="hint">You can send the same link to more than one colleague.</span>
      </li>
      <li>
        <b>Send the link</b>
        <span className="hint">By email or in any other chat app.</span>
      </li>
      <li>
        <b>They say yes</b>
        <span className="hint">When they accept, you can share files, message and call each other. Nobody can find you by searching.</span>
      </li>
    </ol>
  );
  // A phone's own way to send a link, where its browser has one: the link comes first there, and what happens next below.
  const sends = phone && typeof navigator.share === 'function';
  return (
    <div className="pp-invite">
      {!phone && steps}
      {fresh ? (
        <div className="pp-inv-link">
          <input readOnly value={colleagueLink(fresh.id, me.name)} aria-label="Invitation link" onFocus={(e) => e.target.select()} />
          {sends && <ShareOut className="btn primary" label="Share the link" link={colleagueLink(fresh.id, me.name)} title="ELT Suite" />}
          <button type="button" className={'btn' + (sends ? '' : ' primary')} onClick={() => copy(fresh.id)}>
            {copied === fresh.id ? 'Copied' : 'Copy link'}
          </button>
          <button type="button" className="btn" onClick={() => void end(fresh.id)} data-tip="The link expires">
            End link
          </button>
        </div>
      ) : (
        <button type="button" className="btn primary pp-make" disabled={busy} onClick={() => void make()}>
          <UiIcon name="link" size={15} />
          {busy ? 'Making a link…' : 'Make an invitation link'}
        </button>
      )}
      {fresh && (
        <span className="hint pp-inv-note">
          {made(fresh.at)}.{' '}
          <button type="button" className="btn link small" disabled={busy} onClick={() => void make()}>
            Make another link
          </button>
        </span>
      )}
      {err && <span className="error">{err}</span>}
      {phone && steps}
      {!!older.length && (
        <div className="pp-older">
          <span className="pp-k">Older links that still work · {older.length}</span>
          <ul>
            {older.map((l) => (
              <li key={l.id}>
                <span className="hint">{made(l.at)}</span>
                <button type="button" className="btn link small" onClick={() => copy(l.id)}>
                  {copied === l.id ? 'Copied' : 'Copy'}
                </button>
                <button type="button" className="btn link small" onClick={() => void end(l.id)}>
                  End
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {admin && org && <AdminNote org={org} />}
    </div>
  );
}
function AdminNote({ org }: { org: Org }) {
  return (
    <p className="hint pp-admin-note">
      To add teachers to {org.name}, use <Link to="/org-admin">Organisation admin</Link>. They become everyone’s colleagues.
    </p>
  );
}

// The invitation, in the middle of the page.
export function InvitePane(props: Parameters<typeof Invite>[0] & { onBack: () => void }) {
  const { onBack, ...rest } = props;
  return (
    <article className="pp-invite-pane" aria-labelledby="pp-inv-h">
      <button type="button" className="pp-back" onClick={onBack}>
        <UiIcon name="prev" size={18} />
        People
      </button>
      <header className="pp-inv-head">
        <h2 id="pp-inv-h">Invite a colleague</h2>
        <p>Teachers from other schools can join you with a link.</p>
      </header>
      <Invite {...rest} />
    </article>
  );
}
