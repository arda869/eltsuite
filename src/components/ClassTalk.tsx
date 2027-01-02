import { TimeField } from './TimeField';
import { useState } from 'react';
import { Select } from './Select';
import { UiIcon } from './UiIcon';
import { tr } from '../lib/terms';
import { CALLS, KINDS, POST_KINDS, WHO, discussionRules, hoursIn, hoursText, messageRules, mostCalls, myZone, timeText, type Calls, type ClassDiscussion, type ClassMessaging, type Hours, type Kind, type LessonChat, type PostKind, type Shown, type Who, type Writers } from '../lib/classRules';
import type { ClassDoc } from '../lib/classes';
import './class-talk.css';

// What a teacher chooses about messages and discussions in a class: the two sections in Class settings, the window in
// Discussion and, for the times and what learners send, the organisation's own rules. A choice the organisation
// doesn't allow isn't offered, and one saved before that shows as the nearest that is allowed.

export const limitsLine = (name?: string) => `${name ?? 'Your organisation'} sets the limits for this.`;
export const WHO_NAMES: Record<Who, string> = { teacher: 'Only their teachers', groups: 'Teachers, and groups I make', free: 'Teachers and classmates' };
export const CALL_NAMES: Record<Calls, string> = { off: 'Nobody', teachers: 'Only teachers', free: 'Anyone they can message' };
export const KIND_NAMES: Record<Kind, string> = { pictures: 'Pictures', gifs: 'GIFs', voice: 'Voice notes', questions: 'Questions', files: 'Files', links: 'Links' };
const LESSON_NAMES: Record<LessonChat, string> = { all: 'Teachers and learners', teachers: 'Only teachers', off: 'Off' };

