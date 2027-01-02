import { surveyPolicy } from '../../../functions/surveys/model.js';
import { showToast, WinActions } from '../../components/Window';
import { usePhone } from '../../lib/useMedia';
import { DeleteAccountDialog } from '../../components/DeleteAccountDialog';
import { Link } from 'react-router-dom';
import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { app, db } from '../../lib/firebase';
import { askReady } from '../../pronunciation/checks';
import { saveRecordingSwitches, watchRecordingSwitches, type RecordingSwitches } from '../../lib/recordings';
import { DEFAULT_STUDIO_MINUTES, setStudioLimit, watchStudioLimit } from '../../lib/studio';
import { VoicePreviews } from './VoicePreviews';
import { useEffect, useState, type ReactNode } from 'react';
import { Select } from '../../components/Select';
import { MoreButton } from '../../components/MoreButton';
import { UiIcon } from '../../components/UiIcon';
import { Chevron } from '../../components/Chevron';
import { Avatar } from '../../components/avatars';
import type { MenuItem } from '../../components/ContextMenu';
import { SfxSettings } from '../../components/SfxSettings';
import { SoundRecordings } from '../../components/SoundRecordings';
import { ask, tell } from '../../lib/ask';
import { openAsUser } from '../../lib/proxy';
import { APP_LIST, appDefault, appSwitch, PLANS, TEACHER_PLANS, planOf, addSuperAdmin, newOrg, removeOrgAdmin, removeSuperAdmin, saveAccount, saveAccountNote, useAccountNote, savePlan, saveSpace, setFeature, setTeacherApp, setTeacherOrg, orgWith, useFeatures, useSuperAdmins, type Plan, type Teacher } from '../../lib/admin';
import { useAuth } from '../../lib/auth';
import { OWNER_EMAIL } from '../../lib/phonAudio';
import { GB, BulkBar, Check, PhoneRows, Drawer, DrawerPart, Empty, GbInput, Meter, PageHead, Panel, Pills, Search, Setting, Sheet, Switch, Who, dateStr, daysSince, fmtBytes, fmtGb, plural, useNote, useSelection } from './ui';
import { CallTools } from './CallTools';
import { setLessonScreen, useLessonScreen } from '../../lib/roomsSwitch';
import { PaidLine } from './PaidLine';
import { WAIT_DAYS, beingDeleted, givenGb, isPaused, limitGbOf, teachesIn, usedOf } from './attention';
import { askAppOff } from './askAppOff';
import { LeaveWindow, type Leaver } from './LeaveWindow';
import { saveSuperWorkbook } from './sheets';
import { askMakeSuper } from './superAsk';
import type { Go, SuperData } from './types';
import { TeacherUse } from './TeacherUse';
import { TeacherAiAmount } from './TeacherAiAmount';
import { AiAccess, aiByHandWords } from './SuperAi';
import { aiByHand, planGivesAi, type AiGrant } from '../../../functions/ai/access.js';
import { spaceAfter, spaceOf } from '../../lib/plans';
import { EMAIL_CHOICES, NAME_CHOICES, emailChoicesOf, nameChoicesOf, type Org } from '../../lib/admin';

