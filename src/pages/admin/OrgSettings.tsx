import { surveyPolicy } from '../../../functions/surveys/model.js';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useBackCloses } from '../../lib/touch';
import { createPortal } from 'react-dom';
import { OrgLimitsPanel } from './OrgLimits';
import { MultiSelect, Select } from '../../components/Select';
import { PROFILE_ICONS, ProfileIcon } from '../../components/ProfileIcons';
import { AppLogo } from '../../components/AppGrid';
import { Chevron } from '../../components/Chevron';
import { UiIcon } from '../../components/UiIcon';
import { Wordmark } from '../../components/Wordmark';
import { ask } from '../../lib/ask';
import { showUndo } from '../../components/UndoToast';
import {
  APP_LIST,
  EARLY_APPS,
  CEFR,
  EMAIL_CHOICES,
  NAME_CHOICES,
  ORG_PLANS,
  PLANS,
  appDefault,
  appNames,
  emailChoicesOf,
  logoToData,
  nameChoicesOf,
  profileFieldsOf,
  removeOrg,
  saveBrand,
  saveOrg,
  saveOutside,
  savePerTeacher,
  savePolicy,
  saveTalk,
  useFeatures,
  type OrgPolicy,
  type Plan,
  type ProfileField,
  libName,
} from '../../lib/admin';
import { RECORDING_DAYS, watchRecordingSwitches } from '../../lib/recordings';
import { CALL_NAMES, HoursSelect, KIND_NAMES, WHO_NAMES } from '../../components/ClassTalk';
import { CALLS, KINDS, WHO, hoursText, type MessagePolicy } from '../../lib/classRules';
import { GB, GbInput, Meter, PageHead, Panel, Setting, Switch, fmtBytes, fmtGb, plural } from './ui';
import { givenGb, orgGbOf } from './attention';
import { askAppOff } from './askAppOff';
import { AskEltSuite } from './AskEltSuite';
import type { Go, OrgData } from './types';

