import { Select } from './Select';
import { CALL_NAMES, KIND_NAMES, POST_NAMES, Row, WHO_NAMES } from './ClassTalk';
import { tr } from '../lib/terms';
import { AGES, KINDS, POST_KINDS, discussionRules, messageRules, startFor, type Ages, type ClassDiscussion, type ClassMessaging, type Limits, type Shown } from '../lib/classRules';
import './class-ages.css';

export type { Ages };

// How old the learners in a class are. The teacher says so when the class is made, for the class as a whole: learners are
// never asked and never told. The answer only sets what messages and discussions start with (startFor in class-rules.js).

export const AGE_NAMES: Record<Ages, string> = { under13: 'Under 13', teens: '13 to 17', adults: 'Adults' };
const OF: Record<Ages, string> = { under13: 'under 13s', teens: '13 to 17s', adults: 'adults' };

/** What a class for these ages starts with, in plain words, inside what the organisation allows. */
function startLine(ages: Ages, org: Limits | null | undefined, admin: boolean) {
  const start = startFor(ages, org), r = messageRules(start, org), d = discussionRules(start, org), you = admin ? 'the teacher makes' : 'you make';
  if (!r.on) return `Messages are off in ${admin ? 'your' : 'this'} organisation.${d.on && !d.starts ? ' Only teachers start discussions.' : ''}`;
  const to = r.who === 'free' ? 'to their teachers and each other' : r.who === 'groups' ? `to their teachers, and in groups ${you}` : 'only to teachers', sends = (['pictures', 'gifs', 'voice'] as const).filter((k) => !r.no.includes(k)).map((k) => (k === 'gifs' ? 'GIFs' : KIND_NAMES[k].toLowerCase()));
  const only = [r.chat && r.write === 'teachers' && 'write in the class chat', d.on && !d.starts && 'start discussions'].filter(Boolean);
  const apart = r.who === 'teacher' && d.on && !d.replies, none = `send pictures, ${r.no.includes('links') ? 'links, ' : ''}GIFs or voice notes`; // one sentence for what they can't do: the strictest start is as short as the others
  return [
    `Learners write ${to}${apart && sends.length ? ', and can’t reply to each other' : ''}.`,
    r.chat && r.write !== 'teachers' ? 'Everyone writes in the class chat.' : '',
    sends.length ? `Learners can send ${sends.length > 1 ? sends.slice(0, -1).join(', ') + ' and ' : ''}${sends.at(-1)}.` : apart ? `They can’t reply to each other or ${none}.` : `Learners can’t ${none}.`,
    only.length ? `Only teachers ${only.join(' and ')}.` : '',
  ].filter(Boolean).join(' ');
}

export function AgesField({ value, org, onChange, admin = false }: { value?: Ages; org?: { policy?: Limits | null } | null; onChange: (v: Ages) => void; admin?: boolean }) {
  const first = `If the ages are mixed, choose the youngest. Your answer sets how messages start in this class. ${admin ? 'The teacher' : 'You'} can change this in Class settings.`;
  const says = [first, ...AGES.map((a) => startLine(a, org?.policy, admin))].filter((t, i, all) => all.indexOf(t) === i);
  return (
    <div className="field">
      <span id="ages-q">{admin ? 'How old are the learners?' : 'How old are your learners?'}</span>
      <div className="ages-row" role="radiogroup" aria-labelledby="ages-q" aria-describedby="ages-says">
        {AGES.map((a) => <button key={a} type="button" role="radio" aria-checked={value === a} className={'ages-o' + (value === a ? ' on' : '')} onClick={() => onChange(a)}>{AGE_NAMES[a]}</button>)}
      </div>
      {/* One place for what it says before and after: every wording stands in it unseen, so nothing below moves when one is chosen. */}
      <div className="ages-says hint">
        {says.map((t) => <p key={t} aria-hidden="true" data-says={t} />)}
        <p id="ages-says" aria-live="polite">{value ? startLine(value, org?.policy, admin) : first}</p>
      </div>
    </div>
  );
}

type Talk = { messaging: ClassMessaging; discussion: ClassDiscussion };
/** The settings that would change, each with what it would be. */
function changes(now: Talk, ages: Ages, org: Limits | null) {
  const next = startFor(ages, org);
  // Under 13s call their teachers whatever is saved, so what was chosen stays for when the age changes.
  if (ages === 'under13') delete next.messaging.calls;
  const after = { messaging: { ...now.messaging, ...next.messaging }, discussion: { ...now.discussion, ...next.discussion } };
  const say = (t: Talk): [string, string][] => {
    const m = messageRules({ ...t, ages }, org), d = discussionRules(t, org), list = (names: string[]) => names.map((n) => (n === 'GIFs' ? n : n.toLowerCase())).join(', ') || 'only words and emoji', on = (v: boolean) => (v ? 'on' : 'off');
    return [['Messages', on(m.on)], ['Class chat', on(m.chat)], ['Who can write in the class chat', m.write === 'teachers' ? 'only teachers' : 'teachers and learners'], ['Chat while you teach online', m.lesson === 'off' ? 'off' : m.lesson === 'teachers' ? 'only teachers' : 'teachers and learners'],
      ['Learners can message', WHO_NAMES[m.who].toLowerCase().replace(' i ', ' I ')], ['Learners can call', CALL_NAMES[m.calls].toLowerCase()], ['Learners can send', list(KINDS.filter((k) => !m.no.includes(k)).map((k) => KIND_NAMES[k]))],
      ['Discussion', on(d.on)], ['Learners can start discussions', on(d.starts)], ['Learners can reply to each other', on(d.replies)], ['Learners can add to posts', list(POST_KINDS.filter((k) => !d.no.includes(k)).map((k) => POST_NAMES[k]))]];
  };
  const was = say(now);
  return { next, list: say(after).filter(([, v], i) => v !== was[i][1]).map(([k, v]) => `${tr(k)}: ${tr(v)}`) };
}

/** In Class settings. A new answer changes nothing else by itself: the starting settings are offered, with what they change. */
export function AgesRow({ value, was, now, org, onChange, onStart }: { value?: Ages; was?: Ages; now: Talk; org: Shown | null; onChange: (v: Ages) => void; onStart: (t: Talk) => void }) {
  const offer = value && value !== was ? changes(now, value, org) : null;
  return (
    <>
      <Row title={tr('Learners’ ages')} about={tr('Only teachers see this. If the ages are mixed, choose the youngest.')}>
        <Select label={tr('Learners’ ages')} value={value ?? ''} placeholder="Not chosen" options={AGES.map((v) => ({ v, label: AGE_NAMES[v] }))} onChange={(v) => onChange(v as Ages)} />
      </Row>
      {!!offer?.list.length && (
        <div className="ages-offer" role="group" aria-label={`Starting settings for ${OF[value!]}`}>
          <span>Your settings haven’t changed. The starting settings for {OF[value!]} would change:</span>
          <ul>{offer.list.map((x) => <li key={x}>{x}</li>)}</ul>
          <button type="button" className="btn small-btn" onClick={() => onStart(offer.next)}>Use the starting settings for {OF[value!]}</button>
        </div>
      )}
    </>
  );
}
