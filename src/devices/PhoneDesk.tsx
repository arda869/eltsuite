import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Chevron } from '../components/Chevron';
import { PhoneSheet, SheetRow } from '../components/phone/PhoneSheet';
import { UiIcon } from '../components/UiIcon';
import { useBackCloses } from '../lib/touch';
import { Desk, isMade, madeUp, type Lesson, type Me, type Person } from './desk';
import { Device } from './Device';
import { pageOf, RIM, type Kind, type Shape } from './sizes';
import './desk.css';

// “As a learner” on the teacher's own phone: one device at a time, and the phone is the device, so nothing is drawn
// round it. Who it belongs to is in the bar over it. The last three stay open, so they can write and play together.
// A live lesson is never started from a phone, so there is no device for the teacher here.

const OPEN = 3, KINDS: [Kind, string][] = [['phone', 'Phone'], ['tablet', 'Tablet'], ['laptop', 'Laptop']];
const keyOf = (l: Lesson) => 'll.desk.phone:' + (l.file ? 'file' : l.classId);
const before = (l: Lesson) => { try { return localStorage.getItem(keyOf(l)) ?? ''; } catch { return ''; } };

export function PhoneDesk({ lesson, me, people = [], taskId, ready, onClose }: { lesson: Lesson; me: Me; people?: Person[]; taskId: string; ready?: () => Promise<unknown>; onClose: () => void }) {
  const [desk, setDesk] = useState<Desk | null>(null), [failed, setFailed] = useState(false), [round, setRound] = useState(0), [choosing, setChoosing] = useState(false), [, redraw] = useState(0);
  const list = desk?.people ?? people, start = useRef({ lesson, me, ready, taskId, who: [] as string[] });
  const [who, setWho] = useState(() => { const was = before(lesson); return isMade(was) || people.some((p) => p.id === was) ? was : people[0]?.id ?? madeUp(0).id; });
  // Learner A and Learner B are both in the lesson, so either finds a partner there.
  start.current.who = isMade(who) || !people.length ? [madeUp(0).id, madeUp(1).id, who] : [who];
  const [open, setOpen] = useState([who]), [shape, setShape] = useState<Shape>({ kind: 'phone' });
  useEffect(() => {
    let on = true;
    const next = new Desk(start.current.lesson, start.current.me);
    setDesk(null); setFailed(false);
    void (async () => { try { await start.current.ready?.(); await next.open(); await next.join(start.current.who); if (on) setDesk(next); } catch (e) { console.error(e); if (on) setFailed(true); } })();
    return () => { on = false; };
  }, [round]);
  useBackCloses(true, onClose);
  const box = useRef<HTMLDivElement>(null), all = useRef<HTMLDivElement>(null), [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = box.current!, look = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    look();
    const o = new ResizeObserver(look); o.observe(el);
    all.current?.focus();
    return () => o.disconnect();
  }, []);
  const choose = (id: string) => {
    setWho(id); setOpen((was) => (was.includes(id) ? was : [...was, id].slice(-OPEN))); setChoosing(false);
    try { localStorage.setItem(keyOf(start.current.lesson), id); } catch { /* nothing can be kept here */ }
  };
  const again = () => { setChoosing(false); setRound((n) => n + 1); };
  const nameOf = (id: string) => (isMade(id) ? desk?.personOf(id)?.name ?? madeUp(id.charCodeAt(5) - 97).name : list.find((p) => p.id === id)?.name) ?? '';
  const own = shape.kind === 'phone', [w, h] = own ? [size.w, size.h] : pageOf(shape), rim = own ? 0 : RIM[shape.kind] * 2;
  const scale = own ? 1 : Math.min(1, (size.w - 16) / (w + rim), (size.h - 24) / (h + rim)), place = { x: 0, y: 0, w: (w + rim) * scale, h: (h + rim) * scale, scale };
  const made = isMade(who) ? desk?.choice(who) : null, pick = (key: 'version' | 'group', n: number) => { desk?.choose(who, { [key]: n }); redraw((x) => x + 1); };
  const count = Math.max(2, desk?.versions.length ?? 0, ...open.filter(isMade).map((id) => id.charCodeAt(5) - 96));
  const seg = (label: string, all: string[], at: number, set: (n: number) => void) => (
    <div className="dv-seg"><span>{label}</span><span className="pho-seg" role="group" aria-label={label}>{all.map((x, i) => <button key={i} type="button" aria-pressed={i === at} onClick={() => set(i)}>{x}</button>)}</span></div>
  );
  return createPortal(
    <div className="dv-phone" role="dialog" aria-modal="true" aria-label="As a learner" tabIndex={-1} ref={all} onKeyDown={(e) => { if (e.key === 'Escape' && !choosing) onClose(); }}>
      <header>
        <button type="button" className="dv-name" aria-haspopup="dialog" aria-expanded={choosing} aria-label={`${nameOf(who)}. Choose a learner or a device`} onClick={() => setChoosing(true)}><b>{nameOf(who)}</b><Chevron open={choosing} /></button>
        <button type="button" className="dv-out" aria-label="Close As a learner" onClick={onClose}><UiIcon name="close" size={22} /></button>
      </header>
      <main ref={box} className={own ? '' : 'is-framed'}>
        {failed && <p className="empty">We couldn’t open the preview just now. Check your connection. <button type="button" className="btn" onClick={again}>Try again</button></p>}
        {!failed && size.w > 0 && open.map((id) => (
          <div key={id} className="dv-one" hidden={id !== who} style={{ width: place.w, height: place.h }}>
            <Device key={round} desk={desk} person={id} taskId={start.current.taskId} shape={shape} place={place} bare={own ? [w, h] : undefined} name={`${nameOf(id)}, ${shape.kind}`} go onReady={() => {}} />
          </div>
        ))}
      </main>
      {choosing && <PhoneSheet title="As a learner" onClose={() => setChoosing(false)}>
        {seg('Device', KINDS.map(([, n]) => n), KINDS.findIndex(([k]) => k === shape.kind), (n) => setShape({ kind: KINDS[n][0] }))}
        {made && desk!.versions.length > 0 && seg('Version', desk!.versions, made.version, (n) => pick('version', n))}
        {made && desk!.groups.length > 1 && desk!.groups.length < 5 && seg('Group', desk!.groups, made.group, (n) => pick('group', n))}
        {list.map((p) => <Who key={p.id} name={p.name} on={p.id === who} onClick={() => choose(p.id)} />)}
        <h3 className="dv-part">Made-up learners</h3>
        {Array.from({ length: Math.min(8, count + 1) }, (_, i) => madeUp(i)).map((p) => <Who key={p.id} name={p.name} on={p.id === who} onClick={() => choose(p.id)} />)}
        <h3 className="dv-part">This preview</h3>
        <SheetRow label="Start again" hint="Clears what was written here" onClick={again} />
      </PhoneSheet>}
    </div>,
    document.body,
  );
}
function Who({ name, on, onClick }: { name: string; on: boolean; onClick: () => void }) {
  return <button type="button" className="pho-row" aria-pressed={on} onClick={onClick}><span>{name}</span>{on && <UiIcon name="check" size={20} />}</button>;
}
