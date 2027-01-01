import { useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { useAuth } from '../lib/auth';
import { postAnnouncement, useAnnouncements } from '../lib/announce';
import { messageRules, opensAt, type Shown } from '../lib/classRules';
import type { ClassDoc } from '../lib/classes';
import { db } from '../lib/firebase';
import { lastSays, remindedOf, remindSays, whenReaches } from '../lib/reminders';
import { serverNow } from '../lib/serverTime';
import { Avatar } from './avatars';
import { UiIcon } from './UiIcon';
import { showToast, Window } from './Window';
import './announce-window.css';
import './remind-learners.css';

type Person = { id: string; name: string };
type Props = { classId: string; /** What it is about: `aboutItem`, or a flashcard set's own key. */ about: string; /** Those who haven't started. */ people: Person[]; text: string; link?: string; /** Why learners can't open it now. */ closed?: string };

/** Reminds the learners who haven't started, and says when they were last reminded. Used for set work (Reports) and for
 *  flashcards. It shows the names first; only they get the message, and it names nobody. */
export function RemindLearners({ classId, about, people, text, link, closed }: Props) {
  const announcements = useAnnouncements(classId), [open, setOpen] = useState(false), now = serverNow();
  if (!people.length) return null;
  const { last, today, ready } = remindedOf(announcements, about, people, now);
  return (
    <span className="remind">
      {last > 0 && <span className="hint">{lastSays(last, now)}</span>}
      <button type="button" className={ready.length ? 'btn remind-b' : 'btn link small remind-b'} disabled={!!closed} data-tip={closed || undefined} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        {ready.length ? <><UiIcon name="bell" size={16} /> {remindSays(ready.length)}</> : 'Remind them again…'}
      </button>
      {open && <RemindWindow {...{ classId, about, people, text, link, today }} onClose={() => setOpen(false)} />}
    </span>
  );
}

function RemindWindow({ classId, about, people, text, link, today, onClose }: Props & { today: Set<string>; onClose: () => void }) {
  const { user } = useAuth();
  // Anyone reminded today is left out until the teacher puts them back.
  const [to, setTo] = useState(() => people.filter((p) => !today.has(p.id)).map((p) => p.id));
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  // The class's times for messages, and its organisation's: a reminder waits for them too.
  const [cls, setCls] = useState<{ c: ClassDoc; org: Shown | null } | null>(null);
  useEffect(() => {
    void getDoc(doc(db, 'classes', classId)).then(async (s) => {
      const c = { ...s.data(), id: classId } as ClassDoc;
      setCls({ c, org: c.org ? ((await getDoc(doc(db, 'orgs', c.org, 'shown', 'messages')).catch(() => null))?.data() as Shown | undefined) ?? null : null });
    }).catch(() => setError('We couldn’t open the class. Check your connection and try again.'));
  }, [classId]);
  const now = serverNow(), waits = cls ? opensAt(messageRules(cls.c, cls.org).hours, now) : null, over = !!cls && cls.c.status !== 'active';
  const send = async () => {
    if (busy || !cls || over || !to.length) return;
    setBusy(true); setError('');
    try {
      await postAnnouncement(classId, { text, ...(link ? { link } : {}), to, chime: true, byName: (user?.displayName || 'Teacher').split(' ')[0], deck: about, ...(waits ? { sendAt: waits } : {}) });
      showToast(waits ? `They’ll get the reminder ${whenReaches(waits, now)}.` : `Reminder sent to ${to.length === 1 ? '1 learner' : `${to.length} learners`}.`);
      onClose();
    } catch {
      setError('We couldn’t send the reminder. Check your connection and try again.'); setBusy(false);
    }
  };
  const again = people.filter((p) => today.has(p.id)).length;
  return (
    <Window title="Remind learners" label="Remind learners" size="md" className="remind-win" onClose={onClose}
      note={error ? <span className="error" role="alert">{error}</span> : undefined}
      actions={<>
        <button type="button" className="btn" onClick={onClose}>Cancel</button>
        <button type="button" className="btn primary" disabled={busy || !cls || over || !to.length} onClick={() => void send()}>{busy ? 'Sending…' : to.length === 1 ? 'Send to 1 learner' : `Send to ${to.length || 'nobody'}${to.length ? ' learners' : ''}`}</button>
      </>}>
      <div className="an-people" role="group" aria-label="Who gets it">
        {people.map((p) => <button type="button" key={p.id} aria-pressed={to.includes(p.id)} onClick={() => setTo((w) => (w.includes(p.id) ? w.filter((x) => x !== p.id) : [...w, p.id]))}><Avatar k={p.id} name={p.name} size={24} />{p.name}{today.has(p.id) && <small>reminded today</small>}</button>)}
      </div>
      {again > 0 && <p className="hint">{again === 1 ? 'One of them was' : `${again} of them were`} reminded today, so we left {again === 1 ? 'that learner' : 'them'} out. Choose a name to remind them again.</p>}
      <div className="remind-says"><span className="wn-field-label">What they’ll read</span><p>{text}</p></div>
      <p className="hint" role="status">{over ? 'This class is archived, so its learners can’t answer any more.' : waits ? `Your class’s messages are closed now. The reminder goes ${whenReaches(waits, now)}.` : 'Each learner sees only their own reminder. It doesn’t say who else got one.'}</p>
    </Window>
  );
}
