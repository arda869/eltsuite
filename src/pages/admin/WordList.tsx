import { useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { app, db } from '../../lib/firebase';
import { ago, Panel, plural } from './ui';
import './reports.css';

// The words we don't allow in chats with learners. Words go in here and never come back out: the page only learns how
// many there are. A changed list is tried by the rules first (filterTry in firestore.rules), then used.
type Now = { n: number; at: number | null; next?: number; added?: number; taken?: number };
const change = (d: { add?: string; take?: string; use?: true }) => httpsCallable<typeof d, Now>(getFunctions(app, 'us-central1'), 'wordsNotAllowed')(d).then((r) => r.data);

export function WordList({ count }: { count: (n: number) => void }) {
  const [now, setNow] = useState<Now | null>(null), [text, setText] = useState(''), [busy, setBusy] = useState(false), [said, setSaid] = useState(''), [error, setError] = useState('');
  useEffect(() => { void change({}).then(setNow, () => setError('We couldn’t open the list. Check your connection and try again.')); }, []);
  useEffect(() => { if (now) count(now.n); }, [now, count]);
  const save = async (what: 'add' | 'take') => {
    setBusy(true); setSaid(''); setError('');
    try {
      const r = await change({ [what]: text });
      if (r.next === undefined || !(r.added || r.taken)) setSaid(what === 'add' ? 'Those words are on the list already.' : 'Those words aren’t on the list.');
      else {
        await getDoc(doc(db, 'filterTry', String(Date.now())));
        setNow(await change({ use: true }));
        setSaid(what === 'add' ? `${plural(r.added ?? 0, 'word')} added.` : `${plural(r.taken ?? 0, 'word')} taken off.`);
        setText('');
      }
    } catch (e) {
      console.error(e);
      const m = e as { code?: string; message?: string };
      setError(/failed-precondition/.test(m.code ?? '') && m.message ? m.message : 'We couldn’t save the list. The list in use hasn’t changed. Try again.');
    } finally { setBusy(false); }
  };
  return (
    <Panel title="Words we don’t allow">
      <div className="wl">
        <p className="hint">A message with one of these words isn’t sent when a learner is in the chat. Learners’ posts in class discussions and on boards are checked too. Teachers writing only to teachers are never checked. The words aren’t shown here again.</p>
        <p role="status">{now ? (now.n ? `${plural(now.n, 'word')} on the list${now.at ? `, last changed ${ago(now.at)}` : ''}.` : 'The list is empty, so nothing is checked yet.') : error ? '' : 'One moment…'} {said}</p>
        <label className="field"><span>One word or phrase on each line</span><textarea rows={4} value={text} spellCheck={false} autoComplete="off" onChange={(e) => setText(e.target.value)} /></label>
        <div className="wl-acts">
          <button type="button" className="btn" disabled={busy || !text.trim()} onClick={() => void save('add')}>{busy ? 'Saving…' : 'Add to the list'}</button>
          <button type="button" className="btn" disabled={busy || !text.trim() || !now?.n} onClick={() => void save('take')}>Take off the list</button>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
      </div>
    </Panel>
  );
}
