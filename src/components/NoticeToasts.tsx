import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { tell } from '../lib/ask';
import type { ClassDoc } from '../lib/classes';
import { COVER_ENDED } from '../lib/cover';
import { roleIn, useTeacherClasses } from '../lib/coteach';
import { keepKnown } from '../lib/lastKnown';
import { didWhat, useTags, type Tag } from '../lib/notices';
import { newsLine } from '../lib/newsLine';
import { newsRead, useReportNews } from '../lib/safety';
import { useMessagesHidden } from './messagesList';
import { UiIcon } from './UiIcon';

// Small cards in the corner when someone tags you or replies in your discussion. A card waits until you open or dismiss it.
function TagCards({ classIds, to, link }: { classIds: string[]; to: string; link: (n: Tag) => string }) {
  const { user } = useAuth();
  const { tags, markSeen } = useTags(classIds, to, user?.uid);
  const navigate = useNavigate();
  const loc = useLocation();
  // The discussion that is open already shows it.
  const here = tags.filter((n) => n.itemId === 'disc' && n.taskId && (loc.pathname === `/discuss/${n.taskId}` || new URLSearchParams(loc.search).get('thread') === n.taskId));
  useEffect(() => { if (here.length) markSeen(here); }, [here.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = tags.filter((n) => !here.includes(n)).slice(-3);
  if (!shown.length) return null;
  const go = (n: Tag) => {
    // Every tag about the same thing is seen with it.
    markSeen(tags.filter((x) => x.itemId === n.itemId && x.taskId === n.taskId));
    const to = link(n) + (n.comment ? `&comment=${encodeURIComponent(n.comment)}` : '');
    // A class that is open already reads its address only as it opens.
    if (loc.pathname.startsWith('/class/') && to.split('?')[0] === loc.pathname) window.location.assign(to);
    else navigate(to);
  };
  return (
    <div className="toasts" aria-live="polite">
      {shown.map((n) => (
        <div key={n.id} className="toast">
          <span className="toast-at" aria-hidden="true">{n.itemId === 'check' ? <UiIcon name="check" size={16} /> : didWhat(n) === 'replied' ? <UiIcon name="reply" size={16} /> : '@'}</span>
          <span className="toast-body">
            {n.itemId === 'check' ? <><strong>Feedback to check</strong> Learners see it when you send it.</> : <><strong>{n.fromName || 'Someone'}</strong> {didWhat(n)} {n.what}</>}
            {n.text && <span className="toast-text">“{n.text.length > 90 ? n.text.slice(0, 88) + '…' : n.text}”</span>}
            <span className="toast-actions">
              <button type="button" className="btn small-btn primary" onClick={() => go(n)}>
                {n.itemId === 'check' ? 'Check it' : 'Go there'}
              </button>
              <button type="button" className="btn link small" onClick={() => markSeen([n])}>
                Dismiss
              </button>
            </span>
          </span>
        </div>
      ))}
    </div>
  );
}

/** A learner's, on their pages. */
export function NoticeToasts({ classId, to, link }: { classId: string; to: string; link: (itemId: string, taskId: string) => string }) {
  return <TagCards classIds={classId ? [classId] : []} to={to} link={(n) => link(n.itemId, n.taskId)} />;
}

/** A cover teacher's days end while a page of the class is open: the page closes, and says why. */
function useCoverEnds(classes: ClassDoc[] | null, uid?: string) {
  const navigate = useNavigate(), at = useLocation().pathname, had = useRef(new Map<string, string>());
  useEffect(() => {
    if (!classes || !uid) return;
    for (const [id, name] of had.current) {
      if (classes.some((c) => c.id === id)) continue;
      had.current.delete(id);
      keepKnown(`class ${id}`, undefined);
      if (at !== `/class/${id}` && !at.startsWith(`/class/${id}/`)) continue;
      navigate('/classes', { replace: true });
      void tell(COVER_ENDED(name));
    }
    had.current = new Map(classes.filter((c) => roleIn(c, uid) === 'cover').map((c) => [c.id, c.name]));
  }, [classes, uid]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** An admin took this teacher out of the organisation: said once, on their next visit, wherever they are. */
function useLeftNews(uid: string | undefined, quiet: boolean) {
  const left = useReportNews(uid).find((n) => n.kind === 'left'), said = useRef('');
  useEffect(() => {
    if (!left || quiet || said.current === left.id) return;
    said.current = left.id;
    void tell(newsLine(left)).then(() => newsRead(left.id)).catch(() => {});
  }, [left?.id, quiet]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** A teacher's, on every page and for all their classes. Not while teaching live: they wait until the lesson ends. */
export function TeacherTags() {
  const { user, profile } = useAuth();
  const teacher = profile?.role === 'teacher';
  const { classes } = useTeacherClasses(teacher ? user?.uid : undefined);
  const live = useMessagesHidden();
  useCoverEnds(classes, user?.uid);
  useLeftNews(teacher ? user?.uid : undefined, live);
  if (!teacher || live || !classes?.length) return null;
  return <TagCards classIds={classes.filter((c) => c.status === 'active').map((c) => c.id)} to="teacher" link={(n) => (n.itemId === 'check' ? n.link || `/class/${n.classId}` : n.itemId === 'disc' ? `/class/${n.classId}?tab=discussion&thread=${n.taskId}` : `/class/${n.classId}/lesson/${n.itemId}?task=${n.taskId}`)} />;
}
