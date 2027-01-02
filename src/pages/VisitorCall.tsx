import { siteOrigin } from '../lib/site';
import { useEffect, useRef, useState, type MutableRefObject, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { CallScreen } from '../components/CallScreen';
import { CantOpen } from '../components/CantOpen';
import { usePreview } from '../components/JoinPreview';
import { leaveCall, openCall, useOpenCall } from '../lib/calls';
import { callMe, DOOR, setCallMe, type Me } from '../lib/callEngine';
import { dayDiff } from '../lib/days';
import { serverNow } from '../lib/serverTime';
import { localZone } from '../lib/tz';
import { visitorDoor, VISIT, type Door, type DoorInfo } from '../lib/visitors';
import { ics } from '../../functions/notifications/ics.js';
import { notesText } from '../../functions/notifications/rich-text.js';
import { JoinBox, JoinForm, JoinPage, keepName, savedName } from './JoinPage';

// A class's link (eltsuite.com/call/<code>): somebody from outside checks their camera, types a name and waits until the
// teacher lets them in. Everything shown here comes from the server (functions/learning/visitors-core.js), which gives the
// room's link only to somebody who was let in.

type Pass = { id: string; key: string; name: string };
const passKey = (code: string) => `ll.visit:${code}`;
const readPass = (code: string): Pass | null => { try { return JSON.parse(sessionStorage.getItem(passKey(code)) || 'null') as Pass | null; } catch { return null; } };
const writePass = (code: string, p: Pass | null) => { try { if (p) sessionStorage.setItem(passKey(code), JSON.stringify(p)); else sessionStorage.removeItem(passKey(code)); } catch { /* a private window */ } };
const gone = (e: unknown) => String((e as { message?: string })?.message ?? '');

export function VisitorCall({ code, known, shell }: { code: string; known: string; shell: (body: ReactNode) => ReactNode }) {
  const [door, setDoor] = useState<Door | null>(null);
  const [failed, setFailed] = useState(false);
  const [pass, setPass] = useState<Pass | null>(() => readPass(code));
  const [name, setName] = useState(() => pass?.name || known || savedName());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [, tick] = useState(0);
  const open = useOpenCall(), inCall = !!open, wasIn = useRef(false), before = useRef<Me | null>(null);
  const begin = useRef<Begin>({});
  const save = (x: Pass | null) => (writePass(code, x), setPass(x));

  // One question at a time: more often while somebody waits, or is in the video.
  const latest = useRef(pass);
  latest.current = pass;
  const ask = useRef<() => Promise<void>>(async () => {});
  ask.current = async () => {
    const mine = latest.current;
    try {
      const d = await visitorDoor(mine ? { do: 'state', code, id: mine.id, key: mine.key } : { do: 'look', code });
      if (latest.current !== mine) return;
      setFailed(false);
      setDoor((was) => ({ ...d, info: d.info ?? was?.info, yours: d.yours }));
    } catch (e) {
      console.error(e);
      setFailed(true);
    }
  };
  useEffect(() => {
    let on = true, timer = 0;
    const next = () => { timer = window.setTimeout(() => void ask.current().finally(() => on && next()), latest.current ? 4000 : 15000); };
    void ask.current().finally(() => on && next());
    const t = window.setInterval(() => tick((n) => n + 1), 10000);
    return () => { on = false; window.clearTimeout(timer); window.clearInterval(t); };
  }, [code, pass?.id]);

  // Let in: the room's link comes with the answer. Stopped, over or removed: the video ends here at once.
  const info = door?.info, state = pass ? door?.state : undefined;
  useEffect(() => {
    if (state === 'in' && door?.url && pass && !inCall && !wasIn.current) {
      wasIn.current = true;
      before.current ??= callMe();
      setCallMe({ name: pass.name, role: 'guest', key: VISIT + pass.id });
      openCall({ url: door.url, title: info?.title ?? 'Online lesson', kind: 'video', ...begin.current });
    } else if (inCall && wasIn.current && door && (!door.open || (state && state !== 'in' && state !== 'waiting'))) leaveCall();
  }, [door, state, inCall]); // eslint-disable-line react-hooks/exhaustive-deps
  // The video closed here: they left, or were taken out.
  const had = useRef(false);
  useEffect(() => {
    if (inCall) return void (had.current = true);
    if (!had.current) return;
    had.current = false;
    if (before.current) setCallMe(before.current);
    const mine = latest.current;
    if (!mine) return;
    void visitorDoor({ do: 'state', code, id: mine.id, key: mine.key })
      .then(async (d) => (d.open && d.state === 'in' ? { ...d, ...(await visitorDoor({ do: 'leave', code, id: mine.id, key: mine.key })) } : d))
      .then((d) => setDoor((was) => ({ ...d, url: undefined, info: d.info ?? was?.info })), () => setDoor((was) => (was ? { ...was, state: 'left', url: undefined } : was)));
  }, [inCall]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { document.title = `${info?.title ?? 'Online lesson'} · ELT Suite`; }, [info?.title]);

  if (open) return <div className="kp kp-in"><CallScreen page recorded={!!door?.recording} /></div>;
  if (!door) return failed
    ? <CantOpen title="We couldn’t open this link" actions={<button type="button" className="btn primary" onClick={() => (setFailed(false), void ask.current())}>Try again</button>}>Check your connection and try again.</CantOpen>
    : shell(<div className="kp-card"><p className="hint">One moment…</p></div>);
  if (!door.open) return door.over
    ? <CantOpen title="This lesson is over">Its link has stopped. If you’re coming to another lesson, ask the teacher for a new link.</CantOpen>
    : <CantOpen title="This link has stopped working">Check that you have the whole link. If you do, ask the person who sent it for a new one.</CantOpen>;
  if (!info) return shell(<div className="kp-card"><p className="hint">One moment…</p></div>);

  const first = info.teacher.split(' ')[0];
  const come = async () => {
    const as = name.trim();
    setBusy(true);
    setError('');
    try {
      const d = await visitorDoor({ do: 'come', code, name: as });
      if (d.open && d.id && d.key) (keepName(as), (wasIn.current = false), save({ id: d.id, key: d.key, name: as }));
      setDoor((was) => ({ ...d, info: d.info ?? was?.info }));
    } catch (e) {
      setError(/^(Too many|Type)/.test(gone(e)) ? gone(e) : 'We couldn’t tell the teacher. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };
  const leave = () => {
    if (pass) void visitorDoor({ do: 'leave', code, id: pass.id, key: pass.key }).catch(() => {});
    save(null);
    setDoor((was) => (was ? { ...was, state: undefined } : was));
  };
  const again = <button type="button" className="btn primary" disabled={busy} onClick={() => void come()}>{busy ? 'One moment…' : 'Ask again'}</button>;
  const act = door.yours === 'learner' ? <JoinBox title="You’re in this class" acts={<Link className="btn primary" to="/">Go to your class</Link>}>Join the video from your lesson, as usual. This link is for visitors.</JoinBox>
    : door.yours === 'teacher' ? <JoinBox title="You teach this class" acts={<Link className="btn primary" to="/timetable">Go to Calendar</Link>}>Start the lesson from your calendar. This link is for visitors.</JoinBox>
      : !pass || !state ? <JoinForm name={name} setName={setName} busy={busy} error={error} go={info.on ? 'Join' : 'Join when the lesson starts'} onJoin={() => void come()} />
        : state === 'no' ? <JoinBox title={`${first} can’t let you in now`} acts={<>{again}<button type="button" className="btn" onClick={leave}>Leave</button></>}>You can ask again in a few minutes.</JoinBox>
          : state === 'out' ? <JoinBox title={`${first} has ended your visit`} acts={<button type="button" className="btn" onClick={leave}>Close</button>}>You’ve left the video.</JoinBox>
            : state === 'left' ? <JoinBox title="You left the lesson" acts={<button type="button" className="btn primary" disabled={busy} onClick={() => void come()}>{busy ? 'One moment…' : 'Join again'}</button>}>If you join again, {first} needs to let you in again.</JoinBox>
              : <JoinBox title={info.on ? `${first} knows you’re here` : 'You’re ready'} acts={<button type="button" className="btn" onClick={leave}>Leave</button>}>{info.on ? `Stay on this page. You’ll join when ${first} lets you in.` : comeBack(info.start) ? `Come back then. When the lesson starts, ${first} will see that you’re here and let you in.` : `Stay on this page. When the lesson starts, ${first} will see that you’re here and let you in.`}</JoinBox>;
  const add = info.on || !info.start || door.yours ? undefined : () => {
    const text = ics({ uid: `visit-${code}-${info.start}@eltsuite.com`, seq: 0, method: 'PUBLISH', title: info.title, description: [`With ${info.teacher}.`, `Join: ${siteOrigin()}/call/${code}`, info.notes ? notesText(info.notes) : ''].filter(Boolean).join('\n'), location: `${location.origin}/call/${code}`, url: `${location.origin}/call/${code}`, start: info.start!, mins: info.mins, tz: info.tz });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/calendar;charset=utf-8' }));
    a.download = 'lesson.ics';
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  return shell(<Before begin={begin} name={name} kicker="Online lesson" title={info.title} when={whenText(info, first)} status={statusText(info)} on={info.on} add={add} act={act} notes={info.notes} foot={door.yours ? undefined : 'The lesson’s video keeps a record of who was there.'} />);
}

// The page itself, with the camera on only while it shows: not in the call, and not for a link that has stopped.
type Begin = { micOff?: boolean; camOff?: boolean };
function Before({ begin, ...page }: Omit<Parameters<typeof JoinPage>[0], 'p'> & { begin: MutableRefObject<Begin> }) {
  const p = usePreview({ url: DOOR, title: '', kind: 'video', ...begin.current });
  begin.current = p.start;
  return <JoinPage p={p} {...page} />;
}

/** When it is, on the clock of whoever looks. */
export const whenText = (i: Pick<DoorInfo, 'start' | 'mins' | 'tz'>, first: string) => {
  if (!i.start) return `With ${first}`;
  const here = localZone(), clock = (t: number, tz: string) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: tz });
  const day = new Date(i.start).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '');
  return `${day}, ${clock(i.start, here)} to ${clock(i.start + i.mins * 60000, here)}${clock(i.start, here) === clock(i.start, i.tz) ? '' : ' your time'} · with ${first}`;
};
const many = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
function statusText(i: DoorInfo) {
  return i.on ? `On now · ${i.here === 1 ? '1 person is' : `${i.here} people are`} here` : startsIn(i.start, 'lesson');
}
/** Not time to wait on the page yet: it starts in more than half an hour. */
export const comeBack = (start?: number | null) => !!start && start - serverNow() > 30 * 60000;
/** Days are the reader's own, as in a calendar: from Saturday evening to Monday week is 9 days at any hour. */
export function startsIn(start: number | null | undefined, what: string) {
  if (!start) return `The ${what} hasn’t started yet`;
  const mins = Math.ceil((start - serverNow()) / 60000);
  return mins <= 0 ? `The ${what} hasn’t started yet` : mins < 60 ? `Starts in ${many(mins, 'minute')}` : mins < 1440 ? `Starts in ${many(Math.round(mins / 60), 'hour')}` : `Starts in ${many(dayDiff(serverNow(), start), 'day')}`;
}
