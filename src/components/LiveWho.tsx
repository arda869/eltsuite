import { useLeaving } from '../lib/leaving';
import { firstSaid } from '../lib/teacherName';
import { useState, useRef } from 'react';
import { useOffline } from '../lib/useOffline';
import { useDismiss } from '../lib/useDismiss';
import { isOnline, usePresence, useSomeHere } from '../lib/presence';
import { Avatar } from './avatars';
import { shortName } from '../lib/shortNames';

// In a live lesson the small line of a learner's bar says so, with how many are here; pressing it shows who.
export function LiveLine({ classId, itemId, teacherName, selfId }: { classId: string; itemId: string; teacherName?: string; selfId?: string }) {
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  // The names are read once somebody asks for them.
  const here = usePresence(classId, !!at).filter((p) => p.itemId === itemId && isOnline(p)), counted = useSomeHere(classId, itemId).n, n = at && here.length ? here.length : counted;
  const ref = useDismiss<HTMLSpanElement>(!!at, () => setAt(null)), who = useRef<HTMLSpanElement>(null);
  useLeaving(who, !!at);
  const teacher = teacherName ? firstSaid(teacherName) : 'your teacher', offline = useOffline();
  const people = [...here].sort((a, b) => (a.learnerId === selfId ? -1 : b.learnerId === selfId ? 1 : a.name.localeCompare(b.name)));
  if (offline) return <span className="live-line is-off">No internet</span>;
  return (
    <span ref={ref} className="live-line">
      <button type="button" aria-expanded={!!at} aria-label={`Live with ${teacher}. ${n} here. Show who`} onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(), bar = e.currentTarget.closest('header')?.getBoundingClientRect(); setAt(at ? null : { left: r.left, top: (bar ?? r).bottom + 4 }); }}>
        <span className="live-dot" aria-hidden="true" />
        <span>Live<span className="ll-with"> with {teacher}</span>{n > 0 && ` · ${n} here`}</span>
      </button>
      {at && (
        <span ref={who} className="menu ll-who" role="group" aria-label="Who is here" style={{ left: at.left, top: at.top }}>
          <b>{teacherName ?? 'Your teacher'} is teaching</b>
          {people.map((p) => <span key={p.id} className="ll-one"><Avatar k={p.avatar} name={p.name} size={28} />{p.learnerId === selfId ? 'You' : shortName(p.name, here.map((x) => x.name))}</span>)}
        </span>
      )}
    </span>
  );
}

// For learners, on their start page: who is in the live lesson now.
export function LiveWho({ classId, itemId, teacherName, selfId, compact }: { classId: string; itemId: string; teacherName?: string; selfId?: string; compact?: boolean }) {
  const { n, some: here } = useSomeHere(classId, itemId, 8);
  const names = here.map((p) => (p.learnerId === selfId ? 'You' : shortName(p.name, here.map((x) => x.name)))).sort((a, b) => (a === 'You' ? -1 : b === 'You' ? 1 : a.localeCompare(b)));
  return (
    <div className={'live-who' + (compact ? ' compact' : '')} role="group" aria-label="Live lesson">
      <span className="live-who-top">
        <span className="live-dot" aria-hidden="true" />
        <b>Live</b>
        <span className="hint">{teacherName ?? 'Your teacher'} is teaching</span>
      </span>
      {n > 0 && (
        <span className="live-who-people" title={names.join(', ') + (n > names.length ? '…' : '')}>
          <span className="live-who-faces">
            {here.map((p) => (
              <Avatar key={p.id} k={p.avatar} name={p.name} size={compact ? 22 : 26} />
            ))}
          </span>
          <span className="hint">
            {n === 1 ? `${names[0] === 'You' ? 'Just you' : names[0]} in the lesson` : `${n} in the lesson: ${names.slice(0, 3).join(', ')}${n > 3 ? ` and ${n - 3} more` : ''}`}
          </span>
        </span>
      )}
    </div>
  );
}
