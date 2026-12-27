import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { collection, onSnapshot } from 'firebase/firestore';
import { FileIcon } from '../../components/FileIcon';
import { UiIcon } from '../../components/UiIcon';
import { useTeacherProfile, type Org } from '../../lib/admin';
import { ask, tell } from '../../lib/ask';
import { MoreButton } from '../../components/MoreButton';
import { chatTitle, removeFromGroup, type Chat, type Person } from '../../lib/chat';
import { managesGroup } from '../../lib/groupMembers';
import { whoLine, type Directory } from '../../lib/directory';
import { leaveTheGroup, renameTheGroup } from '../../lib/groupActions';
import { later } from '../../components/later';
import type { ClassDoc, Item } from '../../lib/classes';
import { db } from '../../lib/firebase';
import { hasReports, modeOfItem } from '../../lib/lessonMode';
import { itemResult, statusText, useMyAnswersState } from '../../lib/reports';
import { removeColleague } from '../../lib/sharing';
import type { Status } from '../../lib/status';
import { answersOf, since, type Mate, type Thing } from './book';
import { Face, GroupFace, ThingRow } from './parts';
import { groupLine } from './PeopleHome';

const AddToGroup = later(() => import('../MessagesPage').then((m) => m.AddToGroup));

// The person beside the chat: who they are and what is between you. Every part has a real source; a
// part with nothing in it is left out, or says how to fill it.

export type Between = { theirs: Thing[]; mineTo: Thing[]; classes: Thing[]; loading: boolean };

function Pane({ label, face, name, edit, lines, onClose, children }: { label: string; face: ReactNode; name: string; edit?: ReactNode; lines: string[]; onClose: () => void; children: ReactNode }) {
  return (
    <>
      <button type="button" className="icon-btn pp-pan-x" onClick={onClose} aria-label={`Close: ${label}`} data-tip="Close"><UiIcon name="close" size={18} /></button>
      <header className="pp-who">
        {face}
        {edit ? <div className="pp-rename"><h2>{name}</h2>{edit}</div> : <h2>{name}</h2>}
        {lines.filter(Boolean).map((l) => <span key={l}>{l}</span>)}
      </header>
      {children}
    </>
  );
}

const kindOf = (t: Thing) => t.meta.split(' · ')[0];

