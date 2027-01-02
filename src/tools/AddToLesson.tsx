import { GETS_COPY, GETS_MINE, GETS_OWN } from '../lib/giveWords';
import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { collection, getDocs } from 'firebase/firestore';
import { showDone } from '../components/UndoToast';
import { CopyLater } from '../things/CopyLater';
import type { Thing } from '../things/thing';
import { UiIcon } from '../components/UiIcon';
import { ClassRows, ClassSelect } from '../components/ClassPick';
import { DateTimeField } from '../components/DateTimeField';
import { TopicChoice } from '../components/TopicChoice';
import { useNextLesson } from '../lib/sessions';
import { Window } from '../components/Window';
import { useAuth } from '../lib/auth';
import type { ClassDoc, Item, Topic } from '../lib/classes';
import { allTeacherClasses } from '../lib/coteach';
import { db } from '../lib/firebase';
import { isAlone, kindLabel } from '../lib/itemKind';
import { placeOf } from '../lib/openFile';
import type { SharedDoc } from '../lib/sharedDocs';
import { playsAlone } from '../lib/playWays';
import { miniName } from '../minigames/model';
import { addName, isTool, mapOf, chartOf, NEEDS_LESSON, shownName, standsAlone, toolMissing, type Into, type ToolContent, type ToolKind } from './model';
import { chartQuestions, lettersOn, type Way } from './nodes';
import { mayAddTask } from '../lib/testChoice';
import { addToLesson, CLASS_USE, type Place } from './toLesson';
import type { ArchiveItem } from '../lib/archive';
import '../feedback/feedback.css';
import './tools.css';

// The one window for every app that makes something: the class, then a lesson there or a new one, and for a map or a chart
// what learners do with it. Flashcards and AI Language Feedback's tasks can also stand on their own in a class, beside its
// lessons, so for them the button is “Add to a class” and the window asks which. The lesson gets a copy, so a change here later never changes what learners have.
// Only a recording can change in its lessons later, when the teacher chooses Update lessons.

const HowUsed = lazy(() => import('../flash/HowUsed'));

const LAST = 'll.toolClass';
const day = (at: number) => {
  const d = new Date(at), today = new Date(), days = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date(today).setHours(0, 0, 0, 0)) / 86_400_000);
  return days === 0 ? 'today' : days === 1 ? 'tomorrow' : days === -1 ? 'yesterday' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
};
type Rows = { items: Item[]; topics: Record<string, string>; units: Topic[]; when: Record<string, number> };

type Kind = ToolKind | 'task' | 'flash' | 'minigame' | 'survey' | 'pdf' | 'recording' | 'video' | 'doc';
const NOTE: Partial<Record<Kind, string>> = {
  write: 'You get a writing task in the lesson. When learners hand in, you’ll find their texts here and in the lesson.',
  say: 'The lesson gets the practice, with your examples. When learners send their recordings, you’ll find them here and in the lesson.',
  flash: 'You choose in the lesson how learners practise the cards.',
  talk: 'Learners can start talking when they open the lesson.',
  minigame: 'The pictures and sounds go with the game.',
  survey: 'Learners answer the survey in the lesson. You see their answers here, in Surveys.',
  pdf: 'The lesson gets the learner’s copy: the gaps are empty, and your answers and notes are left out.',
  recording: 'The lesson gets the recording, with the script. To change it there too later, choose Update lessons.',
  task: 'The task goes at the end of the lesson. Learners can do the task when they can see the lesson.',
  video: 'The lesson gets the video, with the script.',
};
/** The same, on its own in a class. */
const NOTE_ALONE: Partial<Record<Kind, string>> = {
  write: 'Learners open the writing task from the class. When they hand in, you’ll find their texts here and in the class.',
  say: 'Learners open the practice from the class. When they send their recordings, you’ll find them here and in the class.',
  talk: 'Learners open the conversation from the class and can start talking.',
  minigame: 'Learners open the game from the class and play on their own.',
};

