import { usePhone } from '../lib/useMedia';
import { openReport } from './ReportWindow';
import { apart, picked, picksSent } from '../lib/tagPicks';
import { usePicks } from '../lib/usePicks';
import { whyRefused } from '../lib/safety';
import { usePhone } from '../lib/useMedia';
import { UiIcon } from './UiIcon';
import { NSelect } from './Select';
import { useDraft } from '../lib/drafts';
import { ask, tell as sayIt } from '../lib/ask';
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useDismiss } from '../lib/useDismiss';
import { Link } from 'react-router-dom';
import type { ClassDoc } from '../lib/classes';
import { collection, getDocs, orderBy, query } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { tasksCol } from '../lib/tasks';
import { DEFAULT_CODES, useAnnotations } from '../lib/annotations';
import { TAGGED_THERE, notify, repliedIn } from '../lib/notices';
import {
  approvePost,
  canPost,
  canReplyTo,
  cannotAdd,
  noPostWords,
  canStart,
  clearReports,
  deletePost,
  deleteThread,
  discussionSettings,
  editPost,
  editThread,
  findMentions,
  isUnread,
  markSeen,
  muteLearner,
  whoToTell,
  nameToShow,
  react,
  readSeen,
  reply,
  saveDiscussionSettings,
  setPost,
  startThread,
  usePosts,
  useThread,
  useThreads,
  writer,
  REACTIONS,
  type Me,
  type Post,
  type Reactions,
  type Thread,
} from '../lib/discussion';
import { AnnotationLayer } from './AnnotationLayer';
import { Avatar, PersonFace } from './avatars';
import { MoreButton } from './MoreButton';
import type { MenuItem } from './ContextMenu';
import { Window } from './Window';
import { DiscussionFields } from './ClassTalk';
import { useOrgShown } from '../lib/classRules';
import './class-page.css';
import './files-bar.css';
import { useLearnerAvatars } from '../lib/avatars';
import { MentionTag } from '../editor/Mention';

type Person = { uid: string; name: string; learnerId?: string };
const ago = (ms: number) => {
  const d = Date.now() - ms;
  if (d < 60000) return 'just now';
  if (d < 3600000) return `${Math.floor(d / 60000)} min ago`;
  if (d < 86400000) return `${Math.floor(d / 3600000)} h ago`;
  return new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
};
// Who wrote it, as the reader would say it.
const countOf = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const IMG = /\.(png|jpe?g|gif|webp|svg)(\?.*)?$/i;

