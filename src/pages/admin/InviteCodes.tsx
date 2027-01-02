import { AI_PLANS } from '../../../functions/ai/access.js';
import { copyText } from '../../lib/copyText';
import { useState, type ReactNode } from 'react';
import { Window } from '../../components/Window';
import { MoreButton } from '../../components/MoreButton';
import { UiIcon } from '../../components/UiIcon';
import type { MenuItem } from '../../components/ContextMenu';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../lib/auth';
import { ask } from '../../lib/ask';
import { Chevron } from '../../components/Chevron';
import { Select } from '../../components/Select';
import { limitMessage, orgHasRoom, orgLimit, orgUsed, planOf, TEACHER_PLANS, type Org } from '../../lib/admin';
import { codeLink, codeState, deleteCode, makeCode, resendCode, setCodeOff, updateCodeAccess, useCodes, useCodeUses, type InviteAccess, type InviteCode } from '../../lib/codes';
import { Empty, PageHead, Panel, Setting, Switch, ago, dateStr, plural, useNote } from './ui';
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

function InvitePermissions({ access, orgName, onChange }: {
  access: InviteAccess;
  orgName?: string;
  onChange: (access: InviteAccess) => void;
}) {
  const inPlan = !orgName && AI_PLANS.includes(access.plan ?? '');
  return (
    <fieldset className="ic-access">
      <legend>Plan and access</legend>
      {orgName ? <span className="hint">{orgName} sets their plan.</span> : (
        <Select
          value={access.plan ?? 'free'}
          options={TEACHER_PLANS.map(p => ({ v: p.k as InviteAccess['plan'] & string, label: p.label, hint: p.about }))}
          onChange={plan => onChange({ ...access, plan, ...(AI_PLANS.includes(plan ?? '') ? { aiAccess: false } : {}) })}
          label="Invitation plan"
        />
      )}
      <label><input type="checkbox" checked={inPlan || !!access.aiAccess} disabled={inPlan} onChange={e => onChange({ ...access, aiAccess: e.target.checked })} /> AI features{inPlan ? ', in their plan' : ''}</label>
      {!orgName && <label><input type="checkbox" checked={!!access.teacherTrainer} onChange={e => onChange({ ...access, teacherTrainer: e.target.checked })} /> Can make teacher training classes</label>}
    </fieldset>
  );
}

