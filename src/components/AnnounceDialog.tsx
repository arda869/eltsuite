import { serverNow } from '../lib/serverTime';
import { DateTimeField } from './DateTimeField';
import { useNextLesson } from '../lib/sessions';
import { useEffect, useState } from 'react';
import { closeUnlessTyped, tell } from '../lib/ask';
import { Window } from './Window';
import { Avatar } from './avatars';
import { MoreButton } from './MoreButton';
import { showUndo } from './UndoToast';
import { UiIcon } from './UiIcon';
import { doc, getDoc } from 'firebase/firestore';
import type { JSONContent } from '@tiptap/react';
import { db } from '../lib/firebase';
import { TaskEditor } from '../editor/TaskEditor';
import { plainOf } from '../lib/chat';
import { cancelScheduled, pinAnnouncement, postAnnouncement, remind, retract, useAnnouncements } from '../lib/announce';
import { useAuth } from '../lib/auth';
import './class-windows.css'; // the More choices row
import './announce-window.css';

function suggestedEmailSubject(message: string): string {
  const clean = message.trim().replace(/\s+/g, ' ');
  if (!clean) return 'A message from your teacher';
  const sentence = clean.match(/^.*?[.!?](?=\s|$)/)?.[0] || clean;
  if (sentence.length <= 70) return sentence;
  const clipped = sentence.slice(0, 69);
  const lastSpace = clipped.lastIndexOf(' ');
  return `${lastSpace > 24 ? clipped.slice(0, lastSpace) : clipped}…`;
}