// Plain text with links, pictures by URL and @mentions.
/** `tagged`: who it is for, kept with the post. One from before that means everyone with the name. */
export function PostBody({ text, people, me, tagged }: { text: string; people: Person[]; me?: string; tagged?: string[] }) {
  const mine = people.find((p) => p.uid === me), forMe = !tagged?.length || tagged.includes(me ?? '') || (!!mine?.learnerId && tagged.includes('l_' + mine.learnerId));
  const parts = text.split(/(https?:\/\/[^\s<>"']+|@[\p{L}][\p{L}']*)/gu);
  const nodes: ReactNode[] = [];
  parts.forEach((p, i) => {
    if (/^https?:\/\//.test(p)) {
      const clean = p.replace(/[.,;:!?)]+$/, '');
      const tail = p.slice(clean.length);
      nodes.push(
        IMG.test(clean) ? (
          <a key={i} href={clean} target="_blank" rel="noopener noreferrer" className="post-img-link">
            <img src={clean} alt="" loading="lazy" referrerPolicy="no-referrer" />
          </a>
        ) : (
          <a key={i} href={clean} target="_blank" rel="noopener noreferrer">
            {clean.replace(/^https?:\/\//, '').slice(0, 60)}
          </a>
        ),
        tail,
      );
    } else if (p.startsWith('@')) {
      const uids = findMentions(p, people);
      nodes.push(uids.length ? <MentionTag key={i} label={p.slice(1)} me={!!me && forMe && uids.includes(me)} /> : p);
    } else nodes.push(p);
  });
  return <>{nodes.map((n, i) => <Fragment key={i}>{n}</Fragment>)}</>;
}

function ReactionBar({ reactions = {}, me, onToggle, small }: { reactions?: Reactions; me: string; onToggle?: (emoji: string, on: boolean) => void; small?: boolean }) {
  const [open, setOpen] = useState(false);
  const addRef = useDismiss<HTMLSpanElement>(open, () => setOpen(false));
  const used = Object.entries(reactions).filter(([, u]) => u.length);
  return (
    <span className={'rx' + (small ? ' small' : '')}>
      {used.map(([e, u]) => (
        <button key={e} type="button" className={'rx-chip' + (u.includes(me) ? ' on' : '')} disabled={!onToggle} onClick={() => onToggle?.(e, !u.includes(me))} aria-pressed={u.includes(me)} title={`${u.length}`}>
          {e} {u.length}
        </button>
      ))}
      {onToggle && <span className="rx-add" ref={addRef}>
        <button type="button" className="rx-chip rx-plus" aria-label="Add a reaction" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          <UiIcon name="react" size={16} />
        </button>
        {open && (
          <span className="rx-pick">
            {REACTIONS.map((e) => (
              <button key={e} type="button" onClick={() => (onToggle(e, !(reactions[e] ?? []).includes(me)), setOpen(false))}>
                {e}
              </button>
            ))}
          </span>
        )}
      </span>}
    </span>
  );
}

// A box for writing a post, with @mention suggestions.
function Composer({ foot, check, from, onTyped, label, people, placeholder, onSend, busy, autoFocus, submitLabel = 'Post', onCancel, initial = '', draftKey = null }: { /** On a phone, along the bottom of a discussion: one line that grows, with its button beside it. */ foot?: boolean; /** What stops these words from being posted, or ''. */ check?: (text: string) => string; /** The window's own buttons send and close: `from` is given what sends, `onTyped` whether there is anything to send. */ from?: { current: (() => void) | null }; onTyped?: (some: boolean) => void; label?: string; draftKey?: string | null; people: Person[]; placeholder: string; onSend: (text: string, mentions: string[]) => Promise<void> | void; busy?: boolean; autoFocus?: boolean; submitLabel?: string; onCancel?: () => void; initial?: string }) {
  // What is being written stays until it is posted, also when the page is left.
  const [text, setText] = useDraft(draftKey, initial);
  usePicks(text, !draftKey);
  const [sug, setSug] = useState<Person[]>([]);
  const ta = useRef<HTMLTextAreaElement>(null);
  const [stop, setStop] = useState('');
  const onChange = (v: string) => {
    setText(v);
    setStop('');
    const m = /@([\p{L}']{0,20})$/u.exec(v.slice(0, ta.current?.selectionStart ?? v.length));
    setSug(m ? people.filter((p) => p.name.toLowerCase().startsWith(m[1].toLowerCase())).slice(0, 6) : []);
  };
  const pick = (p: Person) => {
    const pos = ta.current?.selectionStart ?? text.length;
    picked(p.name.split(' ')[0], p.uid);
    const before = text.slice(0, pos).replace(/@([\p{L}']{0,20})$/u, '@' + p.name.split(' ')[0] + ' ');
    setText(before + text.slice(pos));
    setSug([]);
    ta.current?.focus();
  };
  const send = async () => {
    if (!text.trim()) return;
    const no = check?.(text) ?? '';
    setStop(no);
    if (no) return;
    try {
      await onSend(text, findMentions(text, people));
      picksSent(text);
      setText('');
    } catch (e) {
      console.error(e);
      void sayIt((await whyRefused(e, text)) ?? 'We couldn’t post that just now. Check your connection and try again. Your words are still here.');
    }
  };
  if (from) from.current = () => void send();
  const some = !!text.trim();
  useEffect(() => onTyped?.(some), [some]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className={'composer' + (foot ? ' is-foot' : '')}>
      {label && <span className="composer-label">{label}</span>}
      <textarea aria-label={label ?? placeholder} ref={ta} value={text} rows={foot ? 1 : 3} placeholder={placeholder} autoFocus={autoFocus} onChange={(e) => onChange(e.target.value)} enterKeyHint="send" onKeyDown={(e) => {
          // Enter posts, Shift+Enter makes a new line, as in Messages; with names suggested, Enter picks the first.
          if (e.key !== 'Enter' || e.shiftKey) return;
          e.preventDefault();
          if (sug.length && !(e.metaKey || e.ctrlKey)) return pick(sug[0]);
          void send();
        }} />
      {sug.length > 0 && (
        <span className="mention-sug">
          {sug.map((p) => (
            <button key={p.uid} type="button" onClick={() => pick(p)}>
              {p.learnerId && <PersonFace id={p.learnerId} name={p.name} size={20} />}@{p.name}{apart(p, people) && <small>{apart(p, people)}</small>}
            </button>
          ))}
        </span>
      )}
      {stop && <span className="error" role="alert">{stop}</span>}
      <span className="composer-foot">
        {!foot && <span className="hint">Type @ to mention someone.{check?.('https://example.com/a.png') ? '' : ' A link to a picture shows the picture.'}</span>}
        {!from && <span className="composer-acts">
          {onCancel && (
            <button type="button" className="btn" onClick={onCancel}>
              Cancel
            </button>
          )}
          <button type="button" className="btn primary" disabled={!text.trim() || busy} onClick={() => void send()}>
            {submitLabel}
          </button>
        </span>}
      </span>
    </div>
  );
}

// The list of threads.
// A prompt can be about one task: pick the lesson, then the task. Learners get a link to it.
function TaskLinkPicker({ classId, value, onChange }: { classId: string; value: Thread['link']; onChange: (l: Thread['link']) => void }) {
  const [items, setItems] = useState<{ id: string; title: string; type?: string; order?: number }[] | null>(null);
  const [tasks, setTasks] = useState<{ id: string; title: string }[]>([]);
  useEffect(() => {
    getDocs(collection(db, 'classes', classId, 'items'))
      .then((s) => setItems(s.docs.map((d) => ({ id: d.id, ...(d.data() as { title: string; type?: string; order?: number }) })).sort((a, b) => (a.order ?? 0) - (b.order ?? 0))))
      .catch(() => setItems([]));
  }, [classId]);
  useEffect(() => {
    if (!value?.itemId) return setTasks([]);
    getDocs(query(tasksCol(classId, value.itemId), orderBy('order')))
      .then((s) => setTasks(s.docs.map((d) => ({ id: d.id, ...(d.data() as { title: string; kind?: string }) })).filter((t) => (t as { kind?: string }).kind !== 'section')))
      .catch(() => setTasks([]));
  }, [classId, value?.itemId]);
  const item = items?.find((i) => i.id === value?.itemId);
  return (
    <div className="disc-link">
      <span className="hint">About a task (optional)</span>
      <NSelect value={value?.itemId ?? ''} aria-label="Lesson" onChange={(e) => { const it = items?.find((i) => i.id === e.target.value); onChange(it ? { itemId: it.id, title: it.title } : null); }}>
        <option value="">No lesson</option>
        {(items ?? []).map((i) => (
          <option key={i.id} value={i.id}>
            {i.title}
          </option>
        ))}
      </NSelect>
      {value?.itemId && (
        <NSelect value={value.taskId ?? ''} aria-label="Task" onChange={(e) => { const t = tasks.find((x) => x.id === e.target.value); onChange(t ? { itemId: value.itemId, taskId: t.id, title: t.title } : { itemId: value.itemId, title: item?.title ?? value.title }); }}>
          <option value="">The whole lesson</option>
          {tasks.map((t, n) => (
            <option key={t.id} value={t.id}>
              {n + 1}. {t.title}
            </option>
          ))}
        </NSelect>
      )}
    </div>
  );
}

export function DiscussionBoard({ c, me, people, open, onOpen, threadLink }: { c: ClassDoc; me: Me; people: Person[]; open?: string | null; onOpen: (tid: string | null) => void; threadLink?: (tid: string) => string }) {
  const threads = useThreads(c.id, me);
  const [seen, setSeen] = useState(() => readSeen(c.id));
  const [starting, setStarting] = useState(false);
  const [title, setTitle] = useState('');
  const [link, setLink] = useState<Thread['link']>(null);
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState<'all' | 'mine' | 'review'>('all');
  const [settings, setSettings] = useState(false);
  const post = useRef<(() => void) | null>(null);
  const [typed, setTyped] = useState(false);
  const faces = useLearnerAvatars(c.id);
  const s = discussionSettings(c);
  const runs = me.teacher && !me.look;
  const visible = threads.filter((t) => me.teacher || ((!t.hidden || t.by === me.uid) && (t.approved || t.by === me.uid)));
  const toReview = (t: Thread) => !t.approved || Object.keys(t.reported ?? {}).length > 0;
  const pending = me.teacher ? threads.filter(toReview).length : 0;
  const shown = visible.filter((t) => (filter === 'mine' ? t.by === me.uid : filter === 'review' && pending ? toReview(t) : true));
  useEffect(() => {
    if (open) {
      markSeen(c.id, open);
      setSeen(readSeen(c.id));
    }
  }, [open, c.id]);
  if (open) {
    const t = threads.find((x) => x.id === open);
    return <ThreadView c={c} me={me} people={people} tid={open} thread={t} onBack={() => onOpen(null)} />;
  }
  const start = async (body: string, mentions: string[]) => {
    setBusy(true);
    try {
      const tid = await startThread(c.id, c, me, { title: title.trim() || body.trim().slice(0, 60), body, mentions, link });
      for (const w of whoToTell(mentions, me, people, c, !me.teacher && s.approval ? 'waits' : 'now')) notify(c.id, { to: w.to, fromName: w.fromName, fromUid: me.uid, what: TAGGED_THERE, text: body.slice(0, 120), itemId: 'disc', taskId: tid }).catch(() => {});
      setTitle('');
      setLink(null);
      setStarting(false);
      onOpen(tid);
    } finally {
      setBusy(false);
    }
  };
  // A learner with nothing to read yet: what to do, and the button for it, in one place.
  return (
    <div className="disc">
      <div className="cw-head disc-head">
        <h2>Discussion</h2>
        <span className="lr-tools">
          {(visible.some((t) => t.by === me.uid) || pending > 0) && (
            <span className="seg disc-filters" role="tablist" aria-label="Show">
              {(['all', 'mine', ...(pending ? ['review' as const] : [])] as const).map((f) => (
                <button key={f} type="button" role="tab" aria-selected={filter === f} className={filter === f ? 'on' : ''} onClick={() => setFilter(f)}>
                  {f === 'all' ? 'All' : f === 'mine' ? 'Mine' : <>To check<b className="rp-n">{pending}</b></>}
                </button>
              ))}
            </span>
          )}
          {runs && <button type="button" className="icon-btn lr-btn" aria-label="Discussion settings" data-tip="Discussion settings" onClick={() => setSettings(true)}><UiIcon name="settings" size={18} /></button>}
          {canStart(c, me) && <button type="button" className="btn primary" onClick={() => setStarting(true)}><UiIcon name="plus" size={16} /> Start a discussion</button>}
        </span>
      </div>
      {noPostWords(c, me) && <span className="hint">{noPostWords(c, me)}</span>}
      {starting && (
        <Window size="md" title="Start a discussion" onClose={() => setStarting(false)} className="disc-new" actions={<>
          <button type="button" className="btn" onClick={() => setStarting(false)}>Cancel</button>
          <button type="button" className="btn primary" disabled={!typed || busy} onClick={() => post.current?.()}>{busy ? 'Posting…' : 'Post'}</button>
        </>}>
          <label className="field">{me.teacher ? 'Question or topic' : 'Title'}
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="What’s the best meal you’ve ever had?" maxLength={140} autoFocus />
          </label>
          {me.teacher && <TaskLinkPicker classId={c.id} value={link} onChange={setLink} />}
          <Composer draftKey={`disc:${c.id}:new`} people={people} label={me.teacher ? 'What learners should do' : 'Your message'} placeholder={me.teacher ? 'Say where you were and who you were with.' : 'Write a few sentences.'} check={(x) => cannotAdd(c, me, `${title} ${x}`)} onSend={start} from={post} onTyped={setTyped} busy={busy} />
          {!me.teacher && s.approval && <p className="hint">Your teacher reads your post first, then your classmates see it.</p>}
        </Window>
      )}
      {settings && (
        <Window size="md" title="Discussion settings" onClose={() => setSettings(false)} actions={<button type="button" className="btn primary" onClick={() => setSettings(false)}>Done</button>}>
          <DiscussionSettingsPanel c={c} people={people} />
        </Window>
      )}
      {!shown.length ? (
        <div className="af-empty">
          <UiIcon name="discuss" size={28} />
          {threads.length ? <strong>Nothing here yet</strong> : <>
            <strong>No discussions yet</strong>
            <span className="hint">{runs ? 'Ask a question and your learners’ answers appear here. Your question can be about a task in one of your lessons.' : canStart(c, me) ? 'Start a discussion, or wait for your teacher to start one.' : 'When your teacher starts a discussion, you’ll see it here.'}</span>
          </>}
        </div>
      ) : (
        <ul className="cw-topic disc-list">
          {shown.map((t) => {
            const unread = isUnread(t, seen) && t.by !== me.uid;
            const inner = (
              <>
                <Avatar k={t.teacher ? faces.teacher : faces.byLearner[t.learnerId ?? '']} name={nameToShow(t, me, c)} size={40} />
                <span className="disc-row-main">
                  <span className="disc-title">{t.title}{unread && <span className="disc-dot" aria-label="New" />}</span>
                  <span className="disc-line">{t.body}</span>
                  <span className="disc-meta">
                    {t.pinned && <><UiIcon name="pin" size={14} /> Pinned · </>}{writer(t, me, c)}{t.link ? ` · about “${t.link.title}”` : ''}
                  </span>
                </span>
                <span className="disc-tags">
                  {!t.approved && <span className="cw-note wait">{runs ? 'Read and approve' : me.teacher ? 'Waits for approval' : 'Your teacher is reading it'}</span>}
                  {Object.keys(t.reported ?? {}).length > 0 && me.teacher && <span className="cw-note wait">Reported</span>}
                  {t.locked && <span className="cw-note">Closed</span>}
                  {t.hidden && me.teacher && <span className="cw-note">Hidden</span>}
                </span>
                <span className="disc-count"><b>{t.replyCount ? countOf(t.replyCount, 'reply', 'replies') : 'No replies yet'}</b><span>{ago(t.replyCount ? t.lastAt : t.at)}</span></span>
              </>
            );
            return (
              <li key={t.id} className={'disc-row' + (unread ? ' unread' : '') + (t.pinned ? ' pinned' : '')}>
                {threadLink ? (
                  <Link to={threadLink(t.id)}>
                    {inner}
                  </Link>
                ) : (
                  <button type="button" onClick={() => onOpen(t.id)}>
                    {inner}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

// One thread with its replies.
export function ThreadView({ c, me, people, tid, thread, onBack }: { c: ClassDoc; me: Me; people: Person[]; tid: string; thread?: Thread; onBack: () => void }) {
  const live = useThread(c.id, tid), phone = usePhone() && !me.teacher; // a learner’s phone has the way back in the bar
  const t = live ?? thread;
  const posts = usePosts(c.id, tid, me);
  const anns = useAnnotations(c.id, 'disc:' + tid, { teacher: me.teacher, uid: me.uid });
  const faces = useLearnerAvatars(c.id);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  // Changing a reply starts with the people it was already for.
  const tagAgain = (p: Post) => people.forEach((x) => { if (p.mentions?.includes(x.uid)) for (const w of [x.name, x.name.split(' ')[0]]) if (p.body.toLowerCase().includes('@' + w.toLowerCase())) picked(w, x.uid); });
  const [feedbackFor, setFeedbackFor] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const s = discussionSettings(c), phone = usePhone();
  useEffect(() => {
    if (t) markSeen(c.id, tid);
  }, [t?.lastAt, c.id, tid]); // eslint-disable-line react-hooks/exhaustive-deps
  const peopleWithTeacher = useMemo(() => people, [people]);
  if (live === null || (t?.hidden && !me.teacher && t.by !== me.uid)) return <p className="hint">We couldn’t find this discussion. It may have been deleted.</p>;
  if (!t) return <p className="hint">Loading…</p>;
  const runs = me.teacher && !me.look; // a colleague who can only look has none of the teacher's tools
  const canReply = canReplyTo(c, me, t);
  const visiblePosts = posts.filter((p) => me.teacher || ((!p.hidden || p.by === me.uid) && (p.approved || p.by === me.uid)));
  // The people mentioned in a reply, and whoever started the discussion.
  const tell = (text: string, mentions: string[], from: Me, when: 'now' | 'waits' | 'later') => {
    const known = people.some((p) => p.uid === t.by) ? people : [...people, { uid: t.by, name: t.byName, learnerId: t.teacher ? undefined : t.learnerId }];
    for (const w of whoToTell([...mentions, t.by], from, known, c, when)) notify(c.id, { to: w.to, fromName: w.fromName, fromUid: me.uid, what: mentions.includes(w.uid) ? TAGGED_THERE : repliedIn(t.title), text: text.slice(0, 120), itemId: 'disc', taskId: tid }).catch(() => {});
  };
  const approve = async (p: Post | null) => {
    const x = p ?? t, from: Me = { uid: x.by, name: x.byName, learnerId: x.learnerId, teacher: x.teacher };
    await (p ? approvePost(c.id, tid, p.id) : editThread(c.id, tid, { approved: true }));
    if (!p || !p.edited) tell(x.body, x.mentions ?? [], from, 'later');
  };
  const send = async (text: string, mentions: string[]) => {
    setBusy(true);
    try {
      await reply(c.id, c, me, tid, text, mentions);
      tell(text, mentions, me, !me.teacher && s.approval ? 'waits' : 'now');
      if (!me.teacher && s.approval) setMsg('Sent. The class will see your post when your teacher approves it.');
    } finally {
      setBusy(false);
    }
  };
  const learnerOf = (uid: string) => people.find((p) => p.uid === uid);
  const tools = (p: Post | null) => {
    const item = p ?? t;
    const own = item.by === me.uid;
    const reported = Object.keys(item.reported ?? {}).length;
    const id = p?.id ?? 'thread', person = learnerOf(item.by), first = item.byName.split(' ')[0];
    const remove = () => void ask(p ? 'Delete this reply? You can’t undo this.' : 'Delete the whole discussion? All the replies will be deleted too. You can’t undo this.', { ok: 'Delete', danger: true }).then((yes) => { if (yes) void (p ? deletePost(c.id, tid, p) : deleteThread(c.id, tid).then(onBack)); });
    const more: MenuItem[] = [
      ...(own && p && canPost(c, me) ? [{ label: 'Edit', icon: 'edit', onClick: () => (tagAgain(p), setEditing(p.id)) }] : []),
      ...(runs && !p ? [
        { label: t.pinned ? 'Unpin' : 'Pin to the top', icon: 'pin', onClick: () => void editThread(c.id, tid, { pinned: !t.pinned }) },
        { label: t.locked ? 'Open it for replies' : 'Close it to new replies', icon: t.locked ? 'unlock' : 'lock', onClick: () => void editThread(c.id, tid, { locked: !t.locked }) },
      ] : []),
      ...(runs ? [{ label: item.hidden ? 'Show to learners' : 'Hide from learners', icon: item.hidden ? 'eye' : 'hide', onClick: () => void (p ? setPost(c.id, tid, p.id, { hidden: !p.hidden }) : editThread(c.id, tid, { hidden: !t.hidden })) }] : []),
      ...(runs && reported ? [{ label: 'It’s fine. Clear the report', icon: 'check', onClick: () => void clearReports(c.id, tid, p?.id ?? null) }] : []),
      ...(runs && person?.learnerId && !item.teacher ? [{ label: s.muted.includes(person.learnerId) ? `Let ${first} post again` : `Stop ${first} posting`, icon: 'message', onClick: () => void muteLearner(c, person.learnerId!, !s.muted.includes(person.learnerId!)) }] : []),
      ...(!own ? [{ label: 'Report this post…', icon: 'flag', onClick: () => openReport({ of: { kind: 'post', classId: c.id, threadId: tid, ...(p ? { postId: p.id } : {}) }, name: writer(item, me, c), learner: !me.teacher, block: !item.teacher && item.learnerId ? { key: item.learnerId, name: writer(item, me, c) } : null }) }] : []),
      ...(runs || own ? ['sep' as const, { label: 'Delete', icon: 'trash', danger: true, onClick: remove }] : []),
    ] as MenuItem[];
    return (
      <span className="post-tools">
        {runs && !item.approved && <button type="button" className="btn small-btn primary" onClick={() => void approve(p)}>Approve</button>}
        {runs && !own && !item.teacher && (
          <button type="button" className={'btn small-btn' + (feedbackFor === id ? ' on' : '')} aria-pressed={feedbackFor === id} onClick={() => setFeedbackFor(feedbackFor === id ? null : id)}>
            {feedbackFor === id ? 'Done' : 'Correct the language'}
          </button>
        )}
        {more.length > 0 && <MoreButton label={p ? own ? 'More for your reply' : `More for ${writer(item, me, c)}’s reply` : 'More for this discussion'} items={() => more} />}
      </span>
    );
  };
  // One post, the first or a reply: who, when, the words, then what you can do with it.
  const card = (p: Post | null) => {
    const x = p ?? t, id = p?.id ?? 'thread';
    return (
      <article className={'post' + (p ? '' : ' op') + (x.hidden ? ' hidden-post' : '')} data-menu-row>
        <Avatar k={x.teacher ? faces.teacher : faces.byLearner[x.learnerId ?? '']} name={nameToShow(x, me, c)} size={p ? 32 : 40} />
        <div className="post-main">
          <header className="post-head">
            <span className="post-by">{writer(x, me, c)}</span>
            <span className="post-when">{ago(x.at)}{p?.edited ? ' · edited' : ''}</span>
            {!x.approved && <span className="cw-note wait">{x.by === me.uid ? 'Your teacher is reading it' : runs ? 'Only you can see this until you approve it' : 'Waits for approval'}</span>}
            {x.hidden && <span className="cw-note">Hidden from learners</span>}
            {me.teacher && Object.keys(x.reported ?? {}).length > 0 && <span className="cw-note wait">Reported</span>}
          </header>
          {!p && <h2 className="thread-title">{t.title}</h2>}
          {p && editing === p.id ? (
            <Composer check={(x) => cannotAdd(c, me, x)} people={people} placeholder="Your reply" initial={p.body} submitLabel="Save" onCancel={() => setEditing(null)} onSend={async (text, mentions) => (await editPost(c.id, c, me, tid, p, text, mentions), setEditing(null))} />
          ) : (
            <div className="post-text" data-bk={'post:' + (p ? p.id : 'op')}>
              <PostBody text={x.body} people={peopleWithTeacher} me={me.uid} tagged={x.mentions} />
            </div>
          )}
          {!p && t.link && (
            <Link className="disc-about" to={me.teacher ? `/class/${c.id}/lesson/${t.link.itemId}${t.link.taskId ? `?task=${t.link.taskId}` : ''}` : `/learn/${t.link.itemId}${t.link.taskId ? `?task=${t.link.taskId}` : ''}`}>
              <UiIcon name="link" size={16} /> {t.link.title}
            </Link>
          )}
          {feedbackFor === id && <p className="post-tip">Select words above to add a correction code or a private comment. Only {x.byName.split(' ')[0]} sees it.</p>}
          <footer className="post-foot">
            <ReactionBar reactions={x.reactions} me={me.uid} onToggle={me.look ? undefined : (e, on) => react(c.id, tid, p?.id ?? null, e, me.uid, on)} small={!!p} />
            {tools(p)}
          </footer>
        </div>
      </article>
    );
  };
  return (
    <div className="thread">
      {!phone && <button type="button" className="btn link ld-back" onClick={onBack}>
        <UiIcon name="prev" size={14} /> All discussions
      </button>}
      <div className="cw-topic thread-body" ref={bodyRef}>
        {card(null)}
        {visiblePosts.length > 0 && <p className="thread-count">{countOf(visiblePosts.length, 'reply', 'replies')}</p>}
        {visiblePosts.map((p) => <Fragment key={p.id}>{card(p)}</Fragment>)}
        <AnnotationLayer container={bodyRef} annotations={anns} classId={c.id} taskId={'disc:' + tid} canAnnotate={runs && !!feedbackFor} me={me} codes={c.codes ?? DEFAULT_CODES} forceVisibility="private" learnerUidFor={(bk) => (bk === 'post:op' ? (t.teacher ? undefined : t.by) : posts.find((p) => 'post:' + p.id === bk)?.by)} />
      </div>
      {msg && <span className="hint">{msg}</span>}
      {canReply ? <Composer foot={phone} draftKey={`disc:${c.id}:${tid}`} people={people} placeholder={(t.teacher && !me.teacher ? 'Your answer…' : 'Reply…') + (phone ? ' Type @ for a name' : '')} check={(x) => cannotAdd(c, me, x)} onSend={send} busy={busy} submitLabel="Reply" /> : me.look ? null : <span className="hint">{t.locked ? 'Your teacher has closed this discussion.' : noPostWords(c, me) || 'You can only reply to your teachers’ discussions and your own.'}</span>}
    </div>
  );
}

// Teacher settings for the board: the ones in Class settings, saved as they are chosen.
export function DiscussionSettingsPanel({ c, people }: { c: ClassDoc; people: Person[] }) {
  const org = useOrgShown(c.org);
  return <DiscussionFields value={c.discussion ?? {}} org={org} onChange={(x) => void saveDiscussionSettings(c, x)} nameOf={(id) => people.find((p) => p.learnerId === id)?.name ?? 'Someone who left'} />;
}
