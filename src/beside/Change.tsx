import { useEffect, useState, type ReactNode } from 'react';
import { Window } from '../components/Window';
import { updateItem, type Item } from '../lib/classes';
import { useResponses } from '../lib/survey';
import { hostOf, youtubeId } from '../editor/linkUrl';
import { askLacks, cleanAsk } from './ask';
import { linkUrl } from './link';
import { AskFields, LinkFields, linkLacks } from './ToClass';

// “Change the link…” and “Change the question…”, from the ••• of the row: the same fields as when it was added.
function Changing({ title, lack, save, onClose, children }: { title: string; lack: string; save: () => Promise<unknown>; onClose: () => void; children: ReactNode }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  useEffect(() => { if (!lack) setError(''); }, [lack]);
  const go = async () => {
    if (busy) return;
    if (lack) return setError(lack);
    setBusy(true);
    await save().then(onClose, () => { setError('We couldn’t save that just now. Check your connection and try again. What you typed is still here.'); setBusy(false); });
  };
  return <Window size="md" title={title} onClose={onClose} closeDisabled={busy} onSubmit={() => void go()} bodyClassName="xt-add" note={error ? <span className="error" role="alert">{error}</span> : undefined}
    actions={<><button type="button" className="btn" disabled={busy} onClick={onClose}>Cancel</button><button type="submit" className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button></>}>{children}</Window>;
}
export function ChangeLink({ classId, item, onClose }: { classId: string; item: Item; onClose: () => void }) {
  const [v, set] = useState({ url: item.link?.url ?? '', title: item.title, about: item.link?.about ?? '' }), url = linkUrl(v.url);
  // A video plays from a task of its own, so another one is a link of its own.
  const lack = linkLacks(v) || (youtubeId(url) ? 'This is a YouTube video. Add it as a new web link, and it plays in the class.' : '');
  return <Changing title="Change the link" lack={lack} onClose={onClose} save={() => updateItem(classId, item.id, { title: v.title.trim() || hostOf(url), link: { url, about: v.about.trim() } })}><LinkFields v={v} set={set} /></Changing>;
}
export function ChangeAsk({ classId, item, onClose }: { classId: string; item: Item; onClose: () => void }) {
  const [a, set] = useState(item.ask!), answered = useResponses(classId, item.ask!.id).length > 0;
  return <Changing title="Change the question" lack={askLacks(a)} onClose={onClose} save={async () => {
    const ask = cleanAsk({ ...a, closed: !!item.ask!.closed });
    await updateItem(classId, item.id, { title: ask.q, ask });
    // Learners who have answered see the numbers, or stop seeing them, at once.
    if (ask.show !== item.ask!.show) await (await import('./askResults')).showResults(classId, ask);
  }}><AskFields a={a} set={set} fixed={answered} /></Changing>;
}
