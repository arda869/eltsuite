import { WinActions } from '../../components/Window';
import { usePhone } from '../../lib/useMedia';
import { openNext, type MenuItem } from '../../components/ContextMenu';
import { copyText } from '../../lib/copyText';
import { useMemo, useRef, useState } from 'react';
import { useAuth } from '../../lib/auth';
import { MultiSelect, Select } from '../../components/Select';
import { ProfileIcon } from '../../components/ProfileIcons';
import { MoreButton } from '../../components/MoreButton';
import { InviteCodes } from './InviteCodes';
import { UiIcon } from '../../components/UiIcon';
import { Chevron } from '../../components/Chevron';
import { Avatar } from '../../components/avatars';
import { ask, closeUnlessTyped } from '../../lib/ask';
import {
  ADMIN_CAN,
  ADMIN_SEE,
  addOrgAdmin,
  answerOf,
  cancelInvite,
  changeInvite,
  inviteAsAdmin,
  inviteLink,
  inviteTeachers,
  limitMessage,
  orgLimit,
  orgUsed,
  orgWith,
  profileFieldsOf,
  removeOrgAdmin,
  resendInvite,
  saveTags,
  setJobTitle,
  setTeacherGb,
  setTeacherOrg,
  setTeacherTags,
  setTrainer,
  useTeacherProfile,
  type OrgInvite,
  libName,
} from '../../lib/admin';
import { GB, BulkBar, Check, PhoneRows, Drawer, DrawerPart, Empty, GbInput, Meter, PageHead, Panel, Pills, Search, Sheet, Switch, TextInput, Who, ago, daysSince, fmtBytes, fmtGb, plural, useNote, useSelection } from './ui';
import { AskEltSuite } from './AskEltSuite';
import { LeaveWindow, type Leaver } from './LeaveWindow';
import { fromText, type InviteRow } from './inviteList';
import { WAIT_DAYS, andWaiting, orgGbOf, teachesIn } from './attention';
import { saveOrgWorkbook } from './sheets';
import type { Go, OrgData } from './types';

const isAdmin = (d: OrgData, email: string) => d.org.adminEmails.includes(email.toLowerCase());