/** A material: what learners do with it is chosen here, and it goes on its own in the class, or in a lesson as before. */
export type Stand = { note?: string; /** Learners open the file itself, not a copy. */ own?: boolean; /** The organisation's file: a copy in My Files is what they open. */ viaMine?: boolean; more?: ReactNode; /** Something is handed in. */ dated?: boolean; /** Never as a task in a lesson from here. */ only?: boolean; give: (at: { classId: string; className: string; topicId: string | null; due: number | null; /** The name typed in the window, where it asks for one. */ title: string }) => Promise<string> };
export function AddToLesson({ stand, inLesson, d: file, tool = file?.tool, media, task, onAdded, lack: missing = '', named, put, into, lesson, onClose }: { /** It opens on “In a lesson”. */ lesson?: boolean; stand?: Stand; /** In a lesson only: the window it was opened from puts it in the class itself. */ inLesson?: boolean; into?: Into; d?: SharedDoc; /** What is on the page now, when it is open. */ tool?: ToolContent; /** A recording or a video, in place of a file. */ media?: ArchiveItem; /** A task just made for one class, in place of a file: the class is known, and the lesson it came from is left out. With `put`. */ task?: { title: string; classId: string; not: string }; onAdded?: () => void; /** What is still missing before it can go in a lesson. */ lack?: string; /** Its task can be given another title. */ named?: boolean; /** Puts it in the lesson itself, for what the server checks first: a PDF. What it says when it can’t is shown (`said`). */ put?: (place: Place, title: string) => Promise<{ itemId: string }>; onClose: () => void }) {
  const { user } = useAuth();
  const [taskName, setTaskName] = useState(file?.title ?? '');
  const kind = (task ? 'task' : media ? (media.kind === 'video' ? 'video' : 'recording') : file!.kind) as Kind;
  // A file nobody has named goes in under its own title, not as “Untitled chart”.
  const d = task ? { id: '', title: task.title } : media ? { id: media.id, title: media.name } : named ? { ...file!, title: taskName.trim() || file!.title } : isTool(kind) ? { ...file!, title: shownName(file!.title, kind, tool) } : file!;
  // “Open the lesson” is chosen after this window has gone, so it goes there itself.
  const navigate = useNavigate(), here = placeOf(useLocation(), d.title);
  const [classes, setClasses] = useState<ClassDoc[] | null>(null);
  const [classId, setClassId] = useState('');
  const [rows, setRows] = useState<Rows | null>(null);
  const [to, setTo] = useState('');
  const [way, setWay] = useState<Way>('look');
  // Hot potato needs somebody to pass it to.
  const forGroups = kind === 'minigame' && !!file?.mini && !playsAlone(file.mini.game), canStand = !inLesson && (!!stand || (!task && !media && standsAlone(kind) && !forGroups));
  const [alone, setAlone] = useState(canStand && !lesson), [ids, setIds] = useState<string[]>([]);
  const [topicId, setTopicId] = useState(into?.topicId ?? ''), [due, setDue] = useState(into?.at ?? '');
  const [use, setUse] = useState(CLASS_USE);
  const next = useNextLesson(ids.length === 1 ? ids[0] : undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (user) void allTeacherClasses(user.uid).then((l) => {
      const live = l.filter((c) => (task ? c.id === task.classId : c.status === 'active')).sort((a, b) => a.name.localeCompare(b.name));
      setClasses(live);
      const first = live.find((c) => c.id === (into?.classId ?? localStorage.getItem(LAST)))?.id ?? live[0]?.id ?? '';
      // Nobody gets anything by accident: a class is ticked only when this was opened from it.
      setClassId(first); setIds(into?.classId && first === into.classId ? [first] : []);
    }, () => { setClasses([]); setError('We couldn’t open your classes. Check your connection and try again.'); });
  }, [user]);
  useEffect(() => {
    if (!classId) return;
    let on = true;
    setRows(null);
    void Promise.all([getDocs(collection(db, 'classes', classId, 'items')), getDocs(collection(db, 'classes', classId, 'topics')).catch(() => null)]).then(([items, topics]) => {
      if (!on) return;
      // A game, a set or a file on its own in the class isn't a lesson: nothing goes inside it.
      const list = items.docs.map((x) => ({ id: x.id, ...(x.data() as Omit<Item, 'id'>) })).filter((x) => x.type !== 'material' && !isAlone(x) && x.id !== task?.not);
      const when = Object.fromEntries(list.flatMap((x) => (x.schedule?.at ? [[x.id, x.schedule.at]] : [])));
      // The next lesson first, then the newest.
      const now = Date.now() - 12 * 3600_000, next = (x: Item) => (when[x.id] >= now ? when[x.id] : Infinity);
      list.sort((a, b) => next(a) - next(b) || (b.order ?? 0) - (a.order ?? 0));
      setRows({ items: list, topics: Object.fromEntries((topics?.docs ?? []).map((t) => [t.id, (t.data() as Topic).name ?? ''])), units: (topics?.docs ?? []).map((t) => ({ ...(t.data() as Topic), id: t.id })).sort((a, b) => a.order - b.order), when });
      // A test is only chosen on purpose.
      setTo(list.find((x) => x.type !== 'exam')?.id ?? 'new');
    }, () => { if (on) { setRows({ items: [], topics: {}, units: [], when: {} }); setTo('new'); setError('We couldn’t open this class’s lessons. You can still make a new lesson.'); } });
    return () => void (on = false);
  }, [classId]);

  const map = mapOf(tool), chart = chartOf(tool), thing = map ? 'map' : chart?.chart === 'table' ? 'table' : 'chart';
  const letters = map ? lettersOn(map).length : 0, asks = chart ? chartQuestions(chart).length : 0;
  const ways: [Way, string, string, boolean][] = map || chart ? [
    ['look', 'On its own', `Learners look at the ${thing}`, true],
    ['questions', 'With questions', map ? (letters ? 'Learners label the letters on the map' : 'Put letters on the map first') : asks ? `Learners answer questions about the ${thing}` : 'Add more figures first', map ? letters > 0 : asks > 0],
    ['write', 'With writing', `Learners describe the ${thing}`, true],
  ] : [];
  const lack = missing || (isTool(kind) ? toolMissing(kind, tool) : '');
  const picked = classes?.find((c) => c.id === classId);
  const note = (forGroups ? `${NEEDS_LESSON(miniName(file!.mini!.game)).replace('Add it in', 'It goes in')} ` : '') + (NOTE[kind] ?? (way === 'questions' ? (map ? 'The letters are added as questions. Write the answers in the lesson, so learners’ work can be checked.' : 'We make the questions from your figures. You can change the questions in the lesson.') : ''));
  // On its own: in one class or several. A topic can be chosen when there is one class.
  const chosen = ids.flatMap((id) => classes?.find((c) => c.id === id) ?? []), said = chosen.length === 1 ? chosen[0].name : `${chosen.length} classes`;
  const pickClass = (id: string) => { const l = ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]; setIds(l); setTopicId(''); if (l.length === 1) setClassId(l[0]); };
  const units = chosen.length === 1 && chosen[0].id === classId ? rows?.units ?? [] : [];
  const give = async () => {
    if (!chosen.length || busy) return;
    setBusy(true); setError('');
    const left = chosen.map((c) => c.id);
    try {
      let last = '', ready = true;
      for (const c of chosen) {
        const topic = units.some((t) => t.id === topicId) ? topicId : null;
        const got = stand ? { itemId: await stand.give({ classId: c.id, className: c.name, topicId: topic, due: stand.dated && due ? new Date(due).getTime() : null, title: d.title }), ready: true } : await addToLesson({ ...file!, title: d.title }, kind as ToolKind | 'flash' | 'minigame', tool, { classId: c.id, className: c.name, item: null, alone: { topicId: topic, due: due ? new Date(due).getTime() : null, ...(kind === 'flash' ? { use } : {}) } }, 'look');
        last = got.itemId; ready &&= got.ready; left.shift();
      }
      try { localStorage.setItem(LAST, chosen[0].id); } catch { /* fine */ }
      onClose(); onAdded?.();
      const to = `/class/${chosen[0].id}`, opens = `${to}/lesson/${last}`;
      if (into) navigate(to);
      showDone(ready ? `Added to ${said}.` : `Added to ${said}. Learners can’t start yet. Open the conversation and choose “Let learners start”.`, chosen.length > 1 ? `Open ${chosen[0].name}` : 'Open', () => navigate(chosen.length > 1 ? to : opens, { state: { from: here } }));
    } catch (e) {
      console.error(e);
      setIds(left); // the classes that have it already aren't asked for again
      setError((e as { said?: string }).said || `We couldn’t add “${d.title}” to ${classes?.find((c) => c.id === left[0])?.name ?? 'the class'}. Check your connection and try again. Your work here is safe.`);
      setBusy(false);
    }
  };
  const go = async () => {
    if (!picked || !to || busy) return;
    const item = rows?.items.find((x) => x.id === to);
    if (item && !(await mayAddTask(classId, item.id, item))) return;
    setBusy(true); setError('');
    try {
      const place: Place = { classId, className: picked.name, item: item ? { id: item.id, title: item.title } : null };
      const { itemId, ready } = put ? { ...await put(place, d.title), ready: true } : await addToLesson(media ? { media, uid: user!.uid } : { ...file!, title: d.title }, media ? 'media' : kind as ToolKind | 'flash' | 'minigame' | 'survey', tool, place, way);
      if (!task) try { localStorage.setItem(LAST, classId); } catch { /* fine */ }
      onClose(); onAdded?.();
      const name = item?.title ?? d.title;
      showDone(ready ? `Added to “${name}”.` : `Added to “${name}”. Learners can’t start yet. Open the lesson and choose “${kind === 'survey' ? 'Ask this class' : 'Let learners start'}”.`, 'Open the lesson', () => navigate(`/class/${classId}/lesson/${itemId}`, { state: { from: here } }));
    } catch (e) {
      console.error(e);
      setError((e as { said?: string }).said || `We couldn’t add “${d.title}”. Check your connection and try again. Your work here is safe.`);
      setBusy(false);
    }
  };
  // A PDF can’t be pasted: only the server makes the learner’s copy.
  const copied: Thing | null = kind === 'pdf' || kind === 'task' || kind === 'doc' || kind === 'survey' || stand?.only ? null : { kind, name: d.title, from: { at: media ? 'media' : 'file', id: d.id }, ...(ways.length ? { way } : {}) };
  const line = (x: Item) => [kindLabel(x), rows!.when[x.id] ? day(rows!.when[x.id]) : x.topicId ? rows!.topics[x.topicId] : '', x.hidden ? 'hidden from learners' : ''].filter(Boolean).join(' · ');
  return (
    <Window title={task || inLesson || (media && !stand) ? 'Add to a lesson' : stand?.only ? 'Add to a class' : addName(kind)} kicker={named ? file!.title : d.title} sub={alone && stand?.own ? stand.viaMine ? GETS_MINE : GETS_OWN : GETS_COPY} size="md" steady onClose={onClose} closeDisabled={busy} bodyClassName="xt-add"
      note={lack ? undefined : copied ? <CopyLater thing={copied} disabled={busy} error={error} onCopied={onClose} /> : error ? <span className="xt-err" role="alert">{error}</span> : undefined}
      actions={alone ? <button type="button" className="btn primary" disabled={busy || !!lack || !chosen.length} onClick={() => void give()}>{busy ? 'Adding…' : chosen.length ? `Add to ${said}` : 'Add to a class'}</button>
        : <button type="button" className="btn primary" disabled={busy || !!lack || !picked || !to} onClick={() => void go()}>{busy ? 'Adding…' : 'Add to lesson'}</button>}>
      {lack ? <p className="xt-lack">{lack}</p> : classes && !classes.length && !error ? <p className="xt-lack">No classes yet. Make a class in Classes, then add “{d.title}” to {canStand ? 'the class' : 'one of its lessons'}.</p> : <>
        {named && <label className="field"><span>{alone ? 'Name in the class' : 'Task title'}</span><input value={taskName} maxLength={120} disabled={busy} onChange={(e) => setTaskName(e.target.value)} /></label>}
        {canStand && !stand?.only && <div className="seg xt-where" role="radiogroup" aria-label="Where to add">
          {([['On its own in the class', true], ['In a lesson', false]] as const).map(([label, v]) => <button key={label} type="button" role="radio" aria-checked={alone === v} className={alone === v ? 'on' : ''} disabled={busy} onClick={() => setAlone(v)}>{label}</button>)}
        </div>}
        {alone ? <>
          <div className="field"><span aria-hidden="true">Class</span>{classes ? <div className="xt-classes"><ClassRows many label="Class" classes={classes} picked={ids} onPick={pickClass} disabled={busy} /></div> : <p className="xt-wait" role="status">One moment…</p>}</div>
          <div className="xt-two">
            <TopicChoice topics={units} value={topicId} onChange={setTopicId} />
            {(!stand || stand.dated) && <DateTimeField label="Due (optional)" time="23:59" value={due} onChange={setDue} next={next} />}
          </div>
          {kind === 'flash' && <Suspense fallback={<p className="xt-wait" role="status">One moment…</p>}><HowUsed use={use} onUse={setUse} disabled={busy} /></Suspense>}
          {stand ? <>{stand.more}{stand.note && <p className="xt-note">{stand.note}</p>}</> : NOTE_ALONE[kind] && <p className="xt-note">{NOTE_ALONE[kind]}</p>}
        </> : <>
        {!task && <label className="field"><span>Class</span>
          <ClassSelect value={classId} disabled={!classes || busy} classes={classes ?? []} placeholder="One moment…" onChange={setClassId} />
        </label>}
        <div className="field"><span id="xt-lessons">Lesson</span>
          <div className="xt-lessons" role="radiogroup" aria-labelledby="xt-lessons" tabIndex={-1}>
            {!rows ? <p className="xt-wait" role="status">One moment…</p> : <>
              <button type="button" role="radio" aria-checked={to === 'new'} disabled={busy} onClick={() => setTo('new')}><span><b>New lesson</b><small>Hidden from learners until you show the lesson</small></span><UiIcon name={to === 'new' ? 'check' : 'plus'} size={18} /></button>
              {rows.items.map((x) => <button key={x.id} type="button" role="radio" aria-checked={to === x.id} disabled={busy} onClick={() => setTo(x.id)}><span><b>{x.title}</b><small>{line(x)}</small></span>{to === x.id && <UiIcon name="check" size={18} />}</button>)}
            </>}
          </div>
        </div>
        {ways.length > 0 && <div className="field"><span id="xt-ways">What learners do</span>
          <div className="wlb-cards" role="radiogroup" aria-labelledby="xt-ways">
            {ways.map(([k, name, about, can]) => <button key={k} type="button" role="radio" aria-checked={way === k} disabled={!can || busy} onClick={() => setWay(k)}><b>{name}</b><small>{about}</small></button>)}
          </div>
        </div>}
        <p className="xt-note">{note}</p>
        </>}
      </>}
    </Window>
  );
}
