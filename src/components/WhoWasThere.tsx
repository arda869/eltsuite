import { useEffect, useMemo, useRef, useState } from 'react';
import { tell } from '../lib/ask';
import { useAuth } from '../lib/auth';
import type { ClassDoc, Item } from '../lib/classes';
import { canEdit } from '../lib/coteach';
import { dayAndTime, dayName } from '../lib/days';
import { useLearners, type Learner } from '../lib/learners';
import { onItsWay } from '../lib/onItsWay';
import { canRecord, clearRegister, DID_MAX, pastTimes, recordOf, saveRegister, useRegisters, whoCould, type Past, type Register } from '../lib/register';
import { minutesOf, useAttendanceState, type Attendance } from '../lib/reports';
import type { Occurrence, Session } from '../lib/sessions';
import { Avatar } from './avatars';
import { UiIcon } from './UiIcon';
import { showUndo } from './UndoToast';
import { Window } from './Window';
import './announce-window.css';
import './who-was-there.css';

// “Who was there?”, for a lesson that wasn't taught live: everybody is ticked, and the teacher unticks who was away. Nothing
// is saved until they say so. In the card of a finished lesson in the calendar, and in Reports under Attendance (lib/register.ts).

const QUESTION = 'Who was there?';
/** What was ticked when a save failed, so it is there again when the window opens. */
const drafts = new Map<string, { here: string[]; did: string }>();
const inThere = (n: number, of: number) => (n === of ? (of === 1 ? 'Your learner was there' : `All ${of} learners were there`) : n ? `${n} of ${of} learners ${n === 1 ? 'was' : 'were'} there` : 'Nobody was there');

type About = Past & { classId: string; learners: Learner[] };
function WhoWindow({ classId, o, item, kept, learners, onClose, onFailed }: About & { onClose: () => void; /** It couldn't be saved. False: nobody can show the window again. */ onFailed: () => boolean }) {
  const people = useMemo(() => whoCould(learners, o.start, kept.rows), [learners, o.start, kept.rows]);
  const draft = drafts.get(`${classId}/${kept.id}`), known = !!kept.reg || kept.rows.length > 0;
  const [here, setHere] = useState(() => new Set(draft?.here ?? people.filter((p) => !known || (p.row && minutesOf(p.row) > 0)).map((p) => p.uid)));
  const [did, setDid] = useState(draft?.did ?? kept.reg?.did ?? '');
  const n = people.filter((p) => here.has(p.uid)).length, all = n === people.length, when = dayAndTime(o.start);
  const send = (job: { done: Promise<unknown>; undo: () => Promise<unknown> }, says: string) => {
    const back = { here: [...here], did };
    const failed = () => {
      drafts.set(`${classId}/${kept.id}`, back);
      if (!onFailed()) void tell('We couldn’t save who was there. Check your connection and try again. Open “Who was there?” again: your ticks are still there.');
    };
    drafts.delete(`${classId}/${kept.id}`);
    onClose();
    onItsWay(job.done, failed).then(() => showUndo(says, () => job.undo().catch(() => tell('We couldn’t undo that. Check your connection and try again.'))), failed);
  };
  const save = () => send(saveRegister(classId, o, item, kept, people, here, did), `${inThere(n, people.length)}.`);
  const flip = (uid: string) => setHere((was) => { const now = new Set(was); if (!now.delete(uid)) now.add(uid); return now; });
  return (
    <Window size="sm" steady className="wwt-win" title={QUESTION} sub={`${item?.title ?? 'Lesson'} · ${when}`} onClose={onClose} onSubmit={save}
      note={draft ? <span className="error" role="alert">We couldn’t save that just now. Check your connection and try again.</span>
        : known ? <button type="button" className="btn link small" onClick={() => send(clearRegister(classId, kept), `The attendance for ${when} is cleared.`)}>Clear the attendance</button> : undefined}
      actions={<><button type="button" className="btn" onClick={onClose}>Cancel</button><button type="submit" className="btn primary" disabled={!people.length}>{all && !known && people.length > 1 ? 'Everyone was there' : 'Save'}</button></>}>
      <p className="hint" role="status">{!people.length ? 'No learners had joined this class by that day.' : all ? 'Choose anyone who was away.' : `${inThere(n, people.length)}.`}</p>
      <div className="an-people" role="group" aria-label={QUESTION}>
        {people.map((p) => <button type="button" key={p.uid} aria-pressed={here.has(p.uid)} onClick={() => flip(p.uid)}><Avatar k={p.id} name={p.name} size={24} />{p.name}<UiIcon name="check" size={14} /></button>)}
      </div>
      <label className="field wwt-did"><span>What we did (optional)</span>
        <input value={did} maxLength={DID_MAX} placeholder="For example, Unit 4, pages 32 and 33" onChange={(e) => setDid(e.target.value)} />
        <small className="hint">Only the class’s teachers see this line.</small>
      </label>
    </Window>
  );
}