// ------------------------------------------------------------------ rules
export function OrgRules({ d }: { d: OrgData }) {
  const { org } = d;
  const p = org.policy ?? {};
  const everyone = useFeatures();
  // Offered once a super admin has turned recording on.
  const [recording, setRecording] = useState(false);
  useEffect(() => watchRecordingSwitches((s) => setRecording(s.on === true)), []);
  const set = (x: OrgPolicy, what: string) => void savePolicy(org, x).then(() => d.note('Changed a rule', what));
  const on = (v: boolean) => (v ? 'on' : 'off');
  const talk = p.messages ?? {};
  const setTalk = (x: Partial<MessagePolicy>, what: string) => void saveTalk(org, { messages: { ...talk, ...x } }).then(() => d.note('Changed a rule', what));
  const teachers = Object.keys(org.teachers).length;
  const changeApp = async (k: { k: string; name: string }, v: boolean) => {
    if (!v && teachers && !(await askAppOff(k, `${plural(teachers, 'teacher')} in ${org.name}`))) return;
    set({ apps: { ...(p.apps ?? {}), [k.k]: v } }, `${k.name}: ${on(v)}`);
  };
  return (
    <div className="hq-page">
      <PageHead title="Rules" lede={`What teachers in ${org.name} can do, and the settings for new classes. Classes you already have keep their settings.`} />
      <Panel title="Classes">
        <Setting title="Teachers make their own classes" about="When this is off, only admins make classes, from Classes.">
          <Switch on={p.createClasses !== false} onChange={(v) => set({ createClasses: v }, `Teachers make their own classes: ${on(v)}`)} label="Teachers make their own classes" />
        </Setting>
        <Levels d={d} />
      </Panel>
      <Panel title="Learners">
        <Setting title="Learner email addresses" about="Choose which settings teachers can use. Learners always sign in with the class code and their PIN.">
          <MultiSelect value={emailChoicesOf(p)} options={EMAIL_CHOICES} onChange={(v) => set({ emailChoices: v, learnerEmails: undefined }, `Learner emails: ${v.map((x) => EMAIL_CHOICES.find((c) => c.v === x)?.label).join(', ') || 'any'}`)} label="Learner email addresses" all="Each teacher decides" />
        </Setting>
        <Setting title="Teachers can see learner emails" about="Learners never see each other’s email addresses.">
          <Switch on={p.seeEmails !== false} onChange={(v) => set({ seeEmails: v }, `Teachers see learner emails: ${on(v)}`)} label="Teachers can see learner emails" />
        </Setting>
        <Setting title="How learners see each other’s names" about="Choose which options teachers can use. Teachers always see full names.">
          <MultiSelect value={nameChoicesOf(p)} options={NAME_CHOICES} onChange={(v) => set({ nameChoices: v, names: undefined }, `Learners’ names: ${v.map((x) => NAME_CHOICES.find((c) => c.v === x)?.label).join(', ') || 'any'}`)} label="How learners see each other’s names" all="Each teacher decides" />
        </Setting>
      </Panel>
      <Panel title="Teachers">
        <Setting title="Document links" about={`Choose whether teachers can make a document link for anyone who signs in, or only for teachers in ${org.name}. Teachers can always share a document with fewer people.`}>
          <Select value={p.docLinks ?? (org.outside === 'org' ? 'org' : 'anyone')} options={[{ v: 'org', label: `Only teachers in ${org.name}` }, { v: 'anyone', label: 'Anyone with the link' }]} onChange={(v) => set({ docLinks: v as 'org' | 'anyone' }, `Document links: ${v === 'org' ? `only ${org.name}` : 'anyone'}`)} label="Who can use document links" />
        </Setting>
        <Setting title="Surveys" about="Choose who teachers can send a survey to. The dashboard of its answers can be shown to the same people. If you choose fewer people, links for others stop working.">
          <Select value={surveyPolicy(org)} options={[{ v: 'class', label: 'Their classes only' }, { v: 'org', label: `Classes and teachers in ${org.name}` }, { v: 'anyone', label: 'Anyone with a link' }]} onChange={(v) => set({ surveys: v as 'class' | 'org' | 'anyone' }, `Surveys: ${v === 'class' ? 'classes only' : v === 'org' ? `only ${org.name}` : 'anyone'}`)} label="Who can be sent a survey" />
        </Setting>
        <Setting title="AI for survey answers" about="AI translates what people write into the language the teacher reads, and can sort it into themes for the teacher to check. Translating uses a little of the teacher’s weekly AI. Names, email addresses, links and long numbers are taken out first. People are told before they answer. It starts with the next survey or round a teacher opens.">
          <Switch on={p.surveyThemes === true} onChange={(v) => set({ surveyThemes: v }, `AI for survey answers: ${on(v)}`)} label="AI can translate survey answers and sort them into themes" />
        </Setting>
        <Setting title="Colleagues outside the organisation" about={`Teachers in ${org.name} are always colleagues of each other. Choose whether they can also add others.`}>
          <Select value={org.outside ?? 'anyone'} options={[{ v: 'anyone', label: 'Allowed' }, { v: 'org', label: 'Not allowed' }]} onChange={(v) => void saveOutside(org, v as 'anyone' | 'org').then(() => d.note('Changed a rule', `Colleagues outside: ${v === 'org' ? 'not allowed' : 'allowed'}`))} label="Colleagues outside the organisation" />
        </Setting>
        <Setting title="Stock pictures and videos" about="Teachers can search free pictures and videos from stock libraries. When this setting is off, what they’ve already added stays.">
          <Switch on={p.stock !== false} onChange={(v) => set({ stock: v }, `Stock pictures and videos: ${on(v)}`)} label="Stock pictures and videos" />
        </Setting>
        <Setting title="Ask teachers to write a profile" about={`Teachers introduce themselves to each other. Only teachers in ${org.name} can see it.`}>
          <Switch on={!!p.profiles} onChange={(v) => set({ profiles: v }, `Teacher profiles: ${on(v)}`)} label="Ask teachers to write a profile" />
        </Setting>
        {p.profiles && <ProfileFields d={d} />}
        {org.allow?.trainers && (
          <Setting title="Trainers can add teachers from outside" about={`Teacher trainers can always add teachers from ${org.name} to training classes. When this setting is on, they can also add other people by name.`}>
            <Switch on={!!p.externalTrainees} onChange={(v) => set({ externalTrainees: v }, `Trainers add teachers from outside: ${on(v)}`)} label="Trainers can add teachers from outside" />
          </Setting>
        )}
      </Panel>
      <Panel title="Messages and discussions">
        <Setting title="Messages in classes" about="Teachers decide for each class. When this setting is off, no class has messages.">
          <Switch on={talk.on !== false} onChange={(v) => setTalk({ on: v }, `Messages in classes: ${on(v)}`)} label="Messages in classes" />
        </Setting>
        {talk.on !== false && <>
          <Setting title="Class chats" about="Every class with messages has a chat for the whole class. When this setting is off, learners don’t see class chats. The messages stay.">
            <Switch on={talk.chats !== false} onChange={(v) => setTalk({ chats: v }, `Class chats: ${on(v)}`)} label="Class chats" />
          </Setting>
          <Setting title="Learners can message" about="The most teachers can choose for a class.">
            <Select value={talk.who ?? 'free'} options={WHO.map((v) => ({ v, label: v === 'groups' ? 'Teachers, and groups teachers make' : WHO_NAMES[v] }))} onChange={(who) => setTalk({ who }, `Learners can message: ${WHO_NAMES[who].toLowerCase()}`)} label="Learners can message" />
          </Setting>
          <Setting title="Learners can call" about="The most teachers can choose for a class. In a class of under 13s, learners can only call their teachers.">
            <Select value={talk.calls ?? 'free'} options={CALLS.map((v) => ({ v, label: CALL_NAMES[v] }))} onChange={(calls) => setTalk({ calls }, `Learners can call: ${CALL_NAMES[calls].toLowerCase()}`)} label="Learners can call" />
          </Setting>
          <Setting title="Learners can send" about="Choose what teachers can allow. Learners can always send words and emoji.">
            <MultiSelect value={KINDS.filter((k) => !talk.no?.includes(k))} options={KINDS.map((v) => ({ v, label: KIND_NAMES[v] }))} none="Only words and emoji" onChange={(v) => setTalk({ no: KINDS.filter((k) => !v.includes(k)) }, `Learners can send: ${v.map((k) => KIND_NAMES[k]).join(', ') || 'only words and emoji'}`)} label="Learners can send" all="Each teacher decides" />
          </Setting>
          <Setting title="When learners can write" about="Teachers can choose shorter times, not longer.">
            <HoursSelect value={talk.hours} label="When learners can write" onChange={(hours) => setTalk({ hours }, `When learners can write: ${hours ? hoursText(hours).toLowerCase() : 'any time'}`)} />
          </Setting>
        </>}
        <Setting title="Discussions in classes" about="Teachers decide for each class. When this setting is off, no class has discussions.">
          <Switch on={p.discussions?.on !== false} onChange={(v) => void saveTalk(org, { discussions: { on: v } }).then(() => d.note('Changed a rule', `Discussions in classes: ${on(v)}`))} label="Discussions in classes" />
        </Setting>
        <Setting title="Voice notes in Messages" about="Teachers and learners can send short recordings of their voice. When this setting is off, older voice notes still play.">
          <Switch on={p.voiceNotes !== false} onChange={(v) => void saveTalk(org, { voiceNotes: v }).then(() => d.note('Changed a rule', `Voice notes in Messages: ${on(v)}`))} label="Voice notes in Messages" />
        </Setting>
        {p.voiceNotes !== false && (
          <Setting title="Write down what is said" about="Each voice note is written down in the language spoken, and its words light up as it plays. The sound goes to a transcription service to make the words. When this setting is off, no sound is sent.">
            <Switch on={p.voiceWords !== false} onChange={(v) => set({ voiceWords: v }, `Write down what is said in voice notes: ${on(v)}`)} label="Write down what is said" />
          </Setting>
        )}
      </Panel>
      <Panel title="Calls">
        {recording && (
          <Setting title="Teachers can record online lessons" about={`Everyone in the call sees that it’s being recorded. Recordings are kept for ${RECORDING_DAYS} days, then deleted. Learners can watch one only after their teacher shares it. Recorded minutes count towards your call minutes.`}>
            <Switch on={p.recordLessons === true} onChange={(v) => set({ recordLessons: v }, `Recording online lessons: ${on(v)}`)} label="Teachers can record online lessons" />
          </Setting>
        )}
        <Setting title="Keep microphone and camera records in call attendance" about="When off, calls still record who joined and when, but not microphone or camera.">
          <Switch on={p.recordCallMedia !== false} onChange={(v) => set({ recordCallMedia: v }, `Microphone and camera records: ${on(v)}`)} label="Keep microphone and camera records in call attendance" />
        </Setting>
      </Panel>
      <Panel title="Apps">
        <p className="hint">Choose which apps your teachers have. Apps that aren’t in your plan show as off.</p>
        {APP_LIST.filter((k) => !EARLY_APPS.has(k.k) || org.allow?.apps?.[k.k] === true).map((k) => {
          const off = org.allow?.apps?.[k.k] === false ? 'Not part of your plan' : org.allow?.apps?.[k.k] !== true && !(everyone[k.k] ?? appDefault(k.k)) ? 'Off in ELT Suite for now' : '';
          return (
            <Setting key={k.k} title={k.name} about={off || k.about}>
              <Switch on={!off && (p.apps?.[k.k] ?? true)} disabled={!!off} onChange={(v) => void changeApp(k, v)} label={k.name} />
            </Setting>
          );
        })}
      </Panel>
    </div>
  );
}