// Teacher: send a short announcement to the class or to some learners, and see who has read it.
export function AnnounceDialog({ classId, roster, live, onClose }: { classId: string; roster: { id: string; name: string }[]; live?: boolean; onClose: () => void }) {
  const [text, setText] = useState('');
  const [link, setLink] = useState('');
  const [all, setAll] = useState(true);
  const [picked, setPicked] = useState<string[]>([]);
  const [withChime, setWithChime] = useState(true);
  const [pinned, setPinned] = useState(false);
  const [later, setLater] = useState('');
  const [scheduled, setScheduled] = useState(false), next = useNextLesson(scheduled ? classId : undefined);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [more, setMore] = useState(false);
  const { user } = useAuth();
  // By email too, when the class collects learners' emails.
  const [emailOk, setEmailOk] = useState(false);
  const [byEmail, setByEmail] = useState(false);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState<JSONContent | null>(null);
  const [bodyKey, setBodyKey] = useState(0);
  useEffect(() => {
    getDoc(doc(db, 'classes', classId)).then((s) => setEmailOk((s.data()?.accounts?.email ?? 'optional') !== 'off'), () => {});
  }, [classId]);
  const startEmail = (on: boolean) => {
    setByEmail(on);
    if (on && !body) {
      setBody({ type: 'doc', content: [{ type: 'paragraph', content: text.trim() ? [{ type: 'text', text: text.trim() }] : [] }] });
      setBodyKey((k) => k + 1);
    }
  };
  const list = useAnnouncements(classId).filter((a) => a.to === 'all' || (Array.isArray(a.to) && a.to.length));
  const laterAt = scheduled && later ? new Date(later).getTime() : 0;
  const toLocal = (ms: number) => new Date(ms).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  const nameOf = (id: string) => roster.find((r) => r.id === id)?.name.split(' ')[0] ?? 'A learner';
  const okLink = !link.trim() || /^https:\/\//.test(link.trim());

  async function send() {
    if ((!text.trim() && !(byEmail && body && plainOf(body).trim())) || !okLink || (scheduled && laterAt <= serverNow()) || (scheduled && !later)) return;
    setBusy(true);
    try {
      setErr('');
      const mail = byEmail && body ? { email: { subject: subject.trim() || suggestedEmailSubject(text), content: body, byUid: user?.uid ?? '', byName: user?.displayName || 'Your teacher' } } : {};
      const sent = await postAnnouncement(classId, { ...mail, text: text.trim() || plainOf(body).slice(0, 400), ...(link.trim() ? { link: link.trim() } : {}), to: all ? 'all' : picked, chime: withChime, pinned, ...(laterAt > serverNow() ? { sendAt: laterAt } : live ? { inLesson: true } : {}), byName: (user?.displayName || 'Teacher').split(' ')[0] }, (e) => {
        console.error(e);
        void tell('We couldn’t send your announcement. Check your connection, then write it again.');
      });
      if (laterAt > serverNow()) showUndo('When to send the announcement ' + toLocal(laterAt) + '.', () => cancelScheduled(classId, sent.id));
      else if (!navigator.onLine) showUndo('You’re offline. Your announcement will be sent when you’re back online.', () => retract(classId, sent.id));
      else showUndo('Sent to ' + (all ? 'the whole class' : picked.length === 1 ? nameOf(picked[0]) : picked.length + ' learners') + '.', () => retract(classId, sent.id));
      onClose();
    } catch (e) {
      console.error(e);
      setErr('We couldn’t send the announcement. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  const people = all ? roster.length : picked.length, them = all ? 'the whole class' : picked.length === 1 ? nameOf(picked[0]) : `${picked.length} learners`;
  const ready = (!!text.trim() || !!(byEmail && body && plainOf(body).trim())) && okLink && (all || !!picked.length) && (!scheduled || laterAt > serverNow());
  const say = scheduled && later && laterAt <= serverNow() ? 'Choose a time in the future.' : !okLink ? 'The link must start with https://' : '';
  const teacher = user?.displayName || 'Your teacher';
  return (
    <Window steady title="Tell your class" label="Tell your class" size="md" className="ann-dialog"
      onClose={() => void closeUnlessTyped(!!(text.trim() || link.trim() || (byEmail && (subject.trim() || plainOf(body).trim()))), onClose)}
      note={err || say ? <span className="error" role="alert">{err || say}</span> : undefined}
      actions={<>
        <button type="button" className="btn" onClick={() => void closeUnlessTyped(!!(text.trim() || link.trim() || (byEmail && (subject.trim() || plainOf(body).trim()))), onClose)}>Cancel</button>
        <button type="button" className="btn primary" disabled={!ready || busy} onClick={() => void send()}>
          {laterAt > serverNow() ? `Send ${toLocal(laterAt)}` : people ? `Send to ${them}` : 'Send'}
        </button>
      </>}>
      <div className="an-card">
        <Avatar k={user?.uid ?? ''} name={teacher} size={36} />
        <div>
          <b>{teacher}</b>
          <textarea aria-label="Announcement" value={text} maxLength={400} autoFocus placeholder="What would you like to tell them?" onChange={(e) => setText(e.target.value)} />
          {link.trim() && okLink && <span className="an-link"><UiIcon name="link" size={14} />{link.trim().replace(/^https:\/\//, '')}</span>}
        </div>
      </div>
      {live && !text.trim() && <div className="an-quick" role="group" aria-label="Quick announcements">
        {['Please open the next task.', 'Work with a partner.', 'You have two minutes left.', 'Let’s come back together.'].map((q) => <button type="button" key={q} onClick={() => setText(q)}>{q}</button>)}
      </div>}
      <div className="an-row">
        <span className="wn-field-label">To</span>
        <span className="seg" role="radiogroup" aria-label="Send to">
          <button type="button" role="radio" aria-checked={all} className={all ? 'on' : ''} onClick={() => setAll(true)}>The whole class</button>
          <button type="button" role="radio" aria-checked={!all} className={!all ? 'on' : ''} onClick={() => setAll(false)}>Some learners</button>
        </span>
        {!all && <div className="an-people">
          {roster.map((r) => <button type="button" key={r.id} aria-pressed={picked.includes(r.id)} onClick={() => setPicked((p) => (p.includes(r.id) ? p.filter((x) => x !== r.id) : [...p, r.id]))}><Avatar k={r.id} name={r.name} size={24} />{r.name}</button>)}
        </div>}
      </div>
      <div className="an-row">
        <span className="wn-field-label">When</span>
        <span className="seg" role="radiogroup" aria-label="When to send">
          <button type="button" role="radio" aria-checked={!scheduled} className={!scheduled ? 'on' : ''} onClick={() => setScheduled(false)}>Now</button>
          <button type="button" role="radio" aria-checked={scheduled} className={scheduled ? 'on' : ''} onClick={() => setScheduled(true)}>Later</button>
        </span>
        {scheduled && <DateTimeField label="Send at" value={later} onChange={setLater} next={next} />}
      </div>
      <button type="button" className="nc-more" aria-expanded={more} onClick={() => setMore(!more)}>
        <UiIcon name="next" size={16} />
        <span><b>More choices</b><small>{[withChime && 'Plays a soft sound', pinned && 'at the top of the class page', byEmail && 'also sent by email', link.trim() && 'has a link'].filter(Boolean).join(', ') || 'Add a link, send an email too, or pin the announcement to the top of the class page.'}</small></span>
      </button>
      {more && <div className="an-more">
        <label className="field"><span>Link</span><input type="url" aria-label="Link (optional)" inputMode="url" autoComplete="off" autoCapitalize="off" value={link} placeholder="https://" onChange={(e) => setLink(e.target.value)} /></label>
        <label className="switch-row"><span>Play a soft sound</span><input type="checkbox" role="switch" checked={withChime} onChange={(e) => setWithChime(e.target.checked)} /></label>
        <label className="switch-row"><span>Pin to the top of the class page<small>The announcement stays there until you remove it.</small></span><input type="checkbox" role="switch" checked={pinned} onChange={(e) => setPinned(e.target.checked)} /></label>
        {emailOk && <label className="switch-row"><span>Also send by email<small>To learners who added an email address. You’ll get their replies in Messages.</small></span><input type="checkbox" role="switch" checked={byEmail} onChange={(e) => startEmail(e.target.checked)} /></label>}
        {byEmail && body && <div className="ann-email">
          <input className="ann-link-input" value={subject} placeholder={'Subject: ' + suggestedEmailSubject(text)} onChange={(e) => setSubject(e.target.value)} aria-label="Email subject" />
          <div className="chat-editor ann-email-editor"><TaskEditor key={bodyKey} content={body} onChange={setBody} handles={false} compact textOnly classId={classId} placeholder="Write the email here." /></div>
        </div>}
      </div>}
      {list.length > 0 && <section className="an-past" aria-label="Earlier announcements">
        <h3>Earlier</h3>
        {list.map((a) => {
          const targets = a.to === 'all' ? roster.map((r) => r.id) : (a.to as string[]), waits = (a.sendAt ?? 0) > serverNow();
          const notYet = targets.filter((id) => !(a.acks?.[id] && a.acks[id] >= (a.remindAt ?? 0))), read = targets.length - notYet.length;
          return <div key={a.id} className="an-past-row" data-menu-row>
            <span>
              <b>{a.text}</b>
              <small>{waits ? <em>Sending {toLocal(a.sendAt)}</em> : <>{toLocal(a.sendAt ?? a.at?.toMillis?.() ?? serverNow())} · {notYet.length === 0 ? 'Everyone has read it' : `${read} of ${targets.length} have read it`}</>}{a.pinned && ' · pinned to the top of the class page'}</small>
            </span>
            {waits ? <button type="button" className="btn" onClick={() => cancelScheduled(classId, a.id)}>Cancel sending</button>
              : <MoreButton label={`More for “${a.text.slice(0, 40)}”`} items={() => [
                ...(notYet.length ? [{ label: notYet.length === targets.length ? 'Remind everyone' : `Remind ${notYet.length === 1 ? nameOf(notYet[0]) : `the ${notYet.length} who haven’t read it`}`, onClick: () => void remind(classId, a.id, live) }] : []),
                { label: a.pinned ? 'Unpin from the class page' : 'Pin to the class page', onClick: () => void pinAnnouncement(classId, a.id, !a.pinned) },
                { label: 'Withdraw the announcement', danger: true, onClick: () => void retract(classId, a.id) },
              ]} />}
          </div>;
        })}
      </section>}
    </Window>
  );
}
