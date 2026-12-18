import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { onBackdrop } from '../lib/ask';
import { createLessonFromImport } from '../lib/transfer';
import { TaskRenderer } from '../components/TaskRenderer';
import { REUSE, reuseProblems, taskFrom, type Phrase, type ReuseKind } from './reuse';

// Phrases from a class's flashcards become a task for the next lesson. The teacher chooses the
// phrases and the kind of task, sees the task exactly as it will be saved, and saves it as a new
// lesson draft (hidden from learners until the teacher shows it). Only the phrases and their
// meanings go in: no learner's name, answers or scores. Cancel writes nothing.
export function ReuseDialog({ classId, itemId, setTitle, phrases, chosen, kind: kindIn, onClose }: { classId: string; itemId: string; setTitle: string; phrases: Phrase[]; chosen: string[]; kind: ReuseKind; onClose: () => void }) {
  const [kind, setKind] = useState<ReuseKind>(kindIn);
  const [ids, setIds] = useState<string[]>(chosen);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [made, setMade] = useState('');
  // The chosen phrases first, in the order of the set, then the others to add.
  const listed = useMemo(() => [...phrases.filter((p) => chosen.includes(p.id)), ...phrases.filter((p) => !chosen.includes(p.id))], [phrases, chosen]);
  const mine = useMemo(() => phrases.filter((p) => ids.includes(p.id)), [phrases, ids]);
  const problems = useMemo(() => reuseProblems(kind, mine), [kind, mine]);
  // The task as it will be saved: made once for each choice, so what is saved is what was shown.
  const draft = useMemo(() => (problems.length ? null : taskFrom(kind, mine, setTitle)), [kind, mine, setTitle, problems.length]);
  const toggle = (id: string) => setIds((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  async function save() {
    if (!draft || busy) return;
    setBusy(true);
    setError('');
    try {
      // Beside the cards it came from: the same topic, when there is one.
      const topicId = itemId ? ((await getDoc(doc(db, 'classes', classId, 'items', itemId))).data()?.topicId as string | null | undefined) ?? null : null;
      setMade(await createLessonFromImport(classId, topicId, draft.title, [{ title: draft.title, instructions: draft.instructions, content: draft.content, line: 0, kind: 'task' }]));
    } catch {
      setError('We couldn’t save the draft just now. Check your connection and try again. Nothing was changed.');
    } finally {
      setBusy(false);
    }
  }
  if (made) {
    return (
      <div className="scrim" {...onBackdrop(onClose)}>
        <div className="dialog deck-reuse" role="dialog" aria-modal="true" aria-labelledby="deck-reuse-h" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
          <h2 id="deck-reuse-h">Saved as a new lesson draft</h2>
          <p className="hint" role="status">“{draft?.title}” is in this class, hidden from learners. Open it to edit the task, then show the lesson when you’re ready.</p>
          <div className="dialog-actions">
            <button type="button" className="btn" onClick={onClose}>Close</button>
            <Link className="btn primary" to={`/class/${classId}/lesson/${made}`}>Open the draft</Link>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="scrim" {...onBackdrop(onClose)}>
      <div className="dialog deck-reuse" role="dialog" aria-modal="true" aria-labelledby="deck-reuse-h" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
        <h2 id="deck-reuse-h">Make a task from these phrases</h2>
        <p className="hint">The task is saved as a new lesson draft, hidden from learners. Only the phrases and their meanings go in: no learner’s name or results.</p>
        <span className="seg small-seg" role="radiogroup" aria-label="Kind of task">
          {REUSE.map((r) => <button key={r.k} type="button" role="radio" aria-checked={kind === r.k} className={kind === r.k ? 'on' : ''} onClick={() => setKind(r.k)}>{r.label}</button>)}
        </span>
        <p className="hint deck-reuse-about">{REUSE.find((r) => r.k === kind)?.about}</p>
        <div className="deck-reuse-cols">
          <fieldset className="deck-reuse-list">
            <legend>Phrases <span className="hint">{ids.length} of {phrases.length} chosen</span></legend>
            <ul>
              {listed.map((p) => (
                <li key={p.id}>
                  <label><input type="checkbox" checked={ids.includes(p.id)} onChange={() => toggle(p.id)} /><span><b>{p.front || 'A picture card'}</b>{p.back && <span className="hint">{p.back}</span>}</span></label>
                </li>
              ))}
            </ul>
          </fieldset>
          <section className="deck-reuse-preview" aria-label="Preview">
            <span className="st-k">Preview</span>
            {draft ? (
              <div className="deck-reuse-task" role="region" aria-label={`Preview of ${draft.title}`} tabIndex={0}>
                <h3>{draft.title}</h3>
                <p className="deck-reuse-instr">{draft.instructions}</p>
                <TaskRenderer content={draft.content} responses={{}} disabled />
              </div>
            ) : (
              <ul className="deck-reuse-problems" role="status">{problems.map((t) => <li key={t}>{t}</li>)}</ul>
            )}
          </section>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button type="button" className="btn primary" disabled={!draft || busy} onClick={() => void save()}>{busy ? 'Saving…' : 'Save as a new lesson draft'}</button>
        </div>
      </div>
    </div>
  );
}
