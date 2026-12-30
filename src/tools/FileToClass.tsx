import { useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { DateTimeField } from '../components/DateTimeField';
import { TopicChoice } from '../components/TopicChoice';
import { UiIcon } from '../components/UiIcon';
import { Window } from '../components/Window';
import { useAuth } from '../lib/auth';
import type { ClassDoc, Topic } from '../lib/classes';
import { placeOf } from '../lib/openFile';
import { useNextLesson } from '../lib/sessions';
import { newSharedDoc, type DocKind, type SharedDoc } from '../lib/sharedDocs';
import { makeThing, makingFile } from '../lib/useMaking';
import type { Alone } from './toLesson';
import '../feedback/feedback.css';
import './tools.css';

// Add in a class, for everything an app makes that stands on its own there: one of the teacher's files, or a new one. A new
// one opens in its app, and its Add to a class already has this class, topic and date (DocPage).

export type ToClass = { c: ClassDoc; topicId: string | null; topics: Topic[]; onClose: () => void; onAdded: (id: string, topicId: string | null, opens: boolean) => void };
type What = {
  /** The app, as the menu says it. */ title: string;
  /** What one is called in a sentence: “writing task”. */ thing: string; kind: DocKind;
  files: SharedDoc[] | null | 'error'; line: (d: SharedDoc) => string;
  /** Why this one can’t be added, or ''. */ off?: (d: SharedDoc) => string;
  /** What a new file starts with; read when it is made. */ fresh?: () => Promise<{ title?: string; more: Parameters<typeof newSharedDoc>[4] }>;
  /** Asked before a file is added: false stops it. */ sure?: (d: SharedDoc) => Promise<boolean>;
  add: (d: SharedDoc, alone: Alone) => Promise<string>;
  /** Over the list. */ first?: (busy: boolean) => ReactNode;
  /** Under it, for a new one (null) or the one chosen. */ more?: (d: SharedDoc | null, busy: boolean) => ReactNode;
  /** Learners hand something in, so it can have a date. */ due?: boolean;
};
const FAILED = 'Check your connection and try again. Nothing has changed.';

export function FileToClass({ c, topicId: first, topics, onClose, onAdded, what }: ToClass & { what: What }) {
  const { user } = useAuth(), navigate = useNavigate(), here = placeOf(useLocation(), c.name), { kind, thing, files, due: dated = true } = what;
  const [to, setTo] = useState('new'), [topicId, setTopicId] = useState(first ?? ''), [due, setDue] = useState(''), next = useNextLesson(c.id);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const mine = Array.isArray(files) ? files : [], file = mine.find((d) => d.id === to);
  const go = async () => {
    if (!user || busy) return;
    setBusy(true); setError('');
    if (!file) {
      const q = new URLSearchParams({ for: c.id, ...(topicId ? { topic: topicId } : {}), ...(dated && due ? { due } : {}) });
      const made = await makeThing({ ...makingFile(kind), failed: () => setError(`We couldn’t make the ${thing}. ${FAILED}`) }, async () => {
        const start = await what.fresh?.();
        return `/doc/${await newSharedDoc({ uid: user.uid, name: user.displayName || 'Teacher' }, kind, start?.title ?? '', '', { ...start?.more, toOpen: true })}?${q}`;
      }, (at) => navigate(at, { state: { from: here } }));
      return made ? onClose() : setBusy(false);
    }
    try {
      if (what.sure && !(await what.sure(file))) return setBusy(false);
      onAdded(await what.add(file, { topicId: topicId || null, due: dated && due ? new Date(due).getTime() : null }), topicId || null, false);
    } catch (e) {
      console.error(e);
      setError(`We couldn’t add “${file.title}”. ${FAILED}`);
      setBusy(false);
    }
  };
  return (
    <Window size="md" steady kicker={`Add to ${c.name}`} title={what.title} onClose={onClose} closeDisabled={busy} onSubmit={() => void go()} bodyClassName="xt-add"
      note={error ? <span className="error" role="alert">{error}</span> : undefined}
      actions={<>
        <button type="button" className="btn" disabled={busy} onClick={onClose}>Cancel</button>
        <button type="submit" className="btn primary" disabled={busy}>{busy ? 'One moment…' : file ? `Add ${thing}` : `Make a ${thing}`}</button>
      </>}>
      {what.first?.(busy)}
      <div className="xt-lessons" role="radiogroup" aria-label={`Which ${thing}`} tabIndex={-1}>
        <button type="button" role="radio" aria-checked={!file} disabled={busy} onClick={() => setTo('new')}><span><b>New {thing}</b><small>{`Make the ${thing}, then add it here`}</small></span><UiIcon name={file ? 'plus' : 'check'} size={18} /></button>
        {files === null ? <p className="xt-wait" role="status">One moment…</p> : files === 'error' ? <p className="xt-wait" role="alert">We couldn’t open your files. Check your connection and try again.</p>
          : mine.map((d) => <button key={d.id} type="button" role="radio" aria-checked={to === d.id} disabled={busy || !!what.off?.(d)} onClick={() => setTo(d.id)}><span><b>{d.title}</b><small>{what.off?.(d) || what.line(d)}</small></span>{to === d.id && <UiIcon name="check" size={18} />}</button>)}
      </div>
      {what.more?.(file ?? null, busy)}
      <div className="xt-two">
        <TopicChoice topics={topics} value={topicId} onChange={setTopicId} />
        {dated && <DateTimeField label="Due (optional)" time="23:59" value={due} onChange={setDue} next={next} />}
      </div>
    </Window>
  );
}