// The levels classes can have: CEFR, the organisation's own names, or both.
function Levels({ d }: { d: OrgData }) {
  const { org } = d;
  const l = org.policy?.levels ?? {};
  const custom = l.custom ?? [];
  const [add, setAdd] = useState('');
  const save = (x: { cefr?: boolean; custom?: string[] }, what: string) => void savePolicy(org, { levels: { cefr: l.cefr !== false, custom, ...x } }).then(() => d.note('Changed the levels', what));
  const put = () => {
    const v = add.trim();
    setAdd('');
    if (!v || custom.includes(v) || CEFR.includes(v)) return;
    save({ custom: [...custom, v] }, `Added ${v}`);
  };
  return (
    <div className="hq-levels">
      <Setting title="Levels" about="Teachers choose from these levels when they make a class.">
        <span className="hq-inline">
          <span className="hint">CEFR</span>
          <Switch on={l.cefr !== false} onChange={(v) => save({ cefr: v }, `CEFR levels ${v ? 'on' : 'off'}`)} label="CEFR levels" disabled={l.cefr !== false && !custom.length} />
        </span>
      </Setting>
      <div className="hq-levelchips">
        {l.cefr !== false && CEFR.map((c) => <span key={c} className="hq-tag quiet">{c}</span>)}
        {custom.map((c, i) => (
          <span key={c} className="hq-tagbig">
            {i > 0 && (
              <button type="button" className="hq-tag-x" aria-label={`Move ${c} earlier`} onClick={() => save({ custom: custom.map((x, j) => (j === i - 1 ? c : j === i ? custom[i - 1] : x)) }, `Moved ${c}`)}>
                <Chevron side size={12} className="hq-back-chev" />
              </button>
            )}
            <span className="hq-tag-label">{c}</span>
            <button type="button" className="hq-tag-x" aria-label={`Remove ${c}`} onClick={() => save({ custom: custom.filter((x) => x !== c), ...(custom.length === 1 ? { cefr: true } : {}) }, `Removed ${c}`)}>
              <UiIcon name="close" size={14} />
            </button>
          </span>
        ))}
        <input className="hq-in hq-tag-in" value={add} onChange={(e) => setAdd(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), put())} onBlur={put} placeholder="Your own, for example: Beginner 1" aria-label="Add a level" />
      </div>
      {l.cefr !== false && !custom.length && <p className="hint">Add your own level before you turn CEFR off.</p>}
    </div>
  );
}

