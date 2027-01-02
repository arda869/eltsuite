import { MARKING_AGAIN } from '../../lib/markingAgain';
import { PhoneHead, SheetRow, usePhone } from '../../components/phone';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { collection, onSnapshot } from 'firebase/firestore';
import { FileIcon } from '../../components/FileIcon';
import { UiIcon } from '../../components/UiIcon';
import { useTeacherProfile, type Org } from '../../lib/admin';
import { ask, tell } from '../../lib/ask';
import type { MenuItem } from '../../components/ContextMenu';
import { MoreButton } from '../../components/MoreButton';
import { chatTitle, removeFromGroup, type Chat, type Person } from '../../lib/chat';
import { managesGroup } from '../../lib/groupMembers';
import { whoLine, type Directory } from '../../lib/directory';
import { leaveTheGroup, renameTheGroup } from '../../lib/groupActions';
import { later } from '../../components/later';
import type { ClassDoc, Item } from '../../lib/classes';
import { db } from '../../lib/firebase';
import { isWork } from '../../lib/itemKind';
import { hasReports, modeOfItem } from '../../lib/lessonMode';
import { itemResult, statusText, useMyAnswersState } from '../../lib/reports';
import { removeColleague } from '../../lib/sharing';
import type { Status } from '../../lib/status';
import { answersOf, since, type Mate, type Thing } from './book';
import { Face, GroupFace, ThingRow } from './parts';
import { groupLine } from './PeopleHome';
import { isClassChat } from '../../lib/classRules';

const AddToGroup = later(() => import('../MessagesPage').then((m) => m.AddToGroup));

// The person beside the chat: who they are. What you have shared is on its own tab (SharedMaterials.tsx). Every part has a real source; a
// part with nothing in it is left out, or says how to fill it.

export type Between = { theirs: Thing[]; mineTo: Thing[]; classes: Thing[]; loading: boolean };

/** Something to do with this person or group: a small link on a computer, a row with its icon on a phone. */
function Act({ icon, label, danger, to, onClick, className = '' }: { icon: string; label: string; danger?: boolean; to?: string; onClick?: () => void; className?: string }) {
  const phone = usePhone();
  if (!phone) return to ? <Link className={'pp-link' + className} to={to}>{label}</Link> : <button type="button" className={'pp-link' + className} onClick={onClick}>{label}</button>;
  return to ? <Link className="pho-row" to={to}><UiIcon name={icon} size={20} /><span>{label}</span></Link> : <SheetRow icon={icon} label={label} danger={danger} onClick={onClick!} />;
}

function Pane({ label, face, name, edit, lines, safety, onClose, children }: { /** Block and Report, at the foot. */ safety?: MenuItem[]; label: string; face: ReactNode; name: string; edit?: ReactNode; lines: string[]; onClose: () => void; children: ReactNode }) {
  const phone = usePhone();
  return (
    <>
      {phone ? <PhoneHead back={{ label: 'the chat', onClick: onClose }} title={label} /> : <button type="button" className="icon-btn pp-pan-x" onClick={onClose} aria-label={`Close: ${label}`} data-tip="Close"><UiIcon name="close" size={18} /></button>}
      <header className="pp-who">
        {face}
        {edit ? <div className="pp-rename"><h2>{name}</h2>{edit}</div> : <h2>{name}</h2>}
        {lines.filter(Boolean).map((l) => <span key={l}>{l}</span>)}
      </header>
      {children}
      {!!safety?.length && <div className="pp-safety">{safety.map((r) => typeof r === 'object' && 'label' in r && <Act key={String(r.label)} icon={r.icon ?? 'flag'} label={String(r.label)} danger={r.danger || /^Block/.test(String(r.label))} onClick={() => r.onClick?.()} />)}</div>}
    </>
  );
}

