import { markingAgain } from '../lib/markingAgain';
import { plural } from '../lib/count';
import { notice } from '../schwa/store';
import './work-windows.css';
import { copyText } from '../lib/copyText';
import { Window } from './Window';
import { useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import { useLearnerAvatars } from '../lib/avatars';
import { Avatar } from './avatars';
import { MoreButton } from './MoreButton';
import { UiIcon } from './UiIcon';
import { getDocs, orderBy, query } from 'firebase/firestore';
import { Link } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import type { ClassDoc, Item } from '../lib/classes';
import { atOnce } from '../lib/atOnce';
import { tasksCol, type Task } from '../lib/tasks';
import { useNotebook } from '../lib/notebook';
import { useLessonResponses } from '../lib/survey';
import { useAttendance, useClassAnswers, useKeptShared } from '../lib/reports';
import { firstSaid, YOUR_TEACHER } from '../lib/teacherName';
import { buildRecaps, parentLink, parentLinkSays, revokeParentLink, rosterWithUids, saveComment, saveRecaps, shareRecap, useRecaps, type Recap } from '../lib/recap';

const dateText = (ms: number) => new Date(ms).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

// The recap itself, as the learner or a parent sees it. While the teacher writes, their words are typed
// on the page itself (`comment`).
export function RecapView({ r, learnerLinks, tasksAt, comment }: { r: Omit<Recap, 'uid' | 'learnerId' | 'token'>; learnerLinks?: boolean; /** The lesson’s address, where its tasks can be opened. */ tasksAt?: string; comment?: ReactNode }) {
  const scored = r.tasks.filter((t) => t.total);
  const score = scored.reduce((s, t) => s + (t.score ?? 0), 0);
  const total = scored.reduce((s, t) => s + (t.total ?? 0), 0);
  return (
    <article className="recap">
      <header>
        <small>{r.className}</small>
        <h1>{r.lessonTitle}</h1>
        <p>{dateText(r.date)} · for {r.name}{r.minutes != null ? ` · in class ${r.minutes} min` : ''}</p>
      </header>
      {(comment || r.comment) && <section className="recap-words">
        <h2>From {r.teacherName === 'Teacher' || r.teacherName === YOUR_TEACHER ? 'your teacher' : r.teacherName}</h2>
        {comment ?? <p>{r.comment}</p>}
      </section>}
      {r.tasks.length > 0 && <section>
        <h2>What we did{scored.length > 1 && total > 0 && <span>{score} of {total}</span>}</h2>
        <ul className="recap-did">
          {r.tasks.map((t) => (
            <li key={t.id} className={t.done ? 'done' : ''}>
              <i aria-hidden="true">{t.done && <UiIcon name="check" size={14} />}</i>
              <span>{tasksAt ? <Link to={`${tasksAt}?task=${encodeURIComponent(t.id)}`}>{t.title || 'Task'}</Link> : t.title || 'Task'}{t.done && !t.total && <span className="sr-only"> (done)</span>}</span>
              {t.total ? <b>{t.score} / {t.total}</b> : !t.done && t.talk && <span className="recap-talk">in class</span>}
            </li>
          ))}
        </ul>
      </section>}
      {r.vocab.length > 0 && <section>
        <h2>New words</h2>
        <dl className="recap-new">
          {r.vocab.map((v, i) => <div key={i}><dt>{v.word}</dt>{(v.meaning || v.example) && <dd>{v.meaning}{v.example && <em>{v.example}</em>}</dd>}</div>)}
        </dl>
      </section>}
      {r.homework.length > 0 && <section>
        <h2>Self-practice</h2>
        <ul className="recap-next">
          {r.homework.map((h) => (
            <li key={h.id}>
              {learnerLinks ? <Link to={`/learn/${h.id}`}>{h.title}</Link> : <b>{h.title}</b>}
              {h.due && <span>Due {new Date(h.due).toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).replace(' at ', ', ')}</span>}
            </li>
          ))}
        </ul>
      </section>}
    </article>
  );
}

