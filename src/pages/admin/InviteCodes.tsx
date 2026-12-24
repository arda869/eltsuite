import { copyText } from '../../lib/copyText';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../lib/auth';
import { ask } from '../../lib/ask';
import { Chevron } from '../../components/Chevron';
import { Select } from '../../components/Select';
import { limitMessage, orgHasRoom, PLANS, type Org } from '../../lib/admin';
import { codeLink, codeState, deleteCode, makeCode, resendCode, setCodeOff, updateCodeAccess, useCodes, type InviteAccess, type InviteCode } from '../../lib/codes';
import { Empty, PageHead, Panel, Setting, Switch, ago, dateStr, useNote } from './ui';
import { setSignUpOpen, useSignUp } from '../../lib/signup';
import { deleteInvitationRequest, inviteFromRequest, useInvitationRequests, type InvitationRequest } from '../../lib/invitationRequests';

// Invitation codes: ELT Suite is open by invitation for now. A new teacher types a code in on the
// sign-in page ("I have an invitation") to make their account. Super admins make codes for anyone
// or for an organisation; an organisation's admins, for their organisation only (and not past its
// limit of teachers). A code can be for one email (it is emailed there), used a set number of
// times, and last a set time.

const LASTS: { v: string; label: string }[] = [
  { v: '7', label: '7 days' },
  { v: '30', label: '30 days' },
  { v: '90', label: '90 days' },
  { v: '0', label: 'No end' },
];
const STATE: Record<ReturnType<typeof codeState>, string> = { open: 'Open', used: 'Used up', expired: 'Run out', off: 'Turned off' };

function InvitePermissions({ access, orgName, onChange }: {
  access: InviteAccess;
  orgName?: string;
  onChange: (access: InviteAccess) => void;
}) {
  return (
    <fieldset className="ic-access">
      <legend>Plan and access for the invited teacher</legend>
      {orgName ? <span className="hint">Inherits the plan from {orgName}.</span> : (
        <Select
          value={access.plan ?? 'free'}
          options={PLANS.filter(p => p.k !== 'school').map(p => ({ v: p.k, label: p.label, hint: p.about }))}
          onChange={plan => onChange({ ...access, plan: plan === 'teacher' ? 'teacher' : 'free' })}
          label="Invitation plan"
        />
      )}
      <label><input type="checkbox" checked={!!access.aiAccess} onChange={e => onChange({ ...access, aiAccess: e.target.checked })} /> AI features</label>
      {!orgName && <label><input type="checkbox" checked={!!access.teacherTrainer} onChange={e => onChange({ ...access, teacherTrainer: e.target.checked })} /> Make teacher-training courses and enrol trainees</label>}
    </fieldset>
  );
}

