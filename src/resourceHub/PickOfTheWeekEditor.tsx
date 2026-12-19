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
      if (activityId) { await savePick(activityId, note, uid); setMessage('Saved. Teachers see it at the top of the Resource Hub now.'); }
      else { await clearPick(); setMessage('Removed. The Resource Hub has no Pick of the week now.'); }
    } catch { setError('We couldn’t save that just now. Check your connection and try again. Your note is still here.'); }
    finally { setBusy(false); }
  };
  return <section className="rhe-edit-card rhe-pick" aria-labelledby="rhe-pick-title">
    <span className="rh-kicker">ON THE HUB’S HOME</span>
    <h2 id="rhe-pick-title">Pick of the week</h2>
    <p className="rhe-card-intro">Choose one activity for the top of the Resource Hub, and say in a sentence or two why it works. With no pick, that part of the page doesn’t show.</p>
    <div className="rhe-pick-grid">
      <label>Activity<Select value={activityId} options={options} onChange={setActivityId} label="Pick of the week" disabled={busy || published === null} /></label>
      <label className="rhe-wide-field">Why it works<textarea value={note} rows={3} maxLength={600} disabled={busy || !activityId} onChange={event => setNote(event.target.value)} placeholder="For example: the questions are about the learners themselves, so the grammar becomes a choice, not a rule." /></label>
    </div>
    <div className="rhe-pick-actions">
      <button type="button" className="rh-primary" disabled={busy || !changed || (!!activityId && !note.trim())} onClick={() => void save()}>{busy ? 'Saving…' : activityId ? 'Save pick' : 'Remove pick'}</button>
      {activityId && !note.trim() && <span className="rhe-pick-hint">Add a short note on why it works.</span>}
      {message && <span className="rhe-note" role="status">{message}</span>}
      {error && <span className="rhe-error" role="alert">{error}</span>}
    </div>
  </section>;
}
