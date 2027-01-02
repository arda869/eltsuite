import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { openMenuAt, type MenuItem } from '../components/ContextMenu';
import { Select, type Option } from '../components/Select';
import { IconBtn } from '../components/UiIcon';
import { Chevron } from '../components/Chevron';
import { Desk, isMade, MADE_MOST, madeUp, YOU, type Lesson, type Me, type Person } from './desk';
import { Device } from './Device';
import { DeviceIcon } from './DeviceIcon';
import { HEAD, layOut, type Kind, type Shape } from './sizes';
import './desk.css';

// “As a learner”: a desk of devices. Each is a real page of ours at its real size, and belongs to somebody: a learner of
// the class, a made-up learner, or you, teaching. They work together as in a lesson, and nothing they do is kept.

export type Seat = Shape & { id: string; person: string };
export const MOST = 6;
const NAMES: Record<Kind, string> = { laptop: 'Laptop', tablet: 'Tablet', phone: 'Phone' };
const KINDS: Kind[] = ['laptop', 'tablet', 'phone'];
/** The room the buttons need, and the row they have when there is none beside the names. */
const TOOLS = 240, SHUT = 250, SLIM = 34;
/** A learner can't open this yet; the devices do. */
const shutLine = ({ lesson, task }: Desk['shut']) => (!lesson && !task ? '' : lesson && task && lesson !== task ? `Learners can’t open this lesson or this task yet.` : `${lesson && task ? 'This lesson and this task are' : lesson ? 'This lesson is' : 'This task is'} ${(lesson ?? task) === 'hidden' ? 'hidden from learners' : 'locked for learners'}.`);
const newId = () => Math.random().toString(36).slice(2, 8);

const keyOf = (l: Lesson) => 'll.desk:' + (l.file ? 'file' : l.classId);
function kept(l: Lesson): Seat[] {
  try {
    const all = JSON.parse(localStorage.getItem(keyOf(l)) ?? '[]') as Seat[];
    return all.filter((s) => KINDS.includes(s.kind) && typeof s.person === 'string').slice(0, MOST).map((s) => ({ id: newId(), kind: s.kind, turned: !!s.turned, person: s.person }));
  } catch { return []; }
}
const keep = (l: Lesson, seats: Seat[]) => { try { localStorage.setItem(keyOf(l), JSON.stringify(seats.map(({ kind, turned, person }) => ({ kind, turned, person })))); } catch { /* nothing can be kept here */ } };

/** The next device: another kind of screen, and somebody who has none yet. */
function nextSeat(people: Person[], seats: Seat[]): Seat {
  const free = (id: string) => !seats.some((s) => s.person === id), kind = KINDS.find((k) => !seats.some((s) => s.kind === k)) ?? 'phone';
  const made = seats.some((s) => isMade(s.person)) || !people.some((p) => free(p.id));
  const person = made ? Array.from({ length: MADE_MOST }, (_, i) => madeUp(i).id).find(free) : people.find((p) => free(p.id))!.id;
  return { id: newId(), kind, person: person ?? madeUp(0).id };
}

/** Everyone who isn't in the class any more gives way to somebody who is. */
function withSomebody(seats: Seat[], people: Person[]): Seat[] {
  const out = seats.filter((s) => s.person === YOU || isMade(s.person) || people.some((p) => p.id === s.person));
  if (out.length) return out.length === seats.length ? seats : out;
  return people.length ? [nextSeat(people, [])] : madeUps(2);
}
/** Made-up learners, a device each: one for each version of the lesson or part of an activity, and two when there are none. */
const madeUps = (n: number): Seat[] => Array.from({ length: Math.min(4, n) }, (_, i) => ({ id: newId(), kind: n > 2 || i ? 'phone' : 'laptop', person: madeUp(i).id }));

