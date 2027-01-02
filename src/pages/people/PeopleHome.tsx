import { Link } from 'react-router-dom';
import { UiIcon } from '../../components/UiIcon';
import type { Org } from '../../lib/admin';
import { chatTitle, type Chat, type Person } from '../../lib/chat';
import type { ClassDoc } from '../../lib/classes';
import { statusOf, type Status } from '../../lib/status';
import { AROUND_ORDER, isOnline, when, type Mate, type Thing } from './book';
import { inWords } from './lists';
import { Face, GroupFace, Reach, ThingIcon } from './parts';

// Who a group is: “12 learners and you”, “7 colleagues and you”.
export function groupLine(c: Chat, me: string) {
  const others = c.members.filter((k) => k !== me);
  const learners = others.filter((k) => c.roles[k] === 'learner').length;
  const teachers = others.length - learners;
  const part = [learners ? `${learners} ${learners === 1 ? 'learner' : 'learners'}` : '', teachers ? `${teachers} ${teachers === 1 ? 'teacher' : 'teachers'}` : ''].filter(Boolean);
  return part.length ? part.join(', ') + ' and you' : 'Only you';
}

// People with nobody chosen: who is waiting, who is around, what colleagues shared lately and your groups.
export function PeopleHome({ reports, first, waiting, mates, st, me, chatOf, lately, groups, classOf, org, nudge, canInvite, onOpen, onWrite, onChat, onInvite, onBack }: {
  /** Reports about their learners that nobody has answered. */ reports: number; first: string; waiting: number; mates: Mate[] | null; st: Record<string, Status>; me: Person; chatOf: (id: string) => Chat | undefined;
  lately: Thing[]; groups: Chat[]; classOf: (id?: string | null) => ClassDoc | undefined; org: Org | null; nudge: boolean; canInvite: boolean;
  onOpen: (id: string) => void; onWrite?: (p: Person) => void; // no onWrite: Messages is off, so nobody is written to or called here
  onChat: (id: string) => void; onInvite: () => void; onBack: () => void;
}) {
  const around = (mates ?? []).filter((m) => isOnline(st[m.id])).sort((a, b) => AROUND_ORDER.indexOf(statusOf(st[a.id]).dot) - AROUND_ORDER.indexOf(statusOf(st[b.id]).dot) || a.name.localeCompare(b.name));
  const names = new Map((mates ?? []).map((m) => [m.id, m.name]));
  const h = new Date().getHours();
  const n = around.length;
  const wait = waiting === 1 ? 'One person is waiting to hear from you' : waiting ? `${inWords(waiting)} people are waiting to hear from you` : '';
  const here = n ? `${inWords(n)} ${n === 1 ? 'colleague is' : 'colleagues are'} online` : '';
  const toRead = reports ? `There ${reports === 1 ? 'is a report' : `are ${reports} reports`} for you to read` : '';
  const line = toRead ? `${toRead}${wait ? `, and ${wait[0].toLowerCase()}${wait.slice(1)}` : ''}.` : wait && here ? `${wait}, and ${here[0].toLowerCase()}${here.slice(1)}.` : wait ? `${wait}.` : here ? `You’re up to date, and ${here[0].toLowerCase()}${here.slice(1)}.` : 'Your colleagues, your learners and your chats are here.';
  return (
    <article className="pp-home" aria-labelledby="pp-hello">
      <button type="button" className="pp-back" onClick={onBack}><UiIcon name="prev" size={18} /> People</button>
      <header>
        <h2 id="pp-hello">{h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'}, {first}</h2>
        <p>{line}</p>
      </header>

      {nudge && org && (
        <Link to="/settings" className="pp-box pp-nudge">
          <span className="pp-nudge-ic" aria-hidden="true"><UiIcon name="person" size={18} /></span>
          <span className="pp-box-t"><b>Write your profile for {org.name}</b><span>Tell your colleagues a little about yourself: the languages you speak and what you love teaching.</span></span>
        </Link>
      )}

      {mates && (!!mates.length || canInvite) && (
        <section aria-labelledby="pp-h-around">
          <h3 className="pp-k" id="pp-h-around">Online now</h3>
          {!n && <p className="pp-none">{mates.length ? 'No other colleagues are online. You can still send them a message.' : 'No colleagues yet. Send a teacher your link to add one.'}</p>}
          <ul className="pp-cards">
            {around.map((m) => (
              <li key={m.id} className="pp-card">
                <button type="button" className="pp-card-main" onClick={() => onOpen(m.id)}>
                  <Face m={m} size={48} st={st[m.id]} />
                  <b>{m.name}</b>
                  <span>{statusOf(st[m.id]).label}</span>
                </button>
                {onWrite && <Reach them={{ key: m.id, name: m.name, role: 'teacher' }} me={me} chat={chatOf(m.id)} onMessage={() => onWrite({ key: m.id, name: m.name, role: 'teacher' })} />}
              </li>
            ))}
            {canInvite && (
              <li className="pp-card is-add">
                <button type="button" className="pp-card-main" onClick={onInvite}>
                  <span className="pp-add-ic" aria-hidden="true"><UiIcon name="plus" size={20} /></span>
                  <b>Invite a colleague</b>
                  <span>They join with your link</span>
                </button>
              </li>
            )}
          </ul>
        </section>
      )}

      {!!mates?.length && (
        <section aria-labelledby="pp-h-lately">
          <h3 className="pp-k" id="pp-h-lately">Shared with you recently</h3>
          {lately.length ? (
            <ul className="pp-boxes">
              {lately.map((t) => (
                <li key={t.key}>
                  <Link to={t.to} className="pp-box">
                    <span className="pp-thing-ic"><ThingIcon t={t} /></span>
                    <span className="pp-box-t"><b>{t.title}</b><span>{[t.owner && names.get(t.owner), t.at ? when(t.at) : ''].filter(Boolean).join(' · ')}</span></span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="pp-none">Nothing yet. Lessons, tasks and files your colleagues share with you will be here.</p>
          )}
        </section>
      )}

      {!!groups.length && (
        <section aria-labelledby="pp-h-groups">
          <h3 className="pp-k" id="pp-h-groups">Your groups</h3>
          <ul className="pp-boxes">
            {groups.map((c) => (
              <li key={c.id}>
                <button type="button" className="pp-box" onClick={() => onChat(c.id)}>
                  <GroupFace c={c} cls={classOf(c.classId)} me={me.key} size={30} />
                  <span className="pp-box-t"><b>{chatTitle(c, me.key)}</b><span>{groupLine(c, me.key)}</span></span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}