export function InviteCodes({ org, orgs, way, making: makingNow = false, onMaking }: { org?: Org | null; orgs?: Org[]; way?: ReactNode; making?: boolean; onMaking?: (v: boolean) => void }) {
  const { user, profile } = useAuth();
  const superView = !org; // Super Admin: every code, for any organisation
  const list = useCodes(true, org?.id ?? null);
  const codeUses = useCodeUses(true, org?.id ?? null);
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
  const [mine, setMine] = useState(params.get('new') === '1');
  const making = makingNow || mine;
  const setMaking = (v: boolean) => { setMine(v); onMaking?.(v); if (v) setMade(''); };
  const [giving, setGiving] = useState<InvitationRequest | null>(null);
  const turnSignUp = async (v: boolean) => {
    if (v && !(await ask('Open sign-up? Anyone can then make a teacher account without an invitation, and the public pages say “Sign up free”. You can turn it off again at any time.', { ok: 'Open sign-up' }))) return;
    setOpening(true);
    try {
      await setSignUpOpen(v);
      say(v ? 'Sign-up is open' : 'Sign-up is by invitation again');
    } catch {
      say('We couldn’t change this setting. Check your connection and try again.');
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
  const most = orgLimit(target, 'teachers'), room = target && most !== null ? most - orgUsed(target, 'teachers') : Infinity;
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
      say(full ? limitMessage(target!, 'teachers', superView ? 'super' : 'admin') : 'We couldn’t make the code. Check your connection and try again.');
    }
    setBusy(false);
  };
  const copy = (text: string, what: string) =>
    void copyText(text).then(
      () => say(`${what} copied.`),
      () => say('We couldn’t copy it.'),
    );
  const remove = async (c: InviteCode) => {
    if (!(await ask(`Delete the code ${c.code}? Nobody can use it any more, but accounts already made with it stay. You can’t undo this.`, { ok: 'Delete code', danger: true }))) return;
    await deleteCode(c).then(() => say(`${c.code} is deleted.`), () => say('We couldn’t delete the code. Check your connection and try again.'));
  };
  const toggle = (c: InviteCode) => void setCodeOff(c.code, !c.off).then(() => say(c.off ? `${c.code} is on again.` : `${c.code} is turned off.`), () => say('We couldn’t change that code. Check your connection and try again.'));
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
      say('We couldn’t make the code. Check your connection and try again.');
    }
    setSending('');
  };
  const dismiss = async (r: InvitationRequest) => {
    if (!(await ask(`Delete the request from ${r.name}? We won’t email them. You can’t undo this.`, { ok: 'Delete request', danger: true }))) return;
    await deleteInvitationRequest(r.id).then(() => say('Request deleted.'), () => say('We couldn’t delete the request. Check your connection and try again.'));
  };
  const requestRow = (r: InvitationRequest) => (
    <li key={r.id} className="ic-req">
      <span>
        <b className="ic-t">{r.name}</b>
        <span className="ic-s">{[r.email, r.place, r.teaches].filter(Boolean).join(' · ')}</span>
        {r.note && <span className="ic-s">“{r.note}”</span>}
      </span>
      <span className="ic-s">{r.invited ? `Invited ${r.invitedAt ? ago(r.invitedAt) : ''}` : `Asked ${ago(r.at)}`}</span>
      {!r.invited && <button type="button" className="btn small-btn" disabled={!!sending} onClick={() => void invite(r)}>{sending === r.id ? 'Sending…' : 'Send invitation'}</button>}
      <MoreButton label={`More for ${r.name}`} items={() => [...(r.invited ? [] : [{ label: 'Choose plan and access…', onClick: () => setGiving(r) } as MenuItem, 'sep' as const]), { label: 'Delete the request', danger: true, onClick: () => void dismiss(r) }]} />
    </li>
  );
  const open = list?.filter((c) => codeState(c) === 'open') ?? [];
  const closed = list?.filter((c) => codeState(c) !== 'open') ?? [];
  const saveAccess = async (code: InviteCode, access: InviteAccess) => {
    setSavingAccess(true);
    try {
      await updateCodeAccess(code, access);
      setEditing(null);
      say('Invitation updated. The code is the same.');
    } catch {
      say('We couldn’t update the invitation. Try again.');
    } finally {
      setSavingAccess(false);
    }
  };
  const table = (codes: InviteCode[]) => (
    <div className="hq-table-wrap ic-table">
      <table className="hq-table">
        <thead><tr><th>Code</th><th>Teacher</th><th>Used</th><th>Until</th><th><span className="hq-sr">Actions</span></th></tr></thead>
        <tbody>
          {codes.map((c) => {
            const st = codeState(c), people = Object.entries(c.usedBy ?? {}).map(([uid, old]) => { const x = codeUses.find((u) => u.code === c.code && u.uid === uid) ?? old; return x.name || x.email || ''; }).filter(Boolean);
            const gives = [superView && c.orgName ? `Joins ${c.orgName}` : '', superView && !c.org ? `${planOf(c.plan).label} plan` : '', c.aiAccess ? 'AI features' : '', c.teacherTrainer ? 'Teacher training' : ''].filter(Boolean).join(' · ');
            return (
              <tr key={c.code} className="still">
                <td data-label="Code"><code className="ic-code">{c.code}</code></td>
                <td data-label="Teacher"><span className="ic-t">{c.name || c.email || 'Anyone with the code'}</span>{(gives || (c.name && c.email)) && <span className="ic-s">{[c.name ? c.email : '', gives].filter(Boolean).join(' · ')}</span>}</td>
                <td data-label="Used"><span className="ic-t">{`${c.uses ?? 0} of ${c.maxUses}`}</span>{people.length > 0 && <span className="ic-s">{new Intl.ListFormat('en-GB').format(people.length > 2 ? [people[0], plural(people.length - 1, 'other')] : people)}</span>}</td>
                <td data-label="Until"><span className="ic-t">{st === 'off' ? 'Turned off' : st === 'used' ? 'Used up' : c.expires ? dateStr(c.expires) : 'No end'}</span>{st === 'expired' && <span className="ic-s">Expired</span>}</td>
                <td className="hq-acts" data-label="">
                  {st === 'open' && <button type="button" className="btn small-btn" onClick={() => copy(codeLink(c.code), 'The link is')}>Copy link</button>}{' '}
                  <MoreButton label={`More for ${c.code}`} items={() => [
                    ...(st === 'open' ? [{ label: 'Copy the code', onClick: () => copy(c.code, 'The code is') }, ...(superView ? [{ label: 'Change plan and access…', onClick: () => setEditing({ code: c.code, access: { plan: c.plan, aiAccess: c.aiAccess, teacherTrainer: c.teacherTrainer } }) }] : []), ...(c.email && c.mailed ? [{ label: 'Send the email again', onClick: () => void resendCode(c.code).then(() => say(`The email to ${c.email} will be sent again soon.`)) }] : [])] as MenuItem[] : []),
                    ...(st === 'open' || st === 'off' ? [{ label: c.off ? 'Turn on' : 'Turn off', onClick: () => toggle(c) } as MenuItem] : []),
                    ...(st === 'open' || st === 'off' ? ['sep' as const] : []),
                    { label: 'Delete the code', danger: true, onClick: () => void remove(c) },
                  ]} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
  const edited = editing && list?.find((c) => c.code === editing.code);
  const makeButton = <button type="button" className={'btn' + (superView || !open.length ? ' primary' : '')} onClick={() => setMaking(true)}><UiIcon name="plus" size={15} /> Make a code</button>;
  const body = (
    <>
      {superView && (requests === null || requests.length > 0) && (
        <Panel title="Asking for an invitation">
          {!waiting.length ? <p>Nobody is waiting.</p> : <ul className="ic-reqs">{waiting.map(requestRow)}</ul>}
          {invited.length > 0 && <details className="ic-done"><summary>Already invited ({invited.length}) <Chevron /></summary><ul className="ic-reqs">{invited.map(requestRow)}</ul></details>}
        </Panel>
      )}
      {list === null ? null : !open.length ? <Empty title="No open codes" text={superView ? 'Make a code and send the link to a teacher.' : 'Good for a staff meeting: everyone can use the same code.'} action={superView ? undefined : makeButton} /> : table(open)}
      {closed.length > 0 && <details className="ic-done"><summary>Used, expired or turned off ({closed.length}) <Chevron /></summary>{table(closed)}</details>}
      {superView && (
        <Panel>
          <Setting title="Let anyone sign up" about={signUp?.open ? `On${signUp.at?.toDate ? ` since ${dateStr(signUp.at.toDate().getTime())}` : ''}. Anyone can make a teacher account without an invitation.` : 'Off. New teachers need an invitation.'}>
            <Switch on={!!signUp?.open} disabled={!signUp || opening} onChange={(v) => void turnSignUp(v)} label="Let anyone sign up" />
          </Setting>
        </Panel>
      )}
      {making && (
        <Window title={made ? 'Your code is ready' : 'Make a code'} size="sm" steady onClose={() => setMaking(false)} actions={made ? (
          <><button type="button" className="btn" onClick={() => copy(made, 'The code is')}>Copy the code</button><button type="button" className="btn primary" onClick={() => copy(codeLink(made), 'The link is')}>Copy the link</button></>
        ) : (
          <><button type="button" className="btn" onClick={() => setMaking(false)}>Cancel</button><button type="button" className="btn primary" disabled={!emailOk || !usesOk || busy || (full && !superView)} onClick={() => void make()}>{busy ? 'One moment…' : 'Make the code'}</button></>
        )}>
          {made ? (
            <div className="ic-new" role="status"><code>{made}</code><p>{clean ? '' : 'Teachers choose “I have an invitation” on the sign-in page and type the code. The link fills it in for them.'}</p></div>
          ) : (
            <div className="ic-win">
              {superView && <label className="ic-f"><span>Organisation</span><Select value={forOrg} options={[{ v: '', label: 'None: an independent teacher' }, ...(orgs ?? []).map((o) => ({ v: o.id, label: o.name }))]} onChange={setForOrg} label="Organisation" /></label>}
              <div className="ic-2">
                <label className="ic-f"><span>For how many teachers</span><input className="hq-in" type="number" min={1} max={500} value={clean ? '1' : uses} disabled={!!clean} onChange={(e) => setUses(e.target.value)} /></label>
                <label className="ic-f"><span>Lasts</span><Select value={days} options={LASTS} onChange={setDays} label="How long the code lasts" /></label>
              </div>
              {!usesOk ? <span className="hint" role="status">Choose from 1 to 500 teachers.</span> : room > 0 && n > room && <span className="hint" role="status">{target!.name} has room for {plural(room, 'more teacher')}. The others can’t join until {superView ? 'you raise the limit in its Plan and limits' : 'ELT Suite raises the limit'}.</span>}
              {superView && <label className="ic-f"><span>Email it to (optional)</span><input className="hq-in" type="email" autoComplete="off" placeholder="name@school.example" value={email} onChange={(e) => setEmail(e.target.value)} /></label>}
              {!emailOk && <span className="hint" role="status">Check the email.</span>}
              {superView && <InvitePermissions access={access} orgName={target?.name} onChange={setAccess} />}
              {full && <span className="hint ic-full">{superView ? `${target!.name} has reached its limit of teachers. Nobody can join with a code until you raise the limit in its Plan and limits.` : limitMessage(target!, 'teachers', 'admin')}</span>}
            </div>
          )}
        </Window>
      )}
      {editing && edited && (
        <Window title={`Plan and access for ${edited.code}`} size="sm" onClose={() => setEditing(null)} actions={<><button type="button" className="btn" onClick={() => setEditing(null)}>Cancel</button><button type="button" className="btn primary" disabled={savingAccess} onClick={() => void saveAccess(edited, editing.access)}>Save</button></>}>
          <div className="ic-win"><InvitePermissions access={editing.access} orgName={edited.org ? edited.orgName || 'their organisation' : undefined} onChange={(v) => setEditing({ code: edited.code, access: v })} /></div>
        </Window>
      )}
      {giving && (
        <Window title={`Plan and access for ${giving.name}`} size="sm" onClose={() => setGiving(null)} actions={<><button type="button" className="btn" onClick={() => setGiving(null)}>Cancel</button><button type="button" className="btn primary" onClick={() => { const r = giving; setGiving(null); void invite(r); }}>Send invitation</button></>}>
          <div className="ic-win"><InvitePermissions access={requestAccess[giving.id] ?? {}} onChange={(v) => setRequestAccess((all) => ({ ...all, [giving.id]: v }))} /></div>
        </Window>
      )}
      {toast}
    </>
  );
  // In an organisation, this is the second half of Invitations: the page and its title are OrgInvites’.
  if (org) return <>{way}{body}</>;
  return (
    <div className="hq-page">
      <PageHead title="Invitations" lede={signUp?.open ? 'Anyone can sign up at the moment. Codes still work.' : 'New teachers need an invitation. Send them a code, or its link.'} main={{ label: 'Make a code', onClick: () => setMaking(true) }} />
      {body}
    </div>
  );
}