export function LearnerDesk({ lesson, me, people = [], taskId, ready, roles = 0, at }: { /** The activity to begin at. */ at?: string; lesson: Lesson; me: Me; /** The class list. */ people?: Person[]; taskId: string; /** What is still being saved in the lesson. */ ready?: () => Promise<unknown>; /** One device for each part in an activity. */ roles?: number }) {
  const [round, setRound] = useState(0), [desk, setDesk] = useState<Desk | null>(null), [failed, setFailed] = useState(false);
  // The devices stand there at once, with their names; the lesson comes into them.
  const [seats, setSeats] = useState<Seat[]>(() => roles ? madeUps(roles) : withSomebody(kept(lesson), people));
  const seatsNow = useRef(seats); seatsNow.current = seats;
  const [large, setLarge] = useState(''), [up, setUp] = useState<string[]>([]), [, redraw] = useState(0);
  const first = useRef(taskId), start = useRef({ lesson, me, ready });
  useEffect(() => {
    let on = true;
    const next = new Desk(start.current.lesson, start.current.me);
    setFailed(false); setUp([]); setDesk(null);
    void (async () => {
      try {
        await start.current.ready?.();
        await next.open(first.current);
        if (!on) return;
        const now = roles ? seatsNow.current : !next.people.length && next.versions.length > seatsNow.current.length && !kept(start.current.lesson).length ? [...seatsNow.current, ...madeUps(next.versions.length).slice(seatsNow.current.length)] : withSomebody(seatsNow.current, next.people);
        await next.join(now.map((s) => s.person));
        if (!on) return;
        setSeats(now);
        setDesk(next);
      } catch (e) { console.error(e); if (on) setFailed(true); }
    })();
    return () => { on = false; };
  }, [round, roles]);
  const [live, setLive] = useState(false);
  useEffect(() => { setLive(false); return desk?.onTeaching(setLive); }, [desk]);
  const change = (to: Seat[]) => { setSeats(to); if (!roles) keep(start.current.lesson, to); };
  const set = (id: string, patch: Partial<Seat>) => { change(seats.map((s) => (s.id === id ? { ...s, ...patch } : s))); };

  const box = useRef<HTMLDivElement>(null), [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const look = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    look();
    const o = new ResizeObserver(look);
    o.observe(el);
    return () => o.disconnect();
  }, []);
  const alone = seats.find((s) => s.id === large);
  // Start again and Add a device stand at the right of the names when the devices leave room there, or in a slim row.
  const { places, wide, slim } = useMemo(() => {
    const shapes = alone ? [alone] : seats, all = layOut(shapes, size.w, size.h);
    if (shapes.length === 1 || !all.places.some((p) => p.y < HEAD && p.x + p.w > size.w - TOOLS - (desk?.shut.lesson || desk?.shut.task ? SHUT : 0))) return { ...all, slim: false };
    return { ...layOut(shapes, size.w, size.h - SLIM), slim: true };
  }, [seats, alone, size.w, size.h, desk]);
  useEffect(() => {
    if (!alone) return;
    const back = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('[role=menu], [role=listbox], [role=dialog]')) { e.preventDefault(); setLarge(''); } };
    window.addEventListener('keydown', back, true);
    return () => window.removeEventListener('keydown', back, true);
  }, [alone]);

  // One after another: the first is there as soon as it can be, whatever the others need.
  const turn = seats.find((s) => !up.includes(s.id))?.id;
  const list = desk?.people ?? people;
  const choices = useMemo((): Option<string>[] => {
    const last = Math.max(1, (desk?.versions.length ?? 0) - 1, ...seats.filter((s) => isMade(s.person)).map((s) => s.person.charCodeAt(5) - 96));
    return [{ v: YOU, label: 'You, teaching' }, ...list.map((p, i) => ({ v: p.id, label: p.name, ...(i ? {} : { part: '' }) })), ...Array.from({ length: Math.min(MADE_MOST, last + 1) }, (_, i) => ({ v: madeUp(i).id, label: madeUp(i).name, ...(i ? {} : { part: 'Made-up learners' }) }))];
  }, [desk, list, seats]);
  const nameOf = (id: string) => (id === YOU ? 'You, teaching' : (isMade(id) ? madeUp(id.charCodeAt(5) - 97).name : list.find((p) => p.id === id)?.name) ?? '');
  const add = () => { change([...seats, nextSeat(list, seats)]); };
  const remove = (id: string) => { change(seats.filter((s) => s.id !== id)); if (large === id) setLarge(''); };
  const again = () => { setRound((n) => n + 1); };

  const kinds = (s: Seat): MenuItem[] => [
    ...KINDS.map((k) => ({ label: NAMES[k], drawn: <DeviceIcon kind={k} />, checked: s.kind === k, onClick: () => { if (s.kind !== k) set(s.id, { kind: k, turned: false }); } })),
    ...(s.kind === 'laptop' ? [] : ['sep' as const, { label: s.turned ? 'Turn upright' : 'Turn sideways', drawn: <DeviceIcon kind="turn" />, onClick: () => set(s.id, { turned: !s.turned }) }]),
  ];
  const words = (v: string) => (v.length > 1 ? v : `Version ${v}`);
  // With one device in view, everything is in its row, and the device has the height.
  const single = seats.length === 1 || !!alone, shut = desk ? shutLine(desk.shut) : '', tools = <>
    {shut && <span className="hint dv-practice" role="status">{shut}</span>}
    {seats.length >= MOST && !single && <span className="hint" role="status">Six devices is the most at once.</span>}
    <button type="button" className="btn small-btn" disabled={!desk} onClick={again}>Start again</button>
    {!alone && <button type="button" className="btn small-btn" disabled={!desk || seats.length >= MOST} onClick={add}>Add a device</button>}
  </>;

  return (
    <section className="dv-desk" aria-label="As a learner">
      <div className="dv-room" ref={box}>
        {!single && <div className="dv-bar" style={{ height: slim ? 30 : HEAD }}>{tools}</div>}
        <div className={'dv-row' + (wide > size.w ? ' scrolls' : '')} style={{ top: slim ? SLIM : 0 }} tabIndex={wide > size.w ? -1 : undefined}>
        {failed && <p className="empty">We couldn’t open the preview just now. Check your connection. <button type="button" className="btn small-btn" onClick={again}>Try again</button></p>}
        {!failed && size.w > 0 && seats.map((s) => {
          const shown = !alone || alone.id === s.id, place = places[alone ? 0 : seats.indexOf(s)];
          if (!place) return null;
          const name = nameOf(s.person), label = `${name}, ${NAMES[s.kind].toLowerCase()}`, now = isMade(s.person) ? desk?.choice(s.person) : null, pick = (key: 'version' | 'group') => (v: string) => { desk?.choose(s.person, { [key]: +v }); redraw((n) => n + 1); };
          return (
            <section key={s.id} className="dv-device" aria-label={label} hidden={!shown} style={{ left: place.x, top: place.y, width: place.w }}>
              <header className={'dv-head' + (single ? ' single' : '')} style={{ height: HEAD }} onDoubleClick={(e) => { if (seats.length > 1 && !(e.target as HTMLElement).closest('button')) setLarge(alone ? '' : s.id); }}>
                <Select className="dv-who" value={s.person} options={choices} onChange={(person) => { setUp((u) => u.filter((x) => x !== s.id)); set(s.id, person === YOU && s.kind === 'phone' ? { person, kind: 'laptop', turned: false } : { person }); /* a live lesson can’t be started on a phone */ }} label={`Whose ${NAMES[s.kind].toLowerCase()} this is`} listWidth={220} />
                {now && desk!.versions.length > 0 && <Select className="dv-who" value={String(now.version)} options={desk!.versions.map((v, i) => ({ v: String(i), label: place.w < 300 && v.length === 1 ? v : words(v) }))} onChange={pick('version')} label={`${name}’s version`} listWidth={160} />}
                {now && desk!.groups.length > 0 && <Select className="dv-who" value={String(now.group)} options={desk!.groups.map((g, i) => ({ v: String(i), label: g }))} onChange={pick('group')} label={`${name}’s group`} listWidth={160} />}
                {s.person === YOU && live && <span className="hint dv-practice" role="status">{lesson.file ? 'Practice. Nobody sees this.' : 'Practice. Your class sees nothing.'}</span>}
                <span className="dv-acts">
                  <MenuBtn label={`${name}: ${NAMES[s.kind].toLowerCase()}. Change the device`} tip={NAMES[s.kind]} items={() => kinds(s)}><DeviceIcon kind={s.kind} turned={s.turned} /></MenuBtn>
                  {alone && <button type="button" className="btn small-btn" onClick={() => setLarge('')}>Show all devices</button>}
                  {seats.length > 1 && !alone && <IconBtn icon="fullscreen" label={`Make larger: ${label}`} data-tip="Make larger" onClick={() => setLarge(s.id)} />}
                  {seats.length > 1 && !alone && <IconBtn icon="close" label={`Take away: ${label}`} data-tip="Take away" onClick={() => remove(s.id)} />}
                  {single && tools}
                </span>
              </header>
              <Device key={round} toward={at} desk={desk} person={s.person} taskId={first.current} shape={s} place={place} name={label} go={up.includes(s.id) || turn === s.id} onReady={() => setUp((u) => (u.includes(s.id) ? u : [...u, s.id]))} />
            </section>
          );
        })}
        </div>
      </div>
    </section>
  );
}

function MenuBtn({ label, tip, items, children }: { label: string; tip?: string; items: () => MenuItem[]; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return <button type="button" className="icon-tool dv-menu" aria-label={label} data-tip={tip} aria-haspopup="menu" aria-expanded={open} onClick={(e) => { setOpen(true); openMenuAt(e.currentTarget, items(), () => setOpen(false)); }}>{children}<Chevron open={open} /></button>;
}

let coming = false;
/** Before the button is pressed: a learner's pages, which a teacher's own page has never needed. */
export function soon() {
  if (coming) return;
  coming = true;
  void import('../pages/LearnerLesson').catch(() => { coming = false; });
  void fetch('/device.html').catch(() => {});
}
