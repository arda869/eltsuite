import { useEffect, useState } from 'react';
import { Select } from '../components/Select';
import { collectionFor, isHubCollection } from './catalog';
import { clearPick, savePick, useHubPick } from './hubHighlights';
import type { HubResourceEdition } from './hubEditorData';

const activityIdOf = (edition: HubResourceEdition) => edition.resourceType === 'lesson' ? `lesson-${edition.id}` : `${edition.collectionId}-${edition.number.padStart(3, '0')}`;

/** Publishing: the one activity at the top of the Hub's home, and a short note on why it works. */
export function PickOfTheWeekEditor({ uid, published }: { uid: string; published: HubResourceEdition[] | null }) {
  const pick = useHubPick();
  const [activityId, setActivityId] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  useEffect(() => { setActivityId(pick?.activityId ?? ''); setNote(pick?.note ?? ''); }, [pick?.activityId, pick?.note]);
  const choices = (published ?? []).filter(edition => isHubCollection(edition.collectionId)).sort((a, b) => a.title.localeCompare(b.title));
  const options = [{ v: '', label: 'No pick this week' }, ...choices.map(edition => ({ v: activityIdOf(edition), label: edition.title, hint: `${collectionFor(edition.collectionId)?.title ?? ''} · ${edition.level}` }))];
  const changed = activityId !== (pick?.activityId ?? '') || note.trim() !== (pick?.note ?? '');
  const save = async () => {
    if (busy) return;
    setBusy(true); setError(''); setMessage('');
    try {
      if (activityId) { await savePick(activityId, note, uid); setMessage('Teachers now see your pick at the top of the Resource Hub.'); }
      else { await clearPick(); setMessage('The Resource Hub no longer has a Pick of the week.'); }
    } catch { setError('We couldn’t change the pick. Check your connection and try again. Your note is still here.'); }
    finally { setBusy(false); }
  };
  return <section className="rhe-edit-card rhe-pick" aria-labelledby="rhe-pick-title">
    <h2 id="rhe-pick-title">Pick of the week</h2>
    <p className="rhe-card-intro">Choose one activity for the top of the Resource Hub and say why it works, in a sentence or two. If you don’t choose one, teachers won’t see this section.</p>
    {published !== null && !choices.length && !pick ? <p className="rhe-pick-hint">Publish an activity first, then choose it here.</p> : <><div className="rhe-pick-grid">
      <label>Activity<Select value={activityId} options={options} onChange={setActivityId} label="Pick of the week" disabled={busy || published === null} /></label>
      <label className="rhe-wide-field">Why it works<textarea value={note} rows={3} maxLength={600} disabled={busy || !activityId} onChange={event => setNote(event.target.value)} placeholder="For example: the questions are about the learners themselves, so the grammar becomes a choice, not a rule." /></label>
    </div>
    <div className="rhe-pick-actions">
      {changed && <button type="button" className="rh-primary" disabled={busy || (!!activityId && !note.trim())} onClick={() => void save()}>{busy ? 'One moment…' : activityId ? 'Show this pick' : 'Remove the pick'}</button>}
      {activityId && !note.trim() && <span className="rhe-pick-hint">Add a short note on why it works.</span>}
      {message && <span className="rhe-note" role="status">{message}</span>}
      {error && <span className="rhe-error" role="alert">{error}</span>}
    </div></>}
  </section>;
}