export function Row({ title, about, org, children }: { title: string; about?: string; org?: string; children: React.ReactNode }) {
  return <div className="cs-row talk-row"><span>{title}{about && <span className="hint">{about}</span>}{org && <span className="hint cs-org">{org}</span>}</span>{children}</div>;
}
function OnOff({ title, about, org, on, disabled, onChange }: { title: string; about?: string; org?: string; on: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className={'switch-row cs-row talk-row' + (disabled ? ' off' : '')}>
      <span>{title}{about && <span className="hint">{about}</span>}{org && <span className="hint cs-org">{org}</span>}</span>
      <input type="checkbox" checked={on} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}
function Chips<K extends string>({ title, about, org, all, names, no, onChange }: { title: string; about: string; org?: string; all: K[]; names: Record<K, string>; no: K[]; onChange: (no: K[]) => void }) {
  return (
    <div className="talk-kinds" role="group" aria-label={title}>
      <b>{title}</b><span className="hint">{about}</span>{org && <span className="hint cs-org">{org}</span>}
      <span className="talk-chips">
        {all.map((k) => <button key={k} type="button" aria-pressed={!no.includes(k)} className="talk-chip" onClick={() => onChange(no.includes(k) ? no.filter((x) => x !== k) : [...no, k])}>{!no.includes(k) && <UiIcon name="check" size={14} />}{names[k]}</button>)}
      </span>
    </div>
  );
}

const USUAL: [number, number][] = [[420, 1260], [480, 1200], [480, 1080]];
/** When learners can write: any time, the usual times, or the teacher's own. `most`: no longer than this. */
export function HoursSelect({ value, most, label, onChange, className }: { value?: Hours | null; most?: Hours | null; label: string; onChange: (h: Hours | null) => void; className?: string }) {
  const [own, setOwn] = useState(false), [typed, setTyped] = useState<{ from?: string; to?: string }>({}), zone = value?.tz ?? most?.tz ?? myZone();
  const inside = (from: number, to: number) => !most || (from >= most.from && to <= most.to);
  const key = (h: { from: number; to: number }) => `${h.from}-${h.to}`;
  const list = [...USUAL.map(([from, to]) => ({ from, to })), ...(value ? [{ from: value.from, to: value.to }] : [])].filter((h, i, a) => inside(h.from, h.to) && (!most || key(h) !== key(most)) && a.findIndex((x) => key(x) === key(h)) === i);
  const put = (from: number, to: number) => onChange(hoursIn(from, to, zone));
  const read = (v: string) => { const [h, m] = v.split(':').map(Number); return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : null; };
  const now = value ?? { from: most?.from ?? 420, to: most?.to ?? 1260 }, time = (min: number) => timeText(Math.min(min, 1439)).padStart(5, '0');
  // What was typed stays as it is, also while the two don't make sense together yet.
  const type = (p: { from?: string; to?: string }) => { const t = { ...typed, ...p }; setTyped(t); change(t.from === undefined ? now.from : read(t.from), t.to === undefined ? now.to : read(t.to)); };
  const change = (from: number | null, to: number | null) => { if (from !== null && to !== null && from < to && inside(from, to)) put(from, to); };
  return (
    <span className={'talk-hours ' + (className ?? '')}>
      <Select value={own ? 'own' : value && inside(value.from, value.to) ? key(value) : 'any'} label={label} listWidth={230}
        options={[{ v: 'any', label: most ? hoursText(most) : 'Any time' }, ...list.map((h) => ({ v: key(h), label: hoursText(h) })), { v: 'own', label: 'Choose the times…' }]}
        onChange={(v) => { setOwn(v === 'own'); setTyped({}); if (v === 'any') return onChange(null); if (v === 'own') return value ? undefined : put(now.from, now.to); const [a, b] = v.split('-').map(Number); put(a, b); }} />
      {own && <span className="talk-own">From <TimeField label="From" step={900} value={typed.from ?? time(now.from)} onChange={(from) => type({ from })} /> to <TimeField label="To" step={900} value={typed.to ?? time(now.to)} onChange={(to) => type({ to })} /></span>}
    </span>
  );
}
// The place whose clock the times are in. A zone with no place in its name (UTC) is the reader's own.
const place = (tz?: string) => (tz && /^(?!Etc\/).+\//.test(tz) ? `${tz.split('/').at(-1)!.replaceAll('_', ' ')} time. Learners elsewhere see their own time.` : 'in your own time zone.');
const hoursAbout = (h: Hours | null | undefined, words: string) => (h ? `${tr(words)} The times are ${place(h.tz)}` : undefined);

export function MessageFields({ value, ages, org, onChange }: { value: ClassMessaging; /** How old the learners are, where the class says. */ ages?: Pick<ClassDoc, 'ages' | 'learningProfile'>; org: Shown | null; onChange: (patch: Partial<ClassMessaging>) => void }) {
  const r = messageRules({ ...ages, messaging: value }, org), o = org?.messages, from = limitsLine(org?.name), set = `Set by ${org?.name ?? 'your organisation'}`;
  const upTo = (v?: Calls) => (v ? CALLS.indexOf(v) + 1 : 3), who = WHO.slice(0, o?.who ? WHO.indexOf(o.who) + 1 : 3), byOrg = upTo(o?.calls), calls = CALLS.slice(0, Math.min(byOrg, upTo(mostCalls(r))));
  // Under 13s call their teachers or nobody, whatever is saved.
  const kids = r.young && byOrg > 1;
  // Only the class's own choice is between: learners can't call who they can't write to.
  const why = kids ? 'This class is for under 13s, so learners can never call each other.' : calls.length < byOrg ? (r.chat ? 'Learners can only message their teachers, so they can only call them.' : 'The class chat is off, so learners can only call their teachers.') : undefined;
  const cannot = (k: Kind) => !!o?.no?.includes(k) || (k === 'voice' && org?.voiceNotes === false), kinds = KINDS.filter((k) => !cannot(k));
  // Said once at the top when it is so for several rows.
  const cut = [who.length > 1 && who.length < 3, !kids && byOrg > 1 && byOrg < 3, kinds.length < KINDS.length, !!o?.hours].filter(Boolean).length, line = cut > 1 ? undefined : from;
  const org1 = (left: number, all: number) => (left >= all ? undefined : left === 1 ? set : line);
  return (
    <>
      {r.on && cut > 1 && <p className="hint cs-org talk-limits">{from}</p>}
      <OnOff title="Messages in this class" about={tr('When messages are off, learners can’t write to anyone. Older messages stay.')} org={o?.on === false ? set : undefined} disabled={o?.on === false} on={r.on}
        onChange={(v) => onChange(v ? { mode: value.was ?? 'free' } : { mode: 'off', was: r.who })} />
      {r.on && <>
        <h4 className="talk-sec">Class chat</h4>
        <OnOff title="Class chat" about={tr('Everyone in the class is in the chat. New learners join by themselves. When the class chat is off, learners don’t see it. The messages stay.')} org={o?.chats === false ? set : undefined} disabled={o?.chats === false} on={r.chat} onChange={(v) => onChange({ chat: v })} />
        {r.chat && <>
          <Row title="Who can write in the class chat"><Select label="Who can write in the class chat" value={r.write} options={[{ v: 'all', label: tr('Teachers and learners') }, { v: 'teachers', label: 'Only teachers' }]} onChange={(v) => onChange({ write: v as Writers })} /></Row>
          <Row title="Chat while you teach online" about="The class chat opens beside the lesson."><Select label="Chat while you teach online" value={r.lesson} options={(['all', 'teachers', 'off'] as const).map((v) => ({ v, label: tr(LESSON_NAMES[v]) }))} onChange={(v) => onChange({ lesson: v as LessonChat })} /></Row>
        </>}
        <h4 className="talk-sec">{tr('Learners')}</h4>
        <Row title={tr('Learners can message')} org={org1(who.length, 3)}><Select label={tr('Learners can message')} disabled={who.length === 1} value={r.who} options={who.map((v) => ({ v, label: tr(WHO_NAMES[v]) }))} onChange={(v) => onChange({ mode: v as Who })} /></Row>
        <Row title={tr('Learners can call')} about={why && tr(why)} org={byOrg < 3 && !kids ? org1(calls.length, 3) : undefined}><Select label={tr('Learners can call')} disabled={calls.length === 1} value={r.calls} options={calls.map((v) => ({ v, label: tr(CALL_NAMES[v]) }))} onChange={(v) => onChange({ calls: v as Calls })} /></Row>
        <Chips title={tr('Learners can send')} about={tr('Learners can always send words and emoji.')} org={kinds.length < KINDS.length ? line : undefined} all={kinds} names={KIND_NAMES} no={r.no}
          onChange={(no) => onChange({ no: [...no.filter((k) => !cannot(k)), ...(value.no ?? []).filter(cannot)], learnerElements: cannot('questions') ? value.learnerElements !== false : !no.includes('questions') })} />
        <Row title={tr('When learners can write')} about={hoursAbout(value.hours ?? o?.hours, 'Learners can read messages at any time.')} org={o?.hours ? line : undefined}><HoursSelect label={tr('When learners can write')} value={value.hours} most={o?.hours} onChange={(hours) => onChange({ hours })} /></Row>
      </>}
    </>
  );
}

export const POST_NAMES: Record<PostKind, string> = { pictures: 'Pictures', links: 'Links' };
/** `nameOf`: where the names of the people who can't post are known. */
export function DiscussionFields({ value, org, onChange, nameOf }: { value: ClassDiscussion; org: Shown | null; onChange: (patch: Partial<ClassDiscussion>) => void; nameOf?: (learnerId: string) => string }) {
  const r = discussionRules({ discussion: value }, org), shut = org?.discussions?.on === false, muted = value.muted ?? [];
  return (
    <>
      <OnOff title="Discussion in this class" about={tr('When Discussion is off, learners don’t see the page. Older posts stay.')} org={shut ? `Set by ${org?.name ?? 'your organisation'}` : undefined} disabled={shut} on={r.on} onChange={(on) => onChange({ on })} />
      {r.on && <>
        <OnOff title={tr('Learners can start discussions')} about={tr('When this setting is off, learners can only reply.')} on={r.starts} onChange={(v) => onChange({ learnersStart: v })} />
        <OnOff title="Read posts first" about={tr('The class sees a learner’s post after you approve the post.')} on={r.approval} onChange={(v) => onChange({ approval: v })} />
        <OnOff title={tr('Learners can reply to each other')} about={tr('When this setting is off, learners reply only to discussions a teacher started.')} on={r.replies} onChange={(v) => onChange({ replies: v })} />
        <Chips title={tr('Learners can add')} about={tr('Learners can always write words and use emoji. To add a picture, learners paste a link to the picture.')} all={POST_KINDS} names={POST_NAMES} no={r.no} onChange={(no) => onChange({ no })} />
        <Row title={tr('When learners can post')} about={hoursAbout(value.hours, 'Learners can read posts at any time.')}><HoursSelect label={tr('When learners can post')} value={value.hours} onChange={(hours) => onChange({ hours })} /></Row>
        <OnOff title="Count posts and replies in Reports" on={value.track !== false} onChange={(v) => onChange({ track: v })} />
        {muted.length > 0 && <Row title={tr('Learners who can’t post')} about={nameOf ? muted.map(nameOf).join(', ') : `${muted.length} ${tr(muted.length === 1 ? 'learner' : 'learners')}`}><button type="button" className="btn small-btn" onClick={() => onChange({ muted: [] })}>Let everyone post</button></Row>}
      </>}
    </>
  );
}
