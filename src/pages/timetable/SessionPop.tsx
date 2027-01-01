import { onPhone } from '../../lib/useMedia';
import { byTouch } from '../../lib/touch';
import { useState, type ReactNode } from 'react';
import { copyText } from '../../lib/copyText';
import { copyLink } from '../../lib/shareLink';
import { usePhone } from '../../lib/useMedia';
import { ShareOut } from '../../components/ShareOut';
import { ON_COMPUTER, VIDEO_EARLY, videoWay } from '../../lib/startSession';
import { FROM_LIST, isNow, useZones, zoneOf, type Occurrence, type Session } from '../../lib/sessions';
import { localZone } from '../../lib/tz';
import { isSeries, repeatOf, repeatText } from '../../lib/repeat';
import { external, joinText, joinUrl, videoLabel } from '../../lib/meetings';
import { noVideoUntil, startsAgain, VIDEO_USED } from '../../lib/videoStop';
import { IconBtn, UiIcon } from '../../components/UiIcon';
import { tell } from '../../lib/ask';
import { callLinkUrl, guestLink } from '../../lib/calls';
import type { ClassDoc, Item } from '../../lib/classes';
import { useGroupSets, type GroupSet } from '../../lib/groups';
import { canTeachLive, MODE_LABEL, modeOfItem } from '../../lib/lessonMode';
import type { Presence } from '../../lib/presence';
import { clock, clockRange, isToday, longDay } from './dates';
import { otherClocks } from './Cards';
import { useSessionInvites, useVisitors } from '../../lib/visitors';
import { NotesView } from '../../editor/NotesEditor';
import { LinkRow } from './LinkRow';
import { WhoWasThere } from '../../components/WhoWasThere';

