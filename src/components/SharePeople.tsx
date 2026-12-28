import { useMemo, useState, type ReactNode } from 'react';
import { useAppOn } from '../lib/admin';
import { auth } from '../lib/firebase';
import type { Person } from '../lib/chat';
import { useDirectory } from '../lib/directory';
import type { Told } from '../lib/sendMaterial';
import { ROLES, type DocRole, type SharedDoc } from '../lib/sharedDocs';
import { EmailMaterial, type EmailThing } from './EmailMaterial';
import { PersonFace } from './avatars';
import { AccessRow, AddPeople, GeneralAccess, RoleMenu, ShareShell } from './ShareShell';
import { UiIcon } from './UiIcon';

// What every Share window holds: who to add, what they can do, a message, and who has it already. Whoever is added
// gets access, and a card in their own chat with the teacher. Access and the message are two steps, so a message that
// doesn't go never takes the access away, and is never sent twice.

const firsts = (people: { name: string }[]) => { const l = people.map((p) => p.name.split(' ')[0]); return l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}` : l[0] ?? ''; };

export function SharePeople({ itemName, ownerId, ownerName, members, extra = [], accessPanel, more, about, allowedTeacherIds, onShare, onTell, onSendCopy, onRole, onRemove, onClose, teachersOnly, noRoles, roles = ROLES, link, linkNote, email, classes }: {
  itemName?: string;
  ownerId?: string;
  ownerName: string;
  members: SharedDoc['members'];
  extra?: { k: string; name: string; about: string }[];
  accessPanel?: ReactNode;
  /** Under who can open it: what else this kind of thing has (Stop sharing). */
  more?: ReactNode;
  /** What they get, where there is only one kind of access to give. */
  about?: string;
  allowedTeacherIds?: Set<string>;
  teachersOnly?: boolean;
  noRoles?: boolean;
  roles?: typeof ROLES;
  /** Gives access, and nothing else. */
  onShare: (p: Person[], role: DocRole) => Promise<unknown>;
  /** The card in the chat with each of them. */
  onTell: (p: Person[], note: string, me: Person, copy: boolean) => Promise<Told>;
  /** Lets each colleague open it, to make a copy of their own. */
  onSendCopy?: (p: Person[]) => Promise<void>;
  onRole?: (uid: string, r: DocRole) => void;
  onRemove: (uid: string) => void;
  onClose: () => void;
  link?: string | (() => Promise<string>);
  linkNote?: string;
  email?: EmailThing;
  /** A whole class, where the thing can be given to one: choosing it goes on to its own page. */
  classes?: { list: { id: string; name: string }[]; onPick: (c: { id: string; name: string }) => void };
}) {
  const dir = useDirectory();
  const messages = useAppOn()('messages');
  const [picked, setPicked] = useState<Person[]>([]);
  const [role, setRole] = useState<DocRole | 'copy'>(roles.some((r) => r.k === 'edit') ? 'edit' : roles[0].k);
  // A copy of their own is for colleagues: learners have no files to keep it in.
  const canCopy = !!onSendCopy && picked.every((p) => p.role === 'teacher');
  const copying = role === 'copy' && canCopy;
  const [tell, setTell] = useState(true);
  const telling = messages && (tell || copying);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState('');
  const [done, setDone] = useState('');
  const [failed, setFailed] = useState('');
  const [emailing, setEmailing] = useState(false);
  // People who have access, whose message didn't go. Sending again goes to them only.
  const [again, setAgain] = useState<{ people: Person[]; note: string; copy: boolean } | null>(null);
  const people = useMemo(() => {
    const all = new Map<string, Person & { where: string }>();
    for (const g of dir?.groups ?? []) for (const p of g.people) if (p.key !== dir?.me.key && !all.has(p.key) && (!teachersOnly || p.role === 'teacher') && (p.role !== 'teacher' || !allowedTeacherIds || allowedTeacherIds.has(p.authUid || p.key))) all.set(p.key, { ...p, where: g.label });
    return [...all.values()];
  }, [dir, teachersOnly, allowedTeacherIds]);
  const faceId = (memberId: string) => people.find((p) => p.authUid === memberId || p.key === memberId)?.key ?? memberId;

  const send = async (to: Person[], words: string, copy: boolean, first: string) => {
    const told = dir ? await onTell(to, words, dir.me, copy).catch((e): Told => (console.error(e), { sent: [], notAllowed: [], failed: to })) : { sent: [], notAllowed: [], failed: to };
    const off = told.notAllowed.filter((p) => p.quiet), shut = told.notAllowed.filter((p) => !p.quiet), many = (l: Person[]) => l.length > 1;
    setDone([
      told.sent.length && copy ? `Sent to ${firsts(told.sent)}. They get a copy of their own, and yours stays the same.` : first,
      off.length ? `${firsts(off)} ${many(off) ? 'haven’t' : 'hasn’t'} been told, because messages are off in ${many(off) ? 'their' : 'the'} class.` : '',
      shut.length ? `${firsts(shut)} ${many(shut) ? 'haven’t' : 'hasn’t'} been told: you can’t send ${many(shut) ? 'them' : 'this person'} messages.` : '',
      told.notAllowed.length ? 'Copy the link and give it to them yourself.' : '',
      told.failed.length ? `${firsts(told.failed)} can open it, but we couldn’t send ${many(told.failed) ? 'them' : 'this person'} the message.` : '',
    ].filter(Boolean).join(' '));
    setAgain(told.failed.length ? { people: told.failed, note: words, copy } : null);
  };
  const go = async () => {
    if (!picked.length || busy) return;
    setBusy(copying || telling ? 'Sending…' : 'Sharing…'); setFailed('');
    const to = picked, words = note, copy = copying;
    try {
      if (copy) await onSendCopy!(to); else await onShare(to, role === 'copy' ? 'view' : role);
    } catch (e) {
      console.error(e);
      setFailed(e instanceof Error && e.message.startsWith('Your organisation') ? e.message : 'We couldn’t share the file. Check your connection and try again.');
      return setBusy('');
    }
    if (telling) await send(to, words, copy, `Shared with ${firsts(to)}.`);
    else setDone(`Shared with ${firsts(to)}. ${to.length > 1 ? 'They haven’t' : 'This person hasn’t'} been sent a message.`), setAgain(null);
    setPicked([]); setNote(''); setTell(true); setBusy('');
  };
  const retry = async () => {
    if (!again || busy) return;
    setBusy('Sending…');
    await send(again.people, again.note, again.copy, `Sent to ${firsts(again.people)}.`);
    setBusy('');
  };
  const list = Object.entries(members ?? {});
  const me = auth.currentUser?.uid;
  const options = people.filter((p) => !members?.[p.authUid || p.key]).map((p) => ({ key: p.key, name: p.name, sub: `${p.role === 'teacher' ? 'Teacher' : 'Learner'} · ${p.where}`, face: <PersonFace id={p.key} name={p.name} size={36} /> }));
  const name = itemName || 'this file';
  if (emailing && email && dir) return (
    <EmailMaterial name={name} thing={email} start={picked} startNote={note} me={dir.me} allowedTeacherIds={allowedTeacherIds} people={people} loading={!!dir.loading}
      onClose={(said) => { setEmailing(false); if (said) { setDone(said); setPicked([]); setNote(''); setAgain(null); } }} />
  );
  return (
    <ShareShell name={name} onClose={onClose} link={link} linkNote={linkNote} onEmail={email && !busy ? () => setEmailing(true) : undefined} actions={picked.length > 0 ? <>
      <button type="button" className="btn s2-cancel" disabled={!!busy} onClick={() => (setPicked([]), setNote(''), setFailed(''))}>Cancel</button>
      <button type="button" className="btn primary" disabled={!!busy} onClick={() => void go()}>{busy || (copying ? 'Send a copy' : telling ? 'Send' : 'Share')}</button>
    </> : undefined}>
      <AddPeople
        placeholder={teachersOnly ? 'Add colleagues' : classes ? 'Add a class, learners or colleagues' : 'Add colleagues and learners'}
        options={classes && !picked.length ? [...classes.list.map((c) => ({ key: 'class:' + c.id, name: c.name, sub: 'Your class · each learner answers a copy', face: <span className="s2-class"><UiIcon name="groups" size={18} /></span> })), ...options] : options}
        loading={!!dir?.loading}
        picked={picked.map((p) => ({ key: p.key, name: p.name, face: <PersonFace id={p.key} name={p.name} size={22} /> }))}
        onPick={(o) => { const k = classes?.list.find((c) => 'class:' + c.id === o.key); if (k) return classes!.onPick(k); const p = people.find((x) => x.key === o.key); if (p) setPicked((x) => [...x, p]); }}
        onUnpick={(k) => setPicked((x) => x.filter((y) => y.key !== k))}
        roleSelect={noRoles || (roles.length === 1 && !canCopy) ? undefined : <RoleMenu value={role === 'copy' && !canCopy ? 'view' : role} roles={[...roles.map((r) => ({ k: r.k as DocRole | 'copy', label: r.label })), ...(canCopy ? [{ k: 'copy' as const, label: 'Get a copy' }] : [])]} onChange={setRole} label="What they can do" />}
      />
      {dir?.error && <p className="s2-msg err" role="alert">{dir.error} <button type="button" className="s2-link" onClick={dir.retry}>Try again</button></p>}
      {picked.length > 0 ? (
        <div className="s2-send">
          {about ? <p className="s2-what">{about}</p> : !noRoles && <p className="s2-what" role="status">{copying ? 'They each get their own copy to change. Yours stays the same.' : role === 'edit' ? `You all work in the same file, so you see each other’s changes.${canCopy ? ' To keep yours as it is, choose “Get a copy”.' : ''}` : role === 'suggest' ? 'They can read, comment and suggest changes. You accept or reject the suggestions.' : role === 'comment' ? 'They read it and add comments. They can’t change it.' : 'They read it. They can’t change it.'}</p>}
          {!messages ? <p className="s2-msg">Messages are off for you, so they won’t be told. {link ? 'Copy the link and send it to them.' : 'Let them know yourself.'}</p>
            : !copying && <label className="s2-check"><input type="checkbox" checked={tell} onChange={() => setTell((v) => !v)} />Send in Messages{picked.length > 1 && <span className="s2-msg">in your own chat with each of them</span>}</label>}
          {telling && <textarea className="s2-note" aria-label="Add a message" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add a message" />}
          {failed && <p className="s2-msg err" role="alert">{failed}</p>}
        </div>
      ) : (
        <>
          {done && <p className="s2-msg" role="status">{done}{again && <> <button type="button" className="s2-link" disabled={!!busy} onClick={() => void retry()}>{busy || 'Send again'}</button></>}</p>}
          <section>
            <h3>People with access</h3>
            <div className="s2-list">
              <AccessRow face={<PersonFace id={ownerId} name={ownerName || 'You'} size={36} />} name={`${ownerName || 'You'}${ownerId && ownerId === me ? ' (you)' : ''}`} right={<span className="s2-fixed">Owner</span>} />
              {list.map(([k, m]) => (
                <AccessRow key={k} face={<PersonFace id={faceId(k)} name={m.name} size={36} />} name={`${m.name}${k === me ? ' (you)' : ''}`} sub={m.kind === 'learner' ? 'Learner' : 'Teacher'} right={noRoles ? <span className="s2-fixed">Editor</span> : <RoleMenu value={m.role} roles={roles.map((r) => ({ k: r.k, label: r.label }))} onChange={onRole ? (r) => onRole(k, r) : undefined} onRemove={() => onRemove(k)} label={`What ${m.name} can do`} />} />
              ))}
              {extra.map((x) => <AccessRow key={x.k} face={<span className="s2-class"><UiIcon name="groups" size={18} /></span>} name={x.name} sub={x.about} />)}
            </div>
          </section>
          {accessPanel ?? <GeneralAccess open={false} about="Only people with access can open it with the link"><span className="s2-fixed" style={{ fontWeight: 600, color: 'var(--ink)', paddingLeft: 10 }}>Restricted</span></GeneralAccess>}
          {more}
        </>
      )}
    </ShareShell>
  );
}
