import { CoverTeachers } from '../../components/CoverTeachers';
import { coversOf, daysWords, dayWords } from '../../lib/cover';
import { serverNow } from '../../lib/serverTime';
import { DateField } from '../../components/DateField';
import { WinActions } from '../../components/Window';
import { usePhone } from '../../lib/useMedia';
import { copyText } from '../../lib/copyText';
import { useEffect, useState } from 'react';
import { LimitError } from '../../lib/limitError';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { MultiSelect, Select } from '../../components/Select';
import { Chevron } from '../../components/Chevron';
import { UiIcon } from '../../components/UiIcon';
import { LearnersTab } from '../../components/LearnersTab';
import type { Learner } from '../../lib/learners';
import { AgesField, type Ages } from '../../components/ClassAges';
import { createClass, type ClassDoc } from '../../lib/classes';
import { classDefaults, levelsFor, type OrgClass } from '../../lib/admin';
import { BulkBar, Check, PhoneRows, Empty, PageHead, Pills, Search, Sheet, Who, dateStr, millis, plural, useNote, useSelection } from './ui';
import { giveClassTo, saidBy } from '../../lib/leaveOrg';
import { classEnded, noTeacher, teacherOf } from './attention';
import './leave-window.css';
import { saveOrgWorkbook } from './sheets';
import type { Go, OrgData } from './types';

