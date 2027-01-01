import { GETS_COPY, GETS_MINE, GETS_OWN } from '../lib/giveWords';
import { useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { DateTimeField } from '../components/DateTimeField';
import { TopicChoice } from '../components/TopicChoice';
import { usePhotos } from '../components/phone/Photos';
import { UiIcon } from '../components/UiIcon';
import { Window } from '../components/Window';
import { useAuth } from '../lib/auth';
import type { ClassDoc, Topic } from '../lib/classes';
import { placeOf } from '../lib/openFile';
import { COPY_FIRST } from '../lib/schoolFiles';
import { useNextLesson } from '../lib/sessions';
import { newSharedDoc, type DocKind, type SharedDoc } from '../lib/sharedDocs';
import { makeThing, makingFile } from '../lib/useMaking';
import type { Alone } from './toLesson';
import '../feedback/feedback.css';
import './tools.css';

// Add in a class, for everything an app makes that stands on its own there: one of the teacher's files, or a new one. A new
// one opens in its app, and its Add to a class already has this class, topic and date (DocPage).

export type ToClass = { c: ClassDoc; topicId: string | null; topics: Topic[]; onClose: () => void; onAdded: (id: string, topicId: string | null, opens: boolean) => void };
/** Another way to have one: uploading it, or making it in a window of its own. It gives the new one's id, which is then chosen
 *  in the list, or nothing when there is none. */
export type Start = { name: string; about: string; icon?: string } & ({ /** Files to choose from the device. */ accept: string; /** A photo will do. */ photos?: boolean; file: (f: File) => Promise<string | void> } | { open: () => void });
type What<T extends { id: string; title: string }> = {
  /** The app, as the menu says it. */ title: string;
  /** Learners open the file itself, not a copy. */ own?: boolean;
  /** The organisation's files of this kind, listed after the teacher's own. `copies`: the class gets one from My Files, so a copy goes there. */
  school?: { name: string; files: T[] }; copies?: boolean;
  /** What one is called in a sentence: “writing task”. */ thing: string; kind?: DocKind;
  files: T[] | null | 'error'; line: (d: T) => string; /** What is said when there are none to choose. */ none?: string;
  /** In place of a new one made in its app. */ starts?: Start[]; /** Chosen from outside: one just made. */ made?: string;
  /** What the button says, when it doesn’t add straight away. */ button?: string;
  /** Why this one can’t be added, or ''. */ off?: (d: T) => string;
  /** What a new file starts with; read when it is made. */ fresh?: () => Promise<{ title?: string; more: Parameters<typeof newSharedDoc>[4] }>;
  /** Asked before a file is added: false stops it. */ sure?: (d: T) => Promise<boolean>;
  /** Gives the item's id, or '' when another page has opened. */ add: (d: T, alone: Alone) => Promise<string>;
  /** Over the list. */ first?: (busy: boolean) => ReactNode;
  /** Under it, for a new one (null) or the one chosen. */ more?: (d: T | null, busy: boolean) => ReactNode;
  /** Learners hand something in, so it can have a date. */ due?: boolean;
};
const FAILED = 'Check your connection and try again. Nothing has changed.';

export function FileToClass<T extends { id: string; title: string } = SharedDoc>({ c, topicId: first, topics, onClose, onAdded, what }: ToClass & { what: What<T> }) {
  const { user } = useAuth(), navigate = useNavigate(), here = placeOf(useLocation(), c.name), { kind, thing, files, due: dated = true, starts } = what;
  const [to, setTo] = useState(starts ? '' : 'new'), [topicId, setTopicId] = useState(first ?? ''), [due, setDue] = useState(''), next = useNextLesson(c.id);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const mine = Array.isArray(files) ? files : [], [seen, setSeen] = useState(what.made ?? ''), picker = useRef<HTMLInputElement>(null), taking = useRef<((f: File) => Promise<string | void>) | null>(null), [wait, setWait] = useState('');
  if (what.made && what.made !== seen) { setSeen(what.made); setTo(what.made); }
  const school = files === 'error' ? undefined : what.school, file = mine.find((d) => d.id === to) ?? school?.files.find((d) => d.id === to), ofSchool = !!file && !mine.includes(file);
  const row = (d: T) => <button key={d.id} type="button" role="radio" aria-checked={to === d.id} disabled={busy || !!what.off?.(d)} onClick={() => setTo(d.id)}><span><b>{d.title}</b><small>{what.off?.(d) || what.line(d)}</small></span>{to === d.id && <UiIcon name="check" size={18} />}</button>;
  const take = async (f: File) => {
    setWait(`Uploading “${f.name}”…`); setError('');
    const [{ uploadEach }] = [await import('../lib/uploadPlan')];
    let id = '';
    const [left] = await uploadEach([f], async () => { id = (await taking.current!(f)) || ''; });
    setWait('');
    if (left) return setError(left.why.charAt(0).toUpperCase() + left.why.slice(1));
    if (id) setTo(id);
  };
  const upload = (s: Extract<Start, { accept: string }>) => { taking.current = s.file; picker.current!.accept = s.accept; picker.current!.click(); };
  const snap = starts?.find((s): s is Extract<Start, { accept: string }> => 'file' in s && !!s.photos);
  const photos = usePhotos(([f]) => { taking.current = snap!.file; void take(f); }, { title: snap?.name ?? '', also: { label: 'Another file from this phone', icon: 'folder', onClick: () => upload(snap!) } });
  const go = async () => {
    if (!user || busy || (!file && starts)) return;
    setBusy(true); setError('');
    if (!file) {
      if (!kind) return;
      const q = new URLSearchParams({ for: c.id, ...(topicId ? { topic: topicId } : {}), ...(dated && due ? { due } : {}) });
      const made = await makeThing({ ...makingFile(kind), failed: () => setError(`We couldn’t make the ${thing}. ${FAILED}`) }, async () => {
        const start = await what.fresh?.();
        return `/doc/${await newSharedDoc({ uid: user.uid, name: user.displayName || 'Teacher' }, kind, start?.title ?? '', '', { ...start?.more, toOpen: true })}?${q}`;
      }, (at) => navigate(at, { state: { from: here } }));
      return made ? onClose() : setBusy(false);
    }
    try {
      if (what.sure && !(await what.sure(file))) return setBusy(false);
      const id = await what.add(file, { topicId: topicId || null, due: dated && due ? new Date(due).getTime() : null });
      if (id) onAdded(id, topicId || null, false);
    } catch (e) {
      console.error(e);
      setError((e as { said?: string }).said || `We couldn’t add “${file.title}”. ${FAILED}`);
      setBusy(false);
    }
  };
  return (
    <Window size="md" steady kicker={`Add to ${c.name}`} title={what.title} sub={what.own && ofSchool && what.copies ? GETS_MINE : what.own ? GETS_OWN : GETS_COPY} onClose={onClose} closeDisabled={busy} onSubmit={() => void go()} bodyClassName="xt-add"
      note={error ? <span className="error" role="alert">{error}</span> : wait ? <span role="status">{wait}</span> : undefined}
      actions={<>
        <button type="button" className="btn" disabled={busy} onClick={onClose}>Cancel</button>
        <button type="submit" className="btn primary" disabled={busy || !!wait || (!!starts && !file)}>{busy ? 'One moment…' : starts ? what.button ?? `Add ${thing}` : file ? `Add ${thing}` : `Make a ${thing}`}</button>
      </>}>
      {what.first?.(busy)}
      {starts && <div className="xt-adds">
        {starts.map((s) => <button key={s.name} type="button" className="btn" disabled={busy || !!wait} data-tip={s.about} onClick={() => { if ('open' in s) return s.open(); if (s === snap && photos.phone) photos.open(); else upload(s); }}><UiIcon name={s.icon ?? 'upload'} size={16} /> {s.name}</button>)}
        {what.starts?.some((s) => 'file' in s) && <input ref={picker} type="file" hidden aria-label={`Upload a ${thing}`} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void take(f); }} />}
        {snap && photos.phone && photos.fields}
      </div>}
      <div className="xt-lessons" role="radiogroup" aria-label={`Which ${thing}`} tabIndex={-1}>
        {!starts && <button type="button" role="radio" aria-checked={!file} disabled={busy} onClick={() => setTo('new')}><span><b>New {thing}</b><small>{`Make the ${thing}, then add it here`}</small></span><UiIcon name={file ? 'plus' : 'check'} size={18} /></button>}
        {files === null ? <p className="xt-wait" role="status">One moment…</p> : files === 'error' ? <p className="xt-wait" role="alert">We couldn’t open your files. Check your connection and try again.</p>
          : !mine.length && !school && what.none ? <p className="xt-wait">{what.none}</p> : <>
            {school && mine.length > 0 && <span className="xt-from">My Files</span>}
            {mine.map(row)}
            {school && <><span className="xt-from">{school.name}</span>{school.files.map(row)}</>}
          </>}
      </div>
      {what.more?.(file ?? null, busy)}
      {ofSchool && what.copies && <p className="xt-note">{COPY_FIRST(file.title, school!.name)}</p>}
      <div className="xt-two">
        <TopicChoice topics={topics} value={topicId} onChange={setTopicId} />
        {dated && <DateTimeField label="Due (optional)" time="23:59" value={due} onChange={setDue} next={next} />}
      </div>
    </Window>
  );
}
