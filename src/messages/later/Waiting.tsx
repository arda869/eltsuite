import { useEffect, useState } from 'react';
import { ask, tell } from '../../lib/ask';
import { plainOf } from '../../lib/chat';
import { serverNow } from '../../lib/serverTime';
import { UiIcon } from '../../components/UiIcon';
import { dropLater, useLater, type Later } from './later';
import { whenLine } from './when';
import './later.css';

const wordsOf = (l: Later) => l.text || plainOf(l.content).trim();
const capital = (s: string) => s[0].toUpperCase() + s.slice(1);
const drop = async (l: Later) => {
  if (!(await ask('Delete this message? It won’t be sent. You can’t undo this.', { ok: 'Delete the message', danger: true }))) return;
  dropLater(l.id).catch(() => void tell('We couldn’t delete the message. Check your connection and try again.'));
};

/** At the foot of a chat: what this person wrote to go later. Nobody else in the chat sees it. */
export function Waiting({ list, may, onChange, onNow }: { list: Later[]; /** They can write here now. */ may: boolean; onChange: (l: Later) => void; onNow: (l: Later) => void }) {
  const [all, setAll] = useState(false), [now, setNow] = useState(serverNow);
  useEffect(() => { if (!list.length) return; const t = window.setInterval(() => setNow(serverNow()), 30_000); return () => window.clearInterval(t); }, [list.length]);
  if (!list.length) return null;
  const shown = all ? list : list.slice(0, 1);
  return (
    <section className="chat-later" aria-label="Messages to send later">
      {shown.map((l) => (
        <div key={l.id} className={'later-one' + (l.why ? ' is-not' : '')}>
          <p className="later-when" role="status"><UiIcon name={l.why ? 'info' : 'timer'} size={14} /> {l.why ?? (l.at <= now ? 'Sending in a moment…' : `Goes ${whenLine(l.at, now)}`)}</p>
          <p className="later-text">{wordsOf(l)}</p>
          <span className="later-acts">
            {may && <button type="button" className="btn link small" onClick={() => onChange(l)}>Change</button>}
            {may && <button type="button" className="btn link small" onClick={() => onNow(l)}>Send now</button>}
            <button type="button" className="btn link small" onClick={() => void drop(l)}>Delete</button>
          </span>
        </div>
      ))}
      {list.length > 1 && <button type="button" className="btn link small later-more" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `${capital(String(list.length - 1))} more ${list.length === 2 ? 'message waits' : 'messages wait'}`}</button>}
    </section>
  );
}

/** Above the list of chats: words that couldn't be sent to a chat this person isn't in any more. */
export function LaterLeft({ me, chats }: { me: string; chats: { id: string }[] | null }) {
  const list = useLater(me).filter((l) => l.why && chats && !chats.some((c) => c.id === l.chat));
  if (!list.length) return null;
  return (
    <div className="rn">
      {list.slice(0, 3).map((l) => (
        <div key={l.id} className="rn-one later-left" role="status">
          <p><b>To {l.title}.</b> {l.why} “{wordsOf(l).slice(0, 160)}”</p>
          <button type="button" className="btn small-btn" onClick={() => void navigator.clipboard.writeText(wordsOf(l)).catch(() => {})}>Copy the words</button>
          <button type="button" className="icon-btn" aria-label="Delete the message" data-tip="Delete" onClick={() => void drop(l)}><UiIcon name="trash" size={16} /></button>
        </div>
      ))}
    </div>
  );
}
