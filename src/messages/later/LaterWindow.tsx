import { useState } from 'react';
import type { JSONContent } from '@tiptap/react';
import { DateTimeField } from '../../components/DateTimeField';
import { Window } from '../../components/Window';
import { TaskEditor } from '../../editor/TaskEditor';
import { closeUnlessTyped } from '../../lib/ask';
import { isEmptyContent, plainOf } from '../../lib/chat';
import { serverNow } from '../../lib/serverTime';
import { onlyWords, ONLY_WORDS, type Later } from './later';
import { forField, quickTimes, whenLine, wrongTime } from './when';
import './later.css';

const EMPTY: JSONContent = { type: 'doc', content: [{ type: 'paragraph' }] };

/** When to send a message. What is in the writing box is shown; with nothing there, or to change one that waits, the
 *  words are written here. `onKeep` gives back why it couldn't be kept, or ''. */
export function LaterWindow({ words, was, people, space, onKeep, onClose }: { words: JSONContent | null; was?: Later; people: { id: string; name: string }[]; space: string; onKeep: (content: JSONContent, at: number) => Promise<string>; onClose: () => void }) {
  const [now] = useState(serverNow);
  const first = was?.content ?? words ?? EMPTY, here = !!was || !words;
  const [content, setContent] = useState(first);
  const [when, setWhen] = useState(was && was.at > now ? forField(was.at) : '');
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const at = when ? new Date(when).getTime() : 0, wrong = when ? wrongTime(at, now) : '';
  const keep = async (time: number) => {
    if (busy) return;
    const no = isEmptyContent(content) ? 'Write your message first.' : !onlyWords(content) ? ONLY_WORDS : wrongTime(time, serverNow());
    if (no) return setErr(no);
    setBusy(true);
    setErr(await onKeep(content, time));
    setBusy(false);
  };
  const close = () => void closeUnlessTyped(here && plainOf(content) !== plainOf(first), onClose);
  return (
    <Window size="sm" title={was ? 'Change the message' : 'Send later'} className="later-win" onClose={close}
      note={err || wrong ? <span className="error" role="alert">{err || wrong}</span> : undefined}
      actions={<>
        <button type="button" className="btn" onClick={close}>Cancel</button>
        <button type="button" className="btn primary" disabled={!at || !!wrong || busy} onClick={() => void keep(at)}>{busy ? 'Saving…' : was ? 'Save' : 'Send later'}</button>
      </>}>
      {here ? <div className="later-words is-box"><TaskEditor handles={false} compact content={first} onChange={(v) => (setContent(v), setErr(''))} label="Message" classmates={people} classId={space} placeholder="Write your message…" /></div>
        : <p className="later-words">{plainOf(content).trim()}</p>}
      <div className="later-times" role="group" aria-label="When to send it">
        {quickTimes(now).map((t) => <button key={t.label} type="button" className="btn" disabled={busy} onClick={() => void keep(t.at)}>{t.label}</button>)}
      </div>
      <DateTimeField label="Another time" value={when} time="08:00" onChange={(v) => (setWhen(v), setErr(''))} />
      <p className="hint">{at && !wrong ? `Your message goes ${whenLine(at, now)}. ` : ''}Only you can see the message until then.</p>
    </Window>
  );
}