// The fields of a teacher's profile: switch them on or off, rename them, pick an icon, add more.
function ProfileFields({ d }: { d: OrgData }) {
  const { org } = d;
  const fields = profileFieldsOf(org.policy);
  const [pick, setPick] = useState<{ id: string; r: DOMRect } | null>(null);
  const save = (next: ProfileField[], what: string) => void savePolicy(org, { profileFields: next }).then(() => d.note('Changed the profile questions', what));
  const set = (id: string, patch: Partial<ProfileField>, what: string) => save(fields.map((f) => (f.id === id ? { ...f, ...patch } : f)), what);
  const move = (i: number, by: number) => {
    const j = i + by;
    if (j < 0 || j >= fields.length) return;
    const n = [...fields];
    [n[i], n[j]] = [n[j], n[i]];
    save(n, `Moved ${fields[i].label}`);
  };
  const KINDS: { v: ProfileField['kind']; label: string; hint: string }[] = [
    { v: 'short', label: 'Short answer', hint: 'A line' },
    { v: 'long', label: 'Paragraph', hint: 'A few sentences' },
    { v: 'list', label: 'List', hint: 'Several items, shown as tags' },
  ];
  return (
    <div className="hq-pf">
      <p className="hint">Teachers answer these in Settings, in this order. Colleagues see the answers on their profile.</p>
      {fields.map((f, i) => (
        <div key={f.id} className={'hq-pf-row' + (f.on ? '' : ' off')}>
          <button type="button" className="hq-pf-ic" onClick={(e) => setPick({ id: f.id, r: e.currentTarget.getBoundingClientRect() })} aria-label={`Icon for ${f.label}`}>
            <ProfileIcon name={f.icon} size={18} />
          </button>
          <FieldLabel value={f.label} onSave={(label) => set(f.id, { label }, `Renamed ${f.label} to ${label}`)} />
          <Select value={f.kind} options={KINDS} onChange={(kind) => set(f.id, { kind }, `${f.label}: ${KINDS.find((k) => k.v === kind)?.label}`)} label={`Kind of answer for ${f.label}`} />
          <span className="hq-pf-move">
            <button type="button" className="icon-btn" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move ${f.label} up`}>
              <UiIcon name="moveUp" size={14} />
            </button>
            <button type="button" className="icon-btn" disabled={i === fields.length - 1} onClick={() => move(i, 1)} aria-label={`Move ${f.label} down`}>
              <UiIcon name="moveDown" size={14} />
            </button>
          </span>
          <Switch on={f.on} onChange={(on) => set(f.id, { on }, `${f.label}: ${on ? 'asked' : 'not asked'}`)} label={`Ask for ${f.label}`} />
          {f.custom ? (
            <button type="button" className="icon-btn" onClick={() => save(fields.filter((x) => x.id !== f.id), `Deleted ${f.label}`)} aria-label={`Delete ${f.label}`}>
              <UiIcon name="close" size={14} />
            </button>
          ) : (
            <span className="hq-pf-gap" />
          )}
        </div>
      ))}
      <button type="button" className="btn small-btn hq-pf-add" onClick={() => save([...fields, { id: 'c' + Date.now().toString(36), label: 'New question', icon: 'star', kind: 'short', on: true, custom: true }], 'Added a question')}>
        <UiIcon name="plus" size={13} /> Add a question
      </button>
      {pick && <IconPicker at={pick.r} value={fields.find((f) => f.id === pick.id)?.icon ?? ''} onPick={(icon) => (set(pick.id, { icon }, 'Changed an icon'), setPick(null))} onClose={() => setPick(null)} />}
    </div>
  );
}

function FieldLabel({ value, onSave }: { value: string; onSave: (v: string) => void }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  return <input className="hq-in hq-pf-label" value={v} maxLength={50} onChange={(e) => setV(e.target.value)} onBlur={() => v.trim() && v !== value && onSave(v.trim())} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} aria-label="Question" />;
}

function IconPicker({ at, value, onPick, onClose }: { at: DOMRect; value: string; onPick: (v: string) => void; onClose: () => void }) {
  useBackCloses(true, onClose);
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return;
    const below = window.innerHeight - at.bottom - 8;
    const top = rect.height > below && at.top - 8 > below ? at.top - rect.height - 6 : at.bottom + 6;
    setPos({ left: Math.max(8, Math.min(at.left, window.innerWidth - rect.width - 8)), top: Math.max(8, Math.min(top, window.innerHeight - rect.height - 8)) });
  }, [at]);
  useEffect(() => {
    const down = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && onClose();
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('mousedown', down);
    document.addEventListener('keydown', esc);
    ref.current?.querySelector<HTMLElement>('[aria-selected=true], button')?.focus();
    return () => (document.removeEventListener('mousedown', down), document.removeEventListener('keydown', esc));
  }, [onClose]);
  return createPortal(
    <div ref={ref} className="hq-icons" role="listbox" aria-label="Icons" style={pos ?? { left: 0, top: 0, visibility: 'hidden' }}>
      {PROFILE_ICONS.map((k) => (
        <button key={k} type="button" role="option" aria-selected={k === value} className={k === value ? 'on' : ''} onClick={() => onPick(k)} aria-label={k}>
          <ProfileIcon name={k} size={18} />
        </button>
      ))}
    </div>,
    document.body,
  );
}

// ------------------------------------------------------------------ branding
export function OrgBrand({ d }: { d: OrgData }) {
  const { org } = d;
  const b = org.brand ?? {};
  const src = b.wide || b.logo;
  const [busy, setBusy] = useState<'' | 'logo' | 'wide'>('');
  const [err, setErr] = useState('');
  // One press takes it off every teacher's pages, so it can come back with one press too.
  const now = useRef(b);
  now.current = b;
  const takeOff = async (k: 'logo' | 'wide') => {
    const was = b[k], which = k === 'wide' ? 'long' : 'square';
    setErr('');
    try { await saveBrand(org, { ...b, [k]: '' }); } catch { return setErr('We couldn’t remove that logo. Check your connection and try again.'); }
    d.note('Changed the branding', `Removed the ${which} logo`);
    showUndo(`Removed the ${which} logo.`, async () => { await saveBrand(org, { ...now.current, [k]: was }); d.note('Changed the branding', `Restore the ${which} logo`); });
  };
  const pick = (k: 'logo' | 'wide') => {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'image/png,image/svg+xml,image/jpeg,image/webp';
    inp.onchange = async () => {
      const f = inp.files?.[0];
      if (!f) return;
      setBusy(k);
      setErr('');
      try {
        const logo = await logoToData(f, k === 'wide' ? 720 : 320).catch(() => '');
        if (!logo) return setErr('We couldn’t use that picture. Try a PNG.');
        await saveBrand(org, { ...b, [k]: logo });
        d.note('Changed the branding', k === 'wide' ? 'New long logo' : 'New square logo');
      } catch {
        setErr('We couldn’t save that logo. Check your connection and try again.');
      } finally {
        setBusy('');
      }
    };
    inp.click();
  };
  const slot = (k: 'logo' | 'wide', title: string, about: string) => (
    <div className={'hq-logo-slot ' + k}>
      <span className="hq-logo-box">{b[k] ? <img src={b[k]} alt={`${title} of ${org.name}`} /> : k === 'logo' ? <span className="hq-side-mark org big" aria-hidden="true">{org.name.slice(0, 1)}</span> : <span className="hint">No long logo yet</span>}</span>
      <span className="hq-logo-t">
        <b>{title}</b>
        <span className="hint">{about}</span>
        <span className="hq-logo-acts">
          <button type="button" className="btn small-btn" disabled={!!busy} onClick={() => pick(k)}>
            {busy === k ? 'Adding…' : b[k] ? 'Change' : 'Upload'}
          </button>
          {b[k] && (
            <button type="button" className="btn link small" onClick={() => void takeOff(k)}>
              Remove
            </button>
          )}
        </span>
      </span>
    </div>
  );
  return (
    <div className="hq-page">
      <PageHead title="Branding" lede={`Your logo is at the top of each page for teachers in ${org.name}, and on worksheets, tests, emails and invitations.`} />
      <Panel title="Logos">
        <div className="hq-logos">
          {slot('logo', 'Square logo', 'The symbol without the name. It’s used everywhere if you have no long logo. A square PNG, at least 256 px.')}
          {slot('wide', 'Long logo', 'The symbol with the name next to it, for the top of each page, worksheets, tests, emails and invitations. A wide PNG with a transparent background, at least 600 px across.')}
        </div>
        {err && <p className="error" role="alert">{err}</p>}
      </Panel>
      <Panel title="Style">
        <div className="hq-previews">
          <figure className="hq-pv">
            <div className="hq-pv-bar">
              <AppLogo k="classes" size={28} />
              <span className="hq-pv-names">
                <small>ELT Suite</small>
                <b>Classes</b>
              </span>
              {src && (
                <span className={'org-logo' + (b.wide ? ' wide' : '')}>
                  <img src={src} alt="" />
                </span>
              )}
            </div>
            <figcaption>The top of each page{src ? '' : ', with no logo yet'}</figcaption>
          </figure>
          <figure className="hq-pv">
            <div className="hq-pv-sheet">
              <span className="hq-pv-band">
                <span>
                  <small>Name</small>
                  <b>Unit 4: Present perfect</b>
                </span>
                <span className="hq-pv-chip">{src ? <img src={src} alt="" /> : <Wordmark />}</span>
              </span>
              <span className="hq-pv-lines" aria-hidden="true"><i /><i /><i /></span>
            </div>
            <figcaption>A worksheet</figcaption>
          </figure>
          <figure className="hq-pv">
            <div className="hq-pv-inv">
              {src ? <img src={src} alt="" /> : <Wordmark />}
              <span>Join your colleagues at {org.name}?</span>
              <i className="hq-pv-btn">Join {org.name}</i>
            </div>
            <figcaption>An invitation</figcaption>
          </figure>
        </div>
      </Panel>
    </div>
  );
}

// ------------------------------------------------------------------ plan and space
export function OrgSpace({ d, go }: { d: OrgData; go: Go }) {
  const { org, owner, accounts } = d;
  const bought = org.limitGb;
  const perTeacher = org.perTeacherGb ?? 1;
  const toLibrary = Object.values(org.drives ?? {}).reduce((n, x) => n + (x.quotaGb ?? 0), 0);
  const given = givenGb(org);
  const used = Object.keys(org.teachers).reduce((n, uid) => n + (accounts[uid]?.usedBytes ?? 0), 0);
  const plan = PLANS.find((p) => p.k === org.plan);
  const custom = Object.entries(org.teachers).filter(([, t]) => t.gb !== undefined);
  const overs = Object.entries(org.teachers).map(([uid, t]) => ({ uid, t })).filter(({ uid }) => (accounts[uid]?.usedBytes ?? 0) > orgGbOf(org, uid) * GB);
  const top = Object.entries(org.teachers)
    .map(([uid, t]) => ({ uid, t, used: accounts[uid]?.usedBytes ?? 0, gb: orgGbOf(org, uid) }))
    .sort((a, b) => b.used / (b.gb || 1) - a.used / (a.gb || 1))
    .slice(0, 6);
  const allowed = APP_LIST.filter((a) => (EARLY_APPS.has(a.k) ? org.allow?.apps?.[a.k] === true : org.allow?.apps?.[a.k] !== false));
  return (
    <div className="hq-page">
      <PageHead title="Plan and limits" lede={owner ? 'Its plan, how much space it uses and how it’s shared out.' : `Your plan, how much space ${org.name} uses and how it’s shared out.`} />
      <OrgLimitsPanel org={org} classes={d.classes} owner={owner} note={d.note} />
      <Panel title="Space">
        <p className="hq-spaceline">
          <b>{fmtBytes(used)}</b> used of {fmtGb(bought)}
        </p>
        <Meter used={used} of={bought * GB} />
        <p className="hint">{used >= bought * GB ? `Your space is full, so nobody in ${org.name} can add files until there’s more room. Nothing has been deleted.` : `The space includes your teachers’ files, lessons and media, and ${libName(org)}. When the space is full, nobody can add files.`}</p>
        <Setting
          title="Space for each teacher"
          about={`Each teacher can use up to ${fmtGb(perTeacher)}${custom.length ? `, except ${custom.map(([, t]) => `${t.name || t.email} (${fmtGb(t.gb ?? 0)})`).join(', ')}` : '. You can give one teacher their own amount in Teachers'}.`}
        >
          <GbInput value={perTeacher} onSave={(gb) => void savePerTeacher(org, gb).then(() => d.note('Changed the space for each teacher', `${gb} GB`))} max={org.limitGb} label="Space for each teacher in GB" />
        </Setting>
        {overs.length > 0 && (
          <p className="hq-warn" role="status">
            {overs.length === 1 ? '1 teacher uses' : `${overs.length} teachers use`} more than {overs.every(({ t }) => t.gb === undefined) ? fmtGb(perTeacher) : 'their space'}. They keep their files but can’t add more.
          </p>
        )}
        {given > bought && <p className="hint">Together, the amounts for teachers and {libName(org)} come to {fmtGb(given)}, more than the {fmtGb(bought)} you have. You can still add files until you reach {fmtGb(bought)}.</p>}
        <Setting title={`Space for ${libName(org)}`} about={toLibrary ? `${fmtGb(toLibrary)} in all. You can set an amount for each section.` : 'You can set an amount for each section.'}>
          <button type="button" className="btn small-btn" onClick={() => go({ tab: 'library' })}>
            Library
          </button>
        </Setting>
      </Panel>
      {top.length > 0 && (
        <Panel title="Closest to their limit">
          <ul className="hq-rank">
            {top.map((r) => (
              <li key={r.uid}>
                <button type="button" onClick={() => go({ tab: 'teachers', t: r.uid })}>
                  <span className="hq-rank-n">{r.t.name || r.t.email}</span>
                  <Meter used={r.used} of={r.gb * GB} small />
                  <span className="hq-rank-v">
                    {fmtBytes(r.used)} of {fmtGb(r.gb)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      <Panel title="Your plan">
        <dl className="hq-facts">
          <div>
            <dt>Plan</dt>
            <dd>{plan?.label ?? org.plan}</dd>
          </div>
          <div>
            <dt>Teachers</dt>
            <dd>{Object.keys(org.teachers).length}</dd>
          </div>
          <div>
            <dt>Teacher training</dt>
            <dd>{org.allow?.trainers ? 'Included' : 'Not included'}</dd>
          </div>
        </dl>
        <p className="hint">
          Apps included: {appNames(allowed)}.{allowed.length < APP_LIST.length ? ` Not included: ${appNames(APP_LIST.filter((a) => !allowed.includes(a)))}.` : ''}
        </p>
        {!owner && (
          <div className="hq-asks">
            <span className="hint">ELT Suite sets the plan.</span>
            <AskEltSuite org={org.name} subject="our plan" about={`Tell us if ${org.name} needs more space or another app. We’ve started the email for you.`} say={[`We would like to change the plan of ${org.name}.`, '', 'What we need: ']} />
          </div>
        )}
      </Panel>
      {owner && <OwnerSettings d={d} />}
    </div>
  );
}

// What only the owner of ELT Suite sets for an organisation.
function OwnerSettings({ d }: { d: OrgData }) {
  const { org } = d;
  const [name, setName] = useState(org.name);
  useEffect(() => setName(org.name), [org.name]);
  const allow = (x: NonNullable<typeof org.allow>, what: string) => void saveOrg(org.id, { allow: { ...(org.allow ?? {}), ...x } }).then(() => d.note('Changed the plan', what));
  return (
    <Panel title="Set by ELT Suite" className="hq-owner">
      <Setting title="Name of the organisation">
        <input className="hq-in" value={name} onChange={(e) => setName(e.target.value)} onBlur={() => name.trim() && name.trim() !== org.name && void saveOrg(org.id, { name: name.trim() }).then(() => d.note('Renamed the organisation', name.trim()))} aria-label="Name of the organisation" maxLength={80} />
      </Setting>
      <Setting title="Plan">
        <Select value={org.plan} options={ORG_PLANS.map((p) => ({ v: p.k, label: p.label, hint: p.about }))} onChange={(v) => void saveOrg(org.id, { plan: v as Plan }).then(() => d.note('Changed the plan', PLANS.find((p) => p.k === v)?.label ?? v))} label="Plan" />
      </Setting>
      <Setting title="Space for the organisation">
        <GbInput value={org.limitGb} max={100000} onSave={(gb) => void saveOrg(org.id, { limitGb: gb }).then(() => d.note('Changed the space for the organisation', `${gb} GB`))} label="Space for the organisation in GB" />
      </Setting>
      <Setting title="Teacher training" about="Admins can choose teacher trainers, who make and run teacher training classes.">
        <Switch on={!!org.allow?.trainers} onChange={(v) => allow({ trainers: v }, `Teacher training ${v ? 'on' : 'off'}`)} label="Teacher training" />
      </Setting>
      <h3 className="hq-sub">Apps in the plan</h3>
      <p className="hint">Admins can turn these apps off for their teachers, but they can’t turn on an app you’ve left out.</p>
      {APP_LIST.map((k) => (
        <Setting key={k.k} title={k.name} sub>
          <Switch on={EARLY_APPS.has(k.k) ? org.allow?.apps?.[k.k] === true : org.allow?.apps?.[k.k] !== false} onChange={(v) => allow({ apps: { ...(org.allow?.apps ?? {}), [k.k]: v } }, `${k.name} ${v ? 'in' : 'out of'} the plan`)} label={`${k.name} for ${org.name}`} />
        </Setting>
      ))}
      <div className="hq-danger">
        <span className="hq-set-t">
          <b>Delete the organisation</b>
          <span>Its {plural(Object.keys(org.teachers).length, 'teacher')} keep their accounts and files, on the free plan.</span>
        </span>
        <button type="button" className="btn small-btn danger" onClick={() => void ask(`Delete ${org.name}? It has ${plural(Object.keys(org.teachers).length, 'teacher')}, ${plural(d.classes.length, 'class', 'classes')} and ${plural(d.classes.reduce((n, c) => n + (c.learnerCount ?? 0), 0), 'learner')}. Its teachers keep their accounts, classes and files, on the free plan. Its invitations and codes stop working. You can’t undo this.`, { ok: 'Delete organisation' }).then((ok) => ok && void removeOrg(org))}>
          Delete
        </button>
      </div>
    </Panel>
  );
}
