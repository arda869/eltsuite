import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { DateTimeField } from '../components/DateTimeField';
import { TopicChoice } from '../components/TopicChoice';
import { UiIcon } from '../components/UiIcon';
import { Window } from '../components/Window';
import { useAuth } from '../lib/auth';
import type { ClassDoc, Topic } from '../lib/classes';
import { useNextLesson } from '../lib/sessions';
import { newSharedDoc } from '../lib/sharedDocs';
import { placeOf } from '../lib/openFile';
import { makeThing, makingFile } from '../lib/useMaking';
import { FEEDBACK_WORD, sayIn, talkOf, TOOL, toolMissing, writeOf, type FeedbackKind } from './model';
import { useSavedFiles } from './SavedFiles';
import { addToLesson } from './toLesson';
import '../feedback/feedback.css';
import './tools.css';

// Add → AI Language Feedback in a class: one of the teacher's own tasks, or a new one. A new one opens in the app, as every
// one of them does, and its Add to a class already has this class, topic and date (DocPage).

const KINDS: FeedbackKind[] = ['write', 'talk', 'say'];
const FAILED = 'Check your connection and try again. Nothing has changed.';

export function FeedbackToClass({ c, topicId: first, topics, onClose, onAdded }: { c: ClassDoc; topicId: string | null; topics: Topic[]; onClose: () => void; onAdded: (id: string, topicId: string | null, opens: boolean) => void }) {
  const { user } = useAuth(), navigate = useNavigate(), here = placeOf(useLocation(), c.name);
  const [kind, setKind] = useState<FeedbackKind>('write'), [to, setTo] = useState('new');
  const [topicId, setTopicId] = useState(first ?? ''), [due, setDue] = useState(''), next = useNextLesson(c.id);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const all = useSavedFiles(KINDS), mine = Array.isArray(all) ? all.filter((d) => d.kind === kind) : [];
  const thing = TOOL[kind].thing, file = mine.find((d) => d.id === to);
  const line = (d: (typeof mine)[number]) => toolMissing(kind, d.tool) || (kind === 'talk' ? talkOf(d.tool).scenario : kind === 'write' ? writeOf(d.tool).prompt : sayIn(d.tool).text);
  const go = async () => {
    if (!user || busy) return;
    setBusy(true); setError('');
    if (!file) {
      const q = new URLSearchParams({ for: c.id, ...(topicId ? { topic: topicId } : {}), ...(due ? { due } : {}) });
      const made = await makeThing({ ...makingFile(kind), failed: () => setError(`We couldn’t make the ${thing}. ${FAILED}`) }, async () => `/doc/${await newSharedDoc({ uid: user.uid, name: user.displayName || 'Teacher' }, kind, '', '', { toOpen: true })}?${q}`, (at) => navigate(at, { state: { from: here } }));
      return made ? onClose() : setBusy(false);
    }
    try {
      const { itemId } = await addToLesson(file, kind, file.tool, { classId: c.id, className: c.name, item: null, alone: { topicId: topicId || null, due: due ? new Date(due).getTime() : null } }, 'look');
      onAdded(itemId, topicId || null, false);
    } catch (e) {
      console.error(e);
      setError(`We couldn’t add “${file.title}”. ${FAILED}`);
      setBusy(false);
    }
  };
  return (
    <Window size="md" steady kicker={`Add to ${c.name}`} title="AI Language Feedback" onClose={onClose} closeDisabled={busy} onSubmit={() => void go()} bodyClassName="xt-add"
      note={error ? <span className="error" role="alert">{error}</span> : undefined}
      actions={<>
        <button type="button" className="btn" disabled={busy} onClick={onClose}>Cancel</button>
        <button type="submit" className="btn primary" disabled={busy}>{busy ? 'One moment…' : file ? `Add ${thing}` : `Make a ${thing}`}</button>
      </>}>
      <div className="seg xt-where" role="radiogroup" aria-label="What learners do">
        {KINDS.map((k) => <button key={k} type="button" role="radio" aria-checked={kind === k} className={kind === k ? 'on' : ''} disabled={busy} onClick={() => { setKind(k); setTo('new'); }}>{FEEDBACK_WORD[k].split(' · ').at(-1)}</button>)}
      </div>
      <div className="xt-lessons" role="radiogroup" aria-label={`Which ${thing}`} tabIndex={-1}>
        <button type="button" role="radio" aria-checked={!file} disabled={busy} onClick={() => setTo('new')}><span><b>New {thing}</b><small>{`Make the ${thing}, then add it here`}</small></span><UiIcon name={file ? 'plus' : 'check'} size={18} /></button>
        {all === null ? <p className="xt-wait" role="status">One moment…</p> : all === 'error' ? <p className="xt-wait" role="alert">We couldn’t open your files. Check your connection and try again.</p>
          : mine.map((d) => <button key={d.id} type="button" role="radio" aria-checked={to === d.id} disabled={busy || !!toolMissing(kind, d.tool)} onClick={() => setTo(d.id)}><span><b>{d.title}</b><small>{line(d)}</small></span>{to === d.id && <UiIcon name="check" size={18} />}</button>)}
      </div>
      <div className="xt-two">
        <TopicChoice topics={topics} value={topicId} onChange={setTopicId} />
        <DateTimeField label="Due (optional)" time="23:59" value={due} onChange={setDue} next={next} />
      </div>
    </Window>
  );
}
