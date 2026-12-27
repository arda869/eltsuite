import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { collection, getDocs } from 'firebase/firestore';
import { showDone } from '../components/UndoToast';
import { CopyLater } from '../things/CopyLater';
import type { Thing } from '../things/thing';
import { UiIcon } from '../components/UiIcon';
import { NSelect } from '../components/Select';
import { Window } from '../components/Window';
import { useAuth } from '../lib/auth';
import type { ClassDoc, Item, Topic } from '../lib/classes';
import { allTeacherClasses } from '../lib/coteach';
import { db } from '../lib/firebase';
import { kindLabel } from '../lib/itemKind';
import { placeOf } from '../lib/openFile';
import type { SharedDoc } from '../lib/sharedDocs';
import { isTool, mapOf, chartOf, shownName, toolMissing, type ToolContent, type ToolKind } from './model';
import { chartQuestions, lettersOn, type Way } from './nodes';
import { addToLesson } from './toLesson';
import type { ArchiveItem } from '../lib/archive';
import '../feedback/feedback.css';
import './tools.css';

// Add to a lesson: the class, then a lesson there or a new one, and for a map or a chart what learners do with it. The
// lesson gets a copy, so a change here later never changes what learners have.

const LAST = 'll.toolClass';
const day = (at: number) => {
  const d = new Date(at), today = new Date(), days = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date(today).setHours(0, 0, 0, 0)) / 86_400_000);
  return days === 0 ? 'today' : days === 1 ? 'tomorrow' : days === -1 ? 'yesterday' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
};
type Rows = { items: Item[]; topics: Record<string, string>; when: Record<string, number> };