const fmtDay = (s?: string | null) => (s ? new Date(s + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

/** Who covers it, for the list: “Cover: Ana until 14 January”, or the days when they are still to come. */
const coverChips = (c: OrgClass) => coversOf(c).map(([, x]) => (x.from > serverNow() ? `Cover: ${x.name}, ${daysWords(x.first, x.last)}` : `Cover: ${x.name} until ${dayWords(x.last)}`));

export function OrgClasses({ d, params, go }: { d: OrgData; params: URLSearchParams; go: Go }) {
  const { org, classes, pics } = d;
  const [q, setQ] = useState('');
  const [who, setWho] = useState('');
  const [level, setLevel] = useState('');
  const [toast, say] = useNote(), phone = usePhone();
  const f = params.get('f') || 'active';
  const open = params.get('c') || '';
  const making = params.get('new') === '1';
  const cur = classes.find((c) => c.id === open);
  const FILTERS: Record<string, (c: OrgClass) => boolean> = {
    active: (c) => c.status === 'active',
    noteacher: noTeacher,
    empty: (c) => c.status === 'active' && !c.learnerCount,
    ended: classEnded,
    training: (c) => c.status === 'active' && c.kind === 'training',
    archived: (c) => c.status === 'archived',
    all: () => true,
  };
  const pills = [
    { v: 'active', label: 'Active' },
    ...(classes.some(noTeacher) || f === 'noteacher' ? [{ v: 'noteacher', label: 'Without a teacher' }] : []),
    { v: 'empty', label: 'Without learners' },
    { v: 'ended', label: 'Past their finish date' },
    ...(classes.some((c) => c.kind === 'training') ? [{ v: 'training', label: 'Teacher training' }] : []),
    { v: 'archived', label: 'Archived' },
    { v: 'all', label: 'All' },
  ].map((p) => ({ ...p, n: classes.filter(FILTERS[p.v]).length }));
  const s = q.trim().toLowerCase();
  const shown = classes.filter((c) => (FILTERS[f] ?? FILTERS.active)(c) && (!who || c.teacherId === who || c.coTeachers?.[who]?.role === 'co' || coversOf(c).some(([k]) => k === who)) && (!level || c.level === level) && (!s || `${c.name} ${c.classCode} ${teacherOf(org, c)} ${c.level}`.toLowerCase().includes(s)));
  const sel = useSelection(shown.map((c) => c.id));
  const chosen = classes.filter((c) => sel.has(c.id));
  const levels = [...new Set(classes.map((c) => c.level).filter(Boolean))].sort();
  const teacherOpts = Object.entries(org.teachers).filter(([uid]) => classes.some((c) => c.teacherId === uid || c.coTeachers?.[uid] || c.coverTeachers?.[uid])).map(([uid, t]) => ({ v: uid, label: t.name || t.email }));
  if (cur) return <ClassView d={d} c={cur} onBack={() => go({ tab: 'classes', f: f === 'active' ? '' : f })} />;
  const copyCodes = (list = chosen) => {
    const txt = list.length === 1 ? list[0].classCode : list.map((c) => `${c.name}: ${c.classCode}`).join('\n');
    void copyText(txt).then(() => say(`${plural(list.length, 'class code')} copied.`));
  };
  const exportThem = (ids?: string[]) => void saveOrgWorkbook(org, classes, d.accounts, d.invites, 'classes', ids);
  const openRow = (id: string) => go({ tab: 'classes', f: f === 'active' ? '' : f, c: id });
  return (
    <div className="hq-page">
      <PageHead
        title="Classes"
        lede={org.policy?.createClasses === false ? `Your teachers don’t make their own classes, so make them here.` : `Your teachers make their own classes. You can also make one for a teacher here.`}
        main={{ label: 'Make a class', onClick: () => go({ tab: 'classes', f: f === 'active' ? '' : f, new: '1', replace: phone }) }}
        more={[{ label: 'Download the list for Excel', icon: 'export', disabled: !classes.length, onClick: () => exportThem() }]}
        actions={
            <button type="button" className="btn" disabled={!classes.length} onClick={() => exportThem()}>
              <UiIcon name="export" size={15} /> Export
            </button>
        }
      />
      <div className="hq-tools">
        <Search value={q} onChange={setQ} placeholder="Search by class, teacher or class code" label="Search classes" />
        <div className="hq-tools-r">
          {teacherOpts.length > 1 && <Select value={who} options={[{ v: '', label: 'Every teacher' }, ...teacherOpts]} onChange={setWho} label="Teacher" search />}
          {levels.length > 1 && <Select value={level} options={[{ v: '', label: 'Every level' }, ...levels.map((l) => ({ v: l, label: l }))]} onChange={setLevel} label="Level" />}
        </div>
        <Pills value={f} options={pills} onChange={(v) => go({ tab: 'classes', f: v === 'active' ? '' : v, replace: true })} label="Show" />
      </div>
      {d.loading ? (
        <p className="hint">Opening the classes…</p>
      ) : !classes.length ? (
        <Empty title="No classes yet" text={org.policy?.createClasses === false ? 'Make a class for one of your teachers.' : 'Your teachers’ classes will be here, with their learners.'} action={<button type="button" className="btn primary" onClick={() => go({ tab: 'classes', new: '1' })}>Make a class</button>} />
      ) : !shown.length ? (
        <Empty title="No class here" text="No class matches. Try another filter or search." action={<button type="button" className="btn" onClick={() => (setQ(''), setWho(''), setLevel(''), go({ tab: 'classes', replace: true }))}>Show active classes</button>} />
      ) : phone ? (
        <PhoneRows label="Classes" sel={sel} rows={shown.map((c) => ({
          id: c.id, name: c.name, open: () => openRow(c.id),
          line: [noTeacher(c) ? '' : teacherOf(org, c), c.level, c.learnerCount ? plural(c.learnerCount, 'learner') : 'No learners'].filter(Boolean).join(' · '),
          chips: [...coverChips(c).map((label) => ({ label })), ...(noTeacher(c) ? [{ label: 'No teacher', late: true }] : []), ...(c.status === 'archived' ? [{ label: 'Archived' }] : []), ...(c.kind === 'training' ? [{ label: 'Teacher training' }] : []), ...(classEnded(c) ? [{ label: `Finished ${fmtDay(c.dates?.end)}`, late: true }] : [])],
          menu: () => [{ label: 'Copy the class code', icon: 'copyall', hint: c.classCode, onClick: () => copyCodes([c]) }],
        }))} />
      ) : (
        <div className="hq-table-wrap">
          <table className="hq-table">
            <thead>
              <tr>
                <th className="hq-c-check">
                  <Check checked={sel.every} mixed={sel.some && !sel.every} onChange={sel.all} label="Select every class shown" />
                </th>
                <th>Class</th>
                <th>Teacher</th>
                <th>Level</th>
                <th className="hq-n">Learners</th>
                <th>Dates</th>
                <th className="hq-c-go">
                  <span className="hq-sr">Open</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((c) => {
                const cos = Object.entries(c.coTeachers ?? {}).filter(([, x]) => x.role === 'co');
                return (
                  <tr key={c.id} className={sel.has(c.id) ? 'hq-picked' : ''} onClick={() => go({ tab: 'classes', f: f === 'active' ? '' : f, c: c.id })}>
                    <td className="hq-c-check" data-label="">
                      <Check checked={sel.has(c.id)} onChange={(v) => sel.toggle(c.id, v)} label={`Select ${c.name}`} />
                    </td>
                    <td data-label="Class">
                      <button type="button" className="hq-row-open hq-cname" onClick={(e) => (e.stopPropagation(), go({ tab: 'classes', f: f === 'active' ? '' : f, c: c.id }))}>
                        <b>{c.name}</b>
                        <span>Class code {c.classCode}</span>
                      </button>
                      <span className="hq-roles">
                        {c.status === 'archived' && <span className="hq-chip">Archived</span>}
                        {coverChips(c).map((x) => <span key={x} className="hq-chip">{x}</span>)}
                        {c.kind === 'training' && <span className="hq-chip">Teacher training</span>}
                        {classEnded(c) && <span className="hq-chip late">Finished {fmtDay(c.dates?.end)}</span>}
                      </span>
                    </td>
                    <td data-label="Teacher">
                      {noTeacher(c) ? <span className="hq-late">No teacher</span> : <Who name={teacherOf(org, c)} sub={cos.length ? `with ${cos.map(([, x]) => x.name).join(', ')}` : undefined} pic={pics[c.teacherId]} size={28} />}
                    </td>
                    <td data-label="Level">{c.level}</td>
                    <td className="hq-n" data-label="Learners">
                      {c.learnerCount ? c.learnerCount : <span className="hq-late">None</span>}
                    </td>
                    <td data-label="Dates">{c.dates?.start || c.dates?.end ? <span className="hq-quiet">{[fmtDay(c.dates?.start), fmtDay(c.dates?.end)].filter(Boolean).join(' to ')}</span> : <span className="hq-quiet">Not set</span>}</td>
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
      <BulkBar n={chosen.length} what={['class', 'classes']} onClear={sel.clear} onAll={() => sel.all(true)} menu={() => [{ label: 'Copy the class codes', icon: 'copyall', onClick: () => copyCodes() }, { label: 'Download for Excel', icon: 'export', onClick: () => exportThem(chosen.map((c) => c.id)) }]}>
        <button type="button" className="btn small-btn" onClick={() => copyCodes()}>
          Copy class codes
        </button>
        <button type="button" className="btn small-btn" onClick={() => exportThem(chosen.map((c) => c.id))}>
          Export
        </button>
      </BulkBar>
      {making && <NewClass d={d} onClose={() => go({ tab: 'classes', f: f === 'active' ? '' : f, replace: true })} onMade={(m, id) => (say(m), go({ tab: 'classes', c: id, replace: true }))} />}
      {toast}
    </div>
  );
}

function NewClass({ d, onClose, onMade }: { d: OrgData; onClose: () => void; onMade: (m: string, id: string) => void }) {
  const { org } = d;
  const training = !!org.allow?.trainers;
  const [kind, setKind] = useState<'language' | 'training'>('language');
  const [who, setWho] = useState('');
  const [co, setCo] = useState<string[]>([]);
  const [name, setName] = useState('');
  const [ages, setAges] = useState<Ages>();
  const [level, setLevel] = useState(levelsFor(org).includes('B1') ? 'B1' : levelsFor(org)[0]);
  const [course, setCourse] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const teachers = Object.entries(org.teachers).filter(([, t]) => kind === 'language' || t.trainer);
  const missing = [!name.trim() && 'a class name', !who && 'a teacher', kind !== 'training' && !ages && 'how old the learners are'].filter(Boolean) as string[];
  const make = async () => {
    if (missing.length) return;
    setBusy(true);
    setErr('');
    try {
      const cos = co.filter((u) => u !== who);
      const id = await createClass(who, {
        teacherName: org.teachers[who]?.name,
        name: name.trim(),
        level: kind === 'training' ? course.trim() || 'Teacher training' : level,
        ages: kind === 'training' ? 'adults' : ages!,
        policy: org.policy,
        themeColor: 'flame',
        kind,
        org: org.id,
        extra: {
          ...classDefaults(org.policy),
          ...(start || end ? { dates: { start: start || null, end: end || null } } : {}),
          // Co-teachers teach it with the owner from the start: no invitation to answer.
          ...(cos.length ? { coTeachers: Object.fromEntries(cos.map((u) => [u, { role: 'co', email: org.teachers[u]?.email ?? '', name: org.teachers[u]?.name || org.teachers[u]?.email || 'Teacher' }])), teacherIds: cos } : {}),
        },
      });
      onMade(`${name.trim()} is ready for ${[who, ...cos].map((u) => org.teachers[u]?.name || 'a teacher').join(' and ')}.`, String(id ?? ''));
    } catch (e) {
      console.error(e);
      setErr(e instanceof LimitError ? e.message : 'We couldn’t make the class. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet title="Make a class" onClose={onClose} wide steady>
      {training && (
        <span className="seg hq-seg" role="radiogroup" aria-label="Type of class">
          {(
            [
              ['language', 'A language class'],
              ['training', 'Teacher training'],
            ] as const
          ).map(([k, l]) => (
            <button key={k} type="button" role="radio" aria-checked={kind === k} className={kind === k ? 'on' : ''} onClick={() => (setKind(k), setWho(''))}>
              {l}
            </button>
          ))}
        </span>
      )}
      <div className="hq-form">
        <label className="field">
          <span>Class name</span>
          <input className="hq-in" value={name} autoCapitalize="words" enterKeyHint="next" onChange={(e) => setName(e.target.value)} placeholder={kind === 'training' ? 'For example: CELTA October' : 'For example: Monday B1 evening'} maxLength={80} />
        </label>
        <div className="field">
          <span>{kind === 'training' ? 'Teacher trainer' : 'Teacher'}</span>
          <Select value={who} search options={teachers.map(([uid, t]) => ({ v: uid, label: t.name || t.email, hint: t.title }))} onChange={setWho} label={kind === 'training' ? 'Teacher trainer' : 'Teacher'} placeholder="Choose…" />
        </div>
        <div className="field">
          <span>Co-teachers</span>
          <MultiSelect value={co.filter((u) => u !== who)} options={Object.entries(org.teachers).filter(([u]) => u !== who).map(([uid, t]) => ({ v: uid, label: t.name || t.email }))} onChange={setCo} label="Co-teachers" none="Nobody else" foot="Co-teachers can do everything the teacher can, including teaching live." />
        </div>
        {kind === 'language' ? (
          <div className="field">
            <span>Level</span>
            <Select value={level} options={levelsFor(org).map((l) => ({ v: l, label: l }))} onChange={setLevel} label="Level" />
          </div>
        ) : (
          <label className="field">
            <span>Course</span>
            <input className="hq-in" value={course} onChange={(e) => setCourse(e.target.value)} placeholder="CELTA, Delta, in-service" maxLength={60} />
          </label>
        )}
        <label className="field">
          <span>Starts</span>
          <DateField label="Starts" quick="today" value={start} max={end || undefined} onChange={setStart} />
        </label>
        <label className="field">
          <span>Finishes</span>
          <DateField label="Finishes" quick="none" value={end} min={start || undefined} onChange={setEnd} />
        </label>
      </div>
      {kind === 'language' && <AgesField value={ages} org={org} onChange={setAges} admin />}
      {kind === 'training' && !teachers.length && <p className="hint">Make a teacher a teacher trainer in Teachers first.</p>}
      {err && <p className="error">{err}</p>}
      <WinActions note={missing.length ? `Still needed: ${missing.length > 1 ? missing.slice(0, -1).join(', ') + ' and ' : ''}${missing.at(-1)}` : 'The class starts with your settings for learners’ emails and names.'}>
        <button type="button" className="btn" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="btn primary" disabled={!!missing.length || busy} onClick={() => void make()}>
          Make the class
        </button>
      </WinActions>
    </Sheet>
  );
}

// One class: who teaches it, and its learners, whom admins can add, and print sign-in cards for.
function ClassView({ d, c, onBack }: { d: OrgData; c: OrgClass; onBack: () => void }) {
  const { org } = d;
  const [learners, setLearners] = useState<Learner[]>([]);
  const [secrets, setSecrets] = useState<{ id: string; pin?: string; own?: boolean; kind?: string }[]>([]);
  useEffect(() => {
    const a = onSnapshot(collection(db, 'classes', c.id, 'learners'), (s) => setLearners(s.docs.map((x) => ({ id: x.id, ...(x.data() as Omit<Learner, 'id'>) }))), () => setLearners([]));
    const b = onSnapshot(collection(db, 'classes', c.id, 'secrets'), (s) => setSecrets(s.docs.map((x) => ({ id: x.id, ...(x.data() as { pin?: string; own?: boolean; kind?: string }) }))), () => setSecrets([]));
    return () => (a(), b());
  }, [c.id]);
  const pins = Object.fromEntries(secrets.filter((s) => !s.own).map((s) => [s.id, s.pin ?? '']));
  const own = Object.fromEntries(secrets.filter((s) => s.own).map((s) => [s.id, s.kind === 'password' ? 'password' : 'PIN']));
  const cos = Object.values(c.coTeachers ?? {}).filter((x) => x.role === 'co');
  const facts: [string, string][] = [
    ['Teacher', teacherOf(org, c)],
    ...(cos.length ? ([['Co-teachers', cos.map((x) => x.name).join(', ')]] as [string, string][]) : []),
    [c.kind === 'training' ? 'Course' : 'Level', c.level],
    ['Class code', c.classCode],
    ['Learners', String(c.learnerCount ?? learners.length)],
    ['Dates', [fmtDay(c.dates?.start), fmtDay(c.dates?.end)].filter(Boolean).join(' to ') || 'Not set'],
    ['Made on', dateStr(millis(c.createdAt)) || 'Not known'],
    ['Status', c.status === 'archived' ? 'Archived' : classEnded(c) ? 'Past its finish date' : 'Active'],
  ];
  return (
    <div className="hq-page">
      <PageHead
        crumb={
          <button type="button" className="hq-crumb-b" onClick={onBack}>
            <Chevron side size={12} className="hq-back-chev" /> Classes
          </button>
        }
        title={c.name}
        lede="You can add learners, give new PINs and print their sign-in cards. You can’t see lessons or answers unless the teacher shares them."
      />
      {noTeacher(c) && <GiveClass d={d} c={c} />}
      <dl className="hq-facts">
        {facts.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {c.status === 'active' && !(noTeacher(c) && !Object.keys(org.teachers).length) && (
        <section className="hq-cover" aria-label="Cover">
          <h2>Cover</h2>
          {!coversOf(c).length && <p className="hint">If the teacher is away, another teacher of {org.name} can teach this class for a few days.</p>}
          <CoverTeachers c={c as unknown as ClassDoc} org={org} />
        </section>
      )}
      <div className="hq-learners">
        <LearnersTab c={c as unknown as ClassDoc} learners={learners} pins={pins} own={own} manage />
      </div>
    </div>
  );
}

// A class whose teacher left, with nobody else to take it: an admin chooses who teaches it now.
function GiveClass({ d, c }: { d: OrgData; c: OrgClass }) {
  const [who, setWho] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const teachers = Object.entries(d.org.teachers).map(([uid, t]) => ({ v: uid, label: t.name || t.email, hint: t.title })).sort((a, b) => a.label.localeCompare(b.label));
  const give = async () => {
    setBusy(true);
    setError('');
    try {
      await giveClassTo(d.org.id, c.id, who, d.me.name);
    } catch (e) {
      console.error(e);
      setError(saidBy(e) || 'We couldn’t give this class a teacher. Check your connection and try again.');
      setBusy(false);
    }
  };
  return (
    <section className="lv-none" aria-label="This class has no teacher">
      <h2>This class has no teacher</h2>
      <p>{teachers.length ? `The lessons and learners’ work are all still here. Choose who teaches ${c.name} now.` : `The lessons and learners’ work are all still here. Nobody is a teacher in ${d.org.name} yet. Invite one, then choose who teaches ${c.name} here.`}</p>
      {teachers.length > 0 && (
        <div className="lv-pick">
          <Select value={who} placeholder="Choose a teacher" options={teachers} onChange={setWho} label={`Teacher for ${c.name}`} disabled={busy} />
          <button type="button" className="btn primary" disabled={!who || busy} onClick={() => void give()}>
            {busy ? 'Saving…' : 'Save'}
          </button>
        </div>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
}
