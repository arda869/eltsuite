import './comments.css';
import { useState } from 'react';
import { PersonFace } from '../components/avatars';
import { UiIcon } from '../components/UiIcon';
import { when } from '../collab/Comments';
import { Swap, Write } from './Talk';
import { fileTalk, type FileTalk } from './fileNotes';
import { keepUnsent, unsentIn, type Note, type Place } from './model';

// The comments of a place as a list, in a pane: an overview. Pressing one goes to its words and opens the conversation
// there; a comment whose words aren't on the screen opens beside its row.

export function CommentList({ notes, open, onOpen, onHover, placeKey, empty, accept, typing = {}, now }: {
  notes: Note[]; open: string | null; onOpen: (id: string | null) => void; onHover?: (id: string | null) => void; placeKey: string; empty: string; accept?: (id: string, yes: boolean) => void; typing?: Place['typing']; /** The one the video is at. */ now?: (id: string) => boolean;
}) {
  const [showDone, setShowDone] = useState(false), live = notes.filter((n) => !n.done), done = notes.filter((n) => n.done);
  const row = (n: Note) => {
    const [head, ...rest] = n.said, last = rest[rest.length - 1], busy = typing[n.id]?.[0];
    return (
      <li key={n.id} className={'cx-row' + (open === n.id ? ' on' : '') + (n.done ? ' done' : '') + (now?.(n.id) ? ' now' : '')} data-comment-row={n.id} style={{ ['--cn' as string]: n.colour }} onMouseEnter={() => onHover?.(n.id)} onMouseLeave={() => onHover?.(null)}>
        <button type="button" className="cx-row-go" aria-haspopup="dialog" aria-expanded={open === n.id} onClick={() => onOpen(open === n.id ? null : n.id)}>
          <PersonFace id={head.from ? undefined : head.id} name={head.name} size={28} />
          <span className="cx-row-b">
            <span className="cx-by"><b>{head.name}</b>{head.at > 0 && <time>{when(head.at)}</time>}</span>
            {n.quote && !n.change && <span className="cx-quote">{n.quote}</span>}
            {n.change ? <Swap change={{ out: n.change.out.slice(0, 120), put: n.change.put.slice(0, 120) }} /> : <span className="cx-said">{head.text}</span>}
            {n.where && <span className="cx-where">{n.where}</span>}
            {busy ? <span className="cx-typing"><i /><i /><i /> {busy.name.split(' ')[0]} is writing</span>
              : unsentIn({ key: placeKey }, n.id) ? <span className="cx-more">Your reply isn’t sent yet</span>
              : last && <span className="cx-more"><span className="cx-stack">{[...new Map(rest.map((s) => [s.id, s])).values()].slice(-3).map((s) => <PersonFace key={s.id} id={s.id} name={s.name} size={20} />)}</span>{rest.length === 1 ? '1 reply' : `${rest.length} replies`} · {when(last.at)}</span>}
          </span>
        </button>
        {n.change && accept && <span className="cx-yesno"><button type="button" className="cx-btn" onClick={() => accept(n.id, false)}>Reject</button><button type="button" className="cx-btn main" onClick={() => accept(n.id, true)}>Accept</button></span>}
      </li>
    );
  };
  return (
    <div className="cx-list">
      {live.length > 0 ? <ul>{live.map(row)}</ul> : <p className="cx-none">{empty}</p>}
      {done.length > 0 && <button type="button" className="cx-doner" aria-expanded={showDone} onClick={() => setShowDone((v) => !v)}><UiIcon name="check" size={16} /> {showDone ? 'Hide' : 'Show'} resolved ({done.length})</button>}
      {showDone && done.length > 0 && <ul>{done.map(row)}</ul>}
    </div>
  );
}

/** Under the list: a comment about the whole file, not about any words in it. */
export function WholeComment({ talk, onSend, label }: { talk: FileTalk; onSend: (t: string) => Promise<boolean>; label: string }) {
  const key = 'file:' + talk.d.id, [text, setNow] = useState(() => unsentIn({ key }, 'whole')), setText = (t: string) => { keepUnsent({ key }, 'whole', t); setNow(t); };
  const me = { id: talk.me.uid, name: talk.me.name }, people = fileTalk(talk, () => undefined).people;
  return <div className="cx-list cx-whole"><Write place={{ me, people, setTyping: () => {} }} note="whole" value={text} onChange={setText} label={label} sendLabel="Send" onLeave={() => (document.activeElement as HTMLElement | null)?.blur()} onSend={(t) => { setText(''); void onSend(t).then((ok) => { if (!ok) setText(t); }); }} /></div>;
}