/** The window, wherever it is opened from. A save that fails brings it back with the same ticks, while this page is open. */
export function useWho(classId: string, learners: Learner[]) {
  const [open, setOpen] = useState<Past | null>(null), on = useRef(true);
  useEffect(() => { on.current = true; return () => { on.current = false; }; }, []);
  return { open: setOpen, window: open && <WhoWindow key={open.kept.id} {...open} classId={classId} learners={learners} onClose={() => setOpen(null)} onFailed={() => (on.current && setOpen(open), on.current)} /> };
}

/** In the card of a lesson in the calendar that is over. Nothing for one that is still to come, was taught live or is online. */
export function WhoWasThere({ o, c, item }: { o: Occurrence; c?: ClassDoc; item?: Item }) {
  return c && !c.session && canRecord(o, item) ? <Line o={o} c={c} item={item} /> : null;
}
function Line({ o, c, item }: { o: Occurrence; c: ClassDoc; item?: Item }) {
  const { user } = useAuth(), learners = useLearners(c.id), registers = useRegisters(c.id), attendance = useAttendanceState(c.id);
  const kept = recordOf(o, item, registers ?? [], attendance ?? []), who = useWho(c.id, learners ?? []), may = canEdit(c, user?.uid);
  const people = whoCould(learners ?? [], o.start, kept.rows), known = !!kept.reg || kept.rows.length > 0;
  if (!learners || !registers || !attendance || kept.live || !people.length || (!known && !may)) return null;
  const n = people.filter((p) => p.row && minutesOf(p.row) > 0).length;
  return (
    <li>
      <UiIcon name="check" size={18} />
      <span className="ttb-line-t"><b>{known ? inThere(n, people.length) : QUESTION}</b><span>{known ? kept.reg?.did || 'In Reports, under Attendance' : 'Tick the names, for your attendance'}</span></span>
      {may && <button type="button" className="btn small-btn" aria-haspopup="dialog" aria-label={known ? 'Change who was there' : 'Tick who was there'} onClick={() => who.open({ o, item, kept })}>{known ? 'Change' : 'Tick names'}</button>}
      {who.window}
    </li>
  );
}

const MONTH = 30 * 864e5, FEW = 3;
/** In Reports: the lessons of the last month that are over and have nothing written down. */
export function NotWrittenDown({ classId, learners, sessions, items, registers, attendance, onOpen }: { classId: string; learners: Learner[]; sessions: Session[]; items: Item[]; registers: Register[]; attendance: Attendance[]; onOpen: (p: Past) => void }) {
  const [all, setAll] = useState(false);
  const list = useMemo(() => pastTimes(classId, sessions, items, registers, attendance, Date.now() - MONTH).filter((p) => !p.kept.reg && !p.kept.rows.length && whoCould(learners, p.o.start, []).length), [classId, sessions, items, registers, attendance, learners]);
  if (!list.length) return null;
  return (
    <section className="wwt-past" aria-labelledby="wwt-past-h">
      <h3 id="wwt-past-h">Lessons without attendance</h3>
      <ul>
        {(all ? list : list.slice(0, FEW)).map((p) => (
          <li key={p.kept.id}><span><b>{p.item?.title ?? 'No lesson chosen'}</b><small>{dayAndTime(p.o.start)}</small></span>
            <button type="button" className="btn small-btn" aria-haspopup="dialog" aria-label={`Tick who was there: ${p.item?.title ?? 'the lesson'}, ${dayName(p.o.start)}`} onClick={() => onOpen(p)}>Tick names</button></li>
        ))}
      </ul>
      {!all && list.length > FEW && <button type="button" className="btn link small" onClick={() => setAll(true)}>Show {list.length - FEW} more</button>}
    </section>
  );
}