// “11 learners: 4 pairs and 1 group of 3”.
function groupsText(set: GroupSet, learners: number) {
  const sizes = new Map<number, number>();
  for (const g of set.groups) if (g.members.length) sizes.set(g.members.length, (sizes.get(g.members.length) ?? 0) + 1);
  const placed = [...sizes].reduce((n, [size, many]) => n + size * many, 0);
  if (!placed) return 'No one is in these groups yet';
  const parts = [...sizes].sort((a, b) => b[1] - a[1] || b[0] - a[0]).map(([size, many]) => (size === 1 ? `${many} alone` : size === 2 ? `${many} ${many === 1 ? 'pair' : 'pairs'}` : `${many} ${many === 1 ? 'group' : 'groups'} of ${size}`));
  const out = learners - placed;
  return `${placed} ${placed === 1 ? 'learner' : 'learners'}: ${parts.length < 2 ? parts[0] : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`}${out > 0 ? `. ${out} not in a group` : ''}`;
}
// “Mia, Leo and 2 more”.
const names = (list: Presence[]) => {
  const first = list.map((p) => p.name.split(' ')[0]);
  return first.length < 2 ? first.join('') : first.length < 5 ? `${first.slice(0, -1).join(', ')} and ${first[first.length - 1]}` : `${first.slice(0, 3).join(', ')} and ${first.length - 3} more`;
};

function Line({ icon, title, sub, act, onAct, actLabel }: { icon: string; title: ReactNode; sub?: ReactNode; act?: string; onAct?: (el: HTMLElement) => void; actLabel?: string }) {
  return (
    <li>
      <UiIcon name={icon} size={18} />
      <span className="ttb-line-t">
        <b>{title}</b>
        {sub && <span>{sub}</span>}
      </span>
      {act && (
        <button type="button" className="btn small-btn" onClick={(e) => onAct?.(e.currentTarget)} aria-label={actLabel}>
          {act}
        </button>
      )}
    </li>
  );
}

// What starting a session does here, on its card and in its right-click menu; nothing when it can't be started.
export function sessionGo(s: Session, item: Item | undefined): { label: string; icon: string } | null {
  if (s.kind !== 'class') return !s.online ? null : { label: joinUrl(s) ? joinText(s) : s.live ? 'Join' : 'Start now', icon: 'video' };
  if (item) return canTeachLive(modeOfItem(item)) && !onPhone() ? { label: 'Start teaching', icon: 'present' } : { label: 'Open the lesson', icon: 'task' };
  return { label: 'Open the class', icon: 'classes' };
}

type Props = {
  o: Occurrence;
  c?: ClassDoc;
  uid: string;
  name: string; // what this time is called
  item?: Item;
  fromList?: boolean; // nobody chose that lesson: it is the next one in the class's list
  online: boolean; // taught online: the only time video is offered
  waiting: Presence[];
  groupSetId: string | null;
  learners: { id: string; name: string }[];
  mine: boolean;
  onClose: () => void;
  onStart: () => void;
  onOpenLesson: () => void;
  onGroups: () => void;
  onLesson: (el: HTMLElement) => void; // choose the lesson for this date
  onEdit: () => void;
  onDelete: () => void;
  onCancel?: () => void; // “Cancel this lesson”: it stays in the calendar as cancelled
  onTell?: () => void; // this teacher changed it, and the class hasn't been told
};

// A session, beside where it was clicked. A class: its lesson, its groups, who is waiting in the
// video room when it is online, and Start teaching. A meeting: who is coming, and Join or Start.
export function SessionPop({ o, c, uid, name, item, fromList, online, waiting, groupSetId, learners, mine, onClose, onStart, onOpenLesson, onGroups, onLesson, onEdit, onDelete, onCancel, onTell }: Props) {
  const noVideo = noVideoUntil(c);
  const s = o.s;
  const isClass = s.kind === 'class';
  const people = isClass ? [] : [s.owner, ...(s.attendees ?? [])].filter((k) => k && k !== uid);
  const zones = useZones(people);
  const clocks = otherClocks(o.start, people.map((k) => ({ name: k === s.owner ? s.ownerName || 'the organiser' : s.names?.[k] ?? 'a colleague', tz: zones[k] })), s.tz ? zoneOf(s) : undefined);
  const sets = useGroupSets(isClass && s.classId ? s.classId : '');
  const inUse = sets.find((g) => g.id === groupSetId);
  const set = inUse ?? sets[sets.length - 1];
  const lone = s.id.startsWith('i:');
  const mode = item ? modeOfItem(item) : null;
  const tasks = item?.taskCount ?? 0;
  // The class’s name comes first; the session's own title, only when it says something else.
  const title = isClass ? c?.name ?? 'Class' : s.title || 'Meeting';
  const own = isClass && name && name !== c?.name && name !== item?.title ? name : '';
  const link = joinUrl(s), phone = usePhone();
  // While the class is on, its video has a button here. Then the lesson opens from its own line; otherwise from the button. A class
  // with no lesson has nothing else to start.
  const video = videoWay(o, fromList ? undefined : item, c), opens = !!item && !canTeachLive(modeOfItem(item)) || (!!item && phone);
  const go = video && (!item || (opens && !fromList)) ? null : sessionGo(s, item);
  // One learner makes no groups.
  const alone = (c?.learnerCount ?? learners.length) === 1;
  return (
    <div className="ttb-card">
      <div className="ttb-card-top" data-swiped="">
        <div>
          {!phone && <h2>{title}</h2>}
          {own && <span className="ttb-card-own">{own}</span>}
          <span className="ttb-card-when">
            {isToday(o.start) ? 'Today' : longDay(o.start)}, {clock(o.start)} to {clock(o.end)}
            {isSeries(s) && ` · ${repeatText(s, zoneOf(s)).replace(/^Every week on/, 'every').replace(/^E/, 'e')}`}
            {isSeries(s) && repeatOf(s)?.end === 'count' ? ` · this is ${o.week + 1} of ${repeatOf(s)?.count}` : ''}
          </span>
        </div>
        {!phone && <div className="ttb-card-tools">
          {mine && !lone && <IconBtn icon="trash" label="Remove from the calendar (Delete)" onClick={onDelete} />}
          <IconBtn icon="close" label="Close (Esc)" onClick={onClose} />
        </div>}
      </div>
      <ul className="ttb-lines">
        {onTell && <Line icon="announce" title="Your class doesn’t know about your change yet" act="Tell the class" onAct={onTell} />}
        {isClass && item && <Line icon="task" title={item.title} sub={[fromList ? FROM_LIST.replace(/^t/, 'T') : null, mode ? MODE_LABEL[mode] : null, tasks ? `${tasks} ${tasks === 1 ? 'task' : 'tasks'}` : 'No tasks yet'].filter(Boolean).join(' · ')} {...(fromList ? { act: mine ? 'Choose' : undefined, actLabel: 'Choose a lesson', onAct: onLesson } : { act: go && opens ? undefined : 'Open', actLabel: `Open ${item.title}`, onAct: onOpenLesson })} />}
        {isClass && !item && <Line icon="task" title="No lesson chosen" sub="Choose one and you can open it from here" act={mine ? 'Choose' : undefined} actLabel="Choose a lesson" onAct={onLesson} />}
        {isClass && <WhoWasThere o={o} c={c} item={fromList ? undefined : item} />}
        {isClass && !alone && <Line icon="groups" title={set ? (inUse ? `${set.name}, from last lesson` : set.name) : 'No groups yet'} sub={set ? groupsText(set, learners.length) : 'Make pairs or groups before you start'} act={mine ? (set ? 'Change' : 'Make') : undefined} actLabel={set ? 'Change the groups' : 'Make groups'} onAct={onGroups} />}
        {isClass && online && !external(s) && <Line icon="video" title={waiting.length ? `${waiting.length} ${waiting.length === 1 ? 'learner is' : 'learners are'} waiting in the room` : noVideo ? VIDEO_USED : c?.video?.paused ? 'The video room is paused' : c?.video?.url ? 'No one is waiting yet' : 'The video room will be ready soon'} sub={waiting.length ? names(waiting) : noVideo ? `${startsAgain(noVideo)}. You can teach this lesson without video.` : c?.video?.paused ? 'Your organisation has used all its call minutes for this month' : c?.video?.url ? 'Learners can join 15 minutes before' : 'It’s ready within a few minutes'} />}
        {!online && <Line icon="classes" title={s.place?.trim() || 'In person'} sub={isClass ? 'Face to face, so there’s no video' : 'In person'} />}
        {online && external(s) && (
          <Line
            icon="video"
            title={videoLabel(s.video?.kind)}
            act={link && phone ? 'Copy link' : undefined}
            onAct={() => void copyLink(link!)}
            sub={
              link ? (
                <a href={link} target="_blank" rel="noopener noreferrer">
                  {link.replace(/^https:\/\//, '').replace(/\?.*$/, '')}
                </a>
              ) : s.video?.kind === 'meet' ? (
                'To make the link, connect Google Calendar in Settings'
              ) : (
                'The link isn’t ready yet'
              )
            }
          />
        )}
        {!isClass && online && !external(s) && <Line icon="video" title={s.live ? `On now: ${s.live.byName} started it` : 'Online'} sub={s.live ? undefined : 'The room opens when it starts'} />}
        {lone && <Line icon="calendar" title="A lesson with a time" sub={byTouch() ? 'Choose Edit to put the lesson in the calendar' : 'Drag it, or choose Edit, to put it in the calendar'} />}
        {clocks.length > 0 && <Line icon="timer" title={`${clock(o.start)} your time`} sub={clocks.join(' · ')} />}
        {!isClass && <Line icon="person" title={[s.ownerName ? `${s.ownerName} (organiser)` : '', ...(s.attendees ?? []).map((a) => s.names?.[a] ?? 'Colleague')].filter(Boolean).join(', ') || 'Just you'} />}
        {!isClass && !!s.guests?.length && <Line icon="message" title={`Guests: ${s.guests.map((g) => g.email).join(', ')}`} sub={s.guests.every((g) => g.sent) ? 'Invited by email' : 'We’re sending the invitation'} />}
        {!isClass && s.online && !external(s) && !lone && (mine || !!s.guest) && <GuestInvite s={s} o={o} mine={mine} />}
        {isClass && online && mine && !lone && <Visitors s={s} />}
        {s.notes && <li className="ttb-notes"><NotesView doc={s.notesDoc} text={s.notes} /></li>}
      </ul>
      {phone && item && isNow(o, VIDEO_EARLY) && canTeachLive(modeOfItem(item)) && <p className="hint">{ON_COMPUTER}</p>}
      {(go || video || mine) && (
        <div className="ttb-card-go">
          {go && (
            <button type="button" className={'btn ttb-go' + (isClass || isNow(o) || s.live ? ' primary' : '')} onClick={onStart} data-autofocus>
              {go.label}
            </button>
          )}
          {video && (
            <button type="button" className={'btn ttb-go' + (go ? '' : ' primary')} onClick={() => (onClose(), video())} data-autofocus={!go || undefined}>
              Open the video
            </button>
          )}
          {mine && (
            <button type="button" className="btn" onClick={onEdit} data-tip="Edit (e)">
              Edit
            </button>
          )}
          {onCancel && <button type="button" className="btn" onClick={onCancel}>Cancel this lesson</button>}
          {phone && mine && !lone && <button type="button" className="btn" onClick={onDelete}>Remove from the calendar</button>}
        </div>
      )}
    </div>
  );
}

/** A cancelled lesson: nothing to start, only what can be done about it. */
export function OffPop({ o, name, madeUp, mine, onClose, onBack, onMake, onRemove, onTell }: { o: Occurrence; name: string; /** When it is made up. */ madeUp?: number; mine: boolean; onClose: () => void; onBack: () => void; onMake: () => void; onRemove: () => void; onTell?: () => void }) {
  const phone = usePhone();
  return (
    <div className="ttb-card">
      <div className="ttb-card-top" data-swiped="">
        <div>
          {!phone && <h2>{name}</h2>}
          <span className="ttb-card-when">{isToday(o.start) ? 'Today' : longDay(o.start)}, {clock(o.start)} to {clock(o.end)}</span>
        </div>
        {!phone && <div className="ttb-card-tools">
          {mine && <IconBtn icon="trash" label="Remove from the calendar (Delete)" onClick={onRemove} />}
          <IconBtn icon="close" label="Close (Esc)" onClick={onClose} />
        </div>}
      </div>
      <ul className="ttb-lines">
        {onTell && <Line icon="announce" title="Your class doesn’t know about your change yet" act="Tell the class" onAct={onTell} />}
        <Line icon="calendar" title={o.off?.name ? `Cancelled: ${o.off.name}` : 'Cancelled'} sub={madeUp ? `The other day is ${longDay(madeUp)}, ${clock(madeUp)}` : 'No other day yet'} />
      </ul>
      {mine && <div className="ttb-card-go">
        {!madeUp && <button type="button" className="btn primary ttb-go" onClick={onMake} data-autofocus>Choose another day</button>}
        <button type="button" className="btn" onClick={onBack}>Put it back</button>
        {phone && <button type="button" className="btn" onClick={onRemove}>Remove from the calendar</button>}
      </div>}
    </div>
  );
}

// A class's video that is open to people from outside: the link, who is invited, and who is waiting.
function Visitors({ s }: { s: Session }) {
  const v = useSessionInvites(s.id), waiting = useVisitors(s.classId ?? undefined, !!v?.open).filter((x) => x.state === 'waiting' && x.sessionId === s.id);
  if (!v || (!v.open && !v.guests.length)) return null;
  return <>
    {v.open && <li className="ttb-guest"><UiIcon name="link" size={16} /><span className="ttb-guest-b"><span>Anyone with this link can ask to join the video:</span>{v.code && <LinkRow url={callLinkUrl(v.code)} />}</span></li>}
    {v.guests.length > 0 && <Line icon="message" title={`Invited: ${v.guests.map((g) => g.email).join(', ')}`} sub={v.guests.every((g) => v.told?.some((t) => t.email === g.email && t.at)) ? 'Invited by email' : 'We’re sending the invitation'} />}
    {waiting.length > 0 && <Line icon="person" title={`${waiting.length} ${waiting.length === 1 ? 'visitor is' : 'visitors are'} waiting to join`} sub={waiting.map((x) => x.name).join(', ')} />}
  </>;
}

// People without ELT Suite: a link to the meeting they open in their browser, by email or copied.
function GuestInvite({ s, o, mine }: { s: Session; o: Occurrence; mine: boolean }) {
  const [code, setCode] = useState(s.guest ?? '');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const url = code ? callLinkUrl(code) : '';
  const make = async () => {
    setBusy(true);
    try {
      setCode(await guestLink(s, s.ownerName || 'Teacher'));
    } catch {
      void tell('We couldn’t make the link. Try again.');
    } finally {
      setBusy(false);
    }
  };
  const mail = `mailto:?subject=${encodeURIComponent(`Invitation: ${s.title || 'Meeting'}, ${longDay(o.start)}`)}&body=${encodeURIComponent(`You’re invited to ${s.title || 'a meeting'} on ${longDay(o.start)}, ${clockRange(o.start, o.end)} (${localZone()}).\n\nJoin in your browser, no account needed:\n${url}\n\nOpen the link a little before it starts. It lets you in when the meeting begins.`)}`;
  return (
    <li className="ttb-guest">
      <UiIcon name="link" size={16} />
      {code ? (
        <span className="ttb-guest-b">
          <span>People without ELT Suite join with this link:</span>
          <span className="ttb-guest-link">{url.replace(/^https:\/\//, '')}</span>
          <span className="ttb-guest-acts">
            <button type="button" className="btn small-btn" onClick={() => (void copyText(url), setCopied(true), window.setTimeout(() => setCopied(false), 1500))}>
              {copied ? 'Copied' : 'Copy the link'}
            </button>
            <ShareOut link={url} title={s.title || 'Meeting'} className="btn small-btn" />
            <a className="btn small-btn" href={mail}>
              Invite by email
            </a>
          </span>
        </span>
      ) : mine ? (
        <span className="ttb-guest-b">
          <span>Invite someone who isn’t in ELT Suite</span>
          <button type="button" className="btn small-btn" disabled={busy} onClick={() => void make()}>
            {busy ? 'Making the link…' : 'Make a guest link'}
          </button>
        </span>
      ) : null}
    </li>
  );
}
