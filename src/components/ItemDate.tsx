import { useState } from 'react';
import { updateItem, type ClassDoc, type Item } from '../lib/classes';
import { hasVideoRoom, modeOfItem } from '../lib/lessonMode';
import { DateTimeField } from './DateTimeField';
import { Window } from './Window';

export const toLocal = (ms: number) => new Date(ms - new Date(ms).getTimezoneOffset() * 60000).toISOString().slice(0, 16);

// When a lesson happens, with its own video link, or when self-practice is due.
export function ItemDateWindow({ c, item, onClose }: { c: ClassDoc; item: Item; onClose: () => void }) {
  const lesson = item.type === 'lesson';
  const [at, setAt] = useState(lesson ? (item.schedule?.at ? toLocal(item.schedule.at) : '') : item.due ? toLocal(item.due) : '');
  const [url, setUrl] = useState(item.schedule?.url ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // A link kept from before still shows, so nothing is lost when the lesson's type changes.
  const withLink = lesson && (hasVideoRoom(modeOfItem(item)) || !!item.schedule?.url);
  async function save(clear = false) {
    if (busy) return;
    const link = url.trim();
    // Unchanged, the moment is kept: in the hour that comes twice, the words alone would give the first of the two.
    const was = lesson ? item.schedule?.at : item.due;
    const ms = clear || !at ? null : was && at === toLocal(was) ? was : new Date(at).getTime();
    if (ms && withLink && link && !/^https:\/\//i.test(link)) return setError('The video link should start with https://');
    setBusy(true);
    setError('');
    try {
      await updateItem(c.id, item.id, lesson ? { schedule: ms ? { at: ms, ...(link ? { url: link } : {}) } : null } : { due: ms });
      onClose();
    } catch {
      setError('We couldn’t save the date just now. Check your connection and try again.');
      setBusy(false);
    }
  }
  const had = lesson ? !!item.schedule?.at : !!item.due;
  return (
    <Window
      size="sm"
      kicker={item.title}
      title={lesson ? 'When it happens' : 'When it’s due'}
      onClose={onClose}
      onSubmit={() => void save()}
      note={error ? <span className="error" role="alert">{error}</span> : undefined}
      actions={<>
        <button type="button" className="btn" disabled={busy} onClick={onClose}>Cancel</button>
        {had && <button type="button" className="btn" disabled={busy} onClick={() => void save(true)}>Take the date off</button>}
        <button type="submit" className="btn primary" disabled={busy || (!at && !had)}>{busy ? 'Saving…' : 'Save'}</button>
      </>}
    >
      <DateTimeField label="Date and time" time={lesson ? undefined : '23:59'} value={at} onChange={setAt} focus />
      {withLink && (
        <label className="field"><span>Video link (if you want one)</span>
          <input type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder={c.meeting?.url ? 'The class link, if you leave this empty' : 'For example, a Zoom or Meet link'} />
        </label>
      )}
    </Window>
  );
}
