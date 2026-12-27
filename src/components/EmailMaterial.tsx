import { useEffect, useMemo, useRef, useState } from 'react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { useMyOrg } from '../lib/admin';
import { useAuth } from '../lib/auth';
import type { Person } from '../lib/chat';
import type { Copy } from '../lib/emailCopies';
import { app, db } from '../lib/firebase';
import { sizeText } from '../lib/fileStore';
import type { OutFile } from '../lib/folderExport';
import { newId } from '../lib/tasks';
import { useColleagues } from '../lib/sharing';
import { FileIcon, FolderIcon, type FileKind } from './FileIcon';
import { NSelect } from './Select';
import { PersonFace } from './avatars';
import { PeoplePicker, Window, type PersonOption } from './Window';
import './share.css';

// “Send an email” in every Share window: To, Subject, a message, and the thing itself as a link or a copy. The email
// comes from ELT Suite with the teacher's name; replies go to the teacher. The server checks all of it again and works
// out the addresses and the link (functions/notifications/material-email-logic.js).

export type Material = { type: 'doc' | 'folder' | 'share' | 'media'; id: string } | { type: 'lesson'; classId: string; itemId: string };
export type EmailThing = {
  icon: string; sub?: string;
  /** Who its link opens for besides the people it is shared with. */
  open: 'anyone' | 'org' | null;
  /** Lets these people open it (whoever can already keeps what they can do), and says what the link is to. */
  link: (people: Person[]) => Promise<Material>;
  linkNote?: string;
  copies: Copy[]; copyOf?: Material;
  teachersOnly?: boolean;
};
type To = PersonOption & { person?: Person; address?: string };
const MOST = 20, MOST_BYTES = 10 * 1024 * 1024;
const names = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}` : l[0] ?? '');
const base64 = (b: Uint8Array) => new Promise<string>((ok, no) => {
  const r = new FileReader();
  r.onload = () => ok(String(r.result).split(',')[1] ?? ''); r.onerror = () => no(r.error);
  r.readAsDataURL(new Blob([b as BlobPart]));
});

/** The addresses the teacher can see: colleagues’, and learners’ who added one. null while they are read. */
function useAddresses(people: Person[]) {
  const { user } = useAuth();
  const org = useMyOrg(), colleagues = useColleagues(user?.uid);
  const classes = [...new Set(people.flatMap((p) => (p.role === 'learner' && p.classId ? [p.classId] : [])))].sort().join(' ');
  const [learners, setLearners] = useState<Record<string, string> | null>(null);
  useEffect(() => {
    let live = true;
    void Promise.all(classes.split(' ').filter(Boolean).map((c) => getDocs(query(collection(db, 'users'), where('role', '==', 'learner'), where('classId', '==', c))).then((s) => s.docs.map((d) => [String(d.data().learnerId), String(d.data().contactEmail ?? '')] as const), () => [])))
      .then((all) => live && setLearners(Object.fromEntries(all.flat().filter(([, e]) => e))));
    return () => void (live = false);
  }, [classes]);
  return useMemo(() => learners && { ...learners, ...Object.fromEntries((colleagues ?? []).map((c) => [c.id, c.email ?? ''])), ...Object.fromEntries(Object.entries(org?.teachers ?? {}).map(([k, t]) => [k, (t as { email?: string }).email ?? ''])) }, [learners, colleagues, org]);
}

export function EmailMaterial({ name, thing, start, startNote, me, people, allowedTeacherIds, loading, onClose }: {
  name: string; thing: EmailThing; start: Person[]; startNote: string; me: Person; people: Person[]; allowedTeacherIds?: Set<string>; loading?: boolean;
  /** Back to the Share window, with what happened when the email went. */
  onClose: (said?: string) => void;
}) {
  const { user } = useAuth();
  const mine = user?.email ?? '', unsure = (user as { emailVerified?: boolean } | null)?.emailVerified === false;
  const usable = useMemo(() => people.filter((p) => !thing.teachersOnly || p.role === 'teacher'), [people, thing.teachersOnly]);
  const addresses = useAddresses(usable);
  const option = (p: Person): To => {
    const address = addresses?.[p.key], none = p.role === 'learner' && !!addresses && !address;
    return { key: p.key, person: p, address, name: p.name, sub: none ? 'Learner · has no email address' : [address, p.role === 'learner' ? 'Learner' : 'Teacher'].filter(Boolean).join(' · '), disabled: none, face: <PersonFace id={p.key} name={p.name} size={36} /> };
  };
  const options = usable.map(option);
  const [to, setTo] = useState<string[]>(() => start.filter((p) => usable.some((x) => x.key === p.key)).map((p) => p.key));
  const picked: To[] = to.map((k) => options.find((o) => o.key === k) ?? { key: k, name: k.slice(6), kind: 'email' as const, address: k.slice(6) });
  const typed = picked.filter((p) => !p.person), without = picked.filter((p) => p.disabled);
  const [subject, setSubject] = useState(name);
  const [message, setMessage] = useState(startNote);
  const [as, setAs] = useState('link');
  const [withKey, setWithKey] = useState(false);
  const [files, setFiles] = useState<OutFile[] | 'making' | 'failed'>('making');
  const [again, setAgain] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const copy = thing.copies.find((c) => c.k === as), copying = !!copy;
  const { copies } = thing, latest = useRef(copies); latest.current = copies;
  useEffect(() => {
    if (!copying) return;
    let live = true;
    setFiles('making');
    const make = latest.current.find((c) => c.k === as)?.make;
    void Promise.resolve().then(() => make!(withKey)).then((f) => live && setFiles(f.length ? f : 'failed'), (e) => { console.error(e); if (live) setFiles('failed'); });
    return () => void (live = false);
  }, [as, copying, withKey, again]);
  const size = Array.isArray(files) ? files.reduce((n, f) => n + f.data.length, 0) : 0, tooBig = size > MOST_BYTES;
  // Someone with no ELT Suite account opens a copy, or a link that opens for anyone signed in.
  const shut = !copying && typed.length > 0 && thing.open !== 'anyone', outside = !copying && typed.length > 0 && !shut;
  const wait = !to.length || !subject.trim() || !!without.length || shut || unsure || to.length > MOST || (copying && (!Array.isArray(files) || tooBig));

  // The same email pressed again keeps its name, so nobody gets it twice. A change to it makes it a new one.
  const sent = useRef({ id: '', what: '' });
  const send = async () => {
    if (wait || busy) return;
    setBusy(true); setError('');
    let given = false;
    try {
      const persons = picked.flatMap((p) => (p.person ? [p.person] : []));
      const what = JSON.stringify([to, subject, message, as, withKey]);
      if (sent.current.what !== what) sent.current = { id: newId() + newId(), what };
      const material = copying ? thing.copyOf : await thing.link(persons);
      given = !copying && persons.length > 0;
      const call = httpsCallable(getFunctions(app, 'us-central1'), 'emailMaterial', { timeout: 310000 });
      const r = (await call({
        id: sent.current.id, material, subject, message, as: copying ? 'copy' : 'link',
        to: picked.map((p) => (p.person ? { key: p.person.key, name: p.person.name, ...(p.person.classId ? { classId: p.person.classId } : {}) } : { email: p.address })),
        ...(copying && Array.isArray(files) ? { files: await Promise.all(files.map(async (f) => ({ name: f.name, data: await base64(f.data) }))) } : {}),
      })).data as { results: ('sent' | 'failed' | 'unsure')[] };
      const of = (k: string) => picked.filter((_, i) => r.results[i] === k).map((p) => p.name);
      const [went, failed, maybe] = [of('sent'), of('failed'), of('unsure')];
      if (!failed.length && !maybe.length) return onClose(`Your email is on its way to ${names(went)}.`);
      setError([
        went.length ? `Your email is on its way to ${names(went)}.` : '',
        failed.length ? `We couldn’t send it to ${names(failed)}. Press Send again: only they get it.` : '',
        maybe.length ? `We can’t tell if it reached ${names(maybe)}, so we won’t send it again. Ask if it arrived.` : '',
      ].filter(Boolean).join(' '));
    } catch (e) {
      console.error(e);
      const reason = (e as { details?: { reason?: string } })?.details?.reason;
      setError(`${reason ? (e as Error).message : e instanceof Error && e.message.startsWith('Your organisation') ? e.message : 'We couldn’t check that your email went. Check your connection and press Send again. Nobody gets it twice.'}${given && reason ? ' The people you chose can open it already.' : ''}`);
    }
    setBusy(false);
  };
  const pick = (o: PersonOption) => {
    // Somebody we know, typed by address, is that person.
    const known = o.kind === 'email' ? options.find((p) => p.address && p.address.toLowerCase() === o.name.toLowerCase()) : null, key = known?.key ?? o.key;
    if (!known?.disabled) setTo((l) => (l.includes(key) ? l : [...l, key]));
  };
  const instead = thing.copies[0] && <button type="button" className="btn small-btn" onClick={() => setAs(thing.copies[0].k)}>Send a copy instead</button>;
  return (
    <Window title="Send an email" label="Send an email" size="md" steady className="s2 sem" bodyClassName="s2-body" onClose={() => onClose()} closeDisabled={busy}
      note={error ? <span className="s2-msg err" role="alert">{error}</span> : undefined}
      actions={<>
        <button type="button" className="btn" disabled={busy} onClick={() => onClose()}>Back to Share</button>
        <button type="button" className="btn primary" disabled={wait || busy} onClick={() => void send()}>{busy ? 'Sending…' : error ? 'Send again' : 'Send'}</button>
      </>}
    >
      <div className="sem-row"><span className="sem-l">From</span><span className="sem-from">{me.name} via ELT Suite<small>Replies go to {mine}</small></span></div>
      {unsure && <div className="sem-say" role="alert"><p>We need to know your email address is yours before you can send email. Sign out, then sign in with Google or an email link.</p></div>}
      <div className="sem-row to">
        <span className="sem-l" aria-hidden="true">To</span>
        <PeoplePicker popup emails label="To" placeholder={thing.teachersOnly ? 'A colleague, or any email address…' : 'A name, or any email address…'} loading={loading || !addresses}
          options={options.map((o) => (o.disabled ? { ...o, meta: undefined } : o)).filter((o) => o.person?.role !== 'teacher' || !allowedTeacherIds || allowedTeacherIds.has(o.key))}
          picked={picked.map((p) => ({ ...p, face: p.person ? <PersonFace id={p.key} name={p.name} size={22} /> : undefined }))} onPick={pick} onUnpick={(k) => setTo((l) => l.filter((x) => x !== k))} />
      </div>
      {without.length > 0 && <div className="sem-say" role="status"><p>{names(without.map((p) => p.name))} {without.length > 1 ? 'have' : 'has'} no email address. Learners who sign in with a PIN don’t need one. Take {without.length > 1 ? 'them' : 'this learner'} out, and share it in Messages instead.</p></div>}
      {to.length > MOST && <div className="sem-say" role="status"><p>You can send one email to up to {MOST} people. Take some out.</p></div>}
      <div className="sem-row"><label className="sem-l" htmlFor="sem-subject">Subject</label><input id="sem-subject" type="text" maxLength={200} value={subject} onChange={(e) => setSubject(e.target.value)} /></div>
      <textarea className="s2-note" aria-label="Message" rows={5} maxLength={5000} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Write a message" />
      <div className="sem-att" role="group" aria-label="What you’re sending">
        {thing.icon === 'folder' ? <FolderIcon size={36} /> : <FileIcon kind={thing.icon as FileKind} size={36} sub={thing.sub} />}
        <span className="sem-att-t">
          <b>{copying && Array.isArray(files) ? files.map((f) => f.name).join(', ') : name}</b>
          <span role="status">{!copying ? `They open it in ELT Suite. ${thing.linkNote ?? ''}`.trim() : files === 'making' ? 'Making the copy…' : files === 'failed' ? 'We couldn’t make the copy just now.' : tooBig ? `${sizeText(size)}. The most is 10 MB, so send a link.` : `${sizeText(size)} · Attached to the email. Yours stays as it is.`}</span>
        </span>
        {thing.copies.length > 0 && <NSelect className="s2-sel" aria-label="Send it as" value={as} disabled={busy} onChange={(e) => setAs(e.target.value)}>
          <option value="link">A link</option>
          {thing.copies.map((c) => <option key={c.k} value={c.k}>{c.label}</option>)}
        </NSelect>}
        {copying && files === 'failed' && <button type="button" className="btn small-btn" onClick={() => setAgain((n) => n + 1)}>Try again</button>}
        {copy?.key && <label className="s2-check"><input type="checkbox" checked={withKey} disabled={busy} onChange={(e) => setWithKey(e.target.checked)} />Include the answer key</label>}
      </div>
      {shut && <div className="sem-say" role="status"><p>{names(typed.map((p) => p.name))} can’t open this link: only the people you share it with can.{thing.copies.length ? '' : ' Share it with a colleague by name instead.'}</p>{instead}</div>}
      {outside && <div className="sem-say"><p>To open the link, {names(typed.map((p) => p.name))} will need to sign in to ELT Suite. Without an account, only a copy opens.</p>{instead}</div>}
      {to.length > 1 && <p className="s2-msg">Each person gets an email of their own. They don’t see who else got it.</p>}
    </Window>
  );
}