export function ColleaguePane({ m, st, known, org, uid, classes, safety, onGone, onClose }: { safety: MenuItem[]; m: Mate; st?: Status; known: boolean; org: Org | null; uid: string; classes: Thing[]; onGone: () => void; onClose: () => void }) {
  const asks = !!org?.policy?.profiles && m.inOrg;
  const profile = useTeacherProfile(asks ? m.id : undefined);
  const answers = answersOf(org, profile);
  const remove = async () => {
    if (!(await ask(`Remove ${m.name} from your colleagues? They can still open what you’ve shared until you stop sharing it.`, { ok: 'Remove' }))) return;
    try {
      await removeColleague(uid, m.id);
      onGone();
    } catch {
      void tell(`We couldn’t remove ${m.first}. Check your connection and try again.`);
    }
  };
  return (
    <Pane label={`About ${m.first}`} face={<Face m={m} size={72} st={st} />} name={m.name} lines={[m.title || 'Teacher', m.orgName ?? '']} safety={safety} onClose={onClose}>
      {!!classes.length && (
        <section aria-labelledby="pp-p-classes">
          <h3 className="pp-k" id="pp-p-classes">You teach together</h3>
          <ul className="pp-things">{classes.map((t) => <ThingRow key={t.key} t={t} />)}</ul>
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
              <Act icon="signOut" danger label="Remove from colleagues" onClick={() => void remove()} />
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

export function LearnerPane({ p, cls, safety, onClose }: { safety: MenuItem[]; p: Person; cls?: ClassDoc; onClose: () => void }) {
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
    const list = (items ?? []).filter((i) => isWork(i) && !i.hidden && !(i as { deletedAt?: unknown }).deletedAt && i.type !== 'flashcards' && hasReports(modeOfItem(i))).map((i) => ({ i, r: itemResult(i, answers.list, answers.list[0]?.learnerId) }));
    const last = (id: string) => Math.max(0, ...answers.list.filter((a) => a.itemId === id).map((a) => (a.updatedAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0));
    const done = list.filter((x) => x.r.status !== 'not-started').map((x) => ({ ...x, at: x.r.submittedAt || last(x.i.id) })).sort((a, b) => b.at - a.at);
    const due = list.filter((x) => x.r.status === 'not-started' && !x.r.other && x.i.due && x.i.due > Date.now() - 7 * 864e5).sort((a, b) => a.i.due! - b.i.due!).map((x) => ({ ...x, at: 0 }));
    return [...done.slice(0, due.length ? 3 : 4), ...due].slice(0, 4);
  }, [items, answers.list]);
  const loading = !!p.authUid && !!classId && (items === null || !answers.loaded);
  return (
    <Pane label={`About ${first}`} face={<Face m={{ id: p.key, name: p.name }} size={72} />} name={p.name} lines={[cls ? `Learner in ${cls.name}` : 'Learner']} safety={safety} onClose={onClose}>
      {cls && (
        <section aria-labelledby="pp-p-work">
          <h3 className="pp-k" id="pp-p-work">{first}’s work</h3>
          {loading ? (
            <p className="pp-none" role="status">One moment…</p>
          ) : answers.error ? (
            <p className="pp-none" role="status">We couldn’t open {first}’s work. Try again in a moment.</p>
          ) : work.length ? (
            <ul className="pp-things">
              {work.map(({ i, r }) => (
                <li key={i.id} className="pp-thing">
                  <Link to={`/class/${classId}/lesson/${i.id}`} className="pp-thing-main">
                    <span className="pp-thing-ic"><FileIcon kind="lesson" sub={i.type} size={26} /></span>
                    <span className="pp-thing-t"><b>{i.title}</b><span className="pp-thing-meta">{r.status === 'not-started' ? dueLine(i.due!) : [...(r.status === 'in-progress' && !r.marking && r.total && !r.toMark && !r.again ? [`${r.score} of ${r.total} right so far`] : [statusText(r, i), r.marking ? MARKING_AGAIN : r.total && !r.toMark ? `${r.score} of ${r.total}` : '']), r.late ? 'late' : ''].filter(Boolean).join(' · ')}</span></span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="pp-none">{p.authUid ? `Nothing yet. You’ll see ${first}’s work here when they start it.` : `${first} hasn’t signed in yet. When they do, their work will be here.`}</p>
          )}
          <Act icon="classes" to={`/class/${classId}?learner=${encodeURIComponent(p.key)}`} label={`Open ${first} in ${cls.name}`} />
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
  const ofClass = isClassChat(c);
  // In a class's own chat everyone is in that class, so only the teachers are named as such.
  const about = (k: string) => ofClass ? (c.roles[k] === 'teacher' ? 'Teacher' : '') : whoLine(dir, k, c.roles[k]).replace(/^(Teacher|Learner) · /, '');
  const remove = async (k: string) => {
    const name = c.names[k] ?? 'this person';
    if (!(await ask(`Remove ${name} from “${chatTitle(c, me)}”? They won’t get any new messages. What they wrote stays.`, { ok: 'Remove' }))) return;
    await removeFromGroup(c, me, k).catch(() => tell(`We couldn’t remove ${name}. Check your connection and try again.`));
  };
  const rename = <button type="button" className="pp-who-edit" aria-label="Rename the group" data-tip="Rename the group" onClick={() => void renameTheGroup(c)}><UiIcon name="edit" size={15} /></button>;
  return (
    <Pane label="About this group" face={<GroupFace c={c} cls={cls} me={me} size={72} />} name={chatTitle(c, me)} edit={ofClass ? undefined : rename} lines={[groupLine(c, me)]} onClose={onClose}>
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
                <span className="pp-thing-t"><b>{c.names[k] ?? 'Someone'}</b>{about(k) && <span className="pp-thing-meta">{about(k)}</span>}</span>
              </button>
              {manages && <MoreButton label={`More for ${c.names[k] ?? 'this person'}`} items={() => [{ label: 'Open the chat with them', icon: 'message', onClick: () => onPerson(k) }, { label: 'Remove from the group…', icon: 'signOut', onClick: () => void remove(k) }]} />}
            </li>
          ))}
        </ul>
        {cls && <Act icon="classes" to={`/class/${cls.id}`} label={`Open ${cls.name}`} />}
        {ofClass ? <p className="hint">Everyone in the class is in this chat. People join and leave with the class. To change the chat’s name, rename the class.</p> : <Act className=" pp-leave" icon="signOut" danger label="Leave the group" onClick={() => void leaveTheGroup(c, me).then((gone) => gone && onLeft())} />}
      </section>
      {adding && <AddToGroup c={c} dir={dir} onClose={() => setAdding(false)} />}
    </Pane>
  );
}