export function AddToLesson({ d: file, tool = file?.tool, media, onClose }: { d?: SharedDoc; /** What is on the page now, when it is open. */ tool?: ToolContent; /** A recording or a video, in place of a file. */ media?: ArchiveItem; onClose: () => void }) {
  const { user } = useAuth();
  // A file nobody has named goes in under its own title, not as “Untitled chart”.
  const kind = media ? 'media' as const : file!.kind as ToolKind | 'flash' | 'minigame';
  const d = media ? { id: media.id, title: media.name } : isTool(kind) ? { ...file!, title: shownName(file!.title, kind, tool) } : file!;
  // “Open the lesson” is chosen after this window has gone, so it goes there itself.
  const navigate = useNavigate(), here = placeOf(useLocation(), d.title);
  const [classes, setClasses] = useState<ClassDoc[] | null>(null);
  const [classId, setClassId] = useState('');
  const [rows, setRows] = useState<Rows | null>(null);
  const [to, setTo] = useState('');
  const [way, setWay] = useState<Way>('look');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (user) void allTeacherClasses(user.uid).then((l) => {
      const live = l.filter((c) => c.status === 'active').sort((a, b) => a.name.localeCompare(b.name));
      setClasses(live);
      setClassId(live.find((c) => c.id === localStorage.getItem(LAST))?.id ?? live[0]?.id ?? '');
    }, () => { setClasses([]); setError('We couldn’t open your classes just now. Check your connection and try again.'); });
  }, [user]);
  useEffect(() => {
    if (!classId) return;
    let on = true;
    setRows(null);
    void Promise.all([getDocs(collection(db, 'classes', classId, 'items')), getDocs(collection(db, 'classes', classId, 'topics')).catch(() => null)]).then(([items, topics]) => {
      if (!on) return;
      const list = items.docs.map((x) => ({ id: x.id, ...(x.data() as Omit<Item, 'id'>) })).filter((x) => x.type !== 'flashcards');
      const when = Object.fromEntries(list.flatMap((x) => (x.schedule?.at ? [[x.id, x.schedule.at]] : [])));
      // The next lesson first, then the newest.
      const now = Date.now() - 12 * 3600_000, next = (x: Item) => (when[x.id] >= now ? when[x.id] : Infinity);
      list.sort((a, b) => next(a) - next(b) || (b.order ?? 0) - (a.order ?? 0));
      setRows({ items: list, topics: Object.fromEntries((topics?.docs ?? []).map((t) => [t.id, (t.data() as Topic).name ?? ''])), when });
      setTo(list[0]?.id ?? 'new');
    }, () => { if (on) { setRows({ items: [], topics: {}, when: {} }); setTo('new'); setError('We couldn’t open this class’s lessons just now. You can still make a new one.'); } });
    return () => void (on = false);
  }, [classId]);

  const map = mapOf(tool), chart = chartOf(tool), thing = map ? 'map' : chart?.chart === 'table' ? 'table' : 'chart';
  const letters = map ? lettersOn(map).length : 0, asks = chart ? chartQuestions(chart).length : 0;
  const ways: [Way, string, string, boolean][] = map || chart ? [
    ['look', 'On its own', `Learners look at the ${thing}`, true],
    ['questions', 'With questions', map ? (letters ? 'Learners label the letters on the map' : 'Put letters on the map first') : asks ? 'Learners answer questions about it' : 'Add more figures first', map ? letters > 0 : asks > 0],
    ['write', 'With writing', `Learners describe the ${thing}`, true],
  ] : [];
  const lack = isTool(kind) ? toolMissing(kind, tool) : '';
  const picked = classes?.find((c) => c.id === classId);
  const note = kind === 'write' ? 'It goes in as a writing task. When learners hand in, their texts wait for you here and in the lesson.'
    : kind === 'say' ? 'Your examples go in with it. When learners send their recordings, they wait for you here and in the lesson.'
    : kind === 'flash' ? 'The lesson gets a copy of the cards. You choose how learners practise them there.'
    : kind === 'minigame' ? 'The lesson gets a copy of the game, with the pictures and sounds.'
    : media ? `The lesson gets the ${media.kind === 'video' ? 'video' : 'recording'}, with the script.`
    : kind === 'talk' ? 'Learners can start talking as soon as they can open the lesson.'
    : way === 'questions' ? (map ? 'The letters go in as questions. Write the answers in the lesson, so they can be checked.' : 'We make the questions from your figures. You can change them in the lesson.') : '';
  const go = async () => {
    if (!picked || !to || busy) return;
    setBusy(true); setError('');
    try {
      const item = rows?.items.find((x) => x.id === to);
      const { itemId, ready } = await addToLesson(media ? { media, uid: user!.uid } : file!.kind === 'flash' || kind === 'minigame' ? file! : { ...file!, title: d.title }, kind, tool, { classId, className: picked.name, item: item ? { id: item.id, title: item.title } : null }, way);
      try { localStorage.setItem(LAST, classId); } catch { /* fine */ }
      onClose();
      const name = item?.title ?? d.title;
      showDone(ready ? `Added to “${name}”.` : `Added to “${name}”. Learners can’t start yet: open the lesson and choose “Let learners start”.`, 'Open the lesson', () => navigate(`/class/${classId}/lesson/${itemId}`, { state: { from: here } }));
    } catch (e) {
      console.error(e);
      setError('We couldn’t add it just now. Check your connection and try again. Your work here is safe.');
      setBusy(false);
    }
  };
  const copied: Thing = { kind: media ? (media.kind === 'video' ? 'video' : 'recording') : kind as Exclude<typeof kind, 'media'>, name: d.title, from: { at: media ? 'media' : 'file', id: d.id }, ...(ways.length ? { way } : {}) };
  const line = (x: Item) => [kindLabel(x), rows!.when[x.id] ? day(rows!.when[x.id]) : x.topicId ? rows!.topics[x.topicId] : '', x.hidden ? 'hidden from learners' : ''].filter(Boolean).join(' · ');
  return (
    <Window title="Add to a lesson" sub={d.title} size="md" steady onClose={onClose} closeDisabled={busy} bodyClassName="xt-add"
      note={lack ? undefined : <CopyLater thing={copied} disabled={busy} error={error} onCopied={onClose} />}
      actions={<button type="button" className="btn primary" disabled={busy || !!lack || !picked || !to} onClick={() => void go()}>{busy ? 'Adding…' : 'Add to lesson'}</button>}>
      {lack ? <p className="xt-lack">{lack}</p> : classes && !classes.length && !error ? <p className="xt-lack">No classes yet. Make a class in Classes, then add this to one of its lessons.</p> : <>
        <label className="field"><span>Class</span>
          <NSelect value={classId} disabled={!classes || busy} onChange={(e) => setClassId(e.target.value)} aria-label="Class">{(classes ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</NSelect>
        </label>
        <div className="field"><span id="xt-lessons">Lesson</span>
          <div className="xt-lessons" role="radiogroup" aria-labelledby="xt-lessons" tabIndex={-1}>
            {!rows ? <p className="xt-wait" role="status">One moment…</p> : <>
              <button type="button" role="radio" aria-checked={to === 'new'} disabled={busy} onClick={() => setTo('new')}><span><b>New lesson</b><small>Hidden from learners until you show it</small></span><UiIcon name={to === 'new' ? 'check' : 'plus'} size={18} /></button>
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
    </Window>
  );
}