// Teacher: review the drafts, add a comment, share.
export function RecapDialog({ c, item, items, onClose }: { c: ClassDoc; item: Item; items: Item[]; onClose: () => void }) {
  const { user } = useAuth();
  const me = useMemo(() => (user ? { uid: user.uid, name: firstSaid(user.displayName), teacher: true } : null), [user, user?.displayName]);
  const existing = useRecaps(c.id, item.id);
  useEffect(() => notice(['recap']), []);
  const answers = useClassAnswers(c.id);
  useKeptShared(c.id, true, item.id);
  const attendance = useAttendance(c.id);
  const entries = useNotebook(c.id, me);
  const surveys = useLessonResponses(c.id, item.id);
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [roster, setRoster] = useState<{ id: string; name: string; uid: string }[] | null>(null);
  const [sel, setSel] = useState('');
  const [comment, setComment] = useState('');
  const [msg, setMsg] = useState('');
  const [link, setLink] = useState('');
  const avatars = useLearnerAvatars(c.id);
  useEffect(() => {
    getDocs(query(tasksCol(c.id, item.id), orderBy('order'))).then((s) => setTasks(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Task, 'id'>) }))));
    rosterWithUids(c.id).then(setRoster);
  }, [c.id, item.id]);
  const drafts = useMemo(
    () => (tasks && roster && me && !markingAgain(item) ? buildRecaps({ classId: c.id, className: c.name, item, tasks, roster, answers, entries, attendance, items, teacherName: me.name, surveys }, existing) : null),
    [tasks, roster, me, c.id, c.name, item, answers, entries, attendance, items, surveys, existing],
  );
  const list = drafts ?? [];
  const cur = list.find((r) => r.id === sel) ?? list[0];
  // Before the screen is drawn, so the comment of the learner before never shows.
  useLayoutEffect(() => {
    setComment(cur?.comment ?? '');
    setLink('');
  }, [cur?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const saved = (r: Recap) => existing[r.id];
  const shared = list.filter((r) => saved(r)?.status === 'shared').length;

  const persist = async (rs: Recap[]) => saveRecaps(c.id, rs.map((r) => ({ ...r, comment: r.id === cur?.id ? comment : r.comment })));
  const keepComment = async () => {
    if (!cur) return;
    if (comment === (saved(cur)?.comment ?? cur.comment)) return;
    await persist([cur]);
    await saveComment(c.id, cur.id, comment);
  };
  const share = async (all: boolean) => {
    const rs = all ? list : cur ? [cur] : [];
    setMsg('Sharing…');
    await persist(rs);
    await atOnce(rs, (r) => shareRecap(c.id, { ...r, comment: r.id === cur?.id ? comment : r.comment }, true));
    setMsg(all ? `Shared with ${plural(rs.length, 'learner')}.` : `Shared with ${cur?.name}.`);
  };
  const unshare = async () => {
    if (!cur) return;
    await shareRecap(c.id, cur, false);
    setMsg(`Hidden from ${cur.name} again.`);
  };
  const parent = async () => {
    if (!cur) return;
    await persist([cur]);
    const url = await parentLink(c.id, { ...cur, comment });
    setLink(url);
    try {
      await copyText(url);
      setMsg(`Link copied. ${parentLinkSays(saved(cur)?.status === 'shared', cur.name.split(' ')[0])}`);
    } catch {
      setMsg('Copy the link under the recap.');
    }
  };
  const first = cur?.name.split(' ')[0] ?? '', sent = !!cur && saved(cur)?.status === 'shared', noted = list.filter((r) => r.minutes !== null).length;
  const doneOf = (r: Recap) => { const own = r.tasks.filter((t) => t.done || !t.talk); return own.length ? `${own.filter((t) => t.done).length} of ${own.length} tasks` : r.tasks.length ? 'Talked in class' : 'No tasks'; };
  return (
    <Window
      kicker={item.title} title="Lesson recap" label="Lesson recap" size="xl" steady className="recap-dialog" bodyClassName="wn-assist"
      onClose={() => { void keepComment(); onClose(); }}
      note={msg ? <span role="status">{msg}</span> : drafts && list.length ? (shared === list.length ? 'Everyone can read theirs.' : shared ? `${shared} of ${list.length} can read theirs.` : 'Nobody can read these until you share them.') : undefined}
      actions={<>
        {cur && !sent && <button type="button" className="btn" onClick={() => share(false)}>Share with {first}</button>}
        <button type="button" className="btn primary" disabled={!list.length} onClick={() => share(true)}>Share with everyone</button>
      </>}>
      {!drafts ? <p className="wn-see-empty">Making the recaps…</p> : !list.length ? <p className="wn-see-empty">No learners in this class yet. Add them under Learners, then come back for their recaps.</p> : <>
        <nav className="rc-who" aria-label="Learners">
          <div role="tablist" aria-label="Learners" aria-orientation="vertical">
            {list.map((r) => <button type="button" key={r.id} role="tab" aria-selected={cur?.id === r.id} onClick={() => { void keepComment(); setSel(r.id); }}>
              <Avatar k={avatars.byLearner[r.learnerId]} name={r.name} size={32} />
              <span><b>{r.name}</b><small>{noted && r.minutes === null ? 'Not in class' : doneOf(r)}</small></span>
              {saved(r)?.status === 'shared' && <i title="Shared"><UiIcon name="check" size={16} /><span className="sr-only">Shared</span></i>}
            </button>)}
          </div>
          {!noted && <p>We don’t know who was in class, because nobody joined this lesson live.</p>}
        </nav>
        <section className="rc-page" aria-label={`The recap for ${first}`}>
          {cur && <>
            <div className="rc-tools">
              <MoreButton label={`More for ${cur.name}’s recap`} items={() => [
                { label: 'Copy a link for a parent', icon: 'link', onClick: () => void parent() },
                ...(saved(cur)?.token ? [{ label: 'Turn off the parent’s link', onClick: () => void revokeParentLink(c.id, saved(cur)!).then(() => { setLink(''); setMsg('The parent’s link no longer works.'); }) }] : []),
                ...(sent ? [{ label: `Hide it from ${first} again`, icon: 'hide', onClick: () => void unshare() }] : []),
              ]} />
            </div>
            <div className="rc-sheet"><RecapView r={{ ...cur, comment }} comment={<textarea value={comment} aria-label={`Your comment for ${first}`} placeholder={`Write a few words for ${first}. What went well? What should they work on next?`} onChange={(e) => setComment(e.target.value)} onBlur={() => void keepComment()} />} /></div>
            {link && <label className="field rc-link"><span>Link for a parent. {parentLinkSays(sent, first)}</span><input readOnly value={link} onFocus={(e) => e.target.select()} aria-label="Parent link" /></label>}
          </>}
        </section>
      </>}
    </Window>
  );
}