export function InviteCodes({ org, orgs }: { org?: Org | null; orgs?: Org[] }) {
  const { user, profile } = useAuth();
  const superView = !org; // Super Admin: every code, for any organisation
  const list = useCodes(true, org?.id ?? null);
  const [access, setAccess] = useState<InviteAccess>({});
  const [editing, setEditing] = useState<{ code: string; access: InviteAccess } | null>(null);
  const [savingAccess, setSavingAccess] = useState(false);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [forOrg, setForOrg] = useState('');
  const [uses, setUses] = useState('1');
  const [days, setDays] = useState('30');
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState('');
  const [toast, say] = useNote();
  const signUp = useSignUp();
  const [params] = useSearchParams();
  const [opening, setOpening] = useState(false);
  const turnSignUp = async (v: boolean) => {
    if (v && !(await ask('Open sign-up? Anyone can then make a teacher account without an invitation, and the public pages say “Sign up free”. You can turn it off again at any time.', { ok: 'Open sign-up' }))) return;
    setOpening(true);
    try {
      await setSignUpOpen(v);
      say(v ? 'Sign-up is open' : 'Sign-up is by invitation again');
    } catch {
      say('We couldn’t change that just now. Check your connection and try again.');
    } finally {
      setOpening(false);
    }
  };
  const me = { uid: user?.uid ?? '', name: (profile?.role === 'teacher' ? profile.displayName : '') || user?.displayName || user?.email || 'An admin' };
  const target = org ?? orgs?.find((o) => o.id === forOrg) ?? null;
  const clean = email.trim().toLowerCase();
  const emailOk = !clean || /^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(clean);
  const n = Math.round(Number(uses));
  const usesOk = Number.isFinite(n) && n >= 1 && n <= 500;
  const full = !!target && !orgHasRoom(target, 'teachers');
  const make = async () => {
    if (!emailOk || !usesOk || busy || (full && !superView)) return;
    setBusy(true);
    try {
      const code = await makeCode({ org: target ? { id: target.id, name: target.name } : null, email: clean, name, maxUses: clean ? 1 : n, days: Number(days), me, ...(superView ? access : {}) });
      setMade(code);
      setEmail('');
      setName('');
      setAccess({});
      say(clean ? `Code ${code} made. We’ll usually email it to ${clean} within five minutes.` : `Code ${code} made.`);
    } catch {
      say(full ? limitMessage(target!, 'teachers', superView ? 'super' : 'admin') : 'We couldn’t make the code just now. Check your connection and try again.');
    }
    setBusy(false);
  };
  const copy = (text: string, what: string) =>
    void copyText(text).then(
      () => say(`${what} copied.`),
      () => say('We couldn’t copy it.'),
    );
  const remove = async (c: InviteCode) => {
    if (!(await ask(`Delete the code ${c.code}? Nobody can use it any more. Accounts already made with it stay. You can’t undo this.`, { ok: 'Delete code', danger: true }))) return;
    await deleteCode(c.code).then(() => say(`${c.code} is deleted.`), () => say('We couldn’t delete that just now. Check your connection and try again.'));
  };
  const toggle = (c: InviteCode) => void setCodeOff(c.code, !c.off).then(() => say(c.off ? `${c.code} is on again.` : `${c.code} is turned off.`), () => say('We couldn’t change that code just now. Check your connection and try again.'));
  // Teachers who asked for an invitation on the public homepage (super admins only).
  const requests = useInvitationRequests(superView);
  const [requestAccess, setRequestAccess] = useState<Record<string, InviteAccess>>({});
  const [sending, setSending] = useState('');
  const waiting = requests?.filter((r) => !r.invited) ?? [];
  const invited = requests?.filter((r) => r.invited) ?? [];
  const invite = async (r: InvitationRequest) => {
    setSending(r.id);
    try {
      const code = await inviteFromRequest(r, me, requestAccess[r.id]);
      say(`Code ${code} made for ${r.name}. We’ll usually email it to ${r.email} within five minutes.`);
    } catch {
      say('We couldn’t make the code just now. Check your connection and try again.');
    }
    setSending('');
  };
  const dismiss = async (r: InvitationRequest) => {
    if (!(await ask(`Delete the request from ${r.name}? They won’t hear from us about it. You can’t undo this.`, { ok: 'Delete request', danger: true }))) return;
    await deleteInvitationRequest(r.id).then(() => say('Request deleted.'), () => say('We couldn’t delete that just now. Check your connection and try again.'));
  };
  const requestRow = (r: InvitationRequest) => (
    <li key={r.id} className={'ic-row' + (r.invited ? ' closed' : '')}>
      <span className="ic-main">
        <b>{r.name}</b>
        <span className={'hq-tag' + (r.invited ? ' quiet' : '')}>{r.invited ? 'Invited' : 'Waiting'}</span>
      </span>
      <div className="ic-about">
        <span>{[r.email, r.place, r.teaches].filter(Boolean).join(' · ')}</span>
        {!r.invited && <InvitePermissions
          access={requestAccess[r.id] ?? {}}
          onChange={access => setRequestAccess(current => ({ ...current, [r.id]: access }))}
        />}
        {r.note && <span className="ic-used">“{r.note}”</span>}
        <span>{`asked ${ago(r.at)}`}{r.invited ? ` · code ${r.invited} sent${r.invitedBy ? ` by ${r.invitedBy}` : ''}${r.invitedAt ? `, ${ago(r.invitedAt)}` : ''}` : ''}</span>
      </div>
      <span className="hq-reg-acts">
        {!r.invited && (
          <button type="button" className="btn primary small-btn" disabled={!!sending} onClick={() => void invite(r)}>
            {sending === r.id ? 'Sending…' : 'Send invitation'}
          </button>
        )}
        <button type="button" className="btn small-btn" onClick={() => void dismiss(r)}>
          Delete
        </button>
      </span>
    </li>
  );
  const open = list?.filter((c) => codeState(c) === 'open') ?? [];
  const closed = list?.filter((c) => codeState(c) !== 'open') ?? [];
  const saveAccess = async (code: InviteCode, access: InviteAccess) => {
    setSavingAccess(true);
    try {
      await updateCodeAccess(code, access);
      setEditing(null);
      say('Invitation updated. The same code uses these settings.');
    } catch {
      say('We couldn’t update the invitation. Try again.');
    } finally {
      setSavingAccess(false);
    }
  };
  const row = (c: InviteCode) => {
    const st = codeState(c);
    const people = Object.values(c.usedBy ?? {});
    return (
      <li key={c.code} className={'ic-row' + (st !== 'open' ? ' closed' : '')}>
        <span className="ic-main">
          <code className="ic-code">{c.code}</code>
          <span className={'hq-tag' + (st === 'open' ? '' : ' quiet')}>{STATE[st]}</span>
        </span>
        <div className="ic-about">
          <span>
            {[c.email ? `for ${c.name ? `${c.name}, ` : ''}${c.email}` : c.name ? `for ${c.name}` : 'anyone with the code', superView ? (c.orgName ? `joins ${c.orgName}` : 'no organisation') : ''].filter(Boolean).join(' · ')}
          </span>
          <span>
            {superView && !c.org && (c.plan === 'teacher' ? 'Teacher plan · ' : 'Free plan · ')}
            {c.aiAccess && 'AI features · '}
            {c.teacherTrainer && 'Teacher training · '}
            {`used ${c.uses ?? 0} of ${c.maxUses}`}
            {c.expires ? ` · ${c.expires < Date.now() ? 'ran out' : 'until'} ${dateStr(c.expires)}` : ' · no end'}
            {c.email ? (c.mailed ? ` · emailed ${ago(c.mailed)}` : ' · email going out soon') : ''}
            {` · made by ${c.byName}, ${ago(c.at)}`}
          </span>
          {people.length > 0 && <span className="ic-used">Accounts made: {people.map((p) => p.name || p.email).join(', ')}</span>}
          {superView && st === 'open' && editing?.code === c.code && (
            <div className="ic-edit">
              <InvitePermissions access={editing.access} orgName={c.org ? c.orgName || 'their organisation' : undefined} onChange={access => setEditing({ code: c.code, access })} />
              <button type="button" className="btn primary small-btn" disabled={savingAccess} onClick={() => void saveAccess(c, editing.access)}>Save access</button>
              <button type="button" className="btn small-btn" disabled={savingAccess} onClick={() => setEditing(null)}>Cancel</button>
            </div>
          )}
        </div>
        <span className="hq-reg-acts">
          {st === 'open' && (
            <>
              {superView && editing?.code !== c.code && <button type="button" className="btn link small" disabled={savingAccess} onClick={() => setEditing({ code: c.code, access: { plan: c.plan, aiAccess: c.aiAccess, teacherTrainer: c.teacherTrainer } })}>Edit plan and access</button>}
              <button type="button" className="btn link small" onClick={() => copy(c.code, 'The code is')}>
                Copy code
              </button>
              <button type="button" className="btn link small" onClick={() => copy(codeLink(c.code), 'The link is')}>
                Copy link
              </button>
              {c.email && c.mailed ? (
                <button type="button" className="btn link small" onClick={() => void resendCode(c.code).then(() => say(`The email to ${c.email} is queued to send again.`))}>
                  Send again
                </button>
              ) : null}
            </>
          )}
          {(st === 'open' || st === 'off') && (
            <button type="button" className="btn small-btn" onClick={() => toggle(c)}>
              {c.off ? 'Turn on' : 'Turn off'}
            </button>
          )}
          <button type="button" className="btn small-btn" onClick={() => void remove(c)}>
            Delete
          </button>
        </span>
      </li>
    );
  };
  return (
    <div className="hq-page">
      <PageHead
        title="Invitation codes"
        lede={
          superView && signUp?.open
            ? 'Sign-up is open: anyone can make a teacher account. Codes still work, and a code for an organisation also makes the teacher one of its teachers.'
            : superView
            ? 'ELT Suite is open by invitation for now. A new teacher types a code in on the sign-in page (“I have an invitation”) to make their account. A code for an organisation also makes them one of its teachers.'
            : `New teachers type one of these codes in on the sign-in page (“I have an invitation”) to make their account and join ${org!.name}.`
        }
      />
      <Panel title="Make a code">
        <div className="ic-form">
          {superView && (
            <label className="ic-f">
              <span>Organisation</span>
              <Select value={forOrg} options={[{ v: '', label: 'None: a teacher on their own' }, ...(orgs ?? []).map((o) => ({ v: o.id, label: o.name }))]} onChange={setForOrg} label="Organisation" />
            </label>
          )}
          <label className="ic-f">
            <span>Only for this email (optional)</span>
            <input className="hq-in" type="email" autoComplete="off" autoFocus={superView && params.get('new') === '1'} placeholder="We email the code there" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="ic-f">
            <span>Their name (optional)</span>
            <input className="hq-in" autoComplete="off" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="ic-f small">
            <span>How many teachers</span>
            <input className="hq-in" type="number" min={1} max={500} value={clean ? '1' : uses} disabled={!!clean} onChange={(e) => setUses(e.target.value)} />
          </label>
          <label className="ic-f small">
            <span>Lasts</span>
            <Select value={days} options={LASTS} onChange={setDays} label="How long the code lasts" />
          </label>
        </div>
        {superView && <InvitePermissions access={access} orgName={target?.name} onChange={setAccess} />}
        {!emailOk && <span className="hint">Check the email.</span>}
        {!usesOk && <span className="hint">Choose from 1 to 500 teachers.</span>}
        {full && <span className="hint ic-full">{superView ? `${target!.name} is at its limit of teachers: nobody can join it with a code until you raise the limit in its Plan and limits.` : limitMessage(target!, 'teachers', 'admin')}</span>}
        <div className="ic-go">
          <button type="button" className="btn primary" disabled={!emailOk || !usesOk || busy || (full && !superView)} onClick={() => void make()}>
            {busy ? 'One moment…' : 'Make code'}
          </button>
          {made && (
            <span className="ic-made" role="status">
              <code className="ic-code big">{made}</code>
              <button type="button" className="btn link small" onClick={() => copy(made, 'The code is')}>
                Copy code
              </button>
              <button type="button" className="btn link small" onClick={() => copy(codeLink(made), 'The link is')}>
                Copy link
              </button>
            </span>
          )}
        </div>
      </Panel>
      {superView && (
        <Panel title={`Invitation requests${waiting.length ? ` (${waiting.length})` : ''}`}>
          {requests === null ? null : !waiting.length ? (
            <Empty title="No requests waiting" text="When a teacher asks for an invitation on the homepage, they appear here. Send an invitation and we email them a code for their address." />
          ) : (
            <ul className="hq-supers ic-list">{waiting.map(requestRow)}</ul>
          )}
          {invited.length > 0 && (
            <details className="ic-done">
              <summary>Already invited ({invited.length}) <Chevron /></summary>
              <ul className="hq-supers ic-list">{invited.map(requestRow)}</ul>
            </details>
          )}
        </Panel>
      )}
      <Panel title={`Open codes${open.length ? ` (${open.length})` : ''}`}>
        {list === null ? null : !open.length ? <Empty title="No open codes" text="Codes you make appear here until they’re used up, run out or turned off." /> : <ul className="hq-supers ic-list">{open.map(row)}</ul>}
      </Panel>
      {closed.length > 0 && (
        <Panel title={`Used, run out or turned off (${closed.length})`}>
          <ul className="hq-supers ic-list">{closed.map(row)}</ul>
        </Panel>
      )}
      {superView && (
        <Panel title="Sign-up">
          <Setting
            title="Open sign-up"
            about={signUp?.open ? `On${signUp.at?.toDate ? ` since ${dateStr(signUp.at.toDate().getTime())}` : ''}. Anyone can make a teacher account without an invitation.` : 'Off. New teachers need an invitation code or an organisation’s invitation.'}
          >
            <Switch on={!!signUp?.open} disabled={!signUp || opening} onChange={(v) => void turnSignUp(v)} label="Open sign-up" />
          </Setting>
        </Panel>
      )}
      {toast}
    </div>
  );
}