export function ColleaguePane({ m, st, known, org, uid, between, onGone, onClose }: { m: Mate; st?: Status; known: boolean; org: Org | null; uid: string; between: Between; onGone: () => void; onClose: () => void }) {
  const asks = !!org?.policy?.profiles && m.inOrg;
  const profile = useTeacherProfile(asks ? m.id : undefined);
  const answers = answersOf(org, profile);
  const [all, setAll] = useState(false);
  const both = useMemo(() => [
    ...between.theirs.map((t) => ({ ...t, meta: 'folder' in t.icon ? t.meta : `${kindOf(t)} from ${m.first}` })),
    ...between.mineTo.map((t) => ({ ...t, stop: undefined, meta: 'folder' in t.icon ? t.meta : `${kindOf(t)} from you` })),
  ].sort((a, b) => b.at - a.at), [between.theirs, between.mineTo, m.first]);
  const remove = async () => {
    if (!(await ask(`Remove ${m.name} from your colleagues? What you’ve shared stays shared until you stop sharing it.`, { ok: 'Remove' }))) return;
    try {
      await removeColleague(uid, m.id);
      onGone();
    } catch {
      void tell(`We couldn’t remove ${m.first} just now. Check your connection and try again.`);
    }
  };
  return (
    <Pane label={`About ${m.first}`} face={<Face m={m} size={72} st={st} />} name={m.name} lines={[m.title || 'Teacher', m.orgName ?? '']} onClose={onClose}>
      <section aria-labelledby="pp-p-between">
        <h3 className="pp-k" id="pp-p-between">Between you</h3>
        {between.loading ? (
          <p className="pp-none" role="status">One moment…</p>
        ) : !both.length ? (
          <p className="pp-none">Nothing shared yet. Lessons and files you share with each other show here.</p>
        ) : all ? (
          <>
            {!!between.theirs.length && <><h4 className="pp-sub">From {m.first}</h4><ul className="pp-things">{between.theirs.map((t) => <ThingRow key={t.key} t={t} />)}</ul></>}
            {!!between.mineTo.length && <><h4 className="pp-sub">From you</h4><ul className="pp-things">{between.mineTo.map((t) => <ThingRow key={t.key} t={t} />)}</ul></>}
            <button type="button" className="pp-link" aria-expanded="true" onClick={() => setAll(false)}>Show less</button>
          </>
        ) : (
          <>
            <ul className="pp-things">{both.slice(0, 3).map((t) => <ThingRow key={t.key} t={t} />)}</ul>
            {(both.length > 3 || !!between.mineTo.length) && <button type="button" className="pp-link" aria-expanded="false" onClick={() => setAll(true)}>See all {both.length}</button>}
          </>
        )}
      </section>

      {!!between.classes.length && (
        <section aria-labelledby="pp-p-classes">
          <h3 className="pp-k" id="pp-p-classes">You teach together</h3>
          <ul className="pp-things">{between.classes.map((t) => <ThingRow key={t.key} t={t} />)}</ul>
        </section>
      )}

      {(!!answers.length || (asks && profile !== undefined) || (known && !m.inOrg)) && (
        <section aria-labelledby="pp-p-about">
          <h3 className="pp-k" id="pp-p-about">About {m.first}</h3>
          {asks && profile !== undefined && !answers.length && <p className="pp-none">{m.first} hasn’t written a profile yet. Teachers in {m.orgName} fill it in from Settings.</p>}
          {!!answers.length && (
            <dl className="pp-about">
              {answers.map(({ f, v }) => (
                <div key={f.id}>
                  <dt>{f.label}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          )}
          {known && !m.inOrg && (
            <>
              <p className="pp-text">{m.since ? `Your colleague since ${since(m.since)}, through an invitation link.` : 'Your colleague through an invitation link.'}{m.email && <span>{m.email}</span>}</p>
              <button type="button" className="pp-link" onClick={() => void remove()}>Remove from colleagues</button>
            </>
          )}
        </section>
      )}
    </Pane>
  );
}

const dueLine = (due: number) => {
  const day = (x: number) => new Date(new Date(x).toDateString()).getTime();
  const d = Math.round((day(due) - day(Date.now())) / 864e5);
  if (d < 0) return `Was due on ${new Date(due).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`;
  return d === 0 ? 'Due today' : d === 1 ? 'Due tomorrow' : d < 7 ? `Due on ${new Date(due).toLocaleDateString('en-GB', { weekday: 'long' })}` : `Due on ${new Date(due).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`;
};

export function LearnerPane({ p, cls, onClose }: { p: Person; cls?: ClassDoc; onClose: () => void }) {
  const first = p.name.split(' ')[0];
  const classId = cls?.id ?? '';
  const answers = useMyAnswersState(classId, p.authUid, true);
  const [items, setItems] = useState<Item[] | null>(null);
  useEffect(() => {
    setItems(null);
    if (!classId) return;
    return onSnapshot(collection(db, 'classes', classId, 'items'), (s) => setItems(s.docs.map((d) => ({ ...(d.data() as Omit<Item, 'id'>), id: d.id }))), () => setItems([]));
  }, [classId]);
  // Work they have started or handed in, the newest first, then what is due next.
  const work = useMemo(() => {
    const list = (items ?? []).filter((i) => !i.hidden && !(i as { deletedAt?: unknown }).deletedAt && i.type !== 'flashcards' && hasReports(modeOfItem(i))).map((i) => ({ i, r: itemResult(i, answers.list, answers.list[0]?.learnerId) }));
    const last = (id: string) => Math.max(0, ...answers.list.filter((a) => a.itemId === id).map((a) => (a.updatedAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0));
    const done = list.filter((x) => x.r.status !== 'not-started').map((x) => ({ ...x, at: x.r.submittedAt || last(x.i.id) })).sort((a, b) => b.at - a.at);
    const due = list.filter((x) => x.r.status === 'not-started' && x.i.due && x.i.due > Date.now() - 7 * 864e5).sort((a, b) => a.i.due! - b.i.due!).map((x) => ({ ...x, at: 0 }));
    return [...done.slice(0, due.length ? 3 : 4), ...due].slice(0, 4);
  }, [items, answers.list]);
  const loading = !!p.authUid && !!classId && (items === null || !answers.loaded);
  return (
    <Pane label={`About ${first}`} face={<Face m={{ id: p.key, name: p.name }} size={72} />} name={p.name} lines={[cls ? `Learner in ${cls.name}` : 'Learner']} onClose={onClose}>
      {cls && (
        <section aria-labelledby="pp-p-work">
          <h3 className="pp-k" id="pp-p-work">{first}’s work</h3>
          {loading ? (
            <p className="pp-none" role="status">One moment…</p>
          ) : answers.error ? (
            <p className="pp-none" role="status">We couldn’t open {first}’s work just now. Try again in a moment.</p>
          ) : work.length ? (
            <ul className="pp-things">
              {work.map(({ i, r }) => (
                <li key={i.id} className="pp-thing">
                  <Link to={`/class/${classId}/lesson/${i.id}`} className="pp-thing-main">
                    <span className="pp-thing-ic"><FileIcon kind="lesson" sub={i.type} size={26} /></span>
                    <span className="pp-thing-t"><b>{i.title}</b><span className="pp-thing-meta">{r.status === 'not-started' ? dueLine(i.due!) : [statusText(r), r.total && !r.toMark ? `${r.score} of ${r.total}` : '', r.late ? 'late' : ''].filter(Boolean).join(' · ')}</span></span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="pp-none">{p.authUid ? `Nothing yet. Work ${first} starts or hands in shows here.` : `${first} hasn’t signed in yet. Their work shows here when they do.`}</p>
          )}
          <Link className="pp-link" to={`/class/${classId}?learner=${encodeURIComponent(p.key)}`}>Open {first} in {cls.name}</Link>
        </section>
      )}
    </Pane>
  );
}

// A group: who is in it.
// A group, looked after here: its name, who is in it, adding someone, and leaving.
export function GroupPane({ c, me, dir, cls, st, onPerson, onLeft, onClose }: { c: Chat; me: string; dir: Directory; cls?: ClassDoc; st: Record<string, Status>; onPerson: (id: string) => void; onLeft: () => void; onClose: () => void }) {
  const [adding, setAdding] = useState(false);
  const people = c.members.filter((k) => k !== me).sort((a, b) => (c.names[a] ?? '').localeCompare(c.names[b] ?? ''));
  const manages = managesGroup(c, me);
  const about = (k: string) => whoLine(dir, k, c.roles[k]).replace(/^(Teacher|Learner) · /, '');
  const remove = async (k: string) => {
    const name = c.names[k] ?? 'this person';
    if (!(await ask(`Take ${name} out of “${chatTitle(c, me)}”? They stop getting its messages. What they wrote stays.`, { ok: 'Take out' }))) return;
    await removeFromGroup(c, k).catch(() => tell(`We couldn’t take ${name} out just now. Check your connection and try again.`));
  };
  const rename = <button type="button" className="pp-who-edit" aria-label="Rename the group" data-tip="Rename the group" onClick={() => void renameTheGroup(c)}><UiIcon name="edit" size={15} /></button>;
  return (
    <Pane label="About this group" face={<GroupFace c={c} cls={cls} me={me} size={72} />} name={chatTitle(c, me)} edit={rename} lines={[groupLine(c, me)]} onClose={onClose}>
      <section aria-labelledby="pp-p-in">
        <h3 className="pp-k" id="pp-p-in">In this group</h3>
        <ul className="pp-things">
          {manages && <li className="pp-thing">
            <button type="button" className="pp-thing-main" onClick={() => setAdding(true)}>
              <span className="pp-add-ic"><UiIcon name="plus" size={16} /></span>
              <span className="pp-thing-t"><b>Add people</b></span>
            </button>
          </li>}
          {people.map((k) => (
            <li key={k} className="pp-thing" data-menu-row>
              <button type="button" className="pp-thing-main" onClick={() => onPerson(k)}>
                <Face m={{ id: k, name: c.names[k] ?? '?' }} size={30} st={st[k]} />
                <span className="pp-thing-t"><b>{c.names[k] ?? 'Someone'}</b><span className="pp-thing-meta">{about(k)}</span></span>
              </button>
              {manages && <MoreButton label={`More for ${c.names[k] ?? 'this person'}`} items={() => [{ label: 'Open the chat with them', icon: 'message', onClick: () => onPerson(k) }, { label: 'Take out of the group…', icon: 'signOut', onClick: () => void remove(k) }]} />}
            </li>
          ))}
        </ul>
        {cls && <Link className="pp-link" to={`/class/${cls.id}`}>Open {cls.name}</Link>}
        <button type="button" className="pp-link pp-leave" onClick={() => void leaveTheGroup(c, me).then((gone) => gone && onLeft())}>Leave the group</button>
      </section>
      {adding && <AddToGroup c={c} dir={dir} onClose={() => setAdding(false)} />}
    </Pane>
  );
}