// ------------------------------------------------------------------ teachers
export function OrgTeachers({ d, params, go }: { d: OrgData; params: URLSearchParams; go: Go }) {
  const { org, classes, accounts, pics, owner } = d;
  const [q, setQ] = useState(params.get('q') || '');
  const [toast, say] = useNote();
  const [sheet, setSheet] = useState<'' | 'space' | 'add'>('');
  const [leaving, setLeaving] = useState<Leaver[] | null>(null);
  const phone = usePhone(), [spaceFor, setSpaceFor] = useState<string[]>([]);
  const f = params.get('f') || 'all';
  const open = params.get('t') || '';
  const active = classes.filter((c) => c.status === 'active');
  const rows = useMemo(
    () =>
      Object.entries(org.teachers)
        .map(([uid, t]) => {
          const mine = active.filter((c) => teachesIn(c, uid));
          const gb = orgGbOf(org, uid);
          const used = accounts[uid]?.usedBytes ?? 0;
          return { uid, t, classes: mine.length, learners: mine.reduce((n, c) => n + (c.learnerCount ?? 0), 0), gb, used, full: !!accounts[uid]?.over || used >= gb * GB * 0.9, admin: isAdmin(d, t.email) };
        })
        .sort((a, b) => (a.t.name || a.t.email).localeCompare(b.t.name || b.t.email)),
    [org, classes, accounts], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const tags = Object.entries(org.tags ?? {}).sort((a, b) => a[1].name.localeCompare(b[1].name));
  const FILTERS: Record<string, (r: (typeof rows)[number]) => boolean> = {
    all: () => true,
    noclass: (r) => !r.classes,
    space: (r) => r.full,
    ...(org.allow?.trainers ? { trainers: (r) => !!r.t.trainer } : {}),
    admins: (r) => r.admin,
    ...Object.fromEntries(tags.map(([id]) => [`tag:${id}`, (r: (typeof rows)[number]) => !!r.t.tags?.includes(id)])),
  };
  const pills = [
    { v: 'all', label: 'Everyone' },
    { v: 'noclass', label: 'Without a class' },
    { v: 'space', label: 'Nearly out of space' },
    ...(org.allow?.trainers ? [{ v: 'trainers', label: 'Teacher trainers' }] : []),
    { v: 'admins', label: 'Admins' },
    ...tags.map(([id, t]) => ({ v: `tag:${id}`, label: t.name })),
  ].map((p) => ({ ...p, n: rows.filter(FILTERS[p.v] ?? (() => true)).length }));
  const s = q.trim().toLowerCase();
  const shown = rows.filter((r) => (FILTERS[f] ?? FILTERS.all)(r) && (!s || `${r.t.name} ${r.t.email} ${r.t.title ?? ''}`.toLowerCase().includes(s)));
  const sel = useSelection(shown.map((r) => r.uid));
  const chosen = [...sel.sel];
  const setFilter = (v: string) => go({ tab: 'teachers', f: v === 'all' ? '' : v, replace: true });
  const nameOf = (uid: string) => org.teachers[uid]?.name || org.teachers[uid]?.email || 'A teacher';
  const bulkTag = async (id: string, on: boolean) => {
    await Promise.all(chosen.map((uid) => { const now = org.teachers[uid]?.tags ?? []; return setTeacherTags(org, uid, on ? [...new Set([...now, id])] : now.filter((x) => x !== id)); }));
    d.note(`${on ? 'Tagged' : 'Took the tag off'} ${plural(chosen.length, 'teacher')}`, org.tags?.[id]?.name ?? '');
    say(`${org.tags?.[id]?.name ?? 'The tag'}: ${on ? 'added to' : 'removed from'} ${plural(chosen.length, 'teacher')}.`);
  };
  const bulkTrainer = async (on: boolean) => {
    await Promise.all(chosen.map((uid) => setTrainer(org, uid, on)));
    d.note(on ? `Made ${plural(chosen.length, 'teacher')} teacher trainers` : `Removed the trainer role from ${plural(chosen.length, 'teacher')}`, chosen.map(nameOf).join(', '));
    say(on ? `${plural(chosen.length, 'teacher trainer')} now.` : 'Done.');
  };
  // An admin of the organisation is removed by ELT Suite, which chooses its admins.
  const removable = chosen.filter((uid) => org.teachers[uid] && (owner || !isAdmin(d, org.teachers[uid].email)));
  const exportThem = (uids?: string[]) => void saveOrgWorkbook(org, classes, accounts, d.invites, 'teachers', uids);
  const invite = { label: 'Invite teachers', onClick: () => go({ tab: 'invites', new: '1' }) };
  const setSpace = (uids: string[]) => (setSpaceFor(uids), setSheet('space'));
  const pickTag = (on: boolean): MenuItem => ({ label: on ? 'Add a tag' : 'Remove a tag', icon: 'groups', next: true, onClick: () => openNext(tags.map(([id, t]) => ({ label: t.name, onClick: () => void bulkTag(id, on) }))) });
  // On a phone a teacher opens over the list, on the list’s own step, so one Back is the list again.
  const openRow = (uid: string) => go({ tab: 'teachers', f: f === 'all' ? '' : f, t: uid, replace: phone });
  const remove = (uids: string[]) => setLeaving(uids.map((uid) => ({ uid, name: nameOf(uid), from: org })));
  return (
    <div className="hq-page">
      <PageHead
        title="Teachers"
        lede={`${plural(rows.length, 'teacher')} in ${org.name}. They’re automatically colleagues and can see each other’s job titles${org.policy?.profiles ? ' and profiles' : ''}.`}
        main={invite}
        more={[{ label: 'Download the list for Excel', icon: 'export', disabled: !rows.length, onClick: () => exportThem() }, ...(owner ? [{ label: 'Add a teacher with an account', icon: 'person', onClick: () => setSheet('add') }] : [])]}
        actions={
          <>
            <button type="button" className="btn" onClick={() => exportThem()}>
              <UiIcon name="export" size={15} /> Export
            </button>
            {owner && (
              <button type="button" className="btn" onClick={() => setSheet('add')}>
                Add a teacher with an account
              </button>
            )}
          </>
        }
      />
      <div className="hq-tools">
        <Search value={q} onChange={setQ} placeholder="Search by name, email or job title" label="Search teachers" />
        <Pills value={f} options={pills} onChange={setFilter} label="Show" />
      </div>
      {!rows.length ? (
        <Empty title="No teachers yet" text={`Invite the teachers of ${org.name}. They get an email with a link to join.`} action={<button type="button" className="btn primary" onClick={() => go({ tab: 'invites', new: '1' })}>Invite teachers</button>} />
      ) : !shown.length ? (
        <Empty title="Nobody here" text="No teacher matches. Try another filter or search." action={<button type="button" className="btn" onClick={() => (setQ(''), setFilter('all'))}>Show everyone</button>} />
      ) : phone ? (
        <PhoneRows label="Teachers" sel={sel} rows={shown.map((r) => ({
          id: r.uid, name: r.t.name || r.t.email, pic: <Avatar k={pics[r.uid]} name={r.t.name || r.t.email} size={40} />, open: () => openRow(r.uid),
          line: [r.t.title || r.t.email, r.classes ? plural(r.classes, 'class', 'classes') : 'No classes', r.learners ? plural(r.learners, 'learner') : ''].filter(Boolean).join(' · '),
          chips: [...(r.admin ? [{ label: 'Admin' }] : []), ...(r.t.trainer && org.allow?.trainers ? [{ label: 'Teacher trainer' }] : []), ...(r.full ? [{ label: `${fmtBytes(r.used)} of ${fmtGb(r.gb)}`, late: true }] : [])],
          menu: () => [{ label: 'Change their space', icon: 'archive', onClick: () => setSpace([r.uid]) }, ...(owner || !r.admin ? ['sep' as const, { label: `Remove from ${org.name}…`, icon: 'trash', danger: true, onClick: () => remove([r.uid]) }] : [])],
        }))} />
      ) : (
        <div className="hq-table-wrap">
          <table className="hq-table">
            <thead>
              <tr>
                <th className="hq-c-check">
                  <Check checked={sel.every} mixed={sel.some && !sel.every} onChange={sel.all} label="Select every teacher shown" />
                </th>
                <th>Teacher</th>
                <th>Tags</th>
                <th className="hq-n">Classes</th>
                <th className="hq-n">Learners</th>
                <th>Space</th>
                <th className="hq-c-go">
                  <span className="hq-sr">Open</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.uid} className={sel.has(r.uid) ? 'hq-picked' : ''} onClick={() => go({ tab: 'teachers', f: f === 'all' ? '' : f, t: r.uid })}>
                  <td className="hq-c-check" data-label="">
                    <Check checked={sel.has(r.uid)} onChange={(v) => sel.toggle(r.uid, v)} label={`Select ${r.t.name || r.t.email}`} />
                  </td>
                  <td data-label="Teacher">
                    <button type="button" className="hq-row-open" onClick={(e) => (e.stopPropagation(), go({ tab: 'teachers', f: f === 'all' ? '' : f, t: r.uid }))}>
                      <Who name={r.t.name || r.t.email} sub={r.t.title || r.t.email} pic={pics[r.uid]} />
                    </button>
                    <span className="hq-roles">
                      {r.admin && <span className="hq-chip">Admin</span>}
                      {r.t.trainer && org.allow?.trainers && <span className="hq-chip">Teacher trainer</span>}
                    </span>
                  </td>
                  <td data-label="Tags">
                    <span className="hq-tags">{(r.t.tags ?? []).map((x) => org.tags?.[x] && <span key={x} className="hq-tag">{org.tags[x].name}</span>)}</span>
                  </td>
                  <td className="hq-n" data-label="Classes">
                    {r.classes || <span className="hq-quiet">None</span>}
                  </td>
                  <td className="hq-n" data-label="Learners">
                    {r.learners}
                  </td>
                  <td data-label="Space">
                    <span className="hq-space">
                      <Meter used={r.used} of={r.gb * GB} small />
                      <span>
                        {fmtBytes(r.used)} of {fmtGb(r.gb)}
                      </span>
                    </span>
                  </td>
                  <td className="hq-c-go" aria-hidden="true">
                    <Chevron side size={12} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <BulkBar n={chosen.length} what={['teacher', 'teachers']} onClear={sel.clear} onAll={() => sel.all(true)} menu={() => [
        ...(tags.length ? [pickTag(true), pickTag(false), 'sep' as const] : []),
        { label: 'Change their space', icon: 'archive', onClick: () => setSpace(chosen) },
        ...(org.allow?.trainers ? [{ label: 'Make them teacher trainers', icon: 'person', onClick: () => void bulkTrainer(true) }, { label: 'Not teacher trainers', icon: 'person', onClick: () => void bulkTrainer(false) }] : []),
        { label: 'Download for Excel', icon: 'export', onClick: () => exportThem(chosen) },
        ...(removable.length ? ['sep' as const, { label: `Remove from ${org.name}…`, hint: removable.length < chosen.length ? `${removable.length} of ${chosen.length}. Only ELT Suite can remove an admin.` : undefined, why: true, icon: 'trash', danger: true, onClick: () => remove(removable) }] : []),
      ]}>
        {tags.length > 0 && <Select value="" placeholder="Add a tag" options={tags.map(([id, t]) => ({ v: id, label: t.name }))} onChange={(v) => void bulkTag(v, true)} label="Add a tag to the selected teachers" />}
        {tags.length > 0 && <Select value="" placeholder="Remove a tag" options={tags.map(([id, t]) => ({ v: id, label: t.name }))} onChange={(v) => void bulkTag(v, false)} label="Remove a tag from the selected teachers" />}
        <button type="button" className="btn small-btn" onClick={() => setSpace(chosen)}>
          Space
        </button>
        {org.allow?.trainers && (
          <>
            <button type="button" className="btn small-btn" onClick={() => void bulkTrainer(true)}>
              Make teacher trainers
            </button>
            <button type="button" className="btn small-btn" onClick={() => void bulkTrainer(false)}>
              Not trainers
            </button>
          </>
        )}
        <button type="button" className="btn small-btn" onClick={() => exportThem(chosen)}>
          Export
        </button>
        {removable.length > 0 && (
          <button type="button" className="btn small-btn danger" onClick={() => remove(removable)}>
            Remove{removable.length < chosen.length ? ` ${removable.length}, not the admins` : ''}
          </button>
        )}
      </BulkBar>
      <TagsPanel d={d} />
      {open && org.teachers[open] && <TeacherDrawer d={d} uid={open} onClose={() => go({ tab: 'teachers', f: f === 'all' ? '' : f, replace: true })} go={go} onRemove={() => remove([open])} />}
      {leaving && <LeaveWindow who={leaving} byName={d.me.name} onClose={() => setLeaving(null)} onDone={(m) => { setLeaving(null); sel.clear(); say(m); if (open) go({ tab: 'teachers', f: f === 'all' ? '' : f, replace: true }); }} />}
      {sheet === 'space' && <BulkSpace d={d} uids={spaceFor} onClose={() => setSheet('')} onDone={(m) => (say(m), setSheet(''))} />}
      {sheet === 'add' && <AddExisting d={d} onClose={() => setSheet('')} onDone={(m) => (say(m), setSheet(''))} />}
      {toast}
    </div>
  );
}

function BulkSpace({ d, uids, onClose, onDone }: { d: OrgData; uids: string[]; onClose: () => void; onDone: (m: string) => void }) {
  const [gb, setGb] = useState(String(d.org.perTeacherGb ?? 1));
  const n = Number(gb);
  const ok = gb.trim() !== '' && Number.isFinite(n) && n >= 0 && n <= d.org.limitGb;
  const save = async (v: number | null) => {
    await Promise.all(uids.map((uid) => setTeacherGb(d.org, uid, v)));
    d.note(v === null ? `Set the space back to the default for ${plural(uids.length, 'teacher')}` : `Set the space for ${plural(uids.length, 'teacher')} to ${v} GB`);
    onDone(v === null ? `${plural(uids.length, 'teacher')} back to ${fmtGb(d.org.perTeacherGb ?? 1)}, the default.` : `${plural(uids.length, 'teacher')} have ${v} GB each now.`);
  };
  return (
    <Sheet title={`Space for ${plural(uids.length, 'teacher')}`} onClose={onClose}>
      <label className="field">
        <span>GB for each</span>
        <input type="number" min={0} max={d.org.limitGb} value={gb} onChange={(e) => setGb(e.target.value)} />
      </label>
      <span className="hint">The default for everyone is {fmtGb(d.org.perTeacherGb ?? 1)}. {d.org.name} has {fmtGb(d.org.limitGb)} in all.</span>
      <WinActions note={<button type="button" className="btn link small" onClick={() => void save(null)}>
          Back to the default
        </button>}>
        <button type="button" className="btn" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="btn primary" disabled={!ok} onClick={() => void save(n)}>
          Save
        </button>
      </WinActions>
    </Sheet>
  );
}

// The owner adds a teacher who already has an account, at once.
function AddExisting({ d, onClose, onDone }: { d: OrgData; onClose: () => void; onDone: (m: string) => void }) {
  const [add, setAdd] = useState('');
  const [moving, setMoving] = useState<Leaver | null>(null);
  const free = d.allTeachers.filter((t) => !d.org.teachers[t.uid]);
  const chosen = d.allTeachers.find((t) => t.uid === add), from = orgWith(add, d.allAccounts[add]?.org, d.orgs);
  const go = async () => {
    const t = d.allTeachers.find((x) => x.uid === add);
    if (!t) return;
    // In another organisation: they leave its classes too, so who takes them over comes first.
    if (from) return setMoving({ uid: t.uid, name: t.name || t.email, from });
    await setTeacherOrg(t, d.org);
    d.note('Added a teacher', t.name || t.email);
    onDone(`${t.name || t.email} is in ${d.org.name} now.`);
  };
  if (moving) return <LeaveWindow who={[moving]} to={d.org} byName={d.me.name} onClose={onClose} onDone={(m) => (d.note('Added a teacher', moving.name), onDone(m))} />;
  return (
    <Sheet title="Add a teacher with an account" onClose={onClose}>
      <span className="hint">They join {d.org.name} straight away, with its plan and space, and leave their current organisation and its classes. To ask them first, send an invitation instead.</span>
      {chosen && from && <span className="hint" role="status">{chosen.name || chosen.email} is in {from.name} now. Next, you choose who takes over the classes there.</span>}
      <Select value={add} search placeholder="Choose a teacher…" options={free.map((t) => ({ v: t.uid, label: t.name || t.email, hint: t.email + (d.allAccounts[t.uid]?.org ? ` · now in ${d.orgs.find((o) => o.id === d.allAccounts[t.uid]?.org)?.name ?? 'another organisation'}` : '') }))} onChange={setAdd} label="Teacher to add" />
      <WinActions>
        <button type="button" className="btn" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="btn primary" disabled={!add} onClick={() => void go()}>
          {from ? 'Next' : `Add to ${d.org.name}`}
        </button>
      </WinActions>
    </Sheet>
  );
}

function TeacherDrawer({ d, uid, onClose, go, onRemove }: { d: OrgData; uid: string; onClose: () => void; go: Go; onRemove: () => void }) {
  const { org, owner } = d;
  const t = org.teachers[uid];
  const prof = useTeacherProfile(uid);
  const mine = d.classes.filter((c) => teachesIn(c, uid));
  const gb = orgGbOf(org, uid);
  const used = d.accounts[uid]?.usedBytes ?? 0;
  const inv = d.invites.find((i) => i.id === t.invite) ?? d.invites.find((i) => i.uid === uid && i.status === 'accepted');
  const fields = profileFieldsOf(org.policy).filter((x) => x.on);
  const name = t.name || t.email;
  const tagOptions = Object.entries(org.tags ?? {}).map(([id, x]) => ({ v: id, label: x.name }));
  return (
    <Drawer
      back="Teachers"
      title={name}
      sub={t.email}
      pic={<Avatar k={d.pics[uid]} name={name} size={46} />}
      onClose={onClose}
      foot={
        owner || !isAdmin(d, t.email) ? (
          <button type="button" className="btn small-btn danger" onClick={onRemove}>
            Remove from {org.name}
          </button>
        ) : (
          <span className="hq-asks">
            <span className="hint">{name} is an admin of {org.name}. Only ELT Suite can remove an admin.</span>
            <AskEltSuite org={org.name} subject={`take ${name} out`} about={`Tell us ${name} has left ${org.name}, and who takes over the classes. We’ve started the email for you.`} say={[`Please remove this teacher from ${org.name}: ${t.name ? `${t.name} (${t.email})` : t.email}.`, 'Who takes over the classes: ']} />
          </span>
        )
      }
    >
      <div className="hq-dfacts">
        {isAdmin(d, t.email) && <span className="hq-chip">Admin</span>}
        {t.trainer && org.allow?.trainers && <span className="hq-chip">Teacher trainer</span>}
        <span className="hint">{inv?.answeredAt ? `Joined ${ago(inv.answeredAt)}` : 'Added by ELT Suite'}</span>
      </div>
      <DrawerPart title="Job and groups">
        <label className="field">
          <span>Job title</span>
          <TextInput value={t.title ?? ''} placeholder="For example: Senior teacher" label="Job title" onSave={(v) => void setJobTitle(org, uid, v).then(() => d.note('Changed a job title', `${name}: ${v || 'none'}`))} />
        </label>
        <div className="field">
          <span>Tags</span>
          <MultiSelect value={t.tags ?? []} options={tagOptions} onChange={(v) => void setTeacherTags(org, uid, v).then(() => d.note('Changed tags', `${name}: ${v.map((x) => org.tags?.[x]?.name).filter(Boolean).join(', ') || 'none'}`))} label={`Tags for ${name}`} none="No tags" foot="Tags decide who can see parts of the library." createLabel="New tag…" onCreate={async (n) => { const id = 't' + Date.now().toString(36); await saveTags(org, { ...(org.tags ?? {}), [id]: { name: n.slice(0, 40) } }); d.note('Made a tag', n); return id; }} />
        </div>
        {org.allow?.trainers && (
          <div className="hq-set">
            <span className="hq-set-t">
              <b>Teacher trainer</b>
              <span>Makes teacher training classes for the other teachers.</span>
            </span>
            <Switch on={!!t.trainer} onChange={(v) => void setTrainer(org, uid, v).then(() => d.note(v ? 'Made a teacher trainer' : 'Removed the trainer role from a teacher', name))} label={`${name} is a teacher trainer`} />
          </div>
        )}
        {owner && (
          <div className="hq-set">
            <span className="hq-set-t">
              <b>Admin</b>
              <span>Runs {org.name} in Organisation admin.</span>
            </span>
            <Switch on={isAdmin(d, t.email)} onChange={(v) => void (v ? addOrgAdmin(org, t.email) : removeOrgAdmin(org, t.email.toLowerCase())).then(() => d.note(v ? 'Made an admin' : 'Removed an admin', name))} label={`${name} is an admin`} />
          </div>
        )}
      </DrawerPart>
      <DrawerPart title="Space">
        <div className="hq-dspace">
          <Meter used={used} of={gb * GB} />
          <span>
            <b>{fmtBytes(used)}</b> used of {fmtGb(gb)}
            {d.accounts[uid]?.over ? ' · full' : ''}
          </span>
        </div>
        <div className="hq-set">
          <span className="hq-set-t">
            <b>Space for {t.name?.split(' ')[0] || 'them'}</b>
            <span>{t.gb === undefined ? `The default, ${fmtGb(org.perTeacherGb ?? 1)}` : `Their own amount. The default is ${fmtGb(org.perTeacherGb ?? 1)}.`}</span>
          </span>
          <GbInput value={gb} max={org.limitGb} label={`Space for ${name} in GB`} onSave={(v) => void setTeacherGb(org, uid, v).then(() => d.note('Changed a teacher’s space', `${name}: ${v} GB`))} />
        </div>
        {t.gb !== undefined && (
          <button type="button" className="btn link small" onClick={() => void setTeacherGb(org, uid, null).then(() => d.note('Set a teacher’s space back to the default', name))}>
            Back to the default
          </button>
        )}
      </DrawerPart>
      <DrawerPart title={mine.length ? `Classes (${mine.length})` : 'Classes'}>
        {mine.length ? (
          <ul className="hq-dlist">
            {mine.map((c) => (
              <li key={c.id}>
                <button type="button" onClick={() => go({ tab: 'classes', c: c.id })}>
                  <b>{c.name}</b>
                  <span>
                    {c.level} · {plural(c.learnerCount ?? 0, 'learner')}
                    {c.teacherId !== uid ? ' · co-teacher' : ''}
                    {c.status === 'archived' ? ' · archived' : ''}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="hint">No classes yet.{d.org.policy?.createClasses === false ? ' Make one for them in Classes.' : ''}</p>
        )}
      </DrawerPart>
      {org.policy?.profiles && (
        <DrawerPart title="Profile">
          {prof === undefined ? (
            <p className="hint">Opening…</p>
          ) : fields.some((x) => answerOf(prof, x.id)) ? (
            <dl className="hq-dprof">
              {fields
                .filter((x) => answerOf(prof, x.id))
                .map((x) => (
                  <div key={x.id}>
                    <dt>
                      <ProfileIcon name={x.icon} size={15} /> {x.label}
                    </dt>
                    <dd>{answerOf(prof, x.id)}</dd>
                  </div>
                ))}
            </dl>
          ) : (
            <p className="hint">Not filled in yet. Teachers write it in Settings.</p>
          )}
        </DrawerPart>
      )}
    </Drawer>
  );
}

// Tags: groups of teachers (a team, a site, a level), for setting library access in one go.
function TagsPanel({ d }: { d: OrgData }) {
  const { org } = d;
  const [edit, setEdit] = useState('');
  const [add, setAdd] = useState('');
  const tags = Object.entries(org.tags ?? {}).sort((a, b) => a[1].name.localeCompare(b[1].name));
  const count = (id: string) => Object.values(org.teachers).filter((t) => t.tags?.includes(id)).length;
  const remove = async (id: string) => {
    const name = org.tags?.[id]?.name ?? '';
    if (!(await ask(`Delete the tag ${name}? Teachers may lose access to library folders shared with this tag. Nothing else changes for them. You can’t undo this.`, { ok: 'Delete tag' }))) return;
    const next = { ...(org.tags ?? {}) };
    delete next[id];
    await saveTags(org, next);
    await Promise.all(Object.entries(org.teachers).filter(([, t]) => t.tags?.includes(id)).map(([uid, t]) => setTeacherTags(org, uid, (t.tags ?? []).filter((x) => x !== id))));
    d.note('Deleted a tag', name);
  };
  const make = () => {
    const n = add.trim().slice(0, 40);
    if (!n) return;
    void saveTags(org, { ...(org.tags ?? {}), ['t' + Date.now().toString(36)]: { name: n } }).then(() => d.note('Made a tag', n));
    setAdd('');
  };
  return (
    <Panel title="Tags" className="hq-tagpanel">
      <p className="hint">Group teachers by team, site or level. You can share library folders with a tag. To tag several teachers, select them above.</p>
      <div className="hq-taglist">
        {tags.map(([id, t]) =>
          edit === id ? (
            <input key={id} className="hq-in hq-tag-in" autoFocus defaultValue={t.name} aria-label={`New name for ${t.name}`} onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== t.name) void saveTags(org, { ...(org.tags ?? {}), [id]: { name: v.slice(0, 40) } }).then(() => d.note('Renamed a tag', `${t.name} to ${v}`)); setEdit(''); }} onKeyDown={(e) => { if (e.key === 'Escape') e.currentTarget.value = t.name; if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur(); }} />
          ) : (
            <span key={id} className="hq-tagbig">
              <button type="button" onClick={() => setEdit(id)} aria-label={`Rename ${t.name}`}>
                {t.name} <span className="hq-tag-n">{count(id)}</span>
              </button>
              <button type="button" className="hq-tag-x" onClick={() => void remove(id)} aria-label={`Delete ${t.name}`}>
                <UiIcon name="close" size={12} />
              </button>
            </span>
          ),
        )}
        <input className="hq-in hq-tag-in" value={add} onChange={(e) => setAdd(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && make()} onBlur={make} placeholder="New tag" aria-label="New tag" maxLength={40} />
      </div>
    </Panel>
  );
}

// ------------------------------------------------------------------ invitations
const statusOf = (i: OrgInvite) => (i.status === 'accepted' ? 'Joined' : i.status === 'declined' ? 'Said no' : !i.mailed ? 'Email on its way' : i.existing ? 'Asked to join' : 'Finishing their account');

// Asks, then takes invitations back. False when the answer was no.
async function askTakeBack(d: OrgData, list: OrgInvite[]) {
  if (!(await ask(list.length === 1 ? `Cancel the invitation to ${list[0].name || list[0].email}? The link will stop working.` : `Cancel ${plural(list.length, 'invitation')}? The links will stop working.`, { ok: list.length === 1 ? 'Cancel invitation' : 'Cancel invitations', cancel: list.length === 1 ? 'Keep it' : 'Keep them', danger: true }))) return false;
  await Promise.all(list.map((i) => cancelInvite(i.id)));
  d.note(`Cancelled ${plural(list.length, 'invitation')}`, list.map((i) => i.name || i.email).join(', '));
  return true;
}

export function OrgInvites({ d, params, go }: { d: OrgData; params: URLSearchParams; go: Go }) {
  const { org, invites } = d;
  const [toast, say] = useNote();
  const f = params.get('f') || 'waiting';
  const inviting = params.get('new') === '1';
  const byCode = params.get('way') === 'code' || params.get('tab') === 'codes';
  const [makingCode, setMakingCode] = useState(false);
  const groups: Record<string, (i: OrgInvite) => boolean> = {
    waiting: (i) => i.status === 'pending',
    old: (i) => i.status === 'pending' && daysSince(i.at) >= WAIT_DAYS,
    answered: (i) => i.status !== 'pending',
    all: () => true,
  };
  const pills = [
    { v: 'waiting', label: 'Waiting' },
    { v: 'old', label: 'Waiting more than a week' },
    { v: 'answered', label: 'Answered' },
    { v: 'all', label: 'All' },
  ].map((p) => ({ ...p, n: invites.filter(groups[p.v]).length }));
  const shown = invites.filter(groups[f] ?? groups.waiting);
  const sel = useSelection(shown.filter((i) => i.status === 'pending').map((i) => i.id)), phone = usePhone();
  // An invitation as an admin is a super admin's to make, so to change too (firestore.rules).
  const [changing, setChanging] = useState<OrgInvite | null>(null), { owner } = d;
  const rowMenu = (i: OrgInvite): MenuItem[] => [...(owner || !i.admin ? [{ label: 'Edit the invitation…', onClick: () => setChanging(i) }] : []), ...(i.mailed ? [{ label: 'Send the email again', onClick: () => void again([i]) }, 'sep' as const] : []), { label: 'Cancel the invitation', danger: true, onClick: () => void takeBack([i]) }];
  const copyLink = (i: OrgInvite) => void copyText(inviteLink(i.id)).then(() => say(`The link for ${i.name || i.email} is copied.`));
  const chosen = invites.filter((i) => sel.has(i.id));
  const again = async (list: OrgInvite[]) => {
    const mailed = list.filter((i) => i.mailed && i.status === 'pending');
    await Promise.all(mailed.map((i) => resendInvite(i.id)));
    if (mailed.length) d.note(`Sent ${plural(mailed.length, 'invitation')} again`, mailed.map((i) => i.name || i.email).join(', '));
    say(mailed.length ? `Sending ${plural(mailed.length, 'invitation')} again.` : 'Those emails haven’t been sent yet. They’re in the queue.');
    sel.clear();
  };
  const takeBack = async (list: OrgInvite[]) => {
    if (await askTakeBack(d, list)) sel.clear();
  };
  return (
    <div className="hq-page">
      <PageHead
        title="Invitations"
        main={byCode ? { label: 'Make a code', onClick: () => setMakingCode(true) } : { label: 'Invite teachers', onClick: () => go({ tab: 'invites', f: f === 'waiting' ? '' : f, new: '1', replace: phone }) }}
        actions={byCode ? undefined : (
            <MoreButton label="More for invitations" items={() => [{ label: 'Download the list for Excel', icon: 'export', disabled: !invites.length, onClick: () => void saveOrgWorkbook(org, d.classes, d.accounts, invites, 'invites') }]} />
        )}
      />
      <div className="hq-way">
        <div className="seg" role="group" aria-label="How teachers join">
          <button type="button" className={byCode ? '' : 'on'} aria-pressed={!byCode} onClick={() => go({ tab: 'invites', replace: true })}>By email</button>
          <button type="button" className={byCode ? 'on' : ''} aria-pressed={byCode} onClick={() => go({ tab: 'invites', way: 'code', replace: true })}>With a code</button>
        </div>
        <p>{byCode ? 'Everyone can use the same code, which is handy at a staff meeting. Teachers with an account type it in Settings.' : 'Each teacher gets their own link. The email usually arrives within five minutes.'}</p>
      </div>
      {byCode ? <InviteCodes org={org} making={makingCode} onMaking={setMakingCode} /> : <>
      <div className="hq-tools">
        <Pills value={f} options={pills} onChange={(v) => go({ tab: 'invites', f: v === 'waiting' ? '' : v, replace: true })} label="Show" />
      </div>
      {!shown.length ? (
        <Empty
          title={invites.length ? (f === 'old' ? 'Nobody has waited more than a week' : f === 'answered' ? 'No answers yet' : 'Nobody is waiting') : 'No invitations yet'}
          text={invites.length ? 'Everyone has answered, or their email is being sent.' : `Invite the teachers of ${org.name} by email, one by one or from a list.`}
          action={<button type="button" className="btn primary" onClick={() => go({ tab: 'invites', new: '1' })}>Invite teachers</button>}
        />
      ) : phone ? (
        <PhoneRows label="Invitations" sel={sel} rows={shown.map((i) => ({
          id: i.id, name: i.name || i.email, pic: <Avatar name={i.name || i.email} size={40} />, fixed: i.status !== 'pending',
          line: `${statusOf(i)} · ${i.answeredAt ? ago(i.answeredAt) : `sent ${ago(i.at)}`}`,
          chips: [...(i.admin ? [{ label: 'Admin' }] : []), ...(i.status === 'pending' && daysSince(i.at) >= WAIT_DAYS ? [{ label: 'Waiting more than a week', late: true }] : [])],
          menu: () => [{ label: 'Copy link', icon: 'link', onClick: () => copyLink(i) }, ...rowMenu(i)],
        }))} />
      ) : (
        <div className="hq-table-wrap">
          <table className="hq-table">
            <thead>
              <tr>
                <th className="hq-c-check">{sel.some || shown.some((i) => i.status === 'pending') ? <Check checked={sel.every} mixed={sel.some && !sel.every} onChange={sel.all} label="Select every waiting invitation shown" /> : <span className="hq-sr">Select</span>}</th>
                <th>Teacher</th>
                <th>Sent</th>
                <th>Where it is</th>
                <th>
                  <span className="hq-sr">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((i) => {
                const waitDays = daysSince(i.at);
                return (
                  <tr key={i.id} className={(sel.has(i.id) ? 'hq-picked ' : '') + 'still'}>
                    <td className="hq-c-check" data-label="">
                      {i.status === 'pending' && <Check checked={sel.has(i.id)} onChange={(v) => sel.toggle(i.id, v)} label={`Select ${i.name || i.email}`} />}
                    </td>
                    <td data-label="Teacher">
                      <Who name={i.name || i.email} sub={[i.name ? i.email : '', i.title].filter(Boolean).join(' · ') || undefined} />
                      {i.admin && <span className="hq-roles"><span className="hq-chip">Admin</span></span>}
                    </td>
                    <td data-label="Sent">
                      <span className={i.status === 'pending' && waitDays >= WAIT_DAYS ? 'hq-late' : ''}>{ago(i.at)}</span>
                      <span className="hq-quiet"> by {i.byName}</span>
                    </td>
                    <td data-label="Where it is">
                      <span className={'hq-status ' + i.status}>{statusOf(i)}</span>
                      {i.answeredAt && <span className="hq-quiet"> {ago(i.answeredAt)}</span>}
                    </td>
                    <td className="hq-acts" data-label="">
                      {i.status === 'pending' && (
                        <>
                          <button type="button" className="btn small-btn" onClick={() => copyLink(i)}>Copy link</button>{' '}
                          <MoreButton label={`More for ${i.name || i.email}`} items={() => rowMenu(i)} />
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <BulkBar n={chosen.length} what={['invitation', 'invitations']} onClear={sel.clear} onAll={() => sel.all(true)} menu={() => [{ label: 'Send the emails again', onClick: () => void again(chosen) }, 'sep', { label: 'Cancel the invitations', danger: true, onClick: () => void takeBack(chosen) }]}>
        <button type="button" className="btn small-btn" onClick={() => void again(chosen)}>
          Send again
        </button>
        <button type="button" className="btn small-btn danger" onClick={() => void takeBack(chosen)}>
          Cancel invitation
        </button>
      </BulkBar>
      <details className="hq-told">
        <summary>What the invitation tells teachers <Chevron /></summary>
        <p>The admins of {org.name} can set:</p>
        <ul>
          {ADMIN_CAN.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
        <p>The admins can see: {ADMIN_SEE}</p>
      </details>
      </>}
      {changing && <InviteSheet d={d} was={changing} onClose={() => setChanging(null)} onSent={(n) => say(n ? 'The new invitation is on its way. The old link has stopped working.' : 'They’ve just answered the invitation, so it stays as it was.')} />}
      {inviting && <InviteSheet d={d} onClose={() => go({ tab: 'invites', f: f === 'waiting' ? '' : f, replace: true })} onSent={(n) => say(n ? `${plural(n, 'invitation')} on the way. Emails usually arrive within five minutes.` : 'They’ve already been invited but haven’t answered yet.')} />}
      {toast}
    </div>
  );
}

type Row = InviteRow;
type Checked = Row & { why: string };

/** `was`: a waiting invitation to change. A new one goes out in its place. */
function InviteSheet({ d, was, onClose, onSent }: { d: OrgData; was?: OrgInvite; onClose: () => void; onSent: (n: number) => void }) {
  const { user } = useAuth();
  const { org, owner } = d;
  const blank: Row = { name: '', email: '', title: '', admin: false };
  const [mode, setMode] = useState<'one' | 'list'>('one');
  const first: Row = was ? { name: was.name, email: was.email, title: was.title ?? '', admin: !!was.admin } : blank, others = d.invites.filter((i) => i.status === 'pending' && i.id !== was?.id);
  const [rows, setRows] = useState<Row[]>([first]), [error, setError] = useState('');
  const [text, setText] = useState('');
  const [listAdmin, setListAdmin] = useState(false);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const raw = mode === 'list' ? fromText(text, listAdmin) : rows.filter((r) => r.email.trim());
  // Each line checked before anything is sent: who is already here, already invited, or twice in the list.
  const checked: Checked[] = (() => {
    const seen = new Set<string>();
    const here = new Set(Object.values(org.teachers).map((t) => t.email.toLowerCase()));
    const waiting = new Set(others.map((i) => i.email.toLowerCase()));
    return raw.map((r) => {
      const e = r.email.trim().toLowerCase();
      const why = !/^\S+@\S+\.\S+$/.test(e) ? 'Not an email address' : here.has(e) ? 'Already a teacher here' : waiting.has(e) ? 'Already invited' : seen.has(e) ? 'In the list twice' : '';
      seen.add(e);
      return { ...r, email: e, why };
    });
  })();
  const ready = checked.filter((r) => !r.why);
  // The organisation's limit of teachers: its admins cannot invite past it (joining is held to it too).
  const limit = orgLimit(org, 'teachers');
  // An invitation that waits has a place kept for it, or some of the people asked would be turned away.
  const waits = others.length, places = limit === null ? Infinity : Math.max(0, limit - orgUsed(org, 'teachers'));
  const room = Math.max(0, places - waits);
  const tooMany = !was && ready.length > room, overLimit = tooMany && !owner, extra = ready.length - room;
  const ways = [room ? `take ${extra === 1 ? 'one name' : `${extra} names`} out here` : '', waits ? `cancel ${waits === 1 ? 'the' : 'a'} waiting invitation` : '', 'ask ELT Suite to raise the limit'].filter(Boolean);
  const way = ways.length > 1 ? `${ways.slice(0, -1).join(', ')}${ways.length > 2 ? ',' : ''} or ${ways.at(-1)}` : `you can ${ways[0]}`, instead = `${way[0].toUpperCase()}${way.slice(1)}.`;
  const set = (i: number, k: keyof Row, v: string | boolean) =>
    setRows((r) => {
      const n = r.map((x, j) => (j === i ? { ...x, [k]: v } : x));
      return !was && i === n.length - 1 && typeof v === 'string' && v ? [...n, blank] : n;
    });
  const read = async (f?: File) => {
    if (!f) return;
    const got = await f.text();
    setText((t) => (t.trim() ? t.trim() + '\n' : '') + got);
  };
  const send = async () => {
    if (!user || busy || !ready.length || overLimit) return;
    setBusy(true); setError('');
    try {
      const by = { uid: user.uid, name: d.me.name };
      if (was) {
        const sent = await changeInvite(org, was, ready[0], by);
        if (sent) d.note('Changed an invitation', `${was.name || was.email} (${was.email}): now ${ready[0].name || ready[0].email} (${ready[0].email})`);
        onSent(sent ? 1 : 0);
      } else onSent(await inviteTeachers(org, ready, by));
      onClose();
    } catch (e) {
      console.error(e);
      setError(was ? 'We couldn’t change the invitation. Check your connection and try again. The old one still works.' : 'We couldn’t send the invitations. Check your connection and try again. What you typed is still here.');
    } finally {
      setBusy(false);
    }
  };
  // Escape or a click outside: a list of names is not thrown away without a question.
  const same = !!was && (['name', 'email', 'title', 'admin'] as const).every((k) => rows[0][k] === first[k]);
  const typed = was ? !same : !!text.trim() || rows.some((r) => r.name.trim() || r.email.trim() || r.title.trim());
  const close = () => void closeUnlessTyped(typed, onClose, was ? 'Close without changing the invitation? You’ll lose what you typed.' : 'Close without inviting them? You’ll lose the names you typed.', { ok: 'Close', cancel: 'Keep writing' });
  return (
    <Sheet title={was ? 'Change the invitation' : 'Invite teachers'} onClose={close} wide steady>
      {was ? <p className="hint">We’ll send a new invitation to this email address. The link in the first invitation stops working.</p> : <span className="seg hq-seg" role="radiogroup" aria-label="How to add them">
        {(
          [
            ['one', 'One by one'],
            ['list', 'From a list'],
          ] as const
        ).map(([k, l]) => (
          <button key={k} type="button" role="radio" aria-checked={mode === k} className={mode === k ? 'on' : ''} onClick={() => setMode(k)}>
            {l}
          </button>
        ))}
      </span>}
      {mode === 'one' ? (
        <div className="hq-inv-rows" onKeyDown={(e) => { if (e.key !== 'Enter' || e.nativeEvent.isComposing || (e.target as HTMLInputElement).type === 'checkbox') return; e.preventDefault(); void send(); }}>
          {rows.map((r, i) => (
            <div key={i} className={'hq-inv-row' + (owner ? ' admin' : '')}>
              <input className="hq-in" value={r.name} autoCapitalize="words" autoCorrect="off" enterKeyHint="next" onChange={(e) => set(i, 'name', e.target.value)} placeholder="Name" data-autofocus={i === 0 || undefined} aria-label={`Name ${i + 1}`} />
              <input className="hq-in" type="email" value={r.email} enterKeyHint="send" onChange={(e) => set(i, 'email', e.target.value)} placeholder="Email" aria-label={`Email ${i + 1}`} />
              <input className="hq-in" value={r.title} onChange={(e) => set(i, 'title', e.target.value)} placeholder="Job title (optional)" aria-label={`Job title ${i + 1}`} />
              {owner && (
                <label className="hq-inv-admin">
                  <input type="checkbox" checked={r.admin} onChange={(e) => set(i, 'admin', e.target.checked)} />
                  Admin
                </label>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="hq-inv-list">
          <textarea className="hq-in hq-paste" rows={6} value={text} onChange={(e) => setText(e.target.value)} aria-label="Teachers to invite, one on each line" placeholder={'One teacher on each line: name, email, job title\nSofia Rossi, sofia@school.org, Senior teacher\nTariq Aziz, tariq@school.org'} />
          <span className="hq-inv-tools">
            <button type="button" className="btn small-btn" onClick={() => file.current?.click()}>
              <UiIcon name="upload" size={14} /> Add from a CSV file
            </button>
            <input ref={file} type="file" accept=".csv,.txt,text/csv,text/plain" hidden onChange={(e) => void read(e.target.files?.[0]).then(() => (e.target.value = ''))} />
            <span className="hint">You can use a spreadsheet saved as CSV, with one teacher in each row, or a list copied from your email.</span>
            {owner && (
              <label className="hq-inv-admin">
                <input type="checkbox" checked={listAdmin} onChange={(e) => setListAdmin(e.target.checked)} />
                Invite them all as admins
              </label>
            )}
          </span>
        </div>
      )}
      {/* There from the start, so that a screen reader says what changes in it. */}
      <div role="status">
      {checked.length > 0 && (!was || checked.some((r) => r.why)) && (
        <div className="hq-inv-check">
          <b>
            {tooMany ? (room ? `There’s room for ${plural(room, 'more teacher')}` : 'There’s no room for more teachers') : `${plural(ready.length, 'teacher')} ready`}{checked.length > ready.length ? `, ${checked.length - ready.length} left out` : ''}
          </b>
          {tooMany && <p>{`${org.name}’s limit is ${limit}. It has ${plural(orgUsed(org, 'teachers'), 'teacher')}${andWaiting(waits)}. ${owner ? 'As a super admin you can still invite them, but they can’t join until you raise the limit.' : instead}`}</p>}
          {checked.some((r) => r.why) && (
            <ul>
              {checked
                .filter((r) => r.why)
                .map((r, i) => (
                  <li key={i}>
                    {r.name || r.email || 'A line'}
                    {r.name && r.email ? ` (${r.email})` : ''}: {r.why}
                  </li>
                ))}
            </ul>
          )}
        </div>
      )}
      </div>
      {error && <span className="error" role="alert">{error}</span>}
      {limit !== null && !was && !tooMany && (
        <span className={'hint' + (room === 0 ? ' ic-full' : '')}>
          {places === 0 ? limitMessage(org, 'teachers', owner ? 'super' : 'admin') : `${org.name} has room for ${plural(places, 'more teacher')} (its limit is ${limit}).${waits ? ` ${waits === 1 ? '1 invitation is' : `${waits} invitations are`} already waiting, so ${room ? `you can invite ${room} more` : 'there’s no place left to offer'}.` : ''}`}
          {room === 0 && <> <a href={`?${new URLSearchParams({ ...(owner ? { org: org.id } : {}), tab: 'space' })}`}>Open Plan and limits</a></>}
        </span>
      )}
      <WinActions note="Before they accept, the invitation tells them what you can see and set.">
        <button type="button" className="btn" onClick={close}>
          Cancel
        </button>
        <button type="button" className="btn primary" disabled={!ready.length || busy || overLimit || same} onClick={() => void send()}>
          {was ? 'Send new invitation' : ready.length > 1 ? `Invite ${ready.length} teachers` : 'Invite'}
        </button>
      </WinActions>
    </Sheet>
  );
}

// ------------------------------------------------------------------ admins
export function OrgAdmins({ d }: { d: OrgData }) {
  const { org, owner, pics } = d;
  const { user } = useAuth();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [toast, say] = useNote();
  const invited = d.invites.filter((i) => i.status === 'pending');
  const waiting = invited.filter((i) => i.admin && !org.adminEmails.includes(i.email.toLowerCase()));
  const typed = email.trim().toLowerCase();
  // Said as soon as the address is there, before anything is sent.
  const already = org.adminEmails.includes(typed) ? `${typed} is already an admin.` : waiting.some((i) => i.email.toLowerCase() === typed) ? `${typed} has already been invited but hasn’t answered yet.` : '';
  const teacherOf = (e: string) => Object.entries(org.teachers).find(([, t]) => t.email.toLowerCase() === e.toLowerCase());
  // Somebody new takes a teacher's place, and joining is refused when there is none left (firestore.rules): said before they are invited.
  const limit = orgLimit(org, 'teachers'), someoneNew = /\S+@\S+\.\S+/.test(typed) && !already && !teacherOf(typed) && !invited.some((i) => i.email.toLowerCase() === typed);
  const noPlace = owner && someoneNew && limit !== null && orgUsed(org, 'teachers') + invited.length >= limit;
  const add = async () => {
    const e = typed;
    if (!/\S+@\S+\.\S+/.test(e) || !user || busy || already) return;
    const t = teacherOf(e), asTeacher = invited.find((i) => i.email.toLowerCase() === e);
    setBusy(true);
    setError('');
    try {
      if (t) {
        await addOrgAdmin(org, e);
        d.note('Made an admin', t[1].name || e);
        say(`${t[1].name || e} is an admin now.`);
      } else if (asTeacher) {
        await inviteAsAdmin(asTeacher.id);
        say(`${asTeacher.name || e} was invited as a teacher. When they accept, they’ll be an admin too.`);
      } else {
        const n = await inviteTeachers(org, [{ name: '', email: e, admin: true }], { uid: user.uid, name: d.me.name });
        say(n ? `${e} is invited to join ${org.name} as a teacher and admin.` : `${e} has already been invited but hasn’t answered yet.`);
      }
      setEmail('');
    } catch {
      setError('We couldn’t add this teacher. Check your connection and try again.');
    }
    setBusy(false);
  };
  return (
    <div className="hq-page">
      <PageHead title="Admins" lede={`Admins are teachers in ${org.name} who can also use Organisation admin to manage teachers, classes, rules, branding and ${libName(org)}.`} />
      <Panel>
        <ul className="hq-people">
          {org.adminEmails.map((e) => {
            const t = teacherOf(e);
            return (
              <li key={e}>
                <Who name={t?.[1].name || e} sub={t ? e : 'Not a teacher here yet'} pic={t ? pics[t[0]] : undefined} />
                {e === user?.email?.toLowerCase() && <span className="hq-chip">You</span>}
                <span style={{ flex: 1 }} />
                {owner && (
                  <button type="button" className="btn link small" onClick={() => void ask(`Remove ${t?.[1].name || e} as an admin? They stay a teacher here.`, { ok: 'Remove' }).then((ok) => ok && void removeOrgAdmin(org, e).then(() => d.note('Removed an admin', t?.[1].name || e)))}>
                    Remove as admin
                  </button>
                )}
              </li>
            );
          })}
          {waiting.map((i) => (
            <li key={i.id}>
              <Who name={i.name || i.email} sub={[i.name ? i.email : '', `Invited ${ago(i.at)}, not joined yet`].filter(Boolean).join(' · ')} />
              <span className="hq-chip">Invited</span>
              <span style={{ flex: 1 }} />
              <button type="button" className="btn link small" aria-label={`Cancel the invitation to ${i.name || i.email}`} onClick={() => void askTakeBack(d, [i])}>
                Cancel invitation
              </button>
            </li>
          ))}
        </ul>
        {!org.adminEmails.length && !waiting.length && <Empty title="No admins yet" text={owner ? 'Add the person who runs this organisation.' : ''} />}
        {owner ? (
          <div className="hq-addrow">
            <input className="hq-in" type="email" value={email} onChange={(e) => (setEmail(e.target.value), setError(''))} placeholder="Email of a teacher here, or someone to invite" aria-label="Email of the new admin" onKeyDown={(e) => e.key === 'Enter' && void add()} />
            <button type="button" className="btn primary" disabled={!/\S+@\S+\.\S+/.test(email) || busy || !!already} onClick={() => void add()}>
              Add admin
            </button>
          </div>
        ) : (
          <div className="hq-asks">
            <span className="hint">For now, only ELT Suite can add or remove an admin.</span>
            <AskEltSuite org={org.name} subject="change our admins" about={`Tell us who to add or remove as an admin of ${org.name}. We’ve started the email for you.`} say={[`Please change the admins of ${org.name}.`, '', 'Add (name and email): ', 'Remove (name and email): ']} />
          </div>
        )}
        {noPlace && !error && <p className="hint" role="status">{org.name} has {plural(orgUsed(org, 'teachers'), 'teacher')}{andWaiting(invited.length)}, and its limit is {limit}. As a super admin you can still invite them, but they can’t join until you raise the limit. <a href={`?${new URLSearchParams({ org: org.id, tab: 'space' })}`}>Open Plan and limits</a></p>}
        {(already || error) && <p className={already ? 'hint' : 'error'} role={already ? 'status' : 'alert'}>{already || error}</p>}
      </Panel>
      {toast}
    </div>
  );
}