// ------------------------------------------------------------------ every teacher
export function SuperTeachers({ d, go, params }: { d: SuperData; go: Go; params: URLSearchParams }) {
  const { teachers, accounts, orgs, classes } = d;
  const [q, setQ] = useState(params.get('q') || '');
  const [sort, setSort] = useState('new'), [plan, setPlan] = useState('');
  const [sheet, setSheet] = useState<'' | 'plan' | 'org'>('');
  const [toast, say] = useNote(), phone = usePhone(), openRow = (t: string) => go({ tab: 'teachers', f: f === 'all' ? '' : f, t, replace: phone }); // on the list’s own step, so one Back is the list again
  const f = params.get('f') || 'all';
  const open = params.get('t') || '';
  const active = classes.filter((c) => c.status === 'active');
  const stats = (t: Teacher) => {
    const mine = active.filter((c) => teachesIn(c, t.uid));
    const a = accounts[t.uid];
    const used = usedOf(a, t);
    const of = limitGbOf(a, orgs, t.uid) * GB;
    return { classes: mine.length, learners: mine.reduce((n, c) => n + (c.learnerCount ?? 0), 0), used, of, measured: a?.usedBytes !== undefined || t.usedBytes !== undefined };
  };
  const FILTERS: Record<string, (t: Teacher) => boolean> = {
    all: () => true,
    alone: (t) => !accounts[t.uid]?.org,
    trainers: (t) => !accounts[t.uid]?.org && !!accounts[t.uid]?.teacherTrainer,
    org: (t) => !!accounts[t.uid]?.org,
    noclass: (t) => !stats(t).classes,
    full: (t) => !!accounts[t.uid]?.over,
    near: (t) => { const s = stats(t); return !accounts[t.uid]?.over && s.used >= s.of * 0.9; },
    paused: (t) => isPaused(accounts[t.uid]),
  };
  const pills = [
    { v: 'all', label: 'Everyone' },
    { v: 'alone', label: 'On their own' },
    { v: 'trainers', label: 'Independent trainers' },
    { v: 'org', label: 'In an organisation' },
    { v: 'noclass', label: 'Without a class' },
    { v: 'near', label: 'Nearly full' },
    { v: 'full', label: 'Full' },
    { v: 'paused', label: 'Paused' },
  ].map((p) => ({ ...p, n: teachers.filter(FILTERS[p.v]).length }));
  const SORTS: Record<string, (a: Teacher, b: Teacher) => number> = {
    new: (a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0),
    name: (a, b) => (a.name || a.email).localeCompare(b.name || b.email),
    learners: (a, b) => stats(b).learners - stats(a).learners,
    space: (a, b) => stats(b).used - stats(a).used,
  };
  const s = q.trim().toLowerCase();
  const shown = teachers.filter((t) => (FILTERS[f] ?? FILTERS.all)(t) && (!plan || (!accounts[t.uid]?.org && planOf(accounts[t.uid]?.plan).k === plan)) && (!s || `${t.name} ${t.email}`.toLowerCase().includes(s))).sort(SORTS[sort]);
  const sel = useSelection(shown.map((t) => t.uid));
  const chosen = teachers.filter((t) => sel.has(t.uid));
  const orgOf = (t: Teacher) => orgs.find((o) => o.id === accounts[t.uid]?.org) ?? null;
  const exportThem = (uids?: string[]) => void saveSuperWorkbook(teachers, accounts, orgs, classes, d.invites, uids);
  const pause = async (on: boolean, which = chosen) => {
    const list = which.filter((t) => !beingDeleted(accounts[t.uid]) && isPaused(accounts[t.uid]) !== on);
    if (!list.length) return say(on ? 'They’re already paused.' : 'None of them is paused.');
    // One account turned back on needs no question: it takes nothing away.
    if ((on || list.length > 1) && !(await ask(on ? `Pause ${plural(list.length, 'account')}? They can’t open ELT Suite until you turn their accounts back on. Nothing is deleted.` : `Let ${plural(list.length, 'teacher')} use ELT Suite again?`, { ok: on ? 'Pause' : 'Turn back on' }))) return;
    await Promise.all(list.map((t) => saveAccount(t, { suspended: on })));
    say(on ? `${plural(list.length, 'account')} paused.` : `${plural(list.length, 'account')} on again.`);
  };
  const cur = teachers.find((t) => t.uid === open);
  return (
    <div className="hq-page">
      <PageHead
        title="Teachers"
        lede={`${plural(teachers.length, 'account')} in ELT Suite, ${teachers.filter((t) => daysSince(t.createdAt) < 7 && t.createdAt).length} new this week.`}
        main={{ label: 'Invite teachers', onClick: () => go({ tab: 'codes', new: '1' }) }}
        more={[{ label: 'Download the list for Excel', icon: 'export', disabled: !teachers.length, onClick: () => exportThem() }]}
        actions={
            <button type="button" className="btn" disabled={!teachers.length} onClick={() => exportThem()}>
              <UiIcon name="export" size={15} /> Export
            </button>
        }
      />
      <div className="hq-tools">
        <Search value={q} onChange={setQ} placeholder="Search by name or email" label="Search teachers" />
        <div className="hq-tools-r">
          <Select value={plan} options={[{ v: '', label: 'Any plan' }, ...PLANS.map((p) => ({ p, n: teachers.filter((t) => !accounts[t.uid]?.org && planOf(accounts[t.uid]?.plan).k === p.k).length })).filter(({ p, n }) => p.k !== 'school' || n).map(({ p, n }) => ({ v: p.k as string, label: p.label, hint: plural(n, 'teacher') }))]} onChange={setPlan} label="Plan" />
          <Select value={sort} options={[{ v: 'new', label: 'Newest first' }, { v: 'name', label: 'By name' }, { v: 'learners', label: 'Most learners' }, { v: 'space', label: 'Most space' }]} onChange={setSort} label="Order" />
        </div>
        <Pills value={f} options={pills} onChange={(v) => go({ tab: 'teachers', f: v === 'all' ? '' : v, replace: true })} label="Show" />
      </div>
      {d.loading ? (
        <p className="hint">Opening the teachers…</p>
      ) : !shown.length ? (
        <Empty title={teachers.length ? 'Nobody here' : 'No teachers yet'} text={teachers.length ? 'No teacher matches. Try another filter or search.' : 'Teachers will be here when they sign up.'} action={teachers.length ? <button type="button" className="btn" onClick={() => (setQ(''), setPlan(''), go({ tab: 'teachers', replace: true }))}>Show everyone</button> : undefined} />
      ) : phone ? (
        <PhoneRows label="Teachers" sel={sel} rows={shown.map((t) => {
          const a = accounts[t.uid] ?? {}, st = stats(t);
          return {
            id: t.uid, name: t.name || t.email, pic: <Avatar k={t.avatar} name={t.name || t.email} size={40} />, open: () => openRow(t.uid), faint: isPaused(a),
            line: [orgOf(t)?.name ?? `${planOf(a.plan).label} plan`, st.classes ? plural(st.classes, 'class', 'classes') : 'No classes', st.learners ? plural(st.learners, 'learner') : ''].filter(Boolean).join(' · '),
            chips: [...(beingDeleted(a) ? [{ label: 'Being deleted', late: true }] : []), ...(isPaused(a) ? [{ label: 'Paused' }] : []), ...(a.over ? [{ label: 'Full', late: true }] : st.used >= st.of * 0.9 ? [{ label: `${fmtBytes(st.used)} of ${fmtGb(st.of / GB)}`, late: true }] : []), ...(!a.org && a.teacherTrainer ? [{ label: 'Teacher trainer' }] : []), ...(t.createdAt && daysSince(t.createdAt) < 7 ? [{ label: 'New' }] : [])],
            menu: () => [{ label: 'Copy their email', icon: 'copyall', hint: t.email, onClick: () => void navigator.clipboard?.writeText(t.email) }, ...(beingDeleted(a) ? [] : [signInAs(t), { label: a.suspended ? 'Turn the account back on' : 'Pause the account', icon: 'lock', onClick: () => void pause(!a.suspended, [t]) }])],
          };
        })} />
      ) : (
        <div className="hq-table-wrap">
          <table className="hq-table">
            <thead>
              <tr>
                <th className="hq-c-check">
                  <Check checked={sel.every} mixed={sel.some && !sel.every} onChange={sel.all} label="Select every teacher shown" />
                </th>
                <th>Teacher</th>
                <th>Organisation and plan</th>
                <th className="hq-n">Classes</th>
                <th className="hq-n">Learners</th>
                <th>Space</th>
                <th className="hq-c-go">
                  <span className="hq-sr">Open</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((t) => {
                const a = accounts[t.uid] ?? {};
                const st = stats(t);
                const o = orgOf(t);
                return (
                  <tr key={t.uid} className={(sel.has(t.uid) ? 'hq-picked ' : '') + (a.suspended ? 'paused' : '')} onClick={() => go({ tab: 'teachers', f: f === 'all' ? '' : f, t: t.uid })}>
                    <td className="hq-c-check" data-label="">
                      <Check checked={sel.has(t.uid)} onChange={(v) => sel.toggle(t.uid, v)} label={`Select ${t.name || t.email}`} />
                    </td>
                    <td data-label="Teacher">
                      <button type="button" className="hq-row-open" onClick={(e) => (e.stopPropagation(), go({ tab: 'teachers', f: f === 'all' ? '' : f, t: t.uid }))}>
                        <Who name={t.name || 'No name'} sub={t.email} pic={t.avatar} />
                      </button>
                      <span className="hq-roles">
                        {!a.org && a.teacherTrainer && <span className="hq-chip">Teacher trainer</span>}
                        {beingDeleted(a) && <span className="hq-chip late">Being deleted</span>}
                        {isPaused(a) && <span className="hq-chip">Paused</span>}
                        {a.over && <span className="hq-chip late">Full</span>}
                        {t.createdAt && daysSince(t.createdAt) < 7 && <span className="hq-chip">New</span>}
                      </span>
                    </td>
                    <td data-label={o ? 'Organisation' : 'Plan'}>
                      {o ? (
                        <span className="hq-orgcell">
                          {o.name}
                        </span>
                      ) : (
                        <span>{planOf(a.plan).label}</span>
                      )}
                    </td>
                    <td className="hq-n" data-label="Classes">
                      {st.classes || <span className="hq-quiet">None</span>}
                    </td>
                    <td className="hq-n" data-label="Learners">
                      {st.learners}
                    </td>
                    <td data-label="Space">
                      <span className="hq-space">
                        <Meter used={st.used} of={st.of} small />
                        <span>{st.measured ? `${fmtBytes(st.used)} of ${fmtGb(st.of / GB)}` : `Not measured, ${fmtGb(st.of / GB)}`}</span>
                      </span>
                    </td>
                    <td className="hq-c-go" aria-hidden="true">
                      <Chevron side size={12} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <BulkBar n={chosen.length} what={['teacher', 'teachers']} onClear={sel.clear} onAll={() => sel.all(true)} menu={() => {
        const alone = chosen.some((t) => !accounts[t.uid]?.org);
        return [
          { label: 'Choose their organisation', icon: 'groups', onClick: () => setSheet('org') },
          { label: 'Change their plan', icon: 'archive', disabled: !alone, hint: alone ? undefined : 'These teachers take their organisation’s plan', why: true, onClick: () => setSheet('plan') },
          { label: 'Download for Excel', icon: 'export', onClick: () => exportThem(chosen.map((t) => t.uid)) },
          'sep',
          { label: 'Pause the accounts', icon: 'lock', onClick: () => void pause(true) },
          { label: 'Turn the accounts back on', icon: 'check', onClick: () => void pause(false) },
        ];
      }}>
        <button type="button" className="btn small-btn" onClick={() => setSheet('org')}>
          Organisation
        </button>
        <span data-tip={chosen.some((t) => !accounts[t.uid]?.org) ? undefined : 'These teachers take their organisation’s plan'}>
          <button type="button" className="btn small-btn" disabled={!chosen.some((t) => !accounts[t.uid]?.org)} onClick={() => setSheet('plan')}>
            Plan
          </button>
        </span>
        <button type="button" className="btn small-btn" onClick={() => void pause(true)}>
          Pause
        </button>
        <button type="button" className="btn small-btn" onClick={() => void pause(false)}>
          Turn back on
        </button>
        <button type="button" className="btn small-btn" onClick={() => exportThem(chosen.map((t) => t.uid))}>
          Export
        </button>
      </BulkBar>
      {cur && <SuperTeacher d={d} t={cur} go={go} onClose={() => go({ tab: 'teachers', f: f === 'all' ? '' : f, replace: true })} />}
      {sheet === 'plan' && <BulkPlan d={d} list={chosen} onClose={() => setSheet('')} onDone={(m) => (say(m), setSheet(''), sel.clear())} />}
      {sheet === 'org' && <BulkOrg d={d} list={chosen} onClose={() => setSheet('')} onDone={(m) => (say(m), setSheet(''), sel.clear())} />}
      {toast}
    </div>
  );
}

const signInAs = (t: { uid: string; name?: string; email: string }): Exclude<MenuItem, 'sep'> => ({ label: `Sign in as ${(t.name || t.email).split(' ')[0]}`, icon: 'person', hint: 'Opens ELT Suite in a new tab as this person sees it', why: true, onClick: () => void openAsUser({ uid: t.uid, name: t.name || t.email }).then((m) => m && void tell(m)) });

function BulkPlan({ d, list, onClose, onDone }: { d: SuperData; list: Teacher[]; onClose: () => void; onDone: (m: string) => void }) {
  const [plan, setPlan] = useState<Plan>('teacher');
  const alone = list.filter((t) => !d.accounts[t.uid]?.org), { user } = useAuth();
  const tooFull = alone.filter((t) => { const a = d.accounts[t.uid]; return usedOf(a, t) > spaceOf({ plan, limitGb: spaceAfter(a, plan) }) * GB; }).length;
  return (
    <Sheet title={alone.length < list.length ? `Plan for ${alone.length} of the ${list.length} teachers` : `Plan for ${plural(alone.length, 'teacher')}`} onClose={onClose}>
      {alone.length < list.length && <p className="hint">{list.length - alone.length === 1 ? '1 teacher is in an organisation and uses its plan.' : `${list.length - alone.length} teachers are in an organisation and use its plan.`}</p>}
      <Select value={plan} options={TEACHER_PLANS.map((p) => ({ v: p.k, label: p.label, hint: p.about }))} onChange={setPlan} label="Plan" />
      <p className="hint">Space and AI become what the plan gives, except where you set them by hand.</p>
      {tooFull > 0 && <p className="hint" role="status">{tooFull === 1 ? '1 of them uses' : `${tooFull} of them use`} more space than that. Their files all stay, but they can’t save anything new until they delete some.</p>}
      <WinActions>
        <button type="button" className="btn" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="btn primary" disabled={!alone.length || !user} onClick={() => void Promise.all(alone.map((t) => savePlan(t, d.accounts[t.uid], plan, user!.uid))).then(() => onDone(`${plural(alone.length, 'teacher')} on the ${planOf(plan).label} plan.`))}>
          Save
        </button>
      </WinActions>
    </Sheet>
  );
}

function BulkOrg({ d, list, onClose, onDone }: { d: SuperData; list: Teacher[]; onClose: () => void; onDone: (m: string) => void }) {
  const [to, setTo] = useState('');
  const org = d.orgs.find((o) => o.id === to) ?? null;
  const { profile } = useAuth();
  const [moving, setMoving] = useState(false);
  const inOne = (t: Teacher) => orgWith(t.uid, d.accounts[t.uid]?.org, d.orgs);
  // Those in another organisation leave its classes too, in a window of their own (LeaveWindow.tsx). The rest just join.
  const who: Leaver[] = list.flatMap((t) => { const from = inOne(t); return from && from.id !== to ? [{ uid: t.uid, name: t.name || t.email, from }] : []; });
  const [leavers, setLeavers] = useState<Leaver[]>([]);
  const save = async () => {
    for (const t of list) if (!inOne(t) && (org || d.accounts[t.uid]?.org)) await setTeacherOrg(t, org);
    if (!who.length) return onDone(org ? `${plural(list.length, 'teacher')} in ${org.name} now.` : 'Done.');
    setLeavers(who);
    setMoving(true);
  };
  if (moving) return <LeaveWindow who={leavers} to={org} byName={profile?.displayName ?? ''} onClose={onClose} onDone={onDone} />;
  return (
    <Sheet title={`Organisation for ${plural(list.length, 'teacher')}`} onClose={onClose}>
      <p className="hint">{org ? `They join straight away, with the organisation’s plan and space. To ask them first, send an invitation from the organisation instead.${who.length ? ` ${who.length === 1 ? `${who[0].name} leaves` : `${who.length} of them leave`} another organisation and its classes: next, you choose who takes over those classes.` : ''}` : who.length ? `${who.length < list.length ? `${who.length} of them ${who.length === 1 ? 'is' : 'are'} in an organisation. ` : ''}Next, you choose who takes over their classes there.` : 'None of them is in an organisation. Choose one for them.'}</p>
      <Select value={to} options={[{ v: '', label: 'None: on their own' }, ...d.orgs.map((o) => ({ v: o.id, label: o.name }))]} onChange={setTo} label="Organisation" search />
      <WinActions>
        <button type="button" className="btn" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="btn primary" disabled={!org && !who.length} onClick={() => void save()}>
          {who.length ? 'Next' : org ? `Move to ${org.name}` : 'Remove from the organisation'}
        </button>
      </WinActions>
    </Sheet>
  );
}

// Making a teacher a super admin, or no longer one, from their side panel (the same list as Super admins).
function SuperSwitch({ t, school }: { t: Teacher; school?: string }) {
  const { user, profile } = useAuth();
  const list = useSuperAdmins(true);
  const email = (t.email ?? '').trim().toLowerCase();
  if (!email || list === null) return null;
  const owner = email === OWNER_EMAIL;
  const on = owner || list.some((s) => s.email === email);
  const name = t.name || email;
  const me = { uid: user?.uid ?? '', name: (profile?.role === 'teacher' ? profile.displayName : '') || user?.displayName || user?.email || 'A super admin' };
  const flip = async () => {
    if (on) {
      const self = email === (user?.email ?? '').toLowerCase();
      if (!(await ask(self ? 'Stop being a super admin yourself? You’ll lose Super Admin straight away.' : `Stop ${name} being a super admin?`, { ok: 'Remove', danger: true }))) return;
      await removeSuperAdmin(email);
    } else {
      if (!(await askMakeSuper({ name: t.name, email }, school))) return;
      await addSuperAdmin(email, t.name ?? '', me);
    }
  };
  return (
    <Setting title="Super admin" about={owner ? 'The owner of ELT Suite is always a super admin.' : 'Sees and changes everything in ELT Suite.'}>
      {!owner && <Switch on={on} onChange={() => void flip()} label={`${name} is a super admin`} />}
    </Setting>
  );
}

// Can this teacher make teacher training classes? One switch; in an organisation, its admins decide.
function TrainerAccess({ t, account, org, go }: { t: Teacher; account: import('../../lib/admin').Account; org: import('../../lib/admin').Org | null; go: Go }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  async function change() {
    setBusy(true); setError('');
    try { await saveAccount(t, { teacherTrainer: !account.teacherTrainer }); } catch { setError('We couldn’t change this setting. Check your connection and try again.'); } finally { setBusy(false); }
  }
  return (
    <>
      <Setting title="Can make teacher training classes" about={account.org ? `${org?.name || 'Their organisation'} decides this.` : account.teacherTrainer ? 'If you turn this setting off, the teacher keeps their training classes.' : undefined}>
        {account.org ? org && <button type="button" className="btn small-btn" onClick={() => go({ org: org.id, tab: 'teachers', t: t.uid })}>Open their role</button> : <Switch on={!!account.teacherTrainer} disabled={busy} onChange={() => void change()} label={`${t.name || t.email} can make teacher training classes`} />}
      </Setting>
      {error && <p role="alert" className="hint">{error}</p>}
    </>
  );
}

// The super admins' note on a teacher. It can be written once the saved one has loaded, so nothing is written over.
function TeacherNote({ t, older }: { t: Teacher; older?: string }) {
  const saved = useAccountNote(t.uid, older), [note, setNote] = useState(saved ?? ''), [failed, setFailed] = useState(false);
  useEffect(() => { if (saved != null) setNote(saved); }, [saved]);
  const save = () => { if (saved != null && note.trim() !== saved) saveAccountNote(t, note).then(() => setFailed(false), () => setFailed(true)); };
  return (
    <DrawerPart title="Note">
      {saved === null ? <p role="alert" className="hint">We couldn’t load the note. Close this panel and open it again.</p> : (
        <textarea className="hq-in hq-note" rows={3} maxLength={5000} disabled={saved === undefined} value={note} placeholder="For example: met at the IATEFL stand" aria-label={`Note on ${t.name || t.email}`} onChange={(e) => setNote(e.target.value)} onBlur={save} />
      )}
      {failed ? <p role="alert" className="hint">We couldn’t save the note. Check your connection, then change the note to try again. Your words are still here.</p> : <p className="hint">Only super admins see this note.</p>}
    </DrawerPart>
  );
}

// A part that folds, with what is in it in a line beside its name. What is inside is only asked for once it is open.
function Fold({ title, line, children }: { title: string; line: string; children: () => ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <details className="hq-dfold" onToggle={(e) => e.target === e.currentTarget && setOpen(e.currentTarget.open)}>
      <summary><span>{title}</span><span>{line}</span><Chevron /></summary>
      {open && <div>{children()}</div>}
    </details>
  );
}

// The lesson assistant for one teacher, with the same switch as AI usage and access.
function useGrant(uid: string) {
  const [got, setGot] = useState<{ uid: string; grant?: AiGrant; failed?: boolean }>({ uid: '' });
  useEffect(() => onSnapshot(doc(db, 'aiPilot', uid), (s) => setGot({ uid, grant: (s.data() as AiGrant | undefined) ?? {} }), () => setGot({ uid, failed: true })), [uid]);
  return got.uid === uid ? got : { grant: undefined, failed: false };
}
function TeacherAi({ t, a, grant, failed, go }: { t: Teacher; a: import('../../lib/admin').Account; grant?: AiGrant; failed?: boolean; go: Go }) {
  const [said, setSaid] = useState<{ m: string; bad?: boolean }>({ m: '' }), { user } = useAuth(), hand = aiByHandWords(grant, a);
  // What they make counts from the plan they have now, so the amounts are asked for again when it changes.
  const plan = a.org ? 'org' : planOf(a.plan).k;
  const usePlans = () => user && void setDoc(doc(db, 'aiPilot', t.uid), { enabled: planGivesAi(a), from: 'plan', updatedBy: user.uid, updatedAt: serverTimestamp() }).then(() => setSaid({ m: '' }), () => setSaid({ m: 'We couldn’t change this setting. Check your connection and try again.', bad: true }));
  return (
    <DrawerPart title="AI">
      <Setting title="Lesson assistant" about={!grant || a.org ? 'Makes lesson plans and tasks with AI.' : `Makes lesson plans and tasks with AI. ${hand || (planGivesAi(a) ? 'On with their plan. They agree to AI themselves the first time.' : 'Their plan doesn’t have it.')}`}>
        {grant && !a.org && hand && <button type="button" className="btn link small" onClick={usePlans}>Use the plan’s setting</button>}
        {grant && <AiAccess t={t} a={a} grant={grant} onSaid={(m, bad) => setSaid({ m, bad })} />}
      </Setting>
      {said.m && <p className="hint" role={said.bad ? 'alert' : 'status'}>{said.m}</p>}
      {failed && <p className="hint" role="alert">We couldn’t load the access settings. Refresh the page to try again.</p>}
      <TeacherAiAmount key={plan} uid={t.uid} />
      <Setting title="Allowances and testing access">
        <button type="button" className="btn small-btn" onClick={() => go({ tab: 'ai', t: t.uid })}>Open AI usage</button>
      </Setting>
    </DrawerPart>
  );
}

// Recording online lessons is one switch for every teacher with no organisation, so it is shown here, not set here.
function MayRecord({ go }: { go: Go }) {
  const [s, setS] = useState<RecordingSwitches | null>(null);
  useEffect(() => watchRecordingSwitches(setS), []);
  return (
    <Setting title="Recording online lessons" about={!s ? 'One moment…' : !s.on ? 'Off for every teacher.' : `${s.solo ? 'On' : 'Off'} for every teacher with no organisation.`}>
      <button type="button" className="btn small-btn" aria-label="Open Apps, where recording is turned on" onClick={() => go({ tab: 'apps' })}>Open Apps</button>
    </Setting>
  );
}

// What the teacher's organisation decided. It is changed in the organisation's Rules, nowhere else.
function OrgDecides({ org, go }: { org: Org; go: Go }) {
  const [rec, setRec] = useState<RecordingSwitches | null>(null);
  useEffect(() => watchRecordingSwitches(setRec), []);
  const p = org.policy, word = (v: boolean) => (v ? 'On' : 'Off'), names = <T extends string>(all: { v: T; label: string }[], l: T[]) => (l.length === all.length ? 'Each teacher decides' : all.filter((c) => l.includes(c.v)).map((c) => c.label).join(', '));
  const rows: [string, string][] = [
    ['Recording online lessons', !rec ? 'One moment…' : rec.on ? word(p?.recordLessons === true) : 'Off for every teacher'],
    ['Voice notes in Messages', word(p?.voiceNotes !== false)],
    ['Voice notes written down', word(p?.voiceNotes !== false && p?.voiceWords !== false)],
    ['Stock pictures and videos', word(p?.stock !== false)],
    ['Document links', (p?.docLinks ?? (org.outside === 'org' ? 'org' : 'anyone')) === 'org' ? `Only teachers in ${org.name}` : 'Anyone with the link'],
    ['Surveys', { class: 'Their classes only', org: `Classes and teachers in ${org.name}`, anyone: 'Anyone with a link' }[surveyPolicy(org)]],
    ['AI for survey answers', word(p?.surveyThemes === true)],
    ['Learner email addresses', names(EMAIL_CHOICES, emailChoicesOf(p))],
    ['Names teachers can show learners', names(NAME_CHOICES, nameChoicesOf(p))],
  ];
  return (
    <>
      <dl className="hq-dl">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      <button type="button" className="btn small-btn" onClick={() => go({ org: org.id, tab: 'rules' })}>Open Rules for {org.name}</button>
    </>
  );
}

function SuperTeacher({ d, t, go, onClose }: { d: SuperData; t: Teacher; go: Go; onClose: () => void }) {
  const [deleting, setDeleting] = useState(false);
  const a = d.accounts[t.uid] ?? {};
  // It can take a few minutes, and nothing about the account can be changed meanwhile.
  const going = beingDeleted(a);
  const org = d.orgs.find((o) => o.id === a.org) ?? null;
  const everyone = useFeatures();
  const mine = d.classes.filter((c) => teachesIn(c, t.uid));
  const used = a.usedBytes === undefined && t.usedBytes === undefined ? undefined : usedOf(a, t);
  const of = limitGbOf(a, d.orgs, t.uid);
  const gives = planOf(a.plan).gb, ownSpace = !org && a.limitGb != null;
  const planSpace = async () => {
    if ((used ?? 0) > gives * GB && !(await ask(`Give ${name} ${fmtGb(gives)} of space? They use ${fmtBytes(used ?? 0)}, so they can’t save anything new until they delete some files. Nothing is deleted.`, { ok: `Give ${fmtGb(gives)}` }))) return;
    await saveSpace(t, null);
  };
  const { user, profile } = useAuth(), { grant, failed: noGrant } = useGrant(t.uid);
  const setPlan = async (plan: Plan) => {
    if (!user) return;
    const gb = spaceOf({ plan, limitGb: spaceAfter(a, plan) });
    if (gb < of && (used ?? 0) > gb * GB && !(await ask(`Put ${name} on the ${planOf(plan).label} plan? It gives ${fmtGb(gb)} of space and they use ${fmtBytes(used ?? 0)}. Their files all stay, but they can’t save anything new until they delete some.`, { ok: 'Change the plan' }))) return;
    await savePlan(t, a, plan, user.uid).catch(() => tell('We couldn’t change the plan. Check your connection and try again.'));
  };
  // What a change of plan leaves as it is.
  const byHand = org ? [] : [ownSpace ? `${fmtGb(of)} of space` : '', aiByHand(grant) === true ? 'AI on' : aiByHand(grant) === false ? 'AI off' : ''].filter(Boolean);
  const name = t.name || t.email, phone = usePhone();
  // Turning an account back on loses nothing, so it isn't asked about.
  const pauseThis = () => a.suspended ? void saveAccount(t, { suspended: false }).catch(() => tell('We couldn’t turn the account back on. Check your connection and try again.')) : void ask(`Pause ${name}’s account? They can’t open ELT Suite until you turn it back on. Nothing is deleted.`, { ok: 'Pause' }).then((ok) => ok && void saveAccount(t, { suspended: true }));
  // The email anyone gets who asks for one on the sign-in page: our server sends it to the account's own address, and nobody here sees the link.
  const newPassword = async () => {
    if (!(await ask(`Send ${name} an email to choose a new password? It goes to ${t.email}, with a link only they can use. Their password stays the same until they choose a new one.`, { ok: 'Send the email' }))) return;
    try { await httpsCallable(getFunctions(app, 'us-central1'), 'requestAccountEmail')({ email: t.email, purpose: 'reset' }); showToast(`We’re sending the email to ${t.email}.`); } catch { void tell('We couldn’t send the email. Check your connection and try again.'); }
  };
  const [moving, setMoving] = useState<{ from: Org; to: Org | null } | null>(null);
  const moveTo = async (id: string) => {
    const next = d.orgs.find((o) => o.id === id) ?? null, from = orgWith(t.uid, a.org, d.orgs);
    if (next ? next.id === from?.id : !a.org) return;
    if (from) return setMoving({ from, to: next });
    if (next && !(await ask(`Move ${name} to ${next.name}? They get its plan and space straight away.`, { ok: 'Move' }))) return;
    await setTeacherOrg(t, next);
  };
  return (
    <Drawer
      back="Teachers"
      title={name}
      sub={t.email}
      pic={<Avatar k={t.avatar} name={name} size={46} />}
      onClose={onClose}
      foot={going ? <p className="hint" role="status">This account is being deleted, with its classes and files. Deleting can take a few minutes, and then the account leaves this list.</p> : (
        <>
          {!(phone && a.suspended) && <button type="button" className={'btn' + (phone ? ' primary' : '')} onClick={() => signInAs(t).onClick()} data-tip="Opens ELT Suite in a new tab as this person sees it">
            Sign in as {name.split(' ')[0]}
          </button>}
          {(!phone || a.suspended) && <button type="button" className={'btn' + (a.suspended ? ' primary' : '')} onClick={pauseThis}>
            {a.suspended ? 'Turn the account back on' : 'Pause the account'}
          </button>}
          <span className="hq-foot-more"><MoreButton label={`More for ${name}`} items={() => [...(!phone ? [] : a.suspended ? [signInAs(t)] : [{ label: 'Pause the account', onClick: pauseThis }]), { label: 'Send a new password email…', onClick: () => void newPassword() }, { label: 'Copy their email', onClick: () => void navigator.clipboard?.writeText(t.email) }, 'sep', { label: 'Delete the account…', danger: true, onClick: () => setDeleting(true) }]} /></span>
        </>
      )}
    >
      {deleting && <DeleteAccountDialog target={{ uid: t.uid, email: t.email }} onClose={() => setDeleting(false)} />}
      {moving && <LeaveWindow who={[{ uid: t.uid, name, from: moving.from }]} to={moving.to} byName={profile?.displayName ?? ''} onClose={() => setMoving(null)} onDone={() => setMoving(null)} />}
      <div className="hq-dsum">
        {going && <span className="hq-chip late">Being deleted</span>}
        {isPaused(a) && <span className="hq-chip">Paused</span>}
        <p>{[t.createdAt ? `Joined ${dateStr(t.createdAt)}` : '', org ? org.name : 'On their own'].filter(Boolean).join(' · ')}</p>
      </div>
      <DrawerPart title="Plan">
        {d.orgs
          .filter((o) => o.id !== a.org && !!t.email && o.adminEmails.includes(t.email.toLowerCase()))
          .map((o) => (
            <p key={o.id} className="hq-warn">
              Still an admin of {o.name}, so they see it in Organisation admin.{' '}
              <button type="button" className="btn small-btn" onClick={() => void ask(`Stop ${name} being an admin of ${o.name}?`, { ok: 'Stop' }).then((ok) => ok && void removeOrgAdmin(o, t.email.toLowerCase()))}>
                Stop being its admin
              </button>
            </p>
          ))}
        <div className="field">
          <span>Organisation</span>
          <Select value={a.org ?? ''} options={[{ v: '', label: 'None: on their own' }, ...d.orgs.map((o) => ({ v: o.id, label: o.name }))]} onChange={(v) => void moveTo(v)} label="Organisation" search />
        </div>
        {org ? (
          <p className="hint">
            Plan and space come from {org.name}.{' '}
            <button type="button" className="btn link small" onClick={() => go({ org: org.id, tab: 'teachers', t: t.uid })}>
              Open them in {org.name}
            </button>
          </p>
        ) : (
          <>
            <div className="field">
              <span>Plan</span>
              <Select value={planOf(a.plan).k} options={[...TEACHER_PLANS, ...(a.plan === 'school' ? [planOf('school')] : [])].map((p) => ({ v: p.k, label: p.k === 'school' ? 'School, from before' : p.label, hint: p.k === 'school' ? 'An older plan with 50 GB of space' : p.about }))} onChange={(v) => void setPlan(v)} label="Plan" />
            </div>
            <p className="hint">{a.plan === 'school' ? 'An older plan with 50 GB of space. If you change it, the 50 GB stay.' : `${planOf(a.plan).about}.`}</p>
            {byHand.length > 0 && <p className="hint">Not from the plan: {new Intl.ListFormat('en-GB').format(byHand)}. {byHand.length > 1 ? 'These stay' : 'This stays'} when the plan changes.</p>}
            <PaidLine uid={t.uid} />
          </>
        )}
      </DrawerPart>
      <Fold title={org ? 'Space and use' : 'What the plan gives'} line={(used === undefined ? `${fmtGb(of)} of space` : `${fmtBytes(used)} of ${fmtGb(of)}`) + (a.over ? ', full' : '')}>
        {() => (
          <>
            <TeacherUse uid={t.uid} account={a} org={org} gb={of} used={used} classes={mine} space={
              org ? (
                <span className="pu-give">
                  <span>{org.name} decides this amount.</span>
                  <button type="button" className="btn small-btn" onClick={() => go({ org: org.id, tab: 'teachers', t: t.uid })}>Open their space</button>
                </span>
              ) : (
                <span className="pu-give">
                  <span>{!ownSpace ? 'The plan’s amount' : `${of > gives && PLANS.some((p) => p.gb === of) ? 'Set by hand, or kept from an earlier plan' : 'Set by hand'}. The plan gives ${fmtGb(gives)}.`}</span>
                  {ownSpace && <button type="button" className="btn link small" onClick={() => void planSpace()}>Use the plan’s amount</button>}
                  <GbInput value={of} onSave={(v) => void saveSpace(t, v === gives ? null : v)} label={`Space for ${name} in GB`} />
                </span>
              )
            } />
            <p className="hint">Nothing stops a teacher at a number of classes or learners. Group video stops only if “Stop at the week’s video” is on in Apps, What runs calls.</p>
          </>
        )}
      </Fold>
      <TeacherAi key={'ai' + t.uid} t={t} a={a} grant={grant} failed={noGrant} go={go} />
      <DrawerPart title="What they can do">
        <TrainerAccess key={t.uid} t={t} account={a} org={org} go={go} />
        <SuperSwitch t={t} school={org?.name} />
        {!org && <MayRecord go={go} />}
      </DrawerPart>
      {org && <Fold title={`Decided by ${org.name}`} line="Rules for its teachers">{() => <OrgDecides org={org} go={go} />}</Fold>}
      <details className="hq-dfold"><summary><span>Apps</span><span>{(() => { const off = APP_LIST.filter((k) => !appSwitch(k.k, { features: a.features, org, everyone }).on); return !off.length ? 'All on' : off.length < 3 ? `${new Intl.ListFormat('en-GB').format(off.map((k) => k.name))} off` : `${off.length} off`; })()}</span><Chevron /></summary><div>
        <p className="hint">{org ? 'A switch here overrides the organisation’s setting and the one for everyone.' : 'A switch here overrides the setting for everyone.'}</p>
        {APP_LIST.map((k) => {
          const { on, from } = appSwitch(k.k, { features: a.features, org, everyone });
          const why = from === 'teacher' ? 'Set for this teacher' : from === 'org' ? `${on ? 'On' : 'Off'} in ${org?.name}` : on ? '' : 'Off for everyone';
          return (
            <Setting key={k.k} title={k.name} about={why} sub>
              {from === 'teacher' && (
                <button type="button" className="btn link small" aria-label={`Use the usual setting for ${k.name}`} onClick={() => void setTeacherApp(t, k.k, null)}>
                  Use the usual setting
                </button>
              )}
              <Switch on={on} onChange={(v) => void setTeacherApp(t, k.k, v)} label={`${k.name} for ${name}`} />
            </Setting>
          );
        })}
      </div></details>
      {mine.length > 0 && <Fold title="Classes" line={String(mine.length)}>{() => (
          <ul className="hq-dlist">
            {mine.map((c) => (
              <li key={c.id}>
                <span>
                  <b>{c.name}</b>
                  <span>
                    {c.level}, {plural(c.learnerCount ?? 0, 'learner')}
                    {c.status === 'archived' ? ', archived' : ''}
                  </span>
                </span>
              </li>
            ))}
          </ul>
      )}</Fold>}
      <TeacherNote key={'note' + t.uid} t={t} older={a.note} />
    </Drawer>
  );
}

// ------------------------------------------------------------------ organisations
export function SuperOrgs({ d, go, params }: { d: SuperData; go: Go; params: URLSearchParams }) {
  const { orgs, classes, invites } = d;
  const [making, setMaking] = useState(false), phone = usePhone();
  const [q, setQ] = useState('');
  const f = params.get('f') || 'all';
  const FILTERS: Record<string, (o: (typeof orgs)[number]) => boolean> = { all: () => true, noadmin: (o) => !o.adminEmails.length, over: (o) => givenGb(o) > o.limitGb };
  const pills = [
    { v: 'all', label: 'All' },
    { v: 'noadmin', label: 'Without an admin' },
    { v: 'over', label: 'Giving out too much space' },
  ].map((p) => ({ ...p, n: orgs.filter(FILTERS[p.v]).length }));
  const s = q.trim().toLowerCase();
  const shown = orgs.filter((o) => (FILTERS[f] ?? FILTERS.all)(o) && (!s || o.name.toLowerCase().includes(s)));
  return (
    <div className="hq-page">
      <PageHead
        title="Organisations"
        lede="Schools and centres with their own admins, plan and space. Open one to manage it as its admins do."
        main={{ label: 'New organisation', onClick: () => setMaking(true) }}
        more={[{ label: 'Download the list for Excel', icon: 'export', disabled: !orgs.length, onClick: () => void saveSuperWorkbook(d.teachers, d.accounts, orgs, classes, invites) }]}
        actions={
            <button type="button" className="btn" disabled={!orgs.length} onClick={() => void saveSuperWorkbook(d.teachers, d.accounts, orgs, classes, invites)}>
              <UiIcon name="export" size={15} /> Export
            </button>
        }
      />
      <div className="hq-tools">
        <Search value={q} onChange={setQ} placeholder="Search by name" label="Search organisations" />
        <Pills value={f} options={pills} onChange={(v) => go({ tab: 'orgs', f: v === 'all' ? '' : v, replace: true })} label="Show" />
      </div>
      {!orgs.length ? (
        <Empty title="No organisations yet" text="Make one, then add its admins and teachers." action={<button type="button" className="btn primary" onClick={() => setMaking(true)}>New organisation</button>} />
      ) : !shown.length ? (
        <Empty title="None here" text="No organisation matches." />
      ) : phone ? (
        <PhoneRows label="Organisations" rows={shown.map((o) => {
          const mine = classes.filter((c) => c.org === o.id && c.status === 'active'), g = givenGb(o), wait = invites.filter((i) => i.org === o.id && i.status === 'pending'), to = (tab: string) => go({ org: o.id, tab });
          return {
            id: o.id, name: o.name, pic: o.brand?.logo ? <img className="hq-side-logo" src={o.brand.logo} alt="" /> : <span className="hq-side-mark org" aria-hidden="true">{o.name.slice(0, 1)}</span>, open: () => to('overview'),
            line: [plural(Object.keys(o.teachers).length, 'teacher'), plural(mine.length, 'class', 'classes'), plural(mine.reduce((n, c) => n + (c.learnerCount ?? 0), 0), 'learner')].join(' · '),
            chips: [...(!o.adminEmails.length ? [{ label: 'No admin', late: true }] : []), ...(wait.length ? [{ label: `${plural(wait.length, 'invitation')} waiting`, late: wait.some((i) => daysSince(i.at) >= WAIT_DAYS) }] : []), ...(g > o.limitGb ? [{ label: `${fmtGb(g)} given of ${fmtGb(o.limitGb)}`, late: true }] : [])],
            menu: () => [{ label: 'Open its teachers', icon: 'person', onClick: () => to('teachers') }, { label: 'Open its invitations', icon: 'message', onClick: () => to('invites') }, { label: 'Open its plan and limits', icon: 'archive', onClick: () => to('space') }],
          };
        })} />
      ) : (
        <div className="hq-table-wrap">
          <table className="hq-table">
            <thead>
              <tr>
                <th>Organisation</th>
                <th className="hq-n">Teachers</th>
                <th className="hq-n">Classes</th>
                <th className="hq-n">Learners</th>
                <th>Space given out</th>
                <th className="hq-n">Waiting</th>
                <th className="hq-c-go">
                  <span className="hq-sr">Open</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((o) => {
                const cls = classes.filter((c) => c.org === o.id && c.status === 'active');
                const g = givenGb(o);
                const wait = invites.filter((i) => i.org === o.id && i.status === 'pending');
                return (
                  <tr key={o.id} onClick={() => go({ org: o.id, tab: 'overview' })}>
                    <td data-label={o ? 'Organisation' : 'Plan'}>
                      <button type="button" className="hq-row-open hq-orgname" onClick={(e) => (e.stopPropagation(), go({ org: o.id, tab: 'overview' }))}>
                        {o.brand?.logo ? <img src={o.brand.logo} alt="" /> : <span className="hq-side-mark org" aria-hidden="true">{o.name.slice(0, 1)}</span>}
                        <span>
                          <b>{o.name}</b>
                          <span>
                            {PLANS.find((p) => p.k === o.plan)?.label ?? o.plan} plan, {plural(o.adminEmails.length, 'admin')}
                          </span>
                        </span>
                      </button>
                      <span className="hq-roles">{!o.adminEmails.length && <span className="hq-chip late">No admin</span>}</span>
                    </td>
                    <td className="hq-n" data-label="Teachers">
                      {Object.keys(o.teachers).length}
                    </td>
                    <td className="hq-n" data-label="Classes">
                      {cls.length}
                    </td>
                    <td className="hq-n" data-label="Learners">
                      {cls.reduce((n, c) => n + (c.learnerCount ?? 0), 0)}
                    </td>
                    <td data-label="Space given out">
                      <span className="hq-space">
                        <Meter used={g} of={o.limitGb} small />
                        <span>
                          {fmtGb(g)} of {fmtGb(o.limitGb)}
                        </span>
                      </span>
                    </td>
                    <td className="hq-n" data-label="Invitations waiting">
                      {wait.length ? <span className={wait.some((i) => daysSince(i.at) >= WAIT_DAYS) ? 'hq-late' : ''}>{wait.length}</span> : <span className="hq-quiet">None</span>}
                    </td>
                    <td className="hq-c-go" aria-hidden="true">
                      <Chevron side size={12} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {making && <NewOrg orgs={orgs} onClose={() => setMaking(false)} onMade={(id) => (setMaking(false), go({ org: id, tab: 'admins' }))} />}
    </div>
  );
}

function NewOrg({ orgs, onClose, onMade }: { orgs: Org[]; onClose: () => void; onMade: (id: string) => void }) {
  const [name, setName] = useState('');
  // Two schools can have one name: it is said, and doesn't stop anybody.
  const plain = (s: string) => s.trim().replace(/\s+/g, ' ').toLocaleLowerCase(), same = name.trim() ? orgs.find((o) => plain(o.name) === plain(name)) : undefined;
  const make = () => name.trim() && void newOrg(name).then((r) => onMade(r.id));
  return (
    <Sheet title="New organisation" onClose={onClose}>
      <label className="field">
        <span>Name</span>
        <input className="hq-in" autoFocus autoCapitalize="words" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && !same && make()} placeholder="For example: Sunrise Language School" maxLength={80} />
      </label>
      {same && <p className="hint" role="status">There is already a {same.name}, with {plural(Object.keys(same.teachers).length, 'teacher')}. If you make another, give it a name that tells them apart.</p>}
      <p className="hint">The organisation starts on the School plan with 50 GB. Next, add an admin to run it.</p>
      <WinActions>
        <button type="button" className="btn" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="btn primary" disabled={!name.trim()} onClick={make}>
          {same ? 'Make another' : 'Make the organisation'}
        </button>
      </WinActions>
    </Sheet>
  );
}

// ------------------------------------------------------------------ apps for everyone
export function SuperApps({ d }: { d: SuperData }) {
  const f = useFeatures();
  // Turning an app off is asked about first, with how many teachers have it because it is on for everyone.
  const change = async (k: { k: string; name: string }, v: boolean) => {
    const orgOf = (t: Teacher) => d.orgs.find((o) => o.id === d.accounts[t.uid]?.org) ?? null;
    const n = v ? 0 : d.teachers.filter((t) => { const s = appSwitch(k.k, { features: d.accounts[t.uid]?.features, org: orgOf(t), everyone: f }); return s.on && s.from === 'everyone'; }).length;
    if (n && !(await askAppOff(k, plural(n, 'teacher')))) return;
    await setFeature(k.k, v);
  };
  return (
    <div className="hq-page">
      <PageHead title="Apps" lede="Turn an app off for everyone. You can still turn it on for one organisation or teacher." />
      <Panel>
        {APP_LIST.map((k) => {
          const own = Object.values(d.accounts).filter((a) => a.features?.[k.k] !== undefined).length;
          const offIn = d.orgs.filter((o) => o.allow?.apps?.[k.k] === false || o.policy?.apps?.[k.k] === false);
          const notes = [own ? `${plural(own, 'teacher')} with a different setting` : '', offIn.length ? `off in ${offIn.map((o) => o.name).join(', ')}` : ''].filter(Boolean).join('; ');
          return (
            <Setting key={k.k} title={k.name} about={notes ? `${k.about}. ${notes.charAt(0).toUpperCase() + notes.slice(1)}.` : k.about}>
              <Switch on={f[k.k] ?? appDefault(k.k)} onChange={(v) => void change(k, v)} label={`${k.name} for everyone`} />
            </Setting>
          );
        })}
      </Panel>
      <Panel title="Recording online lessons">
        <LessonRecordingSwitches />
      </Panel>
      <Panel title="Pronunciation feedback">
        <PronunciationSwitch />
      </Panel>
      <Panel title="Rooms in online lessons">
        <LessonScreenSwitch />
      </Panel>
      <Panel title="What runs calls">
        <CallTools />
      </Panel>
    </div>
  );
}

// The call inside online lessons, or the call window as it was before.
function LessonScreenSwitch() {
  const on = useLessonScreen();
  const [note, setNote] = useState('');
  const change = async (v: boolean) => {
    setNote('');
    try {
      await setLessonScreen(v);
      if (!v) setNote('Calls that have already started will carry on.');
    } catch {
      setNote('We couldn’t change this setting. Check your connection and try again.');
    }
  };
  return (
    <Setting title="Call inside the lesson" about="Shows people, groups and answers next to the task in an online lesson. If you turn this setting off, everyone goes back to the call window. If learners are in groups, bring them back first.">
      {note && <span className="hint" role="status">{note}</span>}
      <Switch on={on !== false} disabled={on === null} onChange={(v) => void change(v)} label="Call inside the lesson" />
    </Setting>
  );
}

export function SuperDefaults() {
  return (
    <div className="hq-page">
      <PageHead title="Sounds for everyone" lede="Every teacher gets these sound effects and recordings unless they add their own." />
      <Panel title="Voice samples">
        <VoicePreviews />
      </Panel>
      <Panel title="Sound effects">
        <SfxSettings everyone />
      </Panel>
      <Panel title="Sounds of English">
        <SoundRecordings everyone />
      </Panel>
      <Panel title="Recording together">
        <StudioLimit />
      </Panel>
    </div>
  );
}

// Recording online lessons is off everywhere until it is turned on here. The server checks it too.
function LessonRecordingSwitches() {
  const [s, setS] = useState<RecordingSwitches | null>(null);
  const [error, setError] = useState('');
  useEffect(() => watchRecordingSwitches(setS), []);
  const save = (patch: RecordingSwitches) => (setError(''), void saveRecordingSwitches(patch).catch(() => setError('We couldn’t save your changes. Check your connection and try again.')));
  return (
    <>
      <p className="hint">Daily charges for recording and storage. While recording is off, nobody can use it and there’s no cost.</p>
      <Setting title="Allow recording" about="Each organisation’s admins then turn recording on for their teachers in Rules. Until then, it stays off.">
        <Switch on={s?.on === true} onChange={(v) => save({ on: v })} label="Allow recording" />
      </Setting>
      {s?.on && (
        <Setting title="Teachers with no organisation can record" about="Off until you turn it on.">
          <Switch on={s.solo === true} onChange={(v) => save({ solo: v })} label="Teachers with no organisation can record" />
        </Setting>
      )}
      {error && <span className="error" role="alert">{error}</span>}
    </>
  );
}

// Suggested feedback on learners' recordings. Without it teachers listen and write their own.
function PronunciationSwitch() {
  const [on, setOn] = useState<boolean | null>(null), [error, setError] = useState(''), [ready, setReady] = useState<boolean | null>(null);
  useEffect(() => onSnapshot(doc(db, 'admin', 'pronunciation'), (s) => setOn(s.data()?.on === true), () => setError('We couldn’t read this setting. Check your connection.')), []);
  useEffect(() => { let here = true; setReady(null); if (on) void askReady().then((r) => here && setReady(r.ready), () => {}); return () => { here = false; }; }, [on]);
  const save = (v: boolean) => (setError(''), void setDoc(doc(db, 'admin', 'pronunciation'), { on: v, at: serverTimestamp() }, { merge: true }).catch(() => setError('We couldn’t save your changes. Check your connection and try again.')));
  return (
    <>
      <p className="hint">When a teacher asks for a suggestion, the recording is sent to Microsoft’s speech service. Microsoft charges by the minute. Teachers check every suggestion before learners see it.</p>
      <Setting title="Suggest feedback on recordings" about="Listening, recording and teachers’ own feedback all work without suggestions.">
        <Switch on={on === true} onChange={save} label="Suggest feedback on recordings" />
      </Setting>
      {on && ready === false && <span className="hint" role="status">The speech service has no key yet, so teachers don’t see suggestions. Add its key and region in <Link to="/admin?tab=ai-keys">AI keys</Link>, under Microsoft Azure Speech.</span>}
      {error && <span className="error" role="alert">{error}</span>}
    </>
  );
}

// How long one recording in the recording studio may last, for every teacher.
function StudioLimit() {
  const [minutes, setMinutes] = useState<number | null>(null);
  const [draft, setDraft] = useState('');
  const [note, setNote] = useState('');
  useEffect(() => watchStudioLimit((m) => { setMinutes(m); setDraft(String(m)); }), []);
  const n = Number(draft);
  const ok = Number.isInteger(n) && n >= 1 && n <= 180;
  const save = async () => {
    setNote('');
    try { await setStudioLimit(n); setNote(`Recordings now stop after ${n === 1 ? '1 minute' : `${n} minutes`}.`); }
    catch { setNote('We couldn’t save your changes. Check your connection and try again.'); }
  };
  return (
    <div className="hq-row-form">
      <p className="hint">When teachers record together, the recording stops at this limit. The usual limit is {DEFAULT_STUDIO_MINUTES} minutes.</p>
      <label className="field">
        <span>Longest recording, in minutes</span>
        <input type="number" min={1} max={180} value={draft} onChange={(e) => { setDraft(e.target.value); setNote(''); }} style={{ maxWidth: 140 }} />
      </label>
      {!ok && draft !== '' && <span className="error">Choose a whole number from 1 to 180.</span>}
      <span className="pe-actions">
        <button type="button" className="btn primary" disabled={!ok || n === minutes} onClick={() => void save()}>Save</button>
        {note && <span className="hint" role="status">{note}</span>}
      </span>
    </div>
  );
}
