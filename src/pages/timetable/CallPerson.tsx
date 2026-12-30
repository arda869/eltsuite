import { usePhone } from '../../lib/useMedia';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { chatTitle, isSelf, type Chat, type Person } from '../../lib/chat';
import { callOn } from '../../lib/calls';
import { whoLine } from '../../lib/directory';
import { UiIcon } from '../../components/UiIcon';
import { PersonFace } from '../../components/avatars';
import { CallPair, otherIn } from './CallParts';
import type { Calls } from './useCalls';
import './calls.css';

type Entry = { key: string; name: string; sub: string; faceId?: string; group?: boolean; teacher?: boolean; chat?: Chat; person?: Person };

// Call a person: recent chats first; search finds colleagues, learners and groups.
// Under them, a call anyone can join with its link, and the calls you’ve had.
export function CallPerson({ calls, onClose }: { calls: Calls; onClose: () => void }) {
  const { me, dir, chats, calling } = calls;
  const [q, setQ] = useState('');
  const term = q.trim().toLowerCase();
  const fromChat = (c: Chat): Entry => {
    const o = otherIn(c, me.key);
    const group = c.kind === 'group';
    return { key: c.id, name: chatTitle(c, me.key), sub: group ? `Group · ${c.members.length} people` : whoLine(dir, o, c.roles?.[o]), faceId: group ? undefined : o, group, teacher: !group && c.roles?.[o] === 'teacher', chat: c };
  };
  const dmOf = (p: Person) => (chats ?? []).find((c) => c.id === 'dm_' + [me.key, p.key].sort().join('_'));
  const people = useMemo(() => {
    const seen = new Set<string>([me.key]);
    const out: Person[] = [];
    for (const g of dir?.groups ?? []) for (const p of g.people) if (!seen.has(p.key)) (seen.add(p.key), out.push(p));
    return out;
  }, [dir, me.key]);
  const fromPerson = (p: Person): Entry => ({ key: p.key, name: p.name, sub: whoLine(dir, p.key, p.role), faceId: p.key, teacher: p.role === 'teacher', chat: dmOf(p), person: p });

  let label = 'Recent chats';
  let list: Entry[];
  if (term) {
    const hit = (s: string) => s.toLowerCase().split(/\s+/).some((w) => w.startsWith(term)) || s.toLowerCase().includes(term);
    const first = (s: string) => (s.toLowerCase().startsWith(term) ? 0 : 1);
    const ps = people.filter((p) => hit(p.name)).sort((a, b) => first(a.name) - first(b.name) || a.name.localeCompare(b.name));
    const gs = (chats ?? []).filter((c) => c.kind === 'group' && hit(chatTitle(c, me.key)));
    list = [...ps.map(fromPerson), ...gs.map(fromChat)].slice(0, 8);
    label = list.length ? 'Results' : '';
  } else {
    const rec = (chats ?? []).filter((c) => !isSelf(c)).slice(0, 5);
    list = rec.map(fromChat);
    if (!list.length) {
      list = people.slice(0, 6).map(fromPerson);
      label = 'People you can call';
    }
  }

  return (
    <div className="ttc-callcard">
      {!usePhone() && <h2>Call a person</h2>}
      <label className="ttc-search">
        <UiIcon name="search" size={16} />
        <input type="search" data-autofocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Colleague or learner" aria-label="Find a colleague or learner to call" />
      </label>
      {label && <span className="ttc-label">{label}</span>}
      {list.length > 0 ? (
        <ul className="ttc-list">
          {list.map((e) => {
            const on = e.chat ? callOn(e.chat) : null;
            return (
              <li key={e.key} className={'ttc-row' + (calling === e.key ? ' busy' : '')}>
                {e.group ? (
                  <span className="ttc-face ttc-group" aria-hidden="true">
                    <UiIcon name="groups" size={18} />
                  </span>
                ) : (
                  <PersonFace id={e.faceId} name={e.name} size={38} status={e.teacher} className="ttc-face" />
                )}
                <span className="ttc-row-t">
                  <b>{e.name}</b>
                  <span className="hint">{calling === e.key ? 'Calling…' : e.sub}</span>
                </span>
                {on ? (
                  <button type="button" className="btn small-btn primary" onClick={() => (calls.join(e.chat!), onClose())} aria-label={`Join the call with ${e.name}`}>
                    <span className="vc-live" aria-hidden="true" /> Join
                  </button>
                ) : (
                  <CallPair name={e.name} busy={!!calling} onCall={(kind) => void calls.call(e.key, kind, e.chat, e.person).then((ok) => ok && onClose())} />
                )}
              </li>
            );
          })}
        </ul>
      ) : term ? (
        <p className="ttc-none">We couldn’t find “{q.trim()}” in your classes or colleagues.</p>
      ) : !dir ? (
        <p className="ttc-none">Finding the people you work with…</p>
      ) : (
        <p className="ttc-none">
          Nobody to call yet. Add learners to a class, or <Link to="/people?show=colleagues">invite a colleague</Link>.
        </p>
      )}
      <div className="ttc-callfoot">
        <button type="button" className="btn small-btn" disabled={calls.making} onClick={() => void calls.makeLink().then((ok) => ok && onClose())} data-tip="Start a video call now. Anyone with the link can join.">
          <UiIcon name="link" size={14} /> {calls.making ? 'Starting…' : 'Start a call with a link'}
        </button>
        <Link className="btn small-btn" to="/timetable?history" onClick={onClose}>
          <UiIcon name="history" size={14} /> Call history
        </Link>
      </div>
    </div>
  );
}
