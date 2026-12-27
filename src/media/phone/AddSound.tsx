import { useState } from 'react';
import { mediaIn, type ArchiveItem } from '../../lib/archive';
import { addTask } from '../../lib/tasks';
import { showToast } from '../../components/Window';
import { PhoneSheet } from '../../components/phone';
import { newMedia } from '../../editor/MediaNode';
import { LessonChoice, nextOrder, useLessonChoice } from '../../pdf/screen/AddToLesson';

// A recording goes into a lesson as a task of its own, at the end.
export default function AddSound({ uid, item, onClose }: { uid: string; item: ArchiveItem; onClose: () => void }) {
  const c = useLessonChoice(uid), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const add = async () => {
    setBusy(true); setError('');
    try {
      const media = await mediaIn(uid, item, c.classId), node = newMedia();
      await addTask(c.classId, c.itemId, await nextOrder(c.classId, c.itemId), 'task', { title: item.name, instructions: '', content: { type: 'doc', content: [{ ...node, attrs: { ...node.attrs, media, archiveId: item.id, title: item.name } }, { type: 'paragraph' }] } });
      const name = c.lessons.find((l) => l.id === c.itemId)?.title;
      onClose();
      showToast(`Added to “${name}”, at the end.`);
    } catch (e) { console.error(e); setError('We couldn’t add the recording to the lesson just now. Check your connection and try again. Your recording is safe.'); setBusy(false); }
  };
  return (
    <PhoneSheet title="Add to a lesson" onClose={onClose} className="pm-add">
      <LessonChoice c={c} />
      {(error || c.error) && <p className="error" role="alert">{error || c.error}</p>}
      <button type="button" className="btn primary" disabled={!c.itemId || busy} onClick={() => void add()}>{busy ? 'Adding…' : 'Add to the lesson'}</button>
    </PhoneSheet>
  );
}
