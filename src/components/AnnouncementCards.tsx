import { useEffect, useRef } from 'react';
import { acknowledge, chime, lessonOver, useAnnouncements } from '../lib/announce';
import type { LiveState } from '../lib/live';
import { LearnerNews } from './LearnerNews';
import { UiIcon } from './UiIcon';

// A part of its own: a learner's class home shows it, and doesn't need the rest of a live lesson (LiveExtras) for it.

// Learner: a message from the teacher, on a line under the bar until “Got it”; the newest first. During an exam only
// those sent with a sound show; the others wait until it is over. One sent in a live lesson goes when the lesson ends.
export function AnnouncementCards({ classId, learnerId, exam, live }: { classId: string; learnerId: string; exam?: boolean; live: LiveState | null | undefined }) {
  const list = useAnnouncements(classId, true);
  const seen = useRef<Set<string>>(new Set());
  const first = useRef(true);
  const mine = list.filter((a) => (a.to === 'all' || (Array.isArray(a.to) && a.to.includes(learnerId))) && (!a.acks?.[learnerId] || (a.remindAt ?? 0) > (a.acks?.[learnerId] ?? 0)) && !lessonOver(a, live));
  useEffect(() => {
    const fresh = mine.filter((a) => !seen.current.has(a.id + ':' + (a.remindAt ?? 0)));
    fresh.forEach((a) => seen.current.add(a.id + ':' + (a.remindAt ?? 0)));
    if (!first.current && fresh.some((a) => a.chime)) chime();
    if (list.length) first.current = false;
  });
  const now = exam ? mine.filter((a) => a.chime) : mine, a = now[0];
  if (!a) return null;
  return (
    <LearnerNews label="From your teacher" mark={<UiIcon name="announce" size={18} />} actions={<>
      {a.link && /^https:\/\//.test(a.link) && <a className="btn small-btn" href={a.link} target="_blank" rel="noopener noreferrer">Open the link</a>}
      <button type="button" className="btn small-btn primary" onClick={() => acknowledge(classId, a.id, learnerId)}>Got it</button>
    </>}>
      <b>{a.text}</b>
      {now.length > 1 && <span className="hint">{now.length - 1} more</span>}
    </LearnerNews>
  );
}
