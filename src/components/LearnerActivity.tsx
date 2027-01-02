import { MARKING_AGAIN } from '../lib/markingAgain';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { ClassDoc, Item } from '../lib/classes';
import { hereOnce, isOnline, type Presence } from '../lib/presence';
import { isMarking, itemAverage, itemResult, useItemAnswers } from '../lib/reports';
import { theme } from '../lib/themes';
import { ago, useRecentWork } from '../lib/activity';
import { Avatar } from './avatars';

// The home screen card: who is online now and what they are doing, and the latest work
// across every class, with the moments worth a look picked out.

function usePresenceAll(ids: string[]) {
  const [map, setMap] = useState<Record<string, Presence[]>>({});
  const [, tick] = useState(0);
  const key = ids.join(',');
  useEffect(() => {
    const offs = ids.map((c) => onSnapshot(collection(db, 'classes', c, 'presence'), (s) => setMap((m) => ({ ...m, [c]: s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Presence, 'id'>) })) })), () => {}));
    const t = window.setInterval(() => tick((x) => x + 1), 20000);
    return () => (offs.forEach((f) => f()), window.clearInterval(t));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return map;
}

// Worked out as Reports does it, where the line leads: each learner's result on the whole lesson, then their average.
function Average({ classId, item }: { classId: string; item: Item }) {
  const answers = useItemAnswers(classId, item.id, item.type === 'exam');
  const rs = [...new Set(answers.map((a) => a.learnerUid))].map((uid) => itemResult(item, answers.filter((a) => a.learnerUid === uid))), v = itemAverage(rs);
  return isMarking(rs) ? <span className="ch-pct">{MARKING_AGAIN}</span> : v === null ? null : <span className="ch-pct" title="Average so far">{v}%</span>;
}

export function LearnerActivity({ classes, items }: { classes: ClassDoc[]; items: Record<string, Item[]> }) {
  const ids = classes.map((c) => c.id);
  const presence = usePresenceAll(ids);
  const recent = useRecentWork(ids, items);
  const cls = (id?: string) => classes.find((c) => c.id === id);
  const online = hereOnce(Object.entries(presence).flatMap(([c, list]) => list.filter((p) => isOnline(p) && p.learnerId).map((p) => ({ ...p, classId: c }))))
    .sort((a, b) => a.name.localeCompare(b.name));
  const day = recent.filter((a) => Date.now() - a.at < 7 * 86400000);
  // One line for each lesson: who worked on it and how it went, not a line for every answer.
  const lessons = new Map<string, { classId: string; itemId?: string; title: string; at: number; item?: Item; people: string[]; ids: Set<string>; handed: boolean }>();
  for (const a of day) {
    const item = (items[a.classId ?? ''] ?? []).find((i) => i.id === a.itemId);
    const k = `${a.classId}/${a.itemId ?? a.where}`;
    const g = lessons.get(k) ?? { classId: a.classId ?? '', itemId: a.itemId, item, title: item?.title ?? a.where ?? 'A lesson', at: a.at, people: [], ids: new Set<string>(), handed: true };
    if (!g.ids.has(a.learnerId ?? '')) { g.ids.add(a.learnerId ?? ''); g.people.push((a.name ?? 'A learner').split(' ')[0]); }
    if (a.kind !== 'submit') g.handed = false;
    lessons.set(k, g);
  }
  const who = (people: string[]) => people.length <= 2 ? people.join(' and ') : `${people.slice(0, 2).join(', ')} and ${people.length - 2} more`;
  if (!online.length && !day.length) return null;
  return (
    <section className="ch-act" aria-label="Recent activity">
      {online.length > 0 && <h2>Here now</h2>}
      {online.slice(0, 5).map((p) => {
        const item = (items[p.classId] ?? []).find((i) => i.id === p.itemId);
        return (
          <Link key={p.classId + p.id} to={`/class/${p.classId}?learner=${p.learnerId}`}>
            <span className="ch-face"><Avatar k={p.avatar} name={p.name} size={32} /><i /></span>
            <span><b>{p.name}</b><small>{item ? item.title : cls(p.classId)?.name ?? ''}</small></span>
          </Link>
        );
      })}
      {online.length > 5 && <p>And {online.length - 5} more.</p>}
      {lessons.size > 0 && <h2>This week</h2>}
      {[...lessons.values()].slice(0, 5).map((g) => (
        <Link key={g.classId + (g.itemId ?? g.title)} to={`/class/${g.classId}?tab=reports`} style={{ ['--accent' as string]: theme(cls(g.classId)?.themeColor).accent }}>
          <span><b>{g.title}</b><small>{who(g.people)} {g.handed ? 'handed it in' : 'worked on it'}</small><small>{classes.length > 1 ? `${cls(g.classId)?.name} · ` : ''}{ago(g.at)}</small></span>
          {g.item && <Average classId={g.classId} item={g.item} />}
        </Link>
      ))}
    </section>
  );
}
