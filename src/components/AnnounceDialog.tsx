import { useEffect, useState } from 'react';
import { closeUnlessTyped, onBackdrop } from '../lib/ask';
import { doc, getDoc } from 'firebase/firestore';
import type { JSONContent } from '@tiptap/react';
import { db } from '../lib/firebase';
import { TaskEditor } from '../editor/TaskEditor';
import { plainOf } from '../lib/chat';
import { cancelScheduled, pinAnnouncement, postAnnouncement, remind, retract, useAnnouncements } from '../lib/announce';
import { useAuth } from '../lib/auth';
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
export function AnnounceDialog({ classId, roster, onClose }: { classId: string; roster: { id: string; name: string }[]; onClose: () => void }) {
  const [text, setText] = useState('');
  const [link, setLink] = useState('');
  const [all, setAll] = useState(true);
  const [picked, setPicked] = useState<string[]>([]);
  const [withChime, setWithChime] = useState(true);
  const [pinned, setPinned] = useState(false);
  const [later, setLater] = useState('');
  const [scheduled, setScheduled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState('');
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
  const toLocal = (ms: number) => new Date(ms).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  const nameOf = (id: string) => roster.find((r) => r.id === id)?.name.split(' ')[0] ?? 'A learner';
  const okLink = !link.trim() || /^https:\/\//.test(link.trim());

  async function send() {
    if ((!text.trim() && !(byEmail && body && plainOf(body).trim())) || !okLink || (scheduled && laterAt <= Date.now()) || (scheduled && !later)) return;
    setBusy(true);
    try {
      setErr('');
      const mail = byEmail && body ? { email: { subject: subject.trim() || suggestedEmailSubject(text), content: body, byUid: user?.uid ?? '', byName: user?.displayName || 'Your teacher' } } : {};
      await postAnnouncement(classId, { ...mail, text: text.trim() || plainOf(body).slice(0, 400), ...(link.trim() ? { link: link.trim() } : {}), to: all ? 'all' : picked, chime: withChime, pinned, ...(laterAt > Date.now() ? { sendAt: laterAt } : {}), byName: (user?.displayName || 'Teacher').split(' ')[0] });
      setText('');
      setLink('');
      setByEmail(false);
      setBody(null);
      setSubject('');
      setLater('');
      setScheduled(false);
      setPinned(false);
      setDone(laterAt > Date.now() ? 'Scheduled. It goes out at ' + toLocal(laterAt) + '.' : 'Sent to ' + (all ? 'the whole class' : picked.length + (picked.length === 1 ? ' learner' : ' learners')) + '.');
      window.setTimeout(() => setDone(''), 4000);
    } catch (e) {
      console.error(e);
      setErr('We couldn’t send the announcement. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="scrim" {...onBackdrop(() => void closeUnlessTyped(!!(text.trim() || link.trim()), onClose))}>
      <div className="dialog ann-dialog" role="dialog" aria-label="Announcement" onClick={(e) => e.stopPropagation()}>
        <h2 style={{ margin: 0 }}>Announcement</h2>
        <div className="ann-layout"><div className="ann-composer">
        <div className="ann-quick" role="group" aria-label="Quick announcements">{['Please open the next task.','Work with a partner.','You have two minutes left.','Let’s come back together.'].map(phrase => <button type="button" className="btn small-btn" key={phrase} disabled={busy} onClick={() => setText(phrase)}>{phrase}</button>)}</div>
        <textarea className="ann-input" aria-label="Announcement" value={text} maxLength={400} autoFocus placeholder="For example: Please open Task 4 and work in pairs." onChange={(e) => setText(e.target.value)} />
        <input className="ann-link-input" aria-label="Link (optional)" type="url" inputMode="url" autoComplete="off" autoCapitalize="off" value={link} placeholder="Link (optional), https://…" onChange={(e) => setLink(e.target.value)} />
        {!okLink && <span className="error">The link must start with https://</span>}
        <div className="ann-to">
          <span className="seg small-seg" role="radiogroup" aria-label="Send to">
            <button type="button" role="radio" aria-checked={all} className={all ? 'on' : ''} onClick={() => setAll(true)}>
              Whole class
            </button>
            <button type="button" role="radio" aria-checked={!all} className={!all ? 'on' : ''} onClick={() => setAll(false)}>
              Some learners
            </button>
          </span>
          <label className="pop-check">
            <input type="checkbox" checked={withChime} onChange={() => setWithChime((v) => !v)} />
            Soft chime
          </label>
        </div>
        <div className="ann-to">
          <label className="pop-check" title="Pinned announcements stay at the top of the class home screen, for example a homework reminder or a schedule change">
            <input type="checkbox" checked={pinned} onChange={() => setPinned((v) => !v)} />
            Pin to the class home
          </label>
          <span className="seg small-seg" role="radiogroup" aria-label="When to send"><button type="button" role="radio" aria-checked={!scheduled} className={!scheduled ? 'on' : ''} onClick={() => setScheduled(false)}>Now</button><button type="button" role="radio" aria-checked={scheduled} className={scheduled ? 'on' : ''} onClick={() => setScheduled(true)}>Later</button></span>
          {scheduled && <label className="pop-check" style={{gap:6}}>Send at<input type="datetime-local" value={later} onChange={event => setLater(event.target.value)} aria-label="Send at" style={{fontSize:13}}/></label>}

        </div>
        {emailOk && (
          <label className="pop-check ann-email-toggle">
            <input type="checkbox" checked={byEmail} onChange={(e) => startEmail(e.target.checked)} />
            Also send it by email
            <span className="hint"> · to learners who added an email. Their replies come to you in Messages.</span>
          </label>
        )}
        {byEmail && body && (
          <div className="ann-email">
            <input className="ann-link-input" value={subject} placeholder={'Subject: ' + suggestedEmailSubject(text)} onChange={(e) => setSubject(e.target.value)} aria-label="Email subject" />
            <div className="chat-editor ann-email-editor">
              <TaskEditor key={bodyKey} content={body} onChange={setBody} handles={false} compact textOnly classId={classId} placeholder="The email. Use the tools for bold, lists, word stress, IPA and more." />
            </div>
          </div>
        )}
        {!all && (
          <div className="ann-people">
            {roster.map((r) => (
              <label key={r.id} className={'ann-person' + (picked.includes(r.id) ? ' on' : '')}>
                <input type="checkbox" checked={picked.includes(r.id)} onChange={() => setPicked((p) => (p.includes(r.id) ? p.filter((x) => x !== r.id) : [...p, r.id]))} />
                {r.name}
              </label>
            ))}
          </div>
        )}
        </div><aside className="ann-preview" aria-label="Learner preview"><span className="eyebrow">Learner preview</span><div className="ann-preview-card">{pinned && <span className="ann-pin">Pinned</span>}<strong>{(user?.displayName || 'Your teacher').split(' ')[0]}</strong><p>{text.trim() || 'Your announcement appears here.'}</p>{link.trim() && okLink && <span className="ann-preview-link">{link.trim()}</span>}</div><p className="hint">{all ? 'Whole class' : `${picked.length} selected ${picked.length === 1 ? 'learner' : 'learners'}`} · {scheduled ? laterAt > Date.now() ? toLocal(laterAt) : 'Choose a future time' : 'Send now'}{withChime ? ' · Soft chime' : ''}</p></aside></div>
        {scheduled && later && laterAt <= Date.now() && <span className="error">Choose a time in the future.</span>}
        {err && <span className="error" role="alert">{err}</span>}
        <span style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', alignItems: 'center' }}>
          {done && <span className="ann-done" role="status">{done}</span>}
          <button className="btn" onClick={onClose}>
            Close
          </button>
          <button className="btn primary" disabled={(!text.trim() && !(byEmail && body && plainOf(body).trim())) || !okLink || busy || (!all && !picked.length) || (scheduled && (!later || laterAt <= Date.now()))} onClick={send}>
            {laterAt > Date.now() ? `Send ${toLocal(laterAt)}` : 'Send'}
          </button>
        </span>
        {list.length > 0 && (
          <div className="ann-history">
            <span className="eyebrow">Board · all announcements</span>
            {list.map((a) => {
              const targets = a.to === 'all' ? roster.map((r) => r.id) : (a.to as string[]);
              const read = targets.filter((id) => a.acks?.[id] && (a.acks[id] >= (a.remindAt ?? 0)));
              const notYet = targets.filter((id) => !read.includes(id));
              const scheduled = (a.sendAt ?? 0) > Date.now();
              return (
                <div key={a.id} className={'ann-row' + (a.pinned ? ' pinned' : '')}>
                  <span className="ann-row-text">
                    {a.pinned && <span className="ann-pin">Pinned</span>}
                    {a.text}
                  </span>
                  <span className="hint">
                    {scheduled ? `Goes out ${toLocal(a.sendAt)}` : `${toLocal(a.sendAt ?? a.at?.toMillis?.() ?? Date.now())} · ${read.length} of ${targets.length} got it${notYet.length > 0 && notYet.length <= 6 ? ` · waiting for ${notYet.map(nameOf).join(', ')}` : ''}`}
                  </span>
                  <span className="ann-row-acts">
                    <button type="button" className="btn link small" onClick={() => pinAnnouncement(classId, a.id, !a.pinned)}>
                      {a.pinned ? 'Unpin' : 'Pin'}
                    </button>
                    {scheduled && (
                      <button type="button" className="btn link small" onClick={() => cancelScheduled(classId, a.id)}>
                        Cancel
                      </button>
                    )}
                    {!scheduled && notYet.length > 0 && (
                      <button type="button" className="btn link small" onClick={() => remind(classId, a.id)}>
                        Remind
                      </button>
                    )}
                    <button type="button" className="btn link small" onClick={() => retract(classId, a.id)}>
                      Take back
                    </button>
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
